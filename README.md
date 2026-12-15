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
- Título según el día ("Menú de hoy", "Menú de mañana", "Menú del lunes").
- Menú con fotos: se elige la forma de pedir en una lista desplegable (menú completo, especial de la casa, con postre, solo segundo…) y luego cada plato en una franja deslizable, con filtro por tipo y opción de ver todos.
- Agregados con cantidad, stock visible cuando quedan pocos; presas, edificios y filtros en listas desplegables, para que no crezca la pantalla.
- Premio de sorteo: al escribir el celular ganador, el menú del día sale gratis. Para probar: **955555555**.
- Datos en una sola pantalla, código `TAL-XXXX`, constancia en PDF, anulación total o por ticket hasta la hora de cierre.
- Seguimiento del pedido: Reservado → En cocina → En camino → Llegó a tu edificio → Entregado.
- Menú gratis por fidelidad, vista de la notificación, botón de contacto por WhatsApp.
- Política de privacidad y Libro de Reclamaciones (borradores por completar con los datos del negocio).

**Intranet** (dirección aparte, `/equipo`; la web del cliente no la enlaza. En la demo se entra con un toque como administradora u operador)
- **Carta y precios:** partes del menú, platos con foto y presas, y menús y especiales (qué lleva cada uno, cuánto cuesta, si incluye bebida y si se destaca). Todo editable por la administradora.
- **Sorteos y premios:** registrar a quien ganó, por cuántos días y desde cuándo; muestra cuánto ha usado.
- **Monitoreo:** alertas de servidor y base de datos con la decisión sugerida (datos de ejemplo en la demo).
- **Configuración:** títulos del menú, bebida, hora de publicación (se puede apagar), promoción, horarios y puntos.
- **Menú del día:** por partes, con porciones y "Se acabó" en un toque; los platos se agregan desde un buscador.
- **Reparto:** un toque avisa a todos los clientes de un punto o de un edificio. Opcionalmente la llegada se marca sola con la ubicación del celular, mientras esa pantalla esté abierta.
- Hoy, Pedidos, Cocina, Venta en vehículo, Impresión de tickets de 80 mm, Clientes, Reportes, Reclamaciones y Configuración.
- El operador solo ve lo necesario para atender.

**Botón «Colores»** (cabecera de la web del cliente): muestra la web con las tres propuestas de color para decidir con cuál quedarse. Cada quien lo ve en su equipo. También se puede compartir un enlace ya pintado: `?paleta=aji`, `?paleta=brasa` o `?paleta=mar` antes del `#`. Es un control de la demo: se quita en la versión final.

**Controles de la demo** (barra superior de la intranet): paleta de colores, momento del día (automático o simulado), cliente frecuente y reinicio de datos.

## Lo que pasa solo

Con la hora de Lima, de lunes a viernes (se apaga en Configuración):

- 16:00 sale el menú del día siguiente; si nadie lo preparó, se repite el último.
- 11:00 se cierran las reservas y los pedidos pasan a cocina.
- 30 minutos antes de cada entrega, aviso "En camino".
- 14:00 termina la venta en el vehículo y lo enviado queda como entregado.

La lógica está en `src/lib/reloj.ts`. No hay un proceso programado: se pone al día cuando alguien abre la web o la intranet.

## Reglas del negocio en la demo

Están en `src/lib/reglas.ts` y sirven como especificación funcional.

- Una **forma de pedir** es un precio más las partes que lleva. Solo se ofrece si hay stock de todas; así un especial aparece solo los días en que su plato está en el menú.
- Precios de ejemplo: menú completo S/ 13, solo segundo S/ 11, solo entrada S/ 4, filete adicional S/ 4. Los precios con postre (S/ 15 y S/ 13) y el especial de la casa (S/ 18) son **inventados** y están por definir.
- Reservas hasta las 11:00 del día de entrega; venta en el vehículo de 11:00 a 14:00.
- Sin adelanto: se paga al recibir. No se pide correo.
- La bebida es "Refresco del día" (texto configurable).
- Entrega por punto: Olguín / QUBO 12:00 y Derby / Lima Central Tower 12:30.
- Cada 10 menús entregados, 1 gratis (cuentan las formas marcadas para ello).
- No se vende más de lo que hay. Cada comida es un ticket.
- Al cerrar las reservas, los pedidos pasan solos a cocina.
- El cliente se reconoce por un identificador en su navegador, nunca por escribir un teléfono. Única excepción: el premio de un sorteo se busca por celular (uno por día, y el ticket sale con el nombre de quien ganó).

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
