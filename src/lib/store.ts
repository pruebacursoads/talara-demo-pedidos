// La "base de datos" de la demo. Si el servidor tiene Neon conectado, todos los equipos ven lo mismo;
// si no, vive en este navegador y se sincroniza entre pestañas (la web en una y la intranet en otra).
// Cada operación trabaja sobre una copia.
import { useSyncExternalStore } from 'react'
import type { DB } from './types'
import { ErrorNegocio } from './types'
import { crearBaseInicial, TOKEN_FRECUENTE, VERSION } from './seed'
import { automatizar } from './reloj'
import { migrar } from './migrar'
import { fijarFeriados } from './fechas'
import { PUBLICAS, type Publicas } from './publicas'

const KEY = 'talara-demo-v2'
const CLAVE = 'talara-clave'
const SIN_RED = 'No pudimos conectar. Revisa tu internet e intenta otra vez.'
const subs = new Set<() => void>()
const avisar = () => subs.forEach(f => f())
/** Mensajes que aparecen solos, sin que la pantalla haya pedido nada. */
const notificar = (texto: string) => window.dispatchEvent(new CustomEvent('talara-aviso', { detail: texto }))

const leer = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const escribir = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* modo privado */ } }
const quitar = (k: string) => { try { localStorage.removeItem(k) } catch { /* modo privado */ } }

function cargar(): DB {
  try {
    const d = JSON.parse(leer(KEY) ?? 'null') as DB | null
    // Lo que se pruebe se conserva (también al cambiar de versión); el paso de los días lo resuelve el reloj.
    if (d && d.version === VERSION - 1) migrar(d, VERSION)
    if (d && d.version === VERSION) {
      if (automatizar(d)) escribir(KEY, JSON.stringify(d))
      return d
    }
  } catch { /* datos dañados: se regeneran */ }
  const nueva = crearBaseInicial()
  escribir(KEY, JSON.stringify(nueva))
  return nueva
}

export type Modo = 'buscando' | 'local' | 'compartido'
type Operacion = (borrador: DB) => unknown
export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string }

let modo: Modo = 'buscando'
let db = cargar() // lo que se muestra
let base = db // lo último que confirmó el servidor
let rev = 0
let cola: Operacion[] = [] // cambios del equipo que faltan guardar
let enviando = false
let celular = '' // para saber si ganó un sorteo antes de reservar
let falta = '' // qué le falta al servidor para compartir

const suscribir = (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb) } }
// Las cuentas de días (siguiente día de atención, calendario) usan los feriados de la base que se muestra.
export const useDB = () => useSyncExternalStore(suscribir, () => { fijarFeriados(db.feriados); return db })
export const useModo = () => useSyncExternalStore(suscribir, () => modo)
export const useEquipo = () => useSyncExternalStore(suscribir, () => !!leer(CLAVE))
export const faltaEnServidor = () => falta

/* ---------- Operaciones ---------- */
function probar<T>(origen: DB, op: (borrador: DB) => T): { r: Resultado<T>; borrador: DB } {
  const borrador = structuredClone(origen)
  try {
    return { r: { ok: true, valor: op(borrador) }, borrador }
  } catch (e) {
    if (!(e instanceof ErrorNegocio)) console.error(e)
    return { r: { ok: false, error: e instanceof ErrorNegocio ? e.message : 'Ocurrió un error inesperado.' }, borrador: origen }
  }
}

/** Vuelve a aplicar cambios pendientes sobre una base más nueva; los que ya no valen se descartan. */
function aplicar(origen: DB, ops: Operacion[]) {
  let borrador = origen
  let rechazo = ''
  for (const op of ops) {
    const paso = probar(borrador, op)
    if (paso.r.ok) borrador = paso.borrador
    else rechazo = paso.r.error
  }
  return { borrador, rechazo }
}

export function ejecutar<T>(op: (borrador: DB) => T): Resultado<T> {
  const { r, borrador } = probar(db, op)
  if (!r.ok) return r
  // Sin servidor el reloj corre aquí; compartida, lo aplica el servidor al guardar.
  if (modo !== 'compartido') automatizar(borrador)
  db = borrador
  if (modo === 'compartido') {
    cola.push(op)
    void enviar()
  } else escribir(KEY, JSON.stringify(db))
  avisar()
  return r
}

/** Acciones de la web pública. En la demo compartida las aplica el servidor, para que dos equipos no se pisen. */
export async function accion<K extends keyof Publicas>(op: K, ...args: Publicas[K]['args']): Promise<Resultado<Publicas[K]['valor']>> {
  await detectar()
  if (modo === 'buscando') return { ok: false, error: SIN_RED }
  if (modo === 'local') {
    const hacer = PUBLICAS[op] as (db: DB, token: string, ...a: unknown[]) => Publicas[K]['valor']
    return ejecutar(d => hacer(d, tokenActual(), ...args))
  }
  try {
    const { cuerpo } = await pedir('', { method: 'POST', body: JSON.stringify({ op, args, token: tokenActual(), celular }) })
    if (cuerpo.datos) recibir(cuerpo.rev!, cuerpo.datos)
    return cuerpo.ok ? { ok: true, valor: cuerpo.valor as Publicas[K]['valor'] } : { ok: false, error: cuerpo.error ?? SIN_RED }
  } catch {
    return { ok: false, error: SIN_RED }
  }
}

/* ---------- Servidor ---------- */
interface Respuesta { activa?: boolean; falta?: string; equipo?: boolean; rev?: number; datos?: DB; ok?: boolean; valor?: unknown; error?: string }

