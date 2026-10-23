import { Controller, Get, Param, ParseUUIDPipe, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { DocumentsService, PdfFile } from './documents.service.js';

/**
 * Descarga de PDF. Requieren sesión (guard global): los documentos contienen datos
 * personales y no existen URLs públicas para ellos.
 */
@ApiTags('Documentos PDF')
@ApiBearerAuth()
@ApiProduces('application/pdf')
@Controller()
export class DocumentsController {
  constructor(private readonly docs: DocumentsService) {}

  @Get('quotes/:id/pdf')
  @ApiOperation({ summary: 'PDF de cotización' })
  async quote(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    this.send(res, await this.docs.quote(id));
  }

  @Get('sales/:id/pdf')
  @ApiOperation({ summary: 'PDF de nota de venta' })
  async sale(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    this.send(res, await this.docs.sale(id));
  }

  @Get('payments/:id/pdf')
  @ApiOperation({ summary: 'PDF de comprobante de pago' })
  async payment(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    this.send(res, await this.docs.payment(id));
  }

  @Get('service-orders/:id/pdf')
  @ApiOperation({ summary: 'PDF de orden de servicio' })
  async serviceOrder(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    this.send(res, await this.docs.serviceOrder(id));
  }

  @Get('warranties/:id/pdf')
  @ApiOperation({ summary: 'PDF de constancia de garantía' })
  async warranty(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    this.send(res, await this.docs.warranty(id));
  }

  private send(res: Response, file: PdfFile) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${file.filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(file.buffer);
  }
}
