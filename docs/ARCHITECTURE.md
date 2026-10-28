# Arquitectura

## Vista general

```
┌──────────────────────┐   HTTPS + JSON (Bearer JWT)   ┌───────────────────────┐    Prisma (pg)   ┌──────────────┐
│  App Android (Expo)  │ ────────────────────────────▶ │   API NestJS /api/v1  │ ───────────────▶ │ PostgreSQL 17│
│  React Query, Router │ ◀──────────────────────────── │  validación, reglas,  │                  └──────────────┘
│  SecureStore tokens  │      PDF / imágenes privadas  │  PDF, auditoría       │ ──▶ almacenamiento privado (logo, fotos)
└──────────────────────┘                               └───────────────────────┘
```

- **Una sola fuente de verdad**: todos los importes, estados y reglas viven en el servidor. La app solo muestra y captura; incluso la vista previa de totales al cotizar la calcula el servidor (`POST /quotes/preview`).
- **Nada crítico solo en el teléfono**: la app no guarda datos de negocio localmente (solo la sesión, cifrada).

## Backend (`backend/src`)

| Carpeta | Responsabilidad |
|---|---|
| `main.ts`, `setup-app.ts` | Arranque: Helmet, CORS, prefijo `/api/v1`, `ValidationPipe` global (whitelist + forbidNonWhitelisted), Swagger opcional |
| `config/` | Validación de variables de entorno (falla al arrancar si falta algo) |
| `prisma/` | `PrismaService` (Prisma 7 con *driver adapter* `pg`) |
| `common/` | Errores uniformes (`AllExceptionsFilter`), guard JWT global, decoradores, validadores de DTO, **reglas de cálculo** (`pricing/`), dinero (`money/`), fechas con zona horaria (`dates/`), etiquetas |
| `modules/auth` | Login, refresh con rotación, logout, cambio de contraseña |
| `modules/settings` | Datos del negocio, logotipo, impuestos, métodos de pago, formatos de folio |
| `modules/shared` | Folios atómicos, bitácora de auditoría, almacenamiento de archivos, constructor de conceptos, snapshots |
| `modules/customers` · `catalog` · `quotes` · `sales` · `service-orders` · `warranties` | Módulos de negocio |
| `modules/documents` | Generador PDF común + 5 documentos |
| `modules/reports` | Dashboard, reportes (con CSV) y búsqueda global |
| `modules/health` | `GET /health` (API + BD) |

Cada módulo sigue el patrón NestJS: **DTO** (validación con class-validator) → **Controller** (HTTP) → **Service** (reglas y Prisma).

### Flujo de una solicitud

1. `ThrottlerGuard` limita la frecuencia (300/min general; 5/min en login).
2. `JwtAuthGuard` (global) exige `Authorization: Bearer <token>` salvo en rutas `@Public()` y verifica que el usuario siga activo.
3. `ValidationPipe` transforma y valida el DTO; rechaza propiedades desconocidas.
4. El servicio aplica reglas, usa **transacciones** cuando toca varias tablas y registra auditoría.
5. Cualquier error se convierte en `{ statusCode, code, message, details?, path, timestamp }`.

### Estrategias transversales

- **Dinero**: `Decimal(12,2)` en BD; en código `Prisma.Decimal` (decimal.js); en JSON como texto (`"1500.5"`). Redondeo half‑up por renglón.
- **Fechas**: instantes en UTC (`timestamptz`); los cortes de día/mes se calculan con la zona del negocio (`America/Mexico_City`, configurable). Fechas sin hora (vigencias, garantías) como `date`.
- **Snapshots**: los renglones de cotización/venta copian descripción, precio, descuento e impuesto; al emitir se fijan los datos del cliente y del negocio.
- **Concurrencia e idempotencia**: folios con `INSERT … ON CONFLICT DO UPDATE`; cambios de estado condicionados (`updateMany where status = X`); `SELECT … FOR UPDATE` al registrar pagos; `quote_id` único en ventas; `client_request_id` único en ventas directas y pagos.
- **Auditoría**: tabla `audit_logs` con quién, qué entidad, acción y datos relevantes.

## App móvil (`mobile/src`)

| Carpeta | Responsabilidad |
|---|---|
| `app/` | Rutas (Expo Router). `_layout.tsx` protege rutas con `Stack.Protected`; `(app)/(tabs)` = 5 pestañas; resto = detalles y formularios |
| `components/ui/` | Sistema visual reutilizable: pantalla, botones 48dp, tarjetas, campos, selectores, fechas, listas, estados de carga/error/vacío, diálogos |
| `components/domain/` | Componentes de negocio: formularios, selector de cliente/catálogo, editor de conceptos, acciones de PDF, historial |
| `lib/api.ts` | Cliente HTTP: token, renovación automática *single‑flight*, errores tipados |
| `lib/session.ts` | Sesión (Zustand) con tokens en **SecureStore** |
| `lib/queries.ts` | React Query: caché, reintentos solo en fallas de red, mutaciones con manejo de errores |
| `lib/documents.ts` | Descarga autenticada de PDF/CSV, abrir con visor y compartir (WhatsApp, etc.) |
| `theme/` | Colores (verdes/oscuros con contraste AA), espaciado, tipografía |

## Preparación para módulos futuros

- **Catálogo público (M)**: `catalog_items.is_public` ya existe. Se implementaría como un módulo `public-catalog` con rutas `@Public()` y un DTO de salida que **solo** exponga nombre, descripción, categoría, imagen y (si el negocio lo decide) precio — nunca `cost`, `internalNotes` ni datos de clientes. Con límite de solicitudes propio.
- **Asistente interno (implementado, sin IA)**: módulo `assistant` con `GET /assistant/answer?q=`. Reconoce la intención y el periodo por palabras clave (`assistant.intents.ts`, funciones puras con pruebas unitarias) y reutiliza `ReportsService` y `FinanceService`, así que sus cifras coinciden con los reportes. Solo lectura y con sesión.
- **Asistente para clientes o con IA (N)**: un asistente público consumiría el DTO del catálogo público como única fuente; respuestas sobre precios definitivos se remiten a cotización. Una versión con IA podría reemplazar solo la detección de intención y reutilizar las mismas respuestas. Requiere autorización de costos, límites de uso y registro de consultas. No implementado.
