// Modelo de la demo. Los nombres siguen a la base db_talara v2.4 (tipos de plato, menú del día, pedidos, tickets, edificios).

export type Estado = 'reservado' | 'en_preparacion' | 'en_camino' | 'en_puerta' | 'entregado' | 'anulado'
/** Momento del día: reservas, venta en el vehículo, sin menú todavía o venta terminada. */
export type Momento = 'abierto' | 'vehiculo' | 'previo' | 'cerrado'
export type Etapa = 'vio_menu' | 'armo_pedido' | 'inicio_datos' | 'confirmo'
export type Perfil = 'Administrador' | 'Operador'

/** Parte de un menú: entrada, plato de fondo, postre… Las marcadas como agregado se venden con precio propio. */
export interface Categoria { id: number; nombre: string; orden: number; agregado: boolean }
export interface Plato {
  id: number; nombre: string; categoriaId: number; activo: boolean
  grupo?: string; descripcion?: string; familia?: string; variante?: string; foto?: string; precio?: number
}
/** Forma de pedir (combo): qué partes incluye, cuánto cuesta y qué permite. */
export interface Formula {
  id: number; nombre: string; precio: number; partes: number[]; agregados: boolean; premia: boolean; activa: boolean
  bebida: boolean // incluye la bebida del día
  especial: boolean // se destaca en la web
}
export interface Punto { id: number; nombre: string; hora: string }
export interface Edificio { id: number; puntoId: number; nombre: string; activo: boolean; lat?: number; lng?: number }
/** `nombre`: el menú de la biblioteca del que salió, si salió de uno. */
export interface Menu { id: number; fecha: string; nombre?: string }
/** Menú guardado con nombre en la biblioteca, para asignarlo luego a una o varias fechas. */
export interface MenuGuardado { id: number; nombre: string; platos: { platoId: number; stock: number }[] }
/** Día sin atención aunque sea de lunes a viernes. */
export interface Feriado { fecha: string; nombre: string }
/** «Promoción del mes»: la web muestra la que está vigente hoy. */
export interface Promocion { id: number; titulo: string; premio: string; comoParticipar: string; desde: string; hasta: string }
export interface MenuPlato { id: number; menuId: number; platoId: number; stock: number; vendidos: number; inicial?: number }
export interface Cliente { id: number; nombre: string; celular: string; edificioId?: number; aceptaMarketing: boolean; avisos: boolean }
export interface Linea { mpId: number; nombre: string; cantidad: number; agregado?: boolean }
export interface Ticket {
  id: number; pedidoId: number; fecha: string; numero: number; formula: string; premia: boolean
  lineas: Linea[]; precio: number; descuento: number; anulado: boolean; impresiones: number
  bebida?: string; premioId?: number
  /** Cuando se anula un ticket sale otro que dice ANULADO: true cuando ya se imprimió. */
  anulacionImpresa?: boolean
}
export interface Pedido {
  /** `codigo` es la llave interna del enlace; lo que se muestra es `numero`: correlativo de cada fecha. */
  id: number; codigo: string; numero: number; origen: 'web' | 'vehiculo'; clienteId?: number; menuId: number; fecha: string
  pago?: string
  puntoId: number; edificioId?: number; nombre: string; celular?: string; observaciones?: string
  total: number; descuento: number; estado: Estado; tiempos: Partial<Record<Estado, string>>
  creadoAt: string; motivo?: string; anuladoPor?: 'cliente' | 'negocio'; dispositivo?: string
}
export interface Fidelidad { clienteId: number; acumulados: number; disponibles: number }
/** Ganador de un sorteo: un menú gratis por día, entre dos fechas, reconocido por su celular. */
export interface Premio { id: number; nombre: string; celular: string; puntoId: number; desde: string; hasta: string; motivo: string }
export interface Alerta { id: number; tipo: 'stock' | 'agotado' | 'anulacion' | 'observacion' | 'reclamo'; texto: string; at: string }
export interface Visita { id: number; etapa: Etapa; fecha: string }
export interface Reclamo {
  id: number; codigo: string; tipo: 'Reclamo' | 'Queja'; nombre: string; documento: string; contacto: string
  pedido: string; detalle: string; solicita: string; at: string; atendido: boolean
}
export interface DiaPasado { fecha: string; menus: number; venta: number }
/** Quién usa la intranet. El perfil decide qué secciones ve. */
export interface Usuario { id: number; usuario: string; nombre: string; perfil: Perfil; celular: string; activo: boolean }
export interface Config {
  umbral: number; fidelidad: boolean; premioCada: number
  horaPublica: string; horaCierre: string; vehiculoHasta: string; whatsapp: string
  publicacionActiva: boolean // si está activa, la web muestra a qué hora sale el menú
  bebida: string; tituloHoy: string; tituloManana: string; tituloOtro: string
  // Lo que pasa solo
  cierreAuto: boolean; salidaAuto: boolean; minutosSalida: number; llegadaAuto: boolean; entregaAuto: boolean; repetirMenu: boolean
  portadaTitulo: string; portadaTexto: string
  /** «Promoción del mes»: se anuncia en la portada. Su texto y sus fechas están en `DB.promociones`. */
  promoActiva: boolean
  formasPago: string[]
  // Datos del negocio (aparecen en la política de privacidad, el Libro de Reclamaciones y el pie)
  razonSocial: string; ruc: string; direccion: string; correo: string
  usuarios: Usuario[] // solo se envían al equipo
}

export interface DB {
  version: number
  fecha: string // fecha de atención que se muestra
  momento: Momento
  simulado?: string // día en que la demo fijó un momento a mano
  proximo?: string // cuándo toca el siguiente cambio automático
  seq: Record<string, number>
  config: Config
  categorias: Categoria[]; formulas: Formula[]
  platos: Plato[]; puntos: Punto[]; edificios: Edificio[]
  menus: Menu[]; menuPlatos: MenuPlato[]
  clientes: Cliente[]; dispositivos: { token: string; clienteId: number }[]
  pedidos: Pedido[]; tickets: Ticket[]; fidelidad: Fidelidad[]; premios: Premio[]
  alertas: Alerta[]; visitas: Visita[]; reclamos: Reclamo[]; historico: DiaPasado[]
  biblioteca: MenuGuardado[]; feriados: Feriado[]; promociones: Promocion[]
}

export class ErrorNegocio extends Error {}
