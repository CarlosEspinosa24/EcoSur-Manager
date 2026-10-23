import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/decorators/auth.decorators.js';
import { CurrentUser } from '../../common/decorators/auth.decorators.js';
import { CancelDto } from '../quotes/quotes.dto.js';
import {
  CreateClaimDto,
  CreateWarrantyDto,
  ListWarrantiesQueryDto,
  UpdateClaimDto,
  UpdateWarrantyDto,
} from './warranties.dto.js';
import { WarrantiesService } from './warranties.service.js';

@ApiTags('Garantías')
@ApiBearerAuth()
@Controller('warranties')
export class WarrantiesController {
  constructor(private readonly warranties: WarrantiesService) {}

  @Get()
  @ApiOperation({ summary: 'Lista garantías: vigentes, por vencer, vencidas o anuladas' })
  list(@Query() q: ListWarrantiesQueryDto) {
    return this.warranties.list(q);
  }

  @Get('suggestions/sale/:saleId')
  @ApiOperation({
    summary: 'Propuestas de garantía para una venta según los meses registrados en el catálogo',
  })
  suggestions(@Param('saleId', ParseUUIDPipe) saleId: string) {
    return this.warranties.suggestionsForSale(saleId);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.warranties.get(id);
  }

  @Get(':id/history')
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.warranties.history(id);
  }

  @Post()
  create(@Body() dto: CreateWarrantyDto, @CurrentUser() user: AuthUser) {
    return this.warranties.create(dto, user.id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWarrantyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.warranties.update(id, dto, user.id);
  }

  @Post(':id/void')
  @ApiOperation({ summary: 'Anula la garantía (queda registro)' })
  void(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.warranties.void(id, dto.reason, user.id);
  }

  @Post(':id/claims')
  @ApiOperation({ summary: 'Registra una incidencia de garantía' })
  addClaim(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateClaimDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.warranties.addClaim(id, dto, user.id);
  }

  @Patch(':id/claims/:claimId')
  updateClaim(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('claimId', ParseUUIDPipe) claimId: string,
    @Body() dto: UpdateClaimDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.warranties.updateClaim(id, claimId, dto, user.id);
  }
}
