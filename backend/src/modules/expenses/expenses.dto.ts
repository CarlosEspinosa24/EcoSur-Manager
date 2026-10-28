import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  IsDateOnly,
  IsMoney,
  OptionalText,
  PaginationQueryDto,
  Trim,
} from '../../common/dto/validators.js';

export class CreateExpenseDto {
  @ApiProperty({ description: 'UUID generado por la app. Reintentos devuelven el mismo gasto.' })
  @IsUUID()
  clientRequestId: string;

  @ApiProperty({ example: '850.00' }) @IsMoney() amount: string;
  @ApiProperty() @IsUUID() categoryId: string;

  @ApiProperty({ example: 'Gasolina camioneta' })
  @Trim()
  @IsString({ message: 'Describe el gasto' })
  @MinLength(1, { message: 'Describe el gasto' })
  @MaxLength(300)
  description: string;

  @ApiPropertyOptional({ description: 'Fecha del gasto (AAAA-MM-DD). Por defecto, hoy.' })
  @IsOptional()
  @IsDateOnly()
  expenseDate?: string;

  @ApiPropertyOptional({ description: 'Método con el que se pagó (null = no se indica)' })
  @IsOptional()
  @IsUUID()
  paymentMethodId?: string | null;

  @ApiPropertyOptional() @OptionalText(120) supplier?: string | null;

  @ApiPropertyOptional({ description: 'Factura, ticket o folio del proveedor' })
  @OptionalText(120)
  reference?: string | null;

  @ApiPropertyOptional() @OptionalText(1000) notes?: string | null;

  @ApiPropertyOptional({ description: 'Venta a la que corresponde el gasto' })
  @IsOptional()
  @IsUUID()
  saleId?: string | null;

  @ApiPropertyOptional({ description: 'Orden de servicio a la que corresponde el gasto' })
  @IsOptional()
  @IsUUID()
  serviceOrderId?: string | null;
}

/** Corrección de un gasto válido. Los campos omitidos no cambian; null vacía los opcionales. */
export class UpdateExpenseDto {
  @ApiPropertyOptional() @IsOptional() @IsMoney() amount?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1, { message: 'Describe el gasto' })
  @MaxLength(300)
  description?: string;

  @ApiPropertyOptional() @IsOptional() @IsDateOnly() expenseDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() paymentMethodId?: string | null;
  @ApiPropertyOptional() @OptionalText(120) supplier?: string | null;
  @ApiPropertyOptional() @OptionalText(120) reference?: string | null;
  @ApiPropertyOptional() @OptionalText(1000) notes?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() saleId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() serviceOrderId?: string | null;
}

export const EXPENSE_STATUSES = ['VALID', 'CANCELLED'] as const;

export class ListExpensesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: EXPENSE_STATUSES })
  @IsOptional()
  @IsIn(EXPENSE_STATUSES)
  status?: (typeof EXPENSE_STATUSES)[number];
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() paymentMethodId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() saleId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() serviceOrderId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateOnly() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateOnly() to?: string;
}

export class CreateExpenseCategoryDto {
  @ApiProperty({ example: 'Papelería' })
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;

  @ApiPropertyOptional({
    description:
      'Compra de mercancía para revender: no se resta como gasto en la utilidad (se cuenta su costo al vender).',
  })
  @IsOptional()
  @IsBoolean()
  isMerchandise?: boolean;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class UpdateExpenseCategoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isMerchandise?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
