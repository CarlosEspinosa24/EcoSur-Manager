# API REST

- Base: `http://<host>:3000/api/v1` (producción: `https://<dominio>/api/v1`).
- Documentación interactiva: **Swagger** en `/api/docs` (activar con `SWAGGER_ENABLED=true`; recomendado desactivarlo en producción).
- Colección lista para usar: [`docs/api.http`](api.http) (extensión *REST Client* de VS Code).

## Convenciones

| Tema | Regla |
|---|---|
| Autenticación | `Authorization: Bearer <accessToken>` en todas las rutas salvo `/health`, `/auth/login`, `/auth/refresh`, `/auth/logout` |
| Formato | JSON UTF‑8. Propiedades desconocidas → `400` |
| Dinero | Texto decimal: enviar `"1500.50"` (o número), se recibe `"1500.5"`. Nunca calcular importes en el cliente |
| Fechas | Instantes ISO 8601 en UTC (`2026-10-28T16:00:00.000Z`); fechas sin hora `AAAA-MM-DD` |
| Paginación | `?page=1&pageSize=20&q=texto` → `{ items, total, page, pageSize }` (máx. 100) |
| Errores | `{ statusCode, code, message, details?, path, timestamp }`. `code` es estable (ej. `QUOTE_NOT_EDITABLE`) |
| Idempotencia | Ventas directas y pagos requieren `clientRequestId` (UUID generado por la app); repetirlo devuelve el mismo registro |
| Límites | 300 solicitudes/min por IP; login 5/min; bloqueo de cuenta 15 min tras 5 intentos fallidos |

Códigos HTTP: `200/201` éxito · `204` sin contenido · `400` validación · `401` sesión · `404` no existe · `409` conflicto de estado/duplicado · `422` regla de negocio (ej. pago mayor al saldo) · `429` demasiadas solicitudes.

## Endpoints

### Salud y autenticación
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` | API y base de datos disponibles (público) |
| POST | `/auth/login` | `{ email, password }` → `{ accessToken, refreshToken, expiresIn, user }` |
| POST | `/auth/refresh` | `{ refreshToken }` → tokens nuevos (rota el refresh token) |
| POST | `/auth/logout` | `{ refreshToken }` → revoca la sesión |
| GET | `/auth/me` | Usuario autenticado |
| POST | `/auth/change-password` | `{ currentPassword, newPassword }` (cierra otras sesiones) |

### Configuración
| Método | Ruta | Descripción |
|---|---|---|
| GET/PATCH | `/settings/business` | Datos del negocio, moneda, zona horaria, vigencia, condiciones predeterminadas y opciones rápidas para cotizar (`installationOptions`, `noteOptions`) |
| POST/GET/DELETE | `/settings/business/logo` | Subir (multipart `file`), descargar o quitar el logotipo |
| GET/POST | `/settings/tax-rates` | Listar (`?includeInactive=true`) / crear `{ name, rate: "0.16", isDefault }` |
| PATCH | `/settings/tax-rates/:id` | Editar, activar/desactivar, predeterminar |
| GET/POST | `/settings/payment-methods` | Listar / crear |
| PATCH | `/settings/payment-methods/:id` | Editar / activar / desactivar |
| GET/PUT | `/settings/folio-formats` | Ver / cambiar prefijo `{ type, prefix, padding }` |

### Clientes
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/customers?q=&status=active\|inactive\|all` | Buscar por nombre, teléfono o correo |
| POST | `/customers` | Crear. `409 CUSTOMER_POSSIBLE_DUPLICATE` si coincide teléfono/correo; reenviar con `allowDuplicate: true` para confirmar |
| GET | `/customers/:id` | Detalle con `balance` y conteos |
| GET | `/customers/:id/history` | Cotizaciones, ventas, pagos, servicios y garantías |
| PATCH | `/customers/:id` | Editar |
| PATCH | `/customers/:id/active` | `{ isActive }` desactivar/reactivar (no hay borrado) |

