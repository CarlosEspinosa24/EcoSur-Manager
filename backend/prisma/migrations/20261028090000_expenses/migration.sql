-- Gastos del negocio, categorías de gastos y costo unitario en los conceptos de venta.
-- Solo agrega tablas y columnas: no modifica ni borra datos existentes.

-- AlterEnum
ALTER TYPE "FolioType" ADD VALUE 'EXPENSE';

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('VALID', 'CANCELLED');

-- AlterTable
ALTER TABLE "sale_items" ADD COLUMN     "unit_cost" DECIMAL(12,2);

-- CreateTable
CREATE TABLE "expense_categories" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "is_merchandise" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL,
    "folio" TEXT NOT NULL,
    "category_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "expense_date" DATE NOT NULL,
    "payment_method_id" UUID,
    "method_name" TEXT,
    "supplier" TEXT,
    "reference" TEXT,
    "notes" TEXT,
    "sale_id" UUID,
    "service_order_id" UUID,
    "receipt_path" TEXT,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'VALID',
    "client_request_id" TEXT,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancel_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "expense_categories_name_key" ON "expense_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_folio_key" ON "expenses"("folio");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_client_request_id_key" ON "expenses"("client_request_id");

-- CreateIndex
CREATE INDEX "expenses_status_expense_date_idx" ON "expenses"("status", "expense_date");

-- CreateIndex
CREATE INDEX "expenses_category_id_idx" ON "expenses"("category_id");

-- CreateIndex
CREATE INDEX "expenses_sale_id_idx" ON "expenses"("sale_id");

-- CreateIndex
CREATE INDEX "expenses_service_order_id_idx" ON "expenses"("service_order_id");

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_payment_method_id_fkey" FOREIGN KEY ("payment_method_id") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_service_order_id_fkey" FOREIGN KEY ("service_order_id") REFERENCES "service_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Restricciones de integridad (segunda línea de defensa; el servidor valida primero).
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_amount_pos" CHECK ("amount" > 0);
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_unit_cost_nonneg" CHECK ("unit_cost" IS NULL OR "unit_cost" >= 0);

-- Categorías iniciales (las mismas que prisma/seed-base.ts). No duplica si ya existen.
-- El formato de folio GTO no se inserta aquí: PostgreSQL no permite usar el valor EXPENSE recién
-- agregado en la misma transacción. El servidor usa "GTO" por defecto hasta que se configure.
INSERT INTO "expense_categories" ("id", "name", "is_merchandise", "sort_order", "updated_at") VALUES
  (gen_random_uuid(), 'Compra de equipos para venta', true, 0, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Material de instalación', false, 1, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Herramienta y equipo de trabajo', false, 2, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Combustible y transporte', false, 3, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Mantenimiento de vehículos', false, 4, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Sueldos y mano de obra', false, 5, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Renta y servicios (luz, agua, internet)', false, 6, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Publicidad y promoción', false, 7, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Comisiones bancarias', false, 8, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Impuestos y trámites', false, 9, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Comida y viáticos', false, 10, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Otros gastos', false, 11, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;
