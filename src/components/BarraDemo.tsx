// Controles que solo existen en la demo: paleta, momento del día y tipo de cliente.
// Se muestran solo en el acceso del equipo: la web del cliente se ve tal como quedará.
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ejecutar, esFrecuente, ponerToken, reiniciarDemo, TOKEN_FRECUENTE, useDB, useEquipo, useModo, useToken } from '../lib/store'
import type { Momento } from '../lib/types'
import { simular } from '../lib/reloj'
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
    // Borra TODO (también los menús programados): en la demo compartida se pide escribir una palabra para confirmar.
    const programados = db.menus.filter(m => m.fecha > db.fecha).length
    const aviso = `Se borran los pedidos, los platos, los menús${programados ? ` (${programados} programados)` : ''} y todos los cambios${compartido ? ' de todos los equipos' : ''}. No se puede deshacer.`
    if (compartido ? window.prompt(`${aviso}\n\nEscribe REINICIAR para confirmar.`)?.trim().toUpperCase() !== 'REINICIAR' : !window.confirm(`${aviso} ¿Seguimos?`)) return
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
              {PALETAS.map(p => <option key={p.id} value={p.id}>{p.nombre}{p.id === 'aji' ? ' (recomendada)' : ''}</option>)}
            </select>
          </label>
          <label title="Solo para ver la web en otro momento del día. Vuelve a «Automático» para seguir la hora real.">Momento del día
            <select value={db.simulado ? db.momento : 'auto'} onChange={e => ejecutar(d => simular(d, e.target.value as Momento | 'auto'))}>
              <option value="auto">Automático (según la hora)</option>
              <option value="abierto">Simular: reservas abiertas</option>
              <option value="vehiculo">Simular: venta en el vehículo</option>
              <option value="cerrado">Simular: venta terminada</option>
              <option value="previo">Simular: sin menú publicado</option>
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
