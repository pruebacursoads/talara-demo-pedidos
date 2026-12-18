// Reglas del negocio. Cada función recibe un BORRADOR de la base; si lanza ErrorNegocio,
// el almacén descarta el borrador completo (equivale a un ROLLBACK).
import type { Categoria, DB, Estado, Etapa, Formula, Linea, MenuPlato, Momento, Pedido, Premio, Promocion, Reclamo, Ticket } from './types.js'
import { ErrorNegocio } from './types.js'
import { ahora, diaSemana, esFeriado, esHabil, fechaCorta, fijarFeriados, hoy, manana, siguienteHabil, soles } from './fechas.js'

const nextId = (db: DB, tabla: string) => (db.seq[tabla] = (db.seq[tabla] ?? 0) + 1)
const falla = (mensaje: string): never => { throw new ErrorNegocio(mensaje) }

export const disponible = (m: MenuPlato) => m.stock - m.vendidos
export const platoDe = (db: DB, mpId: number) => {
  const mp = db.menuPlatos.find(x => x.id === mpId) ?? falla('Ese plato ya no está en el menú.')
  return { mp, plato: db.platos.find(p => p.id === mp.platoId)! }
}
/** Como platoDe, pero para pintar la pantalla: si el plato ya no está, devuelve undefined. */
export const fichaDe = (db: DB, mpId: number) => db.platos.find(p => p.id === db.menuPlatos.find(m => m.id === mpId)?.platoId)

export const categorias = (db: DB) => [...db.categorias].sort((a, b) => a.orden - b.orden)
export const categoriaDe = (db: DB, id: number) => db.categorias.find(c => c.id === id)
export const textoPartes = (db: DB, partes: number[]) => partes.map(c => categoriaDe(db, c)?.nombre ?? '?').join(' + ')

/** Lo que incluye una forma de pedir, con su bebida. */
export const textoForma = (db: DB, f: Pick<Formula, 'partes' | 'bebida'>) => textoPartes(db, f.partes) + (f.bebida ? ` + ${db.config.bebida}` : '')

export const menuDe = (db: DB, fecha: string) => db.menus.find(m => m.fecha === fecha)
/** "Menú de hoy", "Menú de mañana" o "Menú del lunes", con los textos que definió la administradora. */
export const tituloMenu = (db: DB, fecha: string) => {
  const c = db.config
  if (fecha === hoy() || (db.momento === 'vehiculo' && fecha === db.fecha)) return c.tituloHoy
  return fecha === manana() ? c.tituloManana : c.tituloOtro.replace('{día}', diaSemana(fecha))
}
export const platosDeMenu = (db: DB, menuId: number) =>
  db.menuPlatos.filter(m => m.menuId === menuId).map(mp => ({ mp, plato: db.platos.find(p => p.id === mp.platoId)! }))
export const platosDeParte = (db: DB, menuId: number, categoriaId: number) => platosDeMenu(db, menuId).filter(x => x.plato.categoriaId === categoriaId)
/** Formas de pedir que hoy se pueden armar: activas y con al menos un plato disponible en cada parte. */
export const formulasDelMenu = (db: DB, menuId: number) =>
  db.formulas.filter(f => f.activa && f.partes.every(c => platosDeParte(db, menuId, c).some(x => disponible(x.mp) > 0)))

export const lugarDe = (db: DB, p: Pick<Pedido, 'puntoId' | 'edificioId'>) => {
  const punto = db.puntos.find(x => x.id === p.puntoId)!
  const edificio = db.edificios.find(x => x.id === p.edificioId)
  return { punto, edificio, texto: edificio ? edificio.nombre : punto.nombre }
}

/* ---------- Una comida: una forma de pedir con sus platos ---------- */
/** platos[i] responde a formula.partes[i] (ids de menuPlatos; 0 = sin elegir). Los agregados se repiten si piden dos. */
export interface Comida { formulaId: number; platos: number[]; agregados: number[] }

export const idsComida = (c: Comida) => [...c.platos.filter(Boolean), ...c.agregados]
export const completa = (db: DB, c: Comida) => {
  const f = db.formulas.find(x => x.id === c.formulaId)
  return !!f && f.partes.every((_, i) => !!c.platos[i])
}
export const precioComida = (db: DB, c: Comida) =>
  (db.formulas.find(f => f.id === c.formulaId)?.precio ?? 0) + c.agregados.reduce((s, id) => s + (fichaDe(db, id)?.precio ?? 0), 0)

const contar = (ids: number[]) => [...ids.reduce((m, id) => m.set(id, (m.get(id) ?? 0) + 1), new Map<number, number>())]
const veces = (nombre: string, n: number) => (n > 1 ? `${n} × ${nombre}` : nombre)
export const nombresComida = (db: DB, c: Comida) => [
  ...c.platos.filter(Boolean).map(id => fichaDe(db, id)?.nombre),
  ...contar(c.agregados).map(([id, n]) => veces(fichaDe(db, id)?.nombre ?? '', n)),
].join(' + ')
export const textoLineas = (lineas: Linea[]) => lineas.map(l => veces(l.nombre, l.cantidad)).join(' + ')

