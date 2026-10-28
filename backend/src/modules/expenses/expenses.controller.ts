import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../../common/decorators/auth.decorators.js';
import { CurrentUser } from '../../common/decorators/auth.decorators.js';
import { badRequest } from '../../common/errors.js';
import { CancelDto } from '../quotes/quotes.dto.js';
import { MAX_IMAGE_BYTES } from '../shared/storage.service.js';
import {
  CreateExpenseCategoryDto,
  CreateExpenseDto,
  ListExpensesQueryDto,
  UpdateExpenseCategoryDto,
  UpdateExpenseDto,
} from './expenses.dto.js';
import { ExpensesService } from './expenses.service.js';

@ApiTags('Gastos')
@ApiBearerAuth()
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  @ApiOperation({
    summary: 'Lista de gastos con filtros; incluye la suma del filtro (totalAmount)',
  })
  list(@Query() q: ListExpensesQueryDto) {
    return this.expenses.list(q);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.expenses.get(id);
  }

  @Get(':id/history')
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.expenses.history(id);
  }

  @Post()
  @ApiOperation({ summary: 'Registra un gasto (idempotente por clientRequestId)' })
  create(@Body() dto: CreateExpenseDto, @CurrentUser() user: AuthUser) {
    return this.expenses.create(dto, user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Corrige un gasto válido (queda en la bitácora)' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExpenseDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expenses.update(id, dto, user.id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancela un gasto; deja de contar en los reportes' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expenses.cancel(id, dto.reason, user.id);
  }

  @Post(':id/receipt')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  @ApiOperation({
    summary: 'Adjunta o reemplaza la foto del ticket o factura (JPG/PNG/WEBP, máx. 5 MB)',
  })
  setReceipt(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw badRequest('FILE_REQUIRED', 'Selecciona una foto.');
    return this.expenses.setReceipt(id, file.buffer, user.id);
  }

  @Get(':id/receipt')
  @ApiOperation({ summary: 'Descarga la foto del comprobante (requiere sesión)' })
  async getReceipt(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const receipt = await this.expenses.readReceipt(id);
    res.type(receipt.mimeType);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(receipt.buffer);
  }

  @Delete(':id/receipt')
  @HttpCode(204)
  async removeReceipt(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.expenses.removeReceipt(id, user.id);
  }
}

@ApiTags('Gastos')
@ApiBearerAuth()
@Controller('settings/expense-categories')
export class ExpenseCategoriesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  list(@Query('includeInactive') includeInactive?: string) {
    return this.expenses.listCategories(includeInactive === 'true');
  }

  @Post()
  create(@Body() dto: CreateExpenseCategoryDto, @CurrentUser() user: AuthUser) {
    return this.expenses.createCategory(dto, user.id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExpenseCategoryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expenses.updateCategory(id, dto, user.id);
  }
}
