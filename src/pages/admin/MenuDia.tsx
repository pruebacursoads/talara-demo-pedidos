// Publicar el menú del día y ajustar el stock: la tarea diaria del negocio. El calendario sirve para programar
// de una vez los menús de todo el mes (día por día, repitiendo uno o asignando menús de la biblioteca) y marcar feriados.
// Solo se ve lo que está en el menú; el resto de la carta se busca cuando hace falta.
import { useState } from 'react'
import Desplegable from '../../components/Desplegable'
import Foto from '../../components/Foto'
import { Hoja, Icono, useAviso } from '../../components/ui'
import Selector from './Selector'
import { ejecutar, useDB } from '../../lib/store'
import {
  agregarAlMenu, ajustarStock, asignarMenu, borrarDeBiblioteca, categoriaDe, categorias, copiarMenu, diasHabiles, disponible, fechaEnCurso, guardarEnBiblioteca,
  marcarFeriado, menuAnterior, menuDe, nombreLibre, platosDeMenu, platosDeParte, publicarMenu, quitarDelMenu, quitarFeriado, quitarMenu, renombrarEnBiblioteca,
  textoForma, textoPartes, tituloMenu,
} from '../../lib/reglas'
import { diaSemana, esDiaDeSemana, esHabil, fechaCorta, fechaLarga, hora12, iso, mesAnio, siguienteHabil, soles } from '../../lib/fechas'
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
  const [elegida, setPestana] = useState<'actual' | 'nuevo' | 'calendario' | ''>('')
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
      <p className="guia">Aquí eliges <b>qué platos se venden cada día</b> y cuántas porciones hay de cada uno. Con el <b>Calendario</b> programas los menús de todo el mes.</p>
      <div className="modo dias">
        <button aria-pressed={pestana === 'actual'} onClick={() => setPestana('actual')}><b>{diaSemana(db.fecha)}</b><small>{terminado ? 'ya se vendió' : menuDe(db, db.fecha) ? 'en venta' : 'por publicar'}</small></button>
        <button aria-pressed={pestana === 'nuevo'} onClick={() => setPestana('nuevo')}><b>{diaSemana(siguiente)}</b><small>el siguiente</small></button>
        <button aria-pressed={pestana === 'calendario'} onClick={() => setPestana('calendario')}><b>Calendario</b><small>programar días</small></button>
      </div>
      {pestana === 'calendario' ? <Calendario /> : (
        <>
          <p className={`nota ${menu ? 'ok' : ''}`}>{estado}</p>
          {menu ? <Publicado key={menu.id} menu={menu} /> : <Nuevo key={fecha} fecha={fecha} />}
        </>
      )}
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
  const programar = fecha > siguienteHabil(db.fecha) // un día más allá del siguiente: se programa, no se publica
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
    aviso(r.ok ? `Menú del ${fechaLarga(fecha)} ${programar ? 'programado' : 'publicado'}.` : r.error, r.ok ? 'ok' : 'mal')
  }
  return (
    <section className="tarjeta">
      <h2>{fechaLarga(fecha)} <small>{elegidos.length} platos</small></h2>
      <p className="tenue">{elegidos.length ? 'Viene copiado del menú anterior: cambia lo que haga falta y' : 'Agrega los platos de cada sección y'} {programar ? 'prográmalo' : 'publica'}.{db.config.repetirMenu && !programar && elegidos.length ? ' Si no lo haces, esta copia sale sola.' : ''}</p>
      {elegidos.length > 0 && <button type="button" className="btn enlace chico" onClick={() => setStock({})}>Empezar de cero</button>}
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
      <button className="btn pri grande" onClick={publicar}>{programar ? 'Programar' : 'Publicar'} menú · {elegidos.length} platos</button>
      {buscar && (
        <Selector categoriaId={parte} elegidos={elegidos.map(p => p.id)} onCerrar={() => setBuscar(false)}
          onAlternar={(platos, quitar) => poner(platos, quitar ? 0 : 10)} />
      )}
    </section>
  )
}

