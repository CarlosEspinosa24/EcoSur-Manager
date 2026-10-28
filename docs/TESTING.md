# Pruebas

## Resumen (última ejecución: 2026-10-27)

Todo junto desde la raíz: `npm test` (scripts, backend unitarias e integración, móvil).

| Suite | Comando | Resultado |
|---|---|---|
| Scripts del modo local (firewall, arranque automático, registro, dependencias) | `npm run test:scripts` (`node:test`, sin dependencias) | **13/13** ✔ |
| Backend unitarias (cálculos, fechas/zonas horarias, CSV) | `cd backend && npm test` | **32/32** ✔ |
| Backend integración (API completa + PostgreSQL real, base `ecosur_test`) | `cd backend && npm run test:e2e` | **80/80** ✔ (7 archivos) |
| Móvil (formatos, validaciones, conceptos, cliente HTTP, dirección del servidor, sesión) | `cd mobile && npm test` | **62/62** ✔ |
| Tipos | `npx tsc --noEmit` (backend y móvil) | sin errores |
| Lint | `npm run lint` (backend) · `npx expo lint` (móvil) | sin errores |
| Dependencias Expo | `npx expo-doctor` | 1 aviso (2026-10-25): 7 paquetes con versión de parche anterior a la esperada por el SDK 58; no se actualizan sin decisión |
| Bundle Android | `npx expo export --platform android` | compila (Hermes) |
| Imagen Docker de producción | `docker build` + arranque contra PostgreSQL | migraciones, salud y cabeceras OK |

## Qué cubren las pruebas de integración

Están en `backend/test/*.e2e-spec.ts` y levantan la aplicación real (mismo `setupApp` que producción) contra la base `ecosur_test`.

- **Autenticación**: rutas privadas sin token, tokens inválidos, sin registro público, mismo mensaje para correo inexistente y contraseña errónea, rotación de refresh token, detección de reutilización, bloqueo tras 5 intentos, usuario desactivado con token vigente, cambio de contraseña que cierra sesiones.
- **Clientes y catálogo**: validación, normalización, aviso de duplicados y confirmación, nombres iguales permitidos, búsqueda por nombre/teléfono/correo, desactivación sin borrado, precios decimales exactos, bitácora de cambios de precio, validación real del tipo de imagen.
- **Cotizaciones**: cálculo en servidor con descuentos e impuestos, precio especial sin alterar el catálogo, rechazo de importes enviados por el cliente, **snapshots** tras cambiar el catálogo, flujo de estados y bloqueo de edición, historial, duplicar, cancelar con motivo, vencimiento automático, **folios únicos con 8 solicitudes simultáneas**, vista previa sin guardar, PDF solo con sesión.
- **Ventas y pagos**: conversión solo de aceptadas, **5 conversiones simultáneas → 1 venta**, idempotencia de venta directa, pagos parciales/totales con estado, rechazo de sobrepago/cero/negativo, reintento con mismo `clientRequestId`, **4 pagos simultáneos no rebasan el saldo**, cancelación auditable y recálculo, venta con pagos no cancelable, PDFs.
- **Servicios y garantías**: dirección tomada del cliente, programar/reprogramar con historial, **completar exige `confirm: true` y notas**, orden cerrada inmodificable, fotos con acceso autenticado, venta de otro cliente rechazada, sugerencias de garantía solo con meses del catálogo, estados vigente/por vencer/vencida/sin fecha/anulada, validación de fechas, incidencias.
- **Gastos, utilidad y flujo** (`expenses.e2e-spec.ts`, 2026-10-28): categorías iniciales, nombres repetidos, categoría inactiva rechazada, folio `GTO`, idempotencia y reutilización del identificador, validación de importe/fecha futura/descripción/vínculos, corrección con valor anterior y nuevo en la bitácora, cancelación única, gasto cancelado inmodificable, foto del comprobante, **utilidad exacta con el costo del momento de la venta** (aunque cambie el catálogo), productos sin costo, compras de mercancía excluidas de la utilidad, flujo de efectivo por método, CSV de gastos, dashboard, utilidad por venta (con gastos de sus órdenes), filtros y búsqueda.
- **Asistente** (`assistant.e2e-spec.ts`, 2026-10-28): requiere sesión y pregunta válida, ventas de hoy con enlace a la venta, saldos por cobrar en el mismo orden que el reporte, utilidad y flujo **iguales a los reportes del periodo**, una orden nueva aumenta las abiertas, gastos/cotizaciones/más vendido/garantías/resumen, y respuesta clara cuando no entiende. El reconocimiento de preguntas y periodos (21 preguntas, 11 periodos, semanas de lunes a domingo, enero → diciembre del año anterior) tiene pruebas unitarias en `assistant.intents.spec.ts`.
- **Reportes**: vendido ≠ cobrado, canceladas excluidas, agrupación por día local (incluye horario de verano histórico), CSV, más vendidos, saldos por cliente, periodo inválido, dashboard por diferencias, búsqueda global con ruta de PDF.