/* ---------- Premios de sorteo ---------- */
export const limpiarCelular = (s: string) => s.replace(/\D/g, '').replace(/^51(?=9\d{8}$)/, '')
export const premioDe = (db: DB, celular: string, fecha: string) => db.premios.find(p => p.celular === celular && p.desde <= fecha && fecha <= p.hasta)
export const premioUsado = (db: DB, premioId: number, fecha: string) => db.tickets.some(t => t.premioId === premioId && t.fecha === fecha && !t.anulado)
/** El premio cubre el menú base; si elige una forma más cara, paga la diferencia. */
export const valorPremio = (db: DB) => {
  const precios = db.formulas.filter(f => f.activa && f.premia).map(f => f.precio)
  return precios.length ? Math.min(...precios) : 0
}

export function guardarPremio(db: DB, p: Omit<Premio, 'id' | 'hasta'> & { dias: number }) {
  const nombre = p.nombre.trim() || falla('Escribe el nombre del ganador.')
  const celular = limpiarCelular(p.celular)
  if (!/^9\d{8}$/.test(celular)) falla('El celular son 9 dígitos y empieza con 9.')
  if (!p.desde) falla('Elige desde qué día.')
  if (!Number.isInteger(p.dias) || p.dias < 1 || p.dias > 60) falla('Indica cuántos días de atención.')
  const desde = esHabil(p.desde) ? p.desde : siguienteHabil(p.desde)
  let hasta = desde
  for (let i = 1; i < p.dias; i++) hasta = siguienteHabil(hasta)
  if (db.premios.some(x => x.celular === celular && x.desde <= hasta && desde <= x.hasta)) falla('Ese celular ya tiene un premio en esas fechas.')
  db.premios.unshift({ id: nextId(db, 'premios'), nombre, celular, puntoId: p.puntoId, desde, hasta, motivo: p.motivo.trim() || 'Sorteo' })
}
export function quitarPremio(db: DB, id: number) {
  db.premios = db.premios.filter(x => x.id !== id)
}

/* ---------- Pedidos ---------- */
const alerta = (db: DB, tipo: DB['alertas'][number]['tipo'], texto: string) =>
  db.alertas.unshift({ id: nextId(db, 'alertas'), tipo, texto, at: ahora() })

function reservar(db: DB, mpId: number, cantidad: number) {
  const { mp, plato } = platoDe(db, mpId)
  if (disponible(mp) < cantidad) falla(`Ya no queda suficiente "${plato.nombre}". Disponibles: ${disponible(mp)}.`)
  const antes = disponible(mp)
  mp.vendidos += cantidad
  const despues = disponible(mp)
  const fecha = db.menus.find(m => m.id === mp.menuId)!.fecha
  if (despues === 0) alerta(db, 'agotado', `${plato.nombre} se agotó (${fechaCorta(fecha)}).`)
  else if (antes > db.config.umbral && despues <= db.config.umbral) alerta(db, 'stock', `Quedan ${despues} de ${plato.nombre} (${fechaCorta(fecha)}).`)
}

export interface PedidoNuevo {
  origen: 'web' | 'vehiculo'; comidas: Comida[]; puntoId: number; edificioId?: number; nombre: string; celular?: string
  observaciones?: string; dispositivo?: string; usarPremio?: boolean; aceptaMarketing?: boolean; pago?: string
}

/** Cómo se nombra un pedido en pantalla, tickets y avisos: el número correlativo de su fecha. */
export const numeroPedido = (p: Pick<Pedido, 'numero'>) => `N.° ${p.numero}`

export const clienteDelDispositivo = (db: DB, token: string) => {
  const d = db.dispositivos.find(x => x.token === token)
  return d && db.clientes.find(c => c.id === d.clienteId)
}

const LETRAS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const codigoNuevo = (db: DB) => {
  for (;;) {
    const c = 'TAL-' + Array.from({ length: 4 }, () => LETRAS[Math.floor(Math.random() * LETRAS.length)]).join('')
    if (!db.pedidos.some(p => p.codigo === c)) return c
  }
}

