// Monitoreo de la base de datos y del servidor. En la demo no hay servidor: las cifras son de ejemplo.
const MEDIDAS = [
  { nombre: 'Procesador', valor: 23, unidad: '%', ojo: 70, mal: 85, tope: 100, accion: 'Si llega a crítico en la hora de pedidos, subir el plan del servidor.' },
  { nombre: 'Memoria', valor: 61, unidad: '%', ojo: 75, mal: 90, tope: 100, accion: 'Si queda en atención varios días, revisar qué programa la ocupa.' },
  { nombre: 'Disco', valor: 74, unidad: '%', ojo: 70, mal: 85, tope: 100, accion: 'Borrar respaldos antiguos o ampliar el disco antes de que llegue a crítico.' },
  { nombre: 'Respuesta de la base de datos', valor: 18, unidad: 'ms', ojo: 200, mal: 500, tope: 600, accion: 'Si las consultas se vuelven lentas, revisar índices y consultas.' },
]
const nivel = (m: (typeof MEDIDAS)[number]) =>
  m.valor >= m.mal ? { barra: 'mal', chip: 'anulado', texto: 'Crítico' } : m.valor >= m.ojo ? { barra: 'ojo', chip: 'en_preparacion', texto: 'Atención' } : { barra: '', chip: 'entregado', texto: 'Bien' }

export default function Monitoreo() {
  const avisos = MEDIDAS.filter(m => m.valor >= m.ojo)
  return (
    <>
      <h1>Monitoreo <small>{avisos.length} {avisos.length === 1 ? 'aviso' : 'avisos'}</small></h1>
      <p className="nota">Datos de ejemplo: la demo no tiene servidor. En la versión final se miden solos y el aviso llega al equipo antes de que afecte a los pedidos.</p>
      {avisos.map(m => <p className="error" key={m.nombre}>{m.nombre} en {m.valor} {m.unidad}. {m.accion}</p>)}
      <div className="medidores">
        {MEDIDAS.map(m => (
          <section className="tarjeta" key={m.nombre}>
            <header><h2>{m.nombre}</h2><span className={`chip ${nivel(m).chip}`}>{nivel(m).texto}</span></header>
            <strong>{m.valor} {m.unidad}</strong>
            <span className="medidor"><em className={nivel(m).barra} style={{ width: `${Math.min(100, (m.valor / m.tope) * 100)}%` }} /></span>
            <p className="tenue">Atención desde {m.ojo} {m.unidad} y crítico desde {m.mal} {m.unidad}. {m.accion}</p>
          </section>
        ))}
      </div>
      <section className="tarjeta">
        <h2>Revisiones de rutina</h2>
        <ul className="premios-lista">
          <li><div><b>Copia de seguridad</b><small>Todos los días a las 2:00 a. m. Se prueba restaurarla una vez al mes.</small></div><span className="chip entregado">Al día</span></li>
          <li><div><b>Consultas lentas</b><small>Se anotan las que tardan más de 200 ms para mejorarlas.</small></div><span className="chip entregado">0 hoy</span></li>
          <li><div><b>La web responde</b><small>Se comprueba cada 5 minutos desde fuera del servidor.</small></div><span className="chip entregado">En línea</span></li>
        </ul>
      </section>
    </>
  )
}
