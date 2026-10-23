import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsMoney, OptionalText, PaginationQueryDto, Trim } from '../../common/dto/validators.js';

export const ITEM_TYPES = ['PRODUCT', 'SERVICE'] as const;
export const ITEM_STATUSES = ['ACTIVE', 'UNAVAILABLE', 'DISCONTINUED'] as const;

export class CreateCategoryDto {
  @ApiProperty() @Trim() @IsString() @MinLength(2) @MaxLength(80) name: string;
  @ApiPropertyOptional() @OptionalText(300) description?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateCatalogItemDto {
  @ApiProperty({ enum: ITEM_TYPES }) @IsIn(ITEM_TYPES) type: (typeof ITEM_TYPES)[number];

  @ApiProperty({ example: 'Minisplit Inverter 1 ton' })
  @Trim()
  @IsString({ message: 'El nombre es obligatorio' })
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @ApiPropertyOptional() @OptionalText(2000) description?: string | null;

  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string | null;

  @ApiPropertyOptional() @OptionalText(80) brand?: string | null;
  @ApiPropertyOptional() @OptionalText(80) model?: string | null;
  @ApiPropertyOptional({ description: 'Clave interna única (opcional)' })
  @OptionalText(60)
  sku?: string | null;

  @ApiProperty({ example: '12999.00' }) @IsMoney() salePrice: string;

  @ApiPropertyOptional({ example: '9500.00', description: 'Costo interno (privado)' })
  @IsOptional()
  @IsMoney()
  cost?: string | null;

  @ApiPropertyOptional({ example: 'pieza', default: 'pieza' })
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  unit?: string;

  @ApiPropertyOptional({ enum: ITEM_STATUSES })
  @IsOptional()
  @IsIn(ITEM_STATUSES)
  status?: (typeof ITEM_STATUSES)[number];

  @ApiPropertyOptional({ description: 'Meses de garantía del fabricante, si se conoce' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(600)
  manufacturerWarrantyMonths?: number | null;

  @ApiPropertyOptional() @OptionalText(1000) manufacturerWarrantyNotes?: string | null;

  @ApiPropertyOptional({ description: 'Meses de garantía de instalación/servicio de EcoSur' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(600)
  serviceWarrantyMonths?: number | null;

  @ApiPropertyOptional() @OptionalText(2000) internalNotes?: string | null;

  @ApiPropertyOptional({ description: 'Visible en el futuro catálogo público' })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class UpdateCatalogItemDto extends PartialType(CreateCatalogItemDto) {}

export class ListCatalogQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ITEM_TYPES }) @IsOptional() @IsIn(ITEM_TYPES) type?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;

  @ApiPropertyOptional({ enum: [...ITEM_STATUSES, 'all'], default: 'ACTIVE' })
  @IsOptional()
  @IsIn([...ITEM_STATUSES, 'all'])
  status: string = 'ACTIVE';
}
