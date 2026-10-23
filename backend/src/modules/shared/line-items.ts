import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import type { QuoteItem, SaleItem } from '../../generated/prisma/client.js';
import { CatalogItemType, DiscountType } from '../../generated/prisma/client.js';
import { PrismaTx } from '../../prisma/prisma.service.js';
import {
  IsDiscountValue,
  IsMoney,
  IsQuantity,
  OptionalText,
  Trim,
} from '../../common/dto/validators.js';
import { badRequest } from '../../common/errors.js';
import { computeLine, computeTotals, PricingError } from '../../common/pricing/pricing.js';
import { dec } from '../../common/money/money.js';

/**
 * Renglón enviado por la app para cotizaciones y ventas directas.
 * - Con `catalogItemId`: los campos omitidos se toman del catálogo (precio, descripción, unidad...).
 * - Sin `catalogItemId`: es un concepto personalizado y requiere descripción, tipo y precio.
 */
export class LineItemInputDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() catalogItemId?: string | null;

  @ApiPropertyOptional({ enum: ['PRODUCT', 'SERVICE'] })
  @IsOptional()
  @IsIn(['PRODUCT', 'SERVICE'])
  itemType?: CatalogItemType;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional() @OptionalText(80) brand?: string | null;
  @ApiPropertyOptional() @OptionalText(80) model?: string | null;
  @ApiPropertyOptional() @OptionalText(30) unit?: string | null;

  @ApiProperty({ example: '1' }) @IsQuantity() quantity: string;

  @ApiPropertyOptional({
    example: '12999.00',
    description: 'Si se omite se usa el precio del catálogo. No modifica el catálogo.',
  })
  @IsOptional()
  @IsMoney()
  unitPrice?: string;

  @ApiPropertyOptional({ enum: ['NONE', 'PERCENT', 'AMOUNT'] })
  @IsOptional()
  @IsIn(['NONE', 'PERCENT', 'AMOUNT'])
  discountType?: DiscountType;

  @ApiPropertyOptional({ example: '10' }) @IsOptional() @IsDiscountValue() discountValue?: string;

  @ApiPropertyOptional({
    description:
      'Impuesto configurado a aplicar. Omitido = impuesto predeterminado (si existe). null = sin impuesto.',
  })
  @IsOptional()
  @IsUUID()
  taxRateId?: string | null;
}

/** Datos listos para guardarse en quote_items / sale_items. */
export interface BuiltLine {
  position: number;
  catalogItemId: string | null;
  itemType: CatalogItemType;
  description: string;
  brand: string | null;
  model: string | null;
  unit: string;
  quantity: string;
  unitPrice: string;
  catalogUnitPrice: string | null;
  discountType: DiscountType;
  discountValue: string;
  discountAmount: string;
  taxName: string | null;
  taxRate: string;
  subtotal: string;
  taxAmount: string;
  total: string;
}

export const MAX_LINES = 100;

/**
 * Valida y calcula los renglones en el servidor (única fuente de verdad de importes).
 * Copia descripción, precios e impuesto al documento: cambios futuros en el catálogo
 * o en los impuestos no alteran lo ya guardado.
 */
