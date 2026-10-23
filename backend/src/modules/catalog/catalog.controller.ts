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
import { MAX_IMAGE_BYTES } from '../shared/storage.service.js';
import {
  CreateCatalogItemDto,
  CreateCategoryDto,
  ListCatalogQueryDto,
  UpdateCatalogItemDto,
  UpdateCategoryDto,
} from './catalog.dto.js';
import { CatalogService } from './catalog.service.js';

@ApiTags('Catálogo')
@ApiBearerAuth()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  listCategories(@Query('includeInactive') includeInactive?: string) {
    return this.catalog.listCategories(includeInactive === 'true');
  }

  @Post('categories')
  createCategory(@Body() dto: CreateCategoryDto, @CurrentUser() user: AuthUser) {
    return this.catalog.createCategory(dto, user.id);
  }

  @Patch('categories/:id')
  updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.catalog.updateCategory(id, dto, user.id);
  }

  @Get('items')
  @ApiOperation({ summary: 'Lista productos y servicios con filtros' })
  list(@Query() q: ListCatalogQueryDto) {
    return this.catalog.list(q);
  }

  @Get('items/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.get(id);
  }

  @Post('items')
  create(@Body() dto: CreateCatalogItemDto, @CurrentUser() user: AuthUser) {
    return this.catalog.create(dto, user.id);
  }

  @Patch('items/:id')
  @ApiOperation({
    summary: 'Actualiza un artículo. Cambiar el precio NO altera cotizaciones o ventas ya creadas.',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCatalogItemDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.catalog.update(id, dto, user.id);
  }

  @Post('items/:id/image')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  uploadImage(@Param('id', ParseUUIDPipe) id: string, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw badRequest('FILE_REQUIRED', 'Selecciona una imagen.');
    return this.catalog.setImage(id, file.buffer);
  }

  @Delete('items/:id/image')
  @HttpCode(204)
  async removeImage(@Param('id', ParseUUIDPipe) id: string) {
    await this.catalog.removeImage(id);
  }

  @Get('items/:id/image')
  async getImage(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const { buffer, mime } = await this.catalog.readImage(id);
    res.type(mime);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buffer);
  }
}
