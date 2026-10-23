import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import {
  IsDateOnly,
  IsMoney,
  OptionalText,
  PaginationQueryDto,
} from '../../common/dto/validators.js';
import { LineItemInputDto, MAX_LINES } from '../shared/line-items.js';

export class CreateDirectSaleDto {
  @ApiProperty() @IsUUID() customerId: string;

  @ApiProperty({
    description:
      'UUID generado por la app para esta operación. Si la solicitud se repite, se devuelve la misma venta.',
  })
  @IsUUID()
  clientRequestId: string;

  @ApiProperty({ type: [LineItemInputDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Agrega al menos un concepto' })
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => LineItemInputDto)
  items: LineItemInputDto[];

  @ApiPropertyOptional({ description: 'Fecha y hora de la venta (ISO 8601). Por defecto, ahora.' })
  @IsOptional()
  @IsISO8601()
  saleDate?: string;

  @ApiPropertyOptional() @OptionalText(2000) notes?: string | null;
  @ApiPropertyOptional() @OptionalText(4000) terms?: string | null;
}

export const SALE_STATUSES = ['ACTIVE', 'CANCELLED'] as const;
export const PAYMENT_STATUSES = ['PENDING', 'PARTIAL', 'PAID'] as const;

export class ListSalesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SALE_STATUSES })
  @IsOptional()
  @IsIn(SALE_STATUSES)
  status?: (typeof SALE_STATUSES)[number];
  @ApiPropertyOptional({ enum: PAYMENT_STATUSES })
  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  paymentStatus?: (typeof PAYMENT_STATUSES)[number];
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateOnly() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateOnly() to?: string;
}

export class CreatePaymentDto {
  @ApiProperty() @IsUUID() saleId: string;

  @ApiProperty({ description: 'UUID generado por la app. Reintentos devuelven el mismo pago.' })
  @IsUUID()
  clientRequestId: string;

  @ApiProperty({ example: '5000.00' }) @IsMoney() amount: string;
  @ApiProperty() @IsUUID() paymentMethodId: string;

  @ApiPropertyOptional({ description: 'Fecha y hora del pago (ISO 8601). Por defecto, ahora.' })
  @IsOptional()
  @IsISO8601()
  paidAt?: string;

  @ApiPropertyOptional({
    description: 'Referencia (folio de transferencia, últimos dígitos, etc.)',
  })
  @OptionalText(120)
  reference?: string | null;

  @ApiPropertyOptional() @OptionalText(1000) notes?: string | null;
}

export class ListPaymentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() saleId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() paymentMethodId?: string;
  @ApiPropertyOptional({ enum: ['VALID', 'CANCELLED'] })
  @IsOptional()
  @IsIn(['VALID', 'CANCELLED'])
  status?: 'VALID' | 'CANCELLED';
  @ApiPropertyOptional() @IsOptional() @IsDateOnly() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateOnly() to?: string;
}
