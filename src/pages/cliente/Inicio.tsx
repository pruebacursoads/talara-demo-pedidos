import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { useNavigate } from 'react-router-dom'
import Marco from './Marco'
import Carrusel from '../../components/Carrusel'
import Foto from '../../components/Foto'
import { Icono, useAviso } from '../../components/ui'
import { accion, useDB, useToken } from '../../lib/store'
import {
  categoriaDe, categorias, clienteDelDispositivo, completa, disponible, fichaDe, formulasDelMenu, idsComida, menuDe,
  nombresComida, platosDeMenu, platosDeParte, precioComida, textoForma, tituloMenu, type Comida,
} from '../../lib/reglas'
import { cuando, hora12, soles } from '../../lib/fechas'
import type { Etapa, Formula, MenuPlato, Plato } from '../../lib/types'

type Carrito = { carrito: Comida[]; setCarrito: Dispatch<SetStateAction<Comida[]>> }
type Item = { mp: MenuPlato; plato: Plato }

/** Una visita por pestaña: alimenta el embudo "entraron y no pidieron". */
const ETAPAS: Etapa[] = ['vio_menu', 'armo_pedido', 'inicio_datos', 'confirmo']
let visitaId = 0
let avanzada = 0
let registrando = false
export function marcarEtapa(etapa: Etapa) {
  const n = ETAPAS.indexOf(etapa)
  if (!visitaId || n <= avanzada) return
  avanzada = n
  void accion('etapaVisita', visitaId, etapa)
}

/** Las presas de un mismo plato van en una sola tarjeta. */
const agrupar = (items: Item[]) => [...items.reduce((m, x) => {
  const clave = x.plato.familia ?? String(x.plato.id)
  return m.set(clave, [...(m.get(clave) ?? []), x])
}, new Map<string, Item[]>()).values()]

