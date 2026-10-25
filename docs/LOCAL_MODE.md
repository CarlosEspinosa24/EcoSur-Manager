# Modo local (uso diario)

Para usar EcoSur Manager en el negocio sin Metro ni Expo Go. La API compilada sirve también la web, en una sola dirección:

- En la PC: **http://localhost:3000**
- En otros equipos de la misma Wi‑Fi: **http://IP-de-la-PC:3000** (el lanzador muestra la dirección y un QR)

El modo de desarrollo (`npm run dev`) sigue existiendo para programar. Los dos usan el puerto 3000, así que **no pueden correr a la vez**.

## Guía rápida

Todos los comandos se escriben en la terminal de VS Code (PowerShell) desde la raíz del proyecto, `C:\dev\ecosur`, salvo que se indique otra carpeta.

### 0. Preparar una copia nueva (solo la primera vez o tras clonar)

```powershell
cd C:\dev\ecosur
npm run deps        # npm ci en raíz, backend y mobile (instala exactamente lo del package-lock.json)
```

Necesita los archivos `.env` (no están en Git): `.env` en la raíz, `backend/.env` y `mobile/.env`. Créalos desde los `.env.example` (ver [INSTALLATION.md](INSTALLATION.md)) o cópialos de otra copia del proyecto en esta PC. Después de cada `git pull` que cambie un `package-lock.json`, `npm run status` avisa y basta con repetir `npm run deps`.

> Todas las copias del proyecto en esta PC usan **la misma base de datos** (proyecto de Docker `ecosurmanager`, contenedor `ecosur-postgres`). `docker-compose.yml` fija ese nombre para que una copia nueva no cree una base vacía.

### 1. Arrancar EcoSur en la PC

```powershell
npm run local:build   # solo tras actualizar el código
npm run local         # deja esta ventana abierta; Ctrl+C o npm run local:stop para detener
npm run status        # en otra ventana, para comprobar que todo está bien
```

Una sola vez: `npm run firewall` (acceso desde los teléfonos) y, si quieres que arranque solo al iniciar sesión, `npm run local:autostart`.

### 2. Abrir la versión web

- En la PC: http://localhost:3000
- Otro equipo o el navegador del celular en la misma Wi‑Fi: `http://IP-de-la-PC:3000` (la IP la muestran `npm run local` y `npm run status`).

### 3. Iniciar Expo Go (desarrollo)

Instala en el teléfono **Expo Go** compatible con el SDK 58 (la versión actual de la tienda). PC y teléfono en la misma Wi‑Fi.

```powershell
npm run stop          # si estaba corriendo npm run local (los dos usan el puerto 3000)
npm run dev           # base de datos + API de desarrollo + Metro, con QR para Expo Go
```

Android: en Expo Go toca **Scan QR code** (o *Enter URL manually* con la dirección `exp://IP:8081` que muestra). iPhone: escanea el QR con la Cámara.

Si ya tienes la API corriendo por separado, solo Metro: `npm run app` (raíz) o `cd mobile; npx expo start` (siempre desde `mobile`, nunca desde la raíz).

**Modo LAN (predeterminado)**: Expo Go carga la app desde `IP-de-la-PC:8081` y la app usa automáticamente `http://IP-de-la-PC:3000/api/v1`. No hay que escribir nada.

**Modo túnel** (solo si el teléfono no puede llegar a la PC por la Wi‑Fi: red de invitados, aislamiento de clientes, otra red):

```powershell
cd mobile; npx expo login; cd ..   # el túnel de Expo exige una cuenta de Expo (gratuita); solo la primera vez
npm run app:tunnel                 # Metro accesible desde internet por un dominio *.exp.direct
```

