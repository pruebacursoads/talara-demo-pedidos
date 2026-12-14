import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './estilos.css'
import { paletaInicial } from './lib/paleta'

paletaInicial()

// El equipo entra por una dirección corta (/equipo) que la web del cliente no enlaza.
if (location.pathname.replace(/\/+$/, '') === '/equipo') history.replaceState(null, '', '/#/equipo')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
