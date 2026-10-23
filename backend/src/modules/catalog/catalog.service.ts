import { Injectable } from '@nestjs/common';
import { CatalogItemStatus, CatalogItemType, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { notFound } from '../../common/errors.js';
import { paginate } from '../../common/dto/validators.js';
import { AuditService } from '../shared/audit.service.js';
import { StorageService } from '../shared/storage.service.js';
import {
  CreateCatalogItemDto,
  CreateCategoryDto,
  ListCatalogQueryDto,
  UpdateCatalogItemDto,
  UpdateCategoryDto,
} from './catalog.dto.js';

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
  ) {}

  // ---------- Categorías ----------

  listCategories(includeInactive = false) {
    return this.prisma.category.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { items: true } } },
    });
  }

  async createCategory(dto: CreateCategoryDto, userId: string) {
    const c = await this.prisma.category.create({ data: dto });
    await this.audit.log({ userId, entityType: 'Category', entityId: c.id, action: 'CREATED' });
    return c;
  }

  async updateCategory(id: string, dto: UpdateCategoryDto, userId: string) {
    const c = await this.prisma.category.update({ where: { id }, data: dto });
    await this.audit.log({ userId, entityType: 'Category', entityId: id, action: 'UPDATED' });
    return c;
  }

  // ---------- Artículos ----------

  async list(q: ListCatalogQueryDto) {
    const where: Prisma.CatalogItemWhereInput = {};
    if (q.type) where.type = q.type as CatalogItemType;
    if (q.categoryId) where.categoryId = q.categoryId;
    if (q.status !== 'all') where.status = q.status as CatalogItemStatus;
    if (q.q) {
      where.OR = [
        { name: { contains: q.q, mode: 'insensitive' } },
        { brand: { contains: q.q, mode: 'insensitive' } },
        { model: { contains: q.q, mode: 'insensitive' } },
        { sku: { contains: q.q, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await this.prisma.$transaction([
      this.prisma.catalogItem.findMany({
        where,
        orderBy: { name: 'asc' },
        include: { category: { select: { id: true, name: true } } },
        ...paginate(q),
      }),
      this.prisma.catalogItem.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string) {
    const item = await this.prisma.catalogItem.findUnique({
      where: { id },
      include: { category: { select: { id: true, name: true } } },
    });
    if (!item) throw notFound('Producto o servicio');
    return item;
  }

  async create(dto: CreateCatalogItemDto, userId: string) {
    const item = await this.prisma.catalogItem.create({ data: dto });
    await this.audit.log({
      userId,
      entityType: 'CatalogItem',
      entityId: item.id,
      action: 'CREATED',
      data: { salePrice: dto.salePrice },
    });
    return item;
  }

  async update(id: string, dto: UpdateCatalogItemDto, userId: string) {
    const before = await this.get(id);
    const item = await this.prisma.catalogItem.update({ where: { id }, data: dto });
    await this.audit.log({
      userId,
      entityType: 'CatalogItem',
      entityId: id,
      action: 'UPDATED',
      data: {
        fields: Object.keys(dto),
        // El historial de precios queda en la bitácora; los documentos ya emitidos no cambian.
        ...(dto.salePrice !== undefined && {
          salePriceFrom: before.salePrice.toFixed(2),
          salePriceTo: dto.salePrice,
        }),
      },
    });
    return item;
  }

  async setImage(id: string, buffer: Buffer) {
    const before = await this.get(id);
    const saved = await this.storage.saveImage('catalog', buffer);
    const item = await this.prisma.catalogItem.update({
      where: { id },
      data: { imagePath: saved.key },
    });
    if (before.imagePath) await this.storage.remove(before.imagePath);
    return item;
  }

  async removeImage(id: string) {
    const before = await this.get(id);
    await this.prisma.catalogItem.update({ where: { id }, data: { imagePath: null } });
    if (before.imagePath) await this.storage.remove(before.imagePath);
  }

  async readImage(id: string) {
    const item = await this.get(id);
    if (!item.imagePath) throw notFound('Imagen');
    const buffer = await this.storage.read(item.imagePath);
    return { buffer, mime: this.storage.detectImage(buffer)?.mime ?? 'application/octet-stream' };
  }
}
