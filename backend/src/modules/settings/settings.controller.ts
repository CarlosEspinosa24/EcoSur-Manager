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
  Put,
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
import { badRequest, notFound } from '../../common/errors.js';
import { MAX_IMAGE_BYTES, StorageService } from '../shared/storage.service.js';
import {
  CreatePaymentMethodDto,
  CreateTaxRateDto,
  UpdateBusinessSettingsDto,
  UpdateFolioFormatDto,
  UpdatePaymentMethodDto,
  UpdateTaxRateDto,
} from './settings.dto.js';
import { SettingsService } from './settings.service.js';

@ApiTags('Configuración')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(
    private readonly settings: SettingsService,
    private readonly storage: StorageService,
  ) {}

  @Get('business')
  @ApiOperation({ summary: 'Datos del negocio usados en los documentos' })
  getBusiness() {
    return this.settings.get();
  }

  @Patch('business')
  updateBusiness(@Body() dto: UpdateBusinessSettingsDto, @CurrentUser() user: AuthUser) {
    return this.settings.update(dto, user.id);
  }

  @Post('business/logo')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  @ApiOperation({ summary: 'Sube el logotipo (JPG/PNG/WEBP, máx. 5 MB)' })
  async uploadLogo(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw badRequest('FILE_REQUIRED', 'Selecciona una imagen.');
    const previous = (await this.settings.get()).logoPath;
    const saved = await this.storage.saveImage('logos', file.buffer);
    const updated = await this.settings.setLogoPath(saved.key);
    if (previous) await this.storage.remove(previous);
    return updated;
  }

  @Delete('business/logo')
  @HttpCode(204)
  async deleteLogo() {
    const previous = (await this.settings.get()).logoPath;
    await this.settings.setLogoPath(null);
    if (previous) await this.storage.remove(previous);
  }

  @Get('business/logo')
  @ApiOperation({ summary: 'Descarga el logotipo (requiere sesión)' })
  async getLogo(@Res() res: Response) {
    const key = (await this.settings.get()).logoPath;
    if (!key) throw notFound('Logotipo');
    const buffer = await this.storage.read(key);
    res.type(this.storage.detectImage(buffer)?.mime ?? 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buffer);
  }

  @Get('tax-rates')
  listTaxRates(@Query('includeInactive') includeInactive?: string) {
    return this.settings.listTaxRates(includeInactive === 'true');
  }

  @Post('tax-rates')
  createTaxRate(@Body() dto: CreateTaxRateDto, @CurrentUser() user: AuthUser) {
    return this.settings.createTaxRate(dto, user.id);
  }

  @Patch('tax-rates/:id')
  updateTaxRate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaxRateDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.settings.updateTaxRate(id, dto, user.id);
  }

  @Get('payment-methods')
  listPaymentMethods(@Query('includeInactive') includeInactive?: string) {
    return this.settings.listPaymentMethods(includeInactive === 'true');
  }

  @Post('payment-methods')
  createPaymentMethod(@Body() dto: CreatePaymentMethodDto, @CurrentUser() user: AuthUser) {
    return this.settings.createPaymentMethod(dto, user.id);
  }

  @Patch('payment-methods/:id')
  updatePaymentMethod(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePaymentMethodDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.settings.updatePaymentMethod(id, dto, user.id);
  }

  @Get('folio-formats')
  listFolioFormats() {
    return this.settings.listFolioFormats();
  }

  @Put('folio-formats')
  updateFolioFormat(@Body() dto: UpdateFolioFormatDto, @CurrentUser() user: AuthUser) {
    return this.settings.updateFolioFormat(dto, user.id);
  }
}
