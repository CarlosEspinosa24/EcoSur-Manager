# EcoSur Manager

Aplicación móvil de gestión para un negocio de **venta e instalación de aires acondicionados y paneles solares**. Digitaliza clientes, catálogo, cotizaciones en PDF, ventas, pagos, órdenes de servicio, garantías y reportes.

| Parte | Tecnología |
|---|---|
| App móvil (`mobile/`) | Expo SDK 58 · React Native 0.88 · TypeScript · Expo Router · React Query · React Hook Form + Zod · SecureStore |
| API (`backend/`) | Node.js 24 · NestJS 12 · TypeScript · REST versionada (`/api/v1`) · JWT + refresh tokens · Swagger · PDFKit |
| Base de datos | PostgreSQL 17 · Prisma 7 (migraciones versionadas) |
| Calidad | ESLint · Prettier · Vitest (unitarias + integración con PostgreSQL) · Jest (móvil) |

## Inicio rápido (desarrollo)

Requisitos: Node.js 24, Docker Desktop, Git y la app **Expo Go** en un teléfono Android.

```bash
# 1. Base de datos (PostgreSQL en el puerto 5433)
docker compose up -d

# 2. API
cd backend
cp .env.example .env          # luego edita JWT_ACCESS_SECRET
npm install
npx prisma migrate deploy
npm run db:seed               # configuración base (categorías, métodos de pago, folios)
npm run db:seed:demo          # opcional: datos ficticios de demostración
# crear el administrador (PowerShell):
#   $env:ADMIN_EMAIL="tu@correo.com"; $env:ADMIN_NAME="Tu nombre"; $env:ADMIN_PASSWORD="ClaveSegura2026"; npm run admin:create
npm run start:dev             # http://localhost:3000/api/v1  ·  Swagger: http://localhost:3000/api/docs

# 3. App móvil
cd ../mobile
cp .env.example .env          # EXPO_PUBLIC_API_URL=http://<IP-de-tu-PC>:3000/api/v1
npm install
npx expo start                # escanea el QR con Expo Go
```

Guía detallada: [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Documentación

- [Estado del proyecto y próximos pasos](docs/PROJECT_STATUS.md)
- [Arquitectura](docs/ARCHITECTURE.md) · [Decisiones técnicas](docs/DECISIONS.md)
- [Base de datos y diagrama ER](docs/DATABASE.md)
- [API](docs/API.md) · colección de pruebas: [docs/api.http](docs/api.http)
- [Instalación](docs/INSTALLATION.md) · [Despliegue](docs/DEPLOYMENT.md)
- [Pruebas](docs/TESTING.md) · [Guía de usuario](docs/USER_GUIDE.md)

## Avisos importantes

- Las notas de venta y comprobantes **no son facturas fiscales (CFDI)**. La facturación electrónica sería una integración independiente.
- No se incluyen tasas de impuestos, datos fiscales ni condiciones comerciales: el negocio los configura en la app.
- Nunca subas archivos `.env` ni credenciales al repositorio.