### Catálogo
| Método | Ruta | Descripción |
|---|---|---|
| GET/POST | `/catalog/categories` | Categorías |
| PATCH | `/catalog/categories/:id` | Editar |
| GET | `/catalog/items?q=&type=&categoryId=&status=ACTIVE\|UNAVAILABLE\|DISCONTINUED\|all` | Artículos |
| POST | `/catalog/items` | Crear producto/servicio |
| GET/PATCH | `/catalog/items/:id` | Detalle / editar (el cambio de precio queda en bitácora y no altera documentos) |
| POST/GET/DELETE | `/catalog/items/:id/image` | Imagen opcional |

### Cotizaciones
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/quotes?status=&customerId=&from=&to=&q=` | Lista (marca vencidas automáticamente) |
| POST | `/quotes/preview` | `{ items }` → importes calculados sin guardar |
| POST | `/quotes` | Crear borrador `{ customerId, items[], validUntil?, notes?, terms?, installationDetails?, installationAddress? }` |
| GET | `/quotes/:id` · `/quotes/:id/history` | Detalle · historial |
| PATCH | `/quotes/:id` | Editar borrador (`items` reemplaza todos) |
| POST | `/quotes/:id/issue` | Emitir (congela cliente y negocio) |
| POST | `/quotes/:id/status` | `{ status: ACCEPTED \| REJECTED }` |
| POST | `/quotes/:id/cancel` | `{ reason }` |
| POST | `/quotes/:id/duplicate` | Nuevo borrador con los mismos conceptos |
| GET | `/quotes/:id/pdf` | PDF |

**Concepto (`items[]`)**: `{ catalogItemId?, itemType?, description?, unit?, quantity, unitPrice?, discountType?: NONE|PERCENT|AMOUNT, discountValue?, taxRateId? }`. Con `catalogItemId`, lo omitido se toma del catálogo. `taxRateId` omitido = impuesto predeterminado; `null` = sin impuesto.

### Ventas y pagos
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/sales?status=&paymentStatus=&customerId=&from=&to=&q=` | Lista |
| POST | `/sales/from-quote/:quoteId` | Convertir cotización aceptada (idempotente) |
| POST | `/sales` | Venta directa `{ customerId, clientRequestId, items[], saleDate?, notes? }` |
| GET | `/sales/:id` · `/sales/:id/history` · `/sales/:id/pdf` | Detalle · historial · nota de venta |
| POST | `/sales/:id/cancel` | `{ reason }` (requiere no tener pagos válidos) |
| GET | `/payments?saleId=&customerId=&status=&from=&to=&q=` | Lista |
| POST | `/payments` | `{ saleId, clientRequestId, amount, paymentMethodId, paidAt?, reference?, notes? }`. `422 PAYMENT_EXCEEDS_BALANCE` si excede el saldo |
| GET | `/payments/:id` · `/payments/:id/pdf` | Detalle · comprobante |
| POST | `/payments/:id/cancel` | `{ reason }` (recalcula el saldo) |
| GET | `/sales/:id/profit` | Utilidad de la venta: importe sin impuestos − costo de los conceptos − gastos ligados (a la venta o a sus órdenes) |

### Gastos
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/expenses?status=&categoryId=&paymentMethodId=&saleId=&serviceOrderId=&from=&to=&q=` | Lista paginada; `totalAmount` = suma del filtro (solo válidos, salvo `status=CANCELLED`) |
| POST | `/expenses` | `{ clientRequestId, amount, categoryId, description, expenseDate?, paymentMethodId?, supplier?, reference?, notes?, saleId?, serviceOrderId? }`. Folio `GTO-AÑO-0001`; idempotente; la fecha no puede ser futura |
| GET/PATCH | `/expenses/:id` | Detalle / corregir un gasto válido (la bitácora guarda valor anterior y nuevo) |
| GET | `/expenses/:id/history` | Historial |
| POST | `/expenses/:id/cancel` | `{ reason }`. `409 EXPENSE_ALREADY_CANCELLED`; un gasto cancelado ya no se modifica (`409 EXPENSE_CANCELLED`) |
| POST/GET/DELETE | `/expenses/:id/receipt` | Foto del ticket o factura (multipart `file`, JPG/PNG/WEBP, máx. 5 MB) |
| GET/POST | `/settings/expense-categories[?includeInactive=true]` | Categorías `{ name, isMerchandise?, sortOrder? }`. `409 EXPENSE_CATEGORY_EXISTS` |
| PATCH | `/settings/expense-categories/:id` | `{ name?, isMerchandise?, sortOrder?, isActive? }` |

### Órdenes de servicio
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/service-orders?status=open\|PENDING\|…&type=&customerId=&from=&to=&q=` | Ordenadas por fecha programada |
| POST | `/service-orders` | Crear (con `scheduledAt` queda programada). `materials[]`: `{ catalogItemId?, description?, quantity, unit?, unitPrice? }`; con `catalogItemId` se copia el precio del catálogo |
| GET/PATCH | `/service-orders/:id` | Detalle / editar datos generales |
| GET | `/service-orders/:id/history` · `/service-orders/:id/pdf` | Historial · PDF |
| POST | `/service-orders/:id/schedule` | `{ scheduledAt, assignedTo? }` programar/reprogramar |
| POST | `/service-orders/:id/start` | En proceso |
| POST | `/service-orders/:id/complete` | `{ confirm: true, workPerformed, completedAt? }` |
| POST | `/service-orders/:id/cancel` | `{ reason }` |
| POST/GET/DELETE | `/service-orders/:id/photos[/:photoId]` | Evidencias (multipart `file`, `caption`) |

