// Ticket de 80 mm tal como sale en la impresora térmica: uno por comida.
import { Logo } from './ui'
import { useDB } from '../lib/store'
import { lugarDe } from '../lib/reglas'
import { fechaCorta, hora12, soles } from '../lib/fechas'
import type { Ticket } from '../lib/types'

export default function Ticket80({ t }: { t: Ticket }) {
  const db = useDB()
  const p = db.pedidos.find(x => x.id === t.pedidoId)!
  const { punto, texto } = lugarDe(db, p)
  return (
    <article className="ticket">
      <header><Logo alto={30} /><span>{fechaCorta(t.fecha)}</span></header>
      <p className="ticket-num">N.° {t.numero}{t.anulado ? ' · ANULADO' : ''}</p>
      <p className="ticket-lugar">{p.origen === 'vehiculo' ? punto.nombre : texto}<br />{p.origen === 'vehiculo' ? 'Venta en vehículo' : hora12(punto.hora)}</p>
      <p><b>{p.nombre}</b><br />{p.codigo}{p.celular ? ` · ${p.celular}` : ''}</p>
      <ul>
        <li><b>{t.formula}</b></li>
        {t.lineas.map(l => <li key={l.mpId}>{l.agregado ? '+ ' : ''}{l.cantidad > 1 ? `${l.cantidad} × ` : ''}{l.nombre}</li>)}
        {t.bebida && <li>+ {t.bebida}</li>}
      </ul>
      {p.observaciones && <p className="ticket-obs">OJO: {p.observaciones}</p>}
      {t.premioId && <p className="ticket-obs">PREMIO: entregar a {db.premios.find(x => x.id === t.premioId)?.nombre ?? 'quien ganó'}</p>}
      <p className="ticket-total">{p.origen === 'vehiculo' ? 'Cobrado' : 'Cobrar'}: {soles(t.precio - t.descuento)}{t.premioId ? ' (premio)' : t.descuento ? ' (menú gratis)' : ''}</p>
    </article>
  )
}
