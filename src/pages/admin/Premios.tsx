// Sorteos y premios: la administradora anota a quien ganó; la web lo reconoce por su celular.
import { useState, type FormEvent } from 'react'
import { useAviso } from '../../components/ui'
import { ejecutar, useDB } from '../../lib/store'
import { guardarPremio, quitarPremio } from '../../lib/reglas'
import { fechaCorta, siguienteHabil } from '../../lib/fechas'
import type { Premio } from '../../lib/types'

export default function Premios() {
  const db = useDB()
  const aviso = useAviso()
  const [p, setP] = useState({ nombre: '', celular: '', puntoId: db.puntos[0].id, desde: db.fecha, dias: 5, motivo: 'Sorteo del mes' })
  const [error, setError] = useState('')

  const registrar = (e: FormEvent) => {
    e.preventDefault()
    const r = ejecutar(d => guardarPremio(d, p))
    if (!r.ok) return setError(r.error)
    setError('')
    aviso(`${p.nombre.trim()} ya tiene su premio.`)
    // Se conservan punto, fechas y motivo para anotar rápido al siguiente ganador.
    setP({ ...p, nombre: '', celular: '' })
  }

  const usados = (x: Premio) => new Set(db.tickets.filter(t => t.premioId === x.id && !t.anulado).map(t => t.fecha)).size
  const dias = (x: Premio) => {
    let n = 1
    for (let d = x.desde; d < x.hasta; d = siguienteHabil(d)) n++
    return n
  }
  const estado = (x: Premio) => (x.hasta < db.fecha ? ['Terminado', 'anulado'] : x.desde > db.fecha ? ['Por empezar', 'en_preparacion'] : ['Activo', 'entregado'])
  const vigentes = db.premios.filter(x => x.hasta >= db.fecha)

  return (
    <>
      <h1>Sorteos y premios <small>{vigentes.length} {vigentes.length === 1 ? 'vigente' : 'vigentes'}</small></h1>
      <p className="tenue">Anota a quien ganó. Cuando ponga su celular al reservar, su menú sale gratis: uno por cada día de atención.</p>

      <form className="tarjeta" onSubmit={registrar} noValidate>
        <h2>Registrar ganador</h2>
        <div className="rejilla">
          <label className="campo">Nombre<input value={p.nombre} onChange={e => setP({ ...p, nombre: e.target.value })} /></label>
          <label className="campo">Celular<input inputMode="numeric" value={p.celular} onChange={e => setP({ ...p, celular: e.target.value.replace(/\D/g, '').slice(0, 9) })} placeholder="9 dígitos" /></label>
          <label className="campo">Punto
            <select value={p.puntoId} onChange={e => setP({ ...p, puntoId: Number(e.target.value) })}>{db.puntos.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
          </label>
          <label className="campo">Desde el día<input type="date" value={p.desde} onChange={e => setP({ ...p, desde: e.target.value })} /></label>
          <label className="campo">Días de atención<input type="number" min={1} max={60} value={p.dias || ''} onChange={e => setP({ ...p, dias: Math.floor(Number(e.target.value)) })} /></label>
          <label className="campo">Motivo<input value={p.motivo} onChange={e => setP({ ...p, motivo: e.target.value })} maxLength={40} /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn pri">Registrar ganador</button>
      </form>

      <section className="tarjeta">
        <div className="cuentas">
          {db.puntos.map(x => <span key={x.id} className="chip reservado">{x.nombre}: {vigentes.filter(v => v.puntoId === x.id).length}</span>)}
        </div>
        {!db.premios.length && <p className="vacio">Todavía no hay ganadores.</p>}
        <ul className="premios-lista">
          {db.premios.map(x => (
            <li key={x.id}>
              <div>
                <b>{x.nombre}</b>
                <small>{x.celular} · {db.puntos.find(y => y.id === x.puntoId)?.nombre}</small>
                <small>{x.motivo}: {fechaCorta(x.desde)} al {fechaCorta(x.hasta)} · usó {usados(x)} de {dias(x)}</small>
              </div>
              <span className={`chip ${estado(x)[1]}`}>{estado(x)[0]}</span>
              <button type="button" className="btn enlace chico" onClick={() => { if (window.confirm(`¿Quitar el premio de ${x.nombre}?`)) ejecutar(d => quitarPremio(d, x.id)) }}>Quitar</button>
            </li>
          ))}
        </ul>
      </section>

      <p className="nota">Cuidado: el premio se reconoce por el celular. Por eso es uno por día y el ticket sale con el nombre de quien ganó, para que el repartidor lo confirme al entregar.</p>
    </>
  )
}
