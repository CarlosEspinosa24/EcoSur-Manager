# Etapa 2.6 — Pruebas manuales con Expo Go

**Cómo registrar:** cambia `[ ]` por `[x]` si pasó, o por `[!]` si falló. En cada fallo escribe debajo: qué hiciste, qué esperabas, qué pasó y una captura si puedes. Ese texto basta para reproducirlo.

**Datos de prueba:** todos los registros empiezan con **`PRUEBA 2.6`** y el teléfono del cliente es **`5550002601`**. Así se distinguen de los reales. No se borra nada: lo que se "cancela" queda en el historial, como manda la app.

**En la PC:** deja abierto `http://localhost:3000` y recarga la página (F5) antes de cada comprobación.

## Ya confirmado (por el usuario, 2026-10-25)
- [x] Expo Go conecta con el backend de la PC (modo LAN).
- [x] Iniciar sesión en el teléfono.
- [x] Un registro creado en el teléfono aparece en la PC.
- [x] Se genera al menos un PDF.

Configuración previa (no es una prueba): regla de firewall de EcoSur activa (puerto 3000, redes privadas).

## Pendientes, en orden

### 1. Sesión
- [ ] Cierra Expo Go por completo (quítala de recientes) y vuelve a abrir el proyecto. **Esperado:** entra directo, sin pedir la contraseña.
- [ ] Más → Cerrar sesión. **Esperado:** vuelve al login. Al iniciar sesión otra vez, entra normal.
- [ ] (Corrección del defecto 2) Deja la app abierta más de 15 minutos sin usarla, activa el modo avión y toca cualquier lista. **Esperado:** mensaje de "No hay conexión con el servidor"; **no** vuelve al login. Desactiva el modo avión y toca **Reintentar**: la lista carga sin pedir la contraseña.

### 2. Clientes
- [ ] Clientes → Registrar cliente: nombre `PRUEBA 2.6 Cliente`, teléfono `5550002601`, domicilio y referencias. **PC:** aparece en Clientes con los mismos datos.
- [ ] Registra otro cliente con el mismo teléfono. **Esperado:** aviso de posible duplicado; elige **no** crearlo.
- [ ] Busca `5550002601` en Clientes. **Esperado:** encuentra el cliente.
- [ ] Cliente → Editar: agrega una nota. **PC:** se ve la nota.

### 3. Catálogo
- [ ] Más → Catálogo → Agregar artículo: `PRUEBA 2.6 Panel`, precio `1000.00`, costo `700.00`, garantía del fabricante de 12 meses (si el formulario la pide). **PC:** aparece en el catálogo con el precio exacto.

### 4. Cotización
- [ ] Desde el cliente de prueba → Cotizar: agrega `PRUEBA 2.6 Panel` ×2 con precio especial `950` y descuento del 10 %, más un concepto personalizado `PRUEBA 2.6 Instalación` por `500`. **Esperado:** los totales se actualizan al escribir: (2 × 950 − 10 %) + 500 = **2,210.00**, más impuesto si tienes uno predeterminado.
- [ ] Guardar como borrador y luego **Emitir**. **PC:** la cotización aparece como emitida, con el mismo folio `COT-2026-…` y el mismo total.
- [ ] **Esperado:** el precio del artículo en el catálogo sigue en `1000.00` (el precio especial no lo cambia).

### 5. PDF de la cotización
- [ ] Abre el PDF. **Esperado:** folio, cliente, conceptos, descuento, total, vigencia y la leyenda "no es CFDI". Los acentos se ven bien.
- [ ] Compártelo por WhatsApp (a ti mismo). **Esperado:** llega como archivo PDF que se abre.
- [ ] **PC:** el PDF de la misma cotización se abre en el navegador con el mismo contenido.

### 6. Venta
- [ ] Cotización → **Aceptada** → **Convertir en venta**. **Esperado:** se crea la venta `VTA-…` con total 2,210.00 (o con impuesto).
- [ ] Toca otra vez Convertir en venta, o vuelve atrás e intenta de nuevo. **Esperado:** no se crea una segunda venta.
- [ ] **PC:** Más → Ventas muestra **una sola** venta de esa cotización.