export function registrarPedido(db: DB, n: PedidoNuevo): Pedido {
  const menu = menuDe(db, db.fecha) ?? falla('Todavía no hay menú publicado.')
  if (!n.comidas.length) falla('Agrega al menos un menú.')
  const web = n.origen === 'web'
  if (web && n.comidas.length > 10) falla('El máximo es 10 comidas por pedido. Escríbenos para pedidos grandes.')
  let celular: string | undefined
  if (web) {
    if (db.momento !== 'abierto') falla(`Las reservas cierran a las ${db.config.horaCierre}.`)
    if (!n.nombre.trim()) falla('Escribe tu nombre.')
    celular = limpiarCelular(n.celular ?? '')
    if (!/^9\d{8}$/.test(celular)) falla('Revisa tu celular: son 9 dígitos y empieza con 9.')
    if (!db.edificios.some(e => e.id === n.edificioId && e.puntoId === n.puntoId && e.activo)) falla('Elige tu edificio.')
    if (db.config.formasPago.length && !db.config.formasPago.includes(n.pago ?? '')) falla('Elige cómo vas a pagar.')
  }

  // Cliente: el celular identifica, pero solo el navegador ya vinculado puede ver o cambiar sus datos.
  let clienteId: number | undefined
  let esSuyo = false
  if (web && celular) {
    let cli = db.clientes.find(c => c.celular === celular)
    const vinculado = db.dispositivos.find(d => d.token === n.dispositivo)
    if (!cli) {
      cli = { id: nextId(db, 'clientes'), nombre: n.nombre.trim(), celular, edificioId: n.edificioId, aceptaMarketing: !!n.aceptaMarketing, avisos: false }
      db.clientes.push(cli)
      db.dispositivos = db.dispositivos.filter(d => d.token !== n.dispositivo)
      if (n.dispositivo) db.dispositivos.push({ token: n.dispositivo, clienteId: cli.id })
      esSuyo = true
    } else if (vinculado?.clienteId === cli.id) {
      Object.assign(cli, { nombre: n.nombre.trim(), edificioId: n.edificioId, aceptaMarketing: !!n.aceptaMarketing })
      esSuyo = true
    }
    clienteId = cli.id
  }

  const creado = ahora()
  const estado: Estado = web ? 'reservado' : 'entregado'
  const pedido: Pedido = {
    id: nextId(db, 'pedidos'), codigo: codigoNuevo(db), numero: nextId(db, `pedido:${menu.fecha}`), origen: n.origen, clienteId, menuId: menu.id, fecha: menu.fecha,
    pago: web ? n.pago : undefined, puntoId: n.puntoId, edificioId: n.edificioId, nombre: web ? n.nombre.trim() : n.nombre || 'Venta en vehículo', celular,
    observaciones: n.observaciones?.trim() || undefined, total: 0, descuento: 0,
    estado, tiempos: { [estado]: creado }, creadoAt: creado, dispositivo: n.dispositivo,
  }
  db.pedidos.unshift(pedido)

  let premio = !!n.usarPremio
  const regalo = celular ? premioDe(db, celular, menu.fecha) : undefined
  let porRegalar = !!regalo && !premioUsado(db, regalo.id, menu.fecha)
  for (const c of n.comidas) {
    const f = db.formulas.find(x => x.id === c.formulaId && x.activa) ?? falla('Ese menú ya no está disponible.')
    if (c.platos.length !== f.partes.length || !completa(db, c)) falla(`"${f.nombre}": falta elegir un plato.`)
    if (c.agregados.length && !f.agregados) falla(`"${f.nombre}" no permite adicionales.`)
    const lineas: Linea[] = []
    const agregar = (mpId: number, categoriaId: number | null, cantidad: number) => {
      const { plato, mp } = platoDe(db, mpId)
      const corresponde = categoriaId === null ? !!categoriaDe(db, plato.categoriaId)?.agregado : plato.categoriaId === categoriaId
      if (!corresponde || mp.menuId !== menu.id) falla('Hay un plato que no corresponde al menú de hoy.')
      reservar(db, mpId, cantidad)
      lineas.push({ mpId, nombre: plato.nombre, cantidad, agregado: categoriaId === null || undefined })
    }
    f.partes.forEach((categoria, i) => agregar(c.platos[i], categoria, 1))
    contar(c.agregados).forEach(([mpId, cantidad]) => agregar(mpId, null, cantidad))
    const clave = `ticket:${menu.fecha}`
    const t: Ticket = {
      id: nextId(db, 'tickets'), pedidoId: pedido.id, fecha: menu.fecha, numero: nextId(db, clave),
      formula: f.nombre, premia: f.premia, bebida: f.bebida ? db.config.bebida : undefined, lineas, precio: precioComida(db, c), descuento: 0, anulado: false, impresiones: 0,
    }
    if (porRegalar && f.premia) {
      t.premioId = regalo!.id
      t.descuento = Math.min(f.precio, valorPremio(db))
      porRegalar = false
    } else if (premio && f.premia) {
      const saldo = db.fidelidad.find(x => x.clienteId === clienteId)
      if (!esSuyo || !saldo || saldo.disponibles < 1) falla('No hay un menú gratis disponible.')
      saldo!.disponibles -= 1
      t.descuento = f.precio
      premio = false
    }
    db.tickets.push(t)
    pedido.total += t.precio - t.descuento
    pedido.descuento += t.descuento
  }
  if (pedido.observaciones) alerta(db, 'observacion', `Pedido ${numeroPedido(pedido)} (${pedido.nombre}) pide: "${pedido.observaciones}".`)
  return pedido
}

/* ---------- Anulaciones (todo el pedido o un solo ticket) ---------- */
function permitirAnular(db: DB, p: Pedido, por: 'cliente' | 'negocio') {
  if (p.estado === 'anulado' || p.estado === 'entregado') falla('Este pedido ya no se puede anular.')
  if (por === 'cliente' && (db.momento !== 'abierto' || p.estado !== 'reservado' || p.fecha !== db.fecha)) {
    falla(`Las anulaciones desde la web son hasta las ${db.config.horaCierre}. Escríbenos por WhatsApp.`)
  }
}