### Base de pruebas no destructiva

`test/global-setup.ts` solo ejecuta `prisma migrate deploy` (nunca borra) y exige que el nombre de la base contenga "test". Cada corrida usa datos únicos (sufijo `RUN`, teléfonos aleatorios, un día pasado único para reportes), por lo que las pruebas no dependen de una base vacía. La base `ecosur_test` crece con el tiempo; si quieres vaciarla manualmente:

```bash
# ¡Borra todos los datos de ecosur_test!
docker exec ecosur-postgres psql -U ecosur -d postgres -c "DROP DATABASE ecosur_test;" -c "CREATE DATABASE ecosur_test;"
```

## Matriz de cobertura (etapa 2.6)

Cruza la checklist manual ([PRUEBAS_2.6.md](PRUEBAS_2.6.md)) con las pruebas automatizadas.
**Auto** = regla verificada por pruebas automatizadas (servidor o lógica de la app). **Manual** = lo que solo se comprueba en el teléfono: pantallas, navegación, cámara, compartir, permisos y la red real.

| # | Área | Auto (qué cubre) | Manual confirmada | Manual pendiente |
|---|---|---|---|---|
| — | Conexión desde Expo Go | Dirección del servidor, túnel, `/health` (móvil) | ✅ Conecta (LAN) | — |
| 1 | Sesión | Login, rotación, reutilización, bloqueo (e2e) · restaurar al reabrir, cerrar sesión, renovación compartida, sesión conservada sin red/5xx/tiempo agotado, cierre solo si el servidor rechaza el token, sin bucles (móvil) | ✅ Iniciar sesión | Reabrir la app sin pedir contraseña · Cerrar sesión · Corte de Wi‑Fi con el token vencido |
| 2 | Clientes | Alta, validación, duplicados, búsqueda, desactivar; sin cotizar ni vender a desactivados (e2e) | — | Formulario, aviso de duplicado en pantalla, edición |
| 3 | Catálogo | Precios exactos, bitácora, imagen (e2e) | — | Alta desde el teléfono |
| 4 | Cotizaciones | Cálculo en servidor, snapshots, estados, folios concurrentes (e2e) · conceptos enviados (móvil) | — | Totales en vivo, emitir |
| 5 | PDF | Cada PDF responde `application/pdf` con sesión (e2e) | ✅ Al menos un PDF generado | Contenido visual, compartir por WhatsApp |
| 6 | Ventas | Conversión única (5 simultáneas → 1), idempotencia (e2e) | — | Botón "Convertir" repetido |
| 7 | Pagos | Parciales, sobrepago, concurrencia, cancelación, método inactivo, fecha futura (e2e) | — | Flujo y comprobante en pantalla |
| 8 | Órdenes de servicio | Estados, orden cerrada inmodificable, fotos autenticadas, materiales (e2e) | — | Cámara/galería y permisos, completar con confirmación |
| 9 | Garantías | Estados calculados, sugerencias, fechas, vínculos de otro cliente, anulada inmodificable (e2e) | — | Alta desde orden y venta, PDF |
| 10 | Incidencias | Alta y resolución (e2e) | — | Pantalla |
| 11 | Reportes y CSV | Vendido ≠ cobrado, zona horaria, CSV, escape y neutralización de fórmulas (e2e + unitarias) | — | Compartir CSV, abrir en Excel (teléfono `+52…` como texto) |
| 12 | Búsqueda global | Resultados con ruta de PDF (e2e) | — | Navegación desde resultados |
| 13 | Configuración | Negocio, impuestos, opciones, folios (e2e) | — | Método de pago y pie de página desde el teléfono |
| 14 | Persistencia | Datos en PostgreSQL (toda la suite) | ✅ Datos compartidos entre celular y PC | Tras reiniciar el servidor |
| 15 | Sin conexión | Mensajes y tiempos límite (móvil) | — | Modo avión y "Reintentar" |

