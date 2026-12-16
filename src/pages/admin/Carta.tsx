// Platos y precios: los platos que se preparan, cuánto cuesta cada menú y las secciones del menú.
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Foto from '../../components/Foto'
import { Hoja, Icono, useAviso } from '../../components/ui'
import EditorPlato from './EditorPlato'
import { porNombre } from './Selector'
import { ejecutar, useDB } from '../../lib/store'
import {
  borrarCategoria, borrarFormula, categoriaDe, categorias, fechaEnCurso, guardarCategoria, guardarFormula, menuDe, moverCategoria, textoPartes,
} from '../../lib/reglas'
import { deCuando, soles } from '../../lib/fechas'
import { simple } from '../../lib/texto'
import type { Formula, Plato } from '../../lib/types'

type Borrador = Omit<Formula, 'id'> & { id?: number }
type Pestana = 'platos' | 'formas' | 'partes'
const PESTANAS: [Pestana, string][] = [['platos', 'Mis platos'], ['formas', 'Menús y precios'], ['partes', 'Secciones']]

export default function Carta() {
  const [pestana, setPestana] = useState<Pestana>('platos')
  return (
    <>
      <h1>Platos y precios</h1>
      <div className="modo">
        {PESTANAS.map(([k, t]) => <button type="button" key={k} aria-pressed={pestana === k} onClick={() => setPestana(k)}>{t}</button>)}
      </div>
      {pestana === 'formas' ? <Formas /> : pestana === 'platos' ? <Platos /> : <Partes />}
    </>
  )
}

function useDecir() {
  const aviso = useAviso()
  return (r: { ok: boolean; error?: string }, bien?: string) => {
    if (!r.ok) aviso(r.error!, 'mal')
    else if (bien) aviso(bien)
    return r.ok
  }
}

/* ---------- Menús y precios ---------- */
function Formas() {
  const db = useDB()
  const decir = useDecir()
  const [editando, setEditando] = useState<Borrador | null>(null)
  const nueva: Borrador = { nombre: '', precio: 13, partes: categorias(db).filter(c => !c.agregado).slice(0, 2).map(c => c.id), agregados: true, premia: false, activa: true, bebida: true, especial: false }
  return (
    <>
      <p className="guia">Estas son las opciones que ve el cliente en <b>“¿Cómo lo quieres?”</b>: cuánto cuesta cada una y qué incluye. Toca <b>Editar</b> para cambiarlas.</p>
      <div className="formas-admin">
        {db.formulas.map(f => (
          <article key={f.id} className={`tarjeta forma-admin ${f.activa ? '' : 'apagada'}`}>
            <header><h2>{f.nombre}</h2><strong>{soles(f.precio)}</strong></header>
            <p className="partes">{f.especial && <em className="sello-especial">Especial</em>}{f.partes.map((c, i) => <span key={i}>{categoriaDe(db, c)?.nombre}</span>)}{f.bebida && <span>{db.config.bebida}</span>}</p>
            <p className="tenue">{f.agregados ? 'Se le pueden sumar adicionales' : 'Sin adicionales'} · {f.premia ? 'entra en el premio del mes' : 'no entra en el premio del mes'}</p>
            <footer>
              <label className="interruptor"><input type="checkbox" checked={f.activa} onChange={() => decir(ejecutar(d => guardarFormula(d, { ...f, activa: !f.activa })))} /><i />{f.activa ? 'Visible en la web' : 'Oculto'}</label>
              <button className="btn sec chico" onClick={() => setEditando(f)}><Icono n="lapiz" t={16} /> Editar</button>
            </footer>
          </article>
        ))}
        <button className="tarjeta nueva-forma" onClick={() => setEditando(nueva)}><Icono n="mas" t={28} />Nuevo menú o especial</button>
      </div>
      {editando && <EditorForma inicial={editando} onCerrar={() => setEditando(null)} />}
    </>
  )
}

