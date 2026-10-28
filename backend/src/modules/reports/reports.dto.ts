import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { IsDateOnly, Trim } from '../../common/dto/validators.js';

export class PeriodQueryDto {
  @ApiPropertyOptional({ description: 'Desde (AAAA-MM-DD). Por defecto, inicio del mes actual.' })
  @IsOptional()
  @IsDateOnly()
  from?: string;

  @ApiPropertyOptional({ description: 'Hasta (AAAA-MM-DD). Por defecto, fin del mes actual.' })
  @IsOptional()
  @IsDateOnly()
  to?: string;
}

export class ReportQueryDto extends PeriodQueryDto {
  @ApiPropertyOptional({ enum: ['day', 'month'], default: 'day' })
  @IsOptional()
  @IsIn(['day', 'month'])
  groupBy: 'day' | 'month' = 'day';

  @ApiPropertyOptional({ enum: ['json', 'csv'], default: 'json' })
  @IsOptional()
  @IsIn(['json', 'csv'])
  format: 'json' | 'csv' = 'json';
}

export class TopItemsQueryDto extends PeriodQueryDto {
  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 10;

  @ApiPropertyOptional({ enum: ['json', 'csv'], default: 'json' })
  @IsOptional()
  @IsIn(['json', 'csv'])
  format: 'json' | 'csv' = 'json';
}

export class ProfitQueryDto extends PeriodQueryDto {
  @ApiPropertyOptional({ enum: ['json', 'csv'], default: 'json' })
  @IsOptional()
  @IsIn(['json', 'csv'])
  format: 'json' | 'csv' = 'json';
}

export class CsvQueryDto {
  @ApiPropertyOptional({ enum: ['json', 'csv'], default: 'json' })
  @IsOptional()
  @IsIn(['json', 'csv'])
  format: 'json' | 'csv' = 'json';
}

export class SearchQueryDto {
  @ApiPropertyOptional({ description: 'Texto a buscar (mín. 2 caracteres)' })
  @Trim()
  @IsString()
  @MinLength(2, { message: 'Escribe al menos 2 caracteres' })
  @MaxLength(100)
  q: string;
}