export async function buildLines(tx: PrismaTx, inputs: LineItemInputDto[]) {
  if (inputs.length > MAX_LINES) {
    throw badRequest('TOO_MANY_LINES', `Máximo ${MAX_LINES} conceptos por documento.`);
  }

  const catalogIds = [...new Set(inputs.map((i) => i.catalogItemId).filter(Boolean))] as string[];
  const taxIds = [...new Set(inputs.map((i) => i.taxRateId).filter(Boolean))] as string[];

  const [catalogItems, taxRates, defaultTax] = await Promise.all([
    tx.catalogItem.findMany({ where: { id: { in: catalogIds } } }),
    tx.taxRate.findMany({ where: { id: { in: taxIds }, isActive: true } }),
    tx.taxRate.findFirst({ where: { isDefault: true, isActive: true } }),
  ]);

  const lines: BuiltLine[] = inputs.map((input, index) => {
    const n = index + 1;
    const item = input.catalogItemId
      ? catalogItems.find((c) => c.id === input.catalogItemId)
      : undefined;

    if (input.catalogItemId && !item) {
      throw badRequest(
        'CATALOG_ITEM_NOT_FOUND',
        `Concepto ${n}: el producto o servicio no existe.`,
      );
    }
    if (item?.status === 'DISCONTINUED') {
      throw badRequest(
        'CATALOG_ITEM_DISCONTINUED',
        `Concepto ${n}: "${item.name}" está descontinuado.`,
      );
    }
    if (!item && (!input.description || !input.itemType || input.unitPrice === undefined)) {
      throw badRequest(
        'CUSTOM_LINE_INCOMPLETE',
        `Concepto ${n}: un concepto personalizado requiere descripción, tipo y precio.`,
      );
    }

    let tax: { name: string; rate: string } | null = null;
    if (input.taxRateId) {
      const t = taxRates.find((r) => r.id === input.taxRateId);
      if (!t) throw badRequest('TAX_RATE_NOT_FOUND', `Concepto ${n}: impuesto no válido.`);
      tax = { name: t.name, rate: t.rate.toString() };
    } else if (input.taxRateId === undefined && defaultTax) {
      tax = { name: defaultTax.name, rate: defaultTax.rate.toString() };
    }

    const unitPrice = input.unitPrice ?? item!.salePrice.toString();
    const discountType = input.discountType ?? 'NONE';
    const discountValue = discountType === 'NONE' ? '0' : (input.discountValue ?? '0');

    let amounts;
    try {
      amounts = computeLine({
        quantity: input.quantity,
        unitPrice,
        discountType,
        discountValue,
        taxRate: tax?.rate ?? '0',
      });
    } catch (e) {
      if (e instanceof PricingError) throw badRequest(e.code, `Concepto ${n}: ${e.message}`);
      throw e;
    }

    return {
      position: n,
      catalogItemId: item?.id ?? null,
      itemType: input.itemType ?? item!.type,
      description: input.description ?? item!.name,
      brand: input.brand !== undefined ? input.brand : (item?.brand ?? null),
      model: input.model !== undefined ? input.model : (item?.model ?? null),
      unit: input.unit ?? item?.unit ?? (input.itemType === 'SERVICE' ? 'servicio' : 'pieza'),
      quantity: dec(input.quantity).toString(),
      unitPrice: dec(unitPrice).toFixed(2),
      catalogUnitPrice: item ? item.salePrice.toFixed(2) : null,
      discountType,
      discountValue: dec(discountValue).toString(),
      discountAmount: amounts.discountAmount.toFixed(2),
      taxName: tax?.name ?? null,
      taxRate: tax?.rate ?? '0',
      subtotal: amounts.subtotal.toFixed(2),
      taxAmount: amounts.taxAmount.toFixed(2),
      total: amounts.total.toFixed(2),
    };
  });

  const totals = computeTotals(
    lines.map((l) => ({
      subtotal: dec(l.subtotal),
      discountAmount: dec(l.discountAmount),
      taxAmount: dec(l.taxAmount),
      total: dec(l.total),
    })),
  );

  return {
    lines,
    totals: {
      subtotal: totals.subtotal.toFixed(2),
      discountTotal: totals.discountTotal.toFixed(2),
      taxTotal: totals.taxTotal.toFixed(2),
      total: totals.total.toFixed(2),
    },
  };
}

/** Copia renglones ya guardados (para duplicar cotizaciones o convertirlas en venta). */
export function copyStoredLines(items: (QuoteItem | SaleItem)[]): BuiltLine[] {
  return items.map((i) => ({
    position: i.position,
    catalogItemId: i.catalogItemId,
    itemType: i.itemType,
    description: i.description,
    brand: i.brand,
    model: i.model,
    unit: i.unit,
    quantity: i.quantity.toString(),
    unitPrice: i.unitPrice.toFixed(2),
    catalogUnitPrice: i.catalogUnitPrice?.toFixed(2) ?? null,
    discountType: i.discountType,
    discountValue: i.discountValue.toString(),
    discountAmount: i.discountAmount.toFixed(2),
    taxName: i.taxName,
    taxRate: i.taxRate.toString(),
    subtotal: i.subtotal.toFixed(2),
    taxAmount: i.taxAmount.toFixed(2),
    total: i.total.toFixed(2),
  }));
}
