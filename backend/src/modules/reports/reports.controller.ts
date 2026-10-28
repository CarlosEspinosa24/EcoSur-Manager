import { Controller, Get, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  CsvQueryDto,
  PeriodQueryDto,
  ProfitQueryDto,
  ReportQueryDto,
  SearchQueryDto,
  TopItemsQueryDto,
} from './reports.dto.js';
import { FinanceService } from './finance.service.js';
import { ReportsService, toCsv } from './reports.service.js';
import { SearchService } from './search.service.js';

@ApiTags('Dashboard y reportes')
@ApiBearerAuth()
@Controller()
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly searchService: SearchService,
    private readonly finance: FinanceService,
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

  @Get('reports/expenses')
  @ApiOperation({
    summary: 'Gastos por periodo, categoría y método (CSV: un renglón por gasto)',
  })
  async expenses(@Query() q: ReportQueryDto, @Res({ passthrough: true }) res: Response) {
    if (q.format !== 'csv') return this.finance.expenses(q.from, q.to, q.groupBy);
    const r = await this.finance.expenseRows(q.from, q.to);
    return this.csv(res, `gastos_${r.period.from}_${r.period.to}`, r.rows, [
      { key: 'date', label: 'Fecha' },
      { key: 'folio', label: 'Folio' },
      { key: 'category', label: 'Categoría' },
      { key: 'description', label: 'Descripción' },
      { key: 'supplier', label: 'Proveedor' },
      { key: 'method', label: 'Método' },
      { key: 'reference', label: 'Referencia' },
      { key: 'amount', label: 'Importe' },
      { key: 'sale', label: 'Venta' },
      { key: 'serviceOrder', label: 'Orden de servicio' },
    ]);
  }

  @Get('reports/profit')
  @ApiOperation({
    summary:
      'Utilidad del periodo: ventas sin impuestos − costo de lo vendido − gastos de operación',
  })
  async profit(@Query() q: ProfitQueryDto, @Res({ passthrough: true }) res: Response) {
    const r = await this.finance.profit(q.from, q.to);
    if (q.format !== 'csv') return r;
    const rows = [
      { concept: 'Ventas sin impuestos', amount: r.sales.revenue },
      { concept: 'Costo de lo vendido', amount: `-${r.costOfSales.total}` },
      { concept: 'Utilidad bruta', amount: r.grossProfit },
      ...r.expenses.byCategory.map((c) => ({ concept: `Gasto: ${c.name}`, amount: `-${c.total}` })),
      { concept: 'Gastos de operación', amount: `-${r.expenses.operating}` },
      { concept: 'Utilidad neta', amount: r.netProfit },
      { concept: '(Informativo) Compras de mercancía', amount: r.expenses.merchandisePurchases },
      { concept: '(Informativo) Impuestos cobrados en ventas', amount: r.sales.tax },
    ].map((row) => ({ ...row, amount: row.amount.replace(/^--/, '') }));
    return this.csv(res, `utilidad_${r.period.from}_${r.period.to}`, rows, [
      { key: 'concept', label: 'Concepto' },
      { key: 'amount', label: 'Importe' },
    ]);
  }

  @Get('reports/cash-flow')
  @ApiOperation({ summary: 'Flujo de efectivo: pagos recibidos (entradas) y gastos (salidas)' })
  async cashFlow(@Query() q: ReportQueryDto, @Res({ passthrough: true }) res: Response) {
    const r = await this.finance.cashFlow(q.from, q.to, q.groupBy);
    if (q.format !== 'csv') return r;
    return this.csv(res, `flujo_efectivo_${r.period.from}_${r.period.to}`, r.items, [
      { key: 'period', label: 'Periodo' },
      { key: 'inflow', label: 'Entradas' },
      { key: 'outflow', label: 'Salidas' },
      { key: 'net', label: 'Neto' },
      { key: 'cumulative', label: 'Acumulado' },
    ]);
  }

  @Get('sales/:id/profit')
  @ApiOperation({ summary: 'Utilidad de una venta (costo de conceptos y gastos ligados)' })
  saleProfit(@Param('id', ParseUUIDPipe) id: string) {
    return this.finance.saleProfit(id);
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
