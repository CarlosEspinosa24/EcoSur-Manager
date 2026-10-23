import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  CsvQueryDto,
  PeriodQueryDto,
  ReportQueryDto,
  SearchQueryDto,
  TopItemsQueryDto,
} from './reports.dto.js';
import { ReportsService, toCsv } from './reports.service.js';
import { SearchService } from './search.service.js';

@ApiTags('Dashboard y reportes')
@ApiBearerAuth()
@Controller()
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly searchService: SearchService,
  ) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Indicadores del panel principal (periodo por defecto: mes actual)' })
  dashboard(@Query() q: PeriodQueryDto) {
    return this.reports.dashboard(q.from, q.to);
  }

  @Get('search')
  @ApiOperation({ summary: 'Búsqueda global en clientes, documentos y registros' })
  search(@Query() q: SearchQueryDto) {
    return this.searchService.search(q.q);
  }

  @Get('reports/sales')
  @ApiOperation({ summary: 'Ventas registradas por periodo (no equivale a dinero cobrado)' })
  async sales(@Query() q: ReportQueryDto, @Res({ passthrough: true }) res: Response) {
    const r = await this.reports.sales(q.from, q.to, q.groupBy);
    if (q.format !== 'csv') return r;
    return this.csv(res, `ventas_${r.period.from}_${r.period.to}`, r.items, [
      { key: 'period', label: 'Periodo' },
      { key: 'count', label: 'Ventas' },
      { key: 'total', label: 'Total vendido' },
      { key: 'pendingBalance', label: 'Saldo pendiente' },
    ]);
  }

  @Get('reports/income')
  @ApiOperation({ summary: 'Ingresos cobrados (pagos válidos) por periodo y método' })
  async income(@Query() q: ReportQueryDto, @Res({ passthrough: true }) res: Response) {
    const r = await this.reports.income(q.from, q.to, q.groupBy);
    if (q.format !== 'csv') return r;
    return this.csv(res, `ingresos_${r.period.from}_${r.period.to}`, r.items, [
      { key: 'period', label: 'Periodo' },
      { key: 'count', label: 'Pagos' },
      { key: 'total', label: 'Total cobrado' },
    ]);
  }

  @Get('reports/receivables')
  @ApiOperation({ summary: 'Saldos por cobrar por cliente' })
  async receivables(@Query() q: CsvQueryDto, @Res({ passthrough: true }) res: Response) {
    const r = await this.reports.receivables();
    if (q.format !== 'csv') return r;
    return this.csv(
      res,
      'saldos_por_cobrar',
      r.sales.map((s) => ({
        folio: s.folio,
        customer: s.customer.name,
        phone: s.customer.phone,
        date: s.saleDate.toISOString().slice(0, 10),
        total: s.total.toFixed(2),
        balance: s.balance.toFixed(2),
      })),
      [
        { key: 'folio', label: 'Venta' },
        { key: 'customer', label: 'Cliente' },
        { key: 'phone', label: 'Teléfono' },
        { key: 'date', label: 'Fecha' },
        { key: 'total', label: 'Total' },
        { key: 'balance', label: 'Saldo' },
      ],
    );
  }

  @Get('reports/top-items')
  @ApiOperation({ summary: 'Productos y servicios más vendidos' })
  async topItems(@Query() q: TopItemsQueryDto, @Res({ passthrough: true }) res: Response) {
    const r = await this.reports.topItems(q.from, q.to, q.limit);
    if (q.format !== 'csv') return r;
    return this.csv(res, `mas_vendidos_${r.period.from}_${r.period.to}`, r.items, [
      { key: 'description', label: 'Concepto' },
      { key: 'itemType', label: 'Tipo' },
      { key: 'quantity', label: 'Cantidad' },
      { key: 'revenue', label: 'Importe' },
      { key: 'salesCount', label: 'Ventas' },
    ]);
  }

  @Get('reports/quotes')
  @ApiOperation({ summary: 'Cotizaciones emitidas por estado y conversión a venta' })
  quotes(@Query() q: PeriodQueryDto) {
    return this.reports.quotes(q.from, q.to);
  }

  @Get('reports/service-orders')
  @ApiOperation({ summary: 'Órdenes completadas en el periodo y pendientes' })
  serviceOrders(@Query() q: PeriodQueryDto) {
    return this.reports.serviceOrders(q.from, q.to);
  }

  private csv(
    res: Response,
    name: string,
    rows: Record<string, unknown>[],
    columns: { key: string; label: string }[],
  ) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
    return toCsv(rows, columns);
  }
}
