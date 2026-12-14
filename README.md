# TALARA! · Demo de la web de pedidos y la intranet

**Demo en línea:** https://talara-demo-pedidos.vercel.app

Versión 2 de la demo, con la marca del cliente. Incluye la **web pública** (pedir el menú del día) y la **intranet** (administrar y atender). Es la base visual y funcional del sistema real.

> **Es una demo.** Los datos son ficticios y viven en el navegador de quien la abre (localStorage). No hay servidor ni base de datos real: esa es la siguiente fase, sobre `db_talara` v2.2.

## Qué se puede probar

**Web del cliente**
- Menú del día con entrada, fondo, presa a elegir, adicional y plato suelto. Stock visible cuando quedan pocos.
- Datos en una sola pantalla, código `TAL-XXXX`, constancia en PDF, anulación hasta la hora de cierre.
- Menú gratis por fidelidad, vista de la notificación, botón de contacto por WhatsApp.
- Política de privacidad y Libro de Reclamaciones (borradores por completar con los datos del negocio).

**Intranet** (dirección aparte, `/equipo`; la web del cliente no la enlaza. En la demo se entra con un toque como administradora u operador)
- Hoy, Menú del día (publicar, stock, texto para el grupo), Pedidos, Cocina, Reparto, Venta en vehículo, Impresión de tickets de 80 mm, Clientes, Reportes, Reclamaciones y Configuración.
- El operador solo ve lo necesario para atender.

**Controles de la demo** (barra superior): paleta de colores, momento del día, cliente frecuente y reinicio de datos.

## Reglas del negocio en la demo

Están en `src/lib/reglas.ts` y sirven como especificación funcional.

- Menú (1 entrada + 1 fondo) S/ 13; entrada suelta S/ 4; fondo suelto S/ 11; filete adicional S/ 4.
- Reservas hasta las 11:00 del día de entrega; venta en el vehículo de 11:00 a 14:00.
- Sin adelanto: se paga al recibir.
- Entrega por punto: Olguín / QUBO 13:00 y Derby / Lima Central Tower 14:00.
- Cada 10 menús entregados, 1 gratis.
- No se vende más de lo que hay. Cada comida es un ticket.
- El cliente se reconoce por un identificador en su navegador, nunca por escribir un teléfono.

Los horarios, la forma de pago y la fidelidad están **por validar con el negocio**; todo se cambia en Configuración.

## Fuera del alcance

No se usa la API de WhatsApp, bots ni SMS. Los avisos del sistema real son notificaciones del navegador (Web Push) y la confirmación en pantalla con PDF. El botón de WhatsApp es solo un enlace para escribir al negocio.

## Código

```
src/lib/types.ts      Modelo de datos
src/lib/reglas.ts     Reglas del negocio
src/lib/seed.ts       Datos de ejemplo
src/lib/store.ts      "Base de datos" en el navegador
src/lib/pdf.ts        Constancia en PDF, sin librerías
src/lib/paleta.ts     Las tres paletas (Ají, Brasa, Mar de Talara)
src/pages/cliente/    Web pública
src/pages/admin/      Intranet
src/estilos.css       Sistema de diseño
```

## Desarrollo

```bash
npm install
npm run dev
npm run build
npm run lint
```

Publicar: un push a `main` despliega en Vercel.