function liberar(db: DB, p: Pedido, t: Ticket) {
  for (const l of t.lineas) platoDe(db, l.mpId).mp.vendidos -= l.cantidad
  t.anulado = true
  if (t.descuento && !t.premioId) {
    const f = db.fidelidad.find(x => x.clienteId === p.clienteId)
    if (f) f.disponibles += 1
  }
}

export function anular(db: DB, pedidoId: number, por: 'cliente' | 'negocio', motivo: string) {
  const p = db.pedidos.find(x => x.id === pedidoId)!
  permitirAnular(db, p, por)
  for (const t of db.tickets.filter(x => x.pedidoId === p.id && !x.anulado)) liberar(db, p, t)
  p.estado = 'anulado'
  p.tiempos.anulado = ahora()
  p.anuladoPor = por
  p.motivo = motivo
  alerta(db, 'anulacion', `Pedido ${numeroPedido(p)} (${p.nombre}) anulado por el ${por}. ${soles(p.total)}.`)
}

export function anularTicket(db: DB, ticketId: number, por: 'cliente' | 'negocio', motivo: string) {
  const t = db.tickets.find(x => x.id === ticketId && !x.anulado) ?? falla('Ese ticket ya está anulado.')
  const p = db.pedidos.find(x => x.id === t.pedidoId)!
  if (db.tickets.filter(x => x.pedidoId === p.id && !x.anulado).length === 1) return anular(db, p.id, por, motivo)
  permitirAnular(db, p, por)
  liberar(db, p, t)
  p.total -= t.precio - t.descuento
  p.descuento -= t.descuento
  alerta(db, 'anulacion', `Pedido ${numeroPedido(p)} (${p.nombre}): se anuló el ticket ${t.numero} por el ${por}.`)
}

/* ---------- Seguimiento: el pedido avanza solo o con un toque para muchos ---------- */
export const ORDEN: Estado[] = ['reservado', 'en_preparacion', 'en_camino', 'en_puerta', 'entregado']
export const SIGUIENTE: Partial<Record<Estado, Estado>> = { reservado: 'en_preparacion', en_preparacion: 'en_camino', en_camino: 'en_puerta', en_puerta: 'entregado' }
const antesDe = (p: Pedido, estado: Estado) => ORDEN.indexOf(p.estado) < ORDEN.indexOf(estado)

export function avanzar(db: DB, pedidoId: number, a: Estado) {
  const p = db.pedidos.find(x => x.id === pedidoId)!
  if (p.estado === 'anulado' || p.estado === 'entregado' || !antesDe(p, a)) falla('El pedido no puede volver a un estado anterior.')
  p.estado = a
  p.tiempos[a] = ahora()
  if (a !== 'entregado' || !p.clienteId || !db.config.fidelidad) return
  const menus = db.tickets.filter(t => t.pedidoId === p.id && !t.anulado && t.premia && !t.descuento).length
  if (!menus) return
  let f = db.fidelidad.find(x => x.clienteId === p.clienteId)
  if (!f) db.fidelidad.push((f = { clienteId: p.clienteId, acumulados: 0, disponibles: 0 }))
  const total = f.acumulados + menus
  f.disponibles += Math.floor(total / db.config.premioCada)
  f.acumulados = total % db.config.premioCada
}

/** Reservas web de hoy que todavía no se entregan. */
export const porEntregar = (db: DB) =>
  db.pedidos.filter(p => p.fecha === db.fecha && p.origen === 'web' && p.estado !== 'anulado' && p.estado !== 'entregado')

function moverTodos(db: DB, pedidos: Pedido[], a: Estado) {
  const lista = pedidos.filter(p => antesDe(p, a))
  lista.forEach(p => avanzar(db, p.id, a))
  return lista.length
}
export const cerrarReservas = (db: DB) => moverTodos(db, porEntregar(db), 'en_preparacion')
export const salirAlPunto = (db: DB, puntoId: number) => moverTodos(db, porEntregar(db).filter(p => p.puntoId === puntoId), 'en_camino')
export const llegarAlPunto = (db: DB, puntoId: number) => moverTodos(db, porEntregar(db).filter(p => p.puntoId === puntoId), 'en_puerta')

/** A la hora de cierre las reservas pasan solas a cocina. */
export function cambiarMomento(db: DB, momento: Momento) {
  db.momento = momento
  if (momento === 'vehiculo' || momento === 'cerrado') cerrarReservas(db)
}

/* ---------- Menú del día ---------- */
type PlatosMenu = { platoId: number; stock: number }[]
/** Deja los platos con porciones y exige que con ellos se pueda armar al menos una forma de pedir. */
function armable(db: DB, platos: PlatosMenu) {
  const con = platos.filter(p => p.stock > 0)
  const partes = new Set(con.map(x => db.platos.find(p => p.id === x.platoId)!.categoriaId))
  if (!db.formulas.some(f => f.activa && f.partes.every(c => partes.has(c)))) falla('Con esos platos no se puede armar ningún menú: agrega al menos un plato de cada sección.')
  return con
}

