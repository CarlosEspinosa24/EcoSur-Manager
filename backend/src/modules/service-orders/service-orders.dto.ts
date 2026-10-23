import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  Equals,
  IsArray,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  IsDateOnly,
  IsMoney,
  IsQuantity,
  OptionalText,
  PaginationQueryDto,
  Trim,
} from '../../common/dto/validators.js';

export const SERVICE_TYPES = [
  'INSTALLATION',
  'MAINTENANCE',
  'REPAIR',
  'INSPECTION',
  'OTHER',
] as const;
export const SERVICE_STATUSES = [
  'PENDING',
  'SCHEDULED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const;

export class MaterialInputDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() catalogItemId?: string | null;

  @ApiPropertyOptional({ description: 'Obligatorio si no se elige un artículo del catálogo' })
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  description?: string;

  @ApiProperty({ example: '3' }) @IsQuantity() quantity: string;
  @ApiPropertyOptional({ example: 'metro' }) @OptionalText(30) unit?: string | null;

  @ApiPropertyOptional({
    example: '85.00',
    description:
      'Precio unitario. Si se omite y viene del catálogo, se usa el precio del catálogo.',
  })
  @IsOptional()
  @IsMoney()
  unitPrice?: string | null;
}

export class CreateServiceOrderDto {
  @ApiProperty() @IsUUID() customerId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() saleId?: string | null;

  @ApiProperty({ enum: SERVICE_TYPES }) @IsIn(SERVICE_TYPES) type: (typeof SERVICE_TYPES)[number];

  @ApiProperty({ description: 'Descripción del trabajo a realizar' })
  @Trim()
  @IsString({ message: 'Describe el trabajo a realizar' })
  @MinLength(3, { message: 'Describe el trabajo a realizar' })
  @MaxLength(4000)
  description: string;

  @ApiPropertyOptional({ description: 'Por defecto, el domicilio del cliente' })
  @OptionalText(500)
  serviceAddress?: string | null;
  @ApiPropertyOptional() @OptionalText(500) locationReferences?: string | null;
  @ApiPropertyOptional() @OptionalText(2000) relatedEquipment?: string | null;

  @ApiPropertyOptional({ description: 'Fecha y hora programada (ISO 8601)' })
  @IsOptional()
  @IsISO8601()
  scheduledAt?: string | null;

  @ApiPropertyOptional() @OptionalText(120) assignedTo?: string | null;
  @ApiPropertyOptional() @OptionalText(4000) observations?: string | null;

  @ApiPropertyOptional({ type: [MaterialInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => MaterialInputDto)
  materials?: MaterialInputDto[];
}

/** Edición de datos generales (el estado se cambia con las acciones dedicadas). */
export class UpdateServiceOrderDto extends PartialType(CreateServiceOrderDto) {}

export class ScheduleDto {
  @ApiProperty({ description: 'Nueva fecha y hora (ISO 8601)' }) @IsISO8601() scheduledAt: string;
  @ApiPropertyOptional() @OptionalText(120) assignedTo?: string | null;
}

export class CompleteServiceOrderDto {
  @ApiProperty({ description: 'Debe ser true: confirma que el trabajo realmente se terminó' })
  @Equals(true, { message: 'Confirma que el trabajo se completó' })
  confirm: true;

  @ApiProperty({ description: 'Notas sobre el trabajo realizado' })
  @Trim()
  @IsString({ message: 'Describe el trabajo realizado' })
  @MinLength(3, { message: 'Describe el trabajo realizado' })
  @MaxLength(4000)
  workPerformed: string;

  @ApiPropertyOptional({ description: 'Fecha de finalización (ISO 8601). Por defecto, ahora.' })
  @IsOptional()
  @IsISO8601()
  completedAt?: string;
}

export class ListServiceOrdersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: [...SERVICE_STATUSES, 'open'],
    description: 'open = pendientes, programadas y en proceso',
  })
  @IsOptional()
  @IsIn([...SERVICE_STATUSES, 'open'])
  status?: string;
  @ApiPropertyOptional({ enum: SERVICE_TYPES })
  @IsOptional()
  @IsIn(SERVICE_TYPES)
  type?: (typeof SERVICE_TYPES)[number];
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiPropertyOptional({ description: 'Programadas desde (AAAA-MM-DD)' })
  @IsOptional()
  @IsDateOnly()
  from?: string;
  @ApiPropertyOptional({ description: 'Programadas hasta (AAAA-MM-DD)' })
  @IsOptional()
  @IsDateOnly()
  to?: string;
}

export class PhotoCaptionDto {
  @ApiPropertyOptional() @OptionalText(200) caption?: string | null;
}
