// Modelo de la demo. Los nombres siguen a la base db_talara v2.2 (pedidos, tickets, menú del día, edificios).

export type Rol = 'entrada' | 'fondo' | 'adicional'
export type Estado = 'reservado' | 'en_preparacion' | 'listo' | 'entregado' | 'anulado'
/** Momento del día que se está mostrando en la demo. */
export type Momento = 'abierto' | 'vehiculo' | 'previo'
export type Etapa = 'vio_menu' | 'armo_pedido' | 'inicio_datos' | 'confirmo'
export type Perfil = 'Administrador' | 'Operador'

export interface Plato { id: number; nombre: string; rol: Rol; descripcion?: string; familia?: string; variante?: string; activo: boolean }
export interface Punto { id: number; nombre: string; hora: string }
export interface Edificio { id: number; puntoId: number; nombre: string; activo: boolean }
export interface Menu { id: number; fecha: string; precio: number; refresco: string }
export interface MenuPlato { id: number; menuId: number; platoId: number; stock: number; vendidos: number }
export interface Cliente { id: number; nombre: string; celular: string; edificioId?: number; aceptaMarketing: boolean; avisos: boolean }
export interface Linea { mpId: number; rol: Rol; nombre: string; cantidad: number }
export interface Ticket {
  id: number; pedidoId: number; fecha: string; numero: number; tipo: 'menu' | 'suelto'
  lineas: Linea[]; precio: number; descuento: number; anulado: boolean; impresiones: number
}
export interface Pedido {
  id: number; codigo: string; origen: 'web' | 'vehiculo'; clienteId?: number; menuId: number; fecha: string
  puntoId: number; edificioId?: number; nombre: string; celular?: string; observaciones?: string
  total: number; descuento: number; estado: Estado; creadoAt: string; motivo?: string; anuladoPor?: 'cliente' | 'negocio'; dispositivo?: string
}
export interface Fidelidad { clienteId: number; acumulados: number; disponibles: number }
export interface Alerta { id: number; tipo: 'stock' | 'agotado' | 'anulacion' | 'observacion' | 'reclamo'; texto: string; at: string }
export interface Visita { id: number; etapa: Etapa; fecha: string }
export interface Reclamo {
  id: number; codigo: string; tipo: 'Reclamo' | 'Queja'; nombre: string; documento: string; contacto: string
  pedido: string; detalle: string; solicita: string; at: string; atendido: boolean
}
export interface DiaPasado { fecha: string; menus: number; venta: number }
export interface Config {
  precioMenu: number; precioEntrada: number; precioFondo: number; precioAdicional: number
  umbral: number; fidelidad: boolean; premioCada: number
  horaPublica: string; horaCierre: string; vehiculoHasta: string; whatsapp: string
}

export interface DB {
  version: number
  fecha: string // fecha de atención que se muestra
  momento: Momento
  seq: Record<string, number>
  config: Config
  platos: Plato[]; puntos: Punto[]; edificios: Edificio[]
  menus: Menu[]; menuPlatos: MenuPlato[]
  clientes: Cliente[]; dispositivos: { token: string; clienteId: number }[]
  pedidos: Pedido[]; tickets: Ticket[]; fidelidad: Fidelidad[]
  alertas: Alerta[]; visitas: Visita[]; reclamos: Reclamo[]; historico: DiaPasado[]
}

export class ErrorNegocio extends Error {}
