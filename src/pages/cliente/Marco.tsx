// Cabecera y pie comunes de la web del cliente.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BotonWhatsApp, Icono, Logo } from '../../components/ui'
import { useDB, useToken } from '../../lib/store'
import { clienteDelDispositivo } from '../../lib/reglas'

export default function Marco({ children, volver, barra }: { children: ReactNode; volver?: string; barra?: ReactNode }) {
  const db = useDB()
  const token = useToken()
  const cliente = clienteDelDispositivo(db, token)
  const activo = db.pedidos.find(p => p.fecha === db.fecha && p.estado !== 'anulado' && (p.dispositivo === token || (cliente && p.clienteId === cliente.id)))
  return (
    <div className={`web ${barra ? 'con-barra' : ''}`}>
      <header className="cab">
        <div className="ancho">
          {volver ? <Link className="ico" to={volver} aria-label="Volver"><Icono n="atras" /></Link> : null}
          <Link to="/" className="cab-logo" aria-label="Inicio"><Logo alto={34} /></Link>
          <span className="relleno" />
          {activo && <Link className="chip-pedido" to={`/pedido/${activo.codigo}`}>Mi pedido</Link>}
          <BotonWhatsApp config={db.config} mensaje="Hola TALARA!, tengo una consulta sobre el menú." className="ico" />
        </div>
      </header>
      <main className="ancho">{children}</main>
      <footer className="pie">
        <div className="ancho">
          <Logo tipo="sello" alto={72} />
          <p>Sabores que nos unen. Menú del día con entrega en tu edificio, de lunes a viernes.</p>
          <p className="pie-datos">{db.config.direccion}{db.config.correo && <> · <a href={`mailto:${db.config.correo}`}>{db.config.correo}</a></>}</p>
          <nav>
            <Link to="/privacidad">Política de privacidad</Link>
            <Link to="/libro-de-reclamaciones"><Icono n="libro" t={16} /> Libro de Reclamaciones</Link>
          </nav>
          <p><small>Versión de demostración: no registra pedidos reales.</small></p>
        </div>
      </footer>
      {barra && <div className="barra"><div className="ancho">{barra}</div></div>}
    </div>
  )
}
