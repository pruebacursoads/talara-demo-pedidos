// Una sola franja que se desliza con el dedo; en computadora tiene flechas. Con "todos" se vuelve cuadrícula.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icono } from './ui'

export default function Carrusel({ children, todos, className = '' }: { children: ReactNode; todos?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  // Cada flecha aparece solo si hay algo más hacia ese lado, para no tapar la primera tarjeta.
  const [hay, setHay] = useState({ antes: false, despues: false })
  const medir = () => {
    const el = ref.current
    if (!el) return
    const antes = el.scrollLeft > 4, despues = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setHay(h => (h.antes === antes && h.despues === despues ? h : { antes, despues }))
  }
  useEffect(() => {
    const el = ref.current
    if (!el) return
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    return () => observador.disconnect()
  })
  const mover = (lado: 1 | -1) => ref.current?.scrollBy({ left: lado * ref.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <div className="carrusel-caja">
      {hay.antes && !todos && <button type="button" className="flecha izq" aria-label="Ver los anteriores" onClick={() => mover(-1)}><Icono n="atras" /></button>}
      <div ref={ref} onScroll={medir} className={`carrusel ${todos ? 'todos' : ''} ${className}`}>{children}</div>
      {hay.despues && !todos && <button type="button" className="flecha der" aria-label="Ver más" onClick={() => mover(1)}><Icono n="atras" /></button>}
    </div>
  )
}