export function publicarMenu(db: DB, fecha: string, platos: PlatosMenu, nombre?: string) {
  if (menuDe(db, fecha)) falla('El menú de ese día ya está publicado. Ajusta el stock en la otra pestaña.')
  if (!esHabil(fecha)) falla(esFeriado(fecha) ? 'Ese día es feriado: no se atiende.' : 'Solo se atiende de lunes a viernes.')
  crearMenu(db, fecha, armable(db, platos), nombre)
}

function crearMenu(db: DB, fecha: string, platos: PlatosMenu, nombre?: string) {
  const id = nextId(db, 'menus')
  db.menus.push(nombre ? { id, fecha, nombre } : { id, fecha })
  for (const p of platos) db.menuPlatos.push({ id: nextId(db, 'menuPlatos'), menuId: id, platoId: p.platoId, stock: p.stock, inicial: p.stock, vendidos: 0 })
}

/** El último menú armado antes de esa fecha. */
export const menuAnterior = (db: DB, fecha: string) => db.menus.filter(m => m.fecha < fecha).sort((a, b) => b.fecha.localeCompare(a.fecha))[0]

/** Si nadie preparó el menú de un día, se repite el último con sus porciones. */
export function repetirMenu(db: DB, fecha = db.fecha) {
  const anterior = menuAnterior(db, fecha)
  if (!anterior) return false
  const platos = db.menuPlatos.filter(m => m.menuId === anterior.id && db.platos.some(p => p.id === m.platoId && p.activo))
    .map(m => ({ platoId: m.platoId, stock: m.inicial ?? m.stock }))
  if (!platos.length) return false
  crearMenu(db, fecha, platos, anterior.nombre)
  return true
}

/** El menú en el que se trabaja: el que se vende ahora o, si la venta ya terminó, el siguiente. */
export const fechaEnCurso = (db: DB) => (db.momento === 'cerrado' ? siguienteHabil(db.fecha) : db.fecha)

/** Pone platos en el menú de un día; si ese menú todavía no existe, parte del anterior. */
export function ponerEnMenu(db: DB, fecha: string, platoIds: number[], porciones: number) {
  if (!menuDe(db, fecha) && !repetirMenu(db, fecha)) crearMenu(db, fecha, [])
  const menu = menuDe(db, fecha)!
  for (const id of platoIds) {
    if (!db.menuPlatos.some(m => m.menuId === menu.id && m.platoId === id)) agregarAlMenu(db, menu.id, id, porciones)
  }
}

export function ajustarStock(db: DB, mpId: number, stock: number) {
  const { mp, plato } = platoDe(db, mpId)
  if (!Number.isInteger(stock) || stock < mp.vendidos) falla(`${plato.nombre}: ya hay ${mp.vendidos} vendidas.`)
  mp.stock = stock
  // "Se acabó" deja el stock en lo vendido; eso no cambia las porciones que se preparan otro día.
  if (stock > mp.vendidos) mp.inicial = stock
}

export function agregarAlMenu(db: DB, menuId: number, platoId: number, stock: number) {
  if (db.menuPlatos.some(m => m.menuId === menuId && m.platoId === platoId)) falla('Ese plato ya está en el menú.')
  db.menuPlatos.push({ id: nextId(db, 'menuPlatos'), menuId, platoId, stock, inicial: stock, vendidos: 0 })
}

export function quitarDelMenu(db: DB, mpId: number) {
  const { mp, plato } = platoDe(db, mpId)
  if (mp.vendidos || db.tickets.some(t => t.lineas.some(l => l.mpId === mpId))) falla(`${plato.nombre} ya tiene pedidos: usa "Se acabó".`)
  db.menuPlatos = db.menuPlatos.filter(m => m.id !== mpId)
}

/** Un ticket anulado también se imprime (dice ANULADO) para que cocina y reparto lo retiren. */
export const porImprimir = (t: Ticket) => (t.anulado ? !t.anulacionImpresa : !t.impresiones)
/* ---------- Programar los menús de varios días ---------- */
/** Días de atención (lunes a viernes, sin feriados) entre dos fechas, ambas incluidas. */
export function diasHabiles(desde: string, hasta: string) {
  const dias: string[] = []
  for (let f = esHabil(desde) ? desde : siguienteHabil(desde); f <= hasta && dias.length < 100; f = siguienteHabil(f)) dias.push(f)
  return dias
}

function borrarMenu(db: DB, menu: { id: number }) {
  db.menuPlatos = db.menuPlatos.filter(m => m.menuId !== menu.id)
  db.menus = db.menus.filter(m => m.id !== menu.id)
}

/** Quita el menú de un día que todavía no se vende. */
export function quitarMenu(db: DB, fecha: string) {
  const menu = menuDe(db, fecha) ?? falla('Ese día no tiene menú.')
  if (fecha <= db.fecha) falla('Ese día ya está en venta o ya pasó: ajusta las porciones desde «Menú del día».')
  borrarMenu(db, menu)
}

