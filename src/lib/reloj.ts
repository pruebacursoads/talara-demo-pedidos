// Todo lo que pasa solo según la hora de Lima: publicar, cerrar reservas, salir a reparto,
// cerrar la venta y pasar al siguiente día. Lo ejecutan el navegador (demo sin servidor) y el servidor.
import type { Config, DB, Momento } from './types.js'
import { aFecha, diaHabilAnterior, esHabil, fijarFeriados, iso, siguienteHabil } from './fechas.js'
import { cambiarMomento, menuDe, porEntregar, repetirMenu, salirAlPunto, llegarAlPunto, avanzar, cerrarReservas } from './reglas.js'

/** Valores de partida de lo que se configura desde la intranet. Si a una base le falta alguno, se completa solo. */
export const AJUSTES = {
  cierreAuto: true, salidaAuto: true, minutosSalida: 30, llegadaAuto: true, entregaAuto: true, repetirMenu: true,
  portadaTitulo: '¡Degusta la comida de TALARA!',
  portadaTexto: 'Menú del día recién hecho. Reserva en un minuto, te lo llevamos a tu oficina y pagas al recibir.',
  promoActiva: true,
  formasPago: ['Efectivo', 'Yape 991633186', 'Tarjeta de Alimentos', 'Tarjetas de crédito y débito'],
  razonSocial: 'TALARA PE EIRL', ruc: 'En trámite', direccion: 'Calle Madrid 304 – Urb. Mayorazgo – ATE', correo: 'talara4526@gmail.com',
  usuarios: [
    { id: 1, usuario: 'admin', nombre: 'Santiago Martínez', perfil: 'Administrador' as const, celular: '902426127', activo: true },
    { id: 2, usuario: 'operario', nombre: 'Santiago Martínez', perfil: 'Operador' as const, celular: '902426127', activo: true },
  ],
}

