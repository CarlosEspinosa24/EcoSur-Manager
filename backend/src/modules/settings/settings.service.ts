import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService, PrismaTx } from '../../prisma/prisma.service.js';
import { badRequest, notFound } from '../../common/errors.js';
import { AuditService } from '../shared/audit.service.js';
import { DEFAULT_FOLIO_PREFIXES } from '../shared/folio.service.js';
import {
  CreatePaymentMethodDto,
  CreateTaxRateDto,
  FOLIO_TYPES,
  UpdateBusinessSettingsDto,
  UpdateFolioFormatDto,
  UpdatePaymentMethodDto,
  UpdateTaxRateDto,
} from './settings.dto.js';

/** Datos del negocio que se copian en los documentos emitidos. */
export interface BusinessSnapshot {
  businessName: string;
  legalName: string | null;
  taxId: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  website: string | null;
}

const isValidTimeZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ---------- Datos del negocio ----------

  /** Devuelve la configuración (la crea con valores por defecto si aún no existe). */
  get(tx?: PrismaTx) {
    return (tx ?? this.prisma).businessSettings.upsert({
      where: { id: 1 },
      create: { id: 1 },
      update: {},
    });
  }

  async timezone(): Promise<string> {
    return (await this.get()).timezone;
  }

  async snapshot(tx?: PrismaTx): Promise<BusinessSnapshot> {
    const s = await this.get(tx);
    return {
      businessName: s.businessName,
      legalName: s.legalName,
      taxId: s.taxId,
      phone: s.phone,
      email: s.email,
      address: s.address,
      website: s.website,
    };
  }

  async update(dto: UpdateBusinessSettingsDto, userId: string) {
    if (dto.timezone && !isValidTimeZone(dto.timezone)) {
      throw badRequest('INVALID_TIMEZONE', 'Zona horaria no reconocida.');
    }
    await this.get();
    const updated = await this.prisma.businessSettings.update({ where: { id: 1 }, data: dto });
    await this.audit.log({
      userId,
      entityType: 'BusinessSettings',
      entityId: '1',
      action: 'UPDATED',
      data: { fields: Object.keys(dto) },
    });
    return updated;
  }

  async setLogoPath(logoPath: string | null) {
    await this.get();
    return this.prisma.businessSettings.update({ where: { id: 1 }, data: { logoPath } });
  }

  // ---------- Impuestos ----------

  listTaxRates(includeInactive = false) {
    return this.prisma.taxRate.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
  }

  async createTaxRate(dto: CreateTaxRateDto, userId: string) {
    const rate = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) await tx.taxRate.updateMany({ data: { isDefault: false } });
      return tx.taxRate.create({ data: dto });
    });
    await this.audit.log({
      userId,
      entityType: 'TaxRate',
      entityId: rate.id,
      action: 'CREATED',
      data: { ...dto },
    });
    return rate;
  }

  async updateTaxRate(id: string, dto: UpdateTaxRateDto, userId: string) {
    const rate = await this.prisma.$transaction(async (tx) => {
      if (!(await tx.taxRate.findUnique({ where: { id } }))) throw notFound('Impuesto');
      if (dto.isDefault)
        await tx.taxRate.updateMany({ where: { id: { not: id } }, data: { isDefault: false } });
      return tx.taxRate.update({ where: { id }, data: dto });
    });
    await this.audit.log({
      userId,
      entityType: 'TaxRate',
      entityId: id,
      action: 'UPDATED',
      data: { ...dto },
    });
    return rate;
  }

  /** Impuesto predeterminado activo, o null si el negocio no ha configurado ninguno. */
  defaultTaxRate(tx?: PrismaTx) {
    return (tx ?? this.prisma).taxRate.findFirst({ where: { isDefault: true, isActive: true } });
  }

  // ---------- Métodos de pago ----------

  listPaymentMethods(includeInactive = false) {
    return this.prisma.paymentMethod.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async createPaymentMethod(dto: CreatePaymentMethodDto, userId: string) {
    const m = await this.prisma.paymentMethod.create({ data: dto });
    await this.audit.log({
      userId,
      entityType: 'PaymentMethod',
      entityId: m.id,
      action: 'CREATED',
      data: { ...dto },
    });
    return m;
  }

  async updatePaymentMethod(id: string, dto: UpdatePaymentMethodDto, userId: string) {
    const m = await this.prisma.paymentMethod.update({ where: { id }, data: dto });
    await this.audit.log({
      userId,
      entityType: 'PaymentMethod',
      entityId: id,
      action: 'UPDATED',
      data: { ...dto },
    });
    return m;
  }

  // ---------- Folios ----------

  async listFolioFormats() {
    const stored = await this.prisma.folioFormat.findMany();
    return FOLIO_TYPES.map((type) => {
      const f = stored.find((s) => s.type === type);
      return { type, prefix: f?.prefix ?? DEFAULT_FOLIO_PREFIXES[type], padding: f?.padding ?? 4 };
    });
  }

  async updateFolioFormat(dto: UpdateFolioFormatDto, userId: string) {
    const data: Prisma.FolioFormatUncheckedCreateInput = {
      type: dto.type,
      prefix: dto.prefix,
      padding: dto.padding ?? 4,
    };
    const f = await this.prisma.folioFormat.upsert({
      where: { type: dto.type },
      create: data,
      update: data,
    });
    await this.audit.log({
      userId,
      entityType: 'FolioFormat',
      entityId: dto.type,
      action: 'UPDATED',
      data: { ...data },
    });
    return f;
  }
}
