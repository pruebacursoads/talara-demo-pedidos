// Buscador de platos. Con 100 platos en la carta no se recorre una lista: se busca, se filtra y se toca.
import { useState } from 'react'
import Foto from '../../components/Foto'
import { Hoja, Icono } from '../../components/ui'
import { useDB } from '../../lib/store'
import { categoriaDe } from '../../lib/reglas'
import type { Plato } from '../../lib/types'

/** Búsqueda sin importar tildes ni mayúsculas. */
export const simple = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Une las presas de un mismo plato. */
export const porNombre = (platos: Plato[]) => [...platos.reduce((m, p) => {
  const clave = p.familia ?? String(p.id)
  return m.set(clave, [...(m.get(clave) ?? []), p])
}, new Map<string, Plato[]>()).values()]

export default function Selector({ categoriaId, elegidos, onAlternar, onCerrar }: {
  categoriaId: number; elegidos: number[]; onAlternar: (platos: Plato[], quitar: boolean) => void; onCerrar: () => void
}) {
  const db = useDB()
  const [busca, setBusca] = useState('')
  const [grupo, setGrupo] = useState('')
  const todos = porNombre(db.platos.filter(p => p.categoriaId === categoriaId && p.activo))
  const tipos = [...new Set(todos.map(g => g[0].grupo).filter(Boolean))] as string[]
  const lista = todos.filter(g => (!grupo || g[0].grupo === grupo) && simple(g[0].familia ?? g[0].nombre).includes(simple(busca.trim())))

  return (
    <Hoja titulo={`Agregar: ${categoriaDe(db, categoriaId)?.nombre ?? ''}`} onCerrar={onCerrar}>
      <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder={`Buscar entre ${todos.length} platos`} aria-label="Buscar plato" />
      {tipos.length > 1 && (
        <div className="filtro-chips">
          <button type="button" aria-pressed={!grupo} onClick={() => setGrupo('')}>Todos</button>
          {tipos.map(t => <button type="button" key={t} aria-pressed={grupo === t} onClick={() => setGrupo(t)}>{t}</button>)}
        </div>
      )}
      <div className="azulejos">
        {lista.map(g => {
          const dentro = g.every(p => elegidos.includes(p.id))
          return (
            <button type="button" key={g[0].id} className="azulejo" aria-pressed={dentro} onClick={() => onAlternar(g, dentro)}>
              <Foto plato={g[0]} />
              <span>{g[0].familia ?? g[0].nombre}</span>
              {g.length > 1 && <small>{g.length} presas</small>}
              {dentro && <i><Icono n="check" t={14} /></i>}
            </button>
          )
        })}
      </div>
      {!lista.length && <p className="vacio">No hay platos con ese nombre. Créalo en “Carta y precios”.</p>}
    </Hoja>
  )
}
