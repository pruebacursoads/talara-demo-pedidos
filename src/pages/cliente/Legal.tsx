import { useState, type FormEvent } from 'react'
import Marco from './Marco'
import { accion, useDB } from '../../lib/store'
import { hora12 } from '../../lib/fechas'

export function Privacidad() {
  return (
    <Marco volver="/">
      <article className="texto">
        <h1>Política de privacidad</h1>
        <TextoPrivacidad />
      </article>
    </Marco>
  )
}

/** El mismo texto se muestra en su página y en el formulario (sin salir de él ni perder lo escrito). */
export function TextoPrivacidad() {
  const db = useDB()
  return (
    <>
        <p className="nota">Borrador para revisión: la razón social y el RUC están en trámite y falta la conformidad de un asesor legal.</p>
        <h2>Quién es el responsable</h2>
        <p>TALARA! · Razón social: {db.config.razonSocial} · RUC: {db.config.ruc}<br />{db.config.direccion}<br />{db.config.correo}</p>
        <h2>Qué datos pedimos</h2>
        <p>Nombre, celular, edificio de entrega y las indicaciones que escribas. Guardamos en tu navegador un identificador para reconocerte la próxima vez.</p>
        <h2>Para qué los usamos</h2>
        <p>Para preparar y entregar tu pedido, avisarte sobre él y llevar tu cuenta de menús. Las promociones solo si marcas la casilla. No vendemos ni compartimos tus datos.</p>
        <h2>Tus derechos</h2>
        <p>Puedes pedir ver, corregir o borrar tus datos (Ley N.° 29733) escribiéndonos por WhatsApp o en nuestro vehículo.</p>
        <h2>Reservas y anulaciones</h2>
        <p>Las reservas cierran a las {hora12(db.config.horaCierre)} del día de entrega. Hasta esa hora puedes anular sin costo.</p>
    </>
  )
}

const VACIO = { tipo: 'Reclamo' as 'Reclamo' | 'Queja', nombre: '', documento: '', contacto: '', pedido: '', detalle: '', solicita: '' }

export function Reclamos() {
  const [f, setF] = useState(VACIO)
  const [error, setError] = useState('')
  const [codigo, setCodigo] = useState('')
  const campo = (k: keyof typeof VACIO) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) })
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    const r = await accion('registrarReclamo', f)
    if (r.ok) { setCodigo(r.valor); setError('') } else setError(r.error)
  }
  const db = useDB()
  return (
    <Marco volver="/">
      {codigo ? (
        <section className="comprobante">
          <h1>Registrado</h1>
          <p className="codigo">{codigo}</p>
          <p>Guarda este número. Te responderemos en el plazo que fija la norma.</p>
          <button className="btn sec" onClick={() => { setF(VACIO); setCodigo('') }}>Registrar otro</button>
        </section>
      ) : (
        <form className="formulario" onSubmit={enviar} noValidate>
          <h1>Libro de Reclamaciones</h1>
          <p className="nota">Borrador para revisión. Proveedor: TALARA! · Razón social: {db.config.razonSocial} · RUC: {db.config.ruc} · {db.config.direccion}. La razón social y el RUC están en trámite.</p>
          <fieldset>
            <legend>¿Qué quieres registrar?</legend>
            <div className="edificios">
              {(['Reclamo', 'Queja'] as const).map(t => <button type="button" key={t} aria-pressed={f.tipo === t} onClick={() => setF({ ...f, tipo: t })}>{t}</button>)}
            </div>
            <p className="tenue">{f.tipo === 'Reclamo' ? 'Disconformidad con el producto o el servicio.' : 'Malestar respecto a la atención.'}</p>
          </fieldset>
          <label className="campo">Nombre completo<input {...campo('nombre')} autoComplete="name" /></label>
          <label className="campo">DNI o carné de extranjería<input {...campo('documento')} inputMode="numeric" /></label>
          <label className="campo">Celular o correo<input {...campo('contacto')} /></label>
          <label className="campo"><span>N.° de pedido y fecha <span className="tenue">(si los tienes)</span></span><input {...campo('pedido')} placeholder="Ej.: 20, del lunes 4" /></label>
          <label className="campo">Detalle<textarea rows={4} {...campo('detalle')} /></label>
          <label className="campo">¿Qué solicitas?<textarea rows={2} {...campo('solicita')} /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn pri grande">Enviar</button>
        </form>
      )}
    </Marco>
  )
}