function EditorForma({ inicial, onCerrar }: { inicial: Borrador; onCerrar: () => void }) {
  const db = useDB()
  const decir = useDecir()
  const [f, setF] = useState<Borrador>(inicial)
  const cuantas = (c: number) => f.partes.filter(x => x === c).length
  const poner = (c: number, n: number) => setF(x => ({ ...x, partes: categorias(db).flatMap(k => Array<number>(k.id === c ? n : x.partes.filter(p => p === k.id).length).fill(k.id)) }))
  const guardar = (e: FormEvent) => {
    e.preventDefault()
    if (decir(ejecutar(d => guardarFormula(d, f)), 'Guardado. La web ya lo muestra así.')) onCerrar()
  }
  return (
    <Hoja titulo={f.id ? 'Editar menú' : 'Nuevo menú o especial'} onCerrar={onCerrar}>
      <form onSubmit={guardar} noValidate>
        <label className="campo">Nombre<input value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} placeholder="Ej.: Menú con postre" /></label>
        <label className="campo">Precio (S/)<input type="number" inputMode="decimal" min={0} step={0.5} value={f.precio || ''} onChange={e => setF({ ...f, precio: Number(e.target.value) })} /></label>
        <fieldset>
          <legend>¿Qué lleva?</legend>
          {categorias(db).filter(c => !c.agregado).map(c => (
            <div className="fila-parte" key={c.id}>
              <span>{c.nombre}</span>
              <div className="contador">
                <button type="button" aria-label={`Quitar ${c.nombre}`} disabled={!cuantas(c.id)} onClick={() => poner(c.id, cuantas(c.id) - 1)}><Icono n="menos" t={16} /></button>
                <output>{cuantas(c.id)}</output>
                <button type="button" aria-label={`Agregar ${c.nombre}`} disabled={cuantas(c.id) >= 3} onClick={() => poner(c.id, cuantas(c.id) + 1)}><Icono n="mas" t={16} /></button>
              </div>
            </div>
          ))}
        </fieldset>
        <label className="casilla-linea"><input type="checkbox" checked={f.bebida} onChange={e => setF({ ...f, bebida: e.target.checked })} /> Incluye bebida: {db.config.bebida}</label>
        <label className="casilla-linea"><input type="checkbox" checked={f.especial} onChange={e => setF({ ...f, especial: e.target.checked })} /> Es un especial (se destaca en la web)</label>
        <label className="casilla-linea"><input type="checkbox" checked={f.agregados} onChange={e => setF({ ...f, agregados: e.target.checked })} /> Deja sumar adicionales (“¿Algo más?”)</label>
        <label className="casilla-linea"><input type="checkbox" checked={f.premia} onChange={e => setF({ ...f, premia: e.target.checked })} /> Entra en el premio del mes (sorteos)</label>
        <p className="nota">{f.partes.length ? `El cliente elegirá: ${textoPartes(db, f.partes)}.${f.bebida ? ` Incluye ${db.config.bebida}.` : ''} Paga ${soles(f.precio || 0)}.` : 'Elige al menos una sección.'}</p>
        <button className="btn pri grande">Guardar</button>
      </form>
      {!!f.id && <button type="button" className="btn enlace" onClick={() => { decir(ejecutar(d => borrarFormula(d, f.id!)), 'Menú eliminado.'); onCerrar() }}>Eliminar este menú</button>}
    </Hoja>
  )
}

