# Base de datos

PostgreSQL 17 administrado con Prisma 7. Esquema: [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma).

## Migraciones

| Migración | Contenido |
|---|---|
| `20261023184301_init` | Todas las tablas, enums, llaves foráneas e índices |
| `20261023184329_check_constraints` | Restricciones `CHECK` (importes no negativos, saldo = total − pagado, descuento ≤ subtotal, fechas de garantía ordenadas, configuración única…) |
| `20261023222709_quote_options` | Opciones rápidas configurables para cotizar (`installation_options`, `note_options`) |
| `20261023224456_material_unit_price` | Precio unitario de referencia en materiales de órdenes de servicio |
| `20261028090000_expenses` | Gastos (`expenses`), categorías (`expense_categories`, con las 12 iniciales), folio `EXPENSE` y costo unitario en `sale_items.unit_cost`. Solo agrega; no modifica datos existentes |

Comandos (en `backend/`):

```bash
npx prisma migrate dev --name <cambio>   # desarrollo: crea y aplica una migración nueva
npx prisma migrate deploy                # producción/pruebas: aplica pendientes (no borra datos)
npx prisma studio                        # explorador visual de datos
```

> `prisma migrate reset` **borra todos los datos**. Úsalo solo en desarrollo y sabiendo lo que haces.

## Convenciones

- IDs UUID v4. Tablas y columnas en `snake_case`.
- Dinero `numeric(12,2)`, cantidades `numeric(12,3)`, tasas `numeric(7,4)` (0.1600 = 16 %).
- Instantes `timestamptz` (UTC); fechas sin hora `date`.
- Los documentos guardan **snapshots**: renglones copiados y, al emitir, datos del cliente (`customer_snapshot`) y del negocio (`business_snapshot`).

## Diagrama entidad‑relación

```mermaid
erDiagram
  users ||--o{ refresh_tokens : "tiene"
  users ||--o{ audit_logs : "realiza"

  customers ||--o{ quotes : ""
  customers ||--o{ sales : ""
  customers ||--o{ payments : ""
  customers ||--o{ service_orders : ""
  customers ||--o{ warranties : ""

  categories ||--o{ catalog_items : "agrupa"
  catalog_items ||--o{ quote_items : "origen (opcional)"
  catalog_items ||--o{ sale_items : "origen (opcional)"
  catalog_items ||--o{ warranties : ""
  catalog_items ||--o{ service_order_materials : ""

  quotes ||--|{ quote_items : "conceptos"
  quotes ||--o| sales : "se convierte en (única)"
  quotes ||--o{ quotes : "duplicada de"

  sales ||--|{ sale_items : "conceptos"
  sales ||--o{ payments : "abonos"
  sales ||--o{ service_orders : ""
  sales ||--o{ warranties : ""
  sale_items ||--o{ warranties : ""
  payment_methods ||--o{ payments : ""

  service_orders ||--o{ service_order_materials : "materiales"
  service_orders ||--o{ service_order_photos : "evidencias"
  service_orders ||--o{ warranties : ""
  service_orders ||--o{ warranty_claims : ""

  warranties ||--o{ warranty_claims : "incidencias"

  quotes {
    uuid id PK
    text folio UK
    enum status "DRAFT SENT ACCEPTED REJECTED EXPIRED CANCELLED"
    date valid_until
    numeric total
    jsonb customer_snapshot
  }
  sales {
    uuid id PK
    text folio UK
    uuid quote_id UK "nullable"
    text client_request_id UK "idempotencia"
    enum payment_status "PENDING PARTIAL PAID"
    numeric total
    numeric amount_paid
    numeric balance
  }
  payments {
    uuid id PK
    text folio UK
    numeric amount
    enum status "VALID CANCELLED"
    text client_request_id UK
  }
  warranties {
    uuid id PK
    enum type "MANUFACTURER WORKMANSHIP"
    date start_date
    date end_date "nullable"
    enum status "ACTIVE VOID"
  }
```

Tablas de configuración sin relaciones: `business_settings` (fila única id=1), `tax_rates`, `folio_formats`, `folio_counters`.

### Gastos (2026-10-28)

- `expenses`: folio `GTO-AÑO-0001`, `category_id`, `description`, `amount` (> 0), `expense_date` (`date`), método de pago opcional (`payment_method_id` + `method_name` copiado), `supplier`, `reference`, `notes`, `receipt_path` (foto), vínculo opcional a `sale_id` u `service_order_id`, `status` VALID/CANCELLED con motivo, `client_request_id` único (idempotencia). Nunca se borran.
- `expense_categories`: nombre único, `is_merchandise` (compra de mercancía para revender: cuenta en el flujo de efectivo, no como gasto en la utilidad), orden y activa/inactiva.
- `sale_items.unit_cost`: costo del catálogo copiado al vender (privado). Las ventas anteriores a esta columna usan el costo actual del catálogo.

## Índices principales

- Búsquedas: `customers(name)`, `customers(phone_normalized)`, `customers(email)`, `catalog_items(name)`.
- Listas por estado/fecha: `quotes(status, valid_until)`, `sales(sale_date)`, `sales(status, payment_status)`, `payments(status, paid_at)`, `service_orders(status, scheduled_at)`, `warranties(status, end_date)`, `expenses(status, expense_date)`.
- Llaves foráneas indexadas en todas las tablas hijas; `audit_logs(entity_type, entity_id)`.

## Respaldos

En la PC local (Windows): `npm run backup`, respaldo diario programado y restauración probada. Guía completa en [BACKUPS.md](BACKUPS.md).

En un servidor Linux: ver [DEPLOYMENT.md](DEPLOYMENT.md#respaldos-y-restauración) (`scripts/backup-db.sh`).
