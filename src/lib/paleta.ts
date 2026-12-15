// Las tres propuestas de color. Los valores viven en estilos.css; aquí solo se elige cuál se aplica.
import { useSyncExternalStore } from 'react'

export const PALETAS = [
  { id: 'aji', nombre: 'Ají', detalle: 'Amarillo y negro. Nuestra recomendada.', muestra: ['#ffc425', '#17130f', '#fff9ec'] },
  { id: 'brasa', nombre: 'Brasa', detalle: 'Rojo ladrillo y crema.', muestra: ['#a92e17', '#1f6b3a', '#fbf5ec'] },
  { id: 'mar', nombre: 'Mar de Talara', detalle: 'Azul marino y naranja.', muestra: ['#0e2a47', '#b8431a', '#f7f2e8'] },
]
const subs = new Set<() => void>()
const valida = (p: string | null) => (PALETAS.some(x => x.id === p) ? p! : 'aji')

export function ponerPaleta(p: string) {
  const id = valida(p)
  document.documentElement.dataset.paleta = id
  try { localStorage.setItem('talara-paleta', id) } catch { /* modo privado */ }
  const color = getComputedStyle(document.documentElement).getPropertyValue('--marca').trim()
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
  subs.forEach(f => f())
}

/** Admite compartir un enlace con la paleta elegida: ?paleta=mar */
export function paletaInicial() {
  const enUrl = /[?&]paleta=(\w+)/.exec(window.location.href)?.[1]
  let guardada: string | null = null
  try { guardada = localStorage.getItem('talara-paleta') } catch { /* modo privado */ }
  ponerPaleta(enUrl ?? guardada ?? 'aji')
}

export const usePaleta = () =>
  useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb) } }, () => document.documentElement.dataset.paleta ?? 'aji')
