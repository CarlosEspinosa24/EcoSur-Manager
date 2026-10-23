import request from 'supertest';
import { hashPassword } from '../src/modules/auth/password.js';
import { API_PREFIX } from '../src/setup-app.js';
import { createTestApp, RUN, TEST_ADMIN, TestContext } from './helpers.js';

describe('Autenticación (e2e)', () => {
  let ctx: TestContext;
  const url = (p: string) => `/${API_PREFIX}${p}`;
  const server = () => ctx.app.getHttpServer();

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  it('rechaza rutas privadas sin token', async () => {
    const res = await request(server()).get(url('/customers')).expect(401);
    expect(res.body.code).toBe('AUTH_REQUIRED');
  });

  it('rechaza tokens inválidos', async () => {
    const res = await request(server())
      .get(url('/customers'))
      .set('Authorization', 'Bearer abc.def.ghi')
      .expect(401);
    expect(res.body.code).toBe('TOKEN_INVALID');
  });

  it('no permite registrar administradores públicamente', async () => {
    await request(server()).post(url('/auth/register')).send({}).expect(404);
    await request(server()).post(url('/users')).send({}).expect(404);
  });

  it('responde igual para correo inexistente y contraseña incorrecta', async () => {
    const a = await request(server())
      .post(url('/auth/login'))
      .send({ email: 'nadie@x.com', password: 'x' })
      .expect(401);
    const b = await request(server())
      .post(url('/auth/login'))
      .send({ email: TEST_ADMIN.email, password: 'incorrecta' })
      .expect(401);
    expect(a.body.message).toBe(b.body.message);
  });

  it('inicia sesión, renueva con rotación y cierra sesión', async () => {
    const login = await request(server()).post(url('/auth/login')).send(TEST_ADMIN).expect(200);
    expect(login.body.user.email).toBe(TEST_ADMIN.email);
    expect(login.body.user.passwordHash).toBeUndefined();

    const r1 = await request(server())
      .post(url('/auth/refresh'))
      .send({ refreshToken: login.body.refreshToken })
      .expect(200);
    expect(r1.body.refreshToken).not.toBe(login.body.refreshToken);

    await request(server())
      .get(url('/auth/me'))
      .set('Authorization', `Bearer ${r1.body.accessToken}`)
      .expect(200);

    await request(server())
      .post(url('/auth/logout'))
      .send({ refreshToken: r1.body.refreshToken })
      .expect(204);
    await request(server())
      .post(url('/auth/refresh'))
      .send({ refreshToken: r1.body.refreshToken })
      .expect(401);
  });

  it('detecta reutilización de refresh token y revoca la familia', async () => {
    const login = await request(server()).post(url('/auth/login')).send(TEST_ADMIN).expect(200);
    const r1 = await request(server())
      .post(url('/auth/refresh'))
      .send({ refreshToken: login.body.refreshToken })
      .expect(200);
    // Reutilizar el token viejo invalida también el nuevo.
    await request(server())
      .post(url('/auth/refresh'))
      .send({ refreshToken: login.body.refreshToken })
      .expect(401);
    await request(server())
      .post(url('/auth/refresh'))
      .send({ refreshToken: r1.body.refreshToken })
      .expect(401);
  });

  it('bloquea la cuenta tras 5 intentos fallidos', async () => {
    const email = `bloqueo-${RUN}@ecosur.test`;
    await ctx.prisma.user.create({
      data: { email, name: 'Bloqueo', passwordHash: await hashPassword('Correcta12345') },
    });
    for (let i = 0; i < 5; i++) {
      await request(server()).post(url('/auth/login')).send({ email, password: 'mal' }).expect(401);
    }
    const res = await request(server())
      .post(url('/auth/login'))
      .send({ email, password: 'Correcta12345' })
      .expect(429);
    expect(res.body.code).toBe('ACCOUNT_LOCKED');
  });

  it('rechaza el acceso de un usuario desactivado aunque tenga token', async () => {
    const email = `inactivo-${RUN}@ecosur.test`;
    await ctx.prisma.user.create({
      data: { email, name: 'Inactivo', passwordHash: await hashPassword('Correcta12345') },
    });
    const login = await request(server())
      .post(url('/auth/login'))
      .send({ email, password: 'Correcta12345' })
      .expect(200);
    await ctx.prisma.user.update({ where: { email }, data: { isActive: false } });
    await request(server())
      .get(url('/auth/me'))
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(401);
  });

  it('cambia la contraseña validando la política y la actual', async () => {
    const email = `cambio-${RUN}@ecosur.test`;
    await ctx.prisma.user.create({
      data: { email, name: 'Cambio', passwordHash: await hashPassword('Original12345') },
    });
    const login = await request(server())
      .post(url('/auth/login'))
      .send({ email, password: 'Original12345' })
      .expect(200);
    const auth = { Authorization: `Bearer ${login.body.accessToken}` };

    await request(server())
      .post(url('/auth/change-password'))
      .set(auth)
      .send({ currentPassword: 'Original12345', newPassword: 'corta' })
      .expect(400);
    await request(server())
      .post(url('/auth/change-password'))
      .set(auth)
      .send({ currentPassword: 'equivocada', newPassword: 'NuevaClave2026' })
      .expect(400);
    await request(server())
      .post(url('/auth/change-password'))
      .set(auth)
      .send({ currentPassword: 'Original12345', newPassword: 'NuevaClave2026' })
      .expect(204);
    // Las sesiones previas quedan cerradas.
    await request(server())
      .post(url('/auth/refresh'))
      .send({ refreshToken: login.body.refreshToken })
      .expect(401);
    await request(server())
      .post(url('/auth/login'))
      .send({ email, password: 'NuevaClave2026' })
      .expect(200);
  });
});
