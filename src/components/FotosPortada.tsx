// Fotos grandes de la portada: pasan solas con un fundido suave. Se pueden elegir con los puntos.
import { useEffect, useState } from 'react'

export interface FotoPortada { src: string; nombre: string }

const CADA = 4200 // milisegundos

export default function FotosPortada({ fotos }: { fotos: FotoPortada[] }) {
  const [i, setI] = useState(0)
  const n = fotos.length
  useEffect(() => {
    // Quien pidió menos movimiento ve una sola foto fija y elige las demás con los puntos.
    if (n < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => { if (!document.hidden) setI(k => k + 1) }, CADA)
    return () => clearInterval(t)
  }, [n, i])
  const actual = i % n
  return (
    <div className="portada-foto" role="group" aria-roledescription="carrusel" aria-label="Platos del menú de TALARA!">
      {fotos.map((f, k) => (
        <img key={f.src} src={f.src} alt={k === actual ? f.nombre : ''} aria-hidden={k !== actual} className={k === actual ? 'on' : ''} loading={k === 0 ? 'eager' : 'lazy'} />
      ))}
      {n > 1 && (
        <>
          <span className="portada-nombre" aria-hidden="true">{fotos[actual].nombre}</span>
          <div className="portada-puntos">
            {fotos.map((f, k) => <button type="button" key={f.src} aria-label={`Ver ${f.nombre}`} aria-current={k === actual} onClick={() => setI(k)} />)}
          </div>
        </>
      )}
    </div>
  )
}
