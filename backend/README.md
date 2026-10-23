# EcoSur Manager — API

NestJS 12 · Prisma 7 · PostgreSQL 17.

```bash
cp .env.example .env
npm install
npx prisma migrate deploy && npm run db:seed
npm run start:dev          # http://localhost:3000/api/v1 · Swagger /api/docs
npm run lint && npm test && npm run test:e2e
```

| Script | Uso |
|---|---|
| `db:seed` / `db:seed:demo` | Configuración base / datos ficticios de desarrollo |
| `admin:create` / `admin:reset-password` | Alta y recuperación de administrador (variables `ADMIN_*`) |
| `prisma:migrate` / `prisma:deploy` / `prisma:studio` | Migraciones y explorador |

Documentación: [`../docs`](../docs).
