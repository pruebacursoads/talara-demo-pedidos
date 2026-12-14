// Imprime tickets: los coloca en una zona que solo existe para la impresora y abre el diálogo del navegador.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Ticket80 from '../../components/Ticket80'
import { ejecutar } from '../../lib/store'
import { imprimir } from '../../lib/reglas'
import type { Ticket } from '../../lib/types'

export function useImprimir() {
  const [cola, setCola] = useState<Ticket[]>([])
  useEffect(() => {
    if (!cola.length) return
    const t = setTimeout(() => {
      document.body.classList.add('imprimiendo')
      window.print()
      document.body.classList.remove('imprimiendo')
      ejecutar(d => imprimir(d, cola.map(x => x.id)))
      setCola([])
    }, 150)
    return () => clearTimeout(t)
  }, [cola])
  const zona = cola.length ? createPortal(<div className="zona-impresion">{cola.map(t => <Ticket80 key={t.id} t={t} />)}</div>, document.body) : null
  return { imprimirTickets: setCola, zona }
}
