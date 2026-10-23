import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { OptionalText, PaginationQueryDto, Trim } from '../../common/dto/validators.js';

export class CreateCustomerDto {
  @ApiProperty({ example: 'María López' })
  @Trim()
  @IsString({ message: 'El nombre es obligatorio' })
  @MinLength(2, { message: 'El nombre debe tener al menos 2 caracteres' })
  @MaxLength(150)
  name: string;

  @ApiPropertyOptional({ example: '33 1234 5678' }) @OptionalText(30) phone?: string | null;

  @ApiPropertyOptional({ example: 'maria@example.com' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() || null : value,
  )
  @IsOptional()
  @IsEmail({}, { message: 'Correo inválido' })
  @MaxLength(150)
  email?: string | null;

  @ApiPropertyOptional() @OptionalText(200) street?: string | null;
  @ApiPropertyOptional() @OptionalText(120) neighborhood?: string | null;
  @ApiPropertyOptional() @OptionalText(120) city?: string | null;
  @ApiPropertyOptional() @OptionalText(120) state?: string | null;
  @ApiPropertyOptional() @OptionalText(10) postalCode?: string | null;
  @ApiPropertyOptional({ description: 'Referencias para llegar al domicilio' })
  @OptionalText(500)
  locationReferences?: string | null;
  @ApiPropertyOptional() @OptionalText(2000) notes?: string | null;

  @ApiPropertyOptional({
    description: 'Confirma la creación aunque exista un cliente con el mismo teléfono o correo',
  })
  @IsOptional()
  @IsBoolean()
  allowDuplicate?: boolean;
}

export class UpdateCustomerDto extends PartialType(CreateCustomerDto) {}

export class SetCustomerActiveDto {
  @ApiProperty() @IsBoolean() isActive: boolean;
}

export class ListCustomersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['active', 'inactive', 'all'], default: 'active' })
  @IsOptional()
  @IsIn(['active', 'inactive', 'all'])
  status: 'active' | 'inactive' | 'all' = 'active';
}
