// Publicar el menú del día y ajustar el stock: la tarea diaria del negocio.
// Solo se ve lo que está en el menú; el resto de la carta se busca cuando hace falta.
import { useState } from 'react'
import Foto from '../../components/Foto'
import { Icono, useAviso } from '../../components/ui'
import Selector from './Selector'
import { ejecutar, useDB } from '../../lib/store'
import { agregarAlMenu, ajustarStock, categorias, disponible, menuDe, platosDeMenu, platosDeParte, publicarMenu, quitarDelMenu, textoForma, textoPartes, tituloMenu } from '../../lib/reglas'
import { diaSemana, fechaCorta, fechaLarga, hora12, siguienteHabil, soles } from '../../lib/fechas'
import type { DB, Menu, Plato } from '../../lib/types'

const textoGrupo = (db: DB, m: Menu) => {
  const partes = categorias(db).map(c => {
    const nombres = [...new Set(platosDeParte(db, m.id, c.id).map(x => x.plato.familia ?? x.plato.nombre))]
    return nombres.length ? `*${c.nombre}*\n${nombres.map(n => `• ${n}`).join('\n')}` : ''
  }).filter(Boolean)
  const hay = new Set(platosDeMenu(db, m.id).map(x => x.plato.categoriaId))
  const precios = db.formulas.filter(f => f.activa && f.partes.every(c => hay.has(c))).map(f => `${f.especial ? '⭐ ' : ''}${f.nombre} (${textoForma(db, f)}): ${soles(f.precio)}`)
  const enlace = `${window.location.origin}${window.location.pathname}`
  return `*TALARA!* · ${tituloMenu(db, m.fecha)} (${fechaCorta(m.fecha)})\n\n${partes.join('\n\n')}\n\n${precios.join('\n')}\nReserva hasta las ${hora12(db.config.horaCierre)}: ${enlace}`
}

/** Muestra qué formas de pedir verá el cliente con los platos elegidos. */
function SeOfrece({ partes }: { partes: Set<number> }) {
  const db = useDB()
  return (
    <div className="se-ofrece">
      <b>El cliente podrá pedir:</b>
      <div>
        {db.formulas.filter(f => f.activa).map(f => {
          const faltan = f.partes.filter(c => !partes.has(c))
          return (
            <span key={f.id} className={`chip ${faltan.length ? 'anulado' : 'entregado'}`}>
              {f.nombre} · {faltan.length ? `falta ${textoPartes(db, [...new Set(faltan)]).toLowerCase()}` : soles(f.precio)}
            </span>
          )
        })}
      </div>
    </div>
  )
}

function Pestanas({ valor, onCambiar, cuenta }: { valor: number; onCambiar: (id: number) => void; cuenta: (id: number) => number }) {
  const db = useDB()
  return (
    <div className="filtro-chips grandes" role="group" aria-label="Parte del menú">
      {categorias(db).map(c => <button type="button" key={c.id} aria-pressed={valor === c.id} onClick={() => onCambiar(c.id)}>{c.nombre} <i>{cuenta(c.id)}</i></button>)}
    </div>
  )
}

function Contador({ valor, min, nombre, onCambiar }: { valor: number; min: number; nombre: string; onCambiar: (n: number) => void }) {
  return (
    <div className="contador">
      <button type="button" aria-label={`Quitar una porción de ${nombre}`} disabled={valor <= min} onClick={() => onCambiar(valor - 1)}><Icono n="menos" t={16} /></button>
      <input type="number" inputMode="numeric" min={min} value={valor} aria-label={`Porciones de ${nombre}`} onChange={e => onCambiar(Math.max(min, Math.floor(Number(e.target.value) || 0)))} />
      <button type="button" aria-label={`Agregar una porción de ${nombre}`} onClick={() => onCambiar(valor + 1)}><Icono n="mas" t={16} /></button>
    </div>
  )
}

export default function MenuDia() {
  const db = useDB()
  const siguiente = siguienteHabil(db.fecha)
  const [pestana, setPestana] = useState<'actual' | 'nuevo'>('actual')
  const fecha = pestana === 'actual' ? db.fecha : siguiente
  const menu = menuDe(db, fecha)
  return (
    <>
      <h1>Menú del día</h1>
      <div className="modo">
        <button aria-pressed={pestana === 'actual'} onClick={() => setPestana('actual')}>En venta · {diaSemana(db.fecha)}</button>
        <button aria-pressed={pestana === 'nuevo'} onClick={() => setPestana('nuevo')}>El siguiente · {diaSemana(siguiente)}</button>
      </div>
      {menu ? <Publicado key={menu.id} menu={menu} /> : <Nuevo key={fecha} fecha={fecha} />}
    </>
  )
}

