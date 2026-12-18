// Datos de partida: platos, precios, puntos y edificios de 02_datos_prueba.sql. Personas y pedidos ficticios.
// Solo hay tres formas de pedir (Menú completo, Solo segundo, Solo entrada) y los adicionales; todo se cambia desde la intranet.
import type { DB, Feriado, Plato } from './types.js'
import { diaHabilAnterior, fijarFeriados, iso, siguienteHabil } from './fechas.js'
import { AJUSTES, automatizar, segunReloj } from './reloj.js'
import { anular, registrarPedido, type Comida } from './reglas.js'

export const VERSION = 15

/** Feriados nacionales del Perú (calendario vigente al 18-dic-2026). La administradora agrega o quita los que cambien. */
export const FERIADOS_PERU: Feriado[] = [
  ['2026-12-25', 'Navidad'], ['2027-01-01', 'Año Nuevo'], ['2027-03-25', 'Jueves Santo'], ['2027-03-26', 'Viernes Santo'],
  ['2027-05-01', 'Día del Trabajo'], ['2027-06-07', 'Batalla de Arica y Día de la Bandera'], ['2027-06-29', 'San Pedro y San Pablo'],
  ['2027-07-23', 'Día de la Fuerza Aérea'], ['2027-07-28', 'Fiestas Patrias'], ['2027-07-29', 'Fiestas Patrias'], ['2027-08-06', 'Batalla de Junín'],
  ['2027-08-30', 'Santa Rosa de Lima'], ['2027-10-08', 'Combate de Angamos'], ['2027-11-01', 'Todos los Santos'],
  ['2027-12-08', 'Inmaculada Concepción'], ['2027-12-09', 'Batalla de Ayacucho'], ['2027-12-25', 'Navidad'],
].map(([fecha, nombre]) => ({ fecha, nombre }))

/** Lugares de entrega con su hora de llegada (acta del 17-dic-2026). */
export const PUNTOS_NUEVOS = [['Mazda', '13:30'], ['Inchape', '13:30'], ['Mayorazgo', '15:00']] as const

/** Texto provisional de la promoción (la clienta lo cambia cada mes). */
export const PROMO_PROVISIONAL = {
  titulo: 'Promoción del mes', premio: 'Menús gratis para los ganadores del sorteo',
  comoParticipar: 'Cada mes premiamos a nuestros clientes con un sorteo. Reserva tu menú y participa. El detalle y el ganador del mes los publicamos aquí y en el grupo de WhatsApp.',
}
/** Último día del mes de la fecha dada: la del mes siguiente la registra la administradora. */
export const finDelMes = (fecha: string) => iso(new Date(Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7)), 0))
/** Navegador ficticio de una clienta frecuente (para ver cómo la web la reconoce en la demo). */
export const TOKEN_FRECUENTE = 'demo-frecuente'

const ENTRADA = 1, FONDO = 2, EXTRA = 3

