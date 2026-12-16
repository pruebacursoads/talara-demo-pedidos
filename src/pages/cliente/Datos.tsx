import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import Marco from './Marco'
import { TextoPrivacidad } from './Legal'
import Desplegable from '../../components/Desplegable'
import { Hoja, Icono } from '../../components/ui'
import { Lineas, marcarEtapa } from './Inicio'
import { accion, fijarCelular, useDB, useModo, useToken } from '../../lib/store'
import { clienteDelDispositivo, menuDe, precioComida, premioDe, premioUsado, tituloMenu, valorPremio, type Comida } from '../../lib/reglas'
import { aLas, fechaCorta, fechaLarga, soles } from '../../lib/fechas'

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
  const [pago, setPago] = useState('')
  const [error, setError] = useState('')
  const [listo, setListo] = useState('')
  const [leer, setLeer] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const compartido = useModo() === 'compartido'
  const menu = menuDe(db, db.fecha)
  // En la demo compartida el servidor solo cuenta los premios del celular que se está escribiendo.
  useEffect(() => { fijarCelular(celular.length === 9 ? celular : '') }, [celular])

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
  // Si el negocio cambió la lista mientras tanto, se vuelve a la primera forma.
  const formas = db.config.formasPago
  const pagoSel = formas.includes(pago) ? pago : formas[0] ?? ''
  const empezo = () => marcarEtapa('inicio_datos')

  const confirmar = async (e: FormEvent) => {
    e.preventDefault()
    if (!edificio) return setError('Elige tu edificio.')
    if (!acepta) return setError('Para reservar necesitamos que aceptes la política de privacidad.')
    if (enviando) return
    setEnviando(true)
    const r = await accion('registrarPedido', {
      origen: 'web', comidas: carrito, edificioId, puntoId: edificio.puntoId, nombre, celular,
      observaciones: obs, dispositivo: token, usarPremio: usaPremio, aceptaMarketing: promos, pago: pagoSel,
    })
    setEnviando(false)
    if (!r.ok) return setError(r.error)
    marcarEtapa('confirmo')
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
          <Desplegable titulo="Tu edificio" encabezado="¿En qué edificio estás?" vacio="Toca para elegir tu edificio" valor={edificioId || undefined}
            opciones={db.puntos.flatMap(p => db.edificios.filter(x => x.puntoId === p.id && x.activo)
              .map(x => ({ valor: x.id, texto: x.nombre, grupo: `${p.nombre} · llega ${aLas(p.hora)}` })))}
            onElegir={id => { setEdificio(id); setError(''); empezo() }} />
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
          {formas.length > 0 && (
            <Desplegable titulo="¿Cómo vas a pagar al recibir?" encabezado="¿Cómo vas a pagar?" valor={pagoSel} onElegir={setPago}
              opciones={formas.map(f => ({ valor: f, texto: f }))} />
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
        {compartido && <p className="nota">Es una demostración: el equipo de TALARA verá estos datos. Puedes usar un celular inventado.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn pri grande" type="submit" disabled={enviando}>{enviando ? 'Enviando…' : `Confirmar pedido · ${soles(total)}`}</button>
      </form>
      {leer && <Hoja titulo="Política de privacidad" onCerrar={() => setLeer(false)}><TextoPrivacidad /></Hoja>}
    </Marco>
  )
}
