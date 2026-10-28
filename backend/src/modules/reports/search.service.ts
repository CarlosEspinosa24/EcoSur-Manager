import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { normalizePhone } from '../customers/customers.service.js';

const TAKE = 5;

/**
 * Búsqueda global: devuelve hasta 5 coincidencias por tipo de registro.
 * Cada documento comercial incluye la ruta de su PDF ("documentos generados").
 */
@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(q: string) {
    const text = { contains: q, mode: 'insensitive' as const };
    const digits = normalizePhone(q);

    // Gastos: consulta aparte (Prisma la ejecuta al esperarla, al final).
    const expensesQuery = this.prisma.expense.findMany({
      where: {
        OR: [{ folio: text }, { description: text }, { supplier: text }, { reference: text }],
      },
      take: TAKE,
      orderBy: { expenseDate: 'desc' },
      select: {
        id: true,
        folio: true,
        status: true,
        amount: true,
        description: true,
        expenseDate: true,
        category: { select: { name: true } },
      },
    });

    const [customers, quotes, sales, payments, serviceOrders, warranties] = await Promise.all([
      this.prisma.customer.findMany({
        where: {
          OR: [
            { name: text },
            { email: { contains: q.toLowerCase() } },
            ...(digits && digits.length >= 3 ? [{ phoneNormalized: { contains: digits } }] : []),
          ],
        },
        take: TAKE,
        orderBy: { name: 'asc' },
        select: { id: true, name: true, phone: true, email: true, isActive: true },
      }),
      this.prisma.quote.findMany({
        where: { OR: [{ folio: text }, { customer: { name: text } }] },
        take: TAKE,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          folio: true,
          status: true,
          total: true,
          createdAt: true,
          customer: { select: { name: true } },
        },
      }),
      this.prisma.sale.findMany({
        where: { OR: [{ folio: text }, { customer: { name: text } }] },
        take: TAKE,
        orderBy: { saleDate: 'desc' },
        select: {
          id: true,
          folio: true,
          status: true,
          paymentStatus: true,
          total: true,
          balance: true,
          saleDate: true,
          customer: { select: { name: true } },
        },
      }),
      this.prisma.payment.findMany({
        where: { OR: [{ folio: text }, { reference: text }, { customer: { name: text } }] },
        take: TAKE,
        orderBy: { paidAt: 'desc' },
        select: {
          id: true,
          folio: true,
          status: true,
          amount: true,
          paidAt: true,
          methodName: true,
          customer: { select: { name: true } },
        },
      }),
      this.prisma.serviceOrder.findMany({
        where: { OR: [{ folio: text }, { description: text }, { customer: { name: text } }] },
        take: TAKE,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          folio: true,
          type: true,
          status: true,
          scheduledAt: true,
          customer: { select: { name: true } },
        },
      }),
      this.prisma.warranty.findMany({
        where: {
          OR: [
            { folio: text },
            { itemDescription: text },
            { serialNumber: text },
            { customer: { name: text } },
          ],
        },
        take: TAKE,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          folio: true,
          type: true,
          status: true,
          itemDescription: true,
          endDate: true,
          customer: { select: { name: true } },
        },
      }),
    ]);

    const withPdf = <T extends { id: string }>(rows: T[], base: string) =>
      rows.map((r) => ({ ...r, pdfPath: `/${base}/${r.id}/pdf` }));

    return {
      customers,
      quotes: withPdf(quotes, 'quotes'),
      sales: withPdf(sales, 'sales'),
      payments: withPdf(payments, 'payments'),
      serviceOrders: withPdf(serviceOrders, 'service-orders'),
      warranties: withPdf(warranties, 'warranties'),
      expenses: await expensesQuery,
    };
  }
}
