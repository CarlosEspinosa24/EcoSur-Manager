import { Injectable, Logger } from '@nestjs/common';
import type { QuoteItem, SaleItem } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { notFound } from '../../common/errors.js';
import { dec, formatMoney } from '../../common/money/money.js';
import {
  CLAIM_STATUS_LABEL,
  formatDate,
  formatDateOnly,
  formatDateTime,
  PAYMENT_STATUS_LABEL,
  QUOTE_STATUS_LABEL,
  SERVICE_STATUS_LABEL,
  SERVICE_TYPE_LABEL,
  WARRANTY_TYPE_LABEL,
} from '../../common/labels.js';
import { toZonedDateString } from '../../common/dates/business-time.js';
import { BusinessSnapshot, SettingsService } from '../settings/settings.service.js';
import { StorageService } from '../shared/storage.service.js';
import { CustomerSnapshot, customerSnapshot } from '../shared/snapshots.js';
import { PdfLine, renderPdf } from './pdf-renderer.js';

const NOT_FISCAL = 'Documento informativo: no es un comprobante fiscal digital (CFDI).';

export interface PdfFile {
  filename: string;
  buffer: Buffer;
}

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly storage: StorageService,
  ) {}

  async quote(id: string): Promise<PdfFile> {
    const q = await this.prisma.quote.findUnique({
      where: { id },
      include: { items: { orderBy: { position: 'asc' } }, customer: true },
    });
    if (!q) throw notFound('Cotización');
    const ctx = await this.context();
    const money = (v: { toString(): string }) => formatMoney(v.toString(), q.currency);
    const isDraft = q.status === 'DRAFT';

    const buffer = await renderPdf({
      title: 'COTIZACIÓN',
      folio: q.folio,
      date: formatDate(q.issuedAt ?? q.createdAt, ctx.tz),
      stamp:
        q.status === 'SENT' || q.status === 'ACCEPTED'
          ? null
          : QUOTE_STATUS_LABEL[q.status].toUpperCase() + (isDraft ? ' (SIN VALIDEZ)' : ''),
      meta: [
        ...(q.validUntil
          ? ([['Vigencia', formatDateOnly(q.validUntil)]] as [string, string][])
          : []),
        ['Moneda', q.currency],
      ],
      business: (q.businessSnapshot as BusinessSnapshot | null) ?? ctx.business,
      logo: ctx.logo,
      customer: (q.customerSnapshot as CustomerSnapshot | null) ?? customerSnapshot(q.customer),
      lines: q.items.map((i) => this.line(i, q.currency)),
      totals: [
        { label: 'Subtotal', value: money(q.subtotal) },
        ...(dec(q.discountTotal).gt(0)
          ? [{ label: 'Descuentos', value: `-${money(q.discountTotal)}` }]
          : []),
        ...(dec(q.taxTotal).gt(0) ? [{ label: 'Impuestos', value: money(q.taxTotal) }] : []),
        { label: 'TOTAL', value: money(q.total), strong: true },
      ],
      sections: [
        {
          title: 'Instalación',
          body: [
            q.installationAddress && `Domicilio: ${q.installationAddress}`,
            q.installationDetails,
          ]
            .filter(Boolean)
            .join('\n'),
        },
        { title: 'Observaciones', body: q.notes },
        { title: 'Condiciones', body: q.terms },
      ],
      disclaimer: 'Precios válidos durante la vigencia indicada. ' + NOT_FISCAL,
      footer: ctx.footer,
    });
    return { filename: `${q.folio}.pdf`, buffer };
  }

  async sale(id: string): Promise<PdfFile> {
    const s = await this.prisma.sale.findUnique({
      where: { id },
      include: {
        items: { orderBy: { position: 'asc' } },
        payments: { where: { status: 'VALID' }, orderBy: { paidAt: 'asc' } },
        quote: { select: { folio: true } },
      },
    });
    if (!s) throw notFound('Venta');
    const ctx = await this.context();
    const money = (v: { toString(): string }) => formatMoney(v.toString(), s.currency);

    const paymentsBody = s.payments
      .map(
        (p) =>
          `${formatDate(p.paidAt, ctx.tz)} · ${p.folio} · ${p.methodName} · ${money(p.amount)}`,
      )
      .join('\n');

    const buffer = await renderPdf({
      title: 'NOTA DE VENTA',
      folio: s.folio,
      date: formatDate(s.saleDate, ctx.tz),
      stamp: s.status === 'CANCELLED' ? 'CANCELADA' : null,
      meta: [
        ['Estado de pago', PAYMENT_STATUS_LABEL[s.paymentStatus]],
        ...(s.quote ? ([['Cotización', s.quote.folio]] as [string, string][]) : []),
      ],
      business: s.businessSnapshot as unknown as BusinessSnapshot,
      logo: ctx.logo,
      customer: s.customerSnapshot as unknown as CustomerSnapshot,
      lines: s.items.map((i) => this.line(i, s.currency)),
      totals: [
        { label: 'Subtotal', value: money(s.subtotal) },
        ...(dec(s.discountTotal).gt(0)
          ? [{ label: 'Descuentos', value: `-${money(s.discountTotal)}` }]
          : []),
        ...(dec(s.taxTotal).gt(0) ? [{ label: 'Impuestos', value: money(s.taxTotal) }] : []),
        { label: 'TOTAL', value: money(s.total), strong: true },
        { label: 'Pagado', value: money(s.amountPaid) },
        { label: 'Saldo pendiente', value: money(s.balance) },
      ],
      sections: [
        { title: 'Pagos registrados', body: paymentsBody || null },
        { title: 'Observaciones', body: s.notes },
        { title: 'Condiciones', body: s.terms },
        { title: 'Motivo de cancelación', body: s.cancelReason },
      ],
      disclaimer: NOT_FISCAL,
      footer: ctx.footer,
    });
    return { filename: `${s.folio}.pdf`, buffer };
  }

  async payment(id: string): Promise<PdfFile> {
    const p = await this.prisma.payment.findUnique({
      where: { id },
      include: { sale: true },
    });
    if (!p) throw notFound('Pago');
    const ctx = await this.context();
    const money = (v: { toString(): string }) => formatMoney(v.toString(), p.sale.currency);

    // Saldo inmediatamente después de este pago (pagos válidos registrados hasta él).
    const paidUpTo = await this.prisma.payment.aggregate({
      where: {
        saleId: p.saleId,
        status: 'VALID',
        OR: [{ paidAt: { lt: p.paidAt } }, { paidAt: p.paidAt, createdAt: { lte: p.createdAt } }],
      },
      _sum: { amount: true },
    });
    const paid = dec(paidUpTo._sum.amount);
    const balanceAfter = dec(p.sale.total).minus(paid);

    const buffer = await renderPdf({
      title: 'COMPROBANTE DE PAGO',
      folio: p.folio,
      date: formatDateTime(p.paidAt, ctx.tz),
      stamp: p.status === 'CANCELLED' ? 'PAGO CANCELADO' : null,
      meta: [
        ['Venta', p.sale.folio],
        ['Método', p.methodName],
        ...(p.reference ? ([['Referencia', p.reference]] as [string, string][]) : []),
      ],
      business: p.sale.businessSnapshot as unknown as BusinessSnapshot,
      logo: ctx.logo,
      customer: p.sale.customerSnapshot as unknown as CustomerSnapshot,
      totals: [
        { label: 'IMPORTE RECIBIDO', value: money(p.amount), strong: true },
        { label: 'Total de la venta', value: money(p.sale.total) },
        { label: 'Pagado a la fecha', value: money(paid) },
        { label: 'Saldo después del pago', value: money(balanceAfter) },
      ],
      sections: [
        { title: 'Notas', body: p.notes },
        { title: 'Motivo de cancelación', body: p.cancelReason },
      ],
      signatures: ['Recibió'],
      disclaimer: NOT_FISCAL,
      footer: ctx.footer,
    });
    return { filename: `${p.folio}.pdf`, buffer };
  }

  async serviceOrder(id: string): Promise<PdfFile> {
    const o = await this.prisma.serviceOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        sale: { select: { folio: true } },
        materials: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!o) throw notFound('Orden de servicio');
    const ctx = await this.context();

    const materials = o.materials
      .map((m) => `• ${dec(m.quantity).toString()} ${m.unit} — ${m.description}`)
      .join('\n');

    const buffer = await renderPdf({
      title: 'ORDEN DE SERVICIO',
      folio: o.folio,
      date: formatDate(o.createdAt, ctx.tz),
      stamp: o.status === 'CANCELLED' ? 'CANCELADA' : null,
      meta: [
        ['Tipo', SERVICE_TYPE_LABEL[o.type]],
        ['Estado', SERVICE_STATUS_LABEL[o.status]],
        ...(o.scheduledAt
          ? ([['Programada', formatDateTime(o.scheduledAt, ctx.tz)]] as [string, string][])
          : []),
        ...(o.completedAt
          ? ([['Finalizada', formatDateTime(o.completedAt, ctx.tz)]] as [string, string][])
          : []),
        ...(o.assignedTo ? ([['Responsable', o.assignedTo]] as [string, string][]) : []),
        ...(o.sale ? ([['Venta', o.sale.folio]] as [string, string][]) : []),
      ],
      business: ctx.business,
      logo: ctx.logo,
      customer: customerSnapshot(o.customer),
      sections: [
        {
          title: 'Domicilio del servicio',
          body: [o.serviceAddress, o.locationReferences && `Referencias: ${o.locationReferences}`]
            .filter(Boolean)
            .join('\n'),
        },
        { title: 'Equipos relacionados', body: o.relatedEquipment },
        { title: 'Descripción del trabajo', body: o.description },
        { title: 'Materiales utilizados', body: materials || null },
        { title: 'Trabajo realizado', body: o.workPerformed },
        { title: 'Observaciones', body: o.observations },
        { title: 'Condiciones', body: ctx.serviceTerms },
        { title: 'Motivo de cancelación', body: o.cancelReason },
      ],
      signatures: ['Técnico / responsable', 'Conformidad del cliente'],
      footer: ctx.footer,
    });
    return { filename: `${o.folio}.pdf`, buffer };
  }

  async warranty(id: string): Promise<PdfFile> {
    const w = await this.prisma.warranty.findUnique({
      where: { id },
      include: {
        customer: true,
        sale: { select: { folio: true } },
        serviceOrder: { select: { folio: true } },
        claims: { orderBy: { reportedAt: 'asc' } },
      },
    });
    if (!w) throw notFound('Garantía');
    const ctx = await this.context();
    const today = toZonedDateString(new Date(), ctx.tz);
    const expired = w.endDate && w.endDate.toISOString().slice(0, 10) < today;

    const claims = w.claims
      .map(
        (c) =>
          `${formatDate(c.reportedAt, ctx.tz)} · ${CLAIM_STATUS_LABEL[c.status]} · ${c.description}${c.resolution ? `\n   Resolución: ${c.resolution}` : ''}`,
      )
      .join('\n');

    const buffer = await renderPdf({
      title: 'CONSTANCIA DE GARANTÍA',
      folio: w.folio,
      date: formatDate(w.createdAt, ctx.tz),
      stamp: w.status === 'VOID' ? 'ANULADA' : expired ? 'VENCIDA' : null,
      meta: [
        ['Tipo', WARRANTY_TYPE_LABEL[w.type]],
        ['Inicio', formatDateOnly(w.startDate)],
        ['Vencimiento', w.endDate ? formatDateOnly(w.endDate) : 'No especificado'],
        ...(w.sale ? ([['Venta', w.sale.folio]] as [string, string][]) : []),
        ...(w.serviceOrder
          ? ([['Orden de servicio', w.serviceOrder.folio]] as [string, string][])
          : []),
      ],
      business: ctx.business,
      logo: ctx.logo,
      customer: customerSnapshot(w.customer),
      sections: [
        {
          title: 'Producto o servicio',
          body: [w.itemDescription, w.serialNumber && `Número de serie: ${w.serialNumber}`]
            .filter(Boolean)
            .join('\n'),
        },
        {
          title: 'Condiciones de cobertura',
          body: w.coverage ?? 'Consultar las condiciones con el negocio o el fabricante.',
        },
        { title: 'Documento de referencia', body: w.referenceDocument },
        { title: 'Historial de atención', body: claims || null },
        { title: 'Observaciones', body: w.notes },
        { title: 'Motivo de anulación', body: w.voidReason },
      ],
      footer: ctx.footer,
    });
    return { filename: `${w.folio}.pdf`, buffer };
  }

  // ---------- helpers ----------

  private line(i: QuoteItem | SaleItem, currency: string): PdfLine {
    const discount = dec(i.discountAmount);
    const detail = [
      [i.brand, i.model].filter(Boolean).join(' '),
      i.taxName && dec(i.taxRate).gt(0)
        ? `${i.taxName} ${dec(i.taxRate).times(100).toString()} %`
        : null,
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      description: i.description,
      detail: detail || null,
      quantity: dec(i.quantity).toString(),
      unit: i.unit,
      unitPrice: formatMoney(i.unitPrice.toString(), currency),
      discount: discount.gt(0)
        ? i.discountType === 'PERCENT'
          ? `${dec(i.discountValue).toString()} %`
          : `-${formatMoney(discount, currency)}`
        : '—',
      total: formatMoney(dec(i.subtotal).minus(discount), currency),
    };
  }

  private async context() {
    const s = await this.settings.get();
    let logo: Buffer | null = null;
    if (s.logoPath) {
      try {
        logo = await this.storage.read(s.logoPath);
      } catch {
        this.logger.warn('No se encontró el archivo del logotipo configurado');
      }
    }
    return {
      tz: s.timezone,
      business: await this.settings.snapshot(),
      logo,
      footer: s.documentFooter,
      serviceTerms: s.defaultServiceTerms,
    };
  }
}
