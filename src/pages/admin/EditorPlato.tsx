// Crear o editar un plato. Al guardarlo se puede poner de una vez en el menú.
import { useState, type FormEvent } from 'react'
import Desplegable from '../../components/Desplegable'
import Foto, { reducirFoto } from '../../components/Foto'
import { Hoja, Icono, useAviso } from '../../components/ui'
import { ejecutar, useDB } from '../../lib/store'
import { categoriaDe, categorias, guardarPlato, menuDe, ponerEnMenu, type DatosPlato } from '../../lib/reglas'
import { deCuando } from '../../lib/fechas'
import type { Plato } from '../../lib/types'

export default function EditorPlato({ plato, parte, fecha, onCreado, onCerrar }: {
  plato?: Plato
  parte: number
  fecha?: string // día del menú donde se puede poner de una vez
  onCreado?: (ids: number[]) => void
  onCerrar: () => void
}) {
  const db = useDB()
  const aviso = useAviso()
  const [d, setD] = useState<DatosPlato>(() => ({
    id: plato?.id, nombre: plato?.familia ?? plato?.nombre ?? '', categoriaId: plato?.categoriaId ?? parte, grupo: plato?.grupo ?? '',
    descripcion: plato?.descripcion ?? '', precio: plato?.precio ?? 0, foto: plato?.foto,
    presas: plato?.familia ? db.platos.filter(p => p.familia === plato.familia && p.activo).map(p => p.variante).join(', ') : '',
    activo: plato ? db.platos.some(p => p.activo && (plato.familia ? p.familia === plato.familia : p.id === plato.id)) : true,
  }))
  const [poner, setPoner] = useState(!plato)
  const [porciones, setPorciones] = useState(10)

  const esExtra = !!categoriaDe(db, d.categoriaId)?.agregado
  const grupos = [...new Set(db.platos.filter(p => p.categoriaId === d.categoriaId && p.grupo).map(p => p.grupo!))]
  const suyos = plato ? db.platos.filter(p => (plato.familia ? p.familia === plato.familia && p.activo : p.id === plato.id)) : []
  const menu = fecha ? menuDe(db, fecha) : undefined
  const yaEsta = !!menu && suyos.some(p => db.menuPlatos.some(m => m.menuId === menu.id && m.platoId === p.id))
  const delMenu = fecha ? `menú ${deCuando(fecha)}` : ''

  const subir = (archivo?: File) => {
    if (archivo) reducirFoto(archivo).then(foto => setD(x => ({ ...x, foto })), () => aviso('No se pudo leer esa imagen.', 'mal'))
  }
  const guardar = (e: FormEvent) => {
    e.preventDefault()
    const alMenu = !!fecha && poner && !yaEsta && d.activo
    const r = ejecutar(base => {
      const ids = guardarPlato(base, d)
      if (alMenu) ponerEnMenu(base, fecha, ids, porciones)
      return ids
    })
    if (!r.ok) return aviso(r.error, 'mal')
    if (!plato) onCreado?.(r.valor)
    aviso(alMenu ? `Guardado y puesto en el ${delMenu}.` : onCreado ? 'Plato creado y puesto en el menú.' : 'Plato guardado.')
    onCerrar()
  }

  return (
    <Hoja titulo={plato ? 'Editar plato' : 'Nuevo plato'} onCerrar={onCerrar}>
      <form onSubmit={guardar} noValidate>
        <label className="campo">Nombre del plato<input value={d.nombre} onChange={e => setD({ ...d, nombre: e.target.value })} placeholder="Ej.: Lomo saltado" /></label>

        <Desplegable titulo="¿Qué es?" valor={d.categoriaId} onElegir={categoriaId => setD({ ...d, categoriaId })}
          opciones={categorias(db).map(c => ({ valor: c.id, texto: c.nombre, nota: c.agregado ? 'Se cobra aparte' : undefined }))} />

        <div className="editor-foto">
          <Foto plato={d} />
          <div>
            <label className="btn sec chico"><Icono n="foto" t={16} /> {d.foto ? 'Cambiar foto' : 'Poner foto'}<input type="file" accept="image/*" hidden onChange={e => subir(e.target.files?.[0])} /></label>
            {d.foto && <button type="button" className="btn enlace chico" onClick={() => setD({ ...d, foto: undefined })}>Quitar</button>}
          </div>
        </div>

        {esExtra ? (
          <label className="campo">Precio aparte (S/)<input type="number" inputMode="decimal" min={0} step={0.5} value={d.precio || ''} onChange={e => setD({ ...d, precio: Number(e.target.value) })} /><small>Se cobra además del menú.</small></label>
        ) : (
          <label className="campo">¿El cliente elige presa? <small>Solo para pollo y similares. Sepáralas con comas.</small>
            <input value={d.presas} onChange={e => setD({ ...d, presas: e.target.value })} placeholder="Ej.: Pierna, Pecho, Encuentro" />
          </label>
        )}

        <details className="mas-detalles">
          <summary>Más detalles (opcional)</summary>
          <label className="campo">Grupo<small>El cliente puede filtrar por él: Pollo, Pescado, Ensaladas…</small>
            <input list="tipos" value={d.grupo} onChange={e => setD({ ...d, grupo: e.target.value })} />
            <datalist id="tipos">{grupos.map(g => <option key={g} value={g} />)}</datalist>
          </label>
          <label className="campo">Descripción corta<input value={d.descripcion} maxLength={70} onChange={e => setD({ ...d, descripcion: e.target.value })} /></label>
        </details>

        {fecha && d.activo && (yaEsta
          ? <p className="nota ok">Ya está en el {delMenu}.</p>
          : (
            <div className="al-menu">
              <label className="casilla-linea"><input type="checkbox" checked={poner} onChange={e => setPoner(e.target.checked)} /> <b>Ponerlo en el {delMenu}</b></label>
              {poner && <label className="campo">¿Cuántas porciones?<input type="number" inputMode="numeric" min={1} value={porciones} onChange={e => setPorciones(Math.max(1, Math.floor(Number(e.target.value) || 1)))} /></label>}
            </div>
          ))}

        {plato && (
          <div className="auto">
            <label className="interruptor"><input type="checkbox" checked={d.activo} onChange={e => setD({ ...d, activo: e.target.checked })} /><i /><span>Lo sigo preparando</span></label>
            <p className="tenue">Si lo apagas, se guarda pero ya no aparece al armar el menú.</p>
          </div>
        )}

        <button className="btn pri grande">Guardar plato</button>
      </form>
    </Hoja>
  )
}
