import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/decorators/auth.decorators.js';
import { CurrentUser } from '../../common/decorators/auth.decorators.js';
import {
  CreateCustomerDto,
  ListCustomersQueryDto,
  SetCustomerActiveDto,
  UpdateCustomerDto,
} from './customers.dto.js';
import { CustomersService } from './customers.service.js';

@ApiTags('Clientes')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @ApiOperation({ summary: 'Lista y busca clientes por nombre, teléfono o correo' })
  list(@Query() q: ListCustomersQueryDto) {
    return this.customers.list(q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle del cliente con saldo pendiente y conteos' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.customers.get(id);
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Cotizaciones, ventas, pagos, servicios y garantías del cliente' })
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.customers.history(id);
  }

  @Post()
  create(@Body() dto: CreateCustomerDto, @CurrentUser() user: AuthUser) {
    return this.customers.create(dto, user.id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCustomerDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.customers.update(id, dto, user.id);
  }

  @Patch(':id/active')
  @ApiOperation({ summary: 'Activa o desactiva un cliente (no se borra el historial)' })
  setActive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetCustomerActiveDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.customers.setActive(id, dto.isActive, user.id);
  }
}
