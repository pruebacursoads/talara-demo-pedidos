// Carta y precios: la administradora define cómo se puede pedir, qué platos existen y en qué partes se divide el menú.
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Foto, { reducirFoto } from '../../components/Foto'
import { Hoja, Icono, useAviso } from '../../components/ui'
import { porNombre, simple } from './Selector'
import { ejecutar, useDB } from '../../lib/store'
import {
  borrarCategoria, borrarFormula, categoriaDe, categorias, guardarCategoria, guardarFormula, guardarPlato, moverCategoria, textoPartes,
  type DatosPlato,
} from '../../lib/reglas'
import { soles } from '../../lib/fechas'
import type { Formula, Plato } from '../../lib/types'

type Borrador = Omit<Formula, 'id'> & { id?: number }
type Pestana = 'partes' | 'platos' | 'formas'

export default function Carta() {
  const db = useDB()
  const [pestana, setPestana] = useState<Pestana>('formas')
  const pasos: [Pestana, string, string][] = [
    ['partes', 'Partes del menú', `${db.categorias.length} bloques`],
    ['platos', 'Platos', `${new Set(db.platos.filter(p => p.activo).map(p => p.familia ?? p.id)).size} en carta`],
    ['formas', 'Menús y especiales', `${db.formulas.filter(f => f.activa).length} se ofrecen`],
  ]
  return (
    <>
      <h1>Carta y precios</h1>
      <p className="tenue">Así se arma un menú, de izquierda a derecha.</p>
      <nav className="armado" aria-label="Cómo se arma un menú">
        {pasos.map(([k, t, n], i) => <button type="button" key={k} aria-pressed={pestana === k} onClick={() => setPestana(k)}><i>{i + 1}</i><span><b>{t}</b><small>{n}</small></span></button>)}
        <Link to="/equipo/menu"><i>4</i><span><b>Menú del día</b><small>Elegir y publicar</small></span></Link>
      </nav>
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

/* ---------- Formas de pedir ---------- */
function Formas() {
  const db = useDB()
  const decir = useDecir()
  const [editando, setEditando] = useState<Borrador | null>(null)
  const nueva: Borrador = { nombre: '', precio: 13, partes: categorias(db).filter(c => !c.agregado).slice(0, 2).map(c => c.id), agregados: true, premia: false, activa: true, bebida: true, especial: false }
  return (
    <>
      <p className="tenue">Cada tarjeta es una opción que el cliente puede elegir: qué partes lleva y cuánto cuesta. Los cambios se ven al instante en la web. Un especial aparece solo los días en que pongas sus platos en el menú del día.</p>
      <div className="formas-admin">
        {db.formulas.map(f => (
          <article key={f.id} className={`tarjeta forma-admin ${f.activa ? '' : 'apagada'}`}>
            <header><h2>{f.nombre}</h2><strong>{soles(f.precio)}</strong></header>
            <p className="partes">{f.especial && <em className="sello-especial">Especial</em>}{f.partes.map((c, i) => <span key={i}>{categoriaDe(db, c)?.nombre}</span>)}{f.bebida && <span>{db.config.bebida}</span>}</p>
            <p className="tenue">{f.agregados ? 'Permite agregados' : 'Sin agregados'} · {f.premia ? 'cuenta para el menú gratis' : 'no suma al menú gratis'}</p>
            <footer>
              <label className="interruptor"><input type="checkbox" checked={f.activa} onChange={() => decir(ejecutar(d => guardarFormula(d, { ...f, activa: !f.activa })))} /><i />{f.activa ? 'Se ofrece' : 'Apagada'}</label>
              <button className="btn sec chico" onClick={() => setEditando(f)}><Icono n="lapiz" t={16} /> Editar</button>
            </footer>
          </article>
        ))}
        <button className="tarjeta nueva-forma" onClick={() => setEditando(nueva)}><Icono n="mas" t={28} />Nueva forma de pedir</button>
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
    <Hoja titulo={f.id ? 'Editar forma de pedir' : 'Nueva forma de pedir'} onCerrar={onCerrar}>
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
        <label className="casilla-linea"><input type="checkbox" checked={f.agregados} onChange={e => setF({ ...f, agregados: e.target.checked })} /> Permite agregados (“¿Algo más?”)</label>
        <label className="casilla-linea"><input type="checkbox" checked={f.premia} onChange={e => setF({ ...f, premia: e.target.checked })} /> Cuenta para el menú gratis</label>
        <p className="nota">{f.partes.length ? `El cliente elegirá: ${textoPartes(db, f.partes)}.${f.bebida ? ` Incluye ${db.config.bebida}.` : ''} Paga ${soles(f.precio || 0)}.` : 'Agrega al menos una parte.'}</p>
        <button className="btn pri grande">Guardar</button>
      </form>
      {!!f.id && <button type="button" className="btn enlace" onClick={() => { decir(ejecutar(d => borrarFormula(d, f.id!)), 'Forma de pedir eliminada.'); onCerrar() }}>Eliminar esta forma de pedir</button>}
    </Hoja>
  )
}

/* ---------- Platos ---------- */
function Platos() {
  const db = useDB()
  const decir = useDecir()
  const [busca, setBusca] = useState('')
  const [parte, setParte] = useState(0)
  const [editando, setEditando] = useState<Plato | 'nuevo' | null>(null)
  const lista = porNombre(db.platos.filter(p => !parte || p.categoriaId === parte))
    .filter(g => simple(`${g[0].familia ?? g[0].nombre} ${g[0].grupo ?? ''}`).includes(simple(busca.trim())))
  return (
    <>
      <div className="barra-busqueda">
        <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar plato o tipo" aria-label="Buscar plato" />
        <button className="btn pri" onClick={() => setEditando('nuevo')}><Icono n="mas" /> Nuevo plato</button>
      </div>
      <div className="filtro-chips">
        <button type="button" aria-pressed={!parte} onClick={() => setParte(0)}>Todos</button>
        {categorias(db).map(c => <button type="button" key={c.id} aria-pressed={parte === c.id} onClick={() => setParte(c.id)}>{c.nombre}</button>)}
      </div>
      <div className="azulejos carta">
        {lista.map(g => {
          const p = g.find(x => x.activo) ?? g[0]
          const activo = g.some(x => x.activo)
          const presas = g.filter(x => x.activo && x.variante).length
          return (
            <button type="button" key={g[0].id} className={`azulejo ${activo ? '' : 'apagado'}`} onClick={() => setEditando(p)}>
              <Foto plato={p} />
              <span>{p.familia ?? p.nombre}</span>
              <small>{categoriaDe(db, p.categoriaId)?.nombre}{p.grupo ? ` · ${p.grupo}` : ''}{p.precio ? ` · ${soles(p.precio)}` : ''}{presas ? ` · ${presas} presas` : ''}{activo ? '' : ' · apagado'}</small>
            </button>
          )
        })}
      </div>
      {!lista.length && <p className="vacio">No hay platos con ese nombre.</p>}
      {editando && <EditorPlato plato={editando === 'nuevo' ? undefined : editando} parte={parte || categorias(db)[0].id} decir={decir} onCerrar={() => setEditando(null)} />}
    </>
  )
}

function EditorPlato({ plato, parte, decir, onCerrar }: { plato?: Plato; parte: number; decir: ReturnType<typeof useDecir>; onCerrar: () => void }) {
  const db = useDB()
  const aviso = useAviso()
  const [d, setD] = useState<DatosPlato>(() => ({
    id: plato?.id, nombre: plato?.familia ?? plato?.nombre ?? '', categoriaId: plato?.categoriaId ?? parte, grupo: plato?.grupo ?? '',
    descripcion: plato?.descripcion ?? '', precio: plato?.precio ?? 0, foto: plato?.foto,
    presas: plato?.familia ? db.platos.filter(p => p.familia === plato.familia && p.activo).map(p => p.variante).join(', ') : '',
    activo: plato ? db.platos.some(p => p.activo && (plato.familia ? p.familia === plato.familia : p.id === plato.id)) : true,
  }))
  const esAgregado = !!categoriaDe(db, d.categoriaId)?.agregado
  const grupos = [...new Set(db.platos.filter(p => p.categoriaId === d.categoriaId && p.grupo).map(p => p.grupo!))]
  const subir = (archivo?: File) => {
    if (archivo) reducirFoto(archivo).then(foto => setD(x => ({ ...x, foto })), () => aviso('No se pudo leer esa imagen.', 'mal'))
  }
  const guardar = (e: FormEvent) => {
    e.preventDefault()
    if (decir(ejecutar(db => guardarPlato(db, d)), plato ? 'Plato actualizado.' : 'Plato creado. Ya puedes ponerlo en el menú.')) onCerrar()
  }
  return (
    <Hoja titulo={plato ? 'Editar plato' : 'Nuevo plato'} onCerrar={onCerrar}>
      <form onSubmit={guardar} noValidate>
        <div className="editor-foto">
          <Foto plato={d} />
          <div>
            <label className="btn sec chico"><Icono n="foto" t={16} /> {d.foto ? 'Cambiar foto' : 'Poner foto'}<input type="file" accept="image/*" hidden onChange={e => subir(e.target.files?.[0])} /></label>
            {d.foto && <button type="button" className="btn enlace chico" onClick={() => setD({ ...d, foto: undefined })}>Quitar</button>}
          </div>
        </div>
        <label className="campo">Nombre<input value={d.nombre} onChange={e => setD({ ...d, nombre: e.target.value })} /></label>
        <label className="campo">Parte del menú
          <select value={d.categoriaId} onChange={e => setD({ ...d, categoriaId: Number(e.target.value) })}>
            {categorias(db).map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </label>
        <label className="campo"><span>Tipo <span className="tenue">(sirve de filtro en la web)</span></span>
          <input list="tipos" value={d.grupo} onChange={e => setD({ ...d, grupo: e.target.value })} placeholder="Ej.: Pollo, Pescado, Ensaladas" />
          <datalist id="tipos">{grupos.map(g => <option key={g} value={g} />)}</datalist>
        </label>
        <label className="campo"><span>Descripción corta <span className="tenue">(opcional)</span></span><input value={d.descripcion} maxLength={70} onChange={e => setD({ ...d, descripcion: e.target.value })} /></label>
        {esAgregado && <label className="campo">Precio (S/)<input type="number" inputMode="decimal" min={0} step={0.5} value={d.precio || ''} onChange={e => setD({ ...d, precio: Number(e.target.value) })} /></label>}
        {!esAgregado && <label className="campo"><span>Presas para elegir <span className="tenue">(opcional, separadas por coma)</span></span><input value={d.presas} onChange={e => setD({ ...d, presas: e.target.value })} placeholder="Pierna, Pecho, Encuentro" /></label>}
        <label className="casilla-linea"><input type="checkbox" checked={d.activo} onChange={e => setD({ ...d, activo: e.target.checked })} /> Disponible para armar menús</label>
        <button className="btn pri grande">Guardar</button>
      </form>
    </Hoja>
  )
}

/* ---------- Partes del menú ---------- */
function Partes() {
  const db = useDB()
  const decir = useDecir()
  const [nueva, setNueva] = useState({ nombre: '', agregado: false })
  const crear = (e: FormEvent) => {
    e.preventDefault()
    if (decir(ejecutar(d => guardarCategoria(d, nueva)), 'Parte creada. Ahora agrégale platos.')) setNueva({ nombre: '', agregado: false })
  }
  const lista = categorias(db)
  return (
    <section className="tarjeta">
      <p className="tenue">Son los bloques con los que se arma un menú. Puedes crear otros (por ejemplo, Sopa o Bebida). El orden de aquí es el orden en que elige el cliente.</p>
      <ul className="partes-lista">
        {lista.map((c, i) => (
          <li key={c.id}>
            <input defaultValue={c.nombre} aria-label="Nombre de la parte" onBlur={e => { const v = e.target.value.trim(); if (v !== c.nombre && !decir(ejecutar(d => guardarCategoria(d, { ...c, nombre: v })), 'Nombre actualizado.')) e.target.value = c.nombre }} />
            <small>{db.platos.filter(p => p.categoriaId === c.id).length} platos{c.agregado ? ' · con precio propio' : ''}</small>
            <button type="button" className="ico" aria-label={`Subir ${c.nombre}`} disabled={!i} onClick={() => ejecutar(d => moverCategoria(d, c.id, -1))}><Icono n="arriba" t={16} /></button>
            <button type="button" className="ico" aria-label={`Bajar ${c.nombre}`} disabled={i === lista.length - 1} onClick={() => ejecutar(d => moverCategoria(d, c.id, 1))}><Icono n="abajo" t={16} /></button>
            <button type="button" className="ico" aria-label={`Eliminar ${c.nombre}`} onClick={() => decir(ejecutar(d => borrarCategoria(d, c.id)), 'Parte eliminada.')}><Icono n="cerrar" t={16} /></button>
          </li>
        ))}
      </ul>
      <form onSubmit={crear}>
        <div className="barra-busqueda">
          <input value={nueva.nombre} onChange={e => setNueva({ ...nueva, nombre: e.target.value })} placeholder="Nueva parte (ej.: Sopa)" aria-label="Nueva parte" />
          <button className="btn sec"><Icono n="mas" /> Crear</button>
        </div>
        <label className="casilla-linea"><input type="checkbox" checked={nueva.agregado} onChange={e => setNueva({ ...nueva, agregado: e.target.checked })} /> Sus platos se venden aparte, con precio propio</label>
      </form>
    </section>
  )
}
