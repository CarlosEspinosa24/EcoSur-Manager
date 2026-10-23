# Instalación (entorno de desarrollo)

Probado en Windows 11 con Node.js 24.13, npm 11, Git 2.52 y Docker 29.

## 1. Requisitos

| Herramienta | Para qué | Verificar |
|---|---|---|
| Node.js 24 | Backend y app | `node -v` |
| Docker Desktop | PostgreSQL local | `docker info` (Docker Desktop debe estar abierto) |
| Git | Control de versiones | `git --version` |
| Expo Go (Android, Play Store) | Probar la app en el teléfono | Debe corresponder a **SDK 58** |

> **Nota sobre OneDrive**: el proyecto está dentro de OneDrive. `node_modules` tiene decenas de miles de archivos y la sincronización puede volver lento el equipo o bloquear archivos. Recomendado: mover el proyecto fuera de OneDrive (p. ej. `C:\dev\ecosur-manager`) o excluir las carpetas `node_modules` de la sincronización.

## 2. Base de datos

Desde la raíz del proyecto:

```bash
docker compose up -d
```

Crea el contenedor `ecosur-postgres` (PostgreSQL 17) en el **puerto 5433** con las bases `ecosur_dev` y `ecosur_test`. Las credenciales de `docker-compose.yml` son solo para desarrollo.

## 3. Backend

```bash
cd backend
copy .env.example .env        # (PowerShell: Copy-Item .env.example .env)
```

Edita `backend/.env`:

- `JWT_ACCESS_SECRET`: genera uno con
  `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
- Ajusta `DATABASE_URL` si cambiaste credenciales o puerto.

```bash
npm install                    # también genera el cliente de Prisma
npx prisma migrate deploy      # crea las tablas
npm run db:seed                # categorías, métodos de pago y formatos de folio
npm run db:seed:demo           # (opcional) clientes, catálogo y cotización ficticios
```

### Crear el administrador

No existe registro público. En PowerShell:

```powershell
$env:ADMIN_EMAIL="tu@correo.com"; $env:ADMIN_NAME="Tu Nombre"; $env:ADMIN_PASSWORD="UnaClaveSegura2026"; npm run admin:create
```

La contraseña debe tener 10+ caracteres con letras y números. Si la olvidas:

```powershell
$env:ADMIN_EMAIL="tu@correo.com"; $env:ADMIN_PASSWORD="NuevaClave2026"; npm run admin:reset-password
```

### Arrancar

```bash
npm run start:dev
```

- API: `http://localhost:3000/api/v1/health`
- Swagger: `http://localhost:3000/api/docs`

## 4. App móvil

```bash
cd mobile
copy .env.example .env
```

En `mobile/.env` pon la IP de tu PC en la red Wi‑Fi (PowerShell: `ipconfig`, busca "Dirección IPv4" del adaptador Wi‑Fi):

```
EXPO_PUBLIC_API_URL=http://192.168.1.50:3000/api/v1
```

```bash
npm install
npx expo start
```

Escanea el código QR con **Expo Go**. El teléfono y la PC deben estar en la misma red.

### Si el teléfono no se conecta a la API

1. Abre en el navegador del teléfono `http://<IP>:3000/api/v1/health`. Debe responder `{"status":"ok"}`.
2. Si no responde, el **Firewall de Windows** está bloqueando el puerto. En PowerShell **como administrador**:
   ```powershell
   New-NetFirewallRule -DisplayName "EcoSur API dev" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
   ```
   y verifica que tu red Wi‑Fi esté marcada como **Privada**.
3. Redes de oficina/escuela a veces aíslan dispositivos; prueba con el hotspot del teléfono o `npx expo start --tunnel` (el túnel es para Metro; la API seguiría necesitando ser alcanzable).
4. Después de cambiar `.env`, reinicia Expo con `npx expo start -c`.

## 5. Verificar todo

```bash
cd backend && npm run lint && npm test && npm run test:e2e
cd ../mobile && npx tsc --noEmit && npx expo lint && npm test
```