/* ---------- Calendario: programar los menús de todo el mes ---------- */
const CABECERA = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const finDeMes = (fecha: string) => iso(new Date(Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7)), 0))
type Hojas = '' | 'copiar' | 'guardar' | 'asignar' | 'feriado'
type Programado = { creados: number; cambiados: number; saltados: number }
const resultado = ({ creados, cambiados, saltados }: Programado) =>
  `Listo: ${creados} ${creados === 1 ? 'día programado' : 'días programados'}${cambiados ? `, ${cambiados} cambiados` : ''}${saltados ? `, ${saltados} ya tenían menú y no se tocaron` : ''}.`

function Calendario() {
  const db = useDB()
  const aviso = useAviso()
  const primerLibre = () => {
    let f = fechaEnCurso(db)
    for (let i = 0; i < 40 && menuDe(db, f); i++) f = siguienteHabil(f)
    return f
  }
  const [elegida, setElegida] = useState(primerLibre)
  const [mes, setMes] = useState(() => elegida.slice(0, 7))
  const [hoja, setHoja] = useState<Hojas>('')
  const [y, m] = mes.split('-').map(Number)
  const vacias = (new Date(y, m - 1, 1).getDay() + 6) % 7
  const celdas = [...Array<null>(vacias).fill(null), ...Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => iso(new Date(y, m - 1, i + 1)))]
  const porProgramar = celdas.filter((f): f is string => !!f && esHabil(f) && f >= db.fecha)
  const programados = porProgramar.filter(f => menuDe(db, f)).length
  const irAlMes = (paso: number) => setMes(iso(new Date(y, m - 1 + paso, 1)).slice(0, 7))
  const menu = menuDe(db, elegida)
  const feriado = db.feriados.find(f => f.fecha === elegida)
  const futuro = elegida > db.fecha
  const conPedidos = !!menu && db.pedidos.some(p => p.menuId === menu.id)

  const nota = !menu ? 'Todavía no tiene menú. Elige los platos y toca “Programar menú”, o usa uno de la biblioteca.'
    : !futuro ? 'Es el menú que se vende ahora. Aquí también puedes ajustar sus porciones.'
      : db.config.publicacionActiva ? `Programado: los clientes lo verán la tarde anterior, a las ${hora12(db.config.horaPublica)}` : 'Programado: los clientes lo verán cuando termine la venta del día anterior.'

  return (
    <>
      <section className="tarjeta calendario">
        <div className="cal-cab">
          <button type="button" className="ico" aria-label="Mes anterior" onClick={() => irAlMes(-1)}><Icono n="atras" /></button>
          <h2>{mesAnio(`${mes}-01`)}</h2>
          <button type="button" className="ico adelante" aria-label="Mes siguiente" onClick={() => irAlMes(1)}><Icono n="atras" /></button>
        </div>
        <p className="tenue">{porProgramar.length ? `${programados} de ${porProgramar.length} días de atención con menú.` : 'Este mes ya pasó.'} Toca un día para armar su menú.</p>
        <div className="cal-rejilla">
          {CABECERA.map((d, i) => <b key={i} aria-hidden="true">{d}</b>)}
          {celdas.map((f, i) => {
            if (!f) return <span key={`v${i}`} />
            const m2 = menuDe(db, f)
            const fer = db.feriados.find(x => x.fecha === f)
            const libre = esDiaDeSemana(f) && f >= db.fecha
            return (
              <button type="button" key={f} className={`dia ${m2 ? 'con' : ''} ${fer ? 'feriado' : ''} ${f === db.fecha ? 'hoy' : ''}`} disabled={!libre} aria-pressed={f === elegida}
                aria-label={`${fechaLarga(f)}${fer ? `, feriado: ${fer.nombre}` : m2 ? `, con ${m2.nombre ?? 'menú'}` : libre ? ', sin menú' : ''}`} onClick={() => setElegida(f)}>
                <b>{Number(f.slice(8))}</b>
                {m2 && <i aria-hidden="true" />}
                {fer && <small aria-hidden="true">feriado</small>}
              </button>
            )
          })}
        </div>
        <p className="tenue leyenda"><i /> con menú programado <span className="ley-feriado">feriado</span> no se atiende</p>
      </section>

      <h2 className="cal-dia">{fechaLarga(elegida)}</h2>
      {feriado ? (
        <section className="tarjeta">
          <p className="nota">Feriado: <b>{feriado.nombre}</b>. Ese día no se atiende: no lleva menú, el calendario lo salta al copiar y la web pasa sola al siguiente día de atención.</p>
          {futuro && (
            <button type="button" className="btn sec" onClick={() => {
              const r = ejecutar(d => quitarFeriado(d, elegida))
              aviso(r.ok ? `El ${fechaLarga(elegida)} vuelve a ser día de atención.` : r.error, r.ok ? 'ok' : 'mal')
            }}>Sí se atiende: quitar el feriado</button>
          )}
        </section>
      ) : (
        <>
          <p className={`nota ${menu ? 'ok' : ''}`}>{nota}{menu?.nombre ? ` Viene de la biblioteca: ${menu.nombre}.` : ''}</p>
          {menu ? <Publicado key={menu.id} menu={menu} /> : <Nuevo key={elegida} fecha={elegida} />}
          <div className="acciones">
            {!menu && db.biblioteca.length > 0 && <button type="button" className="btn sec" onClick={() => setHoja('asignar')}><Icono n="menu" /> Usar un menú de la biblioteca</button>}
            {menu && <button type="button" className="btn sec" onClick={() => setHoja('copiar')}><Icono n="copiar" /> Copiar a otros días</button>}
            {menu && <button type="button" className="btn sec" onClick={() => setHoja('guardar')}><Icono n="mas" /> Guardar en la biblioteca</button>}
            {menu && futuro && (
              <button type="button" className="btn enlace" onClick={() => {
                const r = ejecutar(d => quitarMenu(d, elegida))
                aviso(r.ok ? `Se quitó el menú del ${fechaLarga(elegida)}.` : r.error, r.ok ? 'ok' : 'mal')
              }}>Quitar el menú de este día</button>
            )}
            {futuro && !conPedidos && <button type="button" className="btn enlace" onClick={() => setHoja('feriado')}>Marcar como feriado</button>}
          </div>
        </>
      )}

      <Biblioteca inicio={primerLibre()} />
      <Feriados />

      {hoja === 'copiar' && menu && (
        <Programar titulo="Copiar este menú a otros días" inicio={siguienteHabil(elegida)} salvo={elegida} onCerrar={() => setHoja('')}
          texto={`Se repite el menú del ${fechaLarga(elegida)}, con sus porciones, en los días de atención del rango que elijas.`}
          hacer={(d, desde, hasta, reemplazar) => copiarMenu(d, elegida, desde, hasta, reemplazar)} />
      )}
      {hoja === 'asignar' && <Asignar inicio={elegida} hasta={elegida} onCerrar={() => setHoja('')} />}
      {hoja === 'guardar' && menu && <Guardar menu={menu} onCerrar={() => setHoja('')} />}
      {hoja === 'feriado' && <MarcarFeriado fecha={elegida} onCerrar={() => setHoja('')} />}
    </>
  )
}

