-- Restricciones de integridad que Prisma no expresa en el esquema.
-- El servidor valida primero; estas reglas son una segunda línea de defensa.

ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_sale_price_nonneg" CHECK ("sale_price" >= 0);
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_cost_nonneg" CHECK ("cost" IS NULL OR "cost" >= 0);

ALTER TABLE "tax_rates" ADD CONSTRAINT "tax_rates_rate_range" CHECK ("rate" >= 0 AND "rate" <= 1);

ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_quantity_pos" CHECK ("quantity" > 0);
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_unit_price_nonneg" CHECK ("unit_price" >= 0);
ALTER TABLE "quote_items" ADD CONSTRAINT "quote_items_discount_nonneg" CHECK ("discount_amount" >= 0 AND "discount_amount" <= "subtotal");

ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_quantity_pos" CHECK ("quantity" > 0);
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_unit_price_nonneg" CHECK ("unit_price" >= 0);
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_discount_nonneg" CHECK ("discount_amount" >= 0 AND "discount_amount" <= "subtotal");

ALTER TABLE "sales" ADD CONSTRAINT "sales_total_nonneg" CHECK ("total" >= 0);
ALTER TABLE "sales" ADD CONSTRAINT "sales_amount_paid_range" CHECK ("amount_paid" >= 0 AND "amount_paid" <= "total");
ALTER TABLE "sales" ADD CONSTRAINT "sales_balance_consistent" CHECK ("balance" = "total" - "amount_paid");

ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_pos" CHECK ("amount" > 0);

ALTER TABLE "service_order_materials" ADD CONSTRAINT "som_quantity_pos" CHECK ("quantity" > 0);

ALTER TABLE "warranties" ADD CONSTRAINT "warranties_dates_order" CHECK ("end_date" IS NULL OR "end_date" >= "start_date");

ALTER TABLE "business_settings" ADD CONSTRAINT "business_settings_singleton" CHECK ("id" = 1);