export function crearBaseInicial(): DB {
  const config = {
    umbral: 5, fidelidad: false, premioCada: 10, horaPublica: '16:00', horaCierre: '11:00', vehiculoHasta: '14:00', whatsapp: '991633186',
    publicacionActiva: true, bebida: 'Refresco del día', tituloHoy: 'Menú de hoy', tituloManana: 'Menú de mañana', tituloOtro: 'Menú del {día}',
    ...structuredClone(AJUSTES),
  }
  // El día que toca atender según la hora; los pedidos de ejemplo se cargan con las reservas abiertas.
  const feriados = FERIADOS_PERU.filter(f => f.fecha >= iso(new Date()))
  fijarFeriados(feriados)
  const { fecha } = segunReloj(config, new Date())
  const db: DB = {
    version: VERSION, fecha, momento: 'abierto', seq: {}, config,
    categorias: [
      { id: ENTRADA, nombre: 'Entrada', orden: 1, agregado: false },
      { id: FONDO, nombre: 'Plato de fondo', orden: 2, agregado: false },
      { id: EXTRA, nombre: 'Adicionales', orden: 3, agregado: true },
    ],
    formulas: [
      { id: 1, nombre: 'Menú completo', precio: 13, partes: [ENTRADA, FONDO], agregados: true, premia: true, activa: true, bebida: true, especial: false },
      { id: 2, nombre: 'Solo segundo', precio: 11, partes: [FONDO], agregados: true, premia: false, activa: true, bebida: false, especial: false },
      { id: 3, nombre: 'Solo entrada', precio: 4, partes: [ENTRADA], agregados: false, premia: false, activa: true, bebida: false, especial: false },
    ],
    platos: [], edificios: [], menus: [], menuPlatos: [], clientes: [], dispositivos: [], pedidos: [], tickets: [], fidelidad: [], premios: [],
    alertas: [], visitas: [], reclamos: [], historico: [], biblioteca: [], feriados,
    promociones: [{ id: 1, ...PROMO_PROVISIONAL, desde: `${fecha.slice(0, 7)}-01`, hasta: finDelMes(fecha) }],
    puntos: [
      { id: 1, nombre: 'Olguín / QUBO', hora: '12:00' }, { id: 2, nombre: 'Derby / Lima Central Tower', hora: '12:30' },
      ...PUNTOS_NUEVOS.map(([nombre, hora], i) => ({ id: 3 + i, nombre, hora })),
    ],
  }
  const plato = (nombre: string, categoriaId: number, grupo: string, foto?: string, extra: Partial<Plato> = {}) => {
    const id = db.platos.length + 1
    db.platos.push({ id, nombre, categoriaId, grupo, activo: true, foto: foto && `/platos/${foto}.webp`, ...extra })
    return id
  }
  const presas = (familia: string, foto: string) =>
    ['Pierna', 'Pecho', 'Encuentro'].map(v => plato(`${familia} (${v.toLowerCase()})`, FONDO, 'Pollo', foto, { familia, variante: v }))

  const causa = plato('Causa de atún', ENTRADA, 'Frías', 'causa')
  const palta = plato('Ensalada de palta', ENTRADA, 'Ensaladas', 'palta')
  const tequenos = plato('Tequeños', ENTRADA, 'Calientes', 'tequenos', { descripcion: 'Rellenos de queso, con guacamole' })
  const fresca = plato('Ensalada fresca', ENTRADA, 'Ensaladas', 'fresca', { descripcion: 'Lechuga, tomate, zanahoria y pepino' })
  const huancaina = plato('Papa a la huancaína', ENTRADA, 'Frías', 'huancaina')
  plato('Crema de rocoto', ENTRADA, 'Cremas y sopas')
  plato('Sopa de pollo', ENTRADA, 'Cremas y sopas')
  const arroz = presas('Arroz con pollo', 'arroz-pollo'), estofado = presas('Estofado de pollo', 'estofado')
  const chicharron = plato('Chicharrón de pescado', FONDO, 'Pescado', 'chicharron', { descripcion: 'Con yuca y salsa criolla' })
  const lomo = plato('Lomo saltado', FONDO, 'Carne', 'lomo')
  const caucau = plato('Cau cau de pollo', FONDO, 'Pollo', 'caucau')
  const fetuchini = plato('Fetuchini chifa cau cau', FONDO, 'Pastas', 'fetuchini')
  plato('Ensalada rusa con pollo al horno', FONDO, 'Ligeros', 'rusa')
  const aji = plato('Ají de gallina', FONDO, 'Pollo', 'aji-gallina')
  const filete = plato('Filete de pollo adicional', EXTRA, 'Para acompañar', 'filete', { precio: 4, descripcion: 'En envase aparte' })
  const huevo = plato('Huevo frito', EXTRA, 'Para acompañar', undefined, { precio: 2 })

  ;[[1, '373'], [1, '335'], [1, '325']].forEach(([p, n], i) => db.edificios.push({ id: i + 1, puntoId: p as number, nombre: `Olguín ${n}`, activo: true }))
  ;['250', '254'].forEach((n, i) => db.edificios.push({ id: 4 + i, puntoId: 2, nombre: `Derby ${n}`, activo: true }))
  PUNTOS_NUEVOS.forEach(([nombre], i) => db.edificios.push({ id: 6 + i, puntoId: 3 + i, nombre, activo: true }))

  db.menus.push({ id: 1, fecha })
  const mp: Record<number, number> = {}
  const cargar = (platoId: number, stock: number) => {
    const id = db.menuPlatos.length + 1
    db.menuPlatos.push({ id, menuId: 1, platoId, stock, vendidos: 0 })
    mp[platoId] = id
  }
  ;[causa, palta, tequenos, fresca].forEach(p => cargar(p, 30))
  cargar(huancaina, 20)
  arroz.forEach(p => cargar(p, 10))
  estofado.forEach(p => cargar(p, 8))
  cargar(lomo, 14); cargar(chicharron, 10); cargar(caucau, 7); cargar(fetuchini, 8); cargar(aji, 12)
  cargar(filete, 10); cargar(huevo, 15)
  db.menus[0].nombre = 'Menú A'
  db.biblioteca.push({ id: 1, nombre: 'Menú A', platos: db.menuPlatos.map(m => ({ platoId: m.platoId, stock: m.stock })) })
  db.seq = {
    platos: db.platos.length, edificios: 8, menus: 1, menuPlatos: db.menuPlatos.length, puntos: 5, categorias: 3, formulas: 3, biblioteca: 1, promociones: 1,
  }

  const c = (formulaId: number, platos: number[], agregados: number[] = []): Comida =>
    ({ formulaId, platos: platos.map(p => mp[p]), agregados: agregados.map(p => mp[p]) })
  const gente: [string, number, Comida[], string?][] = [
    ['Ana Torres', 1, [c(1, [causa, arroz[1]])]],
    ['Pedro Ruiz', 2, [c(1, [palta, lomo]), c(1, [causa, lomo])]],
    ['Luis Campos', 1, [c(1, [tequenos, chicharron])], 'Sin ají, por favor'],
    ['Carla Díaz', 4, [c(1, [fresca, caucau], [filete])]],
    ['Jorge Salas', 5, [c(1, [huancaina, estofado[0]], [huevo])]],
    ['Rosa Medina', 2, [c(1, [tequenos, arroz[0]]), c(1, [palta, arroz[2]])]],
    ['Diego Paredes', 4, [c(2, [aji]), c(3, [fresca])]],
    ['Lucía Vargas', 3, [c(2, [caucau])]],
    ['Marco León', 1, [c(1, [fresca, lomo]), c(1, [causa, chicharron]), c(1, [tequenos, fetuchini])]],
    ['Elena Soto', 5, [c(1, [palta, estofado[1]])]],
    ['Raúl Ortiz', 4, [c(2, [lomo], [huevo])]],
    ['Sofía Ríos', 1, [c(1, [tequenos, aji])]],
  ]
  const hechos = gente.map(([nombre, edificioId, comidas, observaciones], i) =>
    registrarPedido(db, {
      origen: 'web', nombre, celular: `9000000${String(i + 1).padStart(2, '0')}`, edificioId, comidas, observaciones, pago: config.formasPago[0],
      puntoId: edificioId <= 3 ? 1 : 2, dispositivo: i === 0 ? TOKEN_FRECUENTE : `demo-${i}`,
    }))
  anular(db, hechos[9].id, 'cliente', 'Cambio de planes')
  db.tickets.slice(0, 6).forEach(t => { t.impresiones = 1 })
  // Ganadora de ejemplo para probar el premio: al pedir con este celular, el menú sale gratis.
  let finPremio = fecha
  for (let i = 0; i < 4; i++) finPremio = siguienteHabil(finPremio)
  db.premios = [{ id: 1, nombre: 'Gianella Paz', celular: '955555555', puntoId: 1, desde: fecha, hasta: finPremio, motivo: 'Sorteo del mes' }]
  db.seq.premios = 1

  const etapas = ['vio_menu', 'vio_menu', 'armo_pedido', 'vio_menu', 'inicio_datos', 'armo_pedido', 'vio_menu'] as const
  etapas.forEach(etapa => db.visitas.push({ id: db.visitas.length + 1, etapa, fecha }))
  hechos.forEach(() => db.visitas.push({ id: db.visitas.length + 1, etapa: 'confirmo', fecha }))
  db.seq.visitas = db.visitas.length

  let f = fecha
  for (const [menus, venta] of [[41, 552], [47, 629], [39, 521], [44, 590], [36, 486]]) {
    f = diaHabilAnterior(f)
    db.historico.unshift({ fecha: f, menus, venta })
  }
  automatizar(db)
  return db
}
