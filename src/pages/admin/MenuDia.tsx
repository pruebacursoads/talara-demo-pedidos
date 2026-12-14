// Publicar el menú del día y ajustar el stock: la tarea diaria del negocio.
import { useState } from 'react'
import { Icono, useAviso } from '../../components/ui'
import { ejecutar, useDB } from '../../lib/store'
import { ajustarStock, disponible, menuDe, platosDeMenu, publicarMenu } from '../../lib/reglas'
import { diaSemana, fechaLarga, hora12, siguienteHabil, soles } from '../../lib/fechas'
import type { DB, Menu } from '../../lib/types'

const textoGrupo = (db: DB, m: Menu) => {
  const de = (rol: string) => platosDeMenu(db, m.id).filter(x => x.plato.rol === rol)
  const nombres = (rol: string) => [...new Set(de(rol).map(x => x.plato.familia ?? x.plato.nombre))].map(n => `• ${n}`).join('\n')
  const enlace = `${window.location.origin}${window.location.pathname}`
  return `*TALARA!* · Menú del ${fechaLarga(m.fecha)}\n\n*Entradas*\n${nombres('entrada')}\n\n*Fondos*\n${nombres('fondo')}\n\nMenú ${soles(m.precio)} con ${m.refresco.toLowerCase()}.\nReserva hasta las ${hora12(db.config.horaCierre)}: ${enlace}`
}

export default function MenuDia() {
  const db = useDB()
  const siguiente = siguienteHabil(db.fecha)
  const [pestana, setPestana] = useState<'actual' | 'nuevo'>('actual')
  const fecha = pestana === 'actual' ? db.fecha : siguiente
  const menu = menuDe(db, fecha)
  return (
    <>
      <h1>Menú del día</h1>
      <div className="modo">
        <button aria-pressed={pestana === 'actual'} onClick={() => setPestana('actual')}>En venta · {diaSemana(db.fecha)}</button>
        <button aria-pressed={pestana === 'nuevo'} onClick={() => setPestana('nuevo')}>El siguiente · {diaSemana(siguiente)}</button>
      </div>
      {menu ? <Publicado key={menu.id} menu={menu} /> : <Nuevo key={fecha} fecha={fecha} />}
    </>
  )
}

function Publicado({ menu }: { menu: Menu }) {
  const db = useDB()
  const aviso = useAviso()
  const texto = textoGrupo(db, menu)
  const mover = (mpId: number, stock: number) => {
    const r = ejecutar(d => ajustarStock(d, mpId, stock))
    if (!r.ok) aviso(r.error, 'mal')
  }
  return (
    <div className="dos">
      <section className="tarjeta">
        <h2>Stock del {fechaLarga(menu.fecha)}</h2>
        {platosDeMenu(db, menu.id).map(({ mp, plato }) => (
          <div className="fila-stock" key={mp.id}>
            <span><b>{plato.nombre}</b><small>{mp.vendidos} vendidas · quedan {disponible(mp)}</small></span>
            <div className="contador">
              <button aria-label={`Quitar una unidad de ${plato.nombre}`} disabled={mp.stock <= mp.vendidos} onClick={() => mover(mp.id, mp.stock - 1)}><Icono n="menos" t={16} /></button>
              <output>{mp.stock}</output>
              <button aria-label={`Agregar una unidad de ${plato.nombre}`} onClick={() => mover(mp.id, mp.stock + 1)}><Icono n="mas" t={16} /></button>
            </div>
            <button className="btn enlace chico" disabled={!disponible(mp)} onClick={() => mover(mp.id, mp.vendidos)}>Se acabó</button>
          </div>
        ))}
      </section>
      <section className="tarjeta">
        <h2>Texto para el grupo</h2>
        <p className="tenue">Cópialo y pégalo en el grupo de WhatsApp. Ya lleva el enlace para reservar.</p>
        <pre className="texto-grupo">{texto}</pre>
        <button className="btn pri" onClick={() => {
          navigator.clipboard?.writeText(texto).then(() => aviso('Texto copiado.'), () => aviso('No se pudo copiar: selecciónalo y cópialo.', 'mal'))
        }}><Icono n="copiar" /> Copiar texto</button>
      </section>
    </div>
  )
}

function Nuevo({ fecha }: { fecha: string }) {
  const db = useDB()
  const aviso = useAviso()
  const base = menuDe(db, db.fecha)
  // Se parte del menú anterior: casi siempre solo cambian uno o dos platos.
  const [stock, setStock] = useState<Record<number, number>>(() => Object.fromEntries(base ? platosDeMenu(db, base.id).map(x => [x.plato.id, x.mp.stock]) : []))
  const [precio, setPrecio] = useState(db.config.precioMenu)
  const [refresco, setRefresco] = useState('Maracuyá')
  const elegidos = Object.entries(stock).filter(([, n]) => n > 0)
  const publicar = () => {
    const r = ejecutar(d => publicarMenu(d, fecha, precio, refresco, elegidos.map(([id, n]) => ({ platoId: Number(id), stock: n }))))
    aviso(r.ok ? `Menú del ${fechaLarga(fecha)} publicado.` : r.error, r.ok ? 'ok' : 'mal')
  }
  return (
    <section className="tarjeta">
      <h2>Menú del {fechaLarga(fecha)}</h2>
      <p className="tenue">Viene copiado del menú anterior. Marca los platos, pon cuántas porciones hay y publica.</p>
      {([['entrada', '1. Entradas'], ['fondo', '2. Platos de fondo'], ['adicional', '3. Adicionales']] as const).map(([rol, titulo]) => (
        <fieldset key={rol}>
          <legend>{titulo}</legend>
          <div className="elegir">
            {db.platos.filter(p => p.rol === rol && p.activo).map(p => {
              const n = stock[p.id] ?? 0
              return (
                <div key={p.id} className={n > 0 ? 'sel' : ''}>
                  <label><input type="checkbox" checked={n > 0} onChange={e => setStock(s => ({ ...s, [p.id]: e.target.checked ? 10 : 0 }))} /> {p.nombre}</label>
                  {n > 0 && <input type="number" min={1} value={n} aria-label={`Porciones de ${p.nombre}`} onChange={e => setStock(s => ({ ...s, [p.id]: Math.max(0, Math.floor(Number(e.target.value))) }))} />}
                </div>
              )
            })}
          </div>
        </fieldset>
      ))}
      <div className="filtros">
        <label className="campo">Precio del menú (S/)<input type="number" min={1} step={0.5} value={precio} onChange={e => setPrecio(Number(e.target.value))} /></label>
        <label className="campo">Refresco<input value={refresco} onChange={e => setRefresco(e.target.value)} /></label>
      </div>
      <button className="btn pri grande" onClick={publicar}>Publicar menú · {elegidos.length} platos</button>
      <p className="tenue">En la versión final puedes dejarlo programado para las {hora12(db.config.horaPublica)}</p>
    </section>
  )
}
