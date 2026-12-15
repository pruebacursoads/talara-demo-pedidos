// Publicar el menú del día y ajustar el stock: la tarea diaria del negocio.
// Solo se ve lo que está en el menú; el resto de la carta se busca cuando hace falta.
import { useState } from 'react'
import Desplegable from '../../components/Desplegable'
import Foto from '../../components/Foto'
import { Icono, useAviso } from '../../components/ui'
import Selector from './Selector'
import { ejecutar, useDB } from '../../lib/store'
import { agregarAlMenu, ajustarStock, categoriaDe, categorias, disponible, menuAnterior, menuDe, platosDeMenu, platosDeParte, publicarMenu, quitarDelMenu, textoForma, textoPartes, tituloMenu } from '../../lib/reglas'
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
  const menus = db.formulas.filter(f => f.activa).map(f => ({ ...f, faltan: f.partes.filter(c => !partes.has(c)) }))
  const listos = menus.filter(f => !f.faltan.length).length
  return (
    <details className="se-ofrece">
      <summary><span>El cliente podrá pedir <b>{listos} de {menus.length} menús</b></span> <Icono n="desplegar" t={18} /></summary>
      <ul>
        {menus.map(f => (
          <li key={f.id} className={f.faltan.length ? 'falta' : ''}>
            <span>{f.nombre}</span>
            <b>{f.faltan.length ? `falta ${textoPartes(db, [...new Set(f.faltan)]).toLowerCase()}` : soles(f.precio)}</b>
          </li>
        ))}
      </ul>
    </details>
  )
}

function Pestanas({ valor, onCambiar, cuenta }: { valor: number; onCambiar: (id: number) => void; cuenta: (id: number) => number }) {
  const db = useDB()
  return (
    <Desplegable clase="grande" titulo="Sección que estás viendo · toca para cambiar" encabezado="Elige la sección" valor={valor} onElegir={onCambiar}
      opciones={categorias(db).map(c => ({ valor: c.id, texto: c.nombre, lado: `${cuenta(c.id)}` }))} />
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
  const terminado = db.momento === 'cerrado'
  // Cuando la venta del día ya terminó, lo que toca es el siguiente.
  const [elegida, setPestana] = useState<'actual' | 'nuevo' | ''>('')
  const pestana = elegida || (terminado ? 'nuevo' : 'actual')
  const fecha = pestana === 'actual' ? db.fecha : siguiente
  const menu = menuDe(db, fecha)
  const c = db.config
  const estado = !menu ? 'Todavía no está publicado. Revisa los platos y toca “Publicar menú”.'
    : pestana === 'nuevo' ? (c.publicacionActiva ? `Listo. Los clientes lo verán a las ${hora12(c.horaPublica)}` : 'Listo. Los clientes lo verán cuando termine la venta de hoy.')
    : terminado ? 'La venta de este día ya terminó.' : 'Publicado: los clientes ya lo están viendo.'
  return (
    <>
      <h1>Menú del día</h1>
      <p className="guia">Aquí eliges <b>qué platos se venden cada día</b> y cuántas porciones hay de cada uno.</p>
      <div className="modo dias">
        <button aria-pressed={pestana === 'actual'} onClick={() => setPestana('actual')}><b>{diaSemana(db.fecha)}</b><small>{terminado ? 'ya se vendió' : menu || pestana === 'nuevo' ? 'en venta' : 'por publicar'}</small></button>
        <button aria-pressed={pestana === 'nuevo'} onClick={() => setPestana('nuevo')}><b>{diaSemana(siguiente)}</b><small>el siguiente</small></button>
      </div>
      <p className={`nota ${menu ? 'ok' : ''}`}>{estado}</p>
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
        <p className="tenue">Elige la sección. Con <b>− +</b> cambias las porciones; <b>Quitar</b> lo saca del menú y <b>Se acabó</b> lo marca agotado.</p>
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
        <button type="button" className="btn sec grande" onClick={() => setBuscar(true)}><Icono n="mas" /> Agregar {categoriaDe(db, parte)?.nombre.toLowerCase()}</button>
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
  const base = menuAnterior(db, fecha)
  // Se parte del menú anterior: casi siempre solo cambian uno o dos platos.
  const [stock, setStock] = useState<Record<number, number>>(() => Object.fromEntries(base ? platosDeMenu(db, base.id).map(x => [x.plato.id, x.mp.inicial ?? x.mp.stock]) : []))
  const [parte, setParte] = useState(categorias(db)[0].id)
  const [buscar, setBuscar] = useState(false)
  const elegidos = db.platos.filter(p => stock[p.id] > 0)
  const filas = elegidos.filter(p => p.categoriaId === parte)
  const poner = (platos: Pick<Plato, 'id'>[], n: number) => setStock(s => ({ ...s, ...Object.fromEntries(platos.map(p => [p.id, n])) }))
  const publicar = () => {
    const r = ejecutar(d => publicarMenu(d, fecha, elegidos.map(p => ({ platoId: p.id, stock: stock[p.id] }))))
    aviso(r.ok ? `Menú del ${fechaLarga(fecha)} publicado.` : r.error, r.ok ? 'ok' : 'mal')
  }
  return (
    <section className="tarjeta">
      <h2>{fechaLarga(fecha)} <small>{elegidos.length} platos</small></h2>
      <p className="tenue">Viene copiado del menú anterior: cambia lo que haga falta y publica.{db.config.repetirMenu ? ' Si no lo haces, esta copia sale sola.' : ''}</p>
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
      <button type="button" className="btn sec grande agregar-seccion" onClick={() => setBuscar(true)}><Icono n="mas" /> Agregar {categoriaDe(db, parte)?.nombre.toLowerCase()}</button>
      <button className="btn pri grande" onClick={publicar}>Publicar menú · {elegidos.length} platos</button>
      {buscar && (
        <Selector categoriaId={parte} elegidos={elegidos.map(p => p.id)} onCerrar={() => setBuscar(false)}
          onAlternar={(platos, quitar) => poner(platos, quitar ? 0 : 10)} />
      )}
    </section>
  )
}
