// El pedido en PDF, sin librerías: texto en Helvetica y el logo como vector. Todo en blanco y negro,
// para que se lea bien impreso o en pantalla. Un solo documento con el pedido y todos sus tickets.
import sello from '../assets/talara-logo.svg?raw'

const ANCHO = 298, MARGEN = 24, ALTO_MIN = 420
const limpio = (s: string) => s.replace(/[—–]/g, '-').replace(/[^\x20-\xff]/g, '').replace(/([\\()])/g, '\\$1')
/** Ancho aproximado de un texto en Helvetica: lo justo para alinear precios a la derecha. */
const medir = (t: string, tam: number) => [...t].reduce((s, c) => s + (/\d/.test(c) ? 0.556 : c === ' ' || c === '.' || c === '/' ? 0.3 : 0.58), 0) * tam

/** El logo con su círculo: cada trazo del SVG pasa tal cual a la página (M, L, C y Z). */
function logo(x: number, yArriba: number, ancho: number) {
  const [vx, vy, vw] = /viewBox="([^"]+)"/.exec(sello)![1].split(' ').map(Number)
  const k = ancho / vw
  const pt = (a: number, b: number) => `${(x + (a - vx) * k).toFixed(2)} ${(yArriba - (b - vy) * k).toFixed(2)}`
  return [...sello.matchAll(/<path([^>]*?) d="([^"]+)"/g)].map(([, attrs, d]) => d.replace(/([MLCZ])([^MLCZ]*)/g, (_, op: string, resto: string) => {
    if (op === 'Z') return 'h\n'
    const n = resto.trim().split(/[ ,]+/).map(Number)
    if (op === 'M') return `${pt(n[0], n[1])} m\n`
    if (op === 'L') return `${pt(n[0], n[1])} l\n`
    return `${pt(n[0], n[1])} ${pt(n[2], n[3])} ${pt(n[4], n[5])} c\n`
  }) + (attrs.includes('evenodd') ? 'f*\n' : 'f\n')).join('') // el aro se rellena par-impar; las letras, normal
}

export interface TicketPdf { numero: number; formula: string; detalle: string; precio: string; anulado: boolean }
export interface PedidoPdf {
  numero: number; nombre: string; lugar: string; cuando: string; pago?: string; formasPago: string[]
  tickets: TicketPdf[]; total: string; negocio: string
}

/** Parte un texto en renglones de hasta `max` letras. */
const partir = (t: string, max: number) => t.split(' ').reduce<string[]>((filas, p) => {
  const ultima = filas[filas.length - 1]
  if (ultima !== undefined && `${ultima} ${p}`.length <= max) filas[filas.length - 1] = `${ultima} ${p}`
  else filas.push(p)
  return filas
}, [])

export function descargarPedido(c: PedidoPdf) {
  // Primero se acomoda todo de arriba hacia abajo; al final se sabe cuánto mide la hoja.
  const trazos: ((alto: number) => string)[] = []
  let y = 16
  const texto = (arriba: number, tam: number, t: string, negrita = false, x = MARGEN) =>
    trazos.push(alto => `BT /${negrita ? 'F2' : 'F1'} ${tam} Tf 0 g ${x} ${(alto - arriba).toFixed(2)} Td (${limpio(t)}) Tj ET\n`)
  const derecha = (arriba: number, tam: number, t: string, negrita = false) => texto(arriba, tam, t, negrita, ANCHO - MARGEN - medir(t, tam))
  const regla = (arriba: number, grosor = 0.6) => trazos.push(alto => `0 G ${grosor} w ${MARGEN} ${alto - arriba} m ${ANCHO - MARGEN} ${alto - arriba} l S\n`)

  const arribaLogo = y // se fija ahora: `y` sigue cambiando mientras se acomoda lo demás
  trazos.push(alto => `0 g\n${logo((ANCHO - 96) / 2, alto - arribaLogo, 96)}`)
  y += 100
  regla(y, 1.6)
  y += 26
  texto(y, 10, 'Pedido')
  y += 28
  texto(y, 28, `N.° ${c.numero}`, true)
  y += 22
  texto(y, 11, `A nombre de ${c.nombre}`)
  y += 17
  texto(y, 11, c.lugar, true)
  y += 14
  texto(y, 10, c.cuando)
  y += 12
  regla(y)
  y += 18

  for (const t of c.tickets) {
    texto(y, 10.5, `${t.anulado ? 'ANULADO · ' : ''}Ticket N.° ${t.numero} · ${t.formula}`, true)
    derecha(y, 10.5, t.anulado ? '-' : t.precio, true)
    y += 14
    for (const r of partir(t.detalle, 56)) { texto(y, 9, r); y += 12 }
    y += 6
  }
  regla(y - 2)
  y += 20
  texto(y, 15, 'Total', true)
  derecha(y, 15, c.total, true)
  y += 20
  texto(y, 9.5, `Pagas al recibir${c.pago ? `: ${c.pago}` : ''}`, true)
  y += 13
  if (c.formasPago.length) {
    for (const r of partir(`Medios de pago: ${c.formasPago.join(' · ')}`, 62)) { texto(y, 8.5, r); y += 11 }
  }
  y += 20
  for (const r of partir(`${c.negocio} · Sin adelanto: pagas al recibir. Este documento no es comprobante de pago.`, 62)) { texto(y, 8, r); y += 10 }
  y += 22

  const alto = Math.max(ALTO_MIN, y)
  const s = trazos.map(f => f(alto)).join('')
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${alto}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${s.length} >>\nstream\n${s}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ]
  let pdf = '%PDF-1.4\n'
  const posiciones = objetos.map((o, i) => {
    const p = pdf.length
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`
    return p
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`

  const bytes = Uint8Array.from(pdf, ch => ch.charCodeAt(0) & 0xff)
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: `TALARA-pedido-${c.numero}.pdf` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
