// Ticket de 80 mm tal como sale en la impresora térmica: uno por comida, siempre con el número de su pedido.
// Si el ticket se anuló, sale otro igual que dice ANULADO.
import { Logo } from './ui'
import { useDB } from '../lib/store'
import { lugarDe, numeroPedido } from '../lib/reglas'
import { fechaCorta, hora12, soles } from '../lib/fechas'
import type { Ticket } from '../lib/types'

export default function Ticket80({ t }: { t: Ticket }) {
  const db = useDB()
  const p = db.pedidos.find(x => x.id === t.pedidoId)!
  const { punto, texto } = lugarDe(db, p)
  return (
    <article className="ticket">
      <header><Logo alto={30} /><span>{fechaCorta(t.fecha)}</span></header>
      <p className="ticket-num">Ticket N.° {t.numero}</p>
      {t.anulado && <p className="ticket-sello">ANULADO</p>}
      <p className="ticket-lugar">{p.origen === 'vehiculo' ? punto.nombre : texto}<br />{p.origen === 'vehiculo' ? 'Venta en vehículo' : hora12(punto.hora)}</p>
      <p className="ticket-pedido">Pedido {numeroPedido(p)}</p>
      <p><b>{p.nombre}</b>{p.celular ? <><br />{p.celular}</> : ''}</p>
      <ul>
        <li><b>{t.formula}</b></li>
        {t.lineas.map(l => <li key={l.mpId}>{l.agregado ? '+ ' : ''}{l.cantidad > 1 ? `${l.cantidad} × ` : ''}{l.nombre}</li>)}
        {t.bebida && <li>+ {t.bebida}</li>}
      </ul>
      {p.observaciones && <p className="ticket-obs">OJO: {p.observaciones}</p>}
      {t.premioId && <p className="ticket-obs">PREMIO: entregar a {db.premios.find(x => x.id === t.premioId)?.nombre ?? 'quien ganó'}</p>}
      {p.pago && !t.anulado && <p>Pago: {p.pago}</p>}
      <p className="ticket-total">{t.anulado ? `ANULADO: no cobrar (era ${soles(t.precio - t.descuento)})` : `${p.origen === 'vehiculo' ? 'Cobrado' : 'Cobrar'}: ${soles(t.precio - t.descuento)}${t.premioId ? ' (premio)' : t.descuento ? ' (menú gratis)' : ''}`}</p>
    </article>
  )
}
