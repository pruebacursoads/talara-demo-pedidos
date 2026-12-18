const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const pad = (n: number) => String(n).padStart(2, '0')

export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const aFecha = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
/* Los feriados se fijan una vez por base (`fijarFeriados`); así todas las cuentas de días los saltan. */
let feriados = new Set<string>()
let fuente: unknown = null
export function fijarFeriados(lista: { fecha: string }[] | undefined) {
  if (lista === fuente) return
  fuente = lista
  feriados = new Set((lista ?? []).map(f => f.fecha))
}
export const esFeriado = (s: string) => feriados.has(s)
const fuera = (d: Date) => d.getDay() === 0 || d.getDay() === 6 || feriados.has(iso(d))
/** Siguiente día de atención (lunes a viernes, sin feriados) después de la fecha dada. */
export const siguienteHabil = (s: string) => {
  const d = aFecha(s)
  do d.setDate(d.getDate() + 1)
  while (fuera(d))
  return iso(d)
}
export const diaHabilAnterior = (s: string) => {
  const d = aFecha(s)
  do d.setDate(d.getDate() - 1)
  while (fuera(d))
  return iso(d)
}
export const hoy = () => iso(new Date())
export const manana = () => {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return iso(d)
}
export const esHabil = (s: string) => !fuera(aFecha(s))
/** De lunes a viernes, sea o no feriado. */
export const esDiaDeSemana = (s: string) => aFecha(s).getDay() % 6 !== 0
export const ahora = () => new Date().toISOString()
export const diaSemana = (s: string) => DIAS[aFecha(s).getDay()]
export const fechaLarga = (s: string) => {
  const d = aFecha(s)
  return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`
}
/** "diciembre 2026" a partir de cualquier fecha de ese mes. */
export const mesAnio = (s: string) => `${MESES[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`
export const fechaCorta = (s: string) => `${diaSemana(s).slice(0, 3)} ${s.slice(8)}/${s.slice(5, 7)}`
/** "hoy" o "mañana" cuando toca; si no, "el lunes". */
export const cuando = (s: string) => {
  if (s === hoy()) return 'hoy'
  const m = new Date()
  m.setDate(m.getDate() + 1)
  return s === iso(m) ? 'mañana' : `el ${diaSemana(s)}`
}
/** "de hoy", "de mañana" o "del lunes". */
export const deCuando = (s: string) => {
  const c = cuando(s)
  return c.startsWith('el ') ? `del ${c.slice(3)}` : `de ${c}`
}
export const hora12 = (h: string) => {
  const [a, b] = h.split(':').map(Number)
  return `${a % 12 || 12}:${pad(b)} ${a < 12 ? 'a. m.' : 'p. m.'}`
}
/** "a la 1:00 p. m." o "a las 12:30 p. m.". */
export const aLas = (h: string) => `a ${hora12(h).startsWith('1:') ? 'la' : 'las'} ${hora12(h)}`
export const horaDe = (isoLargo: string) => {
  const d = new Date(isoLargo)
  return hora12(`${d.getHours()}:${d.getMinutes()}`)
}
export const soles = (n: number) => `S/ ${n.toFixed(2)}`
