// Datos de partida: platos, precios, puntos y edificios de 02_datos_prueba.sql. Personas y pedidos ficticios.
import type { DB, Rol } from './types'
import { diaHabilAnterior, hoy, siguienteHabil } from './fechas'
import { anular, avanzar, registrarPedido, type Comida } from './reglas'

export const VERSION = 10
/** Navegador ficticio de la clienta frecuente (para mostrar fidelidad en la demo). */
export const TOKEN_FRECUENTE = 'demo-frecuente'

export function crearBaseInicial(): DB {
  const fecha = siguienteHabil(hoy())
  const db: DB = {
    version: VERSION, fecha, momento: 'abierto', seq: {},
    config: {
      precioMenu: 13, precioEntrada: 4, precioFondo: 11, precioAdicional: 4, umbral: 5, fidelidad: true, premioCada: 10,
      horaPublica: '16:00', horaCierre: '11:00', vehiculoHasta: '14:00', whatsapp: '',
    },
    platos: [], edificios: [], menus: [], menuPlatos: [], clientes: [], dispositivos: [], pedidos: [], tickets: [], fidelidad: [],
    alertas: [], visitas: [], reclamos: [], historico: [],
    puntos: [{ id: 1, nombre: 'Olguín / QUBO', hora: '13:00' }, { id: 2, nombre: 'Derby / Lima Central Tower', hora: '14:00' }],
  }
  const plato = (nombre: string, rol: Rol, extra: { descripcion?: string; familia?: string; variante?: string } = {}) => {
    const id = db.platos.length + 1
    db.platos.push({ id, nombre, rol, activo: true, ...extra })
    return id
  }
  const presas = (familia: string) => ['Pierna', 'Pecho', 'Encuentro'].map(v => plato(`${familia} (${v.toLowerCase()})`, 'fondo', { familia, variante: v }))

  const causa = plato('Causa de atún', 'entrada'), palta = plato('Ensalada de palta', 'entrada'), tequenos = plato('Tequeños', 'entrada')
  const fresca = plato('Ensalada fresca', 'entrada', { descripcion: 'Lechuga, tomate, zanahoria, pepino y aliño' })
  plato('Crema de rocoto', 'entrada')
  const arroz = presas('Arroz con pollo'), estofado = presas('Estofado de pollo')
  const chicharron = plato('Chicharrón de pescado', 'fondo'), lomo = plato('Lomo saltado', 'fondo'), caucau = plato('Cau cau de pollo', 'fondo')
  plato('Fetuchini chifa cau cau', 'fondo'); plato('Ensalada rusa con pollo al horno', 'fondo')
  const filete = plato('Filete de pollo adicional', 'adicional', { descripcion: 'Porción extra, en envase aparte' })

  ;[[1, '373'], [1, '335'], [1, '325']].forEach(([p, n], i) => db.edificios.push({ id: i + 1, puntoId: p as number, nombre: `Olguín ${n}`, activo: true }))
  ;['250', '254'].forEach((n, i) => db.edificios.push({ id: 4 + i, puntoId: 2, nombre: `Derby ${n}`, activo: true }))

  db.menus.push({ id: 1, fecha, precio: 13, refresco: 'Chicha morada' })
  const mp: Record<number, number> = {}
  const cargar = (platoId: number, stock: number) => {
    const id = db.menuPlatos.length + 1
    db.menuPlatos.push({ id, menuId: 1, platoId, stock, vendidos: 0 })
    mp[platoId] = id
  }
  ;[causa, palta, tequenos, fresca].forEach(p => cargar(p, 30))
  arroz.forEach(p => cargar(p, 10))
  estofado.forEach(p => cargar(p, 8))
  cargar(lomo, 14); cargar(chicharron, 10); cargar(caucau, 7); cargar(filete, 10)
  db.seq = { platos: db.platos.length, edificios: 5, menus: 1, menuPlatos: db.menuPlatos.length }

  const m = (e: number, f: number, x = false): Comida => ({ entrada: mp[e], fondo: mp[f], extra: x ? mp[filete] : undefined })
  const gente: [string, number, Comida[], string?][] = [
    ['Ana Torres', 1, [m(causa, arroz[1])]],
    ['Pedro Ruiz', 2, [m(palta, lomo), m(causa, lomo)]],
    ['Luis Campos', 1, [m(tequenos, chicharron)], 'Sin ají, por favor'],
    ['Carla Díaz', 4, [m(fresca, caucau, true)]],
    ['Jorge Salas', 5, [m(causa, estofado[0])]],
    ['Rosa Medina', 2, [m(tequenos, arroz[0]), m(palta, arroz[2])]],
    ['Diego Paredes', 4, [m(causa, lomo)]],
    ['Lucía Vargas', 3, [m(palta, caucau)]],
    ['Marco León', 1, [m(fresca, lomo), m(causa, chicharron), m(tequenos, caucau)]],
    ['Elena Soto', 5, [m(palta, estofado[1])]],
    ['Raúl Ortiz', 4, [{ fondo: mp[lomo] }]],
    ['Sofía Ríos', 1, [m(tequenos, lomo)]],
  ]
  const hechos = gente.map(([nombre, edificioId, comidas, observaciones], i) =>
    registrarPedido(db, {
      origen: 'web', nombre, celular: `9000000${String(i + 1).padStart(2, '0')}`, edificioId, comidas, observaciones,
      puntoId: edificioId <= 3 ? 1 : 2, dispositivo: i === 0 ? TOKEN_FRECUENTE : `demo-${i}`,
    }))
  avanzar(db, hechos[1].id, 'en_preparacion')
  avanzar(db, hechos[3].id, 'listo')
  anular(db, hechos[9].id, 'cliente', 'Cambio de planes')
  db.fidelidad = [{ clienteId: hechos[0].clienteId!, acumulados: 7, disponibles: 1 }]
  db.tickets.slice(0, 6).forEach(t => { t.impresiones = 1 })

  const etapas = ['vio_menu', 'vio_menu', 'armo_pedido', 'vio_menu', 'inicio_datos', 'armo_pedido', 'vio_menu'] as const
  etapas.forEach(etapa => db.visitas.push({ id: db.visitas.length + 1, etapa, fecha }))
  hechos.forEach(() => db.visitas.push({ id: db.visitas.length + 1, etapa: 'confirmo', fecha }))
  db.seq.visitas = db.visitas.length

  let f = fecha
  for (const [menus, venta] of [[41, 552], [47, 629], [39, 521], [44, 590], [36, 486]]) {
    f = diaHabilAnterior(f)
    db.historico.unshift({ fecha: f, menus, venta })
  }
  return db
}
