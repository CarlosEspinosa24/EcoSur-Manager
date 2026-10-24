# Despliegue a producción

> **Estado:** preparado, **no ejecutado**. Desplegar implica contratar servicios (costos) y decisiones del negocio (dominio, proveedor). Ver "Decisiones pendientes" en [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Componentes

| Componente | Requisito |
|---|---|
| API | Contenedor Docker (`backend/Dockerfile`, verificado localmente) o Node 24 |
| PostgreSQL 17 | Servicio administrado con respaldos automáticos (recomendado) |
| Almacenamiento | Volumen persistente montado en `/data/storage` (logo y fotos) **con respaldo** |
| HTTPS | Obligatorio. La mayoría de plataformas lo dan automático; si no, proxy inverso (Caddy/Nginx) con Let's Encrypt |
| App Android | EAS Build (`mobile/eas.json`) |

Opciones razonables para un negocio pequeño (elige una): Railway, Render o Fly.io (API + PostgreSQL administrado, HTTPS incluido), o un VPS con Docker + Caddy. Compara precio, región (México/EE. UU.) y respaldos incluidos.

## Variables de entorno de producción

```
NODE_ENV=production
DATABASE_URL=postgresql://USUARIO:CLAVE@HOST:5432/ecosur?schema=public&sslmode=require
JWT_ACCESS_SECRET=<48+ bytes aleatorios, distinto al de desarrollo>
JWT_ACCESS_TTL_SECONDS=900
REFRESH_TOKEN_TTL_DAYS=30
SWAGGER_ENABLED=false
CORS_ORIGINS=                 # vacío: la app nativa no usa CORS
STORAGE_DIR=/data/storage
```

Configúralas en el panel del proveedor (nunca en el repositorio).

## Pasos

1. **Construir la imagen**: `docker build -t ecosur-backend ./backend` (o dejar que la plataforma use el `Dockerfile`).
2. **Migraciones** (paso de *release*, antes de arrancar la nueva versión):
   ```bash
   npx prisma migrate deploy
   ```
   Solo aplica migraciones pendientes; **no borra datos**. Haz un respaldo antes.
3. **Datos base y administrador** (una vez):
   ```bash
   npm run db:seed
   ADMIN_EMAIL=... ADMIN_NAME=... ADMIN_PASSWORD=... npm run admin:create
   ```
   No ejecutes `db:seed:demo` en producción (el script lo impide).
4. **Arrancar**: `node dist/main.js` (CMD de la imagen). Verifica `https://<dominio>/api/v1/health`.
5. **App**: el APK del perfil `preview` no trae una dirección fija: en la pantalla de inicio de sesión, en *Servidor*, se escribe `https://<dominio>`. Si prefieres que la traiga incluida, pon `EXPO_PUBLIC_API_URL` en ese perfil de `mobile/eas.json` (el perfil `production` ya tiene el lugar para el dominio y `ECOSUR_HTTPS_ONLY=1`, que bloquea `http://`). Genera el APK:
   ```bash
   cd mobile
   npx eas-cli@latest login          # cuenta gratuita de Expo
   npx eas-cli@latest build:configure
   npx eas-cli@latest build -p android --profile preview   # APK instalable
   ```
   Descarga el APK del enlace que muestra EAS e instálalo en el teléfono (permitir "orígenes desconocidos"). El plan gratuito de EAS tiene cola y cupo mensual limitado.
6. **Prueba en el dispositivo físico**: login, crear cliente, cotización, PDF compartido por WhatsApp, pago, orden con foto.

## Respaldos y restauración

> Esta sección es para un **servidor Linux** en la nube. Para la PC local con Windows, usa [BACKUPS.md](BACKUPS.md) (`npm run backup`). Los scripts `.sh` no se han probado en Windows.

- **Base de datos**: activa respaldos automáticos diarios del proveedor y, además, un respaldo manual semanal:
  ```bash
  DATABASE_URL="postgresql://..." ./scripts/backup-db.sh ./backups
  ```
  Guarda los `.dump` fuera del servidor (p. ej. almacenamiento en la nube cifrado).
- **Archivos**: respalda el volumen `/data/storage` con la misma frecuencia.
- **Restaurar** (en una base vacía o de prueba primero):
  ```bash
  DATABASE_URL="postgresql://..." ./scripts/restore-db.sh backups/ecosur_YYYYMMDD_HHMMSS.dump
  ```
- Prueba una restauración al menos una vez para confirmar que los respaldos sirven.

## Seguridad en producción (lista de verificación)

- [ ] HTTPS activo; la app apunta a `https://`.
- [ ] `JWT_ACCESS_SECRET` nuevo, largo y solo en el panel del proveedor.
- [ ] `SWAGGER_ENABLED=false`.
- [ ] Base de datos sin acceso público (solo desde la API) y con `sslmode=require`.
- [ ] Contraseña de administrador fuerte; borrar `ADMIN_PASSWORD` de las variables tras crear el usuario.
- [ ] Respaldos automáticos y probados.
- [ ] Logs del proveedor revisados periódicamente (errores 5xx, bloqueos de cuenta).

## Mantenimiento

- Actualizaciones: `git pull` → build → `prisma migrate deploy` → reinicio.
- Dependencias: revisar `npm audit` y actualizar con pruebas (`npm test && npm run test:e2e`).
- Nueva versión de la app: incrementar `version` en `app.json` y volver a ejecutar EAS Build.
