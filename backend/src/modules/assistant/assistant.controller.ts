import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AskQueryDto } from './assistant.dto.js';
import { AssistantService } from './assistant.service.js';

@ApiTags('Asistente')
@ApiBearerAuth()
@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Get('answer')
  @ApiOperation({
    summary: 'Responde una pregunta sobre el negocio (por palabras clave, sin IA; solo lectura)',
  })
  answer(@Query() q: AskQueryDto) {
    return this.assistant.answer(q.q);
  }
}
