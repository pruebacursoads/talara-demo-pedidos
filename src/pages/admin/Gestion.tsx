// Impresión, clientes, reportes, reclamaciones y configuración.
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Desplegable from '../../components/Desplegable'
import { Icono, useAviso } from '../../components/ui'
import Ticket80 from '../../components/Ticket80'
import { ejecutar, useDB } from '../../lib/store'
import { crearEdificio, crearPunto, lugarDe } from '../../lib/reglas'
import { fechaCorta, hora12, horaDe, soles } from '../../lib/fechas'
import type { Config } from '../../lib/types'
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
      <p className="nota">Impresora de tickets REDPOS RED-E803B (80 mm) en modo de prueba: aquí se abre el diálogo de impresión del navegador. En la versión final cada ticket sale solo al confirmarse la reserva.</p>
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
        {elegido && <div className="vista-ticket"><h2>Vista del ticket</h2><Ticket80 t={elegido} /></div>}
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
  const delDia = db.tickets.filter(t => t.fecha === db.fecha && !t.anulado)
  const hoy = { fecha: db.fecha, menus: delDia.length, venta: vivos.reduce((s, p) => s + p.total, 0) }
  const dias = [...db.historico, hoy]
  const max = Math.max(...dias.map(d => d.venta), 1)
  const porEdificio = db.edificios.map(e => ({ n: e.nombre, v: vivos.filter(p => p.edificioId === e.id).reduce((s, p) => s + p.total, 0) })).sort((a, b) => b.v - a.v)
  const porForma = [...delDia.reduce((m, t) => m.set(t.formula, (m.get(t.formula) ?? 0) + 1), new Map<string, number>())].map(([n, v]) => ({ n, v })).sort((a, b) => b.v - a.v)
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
        <section className="tarjeta"><h2>Cómo lo piden</h2><Barras datos={porForma} formato={v => `${v}`} /></section>
        <section className="tarjeta"><h2>Lo más pedido</h2><Barras datos={platos} formato={v => `${v}`} /></section>
      </div>
      <div className="dos">
        <section className="tarjeta"><h2>Por edificio</h2><Barras datos={porEdificio} formato={soles} /></section>
        <section className="tarjeta">
          <h2>Entraron y no pidieron</h2>
          <Barras datos={embudo} formato={v => `${v}`} />
          <p className="tenue">{embudo[0].v - embudo[3].v} visitas sin pedido para el {fechaCorta(db.fecha)}.</p>
        </section>
      </div>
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
  const [edif, setEdif] = useState({ nombre: '', puntoId: 1 })
  const [punto, setPunto] = useState({ nombre: '', hora: '12:00' })
  const texto = (k: 'bebida' | 'tituloHoy' | 'tituloManana' | 'tituloOtro' | 'portadaTitulo' | 'portadaTexto', t: string, largo = 40) => (
    <label className="campo">{t}<input value={c[k]} maxLength={largo} onChange={e => setC({ ...c, [k]: e.target.value })} /></label>
  )
  const activar = (k: 'publicacionActiva' | 'repetirMenu' | 'cierreAuto' | 'salidaAuto' | 'entregaAuto', t: string, ayuda: string) => (
    <div className="auto">
      <label className="interruptor"><input type="checkbox" checked={c[k]} onChange={e => setC({ ...c, [k]: e.target.checked })} /><i /><span>{t}</span></label>
      <p className="tenue">{ayuda}</p>
    </div>
  )
  const numero = (k: 'umbral' | 'premioCada' | 'minutosSalida', t: string, min = 0) => (
    <label className="campo">{t}<input type="number" min={min} value={c[k]} onChange={e => setC({ ...c, [k]: Math.max(min, Math.floor(Number(e.target.value))) })} /></label>
  )
  const hora = (k: 'horaPublica' | 'horaCierre' | 'vehiculoHasta', t: string) => (
    <label className="campo">{t}<input type="time" value={c[k]} onChange={e => e.target.value && setC({ ...c, [k]: e.target.value })} /></label>
  )
  const decir = (r: { ok: boolean; error?: string }, bien: string) => aviso(r.ok ? bien : r.error!, r.ok ? 'ok' : 'mal')
  const guardar = (e: FormEvent) => {
    e.preventDefault()
    if ([c.bebida, c.tituloHoy, c.tituloManana, c.tituloOtro, c.portadaTitulo, c.portadaTexto].some(t => !t.trim())) return aviso('Ningún texto puede quedar vacío.', 'mal')
    decir(ejecutar(d => { d.config = c }), 'Cambios guardados.')
  }
  const ubicar = (id: number, nombre: string) => {
    if (!navigator.geolocation) return aviso('Este equipo no comparte ubicación.', 'mal')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => decir(ejecutar(d => { Object.assign(d.edificios.find(e => e.id === id)!, { lat: coords.latitude, lng: coords.longitude }) }), `Ubicación de ${nombre} guardada.`),
      () => aviso('No se pudo leer la ubicación. Revisa el permiso del navegador.', 'mal'),
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }
  return (
    <>
      <h1>Configuración</h1>
      <p className="nota">Los platos y los precios se cambian en <Link to="/equipo/carta">Platos y precios</Link>.</p>
      <details className="tarjeta plegable" open>
        <summary><h2>Lo que pasa solo</h2></summary>
        <form onSubmit={guardar}>
          <p className="tenue">El sistema sigue el reloj de Lima, de lunes a viernes. Apaga lo que prefieras hacer a mano.</p>
          {activar('publicacionActiva', 'El menú sale a una hora fija', c.publicacionActiva ? `El menú de mañana se muestra en la web a las ${hora12(c.horaPublica)}, aunque lo prepares antes.` : 'El menú se ve apenas lo publicas.')}
          {c.publicacionActiva && <div className="rejilla">{hora('horaPublica', 'Hora en que sale el menú')}</div>}
          {activar('repetirMenu', 'Si nadie prepara el menú, repetir el último', 'Así la web nunca amanece vacía. Siempre puedes cambiar platos y porciones después.')}
          {activar('cierreAuto', `Cerrar las reservas a las ${hora12(c.horaCierre)}`, 'Los pedidos pasan a cocina y empieza la venta en el vehículo.')}
          {activar('salidaAuto', 'Avisar “En camino” antes de cada entrega', `Sin tocar nada, ${c.minutosSalida} minutos antes de la hora de cada punto.`)}
          {c.salidaAuto && <div className="rejilla">{numero('minutosSalida', 'Minutos antes', 5)}</div>}
          {activar('entregaAuto', 'Al terminar la venta, dar por entregado lo que salió', `A las ${hora12(c.vehiculoHasta)} los pedidos en camino quedan como entregados.`)}
          <button className="btn pri">Guardar cambios</button>
        </form>
      </details>

      <details className="tarjeta plegable">
        <summary><h2>Horarios, avisos y contacto</h2></summary>
        <form onSubmit={guardar}>
          <div className="rejilla">
            {hora('horaCierre', 'Reservas hasta')}{hora('vehiculoHasta', 'Vehículo hasta')}
            {numero('umbral', 'Avisar cuando queden')}
            <label className="campo">WhatsApp del negocio<input value={c.whatsapp} onChange={e => setC({ ...c, whatsapp: e.target.value })} placeholder="51 9XX XXX XXX" inputMode="tel" /></label>
          </div>
          <p className="tenue">“Avisar cuando queden” son las porciones en las que un plato empieza a mostrarse como “Quedan pocos”.</p>
          <button className="btn pri">Guardar cambios</button>
        </form>
      </details>

      <details className="tarjeta plegable">
        <summary><h2>Portada de la web</h2></summary>
        <form onSubmit={guardar}>
          {texto('portadaTitulo', 'Título grande', 60)}
          {texto('portadaTexto', 'Frase de invitación', 140)}
          <p className="tenue">Es lo primero que ve el cliente, arriba del botón “Reservar mi menú”.</p>
          <button className="btn pri">Guardar cambios</button>
        </form>
      </details>

      <details className="tarjeta plegable">
        <summary><h2>Títulos del menú y bebida</h2></summary>
        <form onSubmit={guardar}>
          <div className="rejilla">
            {texto('tituloHoy', 'El mismo día')}
            {texto('tituloManana', 'La tarde anterior')}
            {texto('tituloOtro', 'Cuando falta más (viernes)')}
            {texto('bebida', 'Bebida que acompaña')}
          </div>
          <p className="tenue">Escribe {'{día}'} donde va el nombre del día. Ejemplo: “{c.tituloOtro.replace('{día}', 'lunes')}”. En qué menús entra la bebida se marca en cada uno, en Platos y precios.</p>
          <button className="btn pri">Guardar cambios</button>
        </form>
      </details>

      <details className="tarjeta plegable">
        <summary><h2>Menú gratis</h2></summary>
        <form onSubmit={guardar}>
          <label className="interruptor"><input type="checkbox" checked={c.fidelidad} onChange={e => setC({ ...c, fidelidad: e.target.checked })} /><i />Promoción {c.fidelidad ? 'activa: se anuncia en la web' : 'apagada: no se muestra'}</label>
          <div className="rejilla">{numero('premioCada', 'Menús para uno gratis', 1)}</div>
          <p className="tenue">Los premios de un sorteo se registran en <Link to="/equipo/premios">Sorteos y premios</Link>.</p>
          <button className="btn pri">Guardar cambios</button>
        </form>
      </details>

      <details className="tarjeta plegable">
        <summary><h2>Puntos y edificios</h2></summary>
        <p className="tenue">“Guardar ubicación” se toca estando en la puerta del edificio: sirve para avisar la llegada sola.</p>
        {db.puntos.map(p => (
          <details key={p.id} className="grupo-punto plegable">
            <summary><h3>{p.nombre} <small>{hora12(p.hora)} · {db.edificios.filter(e => e.puntoId === p.id).length} edificios</small></h3></summary>
            <div className="hora-punto">
              <input className="nombre-punto" defaultValue={p.nombre} aria-label="Nombre del punto" onBlur={e => { const v = e.target.value.trim(); if (v && v !== p.nombre) decir(ejecutar(d => { d.puntos.find(x => x.id === p.id)!.nombre = v }), 'Nombre actualizado.') }} />
              <label>llega a las <input type="time" value={p.hora} onChange={e => e.target.value && ejecutar(d => { d.puntos.find(x => x.id === p.id)!.hora = e.target.value })} /></label>
            </div>
            <ul className="edificios-lista">
              {db.edificios.filter(e => e.puntoId === p.id).map(e => (
                <li key={e.id}>
                  <label className="interruptor"><input type="checkbox" checked={e.activo} onChange={() => ejecutar(d => { const x = d.edificios.find(y => y.id === e.id)!; x.activo = !x.activo })} /><i />{e.nombre}</label>
                  <button type="button" className="btn enlace chico" onClick={() => ubicar(e.id, e.nombre)}><Icono n="pin" t={16} /> {e.lat === undefined ? 'Guardar ubicación' : 'Ubicación guardada'}</button>
                </li>
              ))}
            </ul>
          </details>
        ))}
        <form className="filtros" onSubmit={e => { e.preventDefault(); const r = ejecutar(d => crearEdificio(d, edif.nombre, edif.puntoId)); decir(r, 'Edificio agregado.'); if (r.ok) setEdif({ ...edif, nombre: '' }) }}>
          <h3>Agregar un edificio</h3>
          <input value={edif.nombre} onChange={e => setEdif({ ...edif, nombre: e.target.value })} placeholder="Nombre del edificio" aria-label="Nombre del edificio" />
          <Desplegable titulo="¿En qué punto está?" valor={edif.puntoId} onElegir={puntoId => setEdif({ ...edif, puntoId })} opciones={db.puntos.map(p => ({ valor: p.id, texto: p.nombre }))} />
          <button className="btn sec">Agregar edificio</button>
        </form>
        <form className="filtros" onSubmit={e => { e.preventDefault(); const r = ejecutar(d => crearPunto(d, punto.nombre, punto.hora)); decir(r, 'Punto agregado.'); if (r.ok) setPunto({ ...punto, nombre: '' }) }}>
          <h3>Agregar un punto de entrega</h3>
          <input value={punto.nombre} onChange={e => setPunto({ ...punto, nombre: e.target.value })} placeholder="Nombre del punto" aria-label="Nombre del punto nuevo" />
          <input type="time" value={punto.hora} onChange={e => e.target.value && setPunto({ ...punto, hora: e.target.value })} aria-label="Hora de llegada" />
          <button className="btn sec">Agregar punto</button>
        </form>
      </details>

      <details className="tarjeta plegable">
        <summary><h2>Usuarios</h2></summary>
        <ul className="platos">
          <li><b>Administradora 1</b><small>Todo el sistema</small></li>
          <li><b>Administradora 2</b><small>Todo el sistema</small></li>
          <li><b>Operador de reparto</b><small>Pedidos, cocina, reparto, venta e impresión</small></li>
        </ul>
        <p className="tenue">Cada persona con su clave. Queda registro de quién anuló o cambió algo.</p>
      </details>
    </>
  )
}
