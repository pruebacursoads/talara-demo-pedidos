import { useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import Marco from './Marco'
import { BotonWhatsApp, Hoja, Icono, useAviso } from '../../components/ui'
import { accion, useDB, useModo, useToken } from '../../lib/store'
import { clienteDelDispositivo, lugarDe, textoLineas } from '../../lib/reglas'
import { aLas, cuando, fechaLarga, hora12, horaDe, soles } from '../../lib/fechas'
import { descargarPedido } from '../../lib/pdf'
import type { Estado } from '../../lib/types'

/** El cliente ve tres pasos; por dentro el pedido tiene cinco estados (cocina y entrega se agrupan). */
const PASOS = ['Reservado', 'En camino', 'Llegó a tu destino']
const PASO_DE: Record<Estado, number> = { reservado: 0, en_preparacion: 0, en_camino: 1, en_puerta: 2, entregado: 2, anulado: 0 }

export default function Pedido() {
  const db = useDB()
  const token = useToken()
  const aviso = useAviso()
  const nuevo = !!(useLocation().state as { nuevo?: boolean } | null)?.nuevo
  const { codigo } = useParams()
  // 0 = todo el pedido; otro número = solo ese ticket.
  const [anulando, setAnulando] = useState<number | null>(null)
  const p = db.pedidos.find(x => x.codigo === codigo)
  const cliente = clienteDelDispositivo(db, token)
  const buscando = useModo() === 'buscando'
  // Al recargar, el pedido puede estar todavía en camino desde el servidor.
  if (!p && buscando) return <Marco><p className="vacio">Cargando tu pedido…</p></Marco>
  // Solo quien hizo el pedido (este navegador o su cliente vinculado) puede ver el detalle.
  if (!p || (p.dispositivo !== token && (!cliente || p.clienteId !== cliente.id))) return <Navigate to="/" replace />

  const { punto, edificio, texto } = lugarDe(db, p)
  const tickets = db.tickets.filter(t => t.pedidoId === p.id)
  const detalle = (t: (typeof tickets)[number]) => `${textoLineas(t.lineas)}${t.bebida ? ` + ${t.bebida}` : ''}${t.premioId ? ' (gratis por sorteo)' : t.descuento ? ' (menú gratis)' : ''}`
  const cuandoTexto = `${fechaLarga(p.fecha)}, ${hora12(punto.hora)}`
  const paso = PASO_DE[p.estado]
  const hechos = p.estado === 'entregado'
  const horas = [p.tiempos.reservado, p.tiempos.en_camino, p.tiempos.en_puerta ?? p.tiempos.entregado]
  const vigentes = tickets.filter(t => !t.anulado).length
  const anulable = p.estado === 'reservado' && db.momento === 'abierto' && p.fecha === db.fecha
  const lugar = edificio?.nombre ?? punto.nombre
  const AHORA: Partial<Record<Estado, string>> = {
    reservado: 'Reserva confirmada.',
    en_preparacion: 'Estamos preparando tu pedido.',
    en_camino: `Va en camino a ${punto.nombre}. Llega ${aLas(punto.hora)}, aproximadamente.`,
    en_puerta: `¡Ya llegamos! Baja a recibirlo en ${lugar}.`,
    entregado: 'Entregado. ¡Buen provecho!',
  }

  return (
    <Marco>
      <section className="comprobante">
        {p.estado === 'anulado' ? (
          <><span className="sello-estado mal"><Icono n="cerrar" t={32} /></span><h1>Pedido anulado</h1></>
        ) : (
          <><span className="sello-estado"><Icono n="check" t={32} /></span><h1>{nuevo ? `¡Listo, ${p.nombre.split(' ')[0]}!` : 'Tu pedido'}</h1></>
        )}
        <p className="tenue">N.° de pedido</p>
        <p className="codigo">{p.numero}</p>
        {p.estado !== 'anulado' && (
          <>
            <p className="donde"><b>{texto}</b><br />{({ hoy: 'Hoy', mañana: 'Mañana' } as Record<string, string>)[cuando(p.fecha)] ?? 'El'} {fechaLarga(p.fecha)} {aLas(punto.hora)}</p>
            <div className="seguimiento" aria-live="polite">
              <p className="ahora">{AHORA[p.estado]}</p>
              <ol>
                {PASOS.map((nombre, i) => (
                  <li key={nombre} className={hechos || i < paso ? 'hecho' : i === paso ? 'actual' : ''} aria-current={!hechos && i === paso ? 'step' : undefined}>
                    <span>{nombre}</span>
                    <small>{horas[i] && (hechos || i <= paso) ? horaDe(horas[i]!) : ''}</small>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
        <div className="detalle">
          {tickets.map(t => (
            <div key={t.id} className={`detalle-ticket ${t.anulado ? 'anulado' : ''}`}>
              <p><b>{t.anulado ? 'ANULADO · ' : ''}Ticket N.° {t.numero} · {t.formula}</b><br />{detalle(t)}</p>
              {anulable && !t.anulado && vigentes > 1 && <button className="btn enlace chico" onClick={() => setAnulando(t.id)}>Anular este ticket</button>}
            </div>
          ))}
          {p.observaciones && <p className="tenue">Indicación: {p.observaciones}</p>}
          <div className="total"><span>{p.estado === 'anulado' ? 'No se cobra' : 'Pagas al recibir'}</span><b>{soles(p.estado === 'anulado' ? 0 : p.total)}</b></div>
          {p.estado !== 'anulado' && (p.pago || db.config.formasPago.length > 0) && (
            <p className="tenue">{p.pago ? `Elegiste pagar con ${p.pago}. ` : ''}Medios de pago: {db.config.formasPago.join(' · ')}.</p>
          )}
        </div>
        {p.estado !== 'anulado' && (
          <div className="acciones">
            <button className="btn negro" onClick={() => {
              descargarPedido({
                numero: p.numero, nombre: p.nombre, lugar: texto, cuando: cuandoTexto, pago: p.pago, formasPago: db.config.formasPago, total: soles(p.total),
                tickets: tickets.map(t => ({ numero: t.numero, formula: t.formula, detalle: detalle(t), precio: soles(t.precio - t.descuento), anulado: t.anulado })),
                negocio: `TALARA! · ${db.config.direccion} · ${db.config.correo} · WhatsApp ${db.config.whatsapp}`,
              })
              aviso('Pedido descargado.')
            }}><Icono n="bajar" /> Descargar pedido</button>
            <BotonWhatsApp config={db.config} mensaje={`Hola TALARA!, consulto por mi pedido N.° ${p.numero} (${fechaLarga(p.fecha)}).`}>Escribirnos</BotonWhatsApp>
            {anulable && <button className="btn enlace" onClick={() => setAnulando(0)}>Anular todo el pedido</button>}
          </div>
        )}
        {p.estado !== 'anulado' && !anulable && p.estado !== 'entregado' && <p className="tenue">Las anulaciones desde la web son hasta las {hora12(db.config.horaCierre)}</p>}
        <Link className="btn sec" to="/">Hacer otro pedido</Link>
      </section>

      {anulando !== null && (
        <Hoja titulo={anulando ? '¿Anular este ticket?' : '¿Anular todo el pedido?'} onCerrar={() => setAnulando(null)}>
          <p>{anulando ? 'Se libera esa comida y no se te cobra ese ticket. Avisamos a cocina para que no lo prepare.' : 'Se anulan todos los tickets de tu pedido, se libera tu reserva y no se te cobra nada.'}</p>
          <button className="btn peligro" onClick={async () => {
            const r = await (anulando ? accion('anularTicket', anulando) : accion('anular', p.id))
            aviso(r.ok ? (anulando ? 'Ticket anulado.' : 'Pedido anulado.') : r.error, r.ok ? 'ok' : 'mal')
            setAnulando(null)
          }}>Sí, {anulando ? 'anular ticket' : 'anular todo'}</button>
        </Hoja>
      )}
    </Marco>
  )
}
