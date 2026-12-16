// Venta en el vehículo: lo que sobró sin vender. Se ve cuántos menús quedan, se elige la forma de pedir y los platos
// (avanza solo), se indica la cantidad y se cobra: cada menú sale como su ticket y el stock se descuenta solo.
import { useState } from 'react'
import Desplegable from '../../components/Desplegable'
import Foto from '../../components/Foto'
import { Icono, useAviso } from '../../components/ui'
import { ejecutar, useDB } from '../../lib/store'
import {
  categoriaDe, completa, disponible, formulasDelMenu, idsComida, menuDe, nombresComida, numeroPedido, pendientesDeVenta, platosDeMenu, platosDeParte, precioComida, registrarPedido,
  type Comida,
} from '../../lib/reglas'
import { cuando, hora12, soles } from '../../lib/fechas'
import { simple } from '../../lib/texto'

export default function Venta() {
  const db = useDB()
  const aviso = useAviso()
  const [punto, setPunto] = useState(db.puntos[0].id)
  const [formulaId, setFormula] = useState(0)
  const [platos, setPlatos] = useState<number[]>([])
  const [agregados, setAgregados] = useState<number[]>([])
  const [paso, setPaso] = useState(0)
  const [venta, setVenta] = useState<Comida[]>([])
  const [cantidad, setCantidad] = useState(1)
  const [busca, setBusca] = useState('')
  const menu = menuDe(db, db.fecha)
  if (!menu) return <><h1>Venta en vehículo</h1><p className="vacio">Aún no hay menú publicado.</p></>

  const formas = formulasDelMenu(db, menu.id)
  const forma = formas.find(f => f.id === formulaId) ?? formas[0]
  const actual: Comida = { formulaId: forma?.id ?? 0, platos: forma?.partes.map((_, i) => platos[i] ?? 0) ?? [], agregados: forma?.agregados ? agregados : [] }
  const empezada = idsComida(actual).length > 0
  const lista = !!forma && completa(db, actual)
  // Lo que ya está en la venta se descuenta; la comida que se está armando se multiplica por la cantidad.
  const enVenta = venta.flatMap(idsComida)
  const libre = (id: number) => disponible(db.menuPlatos.find(m => m.id === id)!) - enVenta.filter(x => x === id).length
  const uso = idsComida(actual)
  const quedan = (id: number) => libre(id) - uso.filter(x => x === id).length
  const tope = lista ? Math.max(1, Math.min(...[...new Set(uso)].map(id => Math.floor(libre(id) / uso.filter(x => x === id).length)))) : 1
  const n = Math.min(cantidad, tope)
  const copias = lista ? Array.from({ length: n }, () => actual) : []
  const todas = [...venta, ...copias]
  const total = todas.reduce((s, c) => s + precioComida(db, c), 0)
  const pendientes = pendientesDeVenta(db, menu.id)
  const agrupadas = [...venta.reduce((m, c) => m.set(nombresComida(db, c), (m.get(nombresComida(db, c)) ?? 0) + 1), new Map<string, number>())]
  const extras = platosDeMenu(db, menu.id).filter(x => categoriaDe(db, x.plato.categoriaId)?.agregado)
  // El último "paso" son los agregados.
  const enExtras = !!forma && paso >= forma.partes.length
  const opciones = !forma ? [] : enExtras ? extras : platosDeParte(db, menu.id, forma.partes[paso])
  const visibles = opciones.filter(x => simple(x.plato.nombre).includes(simple(busca.trim())))

  const limpiar = () => { setPlatos([]); setAgregados([]); setPaso(0); setBusca(''); setCantidad(1) }
  const tocar = (mpId: number) => {
    if (enExtras) return setAgregados(a => [...a, mpId])
    const nuevos = actual.platos.map((x, i) => (i === paso ? (x === mpId ? 0 : mpId) : x))
    setPlatos(nuevos)
    setBusca('')
    const siguiente = nuevos.findIndex(x => !x)
    if (nuevos[paso] && siguiente >= 0) setPaso(siguiente)
  }
  const cobrar = () => {
    const r = ejecutar(d => registrarPedido(d, { origen: 'vehiculo', comidas: todas, puntoId: punto, nombre: 'Venta en vehículo' }))
    if (!r.ok) return aviso(r.error, 'mal')
    aviso(`Venta ${numeroPedido(r.valor)} registrada: ${todas.length} ${todas.length === 1 ? 'menú' : 'menús'}, ${soles(total)}. El stock ya se descontó.`)
    setVenta([])
    limpiar()
  }

  return (
    <>
      <h1>Venta en vehículo</h1>
      <p className="tenue">{db.momento === 'vehiculo' ? 'Es lo que sobró sin vender. Elige el menú, toca los platos, indica la cantidad y cobra: el stock se descuenta al instante.' : `La venta en vehículo empieza ${cuando(db.fecha)} a las ${hora12(db.config.horaCierre)} y va hasta las ${hora12(db.config.vehiculoHasta)} Puedes probarla igual.`}</p>
      <section className="tarjeta pendientes" aria-label="Menús pendientes de venta">
        <h2>Menús pendientes de venta</h2>
        <p className="tenue">Los platos se comparten: al vender un menú bajan también los demás. Toca uno para venderlo.</p>
        <ul>
          {pendientes.map(({ formula, n: quedanN }) => (
            <li key={formula.id}>
              <button type="button" disabled={quedanN <= 0 || !formas.some(f => f.id === formula.id)} aria-pressed={forma?.id === formula.id}
                onClick={() => { setFormula(formula.id); limpiar() }}>
                <span>{formula.nombre}</span><b>{quedanN}</b><small>{quedanN === 1 ? 'pendiente' : 'pendientes'}</small>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <Desplegable clase="chico" titulo="Punto de venta" valor={punto} onElegir={setPunto}
        opciones={db.puntos.map(p => ({ valor: p.id, texto: p.nombre }))} />
      {!forma ? <p className="vacio">No queda nada para armar un menú.</p> : (
        <>
          <Desplegable clase="grande" titulo="Menú que se vende · toca para cambiar" encabezado="¿Qué menú lleva?" valor={forma.id}
            opciones={formas.map(f => ({ valor: f.id, texto: f.nombre, lado: soles(f.precio) }))}
            onElegir={id => { setFormula(id); limpiar() }} />
          <div className="pasos-venta">
            {forma.partes.map((c, i) => (
              <button type="button" key={i} aria-pressed={paso === i} className={actual.platos[i] ? 'listo' : ''} onClick={() => setPaso(i)}>
                <small>{categoriaDe(db, c)?.nombre}</small>
                <b>{db.platos.find(p => p.id === db.menuPlatos.find(m => m.id === actual.platos[i])?.platoId)?.nombre ?? 'Elegir'}</b>
              </button>
            ))}
            {forma.agregados && extras.length > 0 && (
              <button type="button" aria-pressed={enExtras} className={agregados.length ? 'listo' : ''} onClick={() => setPaso(forma.partes.length)}>
                <small>Adicionales</small><b>{agregados.length ? `${agregados.length} agregado${agregados.length > 1 ? 's' : ''}` : 'Ninguno'}</b>
              </button>
            )}
          </div>
          {opciones.length > 8 && <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar plato" aria-label="Buscar plato" />}
          <div className="azulejos venta">
            {visibles.map(({ mp, plato }) => {
              const elegido = enExtras ? agregados.includes(mp.id) : actual.platos[paso] === mp.id
              const n = agregados.filter(x => x === mp.id).length
              return (
                <button type="button" key={mp.id} className="azulejo" aria-pressed={elegido} disabled={quedan(mp.id) <= 0 && (enExtras || !elegido)} onClick={() => tocar(mp.id)}>
                  <Foto plato={plato} />
                  <span>{plato.nombre}</span>
                  <small>{enExtras ? `+ ${soles(plato.precio ?? 0)} · ` : ''}quedan {Math.max(0, quedan(mp.id))}</small>
                  {elegido && <i>{enExtras && n > 1 ? n : <Icono n="check" t={14} />}</i>}
                </button>
              )
            })}
          </div>
          {enExtras && agregados.length > 0 && <button type="button" className="btn enlace chico" onClick={() => setAgregados([])}>Quitar los agregados</button>}
        </>
      )}
      <div className="caja">
        <div>
          {agrupadas.map(([nombre, veces]) => (
            <p key={nombre}>{veces > 1 ? `${veces} × ` : ''}{nombre} <button className="ico" aria-label={`Quitar ${nombre}`} onClick={() => setVenta(v => v.filter(c => nombresComida(db, c) !== nombre))}><Icono n="cerrar" t={14} /></button></p>
          ))}
          <p>{empezada ? <b>{n > 1 ? `${n} × ` : ''}{nombresComida(db, actual)}</b> : !venta.length && <span className="tenue">Toca los platos de arriba.</span>}</p>
          {empezada && !lista && <p className="tenue">Falta completar esta comida.</p>}
        </div>
        {lista && (
          <div className="cantidad">
            <span>Cantidad</span>
            <div className="contador">
              <button type="button" aria-label="Una menos" disabled={n <= 1} onClick={() => setCantidad(n - 1)}><Icono n="menos" t={16} /></button>
              <output>{n}</output>
              <button type="button" aria-label="Una más" disabled={n >= tope} onClick={() => setCantidad(n + 1)}><Icono n="mas" t={16} /></button>
            </div>
            <small>{tope > 1 ? `Hasta ${tope} con lo que queda` : 'Es lo último que queda de esos platos'}</small>
          </div>
        )}
        <button className="btn sec" disabled={!lista} onClick={() => { setVenta(v => [...v, ...copias]); limpiar() }}><Icono n="mas" /> Otro menú</button>
        <button className="btn pri grande" disabled={!todas.length || (empezada && !lista)} onClick={cobrar}>Cobrar {todas.length > 1 ? `${todas.length} menús · ` : ''}{soles(total)}</button>
      </div>
    </>
  )
}
