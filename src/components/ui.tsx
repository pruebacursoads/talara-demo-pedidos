import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import logoUrl from '../assets/talara-logo.svg'
import palabraUrl from '../assets/talara-palabra.svg'
import type { Config } from '../lib/types'

/** El logo se pinta con el color actual del texto, así sirve en las tres paletas. */
export function Logo({ tipo = 'palabra', alto }: { tipo?: 'palabra' | 'sello'; alto: number }) {
  const url = tipo === 'palabra' ? palabraUrl : logoUrl
  const mask = `url("${url}") center / contain no-repeat`
  return <span role="img" aria-label="TALARA!" className="logo" style={{ height: alto, width: tipo === 'palabra' ? alto * 1.97 : alto, mask, WebkitMask: mask }} />
}

const TRAZOS = {
  check: 'M5 12.5l4.5 4.5L19 7.5', mas: 'M12 5v14M5 12h14', menos: 'M5 12h14', atras: 'M15 5l-7 7 7 7', cerrar: 'M6 6l12 12M18 6L6 18',
  chat: 'M21 11.5a8.4 8.4 0 0 1-12.2 7.5L3 21l2-5.6A8.4 8.4 0 1 1 21 11.5z', campana: 'M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 21h4',
  bajar: 'M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14', reloj: 'M12 7v5l3.5 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  pin: 'M12 21s-7-6-7-11.5a7 7 0 0 1 14 0C19 15 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  hoy: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', menu: 'M5 4h14v16H5zM9 9h6M9 13h6', lista: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  olla: 'M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2 10h20M9 6V4M15 6V4', reparto: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  venta: 'M4 7h16l-1.5 12h-13zM9 10V6a3 3 0 0 1 6 0v4', impresora: 'M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z',
  personas: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6 6 0 0 1 3 5.5',
  grafico: 'M5 20V11M12 20V4M19 20v-6M3 20h18', ajustes: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M8 14v6', libro: 'M5 4h13v16H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h11',
  copiar: 'M9 9h11v11H9zM5 15H4V4h11v1', salir: 'M10 5H5v14h5M14 8l4 4-4 4M18 12H9', tel: 'M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z',
  carta: 'M6 3v6a3 3 0 0 0 6 0V3M9 3v18M18 3c-2 2-3 5-3 9h3v9', foto: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  regalo: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C10.5 3 6 3 7 6s5 1 5 1zm0 0c1.5-4 6-4 5-1s-5 1-5 1z', pulso: 'M3 12h4l2-6 4 12 2-6h6',
  lapiz: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4', arriba: 'M12 19V5M6 11l6-6 6 6', abajo: 'M12 5v14M6 13l6 6 6-6',
  desplegar: 'M6 9l6 6 6-6',
  calendario: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
}
export type IconoNombre = keyof typeof TRAZOS
export function Icono({ n, t = 20 }: { n: IconoNombre; t?: number }) {
  return (
    <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={TRAZOS[n]} />
    </svg>
  )
}

export function Hoja({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="hoja" onClose={e => { if (e.target === ref.current) onCerrar() }} onClick={e => { if (e.target === ref.current) ref.current.close() }}>
      <div className="hoja-cab">
        <h2>{titulo}</h2>
        <button type="button" className="ico" aria-label="Cerrar" onClick={() => ref.current?.close()}><Icono n="cerrar" /></button>
      </div>
      <div className="hoja-cuerpo">{children}</div>
    </dialog>
  )
}

const Aviso = createContext<(texto: string, tipo?: 'ok' | 'mal') => void>(() => {})
export const useAviso = () => useContext(Aviso)
export function Avisos({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<{ texto: string; tipo: 'ok' | 'mal'; k: number } | null>(null)
  const mostrar = useCallback((texto: string, tipo: 'ok' | 'mal' = 'ok') => setAviso({ texto, tipo, k: Date.now() }), [])
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = caja.current
    if (!el?.showPopover) return
    // Se vuelve a abrir cada vez para quedar por encima de la ventana que esté abierta.
    if (el.matches(':popover-open')) el.hidePopover()
    if (aviso) el.showPopover()
  }, [aviso])
  useEffect(() => {
    const solo = (e: Event) => mostrar((e as CustomEvent<string>).detail, 'mal')
    window.addEventListener('talara-aviso', solo)
    return () => window.removeEventListener('talara-aviso', solo)
  }, [mostrar])
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 4200)
    return () => clearTimeout(t)
  }, [aviso])
  return (
    <Aviso value={mostrar}>
      {children}
      <div ref={caja} popover="manual" className="avisos" role="status" aria-live="polite">{aviso && <div key={aviso.k} className={`aviso ${aviso.tipo}`}>{aviso.texto}</div>}</div>
    </Aviso>
  )
}

/** Contacto directo: abre el chat del negocio con el mensaje escrito. No usa la API de WhatsApp: no tiene costo. */
export function BotonWhatsApp({ config, mensaje, children, className = 'btn sec' }: { config: Config; mensaje: string; children?: ReactNode; className?: string }) {
  const aviso = useAviso()
  // Con 9 dígitos (celular de Perú) se antepone el código del país.
  const digitos = config.whatsapp.replace(/\D/g, '')
  const numero = digitos.length === 9 ? `51${digitos}` : digitos
  const contenido = <><Icono n="chat" />{children}</>
  if (!numero) {
    return (
      <button className={className} aria-label="Escribir por WhatsApp" onClick={() => aviso(`Aquí se abre el WhatsApp del negocio con el mensaje: "${mensaje}". Falta registrar el número del negocio.`)}>
        {contenido}
      </button>
    )
  }
  return <a className={className} aria-label="Escribir por WhatsApp" href={`https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noreferrer">{contenido}</a>
}
