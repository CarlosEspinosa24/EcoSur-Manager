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
  CompleteServiceOrderDto,
  CreateServiceOrderDto,
  ListServiceOrdersQueryDto,
  PhotoCaptionDto,
  ScheduleDto,
  UpdateServiceOrderDto,
} from './service-orders.dto.js';
import { ServiceOrdersService } from './service-orders.service.js';

@ApiTags('Órdenes de servicio')
@ApiBearerAuth()
@Controller('service-orders')
export class ServiceOrdersController {
  constructor(private readonly orders: ServiceOrdersService) {}

  @Get()
  @ApiOperation({ summary: 'Lista órdenes ordenadas por fecha programada' })
  list(@Query() q: ListServiceOrdersQueryDto) {
    return this.orders.list(q);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.get(id);
  }

  @Get(':id/history')
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.history(id);
  }

  @Post()
  create(@Body() dto: CreateServiceOrderDto, @CurrentUser() user: AuthUser) {
    return this.orders.create(dto, user.id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.orders.update(id, dto, user.id);
  }

  @Post(':id/schedule')
  @ApiOperation({ summary: 'Programa o reprograma la orden' })
  schedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ScheduleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.orders.schedule(id, dto.scheduledAt, dto.assignedTo, user.id);
  }

  @Post(':id/start')
  start(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.orders.start(id, user.id);
  }

  @Post(':id/complete')
  @ApiOperation({ summary: 'Marca la orden como completada (requiere confirm: true)' })
  complete(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteServiceOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.orders.complete(id, dto, user.id);
  }

  @Post(':id/cancel')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.orders.cancel(id, dto.reason, user.id);
  }

  @Post(':id/photos')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' }, caption: { type: 'string' } },
    },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  addPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PhotoCaptionDto,
    @CurrentUser() user: AuthUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw badRequest('FILE_REQUIRED', 'Selecciona una foto.');
    return this.orders.addPhoto(id, file.buffer, dto.caption, user.id);
  }

  @Get(':id/photos/:photoId')
  async getPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @Res() res: Response,
  ) {
    const photo = await this.orders.readPhoto(id, photoId);
    res.type(photo.mimeType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(photo.buffer);
  }

  @Delete(':id/photos/:photoId')
  @HttpCode(204)
  async removePhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.orders.removePhoto(id, photoId, user.id);
  }
}