### Garantías
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/warranties?state=active\|expiring\|expired\|void\|all&type=&customerId=&expiringDays=30` | Lista con `effectiveStatus` |
| GET | `/warranties/suggestions/sale/:saleId` | Propuestas según meses capturados en el catálogo |
| POST | `/warranties` | `{ customerId, type, startDate, endDate? \| durationMonths?, itemDescription?, saleId?, saleItemId?, serviceOrderId?, coverage?, … }` |
| GET/PATCH | `/warranties/:id` | Detalle / editar |
| GET | `/warranties/:id/history` · `/warranties/:id/pdf` | Historial · constancia |
| POST | `/warranties/:id/void` | `{ reason }` |
| POST | `/warranties/:id/claims` | Incidencia `{ description, serviceOrderId?, reportedAt? }` |
| PATCH | `/warranties/:id/claims/:claimId` | `{ status, resolution? }` |

### Dashboard, reportes y búsqueda
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/dashboard?from=&to=` | Vendido vs. cobrado (hoy y periodo), cotizaciones, saldo por cobrar, servicios, garantías por vencer, gastos (hoy y periodo) y `netCashFlow` (cobrado − gastos del periodo) |
| GET | `/reports/sales?from=&to=&groupBy=day\|month&format=json\|csv` | Ventas registradas |
| GET | `/reports/income?…` | Ingresos cobrados por periodo y método |
| GET | `/reports/receivables?format=` | Saldos por cliente |
| GET | `/reports/top-items?from=&to=&limit=` | Más vendidos |
| GET | `/reports/quotes?from=&to=` | Cotizaciones por estado y conversión |
| GET | `/reports/service-orders?from=&to=` | Completadas y pendientes |
| GET | `/reports/profit?from=&to=&format=json\|csv` | Utilidad: ventas sin impuestos − costo de lo vendido − gastos de operación. Avisa de productos vendidos sin costo |
| GET | `/reports/cash-flow?from=&to=&groupBy=&format=` | Entradas (pagos) y salidas (gastos) por periodo, acumulado y por método |
| GET | `/reports/expenses?from=&to=&groupBy=&format=` | Gastos por periodo, categoría y método. CSV: un renglón por gasto |
| GET | `/search?q=` | Búsqueda global (incluye `pdfPath` de cada documento; también gastos por folio, descripción, proveedor o referencia) |

### Asistente
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/assistant/answer?q=` | Responde una pregunta en español (2 a 200 caracteres) sobre ventas, cobros, saldos, gastos, utilidad, flujo, lo más vendido, cotizaciones, órdenes o garantías. Sin IA: reconoce palabras clave y el periodo. Devuelve `intent` (`null` si no entendió), `title`, `period` (`{ from, to, label }` o `null`), `summary`, `facts` (`{ label, value }` ya formateados), `items` (hasta 10, con `link: { kind, id }` opcional; `kind` ∈ `sale`, `customer`, `serviceOrder`, `warranty`, `quote`) y `note` opcional. Solo lectura |
