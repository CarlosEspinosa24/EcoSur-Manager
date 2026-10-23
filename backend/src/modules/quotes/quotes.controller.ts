import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/decorators/auth.decorators.js';
import { CurrentUser } from '../../common/decorators/auth.decorators.js';
import {
  CancelDto,
  ChangeQuoteStatusDto,
  CreateQuoteDto,
  ListQuotesQueryDto,
  PreviewLinesDto,
  UpdateQuoteDto,
} from './quotes.dto.js';
import { QuotesService } from './quotes.service.js';

@ApiTags('Cotizaciones')
@ApiBearerAuth()
@Controller('quotes')
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Get()
  list(@Query() q: ListQuotesQueryDto) {
    return this.quotes.list(q);
  }

  @Post('preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'Calcula importes de conceptos sin guardar (vista previa)' })
  preview(@Body() dto: PreviewLinesDto) {
    return this.quotes.preview(dto.items);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.quotes.get(id);
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Historial de cambios de la cotización' })
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.quotes.history(id);
  }

  @Post()
  @ApiOperation({ summary: 'Crea una cotización en borrador' })
  create(@Body() dto: CreateQuoteDto, @CurrentUser() user: AuthUser) {
    return this.quotes.create(dto, user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edita un borrador. `items` reemplaza todos los conceptos.' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateQuoteDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quotes.update(id, dto, user.id);
  }

  @Post(':id/issue')
  @ApiOperation({ summary: 'Emite la cotización (borrador → enviada) y congela sus datos' })
  issue(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.quotes.issue(id, user.id);
  }

  @Post(':id/status')
  @ApiOperation({ summary: 'Marca una cotización enviada como aceptada o rechazada' })
  changeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeQuoteStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quotes.changeStatus(id, dto.status, user.id);
  }

  @Post(':id/cancel')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quotes.cancel(id, dto.reason, user.id);
  }

  @Post(':id/duplicate')
  @ApiOperation({ summary: 'Crea un borrador nuevo con los mismos conceptos' })
  duplicate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.quotes.duplicate(id, user.id);
  }
}
