import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../common/dto/validators.js';

export class AskQueryDto {
  @ApiPropertyOptional({
    description: 'Pregunta en lenguaje natural, p. ej. "¿cuánto vendí este mes?"',
  })
  @Trim()
  @IsString()
  @MinLength(2, { message: 'Escribe al menos 2 caracteres' })
  @MaxLength(200)
  q: string;
}
