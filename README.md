# TALARA! · Demo de la web de pedidos y la intranet

**Demo en línea:** https://talara-demo-pedidos.vercel.app

Demo con la marca del cliente. Incluye la **web pública** (pedir el menú del día) y la **intranet** (administrar y atender). Es la base visual y funcional del sistema real.

> **Es una demo.** Los datos de partida son ficticios. Sin base conectada, viven en el navegador de quien la abre (localStorage) y no se comparten. Con Neon conectado (ver abajo) todos los equipos ven lo mismo. En ambos casos se conservan hasta que pasa el día de entrega. El sistema real irá sobre `db_talara` (MySQL).

## Compartir los datos entre equipos (Neon)

En Vercel, dentro del proyecto:

1. **Storage** → crear una base **Neon** (plan gratuito) y conectarla al proyecto. Vercel guarda sola la variable `DATABASE_URL`.
2. **Settings → Environment Variables** → crear `CLAVE_EQUIPO` con una clave propia (8 caracteres o más). Es la que pide la intranet.
3. **Deployments** → volver a desplegar el último.

La tabla `talara_demo` se crea sola. Quien no tiene la clave recibe solo el menú y sus propios pedidos. Si falta cualquiera de las dos variables, la demo funciona como antes, cada navegador por su lado. Para dejar de compartir basta con quitar una.

Es una solución para la demo: toda la base es un solo documento con número de revisión, sin usuarios ni claves por persona.

## Qué se puede probar

**Web del cliente**
- Portada con el menú del día, «Promoción del mes» y dónde encontrar el vehículo.
- Se elige la forma de pedir (menú completo, solo segundo o solo entrada), cada plato y los adicionales. Stock visible cuando quedan pocos.
- Datos en una sola pantalla, con forma de pago. Se paga al recibir.
- Confirmación con N.° de pedido y N.° de ticket, documento en PDF y anulación hasta la hora de cierre.
- Seguimiento: Reservado → En cocina → En camino → Llegó a tu destino → Entregado.
- Premio de sorteo: al escribir el celular ganador, el menú sale gratis. Para probar: **955555555**.
- Política de privacidad y Libro de Reclamaciones (borradores por completar con los datos del negocio).

**Intranet** (dirección aparte, `/equipo`; la web del cliente no la enlaza)
- **Hoy:** totales, pendientes de venta y en qué momento va el día.
- **Menú del día:** calendario para programar el menú de cada fecha, copiarlo a otros días y marcar «Se acabó».
- **Platos y precios:** platos con foto y presas, adicionales y formas de pedir.
- **Pedidos, Cocina, Venta en vehículo e Impresión** de tickets de 80 mm, incluido el ticket ANULADO.
- **Sorteos y premios, Clientes, Reportes, Reclamaciones, Monitoreo** (con datos de ejemplo) y **Configuración**.
- El operario solo ve lo necesario para atender.

**Controles de la demo** (barra superior de la intranet): paleta de colores, momento del día (automático o simulado), cliente frecuente y reinicio de datos. Se quitan en la versión final.

## Lo que pasa solo

Con la hora de Lima, de lunes a viernes. Cada paso se apaga en Configuración:

- 16:00 sale el menú del día siguiente; si nadie lo preparó, se repite el último.
- 11:00 se cierran las reservas y los pedidos pasan a cocina.
- 30 minutos antes de la hora de cada punto se muestra «En camino», y a su hora, «Llegó a tu destino».
- 14:00 termina la venta en el vehículo y lo enviado queda como entregado.

La lógica está en `src/lib/reloj.ts`. No hay un proceso programado: se pone al día cuando alguien abre la web o la intranet.

## Reglas del negocio en la demo

Están en `src/lib/reglas.ts` y sirven como especificación funcional.

- Una **forma de pedir** es un precio más las partes que lleva. Solo se ofrece si hay stock de todas.
- Menú completo S/ 13, solo segundo S/ 11, solo entrada S/ 4, filete de pollo adicional S/ 4. Los demás adicionales llevan precios de ejemplo.
- Reservas hasta las 11:00 del día de entrega; venta en el vehículo de 11:00 a 14:00.
- Sin adelanto y sin pedir correo.
- Entrega: Olguín / QUBO 12:00 y Derby / Lima Central Tower 12:30.
- No se vende más de lo que hay. Cada comida es un ticket; los números empiezan en 1 cada día.
- El cliente se reconoce por un identificador en su navegador, nunca por escribir un teléfono. Única excepción: el premio de un sorteo se busca por celular (uno por día).

Las fotos son referenciales.

## Fuera del alcance

No se usa la API de WhatsApp, bots ni SMS. Los avisos del sistema real son notificaciones del navegador (Web Push) y la confirmación en pantalla con PDF. El botón de WhatsApp es solo un enlace para escribir al negocio.

## Código

```
src/lib/types.ts      Modelo de datos
src/lib/reglas.ts     Reglas del negocio
src/lib/seed.ts       Datos de ejemplo
src/lib/store.ts      "Base de datos": en el navegador o compartida
src/lib/publicas.ts   Lo que puede hacer y ver quien no es del equipo
api/                  Función de Vercel que guarda la demo en Neon
src/lib/pdf.ts        Constancia en PDF, sin librerías
src/lib/paleta.ts     Las tres paletas (Ají, Brasa, Mar de Talara)
src/components/       Piezas compartidas (foto, carrusel, ticket)
src/pages/cliente/    Web pública
src/pages/admin/      Intranet
src/estilos.css       Sistema de diseño
public/platos/        Fotos referenciales
```

## Desarrollo

```bash
npm install
npm run dev
npm run build
npm run lint
```

Publicar: un push a `main` despliega en Vercel.
