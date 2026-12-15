import { useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import Marco from './Marco'
import { BotonWhatsApp, Hoja, Icono, Logo, useAviso } from '../../components/ui'
import { accion, useDB, useModo, useToken } from '../../lib/store'
import { clienteDelDispositivo, lugarDe, ORDEN, textoLineas } from '../../lib/reglas'
import { aLas, cuando, fechaLarga, hora12, horaDe, soles } from '../../lib/fechas'
import { descargarConstancia } from '../../lib/pdf'
import type { Estado } from '../../lib/types'

const PASOS: Record<string, string> = { reservado: 'Reservado', en_preparacion: 'En cocina', en_camino: 'En camino', en_puerta: 'Llegó a tu edificio', entregado: 'Entregado' }

export default function Pedido() {
  const db = useDB()
  const token = useToken()
  const aviso = useAviso()
  const nuevo = !!(useLocation().state as { nuevo?: boolean } | null)?.nuevo
  const { codigo } = useParams()
  // 0 = todo el pedido; otro número = solo ese ticket.
  const [anulando, setAnulando] = useState<number | null>(null)
  const [vistaAviso, setVistaAviso] = useState(false)
  const p = db.pedidos.find(x => x.codigo === codigo)
  const cliente = clienteDelDispositivo(db, token)
  const buscando = useModo() === 'buscando'
  // Al recargar, el pedido puede estar todavía en camino desde el servidor.
  if (!p && buscando) return <Marco><p className="vacio">Cargando tu pedido…</p></Marco>
  // Solo quien hizo el pedido (este navegador o su cliente vinculado) puede ver el detalle.
  if (!p || (p.dispositivo !== token && (!cliente || p.clienteId !== cliente.id))) return <Navigate to="/" replace />

  const { punto, edificio, texto } = lugarDe(db, p)
  const tickets = db.tickets.filter(t => t.pedidoId === p.id && (p.estado === 'anulado' || !t.anulado))
  const lineas = tickets.map(t => `Ticket ${t.numero} · ${t.formula}: ${textoLineas(t.lineas)}${t.bebida ? ` + ${t.bebida}` : ''}${t.premioId ? ' (gratis por sorteo)' : t.descuento ? ' (menú gratis)' : ''}`)
  const cuandoTexto = `${fechaLarga(p.fecha)}, ${hora12(punto.hora)}`
  const paso = ORDEN.indexOf(p.estado)
  const anulable = p.estado === 'reservado' && db.momento === 'abierto' && p.fecha === db.fecha
  const lugar = edificio?.nombre ?? punto.nombre
  const AHORA: Partial<Record<Estado, string>> = {
    reservado: `Reserva confirmada. Empezamos a cocinar a las ${hora12(db.config.horaCierre)}`,
    en_preparacion: 'Estamos preparando tu pedido.',
    en_camino: `Va en camino a ${punto.nombre}. Llega ${aLas(punto.hora)}, aproximadamente.`,
    en_puerta: `¡Ya llegamos! Baja a recibirlo en ${lugar}.`,
    entregado: 'Entregado. ¡Buen provecho!',
  }
  const textoAviso = p.estado === 'en_camino' ? `Tu pedido ${p.codigo} va en camino.` : `Tu pedido ${p.codigo} ya está en ${lugar}. Baja a recibirlo.`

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
            <p className="donde"><b>{texto}</b><br />{({ hoy: 'Hoy', mañana: 'Mañana' } as Record<string, string>)[cuando(p.fecha)] ?? 'El'} {fechaLarga(p.fecha)} {aLas(punto.hora)}</p>
            <div className="seguimiento" aria-live="polite">
              <p className="ahora">{AHORA[p.estado]}</p>
              <ol>
                {ORDEN.map((e, i) => (
                  <li key={e} className={i < paso ? 'hecho' : i === paso ? 'actual' : ''} aria-current={i === paso ? 'step' : undefined}>
                    <span>{PASOS[e]}</span>
                    <small>{p.tiempos[e] ? horaDe(p.tiempos[e]!) : ''}</small>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
        <div className="detalle">
          {tickets.map((t, i) => (
            <div key={t.id} className="detalle-ticket">
              <p>{lineas[i]}</p>
              {anulable && tickets.length > 1 && <button className="btn enlace chico" onClick={() => setAnulando(t.id)}>Quitar este</button>}
            </div>
          ))}
          {p.observaciones && <p className="tenue">Indicación: {p.observaciones}</p>}
          <div className="total"><span>{p.estado === 'anulado' ? 'No se cobra' : 'Pagas al recibir'}</span><b>{soles(p.estado === 'anulado' ? 0 : p.total)}</b></div>
        </div>
        {p.estado !== 'anulado' && (
          <div className="acciones">
            <button className="btn pri" onClick={() => {
              descargarConstancia({ codigo: p.codigo, nombre: p.nombre, lugar: texto, cuando: cuandoTexto, lineas, total: soles(p.total) })
              aviso('Constancia descargada.')
            }}><Icono n="bajar" /> Descargar constancia</button>
            {p.estado !== 'entregado' && <button className="btn sec" onClick={activarAvisos}><Icono n="campana" /> Avisarme cuando llegue</button>}
            <BotonWhatsApp config={db.config} mensaje={`Hola TALARA!, consulto por mi pedido ${p.codigo}.`}>Escribirnos</BotonWhatsApp>
            {anulable && <button className="btn enlace" onClick={() => setAnulando(0)}>Anular pedido</button>}
          </div>
        )}
        {p.estado !== 'anulado' && !anulable && p.estado !== 'entregado' && <p className="tenue">Las anulaciones desde la web son hasta las {hora12(db.config.horaCierre)}</p>}
        <Link className="btn sec" to="/">Hacer otro pedido</Link>
      </section>

      {vistaAviso && (
        <Hoja titulo="Así te va a llegar el aviso" onCerrar={() => setVistaAviso(false)}>
          <div className="notificacion"><Logo tipo="sello" alto={40} /><div><b>TALARA!</b><span>{textoAviso}</span></div></div>
          <p className="tenue">Sin costo por mensaje. En iPhone hay que agregar la web a la pantalla de inicio (Compartir › Agregar a inicio).</p>
        </Hoja>
      )}
      {anulando !== null && (
        <Hoja titulo={anulando ? '¿Quitar esta comida?' : '¿Anular tu pedido?'} onCerrar={() => setAnulando(null)}>
          <p>Se libera tu reserva y no se te cobra {anulando ? 'ese ticket' : 'nada'}.</p>
          <button className="btn peligro" onClick={async () => {
            const r = await (anulando ? accion('anularTicket', anulando) : accion('anular', p.id))
            aviso(r.ok ? (anulando ? 'Comida quitada.' : 'Pedido anulado.') : r.error, r.ok ? 'ok' : 'mal')
            setAnulando(null)
          }}>Sí, {anulando ? 'quitar' : 'anular'}</button>
        </Hoja>
      )}
    </Marco>
  )
}
