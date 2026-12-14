// Lo que se usa mientras se atiende: Hoy, Pedidos, Cocina, Reparto y Venta en vehículo.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Hoja, Icono, useAviso } from '../../components/ui'
import Ticket80 from '../../components/Ticket80'
import { ejecutar, useDB } from '../../lib/store'
import { anular, avanzar, disponible, lugarDe, menuDe, platosDeMenu, precioComida, registrarPedido, SIGUIENTE, type Comida } from '../../lib/reglas'
import { cuando, diaHabilAnterior, fechaCorta, hora12, horaDe, soles } from '../../lib/fechas'
import type { DB, Estado, Pedido } from '../../lib/types'
import { useImprimir } from './useImprimir'

export const NOMBRES: Record<Estado, string> = { reservado: 'Reservado', en_preparacion: 'En preparación', listo: 'Listo', entregado: 'Entregado', anulado: 'Anulado' }
const ACCION: Partial<Record<Estado, string>> = { reservado: 'Pasar a cocina', en_preparacion: 'Marcar listo', listo: 'Marcar entregado' }
export const Chip = ({ e }: { e: Estado }) => <span className={`chip ${e}`}>{NOMBRES[e]}</span>

const delDia = (db: DB) => db.pedidos.filter(p => p.fecha === db.fecha)
const ticketsDe = (db: DB, p: Pedido) => db.tickets.filter(t => t.pedidoId === p.id)
export const resumenPedido = (db: DB, p: Pedido) => ticketsDe(db, p).map(t => t.lineas.map(l => l.nombre).join(' + ')).join(' | ')

