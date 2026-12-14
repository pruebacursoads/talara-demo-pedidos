// Impresión, clientes, reportes, reclamaciones y configuración.
import { useState, type FormEvent } from 'react'
import { Icono, useAviso } from '../../components/ui'
import Ticket80 from '../../components/Ticket80'
import { ejecutar, useDB } from '../../lib/store'
import { crearEdificio, crearPlato, lugarDe } from '../../lib/reglas'
import { fechaCorta, horaDe, soles } from '../../lib/fechas'
import type { Config, Rol } from '../../lib/types'
import { useImprimir } from './useImprimir'

export function Impresion() {
  const db = useDB()
  const { imprimirTickets, zona } = useImprimir()
  const [ver, setVer] = useState(0)
  const tickets = db.tickets.filter(t => t.fecha === db.fecha && !t.anulado)
  const pendientes = tickets.filter(t => !t.impresiones)
  const elegido = tickets.find(t => t.id === ver) ?? pendientes[0] ?? tickets[0]
  return (
    <>
      <h1>Impresión</h1>
      <p className="nota">Impresora de tickets REDPOS RED-E803B (80 mm) en modo de prueba: aquí se abre el diálogo de impresión del navegador. En la versión final los tickets salen solos.</p>
      <div className="acciones">
        <button className="btn pri" disabled={!pendientes.length} onClick={() => imprimirTickets(pendientes)}><Icono n="impresora" /> Imprimir pendientes ({pendientes.length})</button>
        <button className="btn sec" disabled={!tickets.length} onClick={() => imprimirTickets(tickets)}>Reimprimir todos ({tickets.length})</button>
      </div>
      <div className="dos impresion">
        <ul className="filas compacta">
          {tickets.map(t => {
            const p = db.pedidos.find(x => x.id === t.pedidoId)!
            return (
              <li key={t.id}>
                <button aria-pressed={elegido?.id === t.id} onClick={() => setVer(t.id)}>
                  <span className="f-codigo">N.° {t.numero}</span>
                  <span className="f-quien"><b>{p.nombre}</b><small>{lugarDe(db, p).texto}</small></span>
                  <span className={`chip ${t.impresiones ? 'entregado' : 'reservado'}`}>{t.impresiones ? `Impreso ×${t.impresiones}` : 'Pendiente'}</span>
                </button>
              </li>
            )
          })}
        </ul>
        {elegido && <div><h2>Vista del ticket</h2><Ticket80 t={elegido} /></div>}
      </div>
      {zona}
    </>
  )
}

