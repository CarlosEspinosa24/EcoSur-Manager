# EcoSur Manager

Aplicación móvil de gestión para un negocio de **venta e instalación de aires acondicionados y paneles solares**. Digitaliza clientes, catálogo, cotizaciones en PDF, ventas, pagos, órdenes de servicio, garantías y reportes.

| Parte | Tecnología |
|---|---|
| App móvil (`mobile/`) | Expo SDK 58 · React Native 0.88 · TypeScript · Expo Router · React Query · React Hook Form + Zod · SecureStore |
| API (`backend/`) | Node.js 24 · NestJS 12 · TypeScript · REST versionada (`/api/v1`) · JWT + refresh tokens · Swagger · PDFKit |
| Base de datos | PostgreSQL 17 · Prisma 7 (migraciones versionadas) |
| Calidad | ESLint · Prettier · Vitest (unitarias + integración con PostgreSQL) · Jest (móvil) |

## Inicio rápido (desarrollo)

Requisitos: Node.js 24, Docker Desktop abierto, Git y la app **Expo Go** en el teléfono.

**Primera vez** (PowerShell, desde la carpeta raíz del proyecto):

```powershell
Copy-Item .env.example .env                   # pon una contraseña en POSTGRES_PASSWORD
Copy-Item backend\.env.example backend\.env   # misma contraseña en DATABASE_URL; edita JWT_ACCESS_SECRET
Copy-Item mobile\.env.example mobile\.env     # deja EXPO_PUBLIC_API_URL=auto
npm run setup                                 # instala todo, crea las tablas y datos base
cd backend
$env:ADMIN_EMAIL="tu@correo.com"; $env:ADMIN_NAME="Tu nombre"; $env:ADMIN_PASSWORD="ClaveSegura2026"; npm run admin:create
cd ..
```

**Cada día** (desde la carpeta raíz):

```bash
npm run dev
```

Levanta la base de datos, la API y Expo, y muestra el **código QR** y la dirección `exp://…` para Expo Go. Detecta sola la IP de tu PC: al cambiar de red Wi‑Fi no hay que editar nada. `Ctrl+C` detiene todo.

| Comando (raíz) | Qué hace |
|---|---|
| `npm run dev` | Todo el entorno de desarrollo |
| `npm run stop` | Cierra servidores que hayan quedado abiertos (puertos 3000 y 8081) |
| `npm run local` | **Uso diario** sin Metro: la API sirve la web en `http://localhost:3000` ([modo local](docs/LOCAL_MODE.md)) |
| `npm run local:build` / `npm run local:stop` | Compilar (tras actualizar el código) / detener el modo local |
| `npm run status` | Estado de Docker, base de datos, API, compilaciones, migraciones y respaldos |
| `npm run api` / `npm run app` | Solo la API / solo Expo |
| `npm run db` / `npm run db:stop` | Encender / apagar PostgreSQL |
| `npm run backup` | Respaldo inmediato de la base ([guía de respaldos](docs/BACKUPS.md)) |
| `npm run backup:schedule` | Programa el respaldo diario en Windows |
| `npm test` | Todas las pruebas (backend + móvil) |
| `npm run lint` | Lint de backend y móvil |

Guía detallada: [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Documentación

- [Estado del proyecto y próximos pasos](docs/PROJECT_STATUS.md)
- [Arquitectura](docs/ARCHITECTURE.md) · [Decisiones técnicas](docs/DECISIONS.md)
- [Base de datos y diagrama ER](docs/DATABASE.md)
- [API](docs/API.md) · colección de pruebas: [docs/api.http](docs/api.http)
- [Instalación](docs/INSTALLATION.md) · [Modo local y conexión Android](docs/LOCAL_MODE.md) · [Despliegue](docs/DEPLOYMENT.md) · [Respaldos](docs/BACKUPS.md)
- [Pruebas](docs/TESTING.md) · [Guía de usuario](docs/USER_GUIDE.md)
- [Sistema de diseño](docs/DESIGN_SYSTEM.md)

## Avisos importantes

- Las notas de venta y comprobantes **no son facturas fiscales (CFDI)**. La facturación electrónica sería una integración independiente.
- No se incluyen tasas de impuestos, datos fiscales ni condiciones comerciales: el negocio los configura en la app.
- Nunca subas archivos `.env` ni credenciales al repositorio.

## Licencia

EcoSur Manager se distribuye con la [licencia MIT](LICENSE). Los componentes de terceros (dependencias de npm y `.agents/skills/`) conservan sus propias licencias.