/** Elegir un rango de fechas y programar en cada día de atención. */
function Programar({ titulo, texto, inicio, hasta: fin, salvo, hacer, onCerrar, children }: {
  titulo: string; texto: string; inicio: string; hasta?: string; salvo?: string; children?: React.ReactNode
  hacer: (d: DB, desde: string, hasta: string, reemplazar: boolean) => Programado; onCerrar: () => void
}) {
  const db = useDB()
  const aviso = useAviso()
  const [desde, setDesde] = useState(inicio)
  const [hasta, setHasta] = useState(fin ?? finDeMes(inicio))
  const [reemplazar, setReemplazar] = useState(false)
  const dias = hasta >= desde ? diasHabiles(desde, hasta).filter(f => f !== salvo && f >= db.fecha) : []
  const programar = () => {
    const r = ejecutar(d => hacer(d, desde, hasta, reemplazar))
    if (!r.ok) return aviso(r.error, 'mal')
    aviso(resultado(r.valor))
    onCerrar()
  }
  return (
    <Hoja titulo={titulo} onCerrar={onCerrar}>
      {children}
      <p>{texto} Se saltan sábados, domingos y feriados.</p>
      <label className="campo">Desde<input type="date" value={desde} min={db.fecha} onChange={e => e.target.value && setDesde(e.target.value)} /></label>
      <label className="campo">Hasta<input type="date" value={hasta} min={desde} onChange={e => e.target.value && setHasta(e.target.value)} /></label>
      <label className="casilla-linea"><input type="checkbox" checked={reemplazar} onChange={e => setReemplazar(e.target.checked)} /> Cambiar también los días que ya tienen menú</label>
      <p className="nota">{dias.length ? `Se programan hasta ${dias.length} ${dias.length === 1 ? 'día' : 'días'}. Lo que ya se está vendiendo no se toca.` : 'No hay días de atención por programar en ese rango.'}</p>
      <button type="button" className="btn pri grande" disabled={!dias.length} onClick={programar}>Programar {dias.length} {dias.length === 1 ? 'día' : 'días'}</button>
    </Hoja>
  )
}

