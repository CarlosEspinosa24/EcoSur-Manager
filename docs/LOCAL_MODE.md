# Modo local (uso diario)

Para usar EcoSur Manager en el negocio sin Metro ni Expo Go. La API compilada sirve también la web, en una sola dirección:

- En la PC: **http://localhost:3000**
- En otros equipos de la misma Wi‑Fi: **http://IP-de-la-PC:3000** (el lanzador muestra la dirección y un QR)

El modo de desarrollo (`npm run dev`) sigue existiendo para programar. Los dos usan el puerto 3000, así que **no pueden correr a la vez**.

## Comandos (desde la raíz del proyecto)

| Comando | Cuándo |
|---|---|
| `npm run local:build` | Tras actualizar el código (no cada día). Compila la API y la web. Se niega si hay un servidor en el puerto 3000. |
| `npm run local` | Para empezar a trabajar. Deja la ventana abierta mientras se usa. |
| `Ctrl+C` en esa ventana, o `npm run local:stop` | Para detener. La base de datos sigue encendida para el respaldo diario. |
| `npm run status` | Para saber si todo está bien (no cambia nada). |
| `npm run db:stop` | Solo si quieres apagar también la base de datos. |

## Qué revisa `npm run local` antes de arrancar

1. **Docker**: si no responde, pide abrir Docker Desktop.
2. **PostgreSQL**: lo enciende (`docker compose up -d`) y espera a que responda.
3. **Puerto 3000 libre**: si está ocupado (por ejemplo, por `npm run dev`), pide ejecutar `npm run stop`.
4. **Compilaciones**: si faltan, pide `npm run local:build`. Si son más antiguas que el código, solo avisa.
5. **Migraciones**: lo comprueba **solo leyendo** (`prisma migrate status`). Si hay pendientes, se detiene y explica qué hacer; **nunca las aplica solo**.
6. **Respaldos**: avisa si el último falló o tiene más de 2 días.

Después arranca la API con `NODE_ENV=production`, la web y Swagger apagado. Esas variables se definen solo para ese proceso: `backend/.env` no se modifica. Usa la misma base, la misma carpeta de archivos (`backend/storage`) y las mismas sesiones de siempre.

## `npm run status`

```
Docker........................ ✔ responde
PostgreSQL.................... ✔ encendido y sano · solo en esta PC (127.0.0.1:5433)
API (localhost:3000).......... ✔ responde · modo local (sirve la web)
Metro (8081).................. · no está corriendo
Compilaciones................. ✔ API al día · web al día
Migraciones................... ✔ sin pendientes
Último respaldo............... ✔ 24 oct 2026, 8:00 p.m. · correcto
Respaldo programado........... ✔ próximo: 25 oct 2026, 8:00 p.m.
Espacio en disco.............. ✔ 42.0 GB libres
Direcciones................... · http://localhost:3000 · http://192.168.1.118:3000
```

`✔` correcto · `⚠` conviene revisar · `✖` necesita atención · `·` informativo. Termina con código 0 si no hay ningún `✖`.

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
3. **Firewall de Windows**: si el paso 2 no carga estando en la misma Wi‑Fi, permite el puerto 3000 solo en redes privadas. En **PowerShell como administrador**:
   ```powershell
   New-NetFirewallRule -DisplayName "EcoSur Manager API" -Direction Inbound -Protocol TCP -LocalPort 3000 -Profile Private -Action Allow
   ```
   Para quitar la regla: `Remove-NetFirewallRule -DisplayName "EcoSur Manager API"`.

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
| App instalada (APK) | La que escribas en *Servidor* (se guarda en el teléfono). |
| Compilación para un servidor publicado | `EXPO_PUBLIC_API_URL=https://…` en `eas.json` (perfil `production`). |

Si guardaste una dirección en el teléfono, tiene prioridad; **Usar la automática** la olvida. Detalle técnico: `mobile/src/lib/server-url.ts`.

## Problemas frecuentes

| Mensaje | Qué hacer |
|---|---|
| "Docker no responde" | Abre Docker Desktop y espera a que diga *Engine running*. |
| "El puerto 3000 ya está en uso" | `npm run stop` y vuelve a ejecutar `npm run local`. |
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
