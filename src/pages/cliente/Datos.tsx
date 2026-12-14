import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import Marco from './Marco'
import { TextoPrivacidad } from './Legal'
import { Hoja, Icono } from '../../components/ui'
import { idVisita, Lineas } from './Inicio'
import { ejecutar, useDB, useToken } from '../../lib/store'
import { clienteDelDispositivo, etapaVisita, menuDe, precioComida, premioDe, premioUsado, registrarPedido, tituloMenu, valorPremio, type Comida } from '../../lib/reglas'
import { fechaCorta, fechaLarga, hora12, soles } from '../../lib/fechas'

export default function Datos({ carrito, setCarrito }: { carrito: Comida[]; setCarrito: Dispatch<SetStateAction<Comida[]>> }) {
  const db = useDB()
  const token = useToken()
  const ir = useNavigate()
  const cliente = clienteDelDispositivo(db, token)
  const [nombre, setNombre] = useState(cliente?.nombre ?? '')
  const [celular, setCelular] = useState(cliente?.celular ?? '')
  const [edificioId, setEdificio] = useState(cliente?.edificioId ?? 0)
  const [obs, setObs] = useState('')
  const [acepta, setAcepta] = useState(false)
  const [promos, setPromos] = useState(cliente?.aceptaMarketing ?? false)
  const [premio, setPremio] = useState(true)
  const [error, setError] = useState('')
  const [listo, setListo] = useState('')
  const [leer, setLeer] = useState(false)
  const menu = menuDe(db, db.fecha)

  if (listo) return <Navigate to={`/pedido/${listo}`} replace state={{ nuevo: true }} />
  if (!menu || !carrito.length) return <Navigate to="/" replace />

  const saldo = cliente && db.config.fidelidad ? db.fidelidad.find(f => f.clienteId === cliente.id)?.disponibles ?? 0 : 0
  // Con los 9 dígitos se busca si ese celular ganó un sorteo para el día del menú.
  const regalo = premioDe(db, celular, menu.fecha)
  const usado = !!regalo && premioUsado(db, regalo.id, menu.fecha)
  const proximo = regalo ? undefined : db.premios.find(p => p.celular === celular && p.desde > menu.fecha)
  const premiables = carrito.map(c => db.formulas.find(f => f.id === c.formulaId)).filter(f => f?.premia)
  const descuentoRegalo = regalo && !usado && premiables[0] ? Math.min(premiables[0].precio, valorPremio(db)) : 0
  // El menú gratis por fidelidad va en la siguiente comida que cuente para el premio.
  const gratis = premiables[descuentoRegalo ? 1 : 0]?.precio ?? 0
  const usaPremio = premio && saldo > 0 && gratis > 0 && celular === cliente?.celular
  const total = carrito.reduce((s, c) => s + precioComida(db, c), 0) - descuentoRegalo - (usaPremio ? gratis : 0)
  const edificio = db.edificios.find(e => e.id === edificioId)
  const empezo = () => { if (idVisita()) ejecutar(d => etapaVisita(d, idVisita(), 'inicio_datos')) }

  const confirmar = (e: FormEvent) => {
    e.preventDefault()
    if (!edificio) return setError('Elige tu edificio.')
    if (!acepta) return setError('Para reservar necesitamos que aceptes la política de privacidad.')
    const r = ejecutar(d => registrarPedido(d, {
      origen: 'web', comidas: carrito, edificioId, puntoId: edificio.puntoId, nombre, celular,
      observaciones: obs, dispositivo: token, usarPremio: usaPremio, aceptaMarketing: promos,
    }))
    if (!r.ok) return setError(r.error)
    if (idVisita()) ejecutar(d => etapaVisita(d, idVisita(), 'confirmo'))
    setListo(r.valor.codigo)
    setCarrito([])
    ir(`/pedido/${r.valor.codigo}`, { replace: true, state: { nuevo: true } })
  }

  return (
    <Marco volver="/">
      <form className="formulario" onSubmit={confirmar} noValidate>
        <h1>Último paso</h1>
        <fieldset>
          <legend>¿Dónde te lo dejamos?</legend>
          {db.puntos.map(p => (
            <div key={p.id} className="grupo-punto">
              <small>{p.nombre} · llega a la {hora12(p.hora)}</small>
              <div className="edificios">
                {db.edificios.filter(x => x.puntoId === p.id && x.activo).map(x => (
                  <button type="button" key={x.id} aria-pressed={edificioId === x.id} onClick={() => { setEdificio(x.id); empezo() }}>{x.nombre}</button>
                ))}
              </div>
            </div>
          ))}
        </fieldset>
        <fieldset>
          <legend>Tus datos</legend>
          <label className="campo">Nombre
            <input value={nombre} onChange={e => setNombre(e.target.value)} onBlur={empezo} autoComplete="name" placeholder="Como te llaman en la oficina" />
          </label>
          <label className="campo">Celular
            <input value={celular} onChange={e => setCelular(e.target.value.replace(/\D/g, '').slice(0, 9))} inputMode="numeric" autoComplete="tel-national" placeholder="9 dígitos" />
          </label>
          <label className="campo"><span>¿Alguna indicación? <span className="tenue">(opcional)</span></span>
            <input value={obs} onChange={e => setObs(e.target.value)} maxLength={200} placeholder="Ej.: sin ají" />
          </label>
        </fieldset>
        <fieldset>
          <legend>{tituloMenu(db, menu.fecha)} <small className="tenue">{fechaLarga(menu.fecha)}</small></legend>
          <Lineas carrito={carrito} setCarrito={setCarrito} />
          {regalo && (
            <p className="premio-aviso" role="status">
              <Icono n="regalo" t={24} />
              <span>{usado ? 'Ya usaste tu menú gratis de este día.' : descuentoRegalo
                ? `¡Este número tiene premio! Un menú gratis al día hasta el ${fechaCorta(regalo.hasta)}. Se descuentan ${soles(descuentoRegalo)}.`
                : 'Este número tiene premio: agrega un menú completo para usarlo.'}</span>
            </p>
          )}
          {proximo && <p className="nota">Este número tiene un premio que empieza el {fechaLarga(proximo.desde)}.</p>}
          {saldo > 0 && gratis > 0 && (
            <label className="casilla-linea premio"><input type="checkbox" checked={premio} onChange={e => setPremio(e.target.checked)} /> Usar mi menú gratis (− {soles(gratis)})</label>
          )}
          <div className="total"><span>Total a pagar al recibir</span><b>{soles(total)}</b></div>
        </fieldset>
        <label className="casilla-linea"><input type="checkbox" checked={acepta} onChange={e => setAcepta(e.target.checked)} />
          <span>Acepto la política de privacidad.</span>
        </label>
        <button type="button" className="btn enlace chico leer" onClick={() => setLeer(true)}>Leer la política de privacidad</button>
        <label className="casilla-linea"><input type="checkbox" checked={promos} onChange={e => setPromos(e.target.checked)} />
          <span>Quiero enterarme de promociones <span className="tenue">(opcional)</span></span>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn pri grande" type="submit">Confirmar pedido · {soles(total)}</button>
      </form>
      {leer && <Hoja titulo="Política de privacidad" onCerrar={() => setLeer(false)}><TextoPrivacidad /></Hoja>}
    </Marco>
  )
}
