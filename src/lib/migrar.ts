// Pasa una base guardada con una estructura anterior a la actual sin perder lo que ya se cargó
// (menús programados, pedidos, platos…). Lo ejecutan el navegador (demo sin servidor) y el servidor.
import type { DB } from './types.js'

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

/** Devuelve true si la base cambió. Lo que falte en la configuración lo completa después el reloj. */
export function migrar(db: DB, version: number): boolean {
  if (db.version >= version) return false
  if (db.version === 13) de13(db)
  db.version = version
  return true
}
