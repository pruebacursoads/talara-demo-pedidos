import { useEffect, useState } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Avisos } from './components/ui'
import { BarraDemo } from './components/BarraDemo'
import type { Comida } from './lib/reglas'
import Inicio from './pages/cliente/Inicio'
import Datos from './pages/cliente/Datos'
import Pedido from './pages/cliente/Pedido'
import { Privacidad, Reclamos } from './pages/cliente/Legal'
import Intranet from './pages/admin/Intranet'

function Rutas() {
  const [carrito, setCarrito] = useState<Comida[]>([])
  const ruta = useLocation().pathname
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [ruta])
  return (
    <>
      <BarraDemo />
      <Routes key={ruta.startsWith('/intranet') ? 'intranet' : 'web'}>
        <Route path="/" element={<Inicio carrito={carrito} setCarrito={setCarrito} />} />
        <Route path="/datos" element={<Datos carrito={carrito} setCarrito={setCarrito} />} />
        <Route path="/pedido/:codigo" element={<Pedido />} />
        <Route path="/privacidad" element={<Privacidad />} />
        <Route path="/libro-de-reclamaciones" element={<Reclamos />} />
        <Route path="/intranet/*" element={<Intranet />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}

export default function App() {
  return (
    <HashRouter>
      <Avisos>
        <Rutas />
      </Avisos>
    </HashRouter>
  )
}
