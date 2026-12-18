import { useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { useNavigate } from 'react-router-dom'
import Marco from './Marco'
import Carrusel from '../../components/Carrusel'
import Desplegable from '../../components/Desplegable'
import Foto from '../../components/Foto'
import FotosPortada, { type FotoPortada } from '../../components/FotosPortada'
import { Hoja, Icono, useAviso } from '../../components/ui'
import { accion, useDB, useToken } from '../../lib/store'
import {
  categoriaDe, categorias, clienteDelDispositivo, completa, disponible, fichaDe, formulasDelMenu, idsComida, menuDe,
  nombresComida, platosDeMenu, platosDeParte, precioComida, promocionVigente, textoForma, tituloMenu, type Comida,
} from '../../lib/reglas'
import { aLas, cuando, fechaLarga, hora12, siguienteHabil, soles } from '../../lib/fechas'
import type { DB, Etapa, Formula, MenuPlato, Plato } from '../../lib/types'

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

/** Hasta cinco fotos de los platos que de verdad se venden hoy: primero los de fondo, que son los que más antojan. */
function fotosDelMenu(db: DB, menuId: number): FotoPortada[] {
  const orden = categorias(db).map(c => c.id)
  const peso = (categoriaId: number) => { const i = orden.indexOf(categoriaId); return i === 1 ? -1 : i }
  const vistas = new Set<string>()
  return platosDeMenu(db, menuId)
    .filter(x => x.plato.foto && !categoriaDe(db, x.plato.categoriaId)?.agregado && disponible(x.mp) > 0)
    .sort((a, b) => peso(a.plato.categoriaId) - peso(b.plato.categoriaId))
    .filter(x => !vistas.has(x.plato.foto!) && !!vistas.add(x.plato.foto!))
    .slice(0, 5)
    .map(x => ({ src: x.plato.foto!, nombre: x.plato.familia ?? x.plato.nombre }))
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
  const menu = db.momento === 'previo' || db.momento === 'cerrado' ? undefined : menuDe(db, db.fecha)
  const cliente = clienteDelDispositivo(db, token)

  useEffect(() => {
    if (!visitaId && !registrando) {
      registrando = true
      void accion('visita').then(r => { if (r.ok) visitaId = r.valor; registrando = false })
    }
    const t = setInterval(() => setTic(n => n + 1), 30000)
    return () => clearInterval(t)
  }, [])

  if (!menu) return <Marco><SinMenu /><Pasos /></Marco>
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
  const especial = ofrecidas.find(f => f.especial)

  return (
    <Marco barra={barra}>
      <Portada fotos={fotosDelMenu(db, menu.id)}>
        <button type="button" className="btn pri grande portada-cta" onClick={() => bajarA('formas')}>Reservar mi menú</button>
        <Promocion />
        <div className="datos-portada">
          <span><Icono n="reloj" t={16} /> Reserva hasta {cuando(menu.fecha)} {aLas(db.config.horaCierre)} con ticket y adicionales hasta {aLas(db.config.vehiculoHasta).slice(2)}</span>
        </div>
      </Portada>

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
                <p className="menu-fecha"><b>{tituloMenu(db, menu.fecha)}</b> {fechaLarga(menu.fecha)}</p>
                <h2>¿Cómo lo quieres?</h2>
                <Desplegable clase="grande" titulo="Tu menú · toca para cambiar" encabezado="¿Cómo lo quieres?" valor={formula.id}
                  opciones={carta.map(f => ({ valor: f.id, texto: f.nombre, nota: textoForma(db, f), lado: soles(f.precio), sello: f.especial ? 'Especial' : undefined }))}
                  onElegir={id => cambiarFormula(carta.find(f => f.id === id)!)} />
                {especial && especial.id !== formula.id && (
                  <button type="button" className="aviso-especial" onClick={() => cambiarFormula(especial)}>
                    <i>Especial</i> <span>{especial.nombre} · {soles(especial.precio)}</span> <b>Elegir</b>
                  </button>
                )}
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
        <Desplegable clase="chico" titulo="Filtrar por tipo" valor={filtro} onElegir={setFiltro}
          opciones={[{ valor: '', texto: `Todos (${grupos.length})` }, ...tipos.map(t => ({ valor: t, texto: `${t} (${grupos.filter(g => g[0].plato.grupo === t).length})` }))]} />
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
              {/* Todas las tarjetas tienen el mismo pie: lista desplegable de presas, o el tipo de plato. */}
              <div className="ficha-pie">
                {primero.plato.familia ? (
                  <Desplegable clase="chico presa" titulo="Presa" encabezado={`Elige la presa · ${nombre}`} vacio="Elegir presa" valor={activo?.mp.id}
                    opciones={items.map(x => {
                      const sinStock = libres(x.mp.id) <= 0 && elegido !== x.mp.id
                      return { valor: x.mp.id, texto: x.plato.variante!, nota: sinStock ? 'Agotada' : undefined, apagada: sinStock }
                    })}
                    onElegir={id => { if (id !== elegido) onElegir(id) }} />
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
        <li><b>Guarda tu número de pedido</b><span>Te damos un número, como el 20, y tu pedido en PDF.</span></li>
        <li><b>Sigue tu pedido</b><span>Ves cuando sale y cuando llega a tu destino. Pagas al recibir.</span></li>
      </ol>
    </section>
  )
}

const FOTO_PORTADA: FotoPortada = { src: '/platos/portada.webp', nombre: 'Platos del menú de TALARA!' }

/** La presentación: invita a reservar. Las fechas y el menú van debajo. Con menú, las fotos de sus platos rotan solas. */
function Portada({ children, fotos }: { children: ReactNode; fotos?: FotoPortada[] }) {
  const db = useDB()
  return (
    <section className="portada">
      <div className="portada-texto">
        <h1>{db.config.portadaTitulo}</h1>
        <p className="portada-lema">{db.config.portadaTexto}</p>
        {children}
      </div>
      <FotosPortada fotos={fotos && fotos.length > 1 ? fotos : [FOTO_PORTADA]} />
    </section>
  )
}

/** «Promoción del mes»: al tocarla se lee de qué se trata (el texto lo escribe el negocio). */
function Promocion() {
  const db = useDB()
  const [abierta, setAbierta] = useState(false)
  const promo = promocionVigente(db)
  if (!db.config.promoActiva || !promo) return null
  return (
    <>
      <button type="button" className="promo" aria-haspopup="dialog" onClick={() => setAbierta(true)}>
        <Icono n="regalo" t={20} /> Promoción del mes <Icono n="desplegar" t={16} />
      </button>
      {abierta && (
        <Hoja titulo={promo.titulo} onCerrar={() => setAbierta(false)}>
          {promo.premio && <p className="promo-premio"><Icono n="regalo" t={18} /> <b>{promo.premio}</b></p>}
          <p className="tenue">Del {fechaLarga(promo.desde)} al {fechaLarga(promo.hasta)}</p>
          <p className="promo-texto">{promo.comoParticipar}</p>
        </Hoja>
      )}
    </>
  )
}

/** Dónde y a qué hora se entrega, plegado para que la portada no crezca con más edificios. */
function Puntos({ titulo }: { titulo: string }) {
  const db = useDB()
  return (
    <details className="puntos-portada">
      <summary><Icono n="pin" t={16} /> <span>{titulo}</span> <Icono n="desplegar" t={16} /></summary>
      <ul>
        {db.puntos.map(p => (
          <li key={p.id}>
            <b>{p.nombre}</b><em>{hora12(p.hora)}</em>
            <small>{db.edificios.filter(e => e.puntoId === p.id && e.activo).map(e => e.nombre).join(' · ')}</small>
          </li>
        ))}
      </ul>
    </details>
  )
}

function SinMenu() {
  const db = useDB()
  const terminado = db.momento === 'cerrado'
  const dia = cuando(terminado ? siguienteHabil(db.fecha) : db.fecha)
  const elMenu = `El menú ${dia.startsWith('el ') ? `del ${dia.slice(3)}` : `de ${dia}`}`
  return (
    <Portada>
      <div className="portada-aviso">
        <b>{terminado ? 'Por hoy ya terminamos. ¡Gracias por elegir TALARA!' : 'Estamos preparando el menú'}</b>
        <p>{db.config.publicacionActiva ? `${elMenu} sale ${aLas(db.config.horaPublica)}` : `${elMenu} aparece aquí apenas esté listo.`}</p>
      </div>
      <Promocion />
    </Portada>
  )
}

function Vehiculo() {
  const db = useDB()
  const menu = menuDe(db, db.fecha)!
  const quedan = platosDeMenu(db, menu.id).filter(x => disponible(x.mp) > 0)
  return (
    <>
      <Portada>
        <div className="portada-aviso">
          <b>Las reservas de hoy ya cerraron</b>
          <p>Todavía puedes comprar en nuestro vehículo hasta las {hora12(db.config.vehiculoHasta)}, mientras haya stock.</p>
        </div>
        {db.config.publicacionActiva && (
          <div className="datos-portada"><span><Icono n="reloj" t={16} /> El siguiente menú sale {aLas(db.config.horaPublica)}</span></div>
        )}
        <Puntos titulo="Dónde encontrarnos" />
        <Promocion />
      </Portada>
      <h2>Disponible ahora en el vehículo</h2>
      {categorias(db).map(c => ({ ...c, platos: quedan.filter(x => x.plato.categoriaId === c.id) })).filter(c => c.platos.length).map((c, i) => (
        <details className="tarjeta plegable" key={c.id} open={i === 0}>
          <summary><h3>{c.nombre} <small>{c.platos.length}</small></h3></summary>
          <ul className="disponibles">
            {c.platos.map(({ mp, plato }) => (
              <li key={mp.id}><Foto plato={plato} className="mini" /><span>{plato.nombre}</span><b>{disponible(mp) <= db.config.umbral ? `Quedan ${disponible(mp)}` : 'Disponible'}</b></li>
            ))}
          </ul>
        </details>
      ))}
      <p className="tenue">Las fotos son referenciales.</p>
    </>
  )
}