const pad = (n: number) => String(n).padStart(2, '0')
const horaDeReloj = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
/** "12:00" menos 30 minutos es "11:30". */
export const restarMinutos = (hora: string, minutos: number) => {
  const [h, m] = hora.split(':').map(Number)
  const t = Math.max(0, h * 60 + m - minutos)
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`
}
/** "15:00" más 30 minutos es "15:30". */
export const sumarMinutos = (hora: string, minutos: number) => restarMinutos(hora, -minutos)
/** Lo que llegó a su punto queda como entregado media hora después (y nunca antes de que termine la venta). */
export const MINUTOS_ENTREGA = 30
const instante = (fecha: string, hora: string) => {
  const d = aFecha(fecha)
  const [h, m] = hora.split(':').map(Number)
  d.setHours(h, m, 0, 0)
  return d
}

/** Qué día de entrega se atiende y en qué momento va, según la hora. */
export function segunReloj(c: Config, ahora: Date): { fecha: string; momento: Momento } {
  const dia = iso(ahora)
  const hora = horaDeReloj(ahora)
  if (esHabil(dia)) {
    if (hora < c.horaCierre) return { fecha: dia, momento: 'abierto' }
    if (hora < c.vehiculoHasta) return { fecha: dia, momento: 'vehiculo' }
    if (c.publicacionActiva && hora < c.horaPublica) return { fecha: dia, momento: 'cerrado' }
  }
  // Lo de hoy terminó (o es fin de semana): toca el siguiente día de atención.
  const fecha = siguienteHabil(dia)
  const publicado = !c.publicacionActiva || dia > diaHabilAnterior(fecha) || hora >= c.horaPublica
  return { fecha, momento: publicado ? 'abierto' : 'previo' }
}

/** Dentro de un mismo día el momento solo avanza: un cierre hecho a mano no se deshace solo. */
const RANGO: Record<Momento, number> = { previo: 0, abierto: 1, vehiculo: 2, cerrado: 3 }

function completar(db: DB) {
  let cambio = false
  for (const [k, v] of Object.entries(AJUSTES)) {
    if ((db.config as unknown as Record<string, unknown>)[k] === undefined) {
      (db.config as unknown as Record<string, unknown>)[k] = structuredClone(v)
      cambio = true
    }
  }
  return cambio
}

/** Sin `hora` entrega todo lo que salió (al cambiar de día); con `hora`, solo los puntos cuya entrega ya pasó. */
function entregarPendientes(db: DB, hora?: string) {
  if (!db.config.entregaAuto) return false
  const ya = (puntoId: number) => {
    const p = db.puntos.find(x => x.id === puntoId)
    return !hora || (hora >= db.config.vehiculoHasta && (!p || hora >= sumarMinutos(p.hora, MINUTOS_ENTREGA)))
  }
  let cambio = false
  for (const p of porEntregar(db)) {
    if ((p.estado === 'en_camino' || p.estado === 'en_puerta') && ya(p.puntoId)) { avanzar(db, p.id, 'entregado'); cambio = true }
  }
  return cambio
}

/** Antes de pasar a otro día se termina el que estaba y queda en los reportes. */
function cerrarDia(db: DB) {
  if (db.momento !== 'cerrado') {
    cerrarReservas(db)
    if (db.config.salidaAuto) db.puntos.forEach(p => salirAlPunto(db, p.id))
    entregarPendientes(db)
  }
  const tickets = db.tickets.filter(t => t.fecha === db.fecha && !t.anulado)
  if (tickets.length && !db.historico.some(h => h.fecha === db.fecha)) {
    const venta = db.pedidos.filter(p => p.fecha === db.fecha && p.estado !== 'anulado').reduce((s, p) => s + p.total, 0)
    db.historico = [...db.historico, { fecha: db.fecha, menus: tickets.length, venta }].slice(-10)
  }
}

function proximoCambio(db: DB, ahora: Date) {
  const c = db.config
  const hoy = iso(ahora)
  const horas = [c.horaCierre, c.vehiculoHasta, c.horaPublica, ...db.puntos.flatMap(p => [restarMinutos(p.hora, c.minutosSalida), p.hora, sumarMinutos(p.hora, MINUTOS_ENTREGA)])]
  const manana = instante(hoy, '00:00')
  manana.setDate(manana.getDate() + 1)
  const futuros = [...horas.map(h => instante(hoy, h)), manana].filter(t => t > ahora)
  return new Date(Math.min(...futuros.map(t => t.getTime()))).toISOString()
}

/** Pone la base al día con la hora. Devuelve true si cambió algo. */
export function automatizar(db: DB, ahora = new Date()): boolean {
  fijarFeriados(db.feriados)
  let cambio = completar(db)
  const dia = iso(ahora)
  const c = db.config
  // Simular un momento desde la demo dura solo el día en que se eligió.
  if (db.simulado && db.simulado !== dia) {
    db.simulado = undefined
    cambio = true
  }
  if (!db.simulado) {
    const meta = segunReloj(c, ahora)
    if (meta.fecha > db.fecha) {
      cerrarDia(db)
      db.fecha = meta.fecha
      db.momento = 'previo'
      cambio = true
    }
    if (meta.fecha === db.fecha) {
      // Se repite recién cuando ya no queda tiempo de prepararlo: la víspera a la hora de publicación.
      const vence = db.fecha === dia || dia > diaHabilAnterior(db.fecha) || horaDeReloj(ahora) >= c.horaPublica
      if (c.repetirMenu && vence && meta.momento !== 'cerrado' && !menuDe(db, db.fecha) && repetirMenu(db)) cambio = true
      let momento = meta.momento
      if (momento === 'vehiculo' && !c.cierreAuto) momento = 'abierto'
      if (momento === 'abierto' && !menuDe(db, db.fecha)) momento = 'previo'
      if (RANGO[momento] > RANGO[db.momento]) {
        cambiarMomento(db, momento)
        cambio = true
      }
    }
    // Los puntos con hora después de la venta en el vehículo también se siguen por hora.
    const enRuta = db.fecha === dia && (db.momento === 'vehiculo' || db.momento === 'cerrado')
    if (c.salidaAuto && enRuta) {
      for (const p of db.puntos) if (horaDeReloj(ahora) >= restarMinutos(p.hora, c.minutosSalida) && salirAlPunto(db, p.id)) cambio = true
    }
    // A la hora de cada punto, lo que iba en camino pasa a «Llegó a tu destino».
    if (c.llegadaAuto && enRuta) {
      for (const p of db.puntos) if (horaDeReloj(ahora) >= p.hora && llegarAlPunto(db, p.id)) cambio = true
    }
    if (db.fecha === dia && db.momento === 'cerrado' && entregarPendientes(db, horaDeReloj(ahora))) cambio = true
  }
  const proximo = proximoCambio(db, ahora)
  if (proximo !== db.proximo) {
    db.proximo = proximo
    cambio = true
  }
  return cambio
}

/** Control de la demo: ver la web en otro momento del día sin esperar la hora. */
export function simular(db: DB, momento: Momento | 'auto') {
  if (momento === 'auto') {
    db.simulado = undefined
    db.momento = 'previo'
    automatizar(db)
    return
  }
  db.simulado = iso(new Date())
  cambiarMomento(db, momento)
}
