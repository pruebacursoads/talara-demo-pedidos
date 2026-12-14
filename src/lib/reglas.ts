// Reglas del negocio. Cada función recibe un BORRADOR de la base; si lanza ErrorNegocio,
// el almacén descarta el borrador completo (equivale a un ROLLBACK).
import type { DB, Estado, Etapa, Linea, MenuPlato, Pedido, Reclamo, Rol, Ticket } from './types'
import { ErrorNegocio } from './types'
import { ahora, fechaCorta, soles } from './fechas'

const nextId = (db: DB, tabla: string) => (db.seq[tabla] = (db.seq[tabla] ?? 0) + 1)
const falla = (mensaje: string): never => { throw new ErrorNegocio(mensaje) }

export const disponible = (m: MenuPlato) => m.stock - m.vendidos
export const platoDe = (db: DB, mpId: number) => {
  const mp = db.menuPlatos.find(x => x.id === mpId) ?? falla('Ese plato ya no está en el menú.')
  return { mp, plato: db.platos.find(p => p.id === mp.platoId)! }
}
export const precioSuelto = (db: DB, rol: Rol) =>
  rol === 'entrada' ? db.config.precioEntrada : rol === 'fondo' ? db.config.precioFondo : db.config.precioAdicional

export const menuDe = (db: DB, fecha: string) => db.menus.find(m => m.fecha === fecha)
export const platosDeMenu = (db: DB, menuId: number) =>
  db.menuPlatos.filter(m => m.menuId === menuId).map(mp => ({ mp, plato: db.platos.find(p => p.id === mp.platoId)! }))

export const lugarDe = (db: DB, p: Pick<Pedido, 'puntoId' | 'edificioId'>) => {
  const punto = db.puntos.find(x => x.id === p.puntoId)!
  const edificio = db.edificios.find(x => x.id === p.edificioId)
  return { punto, edificio, texto: edificio ? edificio.nombre : punto.nombre }
}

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

export interface Comida { entrada?: number; fondo?: number; extra?: number } // ids de menuPlatos
export interface PedidoNuevo {
  origen: 'web' | 'vehiculo'; comidas: Comida[]; puntoId: number; edificioId?: number; nombre: string; celular?: string
  observaciones?: string; dispositivo?: string; usarPremio?: boolean; aceptaMarketing?: boolean
}

export const precioComida = (db: DB, menuPrecio: number, c: Comida) => {
  const base = c.entrada && c.fondo ? menuPrecio : c.fondo ? db.config.precioFondo : db.config.precioEntrada
  return base + (c.extra ? db.config.precioAdicional : 0)
}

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
  if (!n.comidas.length) falla('Agrega al menos un menú o un plato.')
  if (n.comidas.length > 10) falla('El máximo es 10 comidas por pedido. Escríbenos para pedidos grandes.')
  const web = n.origen === 'web'
  let celular: string | undefined
  if (web) {
    if (db.momento !== 'abierto') falla(`Las reservas cierran a las ${db.config.horaCierre}.`)
    if (!n.nombre.trim()) falla('Escribe tu nombre.')
    celular = (n.celular ?? '').replace(/\D/g, '').replace(/^51(?=9\d{8}$)/, '')
    if (!/^9\d{8}$/.test(celular)) falla('Revisa tu celular: son 9 dígitos y empieza con 9.')
    if (!db.edificios.some(e => e.id === n.edificioId && e.puntoId === n.puntoId && e.activo)) falla('Elige tu edificio.')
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

  const pedido: Pedido = {
    id: nextId(db, 'pedidos'), codigo: codigoNuevo(db), origen: n.origen, clienteId, menuId: menu.id, fecha: menu.fecha,
    puntoId: n.puntoId, edificioId: n.edificioId, nombre: web ? n.nombre.trim() : n.nombre || 'Venta en vehículo', celular,
    observaciones: n.observaciones?.trim() || undefined, total: 0, descuento: 0,
    estado: web ? 'reservado' : 'entregado', creadoAt: ahora(), dispositivo: n.dispositivo,
  }
  db.pedidos.unshift(pedido)

  let premio = !!n.usarPremio
  for (const c of n.comidas) {
    if (!c.entrada && !c.fondo) falla('Cada comida necesita una entrada o un fondo.')
    const lineas: Linea[] = []
    const agregar = (mpId: number, rol: Rol) => {
      const { plato, mp } = platoDe(db, mpId)
      if (plato.rol !== rol || mp.menuId !== menu.id) falla('Hay un plato que no corresponde al menú de hoy.')
      reservar(db, mpId, 1)
      lineas.push({ mpId, rol, nombre: plato.nombre, cantidad: 1 })
    }
    if (c.entrada) agregar(c.entrada, 'entrada')
    if (c.fondo) agregar(c.fondo, 'fondo')
    if (c.extra) agregar(c.extra, 'adicional')
    const clave = `ticket:${menu.fecha}`
    const t: Ticket = {
      id: nextId(db, 'tickets'), pedidoId: pedido.id, fecha: menu.fecha, numero: nextId(db, clave),
      tipo: c.entrada && c.fondo ? 'menu' : 'suelto', lineas, precio: precioComida(db, menu.precio, c), descuento: 0, anulado: false, impresiones: 0,
    }
    if (premio && t.tipo === 'menu') {
      const f = db.fidelidad.find(x => x.clienteId === clienteId)
      if (!esSuyo || !f || f.disponibles < 1) falla('No hay un menú gratis disponible.')
      f!.disponibles -= 1
      t.descuento = menu.precio
      premio = false
    }
    db.tickets.push(t)
    pedido.total += t.precio - t.descuento
    pedido.descuento += t.descuento
  }
  if (pedido.observaciones) alerta(db, 'observacion', `${pedido.codigo} (${pedido.nombre}) pide: "${pedido.observaciones}".`)
  return pedido
}