export default function Inicio({ carrito, setCarrito }: Carrito) {
  const db = useDB()
  const token = useToken()
  const aviso = useAviso()
  const ir = useNavigate()
  const [formulaId, setFormula] = useState(0)
  const [platos, setPlatos] = useState<number[]>([])
  const [agregados, setAgregados] = useState<number[]>([])
  const [, setTic] = useState(0)
  const menu = db.momento === 'previo' ? undefined : menuDe(db, db.fecha)
  const cliente = clienteDelDispositivo(db, token)

  useEffect(() => {
    if (!visitaId && !registrando) {
      registrando = true
      void accion('visita').then(r => { if (r.ok) visitaId = r.valor; registrando = false })
    }
    const t = setInterval(() => setTic(n => n + 1), 30000)
    return () => clearInterval(t)
  }, [])

  if (!menu) return <Marco><SinMenu /></Marco>
  if (db.momento === 'vehiculo') return <Marco><Vehiculo /></Marco>

  // Unidades ya puestas en el pedido: no se puede pedir más de lo que queda.
  const enCarrito = carrito.flatMap(idsComida)
  const veces = (lista: number[], id: number) => lista.filter(x => x === id).length
  const libres = (mpId: number, otros: number[] = []) => {
    const mp = db.menuPlatos.find(m => m.id === mpId)
    return mp ? disponible(mp) - veces(enCarrito, mpId) - veces(otros, mpId) : 0
  }

  const ofrecidas = formulasDelMenu(db, menu.id).filter(f => f.partes.every(c => platosDeParte(db, menu.id, c).some(x => libres(x.mp.id) > 0)))
  const formula: Formula | undefined = ofrecidas.find(f => f.id === formulaId) ?? ofrecidas.find(f => !f.especial) ?? ofrecidas[0]
  const comida: Comida = { formulaId: formula?.id ?? 0, platos: formula?.partes.map((_, i) => platos[i] ?? 0) ?? [], agregados: formula?.agregados ? agregados : [] }
  const lista = !!formula && completa(db, comida)
  const falta = formula ? comida.platos.findIndex(x => !x) : -1
  const empezada = comida.platos.some(Boolean) || comida.agregados.length > 0
  const precioSel = precioComida(db, comida)
  const totalCarrito = carrito.reduce((s, c) => s + precioComida(db, c), 0)

  const bajarA = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  const marcarVisita = () => marcarEtapa('armo_pedido')

  const cambiarFormula = (f: Formula) => {
    // Lo ya elegido se conserva si la nueva forma también lo incluye.
    const quedan = comida.platos.filter(Boolean)
    setPlatos(f.partes.map(c => {
      const i = quedan.findIndex(id => fichaDe(db, id)?.categoriaId === c)
      return i < 0 ? 0 : quedan.splice(i, 1)[0]
    }))
    setFormula(f.id)
  }
  const elegir = (parte: number, mpId: number) => {
    const nuevos = comida.platos.map((x, i) => (i === parte ? (x === mpId ? 0 : mpId) : x))
    setPlatos(nuevos)
    marcarVisita()
    const siguiente = nuevos.findIndex(x => !x)
    if (nuevos[parte] && siguiente > parte) bajarA(`paso-${siguiente}`)
  }
  const limpiar = () => { setPlatos([]); setAgregados([]) }
  const agregar = () => { setCarrito(c => [...c, comida]); limpiar() }
  const continuar = () => { if (lista) agregar(); ir('/datos') }
  const otro = () => { agregar(); aviso('Agregado. Arma el siguiente.'); bajarA('formas') }

  const nombreParte = (i: number) => {
    const c = formula!.partes[i]
    const repetida = formula!.partes.filter(x => x === c).length > 1
    return `${categoriaDe(db, c)?.nombre.toLowerCase()}${repetida ? ` ${formula!.partes.slice(0, i + 1).filter(x => x === c).length}` : ''}`
  }

  const barra = empezada || carrito.length ? (
    <>
      <div className="barra-info">
        <small>{lista ? formula!.nombre : empezada && formula ? `Falta: ${nombreParte(falta)}` : `${carrito.length} en tu pedido`}</small>
        <strong>{soles(totalCarrito + (empezada ? precioSel : 0))}</strong>
      </div>
      {lista && <button className="btn sec" onClick={otro}><Icono n="mas" /> Otro</button>}
      {lista || carrito.length
        ? <button className="btn pri" onClick={continuar}>Continuar</button>
        : <button className="btn pri" onClick={() => bajarA(`paso-${falta}`)}>Elegir</button>}
    </>
  ) : undefined

  const extras = platosDeMenu(db, menu.id).filter(x => categoriaDe(db, x.plato.categoriaId)?.agregado)
  const premio = db.config.fidelidad && cliente ? db.fidelidad.find(f => f.clienteId === cliente.id) : undefined
  // Los especiales van segundos: a la vista, sin quitarle el primer lugar al menú de siempre.
  const [primera, ...resto] = ofrecidas.filter(f => !f.especial)
  const carta = [primera, ...ofrecidas.filter(f => f.especial), ...resto].filter(Boolean)

  return (
    <Marco barra={barra}>
      <section className="portada">
        <div className="portada-texto">
          <h1>{tituloMenu(db, menu.fecha)}</h1>
          {db.config.fidelidad && <p className="promo"><Icono n="regalo" t={20} /> Cada {db.config.premioCada} menús, 1 gratis</p>}
          <div className="datos-portada">
            <span><Icono n="reloj" t={16} /> Reservas hasta {cuando(menu.fecha)} {hora12(db.config.horaCierre)}</span>
            {db.puntos.map(p => <span key={p.id}><Icono n="pin" t={16} /> {p.nombre} · {hora12(p.hora)}</span>)}
          </div>
        </div>
        <img className="portada-foto" src="/platos/portada.webp" alt="Platos del menú de TALARA!" />
      </section>

      {cliente && (
        <section className="saludo">
          <div>
            <b>Hola de nuevo, {cliente.nombre.split(' ')[0]}</b>
            <small>Te lo dejamos en {db.edificios.find(e => e.id === cliente.edificioId)?.nombre ?? 'tu edificio de siempre'}</small>
          </div>
          {premio && (
            <div className="sellos" aria-label={`${premio.acumulados} de ${db.config.premioCada} menús para uno gratis`}>
              <span>{Array.from({ length: db.config.premioCada }, (_, i) => <i key={i} className={i < premio.acumulados ? 'lleno' : ''} />)}</span>
              <small>{premio.disponibles ? `Tienes ${premio.disponibles} menú gratis para usar` : `Te faltan ${db.config.premioCada - premio.acumulados} para un menú gratis`}</small>
            </div>
          )}
        </section>
      )}

      <div className="columnas">
        <div>
          {!formula ? <p className="nota">Por hoy se agotó todo lo disponible para armar un menú.</p> : (
            <>
              <section id="formas">
                <h2>¿Cómo lo quieres?</h2>
                <Carrusel className="formas">
                  {carta.map(f => (
                    <button type="button" key={f.id} className="forma" aria-pressed={f.id === formula.id} onClick={() => cambiarFormula(f)}>
                      {f.especial && <em>Especial</em>}
                      <b>{f.nombre}</b>
                      <small>{textoForma(db, f)}</small>
                      <strong>{soles(f.precio)}</strong>
                    </button>
                  ))}
                </Carrusel>
              </section>

              {formula.partes.map((categoria, i) => (
                <Paso key={`${formula.id}-${i}`} id={`paso-${i}`} n={i + 1} titulo={`Elige tu ${nombreParte(i)}`}
                  grupos={agrupar(platosDeParte(db, menu.id, categoria))} elegido={comida.platos[i]}
                  libres={id => libres(id, comida.platos.filter((_, k) => k !== i))} onElegir={mpId => elegir(i, mpId)} />
              ))}

              {formula.agregados && extras.length > 0 && (
                <section id="extras">
                  <div className="paso-cab"><h2>¿Algo más? <small>opcional</small></h2></div>
                  <Carrusel>
                    {extras.map(({ mp, plato }) => {
                      const n = veces(agregados, mp.id)
                      const quedan = libres(mp.id, agregados)
                      return (
                        <article key={mp.id} className={`ficha ${n ? 'sel' : ''} ${quedan <= 0 && !n ? 'agotado' : ''}`}>
                          <Foto plato={plato} />
                          <div className="ficha-texto">
                            <b>{plato.nombre}</b>
                            <strong className="ficha-precio">+ {soles(plato.precio ?? 0)}</strong>
                          </div>
                          {quedan <= 0 && !n ? <span className="etiqueta cero">Agotado</span> : (
                            <div className="contador">
                              <button type="button" aria-label={`Quitar ${plato.nombre}`} disabled={!n}
                                onClick={() => setAgregados(a => a.filter((_, k) => k !== a.lastIndexOf(mp.id)))}><Icono n="menos" t={16} /></button>
                              <output>{n}</output>
                              <button type="button" aria-label={`Agregar ${plato.nombre}`} disabled={quedan <= 0}
                                onClick={() => { setAgregados(a => [...a, mp.id]); marcarVisita() }}><Icono n="mas" t={16} /></button>
                            </div>
                          )}
                        </article>
                      )
                    })}
                  </Carrusel>
                </section>
              )}
              <p className="tenue">Las fotos son referenciales.</p>
            </>
          )}
        </div>
        <aside className="resumen">
          <h3>Tu pedido</h3>
          {!carrito.length && !empezada && <p className="tenue">Elige tus platos. Aquí verás el total.</p>}
          <Lineas carrito={carrito} setCarrito={setCarrito} />
          {empezada && formula && <div className="linea nueva"><span><small>{formula.nombre}</small>{nombresComida(db, comida)}</span><b>{soles(precioSel)}</b></div>}
          <div className="total"><span>Total</span><b>{soles(totalCarrito + (empezada ? precioSel : 0))}</b></div>
          <button className="btn pri" disabled={!lista && !carrito.length} onClick={continuar}>Continuar</button>
          {lista && <button className="btn sec" onClick={otro}><Icono n="mas" /> Agregar otro menú</button>}
        </aside>
      </div>

      {carrito.length > 0 && (
        <section className="solo-movil">
          <h2>Tu pedido</h2>
          <div className="tarjeta"><Lineas carrito={carrito} setCarrito={setCarrito} /></div>
        </section>
      )}
      <Pasos />
    </Marco>
  )
}