/* ---------- Platos ---------- */
function Platos() {
  const db = useDB()
  const [busca, setBusca] = useState('')
  const [editando, setEditando] = useState<{ plato?: Plato; parte: number } | null>(null)
  const fecha = fechaEnCurso(db)
  const menu = menuDe(db, fecha)
  const enMenu = new Set(menu ? db.menuPlatos.filter(m => m.menuId === menu.id).map(m => m.platoId) : [])
  const q = simple(busca.trim())
  const secciones = categorias(db).map(c => ({
    ...c,
    grupos: porNombre(db.platos.filter(p => p.categoriaId === c.id)).filter(g => !q || simple(`${g[0].familia ?? g[0].nombre} ${g[0].grupo ?? ''}`).includes(q)),
  }))
  return (
    <>
      <p className="guia">Aquí creas cada plato <b>una sola vez</b>. Qué se vende cada día se elige en <Link to="/equipo/menu">Menú del día</Link>.</p>
      <div className="barra-busqueda">
        <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar un plato" aria-label="Buscar un plato" />
        <button type="button" className="btn pri" onClick={() => setEditando({ parte: secciones[0].id })}><Icono n="mas" /> Nuevo plato</button>
      </div>
      {secciones.filter(c => !q || c.grupos.length).map((c, i) => (
        <details className="tarjeta plegable seccion-platos" key={c.id} open={!!q || i === 0}>
          <summary><h2>{c.nombre} <small>{c.grupos.length}</small></h2></summary>
          <ul>
            {c.grupos.map(g => {
              const p = g.find(x => x.activo) ?? g[0]
              const activo = g.some(x => x.activo)
              const presas = g.filter(x => x.activo && x.variante).map(x => x.variante)
              const detalle = [p.grupo, p.precio ? soles(p.precio) : '', presas.length ? presas.join(', ') : ''].filter(Boolean).join(' · ')
              return (
                <li key={g[0].id}>
                  <button type="button" className={`fila-plato ${activo ? '' : 'apagada'}`} onClick={() => setEditando({ plato: p, parte: c.id })}>
                    <Foto plato={p} className="mini" />
                    <span>
                      <b>{p.familia ?? p.nombre}</b>
                      {detalle && <small>{detalle}</small>}
                      {!activo ? <em className="chip anulado">Apagado</em>
                        : g.some(x => enMenu.has(x.id)) ? <em className="chip entregado">En el menú {deCuando(fecha)}</em> : <em className="chip">No está en el menú</em>}
                    </span>
                    <Icono n="lapiz" t={18} />
                  </button>
                </li>
              )
            })}
          </ul>
          {!c.grupos.length && <p className="vacio">Todavía no hay platos aquí.</p>}
          <button type="button" className="btn sec agregar-seccion" onClick={() => setEditando({ parte: c.id })}><Icono n="mas" /> Agregar {c.nombre.toLowerCase()}</button>
        </details>
      ))}
      {q && !secciones.some(c => c.grupos.length) && <p className="vacio">No hay platos con ese nombre.</p>}
      {editando && <EditorPlato plato={editando.plato} parte={editando.parte} fecha={fecha} onCerrar={() => setEditando(null)} />}
    </>
  )
}

/* ---------- Secciones ---------- */
function Partes() {
  const db = useDB()
  const decir = useDecir()
  const [nueva, setNueva] = useState({ nombre: '', agregado: false })
  const crear = (e: FormEvent) => {
    e.preventDefault()
    if (decir(ejecutar(d => guardarCategoria(d, nueva)), 'Sección creada. Ahora agrégale platos en “Mis platos”.')) setNueva({ nombre: '', agregado: false })
  }
  const lista = categorias(db)
  return (
    <section className="tarjeta">
      <p className="guia">Las secciones son las partes de un menú: entrada, plato de fondo, postre… <b>Casi nunca hace falta tocarlas.</b> El orden de aquí es el orden en que elige el cliente.</p>
      <ul className="partes-lista">
        {lista.map((c, i) => (
          <li key={c.id}>
            <input defaultValue={c.nombre} aria-label="Nombre de la sección" onBlur={e => { const v = e.target.value.trim(); if (v !== c.nombre && !decir(ejecutar(d => guardarCategoria(d, { ...c, nombre: v })), 'Nombre actualizado.')) e.target.value = c.nombre }} />
            <small>{db.platos.filter(p => p.categoriaId === c.id).length} platos{c.agregado ? ' · con precio propio' : ''}</small>
            <button type="button" className="ico" aria-label={`Subir ${c.nombre}`} disabled={!i} onClick={() => ejecutar(d => moverCategoria(d, c.id, -1))}><Icono n="arriba" t={16} /></button>
            <button type="button" className="ico" aria-label={`Bajar ${c.nombre}`} disabled={i === lista.length - 1} onClick={() => ejecutar(d => moverCategoria(d, c.id, 1))}><Icono n="abajo" t={16} /></button>
            <button type="button" className="ico" aria-label={`Eliminar ${c.nombre}`} onClick={() => decir(ejecutar(d => borrarCategoria(d, c.id)), 'Sección eliminada.')}><Icono n="cerrar" t={16} /></button>
          </li>
        ))}
      </ul>
      <form onSubmit={crear}>
        <div className="barra-busqueda">
          <input value={nueva.nombre} onChange={e => setNueva({ ...nueva, nombre: e.target.value })} placeholder="Nueva sección (ej.: Sopa)" aria-label="Nueva sección" />
          <button className="btn sec"><Icono n="mas" /> Crear</button>
        </div>
        <label className="casilla-linea"><input type="checkbox" checked={nueva.agregado} onChange={e => setNueva({ ...nueva, agregado: e.target.checked })} /> Sus platos se venden aparte, con precio propio</label>
      </form>
    </section>
  )
}
