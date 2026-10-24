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
Direcciones................... · http://localhost:3000 · http://192.168.1.118:3000
```

`✔` correcto · `⚠` conviene revisar · `✖` necesita atención · `·` informativo. Termina con código 0 si no hay ningún `✖`.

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
| Desde el celular no carga `http://IP:3000` | Puede ser el firewall de Windows; se configura en una etapa posterior. Comprueba también que el celular esté en la misma Wi‑Fi. |

## Notas técnicas

- `local:stop` termina la API de forma inmediata. PostgreSQL deshace cualquier operación a medias, así que no se corrompen datos; aun así, `Ctrl+C` es la forma preferida.
- Al entrar por IP (no por `localhost`), el navegador muestra dos advertencias sobre las cabeceras `Cross-Origin-Opener-Policy` y `Origin-Agent-Cluster`. Son informativas: se deben a que la conexión es HTTP y desaparecen con HTTPS.
- La web compilada queda en `mobile/web-build/` (ignorada por Git). `npm run build:web` compila solo la web.