export function Clientes() {
  const db = useDB()
  const [busca, setBusca] = useState('')
  const q = busca.trim().toLowerCase()
  const lista = db.clientes.filter(c => !q || `${c.nombre} ${c.celular}`.toLowerCase().includes(q))
  return (
    <>
      <h1>Clientes <small>{db.clientes.length}</small></h1>
      <div className="filtros"><input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar nombre o celular" aria-label="Buscar cliente" /></div>
      <div className="tabla">
        <table>
          <thead><tr><th>Nombre</th><th>Celular</th><th>Edificio</th><th className="num">Pedidos</th><th>Para menú gratis</th><th>Promociones</th></tr></thead>
          <tbody>
            {lista.map(c => {
              const f = db.fidelidad.find(x => x.clienteId === c.id)
              return (
                <tr key={c.id}>
                  <td><b>{c.nombre}</b></td><td>{c.celular}</td><td>{db.edificios.find(e => e.id === c.edificioId)?.nombre}</td>
                  <td className="num">{db.pedidos.filter(p => p.clienteId === c.id && p.estado !== 'anulado').length}</td>
                  <td>{f?.acumulados ?? 0} de {db.config.premioCada}{f?.disponibles ? ` · ${f.disponibles} gratis` : ''}</td>
                  <td>{c.aceptaMarketing ? 'Acepta' : 'No'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Barras({ datos, formato }: { datos: { n: string; v: number }[]; formato: (v: number) => string }) {
  const tope = Math.max(...datos.map(d => d.v), 1)
  return datos.map(d => <div className="barra-stock" key={d.n}><span>{d.n}</span><b>{formato(d.v)}</b><i><em style={{ width: `${(d.v / tope) * 100}%` }} /></i></div>)
}

export function Reportes() {
  const db = useDB()
  const vivos = db.pedidos.filter(p => p.fecha === db.fecha && p.estado !== 'anulado')
  const hoy = { fecha: db.fecha, menus: db.tickets.filter(t => t.fecha === db.fecha && !t.anulado).length, venta: vivos.reduce((s, p) => s + p.total, 0) }
  const dias = [...db.historico, hoy]
  const max = Math.max(...dias.map(d => d.venta), 1)
  const porEdificio = db.edificios.map(e => ({ n: e.nombre, v: vivos.filter(p => p.edificioId === e.id).reduce((s, p) => s + p.total, 0) })).sort((a, b) => b.v - a.v)
  const platos = db.menuPlatos.filter(m => m.vendidos).map(m => ({ n: db.platos.find(p => p.id === m.platoId)!.nombre, v: m.vendidos })).sort((a, b) => b.v - a.v).slice(0, 6)
  const visitas = db.visitas.filter(v => v.fecha === db.fecha)
  const llego = (...e: string[]) => visitas.filter(v => e.includes(v.etapa)).length
  const embudo = [
    { n: 'Entraron a ver el menú', v: visitas.length },
    { n: 'Eligieron platos', v: llego('armo_pedido', 'inicio_datos', 'confirmo') },
    { n: 'Empezaron a poner sus datos', v: llego('inicio_datos', 'confirmo') },
    { n: 'Confirmaron', v: llego('confirmo') },
  ]
  const descargar = () => {
    const filas = [['Codigo', 'Fecha', 'Nombre', 'Celular', 'Edificio', 'Estado', 'Total'],
      ...db.pedidos.map(p => [p.codigo, p.fecha, p.nombre, p.celular ?? '', lugarDe(db, p).texto, p.estado, p.total.toFixed(2)])]
    const csv = '﻿' + filas.map(f => f.map(c => `"${String(c).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`).join(';')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    Object.assign(document.createElement('a'), { href: url, download: 'pedidos-talara.csv' }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <>
      <div className="titulo-fila"><h1>Reportes</h1><button className="btn sec" onClick={descargar}><Icono n="bajar" /> Descargar pedidos (Excel)</button></div>
      <section className="tarjeta">
        <h2>Venta de los últimos días</h2>
        <div className="columnas-grafico">
          {dias.map(d => (
            <div key={d.fecha}>
              <b>{Math.round(d.venta)}</b><i style={{ height: `${(d.venta / max) * 120}px` }} /><small>{fechaCorta(d.fecha)}<br />{d.menus} comidas</small>
            </div>
          ))}
        </div>
        <p className="tenue">En soles. Los días anteriores son datos de ejemplo.</p>
      </section>
      <div className="dos">
        <section className="tarjeta"><h2>Por edificio</h2><Barras datos={porEdificio} formato={soles} /></section>
        <section className="tarjeta"><h2>Lo más pedido</h2><Barras datos={platos} formato={v => `${v}`} /></section>
      </div>
      <section className="tarjeta">
        <h2>Entraron y no pidieron</h2>
        <Barras datos={embudo} formato={v => `${v}`} />
        <p className="tenue">{embudo[0].v - embudo[3].v} visitas sin pedido para el {fechaCorta(db.fecha)}.</p>
      </section>
    </>
  )
}

export function Reclamaciones() {
  const db = useDB()
  return (
    <>
      <h1>Libro de Reclamaciones <small>{db.reclamos.length}</small></h1>
      {!db.reclamos.length && <p className="vacio">No hay registros. Lo que se envíe desde la web aparece aquí.</p>}
      {db.reclamos.map(r => (
        <article className="tarjeta" key={r.id}>
          <h2>{r.tipo} {r.codigo} <small>{horaDe(r.at)}</small></h2>
          <p><b>{r.nombre}</b> · {r.documento} · {r.contacto}{r.pedido && ` · Pedido ${r.pedido}`}</p>
          <p>{r.detalle}</p>
          {r.solicita && <p className="tenue">Solicita: {r.solicita}</p>}
          {r.atendido ? <span className="chip entregado">Atendido</span> : <button className="btn sec chico" onClick={() => ejecutar(d => { d.reclamos.find(x => x.id === r.id)!.atendido = true })}>Marcar atendido</button>}
        </article>
      ))}
    </>
  )
}

export function Configuracion() {
  const db = useDB()
  const aviso = useAviso()
  const [c, setC] = useState<Config>(db.config)
  const [plato, setPlato] = useState({ nombre: '', rol: 'fondo' as Rol, variantes: '' })
  const [edif, setEdif] = useState({ nombre: '', puntoId: 1 })
  const numero = (k: 'precioMenu' | 'precioEntrada' | 'precioFondo' | 'precioAdicional' | 'umbral' | 'premioCada', t: string, min = 0) => (
    <label className="campo">{t}<input type="number" min={min} step="any" value={c[k]} onChange={e => setC({ ...c, [k]: Math.max(min, Number(e.target.value)) })} /></label>
  )
  const hora = (k: 'horaPublica' | 'horaCierre' | 'vehiculoHasta', t: string) => (
    <label className="campo">{t}<input type="time" value={c[k]} onChange={e => e.target.value && setC({ ...c, [k]: e.target.value })} /></label>
  )
  const decir = (r: { ok: boolean; error?: string }, bien: string) => aviso(r.ok ? bien : r.error!, r.ok ? 'ok' : 'mal')
  const nuevoPlato = (e: FormEvent) => {
    e.preventDefault()
    const r = ejecutar(d => crearPlato(d, plato.nombre, plato.rol, plato.variantes))
    decir(r, 'Plato creado. Ya puedes ponerlo en el menú.')
    if (r.ok) setPlato({ ...plato, nombre: '', variantes: '' })
  }
  return (
    <>
      <h1>Configuración</h1>
      <form className="tarjeta" onSubmit={e => { e.preventDefault(); decir(ejecutar(d => { d.config = c }), 'Cambios guardados.') }}>
        <h2>Precios, horarios y contacto</h2>
        <div className="rejilla">
          {numero('precioMenu', 'Menú (S/)')}{numero('precioEntrada', 'Entrada suelta (S/)')}{numero('precioFondo', 'Fondo suelto (S/)')}{numero('precioAdicional', 'Adicional (S/)')}
          {hora('horaPublica', 'Se publica a las')}{hora('horaCierre', 'Reservas hasta')}{hora('vehiculoHasta', 'Vehículo hasta')}
          {numero('umbral', 'Avisar cuando queden')}
          <label className="campo">WhatsApp del negocio<input value={c.whatsapp} onChange={e => setC({ ...c, whatsapp: e.target.value })} placeholder="51 9XX XXX XXX" inputMode="tel" /></label>
          {numero('premioCada', 'Menús para uno gratis', 1)}
        </div>
        <label className="casilla-linea"><input type="checkbox" checked={c.fidelidad} onChange={e => setC({ ...c, fidelidad: e.target.checked })} /> Programa de menú gratis activo</label>
        <button className="btn pri">Guardar cambios</button>
      </form>

      <section className="tarjeta">
        <h2>Puntos y edificios</h2>
        {db.puntos.map(p => (
          <div key={p.id} className="grupo-punto">
            <label className="hora-punto"><b>{p.nombre}</b> llega a las
              <input type="time" value={p.hora} onChange={e => e.target.value && ejecutar(d => { d.puntos.find(x => x.id === p.id)!.hora = e.target.value })} />
            </label>
            <div className="edificios">
              {db.edificios.filter(e => e.puntoId === p.id).map(e => (
                <button type="button" key={e.id} aria-pressed={e.activo} onClick={() => ejecutar(d => { const x = d.edificios.find(y => y.id === e.id)!; x.activo = !x.activo })}>{e.nombre}{e.activo ? '' : ' (apagado)'}</button>
              ))}
            </div>
          </div>
        ))}
        <form className="filtros" onSubmit={e => { e.preventDefault(); const r = ejecutar(d => crearEdificio(d, edif.nombre, edif.puntoId)); decir(r, 'Edificio agregado.'); if (r.ok) setEdif({ ...edif, nombre: '' }) }}>
          <input value={edif.nombre} onChange={e => setEdif({ ...edif, nombre: e.target.value })} placeholder="Nuevo edificio" aria-label="Nuevo edificio" />
          <select value={edif.puntoId} onChange={e => setEdif({ ...edif, puntoId: Number(e.target.value) })} aria-label="Punto de entrega">{db.puntos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select>
          <button className="btn sec">Agregar</button>
        </form>
      </section>

      <section className="tarjeta">
        <h2>Platos <small>{db.platos.filter(p => p.activo).length} activos</small></h2>
        <form className="filtros" onSubmit={nuevoPlato}>
          <input value={plato.nombre} onChange={e => setPlato({ ...plato, nombre: e.target.value })} placeholder="Nombre del plato" aria-label="Nombre del plato" />
          <select value={plato.rol} onChange={e => setPlato({ ...plato, rol: e.target.value as Rol })} aria-label="Tipo">
            <option value="entrada">Entrada</option><option value="fondo">Fondo</option><option value="adicional">Adicional</option>
          </select>
          <input value={plato.variantes} onChange={e => setPlato({ ...plato, variantes: e.target.value })} placeholder="Presas (opcional): Pierna, Pecho" aria-label="Presas" />
          <button className="btn sec">Crear</button>
        </form>
        <ul className="platos">
          {db.platos.map(p => (
            <li key={p.id} className={p.activo ? '' : 'apagado'}>
              <input defaultValue={p.nombre} aria-label="Nombre" onBlur={e => { const v = e.target.value.trim(); if (v && v !== p.nombre) { ejecutar(d => { d.platos.find(x => x.id === p.id)!.nombre = v }); aviso('Nombre actualizado.') } }} />
              <small>{p.rol}</small>
              <button className="btn enlace chico" onClick={() => ejecutar(d => { const x = d.platos.find(y => y.id === p.id)!; x.activo = !x.activo })}>{p.activo ? 'Desactivar' : 'Activar'}</button>
            </li>
          ))}
        </ul>
      </section>

      <section className="tarjeta">
        <h2>Usuarios</h2>
        <ul className="platos">
          <li><b>Administradora 1</b><small>Todo el sistema</small></li>
          <li><b>Administradora 2</b><small>Todo el sistema</small></li>
          <li><b>Operador de reparto</b><small>Pedidos, cocina, reparto, venta e impresión</small></li>
        </ul>
        <p className="tenue">Cada persona con su clave. Queda registro de quién anuló o cambió algo.</p>
      </section>
    </>
  )
}
