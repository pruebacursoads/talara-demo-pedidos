import { useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Hoja, Icono, Logo, type IconoNombre } from '../../components/ui'
import { useDB } from '../../lib/store'
import { fechaLarga, hora12 } from '../../lib/fechas'
import type { Perfil } from '../../lib/types'
import { Cocina, Hoy, Pedidos } from './Operacion'
import Reparto from './Reparto'
import Venta from './Venta'
import MenuDia from './MenuDia'
import Carta from './Carta'
import Premios from './Premios'
import Monitoreo from './Monitoreo'
import { Clientes, Configuracion, Impresion, Reclamaciones, Reportes } from './Gestion'

type Pagina = { ruta: string; nombre: string; icono: IconoNombre; admin?: boolean; corto?: string; el: () => React.ReactNode }
const PAGINAS: Pagina[] = [
  { ruta: '', nombre: 'Hoy', icono: 'hoy', el: Hoy },
  { ruta: 'menu', nombre: 'Menú del día', icono: 'menu', admin: true, el: MenuDia },
  { ruta: 'carta', nombre: 'Carta y precios', icono: 'carta', admin: true, el: Carta },
  { ruta: 'pedidos', nombre: 'Pedidos', icono: 'lista', el: Pedidos },
  { ruta: 'cocina', nombre: 'Cocina', icono: 'olla', el: Cocina },
  { ruta: 'reparto', nombre: 'Reparto', icono: 'reparto', el: Reparto },
  { ruta: 'venta', nombre: 'Venta en vehículo', corto: 'Venta', icono: 'venta', el: Venta },
  { ruta: 'impresion', nombre: 'Impresión', icono: 'impresora', el: Impresion },
  { ruta: 'premios', nombre: 'Sorteos y premios', icono: 'regalo', admin: true, el: Premios },
  { ruta: 'clientes', nombre: 'Clientes', icono: 'personas', admin: true, el: Clientes },
  { ruta: 'reportes', nombre: 'Reportes', icono: 'grafico', admin: true, el: Reportes },
  { ruta: 'reclamos', nombre: 'Reclamaciones', icono: 'libro', admin: true, el: Reclamaciones },
  { ruta: 'monitoreo', nombre: 'Monitoreo', icono: 'pulso', admin: true, el: Monitoreo },
  { ruta: 'configuracion', nombre: 'Configuración', icono: 'ajustes', admin: true, el: Configuracion },
]
const EN_BARRA = ['', 'pedidos', 'reparto', 'venta']
const MOMENTOS = { abierto: 'Reservas abiertas', vehiculo: 'Venta en vehículo', previo: 'Menú sin publicar' }

const leerPerfil = () => { try { return sessionStorage.getItem('talara-perfil') as Perfil | null } catch { return null } }

export default function Intranet() {
  const db = useDB()
  const [perfil, setPerfil] = useState<Perfil | null>(leerPerfil)
  const [mas, setMas] = useState(false)
  const ruta = useLocation().pathname

  const entrar = (p: Perfil | null) => {
    try { if (p) sessionStorage.setItem('talara-perfil', p); else sessionStorage.removeItem('talara-perfil') } catch { /* modo privado */ }
    setPerfil(p)
  }

  if (!perfil) {
    return (
      <main className="ingreso">
        <div className="ingreso-marca"><Logo tipo="sello" alto={180} /></div>
        <h1>Intranet</h1>
        <p className="tenue">En la demo entras con un toque. En la versión final, cada persona tiene su usuario y clave.</p>
        <button className="btn pri grande" onClick={() => entrar('Administrador')}>Entrar como administradora</button>
        <button className="btn sec grande" onClick={() => entrar('Operador')}>Entrar como operador</button>
      </main>
    )
  }

  const visibles = PAGINAS.filter(p => perfil === 'Administrador' || !p.admin)
  const enlace = (p: Pagina, corto = false) => (
    <NavLink key={p.ruta} to={`/equipo${p.ruta ? `/${p.ruta}` : ''}`} end onClick={() => setMas(false)}>
      <Icono n={p.icono} /><span>{(corto && p.corto) || p.nombre}</span>
    </NavLink>
  )

  return (
    <div className="intra">
      <nav className="lateral" aria-label="Secciones">
        <div className="lateral-logo"><Logo alto={40} /></div>
        {visibles.map(p => enlace(p))}
      </nav>
      <div className="intra-cuerpo">
        <header className="intra-cab">
          <div><b>Atención: {fechaLarga(db.fecha)}</b><small><span className={`punto ${db.momento}`} /> {MOMENTOS[db.momento]} · cierre {hora12(db.config.horaCierre)}</small></div>
          <button className="btn sec chico" aria-label={`Salir (${perfil})`} onClick={() => entrar(null)}><Icono n="salir" t={16} /> <span>{perfil}</span></button>
        </header>
        <main>
          <Routes key={ruta}>
            {visibles.map(p => <Route key={p.ruta} path={p.ruta || '/'} element={<p.el />} />)}
            <Route path="*" element={<Navigate to="/equipo" replace />} />
          </Routes>
        </main>
      </div>
      <nav className="inferior" aria-label="Accesos rápidos">
        {visibles.filter(p => EN_BARRA.includes(p.ruta)).map(p => enlace(p, true))}
        <button onClick={() => setMas(true)}><Icono n="ajustes" /><span>Más</span></button>
      </nav>
      {mas && <Hoja titulo="Todas las secciones" onCerrar={() => setMas(false)}><div className="mas-lista">{visibles.map(p => enlace(p))}</div></Hoja>}
    </div>
  )
}