export function anular(db: DB, pedidoId: number, por: 'cliente' | 'negocio', motivo: string) {
  const p = db.pedidos.find(x => x.id === pedidoId)!
  if (p.estado === 'anulado' || p.estado === 'entregado') falla('Este pedido ya no se puede anular.')
  if (por === 'cliente' && (db.momento !== 'abierto' || p.estado !== 'reservado' || p.fecha !== db.fecha)) {
    falla(`Las anulaciones desde la web son hasta las ${db.config.horaCierre}. Escríbenos por WhatsApp.`)
  }
  for (const t of db.tickets.filter(x => x.pedidoId === p.id && !x.anulado)) {
    for (const l of t.lineas) platoDe(db, l.mpId).mp.vendidos -= l.cantidad
    t.anulado = true
    if (t.descuento) {
      const f = db.fidelidad.find(x => x.clienteId === p.clienteId)
      if (f) f.disponibles += 1
    }
  }
  p.estado = 'anulado'
  p.anuladoPor = por
  p.motivo = motivo
  alerta(db, 'anulacion', `${p.codigo} (${p.nombre}) anulado por el ${por}. ${soles(p.total)}.`)
}

const ORDEN: Estado[] = ['reservado', 'en_preparacion', 'listo', 'entregado']
export const SIGUIENTE: Partial<Record<Estado, Estado>> = { reservado: 'en_preparacion', en_preparacion: 'listo', listo: 'entregado' }

export function avanzar(db: DB, pedidoId: number, a: Estado) {
  const p = db.pedidos.find(x => x.id === pedidoId)!
  if (ORDEN.indexOf(a) <= ORDEN.indexOf(p.estado) || p.estado === 'anulado' || p.estado === 'entregado') falla('El pedido no puede volver a un estado anterior.')
  p.estado = a
  if (a !== 'entregado' || !p.clienteId || !db.config.fidelidad) return
  const menus = db.tickets.filter(t => t.pedidoId === p.id && !t.anulado && t.tipo === 'menu' && !t.descuento).length
  if (!menus) return
  let f = db.fidelidad.find(x => x.clienteId === p.clienteId)
  if (!f) db.fidelidad.push((f = { clienteId: p.clienteId, acumulados: 0, disponibles: 0 }))
  const total = f.acumulados + menus
  f.disponibles += Math.floor(total / db.config.premioCada)
  f.acumulados = total % db.config.premioCada
}

export function publicarMenu(db: DB, fecha: string, precio: number, refresco: string, platos: { platoId: number; stock: number }[]) {
  if (menuDe(db, fecha)) falla('El menú de ese día ya está publicado. Ajusta el stock en la otra pestaña.')
  if (!(precio > 0)) falla('Indica el precio del menú.')
  const con = platos.filter(p => p.stock > 0)
  const hay = (rol: Rol) => con.some(x => db.platos.find(p => p.id === x.platoId)!.rol === rol)
  if (!hay('entrada') || !hay('fondo')) falla('El menú necesita al menos una entrada y un plato de fondo con stock.')
  const id = nextId(db, 'menus')
  db.menus.push({ id, fecha, precio, refresco: refresco.trim() || 'Refresco del día' })
  for (const p of con) db.menuPlatos.push({ id: nextId(db, 'menuPlatos'), menuId: id, platoId: p.platoId, stock: p.stock, vendidos: 0 })
}

export function ajustarStock(db: DB, mpId: number, stock: number) {
  const { mp, plato } = platoDe(db, mpId)
  if (!Number.isInteger(stock) || stock < mp.vendidos) falla(`${plato.nombre}: ya hay ${mp.vendidos} vendidas.`)
  mp.stock = stock
}

export function imprimir(db: DB, ticketIds: number[]) {
  for (const t of db.tickets) if (ticketIds.includes(t.id)) t.impresiones += 1
}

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

export function crearPlato(db: DB, nombre: string, rol: Rol, variantes: string) {
  const base = nombre.trim() || falla('Escribe el nombre del plato.')
  const lista = variantes.split(',').map(v => v.trim()).filter(Boolean)
  for (const v of lista.length ? lista : [undefined]) {
    const completo = v ? `${base} (${v.toLowerCase()})` : base
    if (db.platos.some(p => p.nombre.toLowerCase() === completo.toLowerCase())) falla(`"${completo}" ya existe.`)
    db.platos.push({ id: nextId(db, 'platos'), nombre: completo, rol, familia: v ? base : undefined, variante: v, activo: true })
  }
}

export function crearEdificio(db: DB, nombre: string, puntoId: number) {
  if (!nombre.trim()) falla('Escribe el nombre del edificio.')
  if (db.edificios.some(e => e.nombre.toLowerCase() === nombre.trim().toLowerCase())) falla('Ese edificio ya existe.')
  db.edificios.push({ id: nextId(db, 'edificios'), puntoId, nombre: nombre.trim(), activo: true })
}
