// Foto de un plato. Sin foto se muestra un dibujo, así un plato nuevo se puede publicar igual.
import { Icono } from './ui'
import type { Plato } from '../lib/types'

export default function Foto({ plato, className = 'foto' }: { plato?: Pick<Plato, 'foto'>; className?: string }) {
  return plato?.foto
    ? <img className={className} src={plato.foto} alt="" loading="lazy" decoding="async" />
    : <span className={`${className} sin-foto`} aria-hidden="true"><Icono n="olla" t={24} /></span>
}

/** Achica la foto tomada con el celular antes de guardarla (en la demo vive en este navegador). */
export async function reducirFoto(archivo: File, lado = 480) {
  const imagen = await createImageBitmap(archivo)
  const k = Math.min(1, lado / Math.max(imagen.width, imagen.height))
  const lienzo = Object.assign(document.createElement('canvas'), { width: Math.round(imagen.width * k), height: Math.round(imagen.height * k) })
  lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  return lienzo.toDataURL('image/jpeg', 0.78)
}