/** Repite el menú de un día en todos los días de atención de un rango. Lo que ya se vende no se toca. */
export function copiarMenu(db: DB, deFecha: string, desde: string, hasta: string, reemplazar: boolean) {
  const origen = menuDe(db, deFecha) ?? falla('Ese día todavía no tiene menú.')
  const platos = db.menuPlatos.filter(m => m.menuId === origen.id && db.platos.some(p => p.id === m.platoId && p.activo))
    .map(m => ({ platoId: m.platoId, stock: m.inicial ?? m.stock }))
  if (!platos.length) falla('Ese menú no tiene platos.')
  return programar(db, platos, origen.nombre, desde, hasta, reemplazar, deFecha)
}

/** Pone los mismos platos en cada día de atención de un rango. Lo que ya se vende no se toca. */
function programar(db: DB, platos: PlatosMenu, nombre: string | undefined, desde: string, hasta: string, reemplazar: boolean, salvo?: string) {
  fijarFeriados(db.feriados)
  if (!desde || !hasta || hasta < desde) falla('Elige desde qué día y hasta qué día.')
  const dias = diasHabiles(desde, hasta).filter(f => f !== salvo && f >= db.fecha)
  if (!dias.length) falla('No hay días de atención por programar en ese rango.')
  if (dias.length > 62) falla('Elige un rango de hasta tres meses.')
  let creados = 0, cambiados = 0, saltados = 0
  for (const fecha of dias) {
    const actual = menuDe(db, fecha)
    if (actual) {
      if (!reemplazar || fecha <= db.fecha || db.menuPlatos.some(m => m.menuId === actual.id && m.vendidos)) { saltados++; continue }
      borrarMenu(db, actual)
      cambiados++
    } else creados++
    crearMenu(db, fecha, platos, nombre)
  }
  return { creados, cambiados, saltados }
}

/* ---------- Biblioteca de menús: se arman con nombre y luego se asignan a fechas ---------- */
/** Guarda los platos con un nombre. Si ya hay uno con ese nombre, se reemplazan sus platos. */
export function guardarEnBiblioteca(db: DB, nombre: string, platos: PlatosMenu) {
  const n = nombre.trim()
  if (!n) falla('Ponle un nombre al menú, por ejemplo «Menú A».')
  const con = armable(db, platos)
  const m = db.biblioteca.find(x => x.nombre.toLowerCase() === n.toLowerCase())
  if (m) {
    m.platos = con
    return { id: m.id, nuevo: false }
  }
  const id = nextId(db, 'biblioteca')
  db.biblioteca.push({ id, nombre: n, platos: con })
  return { id, nuevo: true }
}

export function renombrarEnBiblioteca(db: DB, id: number, nombre: string) {
  const n = nombre.trim()
  if (!n) falla('El nombre no puede quedar vacío.')
  if (db.biblioteca.some(m => m.id !== id && m.nombre.toLowerCase() === n.toLowerCase())) falla('Ya hay un menú con ese nombre en la biblioteca.')
  const m = db.biblioteca.find(x => x.id === id)!
  // Los días que vienen con ese menú cambian de nombre también.
  for (const dia of db.menus) if (dia.nombre === m.nombre && dia.fecha >= db.fecha) dia.nombre = n
  m.nombre = n
}

/** «Menú A», «Menú B»…: la primera letra libre. */
export const nombreLibre = (db: DB) => {
  const usados = new Set(db.biblioteca.map(m => m.nombre.toLowerCase()))
  const letra = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find(l => !usados.has(`menú ${l.toLowerCase()}`))
  return letra ? `Menú ${letra}` : ''
}

export function borrarDeBiblioteca(db: DB, id: number) {
  db.biblioteca = db.biblioteca.filter(m => m.id !== id)
}

/** Asigna un menú de la biblioteca a todos los días de atención de un rango. */
export function asignarMenu(db: DB, id: number, desde: string, hasta: string, reemplazar: boolean) {
  const m = db.biblioteca.find(x => x.id === id) ?? falla('Ese menú ya no está en la biblioteca.')
  const platos = m.platos.filter(x => db.platos.some(p => p.id === x.platoId && p.activo))
  if (!platos.length) falla('Ese menú no tiene platos activos.')
  return programar(db, platos, m.nombre, desde, hasta, reemplazar)
}

/* ---------- Feriados: no se atiende aunque sea de lunes a viernes ---------- */
export function marcarFeriado(db: DB, fecha: string, nombre: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) falla('Elige la fecha del feriado.')
  if (db.feriados.some(f => f.fecha === fecha)) falla('Ese día ya está marcado como feriado.')
  if (fecha <= db.fecha) falla('Ese día ya está en venta o ya pasó.')
  const menu = menuDe(db, fecha)
  if (menu && db.pedidos.some(p => p.menuId === menu.id)) falla('Ese día ya tiene pedidos: anúlalos antes de marcarlo como feriado.')
  if (menu) borrarMenu(db, menu)
  db.feriados = [...db.feriados, { fecha, nombre: nombre.trim() || 'Feriado' }].sort((a, b) => a.fecha.localeCompare(b.fecha))
  fijarFeriados(db.feriados)
}

