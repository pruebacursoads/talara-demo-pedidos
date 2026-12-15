// Buscador de platos. Con 100 platos en la carta no se recorre una lista: se busca, se filtra y se toca.
import { useState } from 'react'
import Desplegable from '../../components/Desplegable'
import Foto from '../../components/Foto'
import { Hoja, Icono } from '../../components/ui'
import EditorPlato from './EditorPlato'
import { useDB } from '../../lib/store'
import { categoriaDe } from '../../lib/reglas'
import { simple } from '../../lib/texto'
import type { Plato } from '../../lib/types'

/** Une las presas de un mismo plato. */
export const porNombre = (platos: Plato[]) => [...platos.reduce((m, p) => {
  const clave = p.familia ?? String(p.id)
  return m.set(clave, [...(m.get(clave) ?? []), p])
}, new Map<string, Plato[]>()).values()]

export default function Selector({ categoriaId, elegidos, onAlternar, onCerrar }: {
  categoriaId: number; elegidos: number[]; onAlternar: (platos: Pick<Plato, 'id'>[], quitar: boolean) => void; onCerrar: () => void
}) {
  const db = useDB()
  const [busca, setBusca] = useState('')
  const [grupo, setGrupo] = useState('')
  const [creando, setCreando] = useState(false)
  const todos = porNombre(db.platos.filter(p => p.categoriaId === categoriaId && p.activo))
  const tipos = [...new Set(todos.map(g => g[0].grupo).filter(Boolean))] as string[]
  const lista = todos.filter(g => (!grupo || g[0].grupo === grupo) && simple(g[0].familia ?? g[0].nombre).includes(simple(busca.trim())))

  return (
    <>
    <Hoja titulo={`Agregar: ${categoriaDe(db, categoriaId)?.nombre ?? ''}`} onCerrar={onCerrar}>
      <p className="tenue">Toca un plato para ponerlo en el menú o quitarlo.</p>
      <button type="button" className="btn sec grande crear-aqui" onClick={() => setCreando(true)}><Icono n="mas" /> Crear un plato nuevo</button>
      <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder={`Buscar entre ${todos.length} platos`} aria-label="Buscar plato" />
      {tipos.length > 1 && (
        <Desplegable clase="chico" titulo="Filtrar por grupo" valor={grupo} onElegir={setGrupo}
          opciones={[{ valor: '', texto: `Todos (${todos.length})` }, ...tipos.map(t => ({ valor: t, texto: `${t} (${todos.filter(g => g[0].grupo === t).length})` }))]} />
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
      {!lista.length && <p className="vacio">No hay platos con ese nombre.</p>}
      <button type="button" className="btn pri grande" onClick={e => e.currentTarget.closest('dialog')?.close()}>Listo</button>
    </Hoja>
    {creando && <EditorPlato parte={categoriaId} onCerrar={() => setCreando(false)} onCreado={ids => onAlternar(ids.map(id => ({ id })), false)} />}
    </>
  )
}
