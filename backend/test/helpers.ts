import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { API_PREFIX, setupApp } from '../src/setup-app.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { seedBase } from '../prisma/seed-base.js';

/** Identificador único de esta ejecución, para que los datos no choquen con corridas anteriores. */
export const RUN = Date.now().toString(36);

/** Teléfono aleatorio de 10 dígitos. */
export const uniquePhone = () => '55' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');

export const TEST_ADMIN = { email: 'test-admin@ecosur.test', password: 'PruebaSegura123' };

export interface TestContext {
  app: INestApplication;
  prisma: PrismaService;
  token: string;
  /** Cliente HTTP con el prefijo /api/v1 y el token de sesión ya incluidos. */
  api: {
    get: (path: string) => request.Test;
    post: (path: string, body?: object) => request.Test;
    patch: (path: string, body?: object) => request.Test;
    put: (path: string, body?: object) => request.Test;
    delete: (path: string) => request.Test;
  };
}

export async function createTestApp(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false });
  setupApp(app);
  await app.init();

  const prisma = app.get(PrismaService);
  await seedBase(prisma);
  await prisma.user.upsert({
    where: { email: TEST_ADMIN.email },
    create: {
      email: TEST_ADMIN.email,
      name: 'Admin Pruebas',
      passwordHash: await hashPassword(TEST_ADMIN.password),
    },
    update: { failedLoginAttempts: 0, lockedUntil: null, isActive: true },
  });

  const server = app.getHttpServer();
  const login = await request(server)
    .post(`/${API_PREFIX}/auth/login`)
    .send(TEST_ADMIN)
    .expect(200);
  const token = login.body.accessToken as string;

  const url = (p: string) => `/${API_PREFIX}${p}`;
  const auth = (t: request.Test) => t.set('Authorization', `Bearer ${token}`);
  const api = {
    get: (p: string) => auth(request(server).get(url(p))),
    post: (p: string, body?: object) => {
      const req = auth(request(server).post(url(p)));
      return body === undefined ? req : req.send(body);
    },
    patch: (p: string, body?: object) => auth(request(server).patch(url(p))).send(body ?? {}),
    put: (p: string, body?: object) => auth(request(server).put(url(p))).send(body ?? {}),
    delete: (p: string) => auth(request(server).delete(url(p))),
  };
  return { app, prisma, token, api };
}

/** Crea un cliente de prueba con datos únicos. */
export async function createCustomer(ctx: TestContext, overrides: object = {}) {
  const res = await ctx.api
    .post('/customers', {
      name: `Cliente ${RUN} ${Math.random()}`,
      phone: uniquePhone(),
      ...overrides,
    })
    .expect(201);
  return res.body as { id: string; name: string };
}

export async function createItem(ctx: TestContext, overrides: object = {}) {
  const res = await ctx.api
    .post('/catalog/items', {
      type: 'PRODUCT',
      name: `Equipo ${Math.random()}`,
      salePrice: '1000.00',
      ...overrides,
    })
    .expect(201);
  return res.body as { id: string; salePrice: string };
}
