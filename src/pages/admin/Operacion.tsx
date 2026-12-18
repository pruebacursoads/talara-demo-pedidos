// Lo que se usa mientras se atiende: Hoy, Pedidos y Cocina.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Desplegable from '../../components/Desplegable'
import Foto from '../../components/Foto'
import { Hoja, Icono, useAviso } from '../../components/ui'
import Ticket80 from '../../components/Ticket80'
import { ejecutar, useDB } from '../../lib/store'
import {
  anular, anularTicket, avanzar, cambiarMomento, categorias, disponible, lugarDe, menuDe, numeroPedido, platosDeMenu, platosDeParte, porImprimir, SIGUIENTE, textoLineas,
} from '../../lib/reglas'
import { diaHabilAnterior, fechaCorta, fechaLarga, hora12, horaDe, siguienteHabil, soles } from '../../lib/fechas'
import { restarMinutos } from '../../lib/reloj'
import type { DB, Estado, Pedido } from '../../lib/types'
import { useImprimir } from './useImprimir'

export const NOMBRES: Record<Estado, string> = { reservado: 'Reservado', en_preparacion: 'En cocina', en_camino: 'En camino', en_puerta: 'Llegó a destino', entregado: 'Entregado', anulado: 'Anulado' }
const ACCION: Partial<Record<Estado, string>> = { reservado: 'Pasar a cocina', en_preparacion: 'Marcar en camino', en_camino: 'Marcar llegó a destino', en_puerta: 'Marcar entregado' }
export const Chip = ({ e }: { e: Estado }) => <span className={`chip ${e}`}>{NOMBRES[e]}</span>

const c0 = (db: DB) => db.config.usuarios.find(u => u.perfil === 'Administrador' && u.activo)
const delDia = (db: DB) => db.pedidos.filter(p => p.fecha === db.fecha)
const ticketsDe = (db: DB, p: Pedido) => db.tickets.filter(t => t.pedidoId === p.id)
export const resumenPedido = (db: DB, p: Pedido) =>
  ticketsDe(db, p).filter(t => p.estado === 'anulado' || !t.anulado).map(t => textoLineas(t.lineas)).join(' | ')