export function quitarFeriado(db: DB, fecha: string) {
  if (fecha < db.fecha) falla('Ese feriado ya pasó.')
  db.feriados = db.feriados.filter(f => f.fecha !== fecha)
  fijarFeriados(db.feriados)
}

/* ---------- Promoción del mes ---------- */
/** La promoción que se anuncia hoy: si se cruzan dos, la que empezó después. */
export const promocionVigente = (db: DB, fecha = hoy()) =>
  db.promociones.filter(p => p.desde <= fecha && fecha <= p.hasta).sort((a, b) => b.desde.localeCompare(a.desde))[0]

export function guardarPromocion(db: DB, p: Omit<Promocion, 'id'> & { id?: number }) {
  const limpia = { titulo: p.titulo.trim(), premio: p.premio.trim(), comoParticipar: p.comoParticipar.trim(), desde: p.desde, hasta: p.hasta }
  if (!limpia.titulo) falla('Escribe el título, por ejemplo «Promoción de enero».')
  if (!limpia.comoParticipar) falla('Escribe cómo participar.')
  if (!limpia.desde || !limpia.hasta || limpia.hasta < limpia.desde) falla('Revisa las fechas: «hasta» no puede ser antes de «desde».')
  if (p.id) {
    const x = db.promociones.find(y => y.id === p.id) ?? falla('Esa promoción ya no existe.')
    Object.assign(x, limpia)
  } else db.promociones.push({ id: nextId(db, 'promociones'), ...limpia })
  db.promociones.sort((a, b) => a.desde.localeCompare(b.desde))
}

export function borrarPromocion(db: DB, id: number) {
  db.promociones = db.promociones.filter(p => p.id !== id)
}

/** Cuántos menús de cada forma se pueden armar todavía con lo que no se vendió. */
export function pendientesDeVenta(db: DB, menuId: number) {
  const quedan = (c: number) => platosDeParte(db, menuId, c).reduce((s, x) => s + Math.max(0, disponible(x.mp)), 0)
  return db.formulas.filter(f => f.activa).map(formula => {
    const veces = new Map<number, number>()
    formula.partes.forEach(c => veces.set(c, (veces.get(c) ?? 0) + 1))
    return { formula, n: Math.min(...[...veces].map(([c, k]) => Math.floor(quedan(c) / k))) }
  })
}

export function imprimir(db: DB, ticketIds: number[]) {
  for (const t of db.tickets) {
    if (!ticketIds.includes(t.id)) continue
    if (t.anulado) t.anulacionImpresa = true
    else t.impresiones += 1
  }
}

/* ---------- Carta: platos, formas de pedir y partes del menú ---------- */
export interface DatosPlato {
  id?: number; nombre: string; categoriaId: number; grupo: string; descripcion: string
  precio: number; foto?: string; presas: string; activo: boolean
}

/** Devuelve los platos guardados que quedan disponibles (uno por presa). */
export function guardarPlato(db: DB, d: DatosPlato): number[] {
  const nombre = d.nombre.trim() || falla('Escribe el nombre del plato.')
  const categoria = categoriaDe(db, d.categoriaId) ?? falla('Elige qué es: entrada, plato de fondo…')
  if (categoria.agregado && !(d.precio > 0)) falla('Los adicionales necesitan un precio.')
  const comun = {
    categoriaId: d.categoriaId, grupo: d.grupo.trim() || undefined, descripcion: d.descripcion.trim() || undefined,
    foto: d.foto, precio: categoria.agregado ? d.precio : undefined, activo: d.activo,
  }
  const presas = [...new Set(d.presas.split(',').map(s => s.trim()).filter(Boolean))]
  const actual = db.platos.find(p => p.id === d.id)
  // Las presas de un mismo plato comparten nombre, foto y descripción: se editan juntas.
  const hermanos = actual ? db.platos.filter(p => (actual.familia ? p.familia === actual.familia : p.id === actual.id)) : []
  if (db.platos.some(p => !hermanos.includes(p) && (p.familia ?? p.nombre).toLowerCase() === nombre.toLowerCase())) falla(`"${nombre}" ya existe.`)
  const crear = (datos: Omit<DB['platos'][number], 'id'>) => {
    const id = nextId(db, 'platos')
    db.platos.push({ id, ...datos })
    return id
  }
  if (!presas.length) {
    if (actual?.familia) falla('Deja al menos una presa, o apaga el plato.')
    if (!actual) return [crear({ ...comun, nombre })]
    Object.assign(actual, comun, { nombre })
    return d.activo ? [actual.id] : []
  }
  const deLaPresa = (v: string) => ({ ...comun, nombre: `${nombre} (${v.toLowerCase()})`, familia: nombre, variante: v })
  const ids = presas.map((v, i) => {
    const h = hermanos.find(p => p.variante?.toLowerCase() === v.toLowerCase()) ?? (i === 0 && actual && !actual.familia ? actual : undefined)
    if (!h) return crear(deLaPresa(v))
    Object.assign(h, deLaPresa(v))
    return h.id
  })
  for (const h of hermanos) {
    if (h.variante && !presas.some(v => v.toLowerCase() === h.variante!.toLowerCase())) Object.assign(h, deLaPresa(h.variante), { activo: false })
  }
  return d.activo ? ids : []
}

