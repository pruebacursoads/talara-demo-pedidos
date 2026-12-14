import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { useNavigate } from 'react-router-dom'
import Marco from './Marco'
import { Icono, Logo, useAviso } from '../../components/ui'
import { ejecutar, useDB, useToken } from '../../lib/store'
import { clienteDelDispositivo, disponible, etapaVisita, menuDe, platosDeMenu, precioComida, visita, type Comida } from '../../lib/reglas'
import { cuando, fechaLarga, hora12, soles } from '../../lib/fechas'
import type { DB, Rol } from '../../lib/types'

type Carrito = { carrito: Comida[]; setCarrito: Dispatch<SetStateAction<Comida[]>> }

/** Una visita por pestaña: alimenta el embudo "entraron y no pidieron". */
let visitaId = 0
export const idVisita = () => visitaId

export const nombresComida = (db: DB, c: Comida) =>
  [c.entrada, c.fondo, c.extra].filter(Boolean).map(id => db.platos.find(p => p.id === db.menuPlatos.find(m => m.id === id)?.platoId)?.nombre).join(' + ')

export default function Inicio({ carrito, setCarrito }: Carrito) {
  const db = useDB()
  const token = useToken()
  const aviso = useAviso()
  const ir = useNavigate()
  const [sel, setSel] = useState<Comida>({})
  const [suelto, setSuelto] = useState(false)
  const [, setTic] = useState(0)
  const menu = db.momento === 'previo' ? undefined : menuDe(db, db.fecha)
  const cliente = clienteDelDispositivo(db, token)

  useEffect(() => {
    if (!visitaId) { const r = ejecutar(visita); if (r.ok) visitaId = r.valor }
    const t = setInterval(() => setTic(n => n + 1), 30000)
    return () => clearInterval(t)
  }, [])

  if (!menu) return <Marco><SinMenu /></Marco>

  const platos = platosDeMenu(db, menu.id)
  // Unidades ya puestas en el carrito o en la selección actual: no se puede pedir más de lo que queda.
  const usados = (mpId: number) => carrito.filter(c => c.entrada === mpId || c.fondo === mpId || c.extra === mpId).length
  const libres = (mpId: number) => disponible(db.menuPlatos.find(m => m.id === mpId)!) - usados(mpId)

  if (db.momento === 'vehiculo') return <Marco><Vehiculo /></Marco>

  const completa = suelto ? !!(sel.entrada || sel.fondo) : !!(sel.entrada && sel.fondo)
  const precioSel = completa ? precioComida(db, menu.precio, sel) : 0
  const totalCarrito = carrito.reduce((s, c) => s + precioComida(db, menu.precio, c), 0)

  const elegir = (rol: Rol, mpId: number) => {
    setSel(s => {
      const k = rol === 'entrada' ? 'entrada' : 'fondo'
      const quitar = suelto && s[k] === mpId
      if (suelto) return { extra: s.extra, [k]: quitar ? undefined : mpId }
      return { ...s, [k]: mpId }
    })
    if (visitaId) ejecutar(d => etapaVisita(d, visitaId, 'armo_pedido'))
    if (rol === 'entrada' && !suelto && !sel.fondo) document.getElementById('fondos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const agregar = () => { setCarrito(c => [...c, sel]); setSel({}) }
  const continuar = () => { if (completa) agregar(); ir('/datos') }
  const otro = () => { agregar(); aviso('Agregado. Elige el siguiente menú.'); document.getElementById('entradas')?.scrollIntoView({ behavior: 'smooth' }) }

  const barra = completa || carrito.length ? (
    <>
      <div className="barra-info">
        <small>{completa ? (suelto ? 'Plato suelto' : 'Menú listo') : `${carrito.length} en tu pedido`}</small>
        <strong>{soles(totalCarrito + precioSel)}</strong>
      </div>
      {completa && <button className="btn sec" onClick={otro}><Icono n="mas" /> Otro</button>}
      <button className="btn pri" onClick={continuar}>Continuar</button>
    </>
  ) : undefined

  const opciones = (rol: Rol) => {
    const lista = platos.filter(x => x.plato.rol === rol)
    const vistas = new Set<string>()
    return lista.map(({ mp, plato }) => {
      if (plato.familia) {
        if (vistas.has(plato.familia)) return null
        vistas.add(plato.familia)
        const presas = lista.filter(x => x.plato.familia === plato.familia)
        const total = presas.reduce((s, x) => s + Math.max(0, libres(x.mp.id)), 0)
        const elegida = presas.find(x => sel.fondo === x.mp.id)
        return (
          <div key={plato.familia} className={`opcion familia ${elegida ? 'sel' : ''} ${total <= 0 ? 'agotado' : ''}`}>
            <div className="opcion-cab">
              <span className="radio" />
              <span className="opcion-texto"><b>{plato.familia}</b><small>{elegida ? `Presa: ${elegida.plato.variante}` : 'Elige tu presa'}</small></span>
              <Stock n={total} umbral={db.config.umbral} />
            </div>
            <div className="presas">
              {presas.map(x => (
                <button key={x.mp.id} aria-pressed={sel.fondo === x.mp.id} disabled={libres(x.mp.id) <= 0 && sel.fondo !== x.mp.id} onClick={() => elegir(rol, x.mp.id)}>
                  {x.plato.variante}
                </button>
              ))}
            </div>
          </div>
        )
      }
      const activo = sel.entrada === mp.id || sel.fondo === mp.id
      return (
        <button key={mp.id} className={`opcion ${activo ? 'sel' : ''}`} aria-pressed={activo} disabled={libres(mp.id) <= 0 && !activo} onClick={() => elegir(rol, mp.id)}>
          <span className="opcion-cab">
            <span className="radio" />
            <span className="opcion-texto"><b>{plato.nombre}</b>{plato.descripcion && <small>{plato.descripcion}</small>}</span>
            <Stock n={libres(mp.id)} umbral={db.config.umbral} />
          </span>
        </button>
      )
    })
  }
  const extra = platos.find(x => x.plato.rol === 'adicional')
  const premio = db.config.fidelidad && cliente ? db.fidelidad.find(f => f.clienteId === cliente.id) : undefined

  return (
    <Marco barra={barra}>
      <section className="portada">
        <p className="sobre">Menú de {cuando(menu.fecha) === 'mañana' ? 'mañana' : 'nuestro próximo día'}</p>
        <h1>{fechaLarga(menu.fecha)}</h1>
        <p className="precio"><b>{soles(menu.precio)}</b> entrada + fondo + {menu.refresco.toLowerCase()}</p>
        <div className="datos-portada">
          <span><Icono n="reloj" t={16} /> Reservas hasta {cuando(menu.fecha)} {hora12(db.config.horaCierre)}</span>
          {db.puntos.map(p => <span key={p.id}><Icono n="pin" t={16} /> {p.nombre} · {hora12(p.hora)}</span>)}
        </div>
        <span className="portada-sello"><Logo tipo="sello" alto={150} /></span>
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
          <div className="modo" role="group" aria-label="Tipo de pedido">
            <button aria-pressed={!suelto} onClick={() => { setSuelto(false); setSel({}) }}>Menú · {soles(menu.precio)}</button>
            <button aria-pressed={suelto} onClick={() => { setSuelto(true); setSel({}) }}>Solo un plato</button>
          </div>
          <section id="entradas">
            <h2><i>1</i> {suelto ? `Entradas · ${soles(db.config.precioEntrada)}` : 'Elige tu entrada'}</h2>
            <div className="opciones">{opciones('entrada')}</div>
          </section>
          <section id="fondos">
            <h2><i>2</i> {suelto ? `Platos de fondo · ${soles(db.config.precioFondo)}` : 'Elige tu plato de fondo'}</h2>
            <div className="opciones">{opciones('fondo')}</div>
          </section>
          {extra && (
            <section>
              <h2><i>3</i> ¿Algo más?</h2>
              <button className={`opcion ${sel.extra ? 'sel' : ''}`} aria-pressed={!!sel.extra} disabled={libres(extra.mp.id) <= 0 && !sel.extra}
                onClick={() => setSel(s => ({ ...s, extra: s.extra ? undefined : extra.mp.id }))}>
                <span className="opcion-cab">
                  <span className="casilla">{sel.extra ? <Icono n="check" t={14} /> : null}</span>
                  <span className="opcion-texto"><b>{extra.plato.nombre}</b><small>{extra.plato.descripcion}</small></span>
                  <span className="mas-precio">+ {soles(db.config.precioAdicional)}</span>
                </span>
              </button>
            </section>
          )}
        </div>
        <aside className="resumen">
          <h3>Tu pedido</h3>
          {!carrito.length && !completa && <p className="tenue">Elige tu entrada y tu fondo. Aquí verás el total.</p>}
          <Lineas carrito={carrito} setCarrito={setCarrito} precio={menu.precio} />
          {completa && <div className="linea nueva"><span>{nombresComida(db, sel)}</span><b>{soles(precioSel)}</b></div>}
          <div className="total"><span>Total</span><b>{soles(totalCarrito + precioSel)}</b></div>
          <button className="btn pri" disabled={!completa && !carrito.length} onClick={continuar}>Continuar</button>
          {completa && <button className="btn sec" onClick={otro}><Icono n="mas" /> Agregar otro menú</button>}
        </aside>
      </div>

      {carrito.length > 0 && (
        <section className="solo-movil">
          <h2>Tu pedido</h2>
          <div className="tarjeta"><Lineas carrito={carrito} setCarrito={setCarrito} precio={menu.precio} /></div>
        </section>
      )}
      <Pasos />
    </Marco>
  )
}

export function Lineas({ carrito, setCarrito, precio }: Carrito & { precio: number }) {
  const db = useDB()
  return carrito.map((c, i) => (
    <div className="linea" key={i}>
      <span>{nombresComida(db, c)}</span>
      <b>{soles(precioComida(db, precio, c))}</b>
      <button className="ico" aria-label={`Quitar ${nombresComida(db, c)}`} onClick={() => setCarrito(l => l.filter((_, k) => k !== i))}><Icono n="cerrar" t={16} /></button>
    </div>
  ))
}

function Stock({ n, umbral }: { n: number; umbral: number }) {
  if (n <= 0) return <span className="stock cero">Agotado</span>
  if (n <= umbral) return <span className="stock poco">Quedan {n}</span>
  return null
}

function Pasos() {
  const db = useDB()
  return (
    <section className="pasos">
      <h2>Así funciona</h2>
      <ol>
        <li><b>Elige y reserva</b><span>El menú sale el día anterior a las {hora12(db.config.horaPublica)} Reservas hasta las {hora12(db.config.horaCierre)} del mismo día.</span></li>
        <li><b>Guarda tu código</b><span>Te damos un código como TAL-7K4Q y tu constancia en PDF.</span></li>
        <li><b>Recíbelo en tu edificio</b><span>Muestras tu código y pagas al recibir.</span></li>
      </ol>
    </section>
  )
}

function SinMenu() {
  const db = useDB()
  const aviso = useAviso()
  return (
    <section className="estado-dia">
      <Logo tipo="sello" alto={140} />
      <h1>Estamos preparando el menú</h1>
      <p>El menú del {fechaLarga(db.fecha)} se publica a las {hora12(db.config.horaPublica)}</p>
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
        <p className="tenue">El siguiente menú se publica a las {hora12(db.config.horaPublica)}</p>
      </section>
      <h2>Disponible ahora en el vehículo</h2>
      <ul className="disponibles">
        {quedan.map(({ mp, plato }) => <li key={mp.id}><span>{plato.nombre}</span><b>{disponible(mp) <= db.config.umbral ? `Quedan ${disponible(mp)}` : 'Disponible'}</b></li>)}
      </ul>
    </>
  )
}