export function Hoy() {
  const db = useDB()
  const aviso = useAviso()
  const vivos = delDia(db).filter(p => p.estado !== 'anulado')
  const tickets = db.tickets.filter(t => t.fecha === db.fecha && !t.anulado)
  const venta = vivos.reduce((s, p) => s + p.total, 0)
  const porEntregar = vivos.filter(p => p.estado !== 'entregado').length
  const sinImprimir = db.tickets.filter(t => t.fecha === db.fecha && porImprimir(t)).length
  const admin = c0(db)
  const menu = menuDe(db, db.fecha)
  const c = db.config

  const cerradas = db.momento === 'vehiculo' || db.momento === 'cerrado'
  const enPunto = (puntoId: number) => vivos.filter(x => x.puntoId === puntoId && x.origen === 'web')
  const solo = (si: boolean) => (si ? ' · automático' : '')
  // Todo lo del día en orden de hora (un punto puede llegar después de que termine la venta en el vehículo).
  const agenda = [
    { t: '', hora: `${fechaCorta(diaHabilAnterior(db.fecha))}${c.publicacionActiva ? ` · ${hora12(c.horaPublica)}` : ''}${solo(c.repetirMenu)}`, que: 'El menú sale en la web', hecho: db.momento !== 'previo', a: 'menu' },
    { t: c.horaCierre, hora: `${hora12(c.horaCierre)}${solo(c.cierreAuto)}`, que: 'Cierran las reservas y los pedidos pasan a cocina', hecho: cerradas, a: 'pedidos' },
    { t: c.horaCierre, hora: `${hora12(c.horaCierre)} · lo haces tú`, que: sinImprimir ? `Imprimir ${sinImprimir} tickets` : 'Tickets impresos', hecho: !sinImprimir, a: 'impresion' },
    ...db.puntos.map(p => ({ t: restarMinutos(p.hora, c.minutosSalida), hora: `${hora12(restarMinutos(p.hora, c.minutosSalida))}${solo(c.salidaAuto)}`, que: `El cliente ve “En camino” (${p.nombre})`, hecho: cerradas && enPunto(p.id).every(x => x.estado !== 'reservado' && x.estado !== 'en_preparacion'), a: 'pedidos' })),
    ...db.puntos.map(p => ({ t: p.hora, hora: `${hora12(p.hora)}${c.llegadaAuto ? ' · “Llegó a tu destino” sale solo' : ''} · cobras tú`, que: `Entregar y cobrar en ${p.nombre}`, hecho: cerradas && enPunto(p.id).every(x => x.estado === 'entregado'), a: 'pedidos' })),
    { t: c.vehiculoHasta, hora: `${hora12(c.vehiculoHasta)}${solo(c.cierreAuto)}`, que: 'Termina la venta en el vehículo', hecho: db.momento === 'cerrado', a: '' },
  ].sort((x, y) => x.t.localeCompare(y.t))
  const siguiente = agenda.findIndex(x => !x.hecho)
  const quedan = menu ? platosDeMenu(db, menu.id).sort((a, b) => disponible(a.mp) - disponible(b.mp)).slice(0, 6) : []

  return (
    <>
      <h1>Hoy</h1>
      {db.momento === 'cerrado' && (
        <p className="nota">La venta de hoy terminó. El {fechaLarga(siguienteHabil(db.fecha))} se muestra en la web desde las {hora12(c.horaPublica)} <Link to="/equipo/menu">Revisar ese menú</Link></p>
      )}
      <div className="cifras">
        <div><small>Pedidos</small><b>{vivos.length}</b></div>
        <div><small>Comidas</small><b>{tickets.length}</b></div>
        <div><small>Venta</small><b>{soles(venta)}</b></div>
        <div><small>Por entregar</small><b>{porEntregar}</b></div>
      </div>
      <div className="dos">
        <section className="tarjeta">
          <h2>Qué toca ahora</h2>
          <ol className="agenda">
            {agenda.map((x, i) => (
              <li key={i} className={x.hecho ? 'hecho' : i === siguiente ? 'actual' : ''}>
                <span className="marca">{x.hecho ? <Icono n="check" t={14} /> : null}</span>
                <span><b>{x.que}</b><small>{x.hora}</small></span>
                {i === siguiente && x.a && <Link className="btn pri chico" to={`/equipo/${x.a}`}>Ir</Link>}
              </li>
            ))}
          </ol>
          <p className="tenue">Lo que dice “automático” pasa solo a su hora. Se ajusta en <Link to="/equipo/configuracion">Configuración</Link>.</p>
          {db.momento === 'abierto' && (
            <button className="btn sec chico" onClick={() => {
              const r = ejecutar(d => cambiarMomento(d, 'vehiculo'))
              aviso(r.ok ? 'Reservas cerradas: los pedidos pasaron a cocina.' : r.error, r.ok ? 'ok' : 'mal')
            }}>Cerrar reservas ahora</button>
          )}
        </section>
        <section className="tarjeta">
          <h2>Lo que se está acabando</h2>
          {quedan.map(({ mp, plato }) => (
            <div className="barra-stock" key={mp.id}>
              <span>{plato.nombre}</span><b className={disponible(mp) <= c.umbral ? 'poco' : ''}>{disponible(mp)} de {mp.stock}</b>
              <i><em style={{ width: `${(disponible(mp) / Math.max(1, mp.stock)) * 100}%` }} /></i>
            </div>
          ))}
          {!menu && <p className="tenue">Sin menú publicado.</p>}
        </section>
      </div>
      <section className="tarjeta">
        <h2>Avisos</h2>
        {!db.alertas.length && <p className="tenue">Sin novedades.</p>}
        <ul className="alertas">
          {db.alertas.slice(0, 6).map(a => <li key={a.id} className={`al-${a.tipo}`}><small>{horaDe(a.at)}</small> {a.texto}</li>)}
        </ul>
        <p className="tenue">En la versión final estos avisos llegan como notificación al celular del administrador{admin ? ` (${admin.celular})` : ''}, sin costo.</p>
      </section>
    </>
  )
}