export function Hoy() {
  const db = useDB()
  const vivos = delDia(db).filter(p => p.estado !== 'anulado')
  const tickets = db.tickets.filter(t => t.fecha === db.fecha && !t.anulado)
  const venta = vivos.reduce((s, p) => s + p.total, 0)
  const porEntregar = vivos.filter(p => p.estado !== 'entregado').length
  const sinImprimir = tickets.filter(t => !t.impresiones).length
  const menu = menuDe(db, db.fecha)
  const c = db.config

  const agenda = [
    { hora: `${fechaCorta(diaHabilAnterior(db.fecha))} · ${hora12(c.horaPublica)}`, que: 'Publicar el menú', hecho: db.momento !== 'previo', a: 'menu' },
    { hora: hora12(c.horaCierre), que: 'Cierran las reservas', hecho: db.momento === 'vehiculo', a: 'pedidos' },
    { hora: hora12(c.horaCierre), que: sinImprimir ? `Imprimir ${sinImprimir} tickets` : 'Tickets impresos', hecho: !sinImprimir, a: 'impresion' },
    ...db.puntos.map(p => ({ hora: hora12(p.hora), que: `Entregar en ${p.nombre}`, hecho: vivos.filter(x => x.puntoId === p.id).every(x => x.estado === 'entregado'), a: 'reparto' })),
  ]
  const siguiente = agenda.findIndex(x => !x.hecho)

  return (
    <>
      <h1>Hoy</h1>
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
                {i === siguiente && <Link className="btn pri chico" to={`/intranet/${x.a}`}>Ir</Link>}
              </li>
            ))}
          </ol>
        </section>
        <section className="tarjeta">
          <h2>Lo que queda</h2>
          {menu ? platosDeMenu(db, menu.id).sort((a, b) => disponible(a.mp) - disponible(b.mp)).slice(0, 7).map(({ mp, plato }) => (
            <div className="barra-stock" key={mp.id}>
              <span>{plato.nombre}</span><b className={disponible(mp) <= c.umbral ? 'poco' : ''}>{disponible(mp)} de {mp.stock}</b>
              <i><em style={{ width: `${(disponible(mp) / Math.max(1, mp.stock)) * 100}%` }} /></i>
            </div>
          )) : <p className="tenue">Sin menú publicado.</p>}
        </section>
      </div>
      <section className="tarjeta">
        <h2>Avisos</h2>
        {!db.alertas.length && <p className="tenue">Sin novedades.</p>}
        <ul className="alertas">
          {db.alertas.slice(0, 6).map(a => <li key={a.id} className={a.tipo}><small>{horaDe(a.at)}</small> {a.texto}</li>)}
        </ul>
        <p className="tenue">En la versión final estos avisos llegan como notificación al celular de las administradoras, sin costo.</p>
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
  const lista = delDia(db)
    .filter(p => (!edificio || p.edificioId === edificio) && (!estado || p.estado === estado))
    .filter(p => !q || `${p.codigo} ${p.nombre} ${p.celular ?? ''}`.toLowerCase().includes(q))
  const sel = db.pedidos.find(p => p.id === abierto)

  return (
    <>
      <h1>Pedidos <small>{lista.length}</small></h1>
      <div className="filtros">
        <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar código, nombre o celular" aria-label="Buscar pedido" />
        <select value={edificio} onChange={e => setEdificio(Number(e.target.value))} aria-label="Edificio">
          <option value={0}>Todos los edificios</option>
          {db.edificios.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
        </select>
        <select value={estado} onChange={e => setEstado(e.target.value as Estado | '')} aria-label="Estado">
          <option value="">Todos los estados</option>
          {Object.entries(NOMBRES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <ul className="filas">
        {lista.map(p => (
          <li key={p.id}>
            <button onClick={() => setAbierto(p.id)}>
              <span className="f-codigo">{p.codigo}</span>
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
  const sig = SIGUIENTE[p.estado]
  const tickets = ticketsDe(db, p)
  const decir = (r: { ok: boolean; error?: string }, bien: string) => aviso(r.ok ? bien : r.error!, r.ok ? 'ok' : 'mal')
  return (
    <Hoja titulo={`${p.codigo} · ${p.nombre}`} onCerrar={onCerrar}>
      <p><Chip e={p.estado} /> {p.origen === 'vehiculo' ? 'Venta en vehículo' : `${lugarDe(db, p).texto} · ${hora12(lugarDe(db, p).punto.hora)}`}</p>
      {p.celular && <p><a className="enlace-tel" href={`tel:${p.celular}`}><Icono n="tel" t={16} /> {p.celular}</a></p>}
      <div className="tickets">{tickets.map(t => <Ticket80 key={t.id} t={t} />)}</div>
      {p.motivo && <p className="tenue">Motivo de anulación: {p.motivo}</p>}
      {p.estado !== 'anulado' && (
        <div className="acciones">
          {sig && <button className="btn pri" onClick={() => decir(ejecutar(d => avanzar(d, p.id, sig)), `${p.codigo}: ${NOMBRES[sig]}.`)}>{ACCION[p.estado]}</button>}
          <button className="btn sec" onClick={() => imprimirTickets(tickets)}><Icono n="impresora" /> Imprimir</button>
        </div>
      )}
      {sig && (
        <form className="anular" onSubmit={e => { e.preventDefault(); decir(ejecutar(d => anular(d, p.id, 'negocio', motivo || 'Sin motivo')), 'Pedido anulado y stock liberado.') }}>
          <input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Motivo de la anulación" aria-label="Motivo de la anulación" />
          <button className="btn peligro">Anular</button>
        </form>
      )}
      {zona}
    </Hoja>
  )
}

export function Cocina() {
  const db = useDB()
  const menu = menuDe(db, db.fecha)
  if (!menu) return <><h1>Cocina</h1><p className="vacio">Aún no hay menú publicado.</p></>
  const platos = platosDeMenu(db, menu.id)
  return (
    <>
      <div className="titulo-fila"><h1>Cocina</h1><button className="btn sec no-imprimir" onClick={() => window.print()}><Icono n="impresora" /> Imprimir lista</button></div>
      {([['entrada', 'Entradas'], ['fondo', 'Platos de fondo'], ['adicional', 'Adicionales']] as const).map(([rol, titulo]) => {
        const lista = platos.filter(x => x.plato.rol === rol)
        return (
          <section key={rol}>
            <h2>{titulo} <small>{lista.reduce((s, x) => s + x.mp.vendidos, 0)} por preparar</small></h2>
            <div className="cocina">
              {lista.map(({ mp, plato }) => (
                <div key={mp.id} className={mp.vendidos ? '' : 'sin'}>
                  <b>{mp.vendidos}</b><span>{plato.nombre}</span><small>quedan {disponible(mp)}</small>
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </>
  )
}

export function Reparto() {
  const db = useDB()
  const aviso = useAviso()
  const [confirmar, setConfirmar] = useState(0)
  const pedidos = delDia(db).filter(p => p.origen === 'web' && p.estado !== 'anulado')
  const hechos = pedidos.filter(p => p.estado === 'entregado').length
  return (
    <>
      <div className="titulo-fila"><h1>Reparto</h1><button className="btn sec no-imprimir" onClick={() => window.print()}><Icono n="impresora" /> Imprimir hoja</button></div>
      <div className="avance"><i style={{ width: `${pedidos.length ? (hechos / pedidos.length) * 100 : 0}%` }} /></div>
      <p className="tenue">{hechos} de {pedidos.length} entregados</p>
      {db.puntos.map(punto => (
        <section key={punto.id}>
          <h2>{punto.nombre} <small>{hora12(punto.hora)}</small></h2>
          {db.edificios.filter(e => e.puntoId === punto.id).map(e => {
            const lista = pedidos.filter(p => p.edificioId === e.id)
            if (!lista.length) return null
            return (
              <div key={e.id} className="tarjeta edificio">
                <h3>{e.nombre} <small>{lista.length} {lista.length === 1 ? 'pedido' : 'pedidos'} · {soles(lista.reduce((s, p) => s + p.total, 0))}</small></h3>
                {lista.map(p => (
                  <div key={p.id} className={`entrega ${p.estado}`}>
                    <span className="f-codigo">{p.codigo}</span>
                    <span className="f-quien"><b>{p.nombre}</b><small>{resumenPedido(db, p)}</small></span>
                    <a className="ico" href={`tel:${p.celular}`} aria-label={`Llamar a ${p.nombre}`}><Icono n="tel" /></a>
                    <b className="f-total">{soles(p.total)}</b>
                    {p.estado === 'entregado' ? <span className="chip entregado"><Icono n="check" t={14} /> Entregado</span> : (
                      <button className={`btn chico ${confirmar === p.id ? 'pri' : 'sec'}`} onClick={() => {
                        if (confirmar !== p.id) return setConfirmar(p.id)
                        const r = ejecutar(d => avanzar(d, p.id, 'entregado'))
                        aviso(r.ok ? `${p.codigo} entregado.` : r.error, r.ok ? 'ok' : 'mal')
                        setConfirmar(0)
                      }}>{confirmar === p.id ? `Sí, cobré ${soles(p.total)}` : 'Entregar'}</button>
                    )}
                  </div>
                ))}
              </div>
            )
          })}
        </section>
      ))}
    </>
  )
}

export function Venta() {
  const db = useDB()
  const aviso = useAviso()
  const [punto, setPunto] = useState(db.puntos[0].id)
  const [actual, setActual] = useState<Comida>({})
  const [venta, setVenta] = useState<Comida[]>([])
  const menu = menuDe(db, db.fecha)
  if (!menu) return <><h1>Venta en vehículo</h1><p className="vacio">Aún no hay menú publicado.</p></>

  const platos = platosDeMenu(db, menu.id)
  const enVenta = (id: number) => [...venta, actual].filter(c => c.entrada === id || c.fondo === id || c.extra === id).length
  const nombre = (c: Comida) => [c.entrada, c.fondo, c.extra].filter(Boolean).map(id => platos.find(x => x.mp.id === id)?.plato.nombre).join(' + ')
  const todas = actual.entrada || actual.fondo ? [...venta, actual] : venta
  const total = todas.reduce((s, c) => s + precioComida(db, menu.precio, c), 0)
  const cobrar = () => {
    const r = ejecutar(d => registrarPedido(d, { origen: 'vehiculo', comidas: todas, puntoId: punto, nombre: 'Venta en vehículo' }))
    if (!r.ok) return aviso(r.error, 'mal')
    aviso(`Venta ${r.valor.codigo} registrada: ${soles(total)}.`)
    setVenta([])
    setActual({})
  }

  return (
    <>
      <h1>Venta en vehículo</h1>
      <p className="tenue">{db.momento === 'vehiculo' ? 'Toca los platos y cobra. El stock se descuenta al instante.' : `La venta en vehículo empieza ${cuando(db.fecha)} a las ${hora12(db.config.horaCierre)} y va hasta las ${hora12(db.config.vehiculoHasta)} Puedes probarla igual.`}</p>
      <div className="edificios">
        {db.puntos.map(p => <button key={p.id} aria-pressed={punto === p.id} onClick={() => setPunto(p.id)}>{p.nombre}</button>)}
      </div>
      {([['entrada', 'entrada', 'Entrada'], ['fondo', 'fondo', 'Fondo'], ['adicional', 'extra', 'Adicional']] as const).map(([rol, k, titulo]) => (
        <section key={rol}>
          <h2>{titulo}</h2>
          <div className="teclas">
            {platos.filter(x => x.plato.rol === rol).map(({ mp, plato }) => {
              const quedan = disponible(mp) - enVenta(mp.id)
              return (
                <button key={mp.id} aria-pressed={actual[k] === mp.id} disabled={quedan <= 0 && actual[k] !== mp.id} onClick={() => setActual(a => ({ ...a, [k]: a[k] === mp.id ? undefined : mp.id }))}>
                  <span>{plato.nombre}</span><small>quedan {Math.max(0, quedan)}</small>
                </button>
              )
            })}
          </div>
        </section>
      ))}
      <div className="caja">
        <div>
          {venta.map((c, i) => <p key={i}>{nombre(c)} <button className="ico" aria-label="Quitar" onClick={() => setVenta(v => v.filter((_, k) => k !== i))}><Icono n="cerrar" t={14} /></button></p>)}
          <p>{actual.entrada || actual.fondo ? <b>{nombre(actual)}</b> : !venta.length && <span className="tenue">Entrada + fondo = menú de {soles(menu.precio)}</span>}</p>
        </div>
        <button className="btn sec" disabled={!actual.entrada && !actual.fondo} onClick={() => { setVenta(v => [...v, actual]); setActual({}) }}><Icono n="mas" /> Otro</button>
        <button className="btn pri grande" disabled={!todas.length} onClick={cobrar}>Cobrar {soles(total)}</button>
      </div>
    </>
  )
}