### 7. Pagos
- [ ] Venta → Registrar pago → **50 %**, método Efectivo. **Esperado:** el saldo baja a la mitad y la venta queda como pagada parcialmente.
- [ ] Abre el comprobante PDF del pago. **Esperado:** importe, método, saldo restante y folio `PAG-…`.
- [ ] Intenta un pago mayor que el saldo restante. **Esperado:** la app lo rechaza con un mensaje claro.
- [ ] Registra un segundo pago con **Liquidar saldo**. **Esperado:** saldo 0, venta pagada. **PC:** los dos pagos y el saldo 0.
- [ ] Cancela el segundo pago con el motivo `PRUEBA 2.6`. **Esperado:** el pago queda "Cancelado" y el saldo vuelve a subir. **PC:** igual.

### 8. Orden de servicio (instalación)
- [ ] Desde la venta → **Orden**: tipo instalación, programada para mañana, con responsable. **PC:** aparece en Servicios y en el dashboard dentro de "Instalaciones programadas".
- [ ] Reprograma la fecha (Guardar fecha). **Esperado:** cambia la fecha y queda en el historial.
- [ ] **Iniciar trabajo**, luego toma una foto con **Cámara** y sube otra desde **Galería**. **Esperado:** Expo Go pide permiso y las fotos aparecen en la orden. **PC:** las fotos se ven en la misma orden.
- [ ] **Marcar como completada**: escribe el trabajo realizado y confirma. **Esperado:** pide confirmación; después, la orden ya no se puede editar.
- [ ] Abre el PDF de la orden. **Esperado:** datos, trabajo realizado y espacios para firmas.

### 9. Garantía
- [ ] Desde la orden → **Registrar garantía de instalación** con una duración corta (por ejemplo 1 mes). **Esperado:** se calcula el vencimiento y el estado es "Por vencer". **PC:** aparece en Garantías y en el dashboard dentro de "Garantías por vencer".
- [ ] Desde la venta → **Garantía** de fabricante para `PRUEBA 2.6 Panel`. **Esperado:** sugiere los 12 meses del catálogo.
- [ ] Abre la constancia PDF de la garantía.

### 10. Incidencia de garantía
- [ ] Garantía → Nueva incidencia: `PRUEBA 2.6 falla de prueba`. Luego **Actualizar estado** y escribe una resolución. **PC:** la incidencia y su estado se ven en la garantía.

### 11. Reportes y CSV
- [ ] Más → Reportes, con el periodo de hoy. **Esperado:** "Total vendido" incluye la venta de prueba; "Total cobrado" solo suma el pago válido (no el cancelado). Las cifras coinciden con el dashboard.
- [ ] Toca **CSV** en Ventas y en Pagos. **Esperado:** se abre el menú para compartir o guardar con un archivo `.csv`.
- [ ] **PC:** descarga el mismo CSV desde la web y ábrelo en Excel. **Esperado:** columnas separadas, acentos correctos y los mismos importes.
- [ ] (Corrección del defecto 1) Edita el cliente de prueba y pon el teléfono `+52 55 0000 2601`. Exporta **Reportes → Saldos → CSV** (antes la pestaña se llamaba "Por cobrar") y ábrelo en Excel. **Esperado:** el teléfono se ve completo como texto (no `#¿NOMBRE?` ni un número). Vuelve a dejar el teléfono `5550002601`.

### 12. Búsqueda global
- [ ] Busca `PRUEBA 2.6`. **Esperado:** aparecen el cliente, la cotización, la venta y los demás registros de prueba. Desde los resultados se abren el documento o su PDF.

### 13. Configuración (reversible)
- [ ] Configuración → Métodos de pago → agrega `PRUEBA 2.6 Método` y luego desactívalo. **Esperado:** desactivado ya no se ofrece al registrar un pago. **PC:** igual.
- [ ] Datos del negocio → anota el "Pie de página" actual, cámbialo a `PRUEBA 2.6 pie` y guarda. Abre cualquier PDF (**esperado:** sale el pie nuevo) y **vuelve a dejar el texto original**.
- [ ] Impuestos y Mi cuenta: solo abre las pantallas; **no** cambies nada. **Esperado:** cargan sin error.

### 14. Persistencia
- [ ] En la PC: `npm run local:stop` y luego `npm run local`. En el teléfono, recarga o vuelve a abrir la app. **Esperado:** la sesión sigue activa (o pide entrar de nuevo, sin error) y todos los registros `PRUEBA 2.6` siguen ahí.

### 15. Sin conexión
- [ ] Activa el modo avión y toca cualquier lista o guarda algo. **Esperado:** "No hay conexión con el servidor", sin quedarse cargando. Desactiva el modo avión y toca **Reintentar**: se recupera.

## Defectos encontrados

| # | Prueba | Pasos | Esperado | Obtenido | Causa probable |
|---|---|---|---|---|---|
| | | | | | |
