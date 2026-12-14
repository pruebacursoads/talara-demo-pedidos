import { useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import Marco from './Marco'
import { BotonWhatsApp, Hoja, Icono, Logo, useAviso } from '../../components/ui'
import { ejecutar, useDB, useToken } from '../../lib/store'
import { anular, clienteDelDispositivo, lugarDe } from '../../lib/reglas'
import { cuando, fechaLarga, hora12, soles } from '../../lib/fechas'
import { descargarConstancia } from '../../lib/pdf'
import type { Estado } from '../../lib/types'

const PASOS: [Estado, string][] = [['reservado', 'Reservado'], ['en_preparacion', 'En preparación'], ['listo', 'En camino'], ['entregado', 'Entregado']]

export default function Pedido() {
  const db = useDB()
  const token = useToken()
  const aviso = useAviso()
  const nuevo = !!(useLocation().state as { nuevo?: boolean } | null)?.nuevo
  const { codigo } = useParams()
  const [preguntar, setPreguntar] = useState(false)
  const [vistaAviso, setVistaAviso] = useState(false)
  const p = db.pedidos.find(x => x.codigo === codigo)
  const cliente = clienteDelDispositivo(db, token)
  // Solo quien hizo el pedido (este navegador o su cliente vinculado) puede ver el detalle.
  if (!p || (p.dispositivo !== token && (!cliente || p.clienteId !== cliente.id))) return <Navigate to="/" replace />

  const { punto, edificio, texto } = lugarDe(db, p)
  const tickets = db.tickets.filter(t => t.pedidoId === p.id)
  const lineas = tickets.map(t => `Ticket ${t.numero}: ${t.lineas.map(l => l.nombre).join(' + ')}`)
  const cuandoTexto = `${fechaLarga(p.fecha)}, ${hora12(punto.hora)}`
  const paso = PASOS.findIndex(x => x[0] === p.estado)
  const anulable = p.estado === 'reservado' && db.momento === 'abierto' && p.fecha === db.fecha
  const textoAviso = `Tu pedido ${p.codigo} ya está en ${edificio?.nombre ?? punto.nombre}.`

  const activarAvisos = () => {
    setVistaAviso(true)
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
  }

  return (
    <Marco>
      <section className="comprobante">
        {p.estado === 'anulado' ? (
          <><span className="sello-estado mal"><Icono n="cerrar" t={32} /></span><h1>Pedido anulado</h1></>
        ) : (
          <><span className="sello-estado"><Icono n="check" t={32} /></span><h1>{nuevo ? `¡Listo, ${p.nombre.split(' ')[0]}!` : 'Tu pedido'}</h1></>
        )}
        <p className="tenue">Tu código</p>
        <p className="codigo">{p.codigo}</p>
        {p.estado !== 'anulado' && (
          <>
            <p className="donde"><b>{texto}</b><br />{cuando(p.fecha) === 'mañana' ? 'Mañana' : 'El'} {fechaLarga(p.fecha)} a la {hora12(punto.hora)}</p>
            <ol className="progreso">
              {PASOS.map(([e, n], i) => <li key={e} className={i <= paso ? 'hecho' : ''} aria-current={i === paso}>{n}</li>)}
            </ol>
          </>
        )}
        <div className="detalle">
          {lineas.map(l => <p key={l}>{l}</p>)}
          {p.observaciones && <p className="tenue">Indicación: {p.observaciones}</p>}
          <div className="total"><span>{p.estado === 'anulado' ? 'No se cobra' : 'Pagas al recibir'}</span><b>{soles(p.estado === 'anulado' ? 0 : p.total)}</b></div>
        </div>
        {p.estado !== 'anulado' && (
          <div className="acciones">
            <button className="btn pri" onClick={() => {
              descargarConstancia({ codigo: p.codigo, nombre: p.nombre, lugar: texto, cuando: cuandoTexto, lineas, total: soles(p.total) })
              aviso('Constancia descargada.')
            }}><Icono n="bajar" /> Descargar constancia</button>
            <button className="btn sec" onClick={activarAvisos}><Icono n="campana" /> Avisarme cuando llegue</button>
            <BotonWhatsApp config={db.config} mensaje={`Hola TALARA!, consulto por mi pedido ${p.codigo}.`}>Escribirnos</BotonWhatsApp>
            {anulable && <button className="btn enlace" onClick={() => setPreguntar(true)}>Anular pedido</button>}
          </div>
        )}
        {p.estado !== 'anulado' && !anulable && p.estado !== 'entregado' && <p className="tenue">Las anulaciones desde la web son hasta las {hora12(db.config.horaCierre)}</p>}
        <Link className="btn sec" to="/">Hacer otro pedido</Link>
      </section>

      {vistaAviso && (
        <Hoja titulo="Así te va a llegar el aviso" onCerrar={() => setVistaAviso(false)}>
          <div className="notificacion"><Logo tipo="sello" alto={40} /><div><b>Tu pedido está listo</b><span>{textoAviso}</span></div></div>
          <p className="tenue">Sin costo por mensaje. En iPhone hay que agregar la web a la pantalla de inicio (Compartir › Agregar a inicio).</p>
        </Hoja>
      )}
      {preguntar && (
        <Hoja titulo="¿Anular tu pedido?" onCerrar={() => setPreguntar(false)}>
          <p>Se libera tu reserva y no se te cobra nada.</p>
          <button className="btn peligro" onClick={() => {
            const r = ejecutar(d => anular(d, p.id, 'cliente', 'Anulado desde la web'))
            aviso(r.ok ? 'Pedido anulado.' : r.error, r.ok ? 'ok' : 'mal')
            setPreguntar(false)
          }}>Sí, anular</button>
        </Hoja>
      )}
    </Marco>
  )
}