export function Pedidos() {
  const db = useDB()
  const [edificio, setEdificio] = useState(0)
  const [estado, setEstado] = useState<Estado | ''>('')
  const [busca, setBusca] = useState('')
  const [abierto, setAbierto] = useState(0)
  const q = busca.trim().toLowerCase()
  const base = delDia(db)
    .filter(p => !edificio || p.edificioId === edificio)
    .filter(p => !q || `${p.numero} ${p.nombre} ${p.celular ?? ''}`.toLowerCase().includes(q))
  const lista = base.filter(p => !estado || p.estado === estado)
  const sel = db.pedidos.find(p => p.id === abierto)

  return (
    <>
      <h1>Pedidos <small>{lista.length}</small></h1>
      <div className="filtros">
        <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar N.° de pedido, nombre o celular" aria-label="Buscar pedido" />
      </div>
      <div className="dos-filtros">
        <Desplegable clase="chico" titulo="Edificio" valor={edificio} onElegir={setEdificio}
          opciones={[{ valor: 0, texto: 'Todos' }, ...db.puntos.flatMap(k => db.edificios.filter(x => x.puntoId === k.id).map(x => ({ valor: x.id, texto: x.nombre, grupo: k.nombre })))]} />
        <Desplegable clase="chico" titulo="Estado" valor={estado} onElegir={setEstado}
          opciones={[{ valor: '' as const, texto: 'Todos', lado: `${base.length}` },
            ...(Object.keys(NOMBRES) as Estado[]).map(e => ({ valor: e, texto: NOMBRES[e], lado: `${base.filter(p => p.estado === e).length}` }))]} />
      </div>
      <ul className="filas">
        {lista.map(p => (
          <li key={p.id}>
            <button onClick={() => setAbierto(p.id)}>
              <span className="f-codigo">N.° {p.numero}</span>
              <span className="f-quien"><b>{p.nombre}</b><small>{resumenPedido(db, p)}</small></span>
              <span className="f-lugar">{p.origen === 'vehiculo' ? 'Vehículo' : lugarDe(db, p).texto}</span>
              <Chip e={p.estado} />
              <b className="f-total">{soles(p.total)}</b>
            </button>
          </li>
        ))}
      </ul>
      {!lista.length && <p className="vacio">No hay pedidos con esos filtros.</p>}
      {sel && <Detalle p={sel} onCerrar={() => setAbierto(0)} />}
    </>
  )
}

