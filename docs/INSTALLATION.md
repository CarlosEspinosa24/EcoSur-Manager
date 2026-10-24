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

Desde la raíz del proyecto, crea el archivo `.env` con la contraseña de la base:

```powershell
Copy-Item .env.example .env
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"   # genera una contraseña
```

Pega la contraseña generada en `POSTGRES_PASSWORD` de `.env` y luego:

```bash
docker compose up -d
```

Crea el contenedor `ecosur-postgres` (PostgreSQL 17) en el **puerto 5433** con las bases `ecosur_dev` y `ecosur_test`. El puerto solo acepta conexiones **desde esta misma PC** (`127.0.0.1`); otros equipos de la red no pueden conectarse a la base. Sin `POSTGRES_PASSWORD`, Docker Compose se niega a arrancar.

## 3. Backend

```bash
cd backend
copy .env.example .env        # (PowerShell: Copy-Item .env.example .env)
```

Edita `backend/.env`:

- `JWT_ACCESS_SECRET`: genera uno con
  `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
- En `DATABASE_URL` y `TEST_DATABASE_URL`, reemplaza `CAMBIA_ESTA_CONTRASENA` por el mismo valor de `POSTGRES_PASSWORD` del `.env` de la raíz.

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
copy .env.example .env        # contiene EXPO_PUBLIC_API_URL=auto
npm install
```

Con `EXPO_PUBLIC_API_URL=auto`, la app usa la misma IP desde la que Expo Go la cargó (la de tu PC) y el puerto 3000. **No hay que editar nada al cambiar de red Wi‑Fi.** Solo escribe una URL fija para una compilación con servidor publicado (`https://…`). La app instalada (APK) no usa este valor: la dirección del servidor se escribe en la propia app ([modo local → Android](LOCAL_MODE.md#conectar-la-app-android)).

## 5. Arranque diario: un solo comando

Desde la **carpeta raíz** del proyecto (no desde `backend` ni `mobile`):

```bash
npm run dev
```

El script `scripts/dev.mjs`:

1. levanta PostgreSQL con Docker;
2. revisa que los puertos 3000 y 8081 estén libres;
3. detecta la IP Wi‑Fi de la PC (ignora adaptadores virtuales de WSL, Hyper‑V o VirtualBox) y se la indica a Expo;
4. muestra el **código QR** y la dirección `exp://IP:8081`;
5. arranca la API y Expo juntos. `Ctrl+C` detiene ambos.

Si aparece "El puerto 3000 (o 8081) ya está en uso", quedó un servidor abierto de antes (por ejemplo, cerraste la terminal sin `Ctrl+C`). Ejecuta `npm run stop` y luego `npm run dev`.

Cómo abrir la app:

- **Android**: en Expo Go toca **Scan QR code** (no uses la cámara del teléfono) o **Enter URL manually** y escribe la dirección `exp://…`.
- **iPhone**: con Expo Go instalado, escanea el QR con la app Cámara y acepta el permiso de **red local**.
- **Navegador de la PC** (para probar rápido): abre `http://localhost:8081`. Es solo para desarrollo: la sesión se guarda en el navegador sin cifrar, los PDF se abren en otra pestaña y las confirmaciones usan los diálogos del navegador. La experiencia real es la del teléfono.

Si la IP detectada no es la correcta (por ejemplo, con varias redes conectadas):

```powershell
$env:DEV_HOST="192.168.1.50"; npm run dev
```

### Al cambiar de red Wi‑Fi

- No hay que tocar archivos: vuelve a ejecutar `npm run dev` y usa el QR nuevo.
- Marca la red nueva como **Privada** en Windows (Configuración → Red e Internet → Wi‑Fi → tu red). La regla del firewall solo aplica en redes privadas.
- Las redes de escuelas, oficinas o cafeterías suelen aislar los dispositivos entre sí; en ese caso usa el hotspot del teléfono.

### Si el teléfono no se conecta a la API

1. Abre en el navegador del teléfono `http://<IP>:3000/api/v1/health`. Debe responder `{"status":"ok"}`.
2. Si no responde, el **Firewall de Windows** está bloqueando el puerto. En PowerShell **como administrador**:
   ```powershell
   New-NetFirewallRule -DisplayName "EcoSur dev" -Direction Inbound -Protocol TCP -LocalPort 3000,8081 -Action Allow -Profile Private
   ```
   y verifica que tu red Wi‑Fi esté marcada como **Privada**.
3. Si la red aísla los dispositivos, usa el hotspot del teléfono.
4. Si cambiaste `mobile/.env`, vuelve a ejecutar `npm run dev` (limpia la caché de Expo automáticamente).

## 6. Verificar todo

Desde la carpeta raíz:

```bash
npm run lint
npm test
```
