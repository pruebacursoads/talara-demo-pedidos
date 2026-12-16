import { useState, type FormEvent } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Hoja, Icono, Logo, type IconoNombre } from '../../components/ui'
import { ejecutar, entrarEquipo, faltaEnServidor, salirEquipo, useDB, useEquipo, useModo } from '../../lib/store'
import { fechaLarga, hora12 } from '../../lib/fechas'
import type { Perfil } from '../../lib/types'
import { simular } from '../../lib/reloj'
import { Cocina, Hoy, Pedidos } from './Operacion'
import Venta from './Venta'
import MenuDia from './MenuDia'
import Carta from './Carta'
import Premios from './Premios'
import Monitoreo from './Monitoreo'
import { Clientes, Configuracion, Impresion, Reclamaciones, Reportes } from './Gestion'

type Pagina = { ruta: string; nombre: string; icono: IconoNombre; admin?: boolean; corto?: string; el: () => React.ReactNode }
const PAGINAS: Pagina[] = [
  { ruta: '', nombre: 'Hoy', icono: 'hoy', el: Hoy },
  { ruta: 'menu', nombre: 'Menú del día', corto: 'Menú', icono: 'menu', admin: true, el: MenuDia },
  { ruta: 'carta', nombre: 'Platos y precios', corto: 'Platos', icono: 'carta', admin: true, el: Carta },
  { ruta: 'pedidos', nombre: 'Pedidos', icono: 'lista', el: Pedidos },
  { ruta: 'cocina', nombre: 'Cocina', icono: 'olla', el: Cocina },
  { ruta: 'venta', nombre: 'Venta en vehículo', corto: 'Venta', icono: 'venta', el: Venta },
  { ruta: 'impresion', nombre: 'Impresión', icono: 'impresora', el: Impresion },
  { ruta: 'premios', nombre: 'Sorteos y premios', icono: 'regalo', admin: true, el: Premios },
  { ruta: 'clientes', nombre: 'Clientes', icono: 'personas', admin: true, el: Clientes },
  { ruta: 'reportes', nombre: 'Reportes', icono: 'grafico', admin: true, el: Reportes },
  { ruta: 'reclamos', nombre: 'Reclamaciones', icono: 'libro', admin: true, el: Reclamaciones },
  { ruta: 'monitoreo', nombre: 'Monitoreo', icono: 'pulso', admin: true, el: Monitoreo },
  { ruta: 'configuracion', nombre: 'Configuración', icono: 'ajustes', admin: true, el: Configuracion },
]
// En el celular van a la mano las tareas de cada quien; el resto está en “Más”.
const EN_BARRA: Record<Perfil, string[]> = { Administrador: ['', 'menu', 'carta', 'pedidos'], Operador: ['', 'pedidos', 'impresion', 'venta'] }
const NOMBRE_PERFIL: Record<Perfil, string> = { Administrador: 'Administrador', Operador: 'Operario' }
const MOMENTOS = { abierto: 'Reservas abiertas', vehiculo: 'Venta en el vehículo', previo: 'Menú sin publicar', cerrado: 'Venta del día terminada' }

const leerPerfil = () => { try { return sessionStorage.getItem('talara-perfil') as Perfil | null } catch { return null } }

export default function Intranet() {
  const db = useDB()
  const [perfil, setPerfil] = useState<Perfil | null>(leerPerfil)
  const [mas, setMas] = useState(false)
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const modo = useModo()
  const equipo = useEquipo()
  // Con datos compartidos hay nombres y celulares de verdad: se entra con la clave del equipo.
  const pideClave = modo === 'compartido' && !equipo
  const ruta = useLocation().pathname

  const entrar = (p: Perfil | null) => {
    try { if (p) sessionStorage.setItem('talara-perfil', p); else sessionStorage.removeItem('talara-perfil') } catch { /* modo privado */ }
    setPerfil(p)
  }

  const ingresar = async (p: Perfil) => {
    if (pideClave) {
      if (!clave.trim()) return setError('Escribe la clave del equipo.')
      const fallo = await entrarEquipo(clave.trim())
      if (fallo) return setError(fallo)
      setClave('')
      setError('')
    }
    entrar(p)
  }
  const salir = () => { salirEquipo(); entrar(null) }

  if (!perfil || pideClave || modo === 'buscando') {
    return (
      <main className="ingreso">
        <div className="ingreso-marca"><Logo tipo="sello" alto={180} /></div>
        <h1>Intranet</h1>
        {modo === 'buscando' ? <p className="tenue" role="status">Conectando…</p> : (
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); void ingresar('Administrador') }}>
            {pideClave ? (
              <label className="campo">Clave del equipo
                <input type="password" value={clave} onChange={e => setClave(e.target.value)} autoComplete="current-password" />
              </label>
            ) : <p className="tenue">En la demo entras con un toque. En la versión final, cada persona tiene su usuario y clave.</p>}
            {error && <p className="error" role="alert">{error}</p>}
            {faltaEnServidor() === 'CLAVE_EQUIPO' && <p className="nota">Para compartir los datos falta crear la variable CLAVE_EQUIPO en Vercel.</p>}
            <button type="submit" className="btn pri grande">Entrar como administrador</button>
            <button type="button" className="btn sec grande" onClick={() => void ingresar('Operador')}>Entrar como operario</button>
          </form>
        )}
      </main>
    )
  }

  const visibles = PAGINAS.filter(p => perfil === 'Administrador' || !p.admin)
  // Quién entra se lee de Configuración → Usuarios (el primero con ese perfil).
  const usuario = db.config.usuarios.find(u => u.perfil === perfil)
  const quien = usuario ? usuario.nombre : NOMBRE_PERFIL[perfil]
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
          <div><b>Atención: {fechaLarga(db.fecha)}</b><small><span className={`punto ${db.momento}`} /> {MOMENTOS[db.momento]}{db.momento === 'abierto' ? ` · cierran ${hora12(db.config.horaCierre)}` : ''}{db.simulado ? ' · simulado' : ''}</small>{db.simulado && <button type="button" className="btn enlace chico" onClick={() => ejecutar(d => simular(d, 'auto'))}>Volver a automático</button>}</div>
          <button className="btn sec chico" aria-label={`Salir (${quien})`} onClick={salir}><Icono n="salir" t={16} /> <span>{quien}</span></button>
        </header>
        <main>
          <Routes key={ruta}>
            {visibles.map(p => <Route key={p.ruta} path={p.ruta || '/'} element={<p.el />} />)}
            <Route path="*" element={<Navigate to="/equipo" replace />} />
          </Routes>
        </main>
      </div>
      <nav className="inferior" aria-label="Accesos rápidos">
        {visibles.filter(p => EN_BARRA[perfil].includes(p.ruta)).map(p => enlace(p, true))}
        <button onClick={() => setMas(true)}><Icono n="ajustes" /><span>Más</span></button>
      </nav>
      {mas && <Hoja titulo="Todas las secciones" onCerrar={() => setMas(false)}><div className="mas-lista">{visibles.map(p => enlace(p))}</div></Hoja>}
    </div>
  )
}