async function pedir(consulta: string, init?: RequestInit) {
  const clave = leer(CLAVE)
  const r = await fetch(`/api/datos${consulta}`, {
    ...init, cache: 'no-store',
    headers: { 'content-type': 'application/json', ...(clave ? { 'x-clave': encodeURIComponent(clave) } : {}) },
  })
  if (r.status === 401) {
    salirEquipo()
    throw new Error('clave')
  }
  // Sin servidor (por ejemplo, en desarrollo) no llega JSON.
  const cuerpo: Respuesta = r.headers.get('content-type')?.includes('application/json') ? await r.json() : { activa: false }
  return { status: r.status, cuerpo }
}

function recibir(nueva: number, datos: DB) {
  if (nueva < rev) return // respuesta atrasada
  if (datos.version > VERSION) return location.reload() // hay una web más nueva publicada
  rev = nueva
  base = datos
  db = aplicar(base, cola).borrador
  avisar()
}

async function consultar() {
  const q = new URLSearchParams({ token: tokenActual(), rev: String(rev), celular })
  const { status, cuerpo } = await pedir(`?${q}`)
  if (cuerpo.activa === false) {
    modo = 'local'
    falta = cuerpo.falta ?? ''
    avisar()
    return
  }
  if (status >= 400) throw new Error(String(status))
  modo = 'compartido'
  if (cuerpo.datos) recibir(cuerpo.rev!, cuerpo.datos)
  else avisar()
}

let detectando: Promise<void> | undefined
/** La primera consulta dice si la demo es compartida. Si no hay red, se vuelve a intentar. */
function detectar() {
  if (modo !== 'buscando') return Promise.resolve()
  return (detectando ??= consultar().catch(() => { detectando = undefined }))
}

/** Sin servidor: publica, cierra y pasa de día en este navegador. */
function ponerAlDia() {
  const borrador = structuredClone(db)
  if (!automatizar(borrador)) return
  db = borrador
  escribir(KEY, JSON.stringify(db))
  avisar()
}

const refrescar = () => {
  if (modo === 'local') ponerAlDia()
  else if (modo === 'buscando') void detectar()
  else if (modo === 'compartido' && !enviando && !cola.length) void consultar().catch(() => { /* se reintenta en la siguiente vuelta */ })
}

/** Guarda los cambios del equipo; si otro equipo guardó antes, los repite sobre lo nuevo. */
async function enviar() {
  if (enviando) return
  enviando = true
  while (cola.length) {
    const cuantos = cola.length
    const { borrador, rechazo } = aplicar(base, cola)
    try {
      const { status, cuerpo } = await pedir('', { method: 'PUT', body: JSON.stringify({ rev, datos: borrador }) })
      if (status === 200) {
        rev = cuerpo.rev!
        base = cuerpo.datos ?? borrador // el reloj del servidor pudo mover algo más
        cola = cola.slice(cuantos)
        if (rechazo) notificar(rechazo)
      } else if (status === 409) {
        rev = cuerpo.rev!
        base = cuerpo.datos!
      } else if (status < 500) {
        cola = []
        notificar(cuerpo.error ?? 'No se pudo guardar el cambio.')
      } else throw new Error(String(status))
    } catch {
      if (!leer(CLAVE)) { cola = []; break }
      notificar('Sin conexión: el cambio todavía no se guardó.')
      await new Promise(r => setTimeout(r, 4000))
    }
  }
  enviando = false
  db = aplicar(base, cola).borrador
  avisar()
}

/** Vuelve a pedir todo: cambió quién mira. */
function releer() {
  if (modo !== 'compartido') return
  rev = 0
  refrescar()
}

/* ---------- Acceso del equipo en la demo compartida ---------- */
/** Devuelve un mensaje si la clave no sirve. */
export async function entrarEquipo(clave: string) {
  escribir(CLAVE, clave)
  try {
    const { cuerpo } = await pedir(`?${new URLSearchParams({ token: tokenActual(), rev: '0' })}`)
    if (!cuerpo.equipo || !cuerpo.datos) throw new Error('sin datos')
    rev = 0
    recibir(cuerpo.rev!, cuerpo.datos)
    return ''
  } catch (e) {
    quitar(CLAVE)
    avisar()
    return (e as Error).message === 'clave' ? 'La clave no es correcta.' : SIN_RED
  }
}
export function salirEquipo() {
  if (!leer(CLAVE)) return
  quitar(CLAVE)
  cola = []
  avisar()
  releer()
}
export function fijarCelular(c: string) {
  if (c === celular) return
  celular = c
  releer()
}

export function reiniciarDemo() {
  const nueva = crearBaseInicial()
  ejecutar(d => { Object.assign(d, structuredClone(nueva)) })
  ponerToken(crypto.randomUUID())
}

// Identificador de este navegador: así la web reconoce al cliente sin pedirle contraseña.
let memoria = ''
export function tokenActual() {
  const t = leer('talara-token') || memoria
  if (t) return t
  memoria = crypto.randomUUID()
  escribir('talara-token', memoria)
  return memoria
}
export function ponerToken(t: string) {
  memoria = t
  escribir('talara-token', t)
  avisar()
  releer()
}
export const useToken = () => useSyncExternalStore(suscribir, tokenActual)
export const esFrecuente = (t: string) => t === TOKEN_FRECUENTE
export { TOKEN_FRECUENTE }

window.addEventListener('storage', e => {
  if (e.key === KEY && e.newValue && modo !== 'compartido') { db = JSON.parse(e.newValue) as DB; avisar() }
  if (e.key === 'talara-token' || e.key === CLAVE) { avisar(); releer() }
})
window.addEventListener('beforeunload', e => { if (cola.length) e.preventDefault() })
document.addEventListener('visibilitychange', () => { if (!document.hidden) refrescar() })
setInterval(() => { if (!document.hidden) refrescar() }, 5000)
void detectar()