function Publicado({ menu }: { menu: Menu }) {
  const db = useDB()
  const aviso = useAviso()
  const [parte, setParte] = useState(categorias(db)[0].id)
  const [buscar, setBuscar] = useState(false)
  const texto = textoGrupo(db, menu)
  const enMenu = platosDeMenu(db, menu.id)
  const filas = platosDeParte(db, menu.id, parte)
  const decir = (r: { ok: boolean; error?: string }) => { if (!r.ok) aviso(r.error!, 'mal') }
  const mover = (mpId: number, stock: number) => decir(ejecutar(d => ajustarStock(d, mpId, stock)))
  return (
    <>
      <section className="tarjeta">
        <h2>{fechaLarga(menu.fecha)} <small>{enMenu.length} platos</small></h2>
        <SeOfrece partes={new Set(enMenu.filter(x => disponible(x.mp) > 0).map(x => x.plato.categoriaId))} />
        <Pestanas valor={parte} onCambiar={setParte} cuenta={id => enMenu.filter(x => x.plato.categoriaId === id).length} />
        <div className="rejilla-stock">
          {filas.map(({ mp, plato }) => (
            <div className={`fila-stock ${disponible(mp) ? '' : 'agotada'}`} key={mp.id}>
              <Foto plato={plato} className="mini" />
              <span><b>{plato.nombre}</b><small>{mp.vendidos} vendidas · quedan {disponible(mp)}</small></span>
              <Contador valor={mp.stock} min={mp.vendidos} nombre={plato.nombre} onCambiar={n => mover(mp.id, n)} />
              {mp.vendidos
                ? <button type="button" className="btn enlace chico" disabled={!disponible(mp)} onClick={() => mover(mp.id, mp.vendidos)}>Se acabó</button>
                : <button type="button" className="btn enlace chico" onClick={() => decir(ejecutar(d => quitarDelMenu(d, mp.id)))}>Quitar</button>}
            </div>
          ))}
        </div>
        {!filas.length && <p className="vacio">Nada de esta parte en el menú.</p>}
        <button type="button" className="btn sec" onClick={() => setBuscar(true)}><Icono n="mas" /> Agregar plato</button>
      </section>
      <details className="tarjeta plegable">
        <summary><h2>Texto para el grupo</h2></summary>
        <p className="tenue">Cópialo y pégalo en el grupo de WhatsApp. Ya lleva el enlace para reservar.</p>
        <pre className="texto-grupo">{texto}</pre>
        <button className="btn pri" onClick={() => {
          navigator.clipboard?.writeText(texto).then(() => aviso('Texto copiado.'), () => aviso('No se pudo copiar: selecciónalo y cópialo.', 'mal'))
        }}><Icono n="copiar" /> Copiar texto</button>
      </details>
      {buscar && (
        <Selector categoriaId={parte} elegidos={enMenu.map(x => x.plato.id)} onCerrar={() => setBuscar(false)}
          onAlternar={(platos, quitar) => {
            for (const p of platos) {
              const actual = enMenu.find(x => x.plato.id === p.id)
              if (quitar && actual) decir(ejecutar(d => quitarDelMenu(d, actual.mp.id)))
              else if (!quitar && !actual) decir(ejecutar(d => agregarAlMenu(d, menu.id, p.id, 10)))
            }
          }} />
      )}
    </>
  )
}

function Nuevo({ fecha }: { fecha: string }) {
  const db = useDB()
  const aviso = useAviso()
  const base = menuDe(db, db.fecha)
  // Se parte del menú anterior: casi siempre solo cambian uno o dos platos.
  const [stock, setStock] = useState<Record<number, number>>(() => Object.fromEntries(base ? platosDeMenu(db, base.id).map(x => [x.plato.id, x.mp.stock]) : []))
  const [parte, setParte] = useState(categorias(db)[0].id)
  const [buscar, setBuscar] = useState(false)
  const elegidos = db.platos.filter(p => stock[p.id] > 0)
  const filas = elegidos.filter(p => p.categoriaId === parte)
  const poner = (platos: Plato[], n: number) => setStock(s => ({ ...s, ...Object.fromEntries(platos.map(p => [p.id, n])) }))
  const publicar = () => {
    const r = ejecutar(d => publicarMenu(d, fecha, elegidos.map(p => ({ platoId: p.id, stock: stock[p.id] }))))
    aviso(r.ok ? `Menú del ${fechaLarga(fecha)} publicado.` : r.error, r.ok ? 'ok' : 'mal')
  }
  return (
    <section className="tarjeta">
      <h2>{fechaLarga(fecha)} <small>{elegidos.length} platos</small></h2>
      <p className="tenue">Viene copiado del menú anterior. Cambia lo que haga falta, pon las porciones y publica.</p>
      <SeOfrece partes={new Set(elegidos.map(p => p.categoriaId))} />
      <Pestanas valor={parte} onCambiar={setParte} cuenta={id => elegidos.filter(p => p.categoriaId === id).length} />
      <div className="rejilla-stock">
        {filas.map(p => (
          <div className="fila-stock" key={p.id}>
            <Foto plato={p} className="mini" />
            <span><b>{p.nombre}</b><small>{p.grupo}</small></span>
            <Contador valor={stock[p.id]} min={1} nombre={p.nombre} onCambiar={n => poner([p], n)} />
            <button type="button" className="ico" aria-label={`Sacar ${p.nombre} del menú`} onClick={() => poner([p], 0)}><Icono n="cerrar" t={16} /></button>
          </div>
        ))}
      </div>
      {!filas.length && <p className="vacio">Nada de esta parte todavía.</p>}
      <button type="button" className="btn sec" onClick={() => setBuscar(true)}><Icono n="mas" /> Agregar platos</button>
      <button className="btn pri grande" onClick={publicar}>Publicar menú · {elegidos.length} platos</button>
      <p className="tenue">{db.config.publicacionActiva ? `En la versión final, si lo publicas antes, los clientes lo verán a las ${hora12(db.config.horaPublica)}` : 'La publicación programada está apagada: se ve apenas lo publiques.'}</p>
      {buscar && (
        <Selector categoriaId={parte} elegidos={elegidos.map(p => p.id)} onCerrar={() => setBuscar(false)}
          onAlternar={(platos, quitar) => poner(platos, quitar ? 0 : 10)} />
      )}
    </section>
  )
}
