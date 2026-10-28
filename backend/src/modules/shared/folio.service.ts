import { Injectable } from '@nestjs/common';
import { FolioType } from '../../generated/prisma/client.js';
import { PrismaTx } from '../../prisma/prisma.service.js';
import { parseDateString, toZonedDateString } from '../../common/dates/business-time.js';

export const DEFAULT_FOLIO_PREFIXES: Record<FolioType, string> = {
  QUOTE: 'COT',
  SALE: 'VTA',
  PAYMENT: 'PAG',
  SERVICE_ORDER: 'OS',
  WARRANTY: 'GAR',
  EXPENSE: 'GTO',
};

/**
 * Genera folios legibles y únicos: PREFIJO-AÑO-NÚMERO (p. ej. COT-2026-0007).
 * Debe llamarse dentro de la misma transacción que crea el documento, de modo que
 * si la creación falla, el número no se consume.
 */
@Injectable()
export class FolioService {
  async next(tx: PrismaTx, type: FolioType, timeZone: string, now = new Date()): Promise<string> {
    const { year } = parseDateString(toZonedDateString(now, timeZone));

    // Incremento atómico: si dos solicitudes llegan a la vez, PostgreSQL las serializa.
    const rows = await tx.$queryRaw<{ last_number: number }[]>`
      INSERT INTO folio_counters (type, year, last_number)
      VALUES (${type}::"FolioType", ${year}, 1)
      ON CONFLICT (type, year)
      DO UPDATE SET last_number = folio_counters.last_number + 1
      RETURNING last_number`;
    const number = rows[0].last_number;

    const format = await tx.folioFormat.findUnique({ where: { type } });
    const prefix = format?.prefix ?? DEFAULT_FOLIO_PREFIXES[type];
    const padding = format?.padding ?? 4;
    return `${prefix}-${year}-${String(number).padStart(padding, '0')}`;
  }
}
