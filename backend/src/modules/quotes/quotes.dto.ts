import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { IsDateOnly, OptionalText, PaginationQueryDto, Trim } from '../../common/dto/validators.js';
import { LineItemInputDto, MAX_LINES } from '../shared/line-items.js';

export const QUOTE_STATUSES = [
  'DRAFT',
  'SENT',
  'ACCEPTED',
  'REJECTED',
  'EXPIRED',
  'CANCELLED',
] as const;

class QuoteFieldsDto {
  @ApiPropertyOptional({ example: '2026-11-07', description: 'Vigencia (AAAA-MM-DD)' })
  @IsOptional()
  @IsDateOnly()
  validUntil?: string;

  @ApiPropertyOptional() @OptionalText(2000) notes?: string | null;
  @ApiPropertyOptional({ description: 'Condiciones comerciales' })
  @OptionalText(4000)
  terms?: string | null;
  @ApiPropertyOptional() @OptionalText(2000) installationDetails?: string | null;
  @ApiPropertyOptional() @OptionalText(500) installationAddress?: string | null;

  @ApiPropertyOptional({ type: [LineItemInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => LineItemInputDto)
  items?: LineItemInputDto[];
}

export class CreateQuoteDto extends QuoteFieldsDto {
  @ApiProperty() @IsUUID() customerId: string;
}

/** Solo borradores. Si se envía `items`, reemplaza todos los conceptos. */
export class UpdateQuoteDto extends QuoteFieldsDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
}

export class ChangeQuoteStatusDto {
  @ApiProperty({ enum: ['ACCEPTED', 'REJECTED'] })
  @IsIn(['ACCEPTED', 'REJECTED'])
  status: 'ACCEPTED' | 'REJECTED';
}

export class CancelDto {
  @ApiProperty({ description: 'Motivo de la cancelación' })
  @Trim()
  @IsString({ message: 'Indica el motivo de la cancelación' })
  @MinLength(3, { message: 'Indica el motivo de la cancelación' })
  @MaxLength(500)
  reason: string;
}

export class ListQuotesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: QUOTE_STATUSES })
  @IsOptional()
  @IsIn(QUOTE_STATUSES)
  status?: (typeof QUOTE_STATUSES)[number];

  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiPropertyOptional({ description: 'Desde (AAAA-MM-DD)' })
  @IsOptional()
  @IsDateOnly()
  from?: string;
  @ApiPropertyOptional({ description: 'Hasta (AAAA-MM-DD)' })
  @IsOptional()
  @IsDateOnly()
  to?: string;
}

/** Vista previa de importes (no guarda nada). */
export class PreviewLinesDto {
  @ApiProperty({ type: [LineItemInputDto] })
  @IsArray()
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => LineItemInputDto)
  items: LineItemInputDto[];
}