/** Un paso del menú: franja de fotos, filtros por tipo y opción de ver todo junto. */
function Paso({ id, n, titulo, grupos, elegido, libres, onElegir }: {
  id: string; n: number; titulo: string; grupos: Item[][]; elegido: number
  libres: (mpId: number) => number; onElegir: (mpId: number) => void
}) {
  const db = useDB()
  const [filtro, setFiltro] = useState('')
  const [todos, setTodos] = useState(false)
  const tipos = [...new Set(grupos.map(g => g[0].plato.grupo).filter(Boolean))] as string[]
  const visibles = grupos.filter(g => !filtro || g[0].plato.grupo === filtro)

  return (
    <section id={id}>
      <div className="paso-cab">
        <h2><i>{n}</i> {titulo}</h2>
        {grupos.length > 2 && <button type="button" className="btn enlace chico" onClick={() => setTodos(!todos)}>{todos ? 'Ver en fila' : `Ver los ${grupos.length}`}</button>}
      </div>
      {tipos.length > 1 && (
        <div className="filtro-chips" role="group" aria-label="Tipo de plato">
          <button type="button" aria-pressed={!filtro} onClick={() => setFiltro('')}>Todos</button>
          {tipos.map(t => <button type="button" key={t} aria-pressed={filtro === t} onClick={() => setFiltro(t)}>{t}</button>)}
        </div>
      )}
      <Carrusel todos={todos}>
        {visibles.map(items => {
          const [primero] = items
          const nombre = primero.plato.familia ?? primero.plato.nombre
          const activo = items.find(x => x.mp.id === elegido)
          const total = items.reduce((s, x) => s + Math.max(0, libres(x.mp.id)), 0)
          const agotado = total <= 0 && !activo
          return (
            <article key={primero.mp.id} className={`ficha ${activo ? 'sel' : ''} ${agotado ? 'agotado' : ''}`}>
              <button type="button" className="ficha-toca" aria-pressed={!!activo} disabled={agotado}
                onClick={() => onElegir(activo ? activo.mp.id : items.find(x => libres(x.mp.id) > 0)!.mp.id)}>
                <Foto plato={primero.plato} />
                <span className="ficha-texto">
                  <b>{nombre}</b>
                  {primero.plato.descripcion && <small>{primero.plato.descripcion}</small>}
                </span>
                {activo && <span className="ficha-check"><Icono n="check" t={16} /></span>}
                {agotado ? <span className="etiqueta cero">Agotado</span> : total <= db.config.umbral && <span className="etiqueta poco">Quedan {total}</span>}
              </button>
              {/* Todas las tarjetas tienen el mismo pie: presas en una fila que se desliza, o el tipo de plato. */}
              <div className="ficha-pie">
                {primero.plato.familia ? (
                  <div className="presas" role="group" aria-label={`Presa de ${nombre}`}>
                    {items.map(x => (
                      <button type="button" key={x.mp.id} aria-pressed={elegido === x.mp.id} disabled={libres(x.mp.id) <= 0 && elegido !== x.mp.id}
                        onClick={e => {
                          e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
                          if (elegido !== x.mp.id) onElegir(x.mp.id)
                        }}>{x.plato.variante}</button>
                    ))}
                  </div>
                ) : primero.plato.grupo && <span className="ficha-tipo">{primero.plato.grupo}</span>}
              </div>
            </article>
          )
        })}
      </Carrusel>
    </section>
  )
}

