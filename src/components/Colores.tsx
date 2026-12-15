// Solo en la demo: ver la web con cada propuesta de color para decidir con cuál quedarse.
import { useState } from 'react'
import { Hoja, Icono } from './ui'
import { PALETAS, ponerPaleta, usePaleta } from '../lib/paleta'

export default function Colores() {
  const actual = usePaleta()
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button type="button" className="btn-colores" aria-haspopup="dialog" aria-label="Cambiar colores" onClick={() => setAbierto(true)}>
        <Icono n="paleta" t={18} /><span>Colores</span>
      </button>
      {abierto && (
        <Hoja titulo="Elige los colores" onCerrar={() => setAbierto(false)}>
          <p className="tenue">Toca una opción y mira cómo queda la web. El cambio se ve solo en tu equipo.</p>
          {PALETAS.map(p => (
            <button type="button" key={p.id} className="opcion" aria-pressed={p.id === actual}
              onClick={e => { ponerPaleta(p.id); e.currentTarget.closest('dialog')?.close() }}>
              <span className="muestra" aria-hidden="true">{p.muestra.map(c => <i key={c} style={{ background: c }} />)}</span>
              <span><b>{p.nombre}</b><small>{p.detalle}</small></span>
              <Icono n="check" t={18} />
            </button>
          ))}
        </Hoja>
      )}
    </>
  )
}
