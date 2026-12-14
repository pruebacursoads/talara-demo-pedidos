// Venta en el vehículo: tres toques. Se elige la forma de pedir, los platos (avanza solo) y se cobra.
import { useState } from 'react'
import Foto from '../../components/Foto'
import { Icono, useAviso } from '../../components/ui'
import { simple } from './Selector'
import { ejecutar, useDB } from '../../lib/store'
import {
  categoriaDe, completa, disponible, formulasDelMenu, idsComida, menuDe, nombresComida, platosDeMenu, platosDeParte, precioComida, registrarPedido,
  type Comida,
} from '../../lib/reglas'
import { cuando, hora12, soles } from '../../lib/fechas'

export default function Venta() {
  const db = useDB()
  const aviso = useAviso()
  const [punto, setPunto] = useState(db.puntos[0].id)
  const [formulaId, setFormula] = useState(0)
  const [platos, setPlatos] = useState<number[]>([])
  const [agregados, setAgregados] = useState<number[]>([])
  const [paso, setPaso] = useState(0)
  const [venta, setVenta] = useState<Comida[]>([])
  const [busca, setBusca] = useState('')
  const menu = menuDe(db, db.fecha)
  if (!menu) return <><h1>Venta en vehículo</h1><p className="vacio">Aún no hay menú publicado.</p></>

  const formas = formulasDelMenu(db, menu.id)
  const forma = formas.find(f => f.id === formulaId) ?? formas[0]
  const actual: Comida = { formulaId: forma?.id ?? 0, platos: forma?.partes.map((_, i) => platos[i] ?? 0) ?? [], agregados: forma?.agregados ? agregados : [] }
  const empezada = idsComida(actual).length > 0
  const lista = !!forma && completa(db, actual)
  const todas = lista ? [...venta, actual] : venta
  const total = todas.reduce((s, c) => s + precioComida(db, c), 0)
  const usados = [...venta, actual].flatMap(idsComida)
  const quedan = (id: number) => disponible(db.menuPlatos.find(m => m.id === id)!) - usados.filter(x => x === id).length
  const extras = platosDeMenu(db, menu.id).filter(x => categoriaDe(db, x.plato.categoriaId)?.agregado)
  // El último "paso" son los agregados.
  const enExtras = !!forma && paso >= forma.partes.length
  const opciones = !forma ? [] : enExtras ? extras : platosDeParte(db, menu.id, forma.partes[paso])
  const visibles = opciones.filter(x => simple(x.plato.nombre).includes(simple(busca.trim())))

  const limpiar = () => { setPlatos([]); setAgregados([]); setPaso(0); setBusca('') }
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
    aviso(`Venta ${r.valor.codigo} registrada: ${soles(total)}.`)
    setVenta([])
    limpiar()
  }

  return (
    <>
      <h1>Venta en vehículo</h1>
      <p className="tenue">{db.momento === 'vehiculo' ? 'Toca los platos y cobra. El stock se descuenta al instante.' : `La venta en vehículo empieza ${cuando(db.fecha)} a las ${hora12(db.config.horaCierre)} y va hasta las ${hora12(db.config.vehiculoHasta)} Puedes probarla igual.`}</p>
      <div className="filtro-chips" role="group" aria-label="Punto de venta">
        {db.puntos.map(p => <button type="button" key={p.id} aria-pressed={punto === p.id} onClick={() => setPunto(p.id)}>{p.nombre}</button>)}
      </div>
      {!forma ? <p className="vacio">No queda nada para armar un menú.</p> : (
        <>
          <div className="filtro-chips grandes" role="group" aria-label="Forma de pedir">
            {formas.map(f => <button type="button" key={f.id} aria-pressed={f.id === forma.id} onClick={() => { setFormula(f.id); limpiar() }}>{f.nombre} <i>{soles(f.precio)}</i></button>)}
          </div>
          <div className="pasos-venta">
            {forma.partes.map((c, i) => (
              <button type="button" key={i} aria-pressed={paso === i} className={actual.platos[i] ? 'listo' : ''} onClick={() => setPaso(i)}>
                <small>{categoriaDe(db, c)?.nombre}</small>
                <b>{db.platos.find(p => p.id === db.menuPlatos.find(m => m.id === actual.platos[i])?.platoId)?.nombre ?? 'Elegir'}</b>
              </button>
            ))}
            {forma.agregados && extras.length > 0 && (
              <button type="button" aria-pressed={enExtras} className={agregados.length ? 'listo' : ''} onClick={() => setPaso(forma.partes.length)}>
                <small>Extras</small><b>{agregados.length ? `${agregados.length} agregado${agregados.length > 1 ? 's' : ''}` : 'Ninguno'}</b>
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
          {venta.map((c, i) => <p key={i}>{nombresComida(db, c)} <button className="ico" aria-label="Quitar" onClick={() => setVenta(v => v.filter((_, k) => k !== i))}><Icono n="cerrar" t={14} /></button></p>)}
          <p>{empezada ? <b>{nombresComida(db, actual)}</b> : !venta.length && <span className="tenue">Toca los platos de arriba.</span>}</p>
          {empezada && !lista && <p className="tenue">Falta completar esta comida.</p>}
        </div>
        <button className="btn sec" disabled={!lista} onClick={() => { setVenta(v => [...v, actual]); limpiar() }}><Icono n="mas" /> Otro</button>
        <button className="btn pri grande" disabled={!todas.length || (empezada && !lista)} onClick={cobrar}>Cobrar {soles(total)}</button>
      </div>
    </>
  )
}
