// Constancia del pedido en PDF, sin librerías: texto en Helvetica y el logo como vector.
import palabra from '../assets/talara-palabra.svg?raw'

const ANCHO = 298, ALTO = 420
const color = (variable: string) => {
  const hex = getComputedStyle(document.documentElement).getPropertyValue(variable).trim().replace('#', '')
  return [0, 2, 4].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ')
}
const limpio = (s: string) => s.replace(/[—–]/g, '-').replace(/[^\x20-\xff]/g, '').replace(/([\\()])/g, '\\$1')

function logo(x: number, yArriba: number, ancho: number) {
  const [vx, vy, vw] = /viewBox="([^"]+)"/.exec(palabra)![1].split(' ').map(Number)
  const k = ancho / vw
  const pt = (a: number, b: number) => `${(x + (a - vx) * k).toFixed(2)} ${(yArriba - (b - vy) * k).toFixed(2)}`
  const d = / d="([^"]+)"/.exec(palabra)![1]
  return d.replace(/([MCZ])([^MCZ]*)/g, (_, op: string, resto: string) => {
    if (op === 'Z') return 'h\n'
    const n = resto.trim().split(/[ ,]+/).map(Number)
    if (op === 'M') return `${pt(n[0], n[1])} m\n`
    return `${pt(n[0], n[1])} ${pt(n[2], n[3])} ${pt(n[4], n[5])} c\n`
  }) + 'f*\n'
}

export interface Constancia { codigo: string; nombre: string; lugar: string; cuando: string; lineas: string[]; total: string }

export function descargarConstancia(c: Constancia) {
  let s = `${color('--marca')} rg 0 ${ALTO - 96} ${ANCHO} 96 re f\n${color('--sobre-marca')} rg\n${logo(78, ALTO - 16, 142)}`
  const texto = (y: number, tam: number, t: string, negrita = false, x = 24) => {
    s += `BT /${negrita ? 'F2' : 'F1'} ${tam} Tf 0.09 0.07 0.06 rg ${x} ${y} Td (${limpio(t)}) Tj ET\n`
  }
  texto(296, 10, 'Constancia de pedido')
  texto(266, 30, c.codigo, true)
  texto(244, 11, `A nombre de ${c.nombre}`)
  texto(222, 11, c.lugar, true)
  texto(207, 10, c.cuando)
  s += `0.85 0.82 0.76 RG 24 193 m 274 193 l S\n`
  let y = 176
  // Cada línea se parte en renglones para que un combo largo no se salga de la hoja.
  const renglones = c.lineas.flatMap(l => l.split(' ').reduce<string[]>((filas, palabra) => {
    const ultima = filas[filas.length - 1]
    if (ultima !== undefined && `${ultima} ${palabra}`.length <= 52) filas[filas.length - 1] = `${ultima} ${palabra}`
    else filas.push(ultima === undefined ? palabra : `   ${palabra}`)
    return filas
  }, []))
  for (const r of renglones.slice(0, 8)) { texto(y, 9.5, r); y -= 14 }
  if (renglones.length > 8) { texto(y, 9.5, 'El detalle completo está en la web con tu código.'); y -= 14 }
  s += `0.85 0.82 0.76 RG 24 ${y + 4} m 274 ${y + 4} l S\n`
  texto(y - 16, 14, `Total: ${c.total}`, true)
  texto(30, 8, 'Sin adelanto: pagas al recibir. Este documento no es comprobante de pago.')

  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>`,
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
  const a = Object.assign(document.createElement('a'), { href: url, download: `TALARA-${c.codigo}.pdf` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