function Detalle({ p, onCerrar }: { p: Pedido; onCerrar: () => void }) {
  const db = useDB()
  const aviso = useAviso()
  const { imprimirTickets, zona } = useImprimir()
  const [motivo, setMotivo] = useState('')
  const sig = p.origen === 'web' ? SIGUIENTE[p.estado] : undefined
  const tickets = ticketsDe(db, p)
  const vigentes = tickets.filter(t => !t.anulado)
  const anuladosSinImprimir = tickets.filter(t => t.anulado && !t.anulacionImpresa)
  const decir = (r: { ok: boolean; error?: string }, bien: string) => aviso(r.ok ? bien : r.error!, r.ok ? 'ok' : 'mal')
  return (
    <Hoja titulo={`Pedido ${numeroPedido(p)} · ${p.nombre}`} onCerrar={onCerrar}>
      <p><Chip e={p.estado} /> {p.origen === 'vehiculo' ? 'Venta en vehículo' : `${lugarDe(db, p).texto} · ${hora12(lugarDe(db, p).punto.hora)}`}</p>
      {p.celular && <p><a className="enlace-tel" href={`tel:${p.celular}`}><Icono n="tel" t={16} /> {p.celular}</a></p>}
      {p.pago && <p className="tenue">Pagará con: {p.pago}</p>}
      <div className="tickets">
        {tickets.map(t => (
          <div key={t.id} className={t.anulado ? 'ticket-anulado' : ''}>
            <Ticket80 t={t} />
            {sig && !t.anulado && vigentes.length > 1 && (
              <button className="btn enlace chico" onClick={() => decir(ejecutar(d => anularTicket(d, t.id, 'negocio', motivo || 'Sin motivo')), `Ticket ${t.numero} anulado y stock liberado. Su ticket ANULADO queda en Impresión.`)}>Anular ticket N.° {t.numero}</button>
            )}
          </div>
        ))}
      </div>
      {p.motivo && <p className="tenue">Motivo de anulación: {p.motivo}</p>}
      {(p.estado !== 'anulado' || anuladosSinImprimir.length > 0) && (
        <div className="acciones">
          {sig && <button className="btn pri" onClick={() => decir(ejecutar(d => avanzar(d, p.id, sig)), `Pedido ${numeroPedido(p)}: ${NOMBRES[sig]}.`)}>{ACCION[p.estado]}</button>}
          {vigentes.length > 0 && <button className="btn sec" onClick={() => imprimirTickets(vigentes)}><Icono n="impresora" /> Imprimir</button>}
          {anuladosSinImprimir.length > 0 && <button className="btn sec" onClick={() => imprimirTickets(anuladosSinImprimir)}><Icono n="impresora" /> Imprimir ANULADOS ({anuladosSinImprimir.length})</button>}
        </div>
      )}
      {sig && (
        <form className="anular" onSubmit={e => { e.preventDefault(); decir(ejecutar(d => anular(d, p.id, 'negocio', motivo || 'Sin motivo')), 'Pedido anulado y stock liberado. Sus tickets ANULADOS quedan en Impresión.') }}>
          <input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Motivo de la anulación" aria-label="Motivo de la anulación" />
          <button className="btn peligro">Anular todo el pedido</button>
        </form>
      )}
      {zona}
    </Hoja>
  )
}

export function Cocina() {
  const db = useDB()
  const [parte, setParte] = useState(0)
  const [todo, setTodo] = useState(false)
  const menu = menuDe(db, db.fecha)
  if (!menu) return <><h1>Cocina</h1><p className="vacio">Aún no hay menú publicado.</p></>
  const total = (id: number) => platosDeParte(db, menu.id, id).reduce((s, x) => s + x.mp.vendidos, 0)
  return (
    <>
      <div className="titulo-fila"><h1>Cocina</h1><button className="btn sec no-imprimir" onClick={() => window.print()}><Icono n="impresora" /> Imprimir lista</button></div>
      <div className="no-imprimir">
        <Desplegable titulo="Ver" valor={parte} onElegir={setParte}
          opciones={[{ valor: 0, texto: 'Todo lo que hay que preparar' }, ...categorias(db).map(c => ({ valor: c.id, texto: c.nombre, lado: `${total(c.id)}` }))]} />
      </div>
      {categorias(db).filter(c => !parte || c.id === parte).map(c => {
        const lista = platosDeParte(db, menu.id, c.id).filter(x => todo || x.mp.vendidos > 0).sort((a, b) => b.mp.vendidos - a.mp.vendidos)
        if (!lista.length) return null
        return (
          <section key={c.id}>
            <h2>{c.nombre} <small>{total(c.id)} por preparar</small></h2>
            <div className="cocina">
              {lista.map(({ mp, plato }) => (
                <div key={mp.id} className={mp.vendidos ? '' : 'sin'}>
                  <Foto plato={plato} className="mini" />
                  <b>{mp.vendidos}</b><span>{plato.nombre}</span><small>quedan {disponible(mp)}</small>
                </div>
              ))}
            </div>
          </section>
        )
      })}
      <label className="casilla-linea no-imprimir"><input type="checkbox" checked={todo} onChange={e => setTodo(e.target.checked)} /> Mostrar también los platos sin pedidos</label>
    </>
  )
}
