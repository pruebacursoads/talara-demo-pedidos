// Atención de la demo compartida, sin saber dónde se guarda (Neon en producción).
// Toda la base es un solo documento con número de revisión: nadie pisa cambios ajenos.
import type { DB } from '../src/lib/types.js'
import { ErrorNegocio } from '../src/lib/types.js'
import { crearBaseInicial, VERSION } from '../src/lib/seed.js'
import { automatizar } from '../src/lib/reloj.js'
import { migrar } from '../src/lib/migrar.js'
import { PUBLICAS, vistaPublica, type Publicas } from '../src/lib/publicas.js'

export interface Cabecera { rev: number; version: number; proximo: string | null }
export interface Almacen {
  cabecera(): Promise<Cabecera | null>
  leer(): Promise<{ rev: number; datos: DB }>
  crear(datos: DB): Promise<void> // no hace nada si ya existe
  guardar(rev: number, datos: DB): Promise<boolean> // false si alguien guardó antes
}

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

const descifrar = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }

export function crearApi(almacen: Almacen | null, clave: string | undefined) {
  async function alDia(a: Almacen): Promise<Cabecera> {
    let c = await a.cabecera()
    if (!c) {
      await a.crear(crearBaseInicial())
      c = (await a.cabecera())!
    }
    // Si cambió la estructura se pasa lo guardado a la nueva (sin perder menús ni pedidos); si viene de muy atrás, se arma de nuevo.
    if (c.version < VERSION) {
      const { rev, datos } = await a.leer()
      if (datos.version === VERSION - 1) {
        migrar(datos, VERSION)
        automatizar(datos)
        await a.guardar(rev, datos)
      } else await a.guardar(c.rev, crearBaseInicial())
      c = (await a.cabecera())!
    } else if (!c.proximo || c.proximo <= new Date().toISOString()) {
      const { rev, datos } = await a.leer()
      if (automatizar(datos)) await a.guardar(rev, datos)
      c = (await a.cabecera())!
    }
    return c
  }

  async function atender(a: Almacen, req: Request, equipo: boolean): Promise<Response> {
    const consulta = new URL(req.url, 'http://demo').searchParams

    if (req.method === 'GET') {
      const c = await alDia(a)
      if (Number(consulta.get('rev')) === c.rev) return json({ activa: true, equipo, rev: c.rev })
      const { rev, datos } = await a.leer()
      const vista = equipo ? datos : vistaPublica(datos, consulta.get('token') ?? '', consulta.get('celular') ?? '')
      return json({ activa: true, equipo, rev, datos: vista })
    }

    // El equipo guarda la base completa, siempre sobre la última revisión.
    if (req.method === 'PUT') {
      if (!equipo) return json({ activa: true, error: 'clave' }, 401)
      const { rev, datos } = await req.json() as { rev: number; datos: DB }
      if (datos?.version !== VERSION || !Array.isArray(datos.pedidos)) return json({ activa: true, error: 'Datos no válidos.' }, 400)
      const movido = automatizar(datos) // por si cambiaron los horarios
      if (await a.guardar(rev, datos)) return json({ activa: true, rev: rev + 1, datos: movido ? datos : undefined })
      return json({ activa: true, ...await a.leer() }, 409)
    }

    // El público pide una acción y el servidor la aplica con las reglas del negocio.
    const texto = await req.text()
    if (texto.length > 8000) return json({ activa: true, ok: false, error: 'El envío es demasiado grande.' }, 413)
    const { op, args, token, celular } = JSON.parse(texto) as { op: keyof Publicas; args: unknown[]; token: string; celular?: string }
    if (!Object.hasOwn(PUBLICAS, op) || !Array.isArray(args) || !token) return json({ activa: true, ok: false, error: 'Pedido no válido.' }, 400)
    const hacer = PUBLICAS[op] as (db: DB, token: string, ...a: unknown[]) => unknown
    const vista = (datos: DB) => (equipo ? datos : vistaPublica(datos, token, celular))
    for (let intento = 0; intento < 8; intento++) {
      await alDia(a)
      const { rev, datos } = await a.leer()
      const borrador = structuredClone(datos)
      let valor: unknown
      try {
        valor = hacer(borrador, token, ...args)
      } catch (e) {
        if (!(e instanceof ErrorNegocio)) console.error(e)
        const error = e instanceof ErrorNegocio ? e.message : 'Ocurrió un error inesperado.'
        return json({ activa: true, ok: false, error, rev, datos: vista(datos) })
      }
      if (await a.guardar(rev, borrador)) return json({ activa: true, ok: true, valor, rev: rev + 1, datos: vista(borrador) })
    }
    return json({ activa: true, ok: false, error: 'Hay muchos pedidos a la vez. Intenta otra vez.' }, 503)
  }

  return async (req: Request): Promise<Response> => {
    // Sin base o sin clave, la demo sigue como siempre: cada navegador con sus datos.
    if (!almacen || !clave) return json({ activa: false, falta: almacen ? 'CLAVE_EQUIPO' : 'DATABASE_URL' })
    const enviada = req.headers.get('x-clave')
    const equipo = enviada !== null && descifrar(enviada) === clave
    if (enviada !== null && !equipo) {
      await new Promise(r => setTimeout(r, 800)) // frena a quien pruebe claves
      return json({ activa: true, error: 'clave' }, 401)
    }
    try {
      return await atender(almacen, req, equipo)
    } catch (e) {
      console.error(e)
      return json({ activa: true, ok: false, error: 'No pudimos conectar. Intenta otra vez.' }, 503)
    }
  }
}