## Huecos y defectos (revisión 2026-10-25, corregidos 2026-10-27)

Revisión de las reglas del código sin prueba que podían causar problemas de datos o errores funcionales importantes. Los cinco huecos quedaron cubiertos con pruebas. Dos revelaron **defectos**, que se documentaron primero con pruebas de "falla esperada" y se **corrigieron el 2026-10-27**; esas pruebas ahora son normales.

| # | Hueco | Riesgo | Prueba | Estado |
|---|---|---|---|---|
| 1 | **DEFECTO 1:** CSV sin neutralizar fórmulas | Un teléfono `+52 55…` o un nombre que empieza con `=`, `+`, `-` o `@` se exportaba tal cual: Excel lo tomaba como fórmula (`#¿NOMBRE?`, número alterado o fórmula ejecutada). Afectaba los reportes de saldos (cliente y teléfono) y de más vendidos (descripción). | `backend/src/modules/reports/csv.spec.ts` (11) · `reports.e2e-spec.ts` (CSV de saldos de punta a punta) | ✅ Corregido |
| 2 | Pagos con método desactivado o inexistente, o con fecha futura | Ingresos asignados a métodos dados de baja o fechados a futuro, que descuadran los reportes por día. | `sales-payments.e2e-spec.ts` | ✅ Cubierto (sin defecto) |
| 3 | Cotizar o vender a un cliente desactivado | Documentos nuevos para clientes dados de baja. | `customers-catalog.e2e-spec.ts` | ✅ Cubierto (sin defecto) |
| 4 | Garantía vinculada a la venta o al concepto de otro cliente; edición de garantías anuladas | Constancias con datos cruzados entre clientes; cambios en garantías ya anuladas. | `services-warranties.e2e-spec.ts` | ✅ Cubierto (sin defecto) |
| 5 | **DEFECTO 2:** sesión cerrada al fallar la renovación del token | `refreshSession()` no cerraba la sesión ante un fallo de red, pero `request()` seguía con el 401 original y llamaba a `signOut()`: un corte de Wi‑Fi o un 503 justo al renovar (cada 15 min) sacaba al usuario. | `mobile/src/__tests__/session.test.ts` (26) | ✅ Corregido |

**Corrección del defecto 1** (`toCsv` y `neutralizeFormula` en `backend/src/modules/reports/reports.service.ts`): a los textos que empiezan con `=`, `+`, `-`, `@` (o sus variantes de ancho completo), incluso tras espacios, caracteres de control o invisibles, o que empiezan con tabulador o retorno de carro, se les antepone `'`. Excel los muestra como texto (el teléfono `+52 55 1234 5678` aparece como `'+52 55 1234 5678` en un editor de texto y como texto en Excel). Los importes negativos simples (`-150.00`) y los números no se tocan; comillas, comas y saltos de línea se siguen escapando igual.

**Corrección del defecto 2** (`refreshSession()` y `request()` en `mobile/src/lib/api.ts`):
- Cierra la sesión solo cuando el servidor rechaza el refresh token: 401 (`REFRESH_INVALID`), o 400/403 (un token que nunca volverá a servir), o si no hay refresh token guardado.
- Sin red, tiempo agotado, 5xx, 429 o una respuesta ilegible: **conserva la sesión** y muestra el error (`NETWORK_ERROR` o `SESSION_REFRESH_UNAVAILABLE`); la siguiente acción vuelve a intentar la renovación.
- Sin bucles: una sola renovación compartida entre solicitudes simultáneas y un único reintento por solicitud; si el token recién renovado también recibe 401, se cierra la sesión.
- Se corrigió además un defecto latente encontrado al probar: si no había refresh token, la renovación salía antes del `finally` y su resultado quedaba guardado, de modo que tras volver a iniciar sesión el siguiente 401 cerraba la sesión sin intentar renovar.

Otras observaciones sin cambio:
- Se pueden registrar incidencias en una garantía anulada (`addClaim` no lo impide). Puede ser intencional (dejar constancia del reclamo); requiere decisión del negocio.

## Limitaciones conocidas de las pruebas

- No hay pruebas automatizadas de interfaz (navegación/pantallas) en el móvil; solo de lógica.
- No se ha probado en un dispositivo físico desde este entorno.
- No hay pruebas de carga.
