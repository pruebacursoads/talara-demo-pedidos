// Lista desplegable para todo lo que puede crecer: edificios, menús, secciones, tipos.
// Se toca, se abre la lista (con buscador cuando es larga) y se elige.
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Hoja, Icono } from './ui'
import { simple } from '../lib/texto'

export interface Opcion<V> {
  valor: V
  texto: string
  nota?: string // segunda línea
  lado?: string // precio o cantidad, a la derecha
  grupo?: string // encabezado bajo el que va
  sello?: string
  apagada?: boolean
}

export default function Desplegable<V extends string | number>({ titulo, encabezado, valor, opciones, onElegir, vacio = 'Toca para elegir', clase = '' }: {
  titulo: string
  encabezado?: string // título de la lista abierta, si debe decir algo más
  valor: V | undefined
  opciones: Opcion<V>[]
  onElegir: (v: V) => void
  vacio?: string
  clase?: string
}) {
  const [abierto, setAbierto] = useState(false)
  const [busca, setBusca] = useState('')
  const elegida = opciones.find(o => o.valor === valor)
  const visibles = opciones.filter(o => simple(`${o.texto} ${o.grupo ?? ''}`).includes(simple(busca.trim())))
  const grupos = [...new Set(visibles.map(o => o.grupo ?? ''))]
  const detalle = elegida?.nota ?? elegida?.grupo

  return (
    <>
      <button type="button" className={`desplegable ${clase} ${elegida ? '' : 'sin-elegir'}`} aria-haspopup="dialog" aria-expanded={abierto}
        onClick={() => { setBusca(''); setAbierto(true) }}>
        <span>
          <small>{titulo}</small>
          <b>{elegida?.texto ?? vacio}</b>
          {detalle && <em>{detalle}</em>}
        </span>
        {elegida?.lado && <strong>{elegida.lado}</strong>}
        <Icono n="desplegar" />
      </button>
      {abierto && createPortal(
        <Hoja titulo={encabezado ?? titulo} onCerrar={() => setAbierto(false)}>
          {opciones.length > 8 && <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Escribe para buscar" aria-label="Buscar en la lista" />}
          {grupos.map(g => (
            <div key={g} role="group" aria-label={g || titulo}>
              {g && <p className="op-grupo">{g}</p>}
              {visibles.filter(o => (o.grupo ?? '') === g).map(o => (
                <button type="button" key={o.valor} className="opcion" aria-pressed={o.valor === valor} disabled={o.apagada}
                  onClick={e => { e.currentTarget.closest('dialog')?.close(); onElegir(o.valor) }}>
                  <span><b>{o.texto}</b>{o.sello && <i>{o.sello}</i>}{o.nota && <small>{o.nota}</small>}</span>
                  {o.lado && <strong>{o.lado}</strong>}
                  <Icono n="check" t={18} />
                </button>
              ))}
            </div>
          ))}
          {!visibles.length && <p className="vacio">No hay nada con ese nombre.</p>}
        </Hoja>,
        document.body,
      )}
    </>
  )
}
