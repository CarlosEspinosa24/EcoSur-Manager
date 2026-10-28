import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsRate, OptionalText, Trim } from '../../common/dto/validators.js';

export class UpdateBusinessSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  businessName?: string;

  @ApiPropertyOptional() @OptionalText(200) legalName?: string | null;
  @ApiPropertyOptional({
    description: 'RFC u otro identificador fiscal, si el negocio lo proporciona',
  })
  @OptionalText(20)
  taxId?: string | null;
  @ApiPropertyOptional() @OptionalText(30) phone?: string | null;

  @ApiPropertyOptional()
  @Trim()
  @IsOptional()
  @IsEmail({}, { message: 'Correo inválido' })
  email?: string | null;

  @ApiPropertyOptional() @OptionalText(300) address?: string | null;
  @ApiPropertyOptional() @OptionalText(200) website?: string | null;

  @ApiPropertyOptional({ example: 'MXN' })
  @IsOptional()
  @Matches(/^[A-Z]{3}$/, { message: 'Moneda: código ISO de 3 letras (p. ej. MXN)' })
  currency?: string;

  @ApiPropertyOptional({ example: 'America/Mexico_City' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  defaultQuoteValidityDays?: number;

  @ApiPropertyOptional() @OptionalText(4000) defaultQuoteTerms?: string | null;
  @ApiPropertyOptional() @OptionalText(4000) defaultSaleTerms?: string | null;
  @ApiPropertyOptional() @OptionalText(4000) defaultServiceTerms?: string | null;
  @ApiPropertyOptional() @OptionalText(500) documentFooter?: string | null;

  @ApiPropertyOptional({
    type: [String],
    description: 'Opciones rápidas para "Datos de la instalación"',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(200, { each: true })
  installationOptions?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Opciones rápidas para "Observaciones"' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(300, { each: true })
  noteOptions?: string[];
}

export class CreateTaxRateDto {
  @ApiProperty({ example: 'IVA' })
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;

  @ApiProperty({ example: '0.16', description: 'Fracción entre 0 y 1' })
  @IsRate()
  rate: string;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDefault?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateTaxRateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;
  @ApiPropertyOptional() @IsOptional() @IsRate() rate?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDefault?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreatePaymentMethodDto {
  @ApiProperty({ example: 'Transferencia' })
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class UpdatePaymentMethodDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export const FOLIO_TYPES = [
  'QUOTE',
  'SALE',
  'PAYMENT',
  'SERVICE_ORDER',
  'WARRANTY',
  'EXPENSE',
] as const;

export class UpdateFolioFormatDto {
  @ApiProperty({ enum: FOLIO_TYPES })
  @IsIn(FOLIO_TYPES)
  type: (typeof FOLIO_TYPES)[number];

  @ApiProperty({ example: 'COT' })
  @Matches(/^[A-Z0-9]{1,8}$/, { message: 'Prefijo: 1 a 8 letras mayúsculas o números' })
  prefix: string;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @IsInt()
  @Min(3)
  @Max(8)
  padding?: number;
}