export function Lineas({ carrito, setCarrito }: Carrito) {
  const db = useDB()
  const orden = categorias(db).map(c => c.id)
  return carrito.map((c, i) => {
    const forma = db.formulas.find(f => f.id === c.formulaId)
    // La miniatura es la del plato "más fuerte" de la comida (el fondo antes que la entrada).
    const fichas = c.platos.map(id => fichaDe(db, id))
    const foto = fichas.find(p => p?.categoriaId === orden[1]) ?? fichas.find(p => p?.foto)
    return (
      <div className="linea" key={i}>
        <Foto plato={foto} className="mini" />
        <span><small>{forma?.nombre}</small>{nombresComida(db, c)}{forma?.bebida ? ` + ${db.config.bebida}` : ''}</span>
        <b>{soles(precioComida(db, c))}</b>
        <button type="button" className="ico" aria-label={`Quitar ${nombresComida(db, c)}`} onClick={() => setCarrito(l => l.filter((_, k) => k !== i))}><Icono n="cerrar" t={16} /></button>
      </div>
    )
  })
}

function Pasos() {
  const db = useDB()
  return (
    <section className="pasos">
      <h2>Así funciona</h2>
      <ol>
        <li><b>Elige y reserva</b><span>El menú sale el día anterior{db.config.publicacionActiva ? ` a las ${hora12(db.config.horaPublica)}` : '.'} Reservas hasta las {hora12(db.config.horaCierre)} del mismo día.</span></li>
        <li><b>Guarda tu código</b><span>Te damos un código como TAL-7K4Q y tu constancia en PDF.</span></li>
        <li><b>Sigue tu pedido</b><span>Te avisamos cuando sale y cuando llega a tu edificio. Pagas al recibir.</span></li>
      </ol>
    </section>
  )
}