export function guardarFormula(db: DB, f: Omit<Formula, 'id'> & { id?: number }) {
  const nombre = f.nombre.trim() || falla('Ponle un nombre.')
  if (!(f.precio > 0)) falla('Indica el precio.')
  if (!f.partes.length) falla('Elige al menos una sección.')
  const orden = (id: number) => categoriaDe(db, id)!.orden
  const datos = { ...f, nombre, partes: [...f.partes].sort((a, b) => orden(a) - orden(b)) }
  const actual = db.formulas.find(x => x.id === f.id)
  if (actual) Object.assign(actual, datos)
  else db.formulas.push({ ...datos, id: nextId(db, 'formulas') })
}

export function borrarFormula(db: DB, id: number) {
  db.formulas = db.formulas.filter(f => f.id !== id)
}

export function guardarCategoria(db: DB, c: Pick<Categoria, 'nombre' | 'agregado'> & { id?: number }) {
  const nombre = c.nombre.trim() || falla('Escribe el nombre.')
  if (db.categorias.some(x => x.id !== c.id && x.nombre.toLowerCase() === nombre.toLowerCase())) falla(`"${nombre}" ya existe.`)
  const actual = db.categorias.find(x => x.id === c.id)
  if (actual) actual.nombre = nombre
  else db.categorias.push({ id: nextId(db, 'categorias'), nombre, agregado: c.agregado, orden: Math.max(0, ...db.categorias.map(x => x.orden)) + 1 })
}

export function moverCategoria(db: DB, id: number, paso: -1 | 1) {
  const lista = categorias(db)
  const i = lista.findIndex(c => c.id === id)
  const otra = lista[i + paso]
  if (!otra) return
  const actual = lista[i]
  ;[actual.orden, otra.orden] = [otra.orden, actual.orden]
  const orden = (c: number) => categoriaDe(db, c)!.orden
  for (const f of db.formulas) f.partes.sort((a, b) => orden(a) - orden(b))
}

export function borrarCategoria(db: DB, id: number) {
  if (db.platos.some(p => p.categoriaId === id)) falla('Tiene platos: primero cámbialos de sección.')
  if (db.formulas.some(f => f.partes.includes(id))) falla('Hay un menú que la usa.')
  db.categorias = db.categorias.filter(c => c.id !== id)
}

export function crearEdificio(db: DB, nombre: string, puntoId: number) {
  if (!nombre.trim()) falla('Escribe el nombre del edificio.')
  if (db.edificios.some(e => e.nombre.toLowerCase() === nombre.trim().toLowerCase())) falla('Ese edificio ya existe.')
  db.edificios.push({ id: nextId(db, 'edificios'), puntoId, nombre: nombre.trim(), activo: true })
}

/** Al reservar se elige un edificio: un lugar nuevo nace con uno que lleva su mismo nombre. */
export function crearPunto(db: DB, nombre: string, hora: string) {
  if (!nombre.trim()) falla('Escribe el nombre del punto de entrega.')
  if (db.puntos.some(p => p.nombre.toLowerCase() === nombre.trim().toLowerCase())) falla('Ese lugar ya existe.')
  const id = nextId(db, 'puntos')
  db.puntos.push({ id, nombre: nombre.trim(), hora })
  if (!db.edificios.some(e => e.nombre.toLowerCase() === nombre.trim().toLowerCase())) crearEdificio(db, nombre, id)
}

/* ---------- Visitas y reclamos ---------- */
const ETAPAS: Etapa[] = ['vio_menu', 'armo_pedido', 'inicio_datos', 'confirmo']
export function visita(db: DB) {
  const id = nextId(db, 'visitas')
  db.visitas.push({ id, etapa: 'vio_menu', fecha: db.fecha })
  return id
}
export function etapaVisita(db: DB, id: number, etapa: Etapa) {
  const v = db.visitas.find(x => x.id === id)
  if (v && ETAPAS.indexOf(etapa) > ETAPAS.indexOf(v.etapa)) v.etapa = etapa
}

export function registrarReclamo(db: DB, r: Omit<Reclamo, 'id' | 'codigo' | 'at' | 'atendido'>) {
  if (!r.nombre.trim() || !r.documento.trim() || !r.contacto.trim() || r.detalle.trim().length < 10) falla('Completa nombre, documento, contacto y el detalle (mínimo 10 letras).')
  const id = nextId(db, 'reclamos')
  const codigo = `LR-${String(id).padStart(5, '0')}`
  db.reclamos.unshift({ ...r, id, codigo, at: ahora(), atendido: false })
  alerta(db, 'reclamo', `${r.tipo} ${codigo} de ${r.nombre}.`)
  return codigo
}
