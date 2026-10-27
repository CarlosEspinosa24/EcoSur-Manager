# Registro de decisiones técnicas

Formato: decisión · motivo · alternativas consideradas.

| # | Fecha | Decisión | Motivo |
|---|---|---|---|
| 1 | 2026-10-23 | **Monorepo** con `backend/`, `mobile/`, `docs/`, cada app con su propio `package.json` (sin workspaces) | Simplicidad; Metro y Nest no comparten dependencias y evitamos problemas de resolución |
| 2 | 2026-10-23 | **PostgreSQL 17 en Docker**, puerto **5433** | No había PostgreSQL instalado; el 5432 lo ocupa otro contenedor del usuario (`container-postgres`), que no se tocó |
| 3 | 2026-10-23 | **Prisma 7.10.1** (no 8) | La etiqueta `latest` de npm apuntaba a `8.0.0-rc` (versión candidata); se usó la última estable |
| 4 | 2026-10-23 | **NestJS 12 con ESM y Vitest** (lo que genera el CLI actual) | Estándar actual del framework; imports con extensión `.js` |
| 5 | 2026-10-23 | **ESLint** en lugar de oxlint (default de Nest 12) | Requisito del proyecto |
| 6 | 2026-10-23 | **JWT de acceso (15 min) + refresh token opaco (30 días) rotado**, guardado como hash SHA‑256 con detección de reutilización | Sesiones largas en el teléfono sin exponer tokens de larga vida; revocables desde el servidor |
| 7 | 2026-10-23 | **Argon2id** para contraseñas | Recomendación OWASP; funciona en Windows y Linux sin compilar |
| 8 | 2026-10-23 | **Sin registro público; administradores por CLI** (`admin:create`, `admin:reset-password`) | Requisito de bloqueo de registros públicos. La recuperación requiere acceso al servidor (no hay servicio de correo configurado) |
| 9 | 2026-10-23 | **Dinero como `Decimal(12,2)` y texto en JSON**; redondeo half‑up por renglón | Evita errores de punto flotante; regla comercial común |
| 10 | 2026-10-23 | **Impuesto por renglón** elegido de tasas configuradas (`taxRateId`; omitido = predeterminado; `null` = exento) | Permite mezclar conceptos con y sin impuesto sin suponer tasas |
| 11 | 2026-10-23 | **Descuento por renglón** (porcentaje o monto), sin descuento global | Simplicidad y trazabilidad; un descuento global se puede aplicar renglón por renglón |
| 12 | 2026-10-23 | **Folio asignado al crear** (incluso borradores): `PREFIJO-AÑO-NNNN` por tipo y año | Referencia legible desde el primer momento; contador atómico |
| 13 | 2026-10-23 | **Vencimiento de cotizaciones "perezoso"** (al consultar) | No depende de tareas programadas; resultado siempre correcto |
| 14 | 2026-10-23 | **Venta desde cotización solo si está aceptada**; `quote_id` único (una conversión por cotización, aun si la venta se cancela) | Requisito de no duplicar; para revender se duplica la cotización |
| 15 | 2026-10-23 | **Cancelar una venta exige cancelar antes sus pagos** | Operaciones auditables sin borrar movimientos |
| 16 | 2026-10-23 | **Saldo recalculado desde la suma de pagos válidos** en cada cambio, con `SELECT … FOR UPDATE` | Evita deriva acumulada y sobrepagos concurrentes |
| 17 | 2026-10-23 | **PDF generados en el backend con PDFKit**, bajo demanda, con fuente **DejaVu Sans incrustada** | Mismo resultado en cualquier teléfono; acceso controlado; Unicode completo (≥, ℃, →) |
| 18 | 2026-10-23 | **Estado de garantía calculado** (vigente / por vencer / vencida / sin fecha / anulada) | Nunca queda desactualizado |
| 19 | 2026-10-23 | **Archivos (logo, fotos) en disco privado** servidos por endpoints autenticados, tipo validado por firma de bytes | Sin URLs públicas para datos personales. En producción: volumen persistente con respaldo |
| 20 | 2026-10-23 | **Pruebas de integración no destructivas** (`migrate deploy` + datos únicos por corrida) | Prisma bloquea `migrate reset` invocado por un agente de IA sin consentimiento; además es más robusto |
| 21 | 2026-10-23 | **Expo SDK 58 + Expo Router**, rutas protegidas con `Stack.Protected` | Versión actual del template; API recomendada en SDK 58 |
| 22 | 2026-10-23 | **React Query** (estado del servidor) + **Zustand** (sesión) | Proporcional al tamaño del proyecto; caché, reintentos y estados de carga resueltos |
| 23 | 2026-10-23 | **Adaptador Zod propio** para React Hook Form en vez de `@hookform/resolvers` | v6 de esa librería tenía conflictos de dependencias opcionales; el adaptador son 15 líneas |
| 24 | 2026-10-23 | **Vista previa de totales calculada por el servidor** (`POST /quotes/preview`) | No duplicar reglas de cálculo en la app |
| 25 | 2026-10-23 | **Solo tema claro** en la app | Alcance del MVP; contraste AA verificado en la paleta |
| 26 | 2026-10-23 | **Sin control de inventario** en el MVP | Era opcional; no se inventan existencias. Queda como mejora futura |
| 27 | 2026-10-24 | **Rediseño con sistema de diseño en tres capas** (primitivos → semánticos → componente) | Skill design-system; facilita mantener la consistencia y un futuro tema oscuro |
| 28 | 2026-10-24 | **Plus Jakarta Sans + Inter** vía @expo-google-fonts | Pareja recomendada por ui-ux-pro-max para apps B2B/paneles; compatible con Expo Go; números tabulares para importes |
| 29 | 2026-10-24 | **Encabezados claros** (antes verde oscuro en todas las pantallas); la marca se concentra en login, tarjeta principal, botones y pestaña activa | Menos peso visual y jerarquía más clara |
| 30 | 2026-10-24 | **Pestaña "Cotizar"** en la barra inferior (el encabezado sigue diciendo "Cotizaciones") | "Cotizaciones" no cabía completa en 78 px; regla de etiquetas cortas y completas |
| 31 | 2026-10-24 | **Revisión visual automatizada** con Edge headless + CDP desde Node (`scripts/screenshots.mjs`) | No hay herramientas de navegador conectadas ni Python; Node 24 trae WebSocket y fetch |
| 32 | 2026-10-24 | **PostgreSQL publicado solo en 127.0.0.1** y contraseña obligatoria en el `.env` de la raíz | La base quedaba accesible desde la red Wi‑Fi con una contraseña publicada en el repositorio |
| 33 | 2026-10-24 | **Respaldos con Node + Docker** (`scripts/backup.mjs`) y Programador de tareas de Windows; carpeta fuera de OneDrive | Sin dependencias nuevas ni bash; los respaldos contienen datos personales y no se suben a la nube sin decidirlo |
| 34 | 2026-10-24 | **Restaurar nunca sobrescribe**: se restaura en una base nueva y se activa renombrando; la anterior se conserva | Recuperación reversible |
| 35 | 2026-10-24 | **multer 2.5.0 vía `overrides`** de npm | NestJS 12.2.0 fija multer 2.4.0 (vulnerable); `audit fix --force` proponía bajar a NestJS 11 (cambio mayor) |
| 36 | 2026-10-24 | **La API sirve la web compilada** (`WEB_DIR`) en el mismo puerto 3000; CSP de helmet con solo dos ajustes (`img-src blob:`, sin `upgrade-insecure-requests`) | Una sola dirección para web y API, sin Metro ni CORS; mínimo cambio de seguridad |
| 37 | 2026-10-24 | **Modo local con Node directamente** (`npm run local`), no con la API en Docker | Usa el mismo `.env`, carpeta de archivos y respaldos sin migrar nada; la imagen Docker queda para la nube |
| 38 | 2026-10-24 | **El lanzador nunca aplica migraciones**: solo las detecta (`prisma migrate status`) | Aplicarlas exige respaldo previo y una decisión explícita |
| 39 | 2026-10-24 | **Dirección del servidor configurable en la app** (pantalla de login, guardada en el teléfono, probada con `/health` antes de guardarla); prioridad: guardada › `EXPO_PUBLIC_API_URL` › Expo Go; la web siempre usa su propia dirección | Un APK no puede detectar la IP de la PC; cambiar de red no debe exigir recompilar |
| 40 | 2026-10-24 | **http:// solo hacia direcciones de red local**, con el tráfico sin cifrar habilitado en Android por un plugin propio (`withLocalNetworkHttp`, desactivable con `ECOSUR_HTTPS_ONLY=1`) | Android no permite limitar la excepción por rangos de IP; la app impone el límite. Sin dependencias nuevas |
| 41 | 2026-10-24 | **Tiempo límite en las solicitudes** (30 s; 2 min para subidas) | En la Wi‑Fi, una IP equivocada puede tardar minutos en fallar |
| 42 | 2026-10-24 | **APK compilado en la PC** (`npm run apk:build`, variante *release* firmada con la llave de depuración), sin EAS ni servicios en la nube | Gratis y sin subir el código; el APK incluye el código de la app (no necesita Metro). Para Google Play hará falta una llave propia |
| 43 | 2026-10-24 | **Compilación desde una ruta corta fuera de OneDrive** (`C:\dev\ecosur`) y `expo.android.cmakeObjectPathMax=250` | El ninja de CMake 3.22 (SDK) no admite rutas de más de 260 caracteres; la propiedad oficial de Expo hace que CMake las acorte con un hash. Sin herramientas externas |
| 44 | 2026-10-25 | **Nombre fijo del proyecto de Docker Compose** (`name: ecosurmanager`) y PostgreSQL encendido sin recrear el contenedor | Compose deducía el nombre de la carpeta: otra copia del proyecto (`C:\dev\ecosur`) habría usado un volumen nuevo, es decir, una base vacía |
| 45 | 2026-10-25 | **Regla de firewall propia, solo perfil privado y por puerto** (no por programa), creada con elevación UAC bajo demanda | Una regla por `node.exe` abriría cualquier servidor de Node; por puerto y solo en redes privadas es lo mínimo necesario. Los scripts nunca tocan reglas ajenas |
| 46 | 2026-10-25 | **Arranque automático con una tarea al iniciar sesión** (sin administrador) que lanza `local.mjs --autostart` oculto vía PowerShell `-EncodedCommand`; registro en `logs/local.log` | Sin servicio de Windows ni dependencias (NSSM, VBScript en retirada); Docker Desktop solo corre con la sesión iniciada. El script codificado evita problemas de comillas con rutas con espacios |
| 47 | 2026-10-25 | **Pruebas de los scripts con `node:test`** | Incluido en Node 24; sin añadir Jest/Vitest a la raíz |
| 48 | 2026-10-25 | **Consultas de salud con `node:http` en los scripts**, no `fetch` | En Windows, `process.exit()` poco después de un `fetch` hace fallar a Node 24 (assertion en `async.c`) |
| 49 | 2026-10-27 | **CSV: neutralizar fórmulas anteponiendo `'`** a textos que empiezan con `= + - @` (y variantes de ancho completo), también tras espacios o caracteres de control/invisibles, o con tabulador/retorno inicial; los importes negativos simples se exportan tal cual | Recomendación de OWASP (CSV Injection). Un teléfono `+52…` se mostraba como error en Excel. El apóstrofo es visible en un editor de texto, pero conserva el dato completo |
| 50 | 2026-10-27 | **La app cierra la sesión solo si el servidor rechaza el refresh token** (401, o 400/403, o sin token guardado); sin red, tiempo agotado, 5xx o 429 conserva la sesión y muestra el error | Un fallo temporal al renovar (cada 15 min) no debe obligar a escribir la contraseña. Una renovación compartida y un único reintento evitan bucles y la detección de reutilización del servidor |
| 51 | 2026-10-27 | **Se quita `@nestjs/mau`** del backend (no se usaba) y se actualizan `node-forge` a 1.4.2 y los paquetes de Expo a los parches del SDK 58 recomendados por `expo install --check` | Eliminaba 5 vulnerabilidades (`tmp`, `undici`) del backend y 1 del móvil, sin `audit fix --force` ni cambios mayores |
| 52 | 2026-10-27 | **Riesgo aceptado: `zod` 3.25.76** dentro de `@expo/cli` (3 avisos altos de `npm audit` en `mobile`) | La corrección solo existe en zod 4.6.6+ y `@expo/cli` 58 exige `^3.25.76`; `audit fix --force` proponía bajar a Expo 54. Es una herramienta de desarrollo en la PC: no va en el APK ni en el servidor. Revisar al actualizar Expo |