function SinMenu() {
  const db = useDB()
  const aviso = useAviso()
  return (
    <section className="estado-dia">
      <img className="portada-foto" src="/platos/portada.webp" alt="" />
      <h1>Estamos preparando el menú</h1>
      <p>{db.config.publicacionActiva ? `El ${tituloMenu(db, db.fecha).toLowerCase()} se publica a las ${hora12(db.config.horaPublica)}` : 'Te avisamos apenas se publique.'}</p>
      <button className="btn pri" onClick={() => aviso('Listo. En la versión final te llega el aviso al celular apenas se publique.')}><Icono n="campana" /> Avisarme cuando salga</button>
    </section>
  )
}

function Vehiculo() {
  const db = useDB()
  const menu = menuDe(db, db.fecha)!
  const quedan = platosDeMenu(db, menu.id).filter(x => disponible(x.mp) > 0)
  return (
    <>
      <section className="estado-dia">
        <h1>Las reservas de hoy ya cerraron</h1>
        <p>Cerraron a las {hora12(db.config.horaCierre)} Todavía puedes comprar en nuestro vehículo hasta las {hora12(db.config.vehiculoHasta)}, mientras haya stock.</p>
        <div className="datos-portada centrado">
          {db.puntos.map(p => <span key={p.id}><Icono n="pin" t={16} /> {p.nombre} · desde {hora12(p.hora)}</span>)}
        </div>
        {db.config.publicacionActiva && <p className="tenue">El siguiente menú se publica a las {hora12(db.config.horaPublica)}</p>}
      </section>
      <h2>Disponible ahora en el vehículo</h2>
      <ul className="disponibles">
        {quedan.map(({ mp, plato }) => (
          <li key={mp.id}><Foto plato={plato} className="mini" /><span>{plato.nombre}</span><b>{disponible(mp) <= db.config.umbral ? `Quedan ${disponible(mp)}` : 'Disponible'}</b></li>
        ))}
      </ul>
      <p className="tenue">Las fotos son referenciales.</p>
    </>
  )
}
