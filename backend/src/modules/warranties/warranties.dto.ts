import { ApiProperty, ApiPropertyOptional, PartialType, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsDateOnly, OptionalText, PaginationQueryDto, Trim } from '../../common/dto/validators.js';

export const WARRANTY_TYPES = ['MANUFACTURER', 'WORKMANSHIP'] as const;
export const WARRANTY_STATES = ['active', 'expiring', 'expired', 'void', 'all'] as const;
export const CLAIM_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'] as const;

export class CreateWarrantyDto {
  @ApiProperty() @IsUUID() customerId: string;

  @ApiProperty({
    enum: WARRANTY_TYPES,
    description: 'MANUFACTURER = fabricante; WORKMANSHIP = instalación/servicio',
  })
  @IsIn(WARRANTY_TYPES)
  type: (typeof WARRANTY_TYPES)[number];

  @ApiPropertyOptional() @IsOptional() @IsUUID() catalogItemId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() saleId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() saleItemId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() serviceOrderId?: string | null;

  @ApiPropertyOptional({
    description: 'Obligatorio si no se vincula un concepto de venta o artículo',
  })
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  itemDescription?: string;

  @ApiPropertyOptional() @OptionalText(120) serialNumber?: string | null;

  @ApiProperty({ example: '2026-10-23' }) @IsDateOnly() startDate: string;

  @ApiPropertyOptional({ description: 'Fecha de vencimiento si se conoce (AAAA-MM-DD)' })
  @IsOptional()
  @IsDateOnly()
  endDate?: string | null;

  @ApiPropertyOptional({ description: 'Alternativa a endDate: duración en meses desde startDate' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  durationMonths?: number;

  @ApiPropertyOptional({ description: 'Condiciones de cobertura verificadas' })
  @OptionalText(4000)
  coverage?: string | null;
  @ApiPropertyOptional() @OptionalText(300) referenceDocument?: string | null;
  @ApiPropertyOptional() @OptionalText(2000) notes?: string | null;
}

export class UpdateWarrantyDto extends PartialType(
  OmitType(CreateWarrantyDto, ['customerId'] as const),
) {}

export class ListWarrantiesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: WARRANTY_STATES, default: 'all' })
  @IsOptional()
  @IsIn(WARRANTY_STATES)
  state: (typeof WARRANTY_STATES)[number] = 'all';

  @ApiPropertyOptional({ enum: WARRANTY_TYPES })
  @IsOptional()
  @IsIn(WARRANTY_TYPES)
  type?: (typeof WARRANTY_TYPES)[number];
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;

  @ApiPropertyOptional({ default: 30, description: 'Días para considerar "por vencer"' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  expiringDays = 30;
}

export class CreateClaimDto {
  @ApiProperty() @Trim() @IsString() @MinLength(3) @MaxLength(2000) description: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() serviceOrderId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() reportedAt?: string;
}

export class UpdateClaimDto {
  @ApiPropertyOptional({ enum: CLAIM_STATUSES })
  @IsOptional()
  @IsIn(CLAIM_STATUSES)
  status?: (typeof CLAIM_STATUSES)[number];
  @ApiPropertyOptional() @OptionalText(2000) resolution?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() serviceOrderId?: string | null;
}