/* ---------- Biblioteca: menús con nombre que luego se asignan a fechas ---------- */
const platosGuardados = (db: DB, platos: { platoId: number }[]) =>
  platos.map(x => db.platos.find(p => p.id === x.platoId)).filter((p): p is Plato => !!p && p.activo)

function Biblioteca({ inicio }: { inicio: string }) {
  const db = useDB()
  const aviso = useAviso()
  const [asignando, setAsignando] = useState(0)
  return (
    <details className="tarjeta plegable">
      <summary><h2>Biblioteca de menús <small>{db.biblioteca.length} {db.biblioteca.length === 1 ? 'guardado' : 'guardados'}</small></h2></summary>
      <p className="tenue">Guarda con nombre los menús que repites (Menú A, Menú B…) y luego asígnalos a las fechas que quieras. Para guardar uno, elige en el calendario un día con menú y toca “Guardar en la biblioteca”.</p>
      {!db.biblioteca.length && <p className="vacio">Todavía no hay menús guardados.</p>}
      <ul className="premios-lista">
        {db.biblioteca.map(m => {
          const platos = platosGuardados(db, m.platos)
          return (
            <li key={m.id}>
              <div>
                <input className="nombre-punto" defaultValue={m.nombre} maxLength={40} aria-label="Nombre del menú" onBlur={e => {
                  const v = e.target.value.trim()
                  if (v === m.nombre) return
                  const r = ejecutar(d => renombrarEnBiblioteca(d, m.id, v))
                  if (!r.ok) { aviso(r.error, 'mal'); e.target.value = m.nombre }
                }} />
                <small>{platos.length} platos: {platos.slice(0, 4).map(p => p.nombre).join(', ')}{platos.length > 4 ? '…' : ''}</small>
              </div>
              <button type="button" className="btn sec chico" onClick={() => setAsignando(m.id)}>Asignar a fechas</button>
              <button type="button" className="btn enlace chico" onClick={() => { if (window.confirm(`¿Borrar «${m.nombre}» de la biblioteca? Los días ya programados no cambian.`)) ejecutar(d => borrarDeBiblioteca(d, m.id)) }}>Borrar</button>
            </li>
          )
        })}
      </ul>
      {asignando > 0 && <Asignar id={asignando} inicio={inicio} onCerrar={() => setAsignando(0)} />}
    </details>
  )
}

function Asignar({ id, inicio, hasta, onCerrar }: { id?: number; inicio: string; hasta?: string; onCerrar: () => void }) {
  const db = useDB()
  const [elegido, setElegido] = useState(id ?? db.biblioteca[0]?.id ?? 0)
  const m = db.biblioteca.find(x => x.id === elegido)
  return (
    <Programar titulo={m ? `Asignar «${m.nombre}»` : 'Asignar un menú'} inicio={inicio} hasta={hasta} onCerrar={onCerrar}
      texto="Se pone ese menú, con sus porciones, en los días de atención del rango que elijas."
      hacer={(d, desde, h, reemplazar) => asignarMenu(d, elegido, desde, h, reemplazar)}>
      {!id && <Desplegable titulo="¿Qué menú?" valor={elegido} onElegir={setElegido} opciones={db.biblioteca.map(x => ({ valor: x.id, texto: x.nombre, nota: `${platosGuardados(db, x.platos).length} platos` }))} />}
    </Programar>
  )
}

