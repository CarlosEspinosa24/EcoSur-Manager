import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/decorators/auth.decorators.js';
import { CurrentUser } from '../../common/decorators/auth.decorators.js';
import { CancelDto } from '../quotes/quotes.dto.js';
import { PaymentsService } from './payments.service.js';
import {
  CreateDirectSaleDto,
  CreatePaymentDto,
  ListPaymentsQueryDto,
  ListSalesQueryDto,
} from './sales.dto.js';
import { SalesService } from './sales.service.js';

@ApiTags('Ventas')
@ApiBearerAuth()
@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get()
  list(@Query() q: ListSalesQueryDto) {
    return this.sales.list(q);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.sales.get(id);
  }

  @Get(':id/history')
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.sales.history(id);
  }

  @Post()
  @ApiOperation({ summary: 'Registra una venta directa (idempotente por clientRequestId)' })
  createDirect(@Body() dto: CreateDirectSaleDto, @CurrentUser() user: AuthUser) {
    return this.sales.createDirect(dto, user.id);
  }

  @Post('from-quote/:quoteId')
  @ApiOperation({
    summary: 'Convierte una cotización aceptada en venta (si ya se convirtió, devuelve esa venta)',
  })
  fromQuote(@Param('quoteId', ParseUUIDPipe) quoteId: string, @CurrentUser() user: AuthUser) {
    return this.sales.createFromQuote(quoteId, user.id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancela una venta sin pagos válidos' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.sales.cancel(id, dto.reason, user.id);
  }
}

@ApiTags('Pagos')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  list(@Query() q: ListPaymentsQueryDto) {
    return this.payments.list(q);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.payments.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Registra un pago completo o parcial (idempotente)' })
  create(@Body() dto: CreatePaymentDto, @CurrentUser() user: AuthUser) {
    return this.payments.create(dto, user.id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancela un pago; queda registro y se recalcula el saldo' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payments.cancel(id, dto.reason, user.id);
  }
}
