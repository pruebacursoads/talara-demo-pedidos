// Promociones y premios: el calendario de la «Promoción del mes» (la web muestra sola la vigente)
// y los ganadores del sorteo, a quienes la web reconoce por su celular.
import { useState, type FormEvent } from 'react'
import Desplegable from '../../components/Desplegable'
import { Hoja, Icono, useAviso } from '../../components/ui'
import { ejecutar, useDB } from '../../lib/store'
import { borrarPromocion, guardarPromocion, guardarPremio, promocionVigente, quitarPremio } from '../../lib/reglas'
import { fechaCorta, hoy as hoyLima, iso, mesAnio, siguienteHabil } from '../../lib/fechas'
import type { Premio, Promocion } from '../../lib/types'

type Borrador = Omit<Promocion, 'id'> & { id?: number }
/** La siguiente promoción empieza el mes después de la última programada. */
function siguienteMes(promos: Promocion[], hoy: string): Borrador {
  const ultima = promos.reduce((a, p) => (p.hasta > a ? p.hasta : a), '')
  const desde = ultima >= hoy ? iso(new Date(Number(ultima.slice(0, 4)), Number(ultima.slice(5, 7)), 1)) : `${hoy.slice(0, 7)}-01`
  const hasta = iso(new Date(Number(desde.slice(0, 4)), Number(desde.slice(5, 7)), 0))
  return { titulo: `Promoción de ${mesAnio(desde).split(' ')[0]}`, premio: '', comoParticipar: '', desde, hasta }
}

function Promociones() {
  const db = useDB()
  const aviso = useAviso()
  const [editando, setEditando] = useState<Borrador | null>(null)
  const [error, setError] = useState('')
  const hoy = hoyLima()
  const vigente = promocionVigente(db)
  const estado = (p: Promocion) => (p.hasta < hoy ? ['Terminó', 'anulado'] : p.desde > hoy ? ['Programada', 'en_preparacion'] : ['Vigente', 'entregado'])
  const guardar = (e: FormEvent) => {
    e.preventDefault()
    const r = ejecutar(d => guardarPromocion(d, editando!))
    if (!r.ok) return setError(r.error)
    aviso('Promoción guardada.')
    setEditando(null)
  }
  const abrir = (p: Borrador) => { setError(''); setEditando(p) }
  return (
    <section className="tarjeta">
      <h2>Promoción del mes</h2>
      <label className="interruptor"><input type="checkbox" checked={db.config.promoActiva} onChange={e => ejecutar(d => { d.config.promoActiva = e.target.checked })} /><i />{db.config.promoActiva ? 'Se anuncia en la portada' : 'Apagada: no se muestra'}</label>
      <p className="tenue">Deja programada la promoción de cada mes con su premio y sus fechas: la web muestra sola la que toca cada día. {vigente ? `Hoy se ve «${vigente.titulo}».` : 'Hoy no hay ninguna vigente.'}</p>
      <ul className="premios-lista">
        {db.promociones.map(p => (
          <li key={p.id}>
            <div>
              <b>{p.titulo}</b>
              <small>{fechaCorta(p.desde)} al {fechaCorta(p.hasta)}{p.premio ? ` · ${p.premio}` : ''}</small>
            </div>
            <span className={`chip ${estado(p)[1]}`}>{estado(p)[0]}</span>
            <button type="button" className="btn enlace chico" onClick={() => abrir(p)}>Editar</button>
            <button type="button" className="btn enlace chico" onClick={() => { if (window.confirm(`¿Borrar «${p.titulo}»?`)) ejecutar(d => borrarPromocion(d, p.id)) }}>Borrar</button>
          </li>
        ))}
      </ul>
      {!db.promociones.length && <p className="vacio">No hay promociones programadas.</p>}
      <button type="button" className="btn sec" onClick={() => abrir(siguienteMes(db.promociones, hoy))}><Icono n="mas" /> Programar la siguiente</button>
      {editando && (
        <Hoja titulo={editando.id ? 'Editar promoción' : 'Nueva promoción'} onCerrar={() => setEditando(null)}>
          <form onSubmit={guardar} noValidate>
            <label className="campo">Título<input value={editando.titulo} maxLength={60} onChange={e => setEditando({ ...editando, titulo: e.target.value })} /></label>
            <label className="campo">Premio<input value={editando.premio} maxLength={120} onChange={e => setEditando({ ...editando, premio: e.target.value })} placeholder="Ej.: Una semana de menús gratis" /></label>
            <label className="campo">Cómo participar
              <textarea rows={5} maxLength={600} value={editando.comoParticipar} onChange={e => setEditando({ ...editando, comoParticipar: e.target.value })} />
            </label>
            <div className="rejilla">
              <label className="campo">Desde<input type="date" value={editando.desde} onChange={e => setEditando({ ...editando, desde: e.target.value })} /></label>
              <label className="campo">Hasta<input type="date" value={editando.hasta} min={editando.desde} onChange={e => setEditando({ ...editando, hasta: e.target.value })} /></label>
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn pri grande">Guardar promoción</button>
          </form>
        </Hoja>
      )}
    </section>
  )
}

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
      <h1>Promociones y premios</h1>
      <Promociones />
      <h2 className="cal-dia">Ganadores del sorteo <small>{vigentes.length} {vigentes.length === 1 ? 'premio vigente' : 'premios vigentes'}</small></h2>
      <p className="tenue">Anota a quien ganó. Cuando ponga su celular al reservar, su menú sale gratis: uno por cada día de atención.</p>

      <form className="tarjeta" onSubmit={registrar} noValidate>
        <h2>Registrar ganador</h2>
        <div className="rejilla">
          <label className="campo">Nombre<input value={p.nombre} onChange={e => setP({ ...p, nombre: e.target.value })} /></label>
          <label className="campo">Celular<input inputMode="numeric" value={p.celular} onChange={e => setP({ ...p, celular: e.target.value.replace(/\D/g, '').slice(0, 9) })} placeholder="9 dígitos" /></label>
          <Desplegable titulo="Punto" valor={p.puntoId} onElegir={puntoId => setP({ ...p, puntoId })} opciones={db.puntos.map(x => ({ valor: x.id, texto: x.nombre }))} />
          <label className="campo">Desde el día<input type="date" value={p.desde} onChange={e => setP({ ...p, desde: e.target.value })} /></label>
          <label className="campo">Días de atención<input type="number" min={1} max={60} value={p.dias || ''} onChange={e => setP({ ...p, dias: Math.floor(Number(e.target.value)) })} /></label>
          <label className="campo">Motivo<input value={p.motivo} onChange={e => setP({ ...p, motivo: e.target.value })} maxLength={40} /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn pri">Registrar ganador</button>
      </form>

      <section className="tarjeta">
        <p className="tenue">Vigentes por punto: {db.puntos.map(x => `${x.nombre} ${vigentes.filter(v => v.puntoId === x.id).length}`).join(' · ')}</p>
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
