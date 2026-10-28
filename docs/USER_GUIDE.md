# Guía de usuario — EcoSur Manager

## Primeros pasos

1. **Inicia sesión** con el correo y contraseña de administrador. La sesión se mantiene aunque cierres la app; caduca tras 30 días sin uso o si cambias la contraseña.
2. Ve a **Más → Configuración → Datos del negocio** y captura nombre, teléfono, dirección, logotipo y condiciones. Aparecen en todos los PDF.
3. En **Configuración → Impuestos** agrega los impuestos que aplica el negocio (por ejemplo IVA) y marca uno como predeterminado si corresponde. Si no configuras ninguno, los documentos se calculan sin impuestos.
4. Revisa **Métodos de pago** y el **Catálogo** (productos y servicios con su precio).

## Navegación

Barra inferior: **Inicio** (resumen) · **Clientes** · **Cotizaciones** · **Servicios** · **Más** (ventas, pagos, garantías, catálogo, reportes, búsqueda, configuración, cerrar sesión). En las listas, el botón verde inferior crea un registro nuevo y puedes **jalar hacia abajo** para actualizar.

## Inicio

- **Vendido**: ventas registradas (incluye ventas a crédito).
- **Cobrado**: dinero realmente recibido.
- **Por atender**: saldo por cobrar, cotizaciones enviadas, aceptadas sin venta, servicios y garantías por vencer. Toca una tarjeta para ir a la lista.

## Clientes

- Busca por nombre, teléfono o correo. Si registras un teléfono o correo ya existente, la app te avisa; si es otra persona, elige "Guardar de todos modos".
- En el detalle: llamar, WhatsApp, saldo pendiente e historial completo. Desde ahí puedes **Cotizar**, crear una **Orden de servicio** o una **Venta directa**.
- **Desactivar** oculta al cliente de las búsquedas sin borrar su historial.

## Cotizaciones

1. **Nueva cotización** → elige cliente → **Agregar concepto** (del catálogo o personalizado).
2. En cada concepto puedes cambiar cantidad, **precio especial** (no modifica el catálogo), descuento (% o monto) e impuesto. Los totales se calculan en el servidor mientras capturas.
3. **Guardar borrador** (editable) o **Guardar y emitir**. Al emitir se congelan precios y datos del cliente.
4. En el detalle: **Ver PDF** o **Compartir** (WhatsApp, correo…). Marca **Aceptada** o **Rechazada** según responda el cliente.
5. Una cotización **aceptada** se puede **Convertir en venta** (solo una vez).
6. Si vence o quieres cambiarla, usa **Duplicar**: crea un borrador nuevo con los mismos conceptos.
7. **Cancelar** pide un motivo; la cotización no se borra.

## Ventas y pagos

- Las ventas vienen de una cotización aceptada o de **Venta directa** (sin cotización).
- **Registrar pago**: importe (no puede exceder el saldo), método, fecha y referencia. "Liquidar saldo" llena el importe pendiente. Cada pago tiene comprobante PDF.
- **Cancelar un pago** pide motivo, lo deja registrado como cancelado y recalcula el saldo.
- Para **cancelar una venta**, primero cancela sus pagos.
- Estados de pago: Pendiente (sin pagos) · Parcial · Pagada.

> Las notas de venta y comprobantes **no son facturas fiscales (CFDI)**.

## Gastos

- **Registrar gasto**: botón **Gasto** del Inicio, **Más → Gastos** o el botón **+ Gasto** dentro de una venta u orden de servicio (así queda ligado a ese trabajo).
- Captura importe, categoría, descripción y fecha; opcionalmente método de pago, proveedor, referencia (factura o ticket) y notas. Después puedes agregar la **foto del ticket**.
- **Corregir** (lápiz arriba a la derecha): el cambio queda en el historial con el valor anterior. **Cancelar** pide motivo; el gasto deja de contar pero no se borra.
- **Categorías** (Configuración → Categorías de gastos): agrega las tuyas o desactiva las que no uses. Marca como **compra de mercancía** la compra de equipos que vas a revender: cuenta como dinero que salió, pero no se resta en la utilidad, porque su costo ya se cuenta al venderlos (costo del catálogo).

## Servicios e instalaciones

- **Nueva orden**: cliente, tipo (instalación, mantenimiento, reparación…), descripción, equipos, dirección (se toma del cliente), fecha y responsable. Sin fecha queda "Pendiente".
- Acciones: **Programar/Reprogramar** (queda registrada la fecha anterior), **Iniciar trabajo**, **Marcar como completada** (debes confirmar y describir el trabajo realizado), **Cancelar** (con motivo).
- **Fotos**: Cámara o Galería; mantén presionada una foto para eliminarla.
- Botones **Llamar** y **Mapa** para llegar al domicilio. PDF con espacios para firma.

## Garantías

- Tipos: **Fabricante** o **Instalación / servicio** (de EcoSur).
- Desde una venta, la app sugiere garantías con los meses que capturaste en el catálogo; revísalas antes de guardar. Si no conoces el vencimiento, elige "No se sabe".
- Filtros: Vigentes, Por vencer (30 días), Vencidas, Anuladas.
- **Incidencias**: registra el problema y su resolución (historial de atención).

## Reportes

- **Ventas e ingresos**: elige fechas y agrupa por día o mes. Compara lo vendido con lo cobrado.
- **Utilidad**: ventas sin impuestos − costo de lo vendido − gastos de operación, con el margen. Avisa si vendiste productos sin costo registrado (captúralo en el catálogo para que la utilidad sea real). También muestra el **flujo de efectivo** (dinero que entró − dinero que salió, por método de pago) y los **gastos por categoría**.
- **Utilidad de una venta**: en el detalle de cada venta, la tarjeta "Utilidad (interna)" resta el costo de los conceptos y los gastos ligados. No aparece en los PDF del cliente.
- **Saldos**: saldos por cobrar por cliente.
- **Más**: productos más vendidos, cotizaciones por estado y conversión, órdenes completadas y pendientes.
- **CSV** exporta el reporte para abrirlo en Excel o Google Sheets.

## Asistente

**Más → Asistente**: pregunta con tus palabras o toca una de las preguntas rápidas.

- Entiende preguntas sobre **ventas**, **cobros**, **quién te debe**, **gastos**, **utilidad** ("¿cuánto gané?"), **flujo de efectivo**, **lo más vendido**, **cotizaciones**, **órdenes de servicio pendientes** y **garantías por vencer**, además de un **resumen** ("¿cómo vamos?").
- Puedes indicar el periodo: *hoy*, *ayer*, *esta semana*, *la semana pasada*, *el mes pasado*, *en marzo*, *en febrero 2025*, *este año*. Si no lo dices, usa el mes actual.
- Las cifras son las mismas de Inicio y Reportes. Toca un renglón (una venta, un cliente, una orden…) para abrirlo.
- No usa inteligencia artificial ni internet y solo consulta: nunca cambia tus datos. Si no entiende la pregunta, te lo dice y te sugiere ejemplos.

## Búsqueda global

**Más → Búsqueda global**: escribe un nombre, folio (COT-, VTA-, PAG-, OS-, GAR-, GTO-), referencia de pago, número de serie o la descripción o proveedor de un gasto.

## Seguridad

- Cambia tu contraseña en **Más → Mi cuenta** (cierra las sesiones de otros teléfonos).
- Tras 5 intentos fallidos, el acceso se bloquea 15 minutos.
- Si olvidas la contraseña, el responsable técnico la restablece desde el servidor (ver INSTALLATION.md).
