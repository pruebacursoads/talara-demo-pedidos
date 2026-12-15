// Función de Vercel: guarda la demo compartida en Neon (Postgres).
import { neon } from '@neondatabase/serverless'
import type { DB } from '../src/lib/types.js'
import { crearApi, type Almacen, type Cabecera } from './_nucleo.js'

process.env.TZ = 'America/Lima' // las horas del negocio son las de Lima, no las del servidor

const conexion = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.STORAGE_DATABASE_URL || process.env.STORAGE_URL

function almacenNeon(url: string): Almacen {
  const sql = neon(url)
  let tabla: Promise<unknown> | undefined
  const lista = () => (tabla ??= sql`create table if not exists talara_demo (
    id int primary key, rev int not null, datos jsonb not null, actualizado timestamptz not null default now()
  )`.catch(e => { tabla = undefined; throw e }))
  return {
    async cabecera() {
      await lista()
      const filas = await sql`select rev, (datos->>'version')::int as version, datos->>'proximo' as proximo from talara_demo where id = 1`
      return (filas[0] as Cabecera | undefined) ?? null
    },
    async leer() {
      const filas = await sql`select rev, datos from talara_demo where id = 1`
      return filas[0] as { rev: number; datos: DB }
    },
    async crear(datos) {
      await sql`insert into talara_demo (id, rev, datos) values (1, 1, ${JSON.stringify(datos)}::jsonb) on conflict (id) do nothing`
    },
    async guardar(rev, datos) {
      const filas = await sql`update talara_demo set datos = ${JSON.stringify(datos)}::jsonb, rev = rev + 1, actualizado = now()
        where id = 1 and rev = ${rev} returning rev`
      return filas.length === 1
    },
  }
}

const api = crearApi(conexion ? almacenNeon(conexion) : null, process.env.CLAVE_EQUIPO)
export const GET = api
export const PUT = api
export const POST = api
