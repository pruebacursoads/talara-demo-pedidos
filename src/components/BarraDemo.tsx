// Controles que solo existen en la demo: paleta, momento del día y tipo de cliente.
// Se muestran solo en el acceso del equipo: la web del cliente se ve tal como quedará.
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ejecutar, esFrecuente, ponerToken, reiniciarDemo, TOKEN_FRECUENTE, useDB, useEquipo, useModo, useToken } from '../lib/store'
import type { Momento } from '../lib/types'
import { cambiarMomento } from '../lib/reglas'
import { PALETAS, ponerPaleta, usePaleta } from '../lib/paleta'

export function BarraDemo() {
  const db = useDB()
  const token = useToken()
  const paleta = usePaleta()
  const ruta = useLocation().pathname
  const ir = useNavigate()
  const [abierta, setAbierta] = useState(false)
  const compartido = useModo() === 'compartido'
  const equipo = useEquipo()
  // En la demo compartida los controles cambian lo que ven todos: solo con la clave del equipo.
  if (!ruta.startsWith('/equipo') || (compartido && !equipo)) return null
  const reiniciar = () => {
    if (compartido && !window.confirm('Se borran los pedidos y cambios de todos los equipos. ¿Seguimos?')) return
    reiniciarDemo()
    ir('/equipo')
  }
  return (
    <aside className="demo" aria-label="Controles de la demo">
      <div className="demo-fila">
        <strong>DEMO</strong>
        <span className="demo-nota">{compartido ? 'Datos de prueba, compartidos entre todos los equipos' : 'Datos de ejemplo, guardados solo en este navegador'}</span>
        <a href="#/" target="_blank" rel="noopener">Ver web del cliente</a>
        <button aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>{abierta ? 'Ocultar opciones' : 'Opciones'}</button>
      </div>
      {abierta && (
        <div className="demo-fila demo-mas">
          <label>Paleta
            <select value={paleta} onChange={e => ponerPaleta(e.target.value)}>
              {PALETAS.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </label>
          <label>Momento del día
            <select value={db.momento} onChange={e => ejecutar(d => cambiarMomento(d, e.target.value as Momento))}>
              <option value="abierto">Reservas abiertas</option>
              <option value="vehiculo">Venta en el vehículo (11 a 2)</option>
              <option value="previo">Antes de publicar el menú</option>
            </select>
          </label>
          <label>Cliente
            <select value={esFrecuente(token) ? 'f' : 'n'} onChange={e => ponerToken(e.target.value === 'f' ? TOKEN_FRECUENTE : crypto.randomUUID())}>
              <option value="n">Este navegador</option>
              <option value="f">Cliente frecuente (Ana)</option>
            </select>
          </label>
          <button onClick={reiniciar}>Reiniciar datos</button>
        </div>
      )}
    </aside>
  )
}
