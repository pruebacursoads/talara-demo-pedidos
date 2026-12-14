// La "base de datos" de la demo vive en el navegador y se sincroniza entre pestañas
// (la web del cliente en una y la intranet en otra). Cada operación trabaja sobre una copia.
import { useSyncExternalStore } from 'react'
import type { DB } from './types'
import { ErrorNegocio } from './types'
import { crearBaseInicial, TOKEN_FRECUENTE, VERSION } from './seed'
import { hoy } from './fechas'

const KEY = 'talara-demo-v2'
const subs = new Set<() => void>()
const avisar = () => subs.forEach(f => f())

const leer = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const escribir = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* modo privado */ } }

function cargar(): DB {
  try {
    const d = JSON.parse(leer(KEY) ?? 'null') as DB | null
    // Lo que se pruebe se conserva hasta que pasa el día de entrega; recién ahí se arma un día nuevo.
    if (d && d.version === VERSION && d.fecha >= hoy()) return d
  } catch { /* datos dañados: se regeneran */ }
  const nueva = crearBaseInicial()
  escribir(KEY, JSON.stringify(nueva))
  return nueva
}
let db = cargar()

window.addEventListener('storage', e => {
  if (e.key === KEY && e.newValue) { db = JSON.parse(e.newValue) as DB; avisar() }
  if (e.key === 'talara-token') avisar()
})

const suscribir = (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb) } }
export const useDB = () => useSyncExternalStore(suscribir, () => db)

export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string }
export function ejecutar<T>(op: (borrador: DB) => T): Resultado<T> {
  const borrador = structuredClone(db)
  try {
    const valor = op(borrador)
    db = borrador
    escribir(KEY, JSON.stringify(db))
    avisar()
    return { ok: true, valor }
  } catch (e) {
    if (e instanceof ErrorNegocio) return { ok: false, error: e.message }
    console.error(e)
    return { ok: false, error: 'Ocurrió un error inesperado.' }
  }
}

export function reiniciarDemo() {
  db = crearBaseInicial()
  escribir(KEY, JSON.stringify(db))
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
}
export const useToken = () => useSyncExternalStore(suscribir, tokenActual)
export const esFrecuente = (t: string) => t === TOKEN_FRECUENTE
export { TOKEN_FRECUENTE }