function Guardar({ menu, onCerrar }: { menu: Menu; onCerrar: () => void }) {
  const db = useDB()
  const aviso = useAviso()
  const [nombre, setNombre] = useState(menu.nombre ?? nombreLibre(db))
  const existe = db.biblioteca.find(x => x.nombre.toLowerCase() === nombre.trim().toLowerCase())
  const guardar = () => {
    const platos = db.menuPlatos.filter(x => x.menuId === menu.id).map(x => ({ platoId: x.platoId, stock: x.inicial ?? x.stock }))
    const r = ejecutar(d => {
      guardarEnBiblioteca(d, nombre, platos)
      d.menus.find(x => x.id === menu.id)!.nombre = nombre.trim()
    })
    if (!r.ok) return aviso(r.error, 'mal')
    aviso(existe ? `«${nombre.trim()}» se actualizó con estos platos.` : `«${nombre.trim()}» quedó en la biblioteca.`)
    onCerrar()
  }
  return (
    <Hoja titulo="Guardar en la biblioteca" onCerrar={onCerrar}>
      <p>Se guardan los platos de este día con sus porciones, para asignarlos después a otras fechas.</p>
      <label className="campo">Nombre del menú<input value={nombre} maxLength={40} onChange={e => setNombre(e.target.value)} placeholder="Ej.: Menú A" /></label>
      <p className="nota">{existe ? `Ya hay un «${existe.nombre}»: sus platos se reemplazan por los de este día.` : 'Se guarda como un menú nuevo.'}</p>
      <button type="button" className="btn pri grande" onClick={guardar}>Guardar en la biblioteca</button>
    </Hoja>
  )
}

/* ---------- Feriados ---------- */
function MarcarFeriado({ fecha, onCerrar }: { fecha: string; onCerrar: () => void }) {
  const aviso = useAviso()
  const [nombre, setNombre] = useState('')
  const marcar = () => {
    const r = ejecutar(d => marcarFeriado(d, fecha, nombre))
    if (!r.ok) return aviso(r.error, 'mal')
    aviso(`El ${fechaLarga(fecha)} quedó como feriado.`)
    onCerrar()
  }
  return (
    <Hoja titulo="Marcar como feriado" onCerrar={onCerrar}>
      <p>El {fechaLarga(fecha)} no se atenderá. Si tenía un menú programado, se quita.</p>
      <label className="campo">Motivo<input value={nombre} maxLength={60} onChange={e => setNombre(e.target.value)} placeholder="Ej.: Día no laborable" /></label>
      <button type="button" className="btn pri grande" onClick={marcar}>Marcar como feriado</button>
    </Hoja>
  )
}

function Feriados() {
  const db = useDB()
  const aviso = useAviso()
  const [nuevo, setNuevo] = useState({ fecha: '', nombre: '' })
  const proximos = db.feriados.filter(f => f.fecha >= db.fecha)
  const decir = (r: { ok: boolean; error?: string }, bien: string) => aviso(r.ok ? bien : r.error!, r.ok ? 'ok' : 'mal')
  return (
    <details className="tarjeta plegable">
      <summary><h2>Feriados <small>{proximos.length} próximos</small></h2></summary>
      <p className="tenue">Esos días no se atiende: el calendario los salta al programar y la web pasa sola al siguiente día de atención. Ya vienen los feriados nacionales; agrega o quita los que cambie el Gobierno.</p>
      <ul className="premios-lista">
        {proximos.map(f => (
          <li key={f.fecha}>
            <div><b>{fechaLarga(f.fecha)}</b><small>{f.nombre}</small></div>
            {f.fecha > db.fecha && <button type="button" className="btn enlace chico" onClick={() => decir(ejecutar(d => quitarFeriado(d, f.fecha)), 'Feriado quitado: ese día sí se atiende.')}>Quitar</button>}
          </li>
        ))}
      </ul>
      <form className="filtros" onSubmit={e => {
        e.preventDefault()
        const r = ejecutar(d => marcarFeriado(d, nuevo.fecha, nuevo.nombre))
        decir(r, 'Feriado agregado.')
        if (r.ok) setNuevo({ fecha: '', nombre: '' })
      }}>
        <h3>Agregar un feriado</h3>
        <label className="campo">Fecha<input type="date" value={nuevo.fecha} min={siguienteHabil(db.fecha)} onChange={e => setNuevo({ ...nuevo, fecha: e.target.value })} /></label>
        <input value={nuevo.nombre} maxLength={60} onChange={e => setNuevo({ ...nuevo, nombre: e.target.value })} placeholder="Motivo (ej.: Día no laborable)" aria-label="Motivo del feriado" />
        <button className="btn sec">Agregar feriado</button>
      </form>
    </details>
  )
}