El túnel **solo transporta Metro (el código de la app), no la API**. Con túnel la app no adivina el servidor: lo pide en el inicio de sesión (*Servidor*).
- Si el teléfono está en la misma Wi‑Fi, escribe `IP-de-la-PC:3000`.
- Si está en otra red, la API necesita su propio túnel HTTPS (por ejemplo `cloudflared tunnel --url http://localhost:3000` o `ngrok http 3000`) y en *Servidor* se escribe la dirección `https://…` que te dé. La app rechaza `http://` hacia internet a propósito; no se desactiva esa protección.

### 4. Configurar el servidor desde el celular

Solo hace falta en el APK instalado o con Expo Go en modo túnel (en modo LAN es automático):
en la pantalla de inicio de sesión, **Servidor → Cambiar**, escribe `IP-de-la-PC:3000` y toca **Probar y guardar**. Detalles en [Conectar la app Android](#conectar-la-app-android).

### 5. Diagnosticar errores de conexión

1. En la PC: `npm run status`.
2. En el navegador del teléfono: `http://IP-de-la-PC:3000/api/v1/health` debe mostrar `{"status":"ok",…}`.
3. Si no carga: misma Wi‑Fi, red *Privada* en Windows y `npm run firewall` (ver [Diagnóstico paso a paso](#diagnóstico-paso-a-paso)). Para Expo Go en modo LAN, `npm run firewall -- --expo` (puerto **8081**, Metro).

### 6. Expo Go, development build y APK

| | Expo Go | Development build | APK instalable |
|---|---|---|---|
| Qué es | App genérica de Expo que carga tu código desde Metro | Tu app compilada con `expo-dev-client`, que carga el código desde Metro | Tu app compilada con el código incluido |
| Necesita la PC con Metro | Sí (`npm run dev`) | Sí | No; solo `npm run local` (la API) |
| Para qué | Programar y probar cambios al instante | Probar código nativo o plugins que Expo Go no incluye | Uso diario en el negocio |
| Cómo se obtiene | Tienda de apps | No configurada en este proyecto (perfil `development` de `eas.json`, falta instalar `expo-dev-client`) | `npm run apk:build` |
| Nombre, ícono, splash | Los de Expo Go | Los de EcoSur | Los de EcoSur |

Todas las librerías nativas del proyecto forman parte del SDK 58 y `expo-doctor` no señala ninguna incompatible con Expo Go (solo diferencias de versión de parche). Aun así, esto no se puede comprobar con Expo Go:
- El plugin `withLocalNetworkHttp` (permiso de `http://` en Android) no se aplica: Expo Go ya permite `http://`. Esa parte solo se verifica en el APK.
- Nombre, ícono, splash, identificador `mx.ecosur.manager` y textos de permisos (cámara, galería) son los de Expo Go.
- Los datos guardados (sesión, servidor) son de Expo Go, separados de los del APK.

Hoy **no hace falta una development build**: no hay módulos nativos propios. Sería necesaria si se agrega una librería que no esté en Expo Go.

## Comandos (desde la raíz del proyecto)

| Comando | Cuándo |
|---|---|
| `npm run local:build` | Tras actualizar el código (no cada día). Compila la API y la web. Se niega si hay un servidor en el puerto 3000. |
| `npm run local` | Para empezar a trabajar. Deja la ventana abierta mientras se usa. |
| `Ctrl+C` en esa ventana, o `npm run local:stop` | Para detener. La base de datos sigue encendida para el respaldo diario. |
| `npm run status` | Para saber si todo está bien (no cambia nada). |
| `npm run firewall` | Una vez: permite que los teléfonos de la Wi‑Fi lleguen a la PC. Ver [Firewall](#firewall). |
| `npm run local:autostart` | Una vez: EcoSur arranca solo al iniciar sesión en Windows. Ver [Arranque automático](#arranque-automático). |
| `npm run db:stop` | Solo si quieres apagar también la base de datos. |

## Qué revisa `npm run local` antes de arrancar

1. **Dependencias de npm** (raíz y backend): si faltan, indica el comando (`npm run deps`); si el `package-lock.json` cambió desde la última instalación, avisa.
2. **EcoSur ya en marcha**: si el modo local ya está corriendo, muestra sus direcciones y no arranca otra copia. Si es la API de `npm run dev`, pide `npm run stop`.
3. **Docker y PostgreSQL**: si Docker no responde, pide abrir Docker Desktop. Si el contenedor ya corre no lo toca; si está detenido lo enciende; solo si no existe lo crea con `docker compose`. Espera a que responda.
4. **Puerto 3000 libre**: si lo ocupa otro programa, lo indica.
5. **Compilaciones**: si faltan, pide `npm run local:build`. Si son más antiguas que el código, solo avisa.
6. **Migraciones**: lo comprueba **solo leyendo** (`prisma migrate status`). Si hay pendientes, se detiene y explica qué hacer; **nunca las aplica solo**.
7. **Respaldos**: avisa si el último falló o tiene más de 2 días.

Después arranca la API con `NODE_ENV=production`, la web y Swagger apagado. Esas variables se definen solo para ese proceso: `backend/.env` no se modifica. Usa la misma base, la misma carpeta de archivos (`backend/storage`) y las mismas sesiones de siempre.

## `npm run status`

```
Dependencias npm.............. ✔ instaladas (raíz, backend, mobile)
Docker........................ ✔ responde
PostgreSQL.................... ✔ encendido y sano · solo en esta PC (127.0.0.1:5433)
API (localhost:3000).......... ✔ responde · modo local (sirve la web)
Metro (8081).................. · no está corriendo
Compilaciones................. ✔ API al día · web al día
Migraciones................... ✔ sin pendientes
Último respaldo............... ✔ 24 oct 2026, 8:00 p.m. · correcto
Respaldo programado........... ✔ próximo: 25 oct 2026, 8:00 p.m.
Espacio en disco.............. ✔ 42.0 GB libres
Firewall (puerto 3000)........ ✔ regla de EcoSur activa (solo redes privadas)
Arranque automático........... ✔ al iniciar sesión · último: 25 oct 2026, 8:01 a.m. correcto
Direcciones................... · http://localhost:3000 · http://192.168.1.118:3000
```

`✔` correcto · `⚠` conviene revisar · `✖` necesita atención · `·` informativo. Termina con código 0 si no hay ningún `✖`. Si la red activa está marcada como pública, aparece además una fila `Red ⚠`.

## Firewall

Para que los teléfonos de la Wi‑Fi lleguen a la PC, el Firewall de Windows debe permitir el puerto de la API (3000):

```powershell
npm run firewall                 # crea la regla "EcoSur Manager API" (Windows pide permiso de administrador)
npm run firewall -- --expo       # además el puerto 8081 de Metro, para Expo Go
npm run firewall -- --estado     # muestra las reglas de EcoSur y el tipo de red (no cambia nada)
npm run firewall -- --quitar     # elimina solo las reglas de EcoSur
```

- La regla vale **solo para redes privadas**: en una Wi‑Fi pública (cafetería, aeropuerto) el puerto sigue cerrado. Si tu red aparece como pública, márcala como privada (Configuración → Red e Internet → la red → Tipo de perfil de red).
- Los scripts solo crean, revisan o quitan sus propias reglas (grupo "EcoSur Manager"); nunca tocan otras.
- Si se cancela el aviso de administrador, no se cambia nada.
- Otras reglas pueden estar abriendo ya el puerto 3000 (por ejemplo, las que crea Windows la primera vez que un programa pide acceso a la red). Por eso `status` muestra `⚠` sin la regla propia aunque el celular se conecte: créala para no depender de reglas ajenas. Para revisar o quitar reglas ajenas: *Firewall de Windows Defender con seguridad avanzada → Reglas de entrada*.

Equivalente manual (PowerShell como administrador):
`New-NetFirewallRule -DisplayName "EcoSur Manager API" -Group "EcoSur Manager" -Direction Inbound -Protocol TCP -LocalPort 3000 -Profile Private -Action Allow`

## Arranque automático

Para que EcoSur arranque solo al encender la PC e iniciar sesión, sin abrir ninguna ventana:

```powershell
npm run local:autostart                 # crea la tarea "EcoSur Manager - Inicio automático" (no necesita administrador)
npm run local:autostart -- --probar     # la ejecuta ahora, para comprobarla sin reiniciar
npm run local:autostart -- --estado     # si está activa y cómo fue el último arranque
npm run local:autostart -- --quitar     # elimina la tarea
```

- Se ejecuta 30 s después de iniciar sesión: `node scripts/local.mjs --autostart`. Hace **las mismas comprobaciones** que `npm run local` y tampoco aplica migraciones.
- Si Docker Desktop no está abierto, lo abre y lo espera hasta 5 minutos. También puedes activar en Docker Desktop *Settings → General → Start Docker Desktop when you sign in*.
- Si EcoSur ya está en marcha, no arranca otra copia.
- No hay ventana: los mensajes van a `logs/local.log` (ignorado por Git; al pasar de 5 MB se guarda como `local.old.log`). `npm run status` muestra si el último arranque fue correcto o por qué falló.
- Para detenerlo: `npm run local:stop`. Para el resto del día, `npm run local` dirá que ya está en marcha.
- Requiere haber compilado antes (`npm run local:build`). Tras actualizar el código: `npm run local:stop`, `npm run local:build` y `npm run local:autostart -- --probar` (o reinicia la sesión).
- Si la API se cae después de arrancar, no se reinicia sola: `status` lo indica y basta con `npm run local`.

## Conectar la app Android

La app instalada (APK) se conecta a la PC por la Wi‑Fi. La PC debe tener `npm run local` abierto.

1. En la PC, `npm run local` muestra la línea **App Android: en "Servidor" escribe 192.168.x.x:3000**.
2. En el teléfono, en la pantalla de inicio de sesión, toca **Cambiar** junto a *Servidor* (la primera vez el campo ya aparece abierto), escribe esa dirección y toca **Probar y guardar**.
3. La app comprueba que en esa dirección responda EcoSur Manager y solo entonces la guarda. Después inicia sesión como siempre.

La dirección queda guardada en el teléfono. La pestaña *Más* muestra al final a qué servidor está conectada la app.

### Compilar el APK

Se compila en la PC desde una copia del proyecto en una ruta corta **fuera de OneDrive**. Windows limita las rutas a 260 caracteres y la compilación C++ de Android crea rutas muy largas.

Requisitos: Android SDK con un NDK (lo instala Android Studio), JDK 17 o 21 y unos 8 GB libres. El script los busca solo y explica qué falta.

```powershell
# La primera vez:
git clone https://github.com/CarlosEspinosa24/EcoSur-Manager.git C:\dev\ecosur
cd C:\dev\ecosur\mobile; npm ci; cd ..
# Cada vez que quieras un APK nuevo (en C:\dev\ecosur):
git pull
npm run apk:build
```

- El APK queda en `C:\dev\ecosur\apk\EcoSur-Manager-<versión>-<fecha>.apk` y el script lo verifica: firma, permiso de HTTP local y código de la app incluido.
- La primera compilación tarda unos 15–20 minutos; las siguientes, menos.
- El APK **no lleva una dirección fija**: la dirección del servidor se escribe en la app, así que el mismo APK sirve aunque cambie la IP de la PC.
- Está firmado con la llave de depuración de Android. Sirve para instalarlo en los teléfonos del negocio, pero no para publicarlo en Google Play, que exige una llave propia.

### Instalar el APK en el teléfono

1. Copia el `.apk` al teléfono (cable USB, o compártelo contigo mismo por WhatsApp o correo).
2. Ábrelo desde *Archivos* o *Descargas*. Android pedirá permitir **"Instalar apps desconocidas"** para esa app (Archivos, WhatsApp…). Acéptalo; puedes quitar el permiso después.
3. Si Google Play Protect muestra un aviso por ser una app sin publicar, elige **Instalar de todas formas**.
4. Abre **EcoSur Manager** y sigue los pasos de arriba para escribir la dirección del servidor.

Con el teléfono conectado por USB y la *depuración USB* activada, también se instala desde la PC:
`%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe install -r C:\dev\ecosur\apk\<archivo>.apk`

Para **actualizar**, instala el APK nuevo encima del anterior. La dirección del servidor se conserva y los datos están en la PC, no en el teléfono.

### Condiciones de la red Wi‑Fi

- El teléfono y la PC deben estar en **la misma red** (mismo router). Con datos móviles o en otra Wi‑Fi no funciona.
- Evita la **red de invitados** del router: suele aislar a los equipos entre sí ("aislamiento de clientes / AP isolation").
- Una **VPN** activa en el teléfono o en la PC puede impedir la conexión.
- En Windows, la red debe estar marcada como **Privada** (Configuración → Red e Internet → la Wi‑Fi → Tipo de perfil de red).
- La conexión es `http://` sin cifrar: úsala solo en la red del negocio o de casa, no en Wi‑Fi públicas.

### Si cambia la IP de la PC

El router puede asignar otra IP a la PC (por ejemplo, tras reiniciarlo o al cambiar de red). Los síntomas: el teléfono dice que no hay conexión con el servidor e indica la dirección anterior.

1. `npm run local` (o `npm run status`) muestra la IP actual.
2. En el teléfono: cierra sesión (o espera a que la app te lleve al inicio), toca **Cambiar** en *Servidor*, escribe la nueva dirección y **Probar y guardar**.

Para que no cambie, reserva una IP fija para la PC en la configuración del router (opción "reserva DHCP" o "IP estática"; depende de cada modelo).

### Diagnóstico paso a paso

1. **En la PC**: `npm run status` debe decir `API … modo local` y `Todo en orden`.
2. **En el navegador del teléfono**, abre `http://IP-de-la-PC:3000/api/v1/health`.
   - Muestra `{"status":"ok",…}`: la red funciona; revisa que en la app esté escrita la misma dirección.
   - No carga: el teléfono no llega a la PC. Revisa la Wi‑Fi (arriba) y el firewall (abajo).
3. **Firewall de Windows**: si el paso 2 no carga estando en la misma Wi‑Fi, ejecuta `npm run firewall` (ver [Firewall](#firewall)). Para Expo Go en modo LAN: `npm run firewall -- --expo`.

| Mensaje en la app | Significado |
|---|---|
| "no respondió" / "No se pudo conectar con …" | El teléfono no llega a la PC: `npm run local` cerrado, otra Wi‑Fi, IP cambiada o firewall. |
| "…responde, pero su base de datos no está disponible" | La PC responde, pero Docker/PostgreSQL no: revisa Docker Desktop y `npm run status`. |
| "…responde un programa que no es EcoSur Manager" | IP o puerto equivocados (por ejemplo, la del router). |
| "http:// solo se permite en la red local" | Escribiste una dirección de internet sin `https://`. Por seguridad, la app solo acepta conexiones sin cifrar en direcciones locales (10.x, 172.16–31.x, 192.168.x, `*.local`). |
| "Falta configurar la dirección del servidor" | Escribe la dirección en *Servidor* en la pantalla de inicio de sesión. |

### De dónde toma la app la dirección

| Dónde corre | Dirección que usa |
|---|---|
| Web (navegador) | La misma de la página: `http://localhost:3000` o `http://IP:3000`. No hay nada que configurar. |
| Expo Go (desarrollo, `npm run dev`) | La IP de la PC desde la que Expo Go cargó la app. Automática. |
| Expo Go con `--tunnel` | La que escribas en *Servidor* (el dominio del túnel solo sirve Metro, no la API). |
| App instalada (APK) | La que escribas en *Servidor* (se guarda en el teléfono). |
| Compilación para un servidor publicado | `EXPO_PUBLIC_API_URL=https://…` en `eas.json` (perfil `production`). |

Si guardaste una dirección en el teléfono, tiene prioridad; **Usar la automática** la olvida. Detalle técnico: `mobile/src/lib/server-url.ts`.

## Problemas frecuentes

| Mensaje | Qué hacer |
|---|---|
| "Faltan dependencias de npm" (antes: `ERR_MODULE_NOT_FOUND … qrcode-terminal`) | `npm run deps`. Pasa en una copia recién clonada o si se borró `node_modules`. |
| "Docker no responde" | Abre Docker Desktop y espera a que diga *Engine running*. |
| "El puerto 3000 ya está en uso por otro programa" | Ciérralo. Si es un servidor de EcoSur que quedó colgado, `npm run stop`. `npm run stop` solo detiene procesos de EcoSur: si dice "lo usa otro programa", ciérralo tú. |
| `container name "/ecosur-postgres" is already in use` | Una versión antigua de `docker-compose.yml` sin `name: ecosurmanager`. Actualiza el código (`git pull`); **no borres el contenedor**, tiene la base real. |
| Expo: "no se pudo crear el túnel" / pide iniciar sesión | `cd mobile; npx expo login`, o usa el modo LAN (`npm run dev`). |
| Expo Go: "Project is incompatible with this version of Expo Go" | Actualiza Expo Go desde la tienda (debe ser compatible con el SDK 58). |
| "Falta compilar la API o la web" | `npm run local:build`. |
| "migraciones pendientes" | `npm run backup`, luego `npm --prefix backend run prisma:deploy`, luego `npm run local`. |
| "La API se detuvo inesperadamente" | Lee los mensajes de arriba en la misma ventana; `npm run status` ayuda a ver si es la base de datos. |
| La app muestra "No hay conexión" o error 503 | La base de datos no responde: revisa Docker Desktop. La app se recupera sola al volver la base (botón *Reintentar*). |
| La primera vez en `localhost:3000` pide iniciar sesión | Es normal: el navegador guarda la sesión por dirección (antes era `localhost:8081`). |
| Desde el celular no carga `http://IP:3000` | Ver [Diagnóstico paso a paso](#diagnóstico-paso-a-paso). |
| "Quedan X GB libres en el disco" (⚠ por debajo de 10 GB, ✖ por debajo de 2 GB) | Libera espacio en el disco C: (Docker, la base de datos y los respaldos lo usan). Con el disco lleno, PostgreSQL deja de poder guardar. |

## Notas técnicas

- `local:stop` termina la API de forma inmediata. PostgreSQL deshace cualquier operación a medias, así que no se corrompen datos; aun así, `Ctrl+C` es la forma preferida.
- Al entrar por IP (no por `localhost`), el navegador muestra dos advertencias sobre las cabeceras `Cross-Origin-Opener-Policy` y `Origin-Agent-Cluster`. Son informativas: se deben a que la conexión es HTTP y desaparecen con HTTPS.
- La web compilada queda en `mobile/web-build/` (ignorada por Git). `npm run build:web` compila solo la web.
- **HTTP en Android**: Android bloquea `http://` en las apps instaladas. El plugin `mobile/plugins/withLocalNetworkHttp.js` lo permite para el APK de uso local (Android no deja limitarlo por rangos de IP, así que el límite lo pone la app: solo acepta `http://` hacia direcciones locales). Para una compilación de producción con HTTPS se desactiva con `ECOSUR_HTTPS_ONLY=1` (ya puesto en el perfil `production` de `eas.json`).
- Las solicitudes de la app tienen un tiempo límite (30 s; 2 min para subir fotos), para que una IP equivocada muestre un mensaje en lugar de quedarse esperando.
