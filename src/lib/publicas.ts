// Lo que puede hacer y ver cualquiera desde la web, sin la clave del equipo.
// Lo usan el navegador (demo sin servidor) y el servidor (demo compartida).
import type { DB, Etapa, Pedido, Reclamo } from './types.js'
import { ErrorNegocio } from './types.js'
import { anular, anularTicket, clienteDelDispositivo, etapaVisita, registrarPedido, registrarReclamo, visita, type PedidoNuevo } from './reglas.js'

export interface Publicas {
  visita: { args: []; valor: number }
  etapaVisita: { args: [id: number, etapa: Etapa]; valor: void }
  registrarPedido: { args: [pedido: PedidoNuevo]; valor: Pedido }
  registrarReclamo: { args: [reclamo: Omit<Reclamo, 'id' | 'codigo' | 'at' | 'atendido'>]; valor: string }
  anular: { args: [pedidoId: number]; valor: void }
  anularTicket: { args: [ticketId: number]; valor: void }
}

const MOTIVO = 'Anulado desde la web'
const corto = (s: unknown, n: number) => String(s ?? '').slice(0, n)

const esSuyo = (db: DB, token: string, p: Pedido) => p.dispositivo === token || (!!p.clienteId && clienteDelDispositivo(db, token)?.id === p.clienteId)
function exigirSuyo(db: DB, token: string, pedidoId: number) {
  const p = db.pedidos.find(x => x.id === pedidoId)
  if (!p || !esSuyo(db, token, p)) throw new ErrorNegocio('No encontramos ese pedido.')
}

export const PUBLICAS: { [K in keyof Publicas]: (db: DB, token: string, ...args: Publicas[K]['args']) => Publicas[K]['valor'] } = {
  visita: db => visita(db),
  etapaVisita: (db, _token, id, etapa) => etapaVisita(db, id, etapa),
  // Desde fuera solo se registran reservas web: la venta en vehículo es del equipo.
  registrarPedido: (db, token, n) => registrarPedido(db, {
    ...n, origen: 'web', dispositivo: token, nombre: corto(n.nombre, 60), observaciones: corto(n.observaciones, 200),
  }),
  registrarReclamo: (db, _token, r) => registrarReclamo(db, {
    tipo: r.tipo === 'Queja' ? 'Queja' : 'Reclamo', nombre: corto(r.nombre, 80), documento: corto(r.documento, 20),
    contacto: corto(r.contacto, 80), pedido: corto(r.pedido, 40), detalle: corto(r.detalle, 1000), solicita: corto(r.solicita, 500),
  }),
  anular: (db, token, pedidoId) => {
    exigirSuyo(db, token, pedidoId)
    anular(db, pedidoId, 'cliente', MOTIVO)
  },
  anularTicket: (db, token, ticketId) => {
    exigirSuyo(db, token, db.tickets.find(t => t.id === ticketId)?.pedidoId ?? 0)
    anularTicket(db, ticketId, 'cliente', MOTIVO)
  },
}

/** La base que recibe quien no es del equipo: el menú y sus propios pedidos, nada de otras personas. */
export function vistaPublica(db: DB, token: string, celular = ''): DB {
  const yo = clienteDelDispositivo(db, token)
  const pedidos = db.pedidos.filter(p => esSuyo(db, token, p))
  const mios = new Set(pedidos.map(p => p.id))
  // Con un celular completo se sabe si ganó un sorteo y si ya lo usó ese día, sin nombres.
  const premios = db.premios.filter(p => p.celular === celular).map(p => ({ ...p, nombre: '', motivo: '' }))
  const conPremio = new Set(premios.map(p => p.id))
  return {
    ...db,
    config: { ...db.config, usuarios: [] }, // los celulares del equipo no salen en la web pública
    pedidos,
    tickets: db.tickets.flatMap(t => (mios.has(t.pedidoId) ? [t] : t.premioId && conPremio.has(t.premioId) ? [{ ...t, pedidoId: 0, lineas: [] }] : [])),
    clientes: yo ? [yo] : [],
    dispositivos: yo ? [{ token, clienteId: yo.id }] : [],
    fidelidad: yo ? db.fidelidad.filter(f => f.clienteId === yo.id) : [],
    premios, alertas: [], visitas: [], reclamos: [], historico: [], biblioteca: [],
  }
}
