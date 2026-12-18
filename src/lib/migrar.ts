// Pasa una base guardada con una estructura anterior a la actual sin perder lo que ya se cargó
// (menús programados, pedidos, platos…). Lo ejecutan el navegador (demo sin servidor) y el servidor.
import type { DB, Usuario } from './types.js'
import { FERIADOS_PERU, PROMO_PROVISIONAL, PUNTOS_NUEVOS, finDelMes } from './seed.js'

/** Los menús que la clienta dijo que no existen. */
const FORMAS_QUE_SOBRAN = ['Menú con postre', 'Segundo con postre', 'Especial de la casa']
const SECCIONES_QUE_SOBRAN = ['Postre', 'Especial del día']

/** v13 → v14: observaciones de la clienta del 16-dic-2026. */
function de13(db: DB) {
  const c = db.config as unknown as Record<string, unknown>
  // «Cada 10 menús, 1 gratis» se reemplaza por la promoción del mes.
  c.fidelidad = false
  if (!db.config.whatsapp) db.config.whatsapp = '991633186'

  // Solo quedan Menú completo, Solo segundo y Solo entrada.
  db.formulas = db.formulas.filter(f => !FORMAS_QUE_SOBRAN.includes(f.nombre))
  const enUso = new Set(db.formulas.flatMap(f => f.partes))
  const referenciadas = new Set(db.tickets.flatMap(t => t.lineas.map(l => l.mpId)))
  for (const cat of db.categorias.filter(x => SECCIONES_QUE_SOBRAN.includes(x.nombre) && !x.agregado && !enUso.has(x.id))) {
    const platos = new Set(db.platos.filter(p => p.categoriaId === cat.id).map(p => p.id))
    // Solo se quita lo que nunca se vendió: así no se rompe ningún pedido hecho.
    db.menuPlatos = db.menuPlatos.filter(m => !(platos.has(m.platoId) && !m.vendidos && !referenciadas.has(m.id)))
    const siguen = new Set(db.menuPlatos.map(m => m.platoId))
    db.platos = db.platos.filter(p => !(platos.has(p.id) && !siguen.has(p.id)))
    if (!db.platos.some(p => p.categoriaId === cat.id)) db.categorias = db.categorias.filter(x => x.id !== cat.id)
  }

  // La clienta los llama «adicionales».
  for (const cat of db.categorias) if (cat.agregado && cat.nombre === 'Extras') cat.nombre = 'Adicionales'

  // Número de pedido: correlativo de cada fecha, en el orden en que se hicieron.
  const contador = new Map<string, number>()
  for (const p of [...db.pedidos].sort((a, b) => a.id - b.id)) {
    const n = (contador.get(p.fecha) ?? 0) + 1
    contador.set(p.fecha, n)
    p.numero = n
  }
  for (const [fecha, n] of contador) db.seq[`pedido:${fecha}`] = n
}

const ADICIONALES_QUE_SOBRAN = ['Vaso extra de refresco', 'Porción de arroz']

/** v14 → v15: acta de la clienta del 17-dic-2026. */
function de14(db: DB) {
  const c = db.config as unknown as Record<string, unknown>
  const sig = (tabla: string) => (db.seq[tabla] = (db.seq[tabla] ?? 0) + 1)

  // La promoción pasa a un calendario: el texto que había queda como la del mes en curso.
  const texto = typeof c.promoTexto === 'string' && c.promoTexto.trim() ? c.promoTexto.trim() : PROMO_PROVISIONAL.comoParticipar
  delete c.promoTexto
  db.promociones = [{ id: sig('promociones'), ...PROMO_PROVISIONAL, comoParticipar: texto, desde: `${db.fecha.slice(0, 7)}-01`, hasta: finDelMes(db.fecha) }]
  if (db.config.razonSocial === 'En trámite') db.config.razonSocial = 'TALARA PE EIRL'

  // Cada persona entra con su usuario.
  const usados = new Set<string>()
  db.config.usuarios = db.config.usuarios.map(u => {
    const v = u as Partial<Usuario> & Usuario
    let base = v.usuario || (v.perfil === 'Administrador' ? 'admin' : 'operario')
    for (let n = 2; usados.has(base); n++) base = `${v.usuario || (v.perfil === 'Administrador' ? 'admin' : 'operario')}${n}`
    usados.add(base)
    return { ...v, usuario: base, activo: v.activo ?? true }
  })

  // Lugares nuevos, cada uno con un edificio de su mismo nombre (al reservar se elige el edificio).
  for (const [nombre, hora] of PUNTOS_NUEVOS) {
    let punto = db.puntos.find(p => p.nombre.toLowerCase() === nombre.toLowerCase())
    if (!punto) db.puntos.push((punto = { id: sig('puntos'), nombre, hora }))
    else punto.hora = hora
    if (!db.edificios.some(e => e.puntoId === punto.id)) db.edificios.push({ id: sig('edificios'), puntoId: punto.id, nombre, activo: true })
  }

  // Adicionales retirados: no se borran (pueden estar en pedidos), se apagan y salen de los menús que aún no se venden.
  const fuera = new Set(db.platos.filter(p => ADICIONALES_QUE_SOBRAN.includes(p.nombre)).map(p => p.id))
  db.platos.forEach(p => { if (fuera.has(p.id)) p.activo = false })
  const referenciadas = new Set(db.tickets.flatMap(t => t.lineas.map(l => l.mpId)))
  const futuros = new Set(db.menus.filter(m => m.fecha > db.fecha).map(m => m.id))
  db.menuPlatos = db.menuPlatos.filter(m => !(fuera.has(m.platoId) && futuros.has(m.menuId) && !m.vendidos && !referenciadas.has(m.id)))

  // Feriados: los menús programados en esos días salen del calendario (si nadie reservó todavía).
  db.biblioteca = []
  db.feriados = []
  for (const f of FERIADOS_PERU.filter(x => x.fecha > db.fecha)) {
    const menu = db.menus.find(m => m.fecha === f.fecha)
    if (menu && db.pedidos.some(p => p.menuId === menu.id)) continue
    if (menu) {
      db.menuPlatos = db.menuPlatos.filter(m => m.menuId !== menu.id)
      db.menus = db.menus.filter(m => m.id !== menu.id)
    }
    db.feriados.push(f)
  }
}

/** Devuelve true si la base cambió. Lo que falte en la configuración lo completa después el reloj. */
export function migrar(db: DB, version: number): boolean {
  if (db.version >= version) return false
  if (db.version === 13) de13(db)
  if (db.version <= 14) de14(db)
  db.version = version
  return true
}
