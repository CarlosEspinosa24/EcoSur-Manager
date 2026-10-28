# Pruebas manuales — Gastos, utilidad y flujo de efectivo

Usa datos de prueba (un cliente y un producto inventados). Marca cada punto al comprobarlo.

**Antes de empezar** (una sola vez, en la PC): `npm run backup`, `npm --prefix backend run prisma:deploy`, `npm run local:build` y `npm run local`.

1. [ ] **Configuración → Categorías de gastos**: aparecen las 12 iniciales; "Compra de equipos para venta" está marcada como compra de mercancía. Agrega "Papelería", desactívala y comprueba que ya no sale al registrar un gasto.
2. [ ] **Inicio → Gasto**: registra $350 de "Combustible y transporte", con método Efectivo y proveedor. Se abre el detalle con folio GTO-AÑO-0001.
3. [ ] En el detalle, **Cámara** o **Galería**: agrega la foto del ticket; se ve en la tarjeta "Comprobante". Cámbiala y luego quítala.
4. [ ] **Corregir** (lápiz): cambia el importe a $380. En "Ver historial de cambios" aparece "importe: 350.00 → 380.00".
5. [ ] **Cancelar gasto** con motivo: queda "Cancelado", sin botón de corregir, y desaparece de "Válidos" en Más → Gastos.
6. [ ] Intenta registrar un gasto con fecha de mañana o importe 0: la app lo impide con un mensaje claro.
7. [ ] Crea un producto con **precio $1,000 y costo $600**. Haz una venta directa de 2 piezas. En el detalle de la venta, la tarjeta **Utilidad (interna)** muestra venta $2,000, costo $1,200 y utilidad $800 (40 %).
8. [ ] Desde esa venta, **+ Gasto**: registra $100 de viáticos. La utilidad de la venta baja a $700 y el gasto aparece en la lista de la tarjeta.
9. [ ] Desde una orden de servicio ligada a esa venta, **+ Gasto** de $50: aparece en "Gastos de la orden" y también resta en la utilidad de la venta ($650).
10. [ ] Registra una **compra de mercancía** de $1,000 ("Compra de equipos para venta"). No cambia la utilidad, pero sí el flujo de efectivo.
11. [ ] **Reportes → Utilidad**: revisa ventas sin impuestos, costo, gastos por categoría y utilidad neta; aparece el aviso si vendiste algo sin costo. Exporta los tres CSV y ábrelos en Excel (acentos correctos, importes como números).
12. [ ] **Inicio**: el resumen muestra "Gastos este mes" y "Flujo neto" (cobrado − gastos); tocarlos abre Gastos y Reportes.
13. [ ] **Búsqueda global**: busca por la descripción, el proveedor o el folio GTO de un gasto.
14. [ ] En el **PDF** de la venta no aparecen costos ni utilidad (información interna).
15. [ ] Repite 2, 7 y 11 desde la **PC** (web) para comprobar el diseño en pantalla grande.
