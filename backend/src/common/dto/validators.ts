import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

/** Recorta espacios; convierte '' en null para que los campos opcionales se puedan vaciar. */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const t = value.trim();
    return t === '' ? null : t;
  });

/** Texto opcional, recortado, con longitud máxima. */
export const OptionalText = (max = 500) =>
  applyDecorators(Trim(), IsOptional(), IsString(), MaxLength(max));

const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;
const QTY_RE = /^\d{1,9}(\.\d{1,3})?$/;
const PERCENT_OR_AMOUNT_RE = /^\d{1,10}(\.\d{1,4})?$/;
const RATE_RE = /^(0(\.\d{1,4})?|1(\.0{1,4})?)$/;

/** Acepta 1500, 1500.5 o "1500.50" y lo normaliza a texto (nunca float en cálculos). */
const toDecimalString = () =>
  Transform(({ value }: { value: unknown }) => (typeof value === 'number' ? String(value) : value));

export const IsMoney = () =>
  applyDecorators(
    toDecimalString(),
    IsString(),
    Matches(MONEY_RE, { message: '$property debe ser un importe válido (máx. 2 decimales)' }),
  );

export const IsQuantity = () =>
  applyDecorators(
    toDecimalString(),
    IsString(),
    Matches(QTY_RE, { message: '$property debe ser una cantidad válida (máx. 3 decimales)' }),
  );

export const IsDiscountValue = () =>
  applyDecorators(
    toDecimalString(),
    IsString(),
    Matches(PERCENT_OR_AMOUNT_RE, { message: '$property debe ser un número válido' }),
  );

/** Tasa como fracción entre 0 y 1 (0.16 = 16 %). */
export const IsRate = () =>
  applyDecorators(
    toDecimalString(),
    IsString(),
    Matches(RATE_RE, { message: '$property debe ser una tasa entre 0 y 1 (p. ej. 0.16)' }),
  );

export const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const IsDateOnly = () =>
  applyDecorators(
    IsString(),
    Matches(DATE_ONLY_RE, { message: '$property debe tener formato AAAA-MM-DD' }),
  );

export class PaginationQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;

  @ApiPropertyOptional({ description: 'Texto de búsqueda' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const paginate = (q: PaginationQueryDto) => ({
  skip: (q.page - 1) * q.pageSize,
  take: q.pageSize,
});

/** Convierte 'true'/'false' de query string a booleano. */
export const ToBoolean = () =>
  Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  );
