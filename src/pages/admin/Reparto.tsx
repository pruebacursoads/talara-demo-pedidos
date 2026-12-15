// Reparto: un toque avisa a todos los clientes de un punto o de un edificio. Con la ubicación activada,
// la llegada se marca sola al acercarse (solo mientras esta pantalla está abierta).
import { useEffect, useState } from 'react'
import Desplegable from '../../components/Desplegable'
import { Icono, useAviso } from '../../components/ui'
import { ejecutar, useDB } from '../../lib/store'
import { avanzar, llegarAlEdificio, metros, ORDEN, salirAlPunto } from '../../lib/reglas'
import { hora12, soles } from '../../lib/fechas'
import { resumenPedido } from './Operacion'
import type { Pedido } from '../../lib/types'

const RADIO = 80 // metros
const guardado = () => { try { return localStorage.getItem('talara-gps') === '1' } catch { return false } }
const clientes = (n: number) => `${n} ${n === 1 ? 'cliente' : 'clientes'}`

export default function Reparto() {
  const db = useDB()
  const aviso = useAviso()
  const [confirmar, setConfirmar] = useState(0)
  const [gps, setGps] = useState(guardado)
  const [estadoGps, setEstadoGps] = useState('')
  const [ver, setVer] = useState(0) // punto que se está repartiendo; 0 = todos
  const pedidos = db.pedidos.filter(p => p.fecha === db.fecha && p.origen === 'web' && p.estado !== 'anulado')
  const hechos = pedidos.filter(p => p.estado === 'entregado').length
  const conUbicacion = db.edificios.filter(e => e.lat !== undefined).length
  const faltaAvisar = (p: Pedido, antes: 'en_camino' | 'en_puerta') => ORDEN.indexOf(p.estado) < ORDEN.indexOf(antes)
  // Solo se abre el primer edificio que falta: con muchos edificios la lista sigue siendo corta.
  const abrir = db.puntos.filter(p => !ver || p.id === ver).flatMap(p => db.edificios.filter(e => e.puntoId === p.id))
    .find(e => pedidos.some(p => p.edificioId === e.id && p.estado !== 'entregado'))?.id

  useEffect(() => {
    if (!gps || !navigator.geolocation) return
    // Que el celular no apague la pantalla mientras se reparte.
    const bloqueo = navigator.wakeLock?.request('screen').catch(() => null)
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const aqui = { lat: coords.latitude, lng: coords.longitude }
        setEstadoGps('Ubicación activa: al llegar a un edificio se avisa solo.')
        // Se marca llegada solo si ese edificio ya tiene pedidos que salieron a reparto.
        const r = ejecutar(d => d.edificios
          .filter(e => e.lat !== undefined && metros(aqui, { lat: e.lat, lng: e.lng! }) <= RADIO)
          .filter(e => d.pedidos.some(p => p.fecha === d.fecha && p.edificioId === e.id && p.estado === 'en_camino'))
          .map(e => ({ nombre: e.nombre, n: llegarAlEdificio(d, e.id) })))
        if (r.ok) for (const x of r.valor) aviso(`Llegaste a ${x.nombre}: avisamos a ${clientes(x.n)}.`)
      },
      () => setEstadoGps('No hay permiso de ubicación. Usa el botón “Llegué”.'),
      { enableHighAccuracy: true, maximumAge: 5000 },
    )
    return () => {
      navigator.geolocation.clearWatch(id)
      void bloqueo?.then(b => b?.release())
    }
  }, [gps, aviso])

  const alternarGps = () => {
    try { localStorage.setItem('talara-gps', gps ? '0' : '1') } catch { /* modo privado */ }
    setEstadoGps('')
    setGps(!gps)
  }

  return (
    <>
      <div className="titulo-fila"><h1>Reparto</h1><button className="btn sec no-imprimir" onClick={() => window.print()}><Icono n="impresora" /> Imprimir hoja</button></div>
      <div className="avance"><i style={{ width: `${pedidos.length ? (hechos / pedidos.length) * 100 : 0}%` }} /></div>
      <p className="tenue">{hechos} de {pedidos.length} entregados</p>

      <details className="tarjeta plegable no-imprimir">
        <summary><h2>Cómo se entera el cliente</h2></summary>
        <ol className="flujo">
          <li><b>Reservado</b><span>Solo, al confirmar en la web</span></li>
          <li><b>En cocina</b><span>Solo, al cerrar las reservas</span></li>
          <li><b>En camino</b><span>1 toque por punto: “Salir”</span></li>
          <li><b>Llegó</b><span>1 toque por edificio, o solo con la ubicación</span></li>
          <li><b>Entregado</b><span>1 toque al cobrar</span></li>
        </ol>
      </details>

      <div className="gps no-imprimir">
        <label className="interruptor"><input type="checkbox" checked={gps} onChange={alternarGps} /><i />Avisar solo al llegar (usa la ubicación)</label>
        <p className="tenue">{!gps ? 'Apagado. Cada llegada se marca con un toque.' : !navigator.geolocation ? 'Este equipo no comparte ubicación.' : estadoGps || 'Buscando tu ubicación…'}{gps && !conUbicacion ? ' Primero guarda la ubicación de cada edificio en Configuración.' : ''}</p>
      </div>

      <div className="no-imprimir">
        <Desplegable titulo="Punto de entrega" valor={ver} onElegir={setVer}
          opciones={[{ valor: 0, texto: 'Todos los puntos', lado: `${pedidos.length}` },
            ...db.puntos.map(p => ({ valor: p.id, texto: p.nombre, nota: hora12(p.hora), lado: `${pedidos.filter(x => x.puntoId === p.id).length}` }))]} />
      </div>

      {db.puntos.filter(p => !ver || p.id === ver).map(punto => {
        const delPunto = pedidos.filter(p => p.puntoId === punto.id)
        const porSalir = delPunto.filter(p => faltaAvisar(p, 'en_camino')).length
        return (
          <section key={punto.id}>
            <div className="ruta-cab">
              <h2>{punto.nombre} <small>{hora12(punto.hora)}</small></h2>
              <button className="btn pri no-imprimir" disabled={!porSalir} onClick={() => {
                const r = ejecutar(d => salirAlPunto(d, punto.id))
                aviso(r.ok ? `En camino a ${punto.nombre}: avisamos a ${clientes(r.valor)}.` : r.error, r.ok ? 'ok' : 'mal')
              }}><Icono n="reparto" /> {porSalir ? `Salir hacia aquí · ${porSalir}` : delPunto.length ? 'Ya salió' : 'Sin pedidos'}</button>
            </div>
            {db.edificios.filter(e => e.puntoId === punto.id).map(e => {
              const lista = delPunto.filter(p => p.edificioId === e.id)
              if (!lista.length) return null
              const pendientes = lista.filter(p => p.estado !== 'entregado').length
              const porLlegar = lista.filter(p => faltaAvisar(p, 'en_puerta')).length
              return (
                <details key={e.id} className="tarjeta edificio plegable" open={e.id === abrir}>
                  <summary>
                    <h3>{e.nombre} <small>{lista.length} {lista.length === 1 ? 'pedido' : 'pedidos'} · {soles(lista.reduce((s, p) => s + p.total, 0))}{pendientes ? '' : ' · listo'}</small></h3>
                  </summary>
                  {porLlegar > 0 && (
                    <button className="btn sec llegue no-imprimir" onClick={() => {
                      const r = ejecutar(d => llegarAlEdificio(d, e.id))
                      aviso(r.ok ? `Llegada a ${e.nombre}: avisamos a ${clientes(r.valor)}.` : r.error, r.ok ? 'ok' : 'mal')
                    }}><Icono n="campana" /> Llegué · avisar a {clientes(porLlegar)}</button>
                  )}
                  {lista.map(p => (
                    <div key={p.id} className={`entrega ${p.estado}`}>
                      <span className="f-codigo">{p.codigo}</span>
                      <span className="f-quien"><b>{p.nombre}</b><small>{resumenPedido(db, p)}</small></span>
                      <a className="ico" href={`tel:${p.celular}`} aria-label={`Llamar a ${p.nombre}`}><Icono n="tel" /></a>
                      <b className="f-total">{soles(p.total)}</b>
                      {p.estado === 'entregado' ? <span className="chip entregado"><Icono n="check" t={14} /> Entregado</span> : (
                        <button className={`btn chico no-imprimir ${confirmar === p.id ? 'pri' : 'sec'}`} onClick={() => {
                          if (confirmar !== p.id) return setConfirmar(p.id)
                          const r = ejecutar(d => avanzar(d, p.id, 'entregado'))
                          aviso(r.ok ? `${p.codigo} entregado.` : r.error, r.ok ? 'ok' : 'mal')
                          setConfirmar(0)
                        }}>{confirmar === p.id ? `Sí, cobré ${soles(p.total)}` : 'Entregar'}</button>
                      )}                    </div>
                  ))}
                </details>
              )
            })}
          </section>
        )
      })}
    </>
  )
}
