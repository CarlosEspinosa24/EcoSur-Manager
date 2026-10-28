# Estado del proyecto

_Última actualización: 2026-10-27_

## Resumen

El **backend** y la **app móvil** del MVP administrativo están implementados y verificados con pruebas automatizadas. Falta la **prueba en un teléfono físico** (la hace el usuario con Expo Go) y el **despliegue a producción** (requiere decisiones y costos que debe aprobar el negocio).

## Rediseño visual (2026-10-24)

Nuevo sistema de diseño ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)): tokens en tres capas, tipografía de marca, componentes base renovados, dashboard reorganizado, encabezados de detalle, listas con ancla visual, avisos de éxito, error boundary y diseño adaptable a tablet/escritorio. Verificado con tipos, lint, 19 pruebas móviles, compilación Android/web y 54 capturas (teléfono y escritorio) sin errores de consola.

## Auditoría — Etapa 1: seguridad y respaldos (2026-10-24)

- Base de datos accesible solo desde esta PC (`127.0.0.1:5433`); contraseña nueva y aleatoria, fuera del repositorio.
- Respaldo diario automático (Programador de tareas, 20:00) con verificación, retención y restauración probada. Ver [BACKUPS.md](BACKUPS.md).
- multer actualizado a 2.5.0 (vulnerabilidad alta corregida): 0 vulnerabilidades en las dependencias de producción del backend.

## Etapa 2: modo de operación local (en curso)

- 2.1 ✅ La API sirve la web compilada en `http://localhost:3000` (`npm run build:web`).
- 2.2 ✅ `npm run local`, `local:build`, `local:stop` y `status`. Ver [LOCAL_MODE.md](LOCAL_MODE.md).
- 2.3 ✅ Dirección del servidor configurable en la app (Android), HTTP limitado a la red local, tiempos límite y mensajes de conexión. Ver [LOCAL_MODE.md](LOCAL_MODE.md#conectar-la-app-android).
- 2.4 ✅ APK: `npm run apk:build` (desde `C:\dev\ecosur`). Verificado en el emulador Android: instalación, dirección del servidor (errónea y correcta, conservada al reiniciar), inicio de sesión, datos y PDF. Ver [LOCAL_MODE.md](LOCAL_MODE.md#compilar-el-apk).
  - Firmado con la llave de depuración: apto para los teléfonos del negocio, no para Google Play (requiere llave propia).
  - Ajustes de compilación en Windows (los aplica el script): proyecto en ruta corta fuera de OneDrive, `expo.android.cmakeObjectPathMax=250` (el ninja de CMake 3.22 no admite rutas de más de 260 caracteres) y el NDK instalado si falta el 27.1 que pide Expo.
- Entorno reproducible (2026-10-25): `npm run deps` (npm ci en los tres paquetes), comprobación de dependencias antes de arrancar, nombre fijo del proyecto de Docker (`ecosurmanager`) para que todas las copias usen la misma base, `stop` que solo detiene procesos de EcoSur y Expo Go con `--tunnel` documentado.
- 2.5 ✅ Firewall y arranque automático (2026-10-25). Ver [LOCAL_MODE.md](LOCAL_MODE.md#firewall).
  - `npm run firewall`: regla propia "EcoSur Manager API" solo para redes privadas (con `--expo`, `--estado`, `--quitar`); nunca toca reglas ajenas.
  - `npm run local:autostart`: tarea al iniciar sesión que ejecuta `local.mjs --autostart` sin ventana, abre Docker Desktop si hace falta y registra todo en `logs/local.log`.
  - `npm run status` muestra red, firewall y resultado del último arranque automático. 13 pruebas nuevas de los scripts (`npm run test:scripts`).
  - Verificado: consultas sin administrador; arranque oculto completo (salud por localhost y por IP, sobrevive al terminar la tarea, registro correcto) y sin duplicar si ya está en marcha. **Pendiente de que el usuario lo ejecute**: crear la regla (requiere aceptar el aviso de administrador) y registrar la tarea (la creación de tareas persistentes la autoriza el usuario).
- 2.6 🟡 Pruebas con el teléfono (Expo Go).
  - Confirmado por el usuario: conexión, inicio de sesión, datos compartidos entre PC y teléfono y al menos un PDF.
  - Automatizadas (2026-10-27): matriz de cobertura en [TESTING.md](TESTING.md#matriz-de-cobertura-etapa-26); 10 pruebas nuevas (5 e2e, 3 + 2 de CSV, 8 de sesión). Todo en verde: e2e 79/79 contra `ecosur_test`, unitarias 24/24, móvil 44/44, scripts 13/13, lint y tipos.
  - Defectos encontrados y **corregidos (2026-10-27)**: (1) el CSV ahora neutraliza fórmulas (`+52…`, `=…`) sin alterar importes; (2) la app ya no cierra la sesión si la renovación del token falla por red, tiempo agotado o 5xx (solo si el servidor rechaza el token). También se corrigió un defecto latente de la renovación sin refresh token. Resultados: e2e 80/80 contra `ecosur_test`, unitarias 32/32, móvil 62/62, scripts 13/13, lint y tipos. Ver [TESTING.md](TESTING.md#huecos-y-defectos-revisión-2026-10-25-corregidos-2026-10-27).
  - Falta el recorrido manual de [PRUEBAS_2.6.md](PRUEBAS_2.6.md), empezando por la prueba 1 (reabrir la app y cerrar sesión).
- 2.7 ⏳ APK final: recompilar, instalar y validar en el teléfono (último paso del proyecto).

## Etapa 4: asistente de preguntas rápidas (2026-10-28, rama `feat/asistente`)

- **Sin IA y sin costo**: el servidor reconoce la pregunta por palabras clave y el periodo ("hoy", "ayer", "esta semana", "el mes pasado", "en marzo", "este año"…) y responde con los mismos cálculos de Inicio y Reportes. No usa internet, modelos de lenguaje ni recursos extra de la PC. **Solo consulta**: nunca crea, cambia ni borra datos.
- **Backend**: `GET /assistant/answer?q=` (módulo `assistant`). Entiende ventas, cobros, saldos por cobrar, gastos, utilidad, flujo de efectivo, lo más vendido, cotizaciones, órdenes de servicio, garantías por vencer y un resumen. Las listas muestran hasta 10 renglones con enlace al registro.
- **App**: Más → **Asistente**: campo para escribir la pregunta, preguntas rápidas para tocar y respuestas con cifras y enlaces. La conversación no se guarda.
- Verificado: 36 pruebas unitarias del reconocimiento de preguntas y periodos, 7 de integración (`assistant.e2e-spec.ts`, cifras iguales a los reportes), revisión visual en 375 y 1366 px contra `ecosur_test`.
- **Para usarlo** (cuando se una a `main`): `npm run local:build` y `npm run local`. No hay migración.

## Etapa 3: gastos, utilidad y flujo de efectivo (2026-10-28, rama `feat/gastos-utilidad`)

- **Backend**: módulo de gastos (registrar, corregir, cancelar, foto del ticket, categorías configurables con "compra de mercancía"), costo unitario copiado al vender, reportes de **utilidad**, **flujo de efectivo** y **gastos** (con CSV), utilidad por venta, gastos en el dashboard y en la búsqueda. Migración `20261028090000_expenses`.
- **App**: Más → Gastos (lista con filtros y total), registrar/corregir/cancelar, foto del comprobante, acceso rápido **Gasto** en el Inicio, gastos y flujo neto en el resumen, pestaña **Utilidad** en Reportes, tarjeta "Utilidad (interna)" en cada venta, gastos en las órdenes de servicio, Configuración → Categorías de gastos.
- Verificado: tipos y lint (backend y app), 32/32 unitarias del backend, 63/63 de la app, compilación web, **97/97 pruebas de integración** (incluidos los 17 casos de `expenses.e2e-spec.ts`) y `prisma migrate diff` sin diferencias contra `ecosur_test`.
- **Activado el 2026-10-28**: unido a `main` (PR #2), respaldo previo, migración aplicada a la base real y `npm run local:build`.
- Pruebas manuales: ver [PRUEBAS_GASTOS.md](PRUEBAS_GASTOS.md).
- **Escritorio**: desde 1024 px de ancho la navegación es una barra lateral y el Inicio usa dos columnas (dinero a la izquierda, pendientes a la derecha). Revisado con capturas en 1366, 768 y 375 px.

## Etapas

| # | Etapa | Estado | Verificación |
|---|---|---|---|
| 1 | Preparación (entorno, repo, Git, documentación) | ✅ Completa | Node 24, Git, Docker revisados; PostgreSQL en Docker |
| 2 | Backend y base de datos | ✅ Completa | 2 migraciones aplicadas; Swagger; errores uniformes |
| 3 | Autenticación y app base | ✅ Completa | e2e de auth (9 casos); app con rutas protegidas |
| 4 | Clientes y catálogo | ✅ Completa | e2e (16 casos); pantallas móviles |
| 5 | Cotizaciones y PDF | ✅ Completa | e2e (11 casos); 5 PDF revisados visualmente |
| 6 | Ventas y pagos | ✅ Completa | e2e (12 casos) incluida concurrencia |
| 7 | Servicios e instalaciones | ✅ Completa | e2e (6 casos) |
| 8 | Garantías | ✅ Completa | e2e (4 casos) |
| 9 | Dashboard e informes | ✅ Completa | e2e (8 casos) con totales exactos |
| 10 | Configuración y acabado | ✅ Completa | Pantallas con estados de carga, error y vacío |
| 11 | Pruebas integrales | 🟡 Parcial | Automatizadas en verde; **falta prueba manual en teléfono** |
| 12 | Instalación y despliegue | 🟡 Preparado | Dockerfile verificado, `eas.json`, scripts de respaldo, guía. **No desplegado** |
| 13 | Funcionalidades futuras | ⏸️ No iniciado (por diseño) | Arquitectura preparada (ver ARCHITECTURE.md) |

## Funcionalidades

### Completadas
- Login, sesión persistente cifrada, renovación automática, cierre de sesión, sesión expirada, bloqueo por intentos, sin registro público, recuperación por CLI, cambio de contraseña.
- Dashboard con periodo: vendido vs. cobrado, cotizaciones, saldo por cobrar, servicios, instalaciones, garantías por vencer, accesos rápidos.
- Clientes: CRUD, búsqueda, duplicados, dirección y referencias, notas, saldo, historial navegable, desactivación.
- Catálogo: productos/servicios, categorías, marca/modelo, precio, costo privado, unidad, estado, imagen, garantías conocidas, notas.
- Cotizaciones: conceptos de catálogo y personalizados, precio especial, descuentos, impuestos configurables, vigencia, borrador/emisión, estados, vencimiento, duplicar, cancelar, historial, snapshots, PDF compartible (WhatsApp).
- PDF: cotización, nota de venta, comprobante de pago, orden de servicio (con firmas), constancia de garantía; logo y datos configurables; leyenda "no es CFDI".
- Ventas: desde cotización (idempotente) y directas; folios; filtros; cancelación auditable.
- Pagos: parciales/completos, métodos configurables, referencia, saldo automático, estados, comprobantes, cancelación auditable, sin duplicados ni sobrepagos.
- Órdenes de servicio: tipos, programación/reprogramación, responsable, materiales, fotos, finalización con confirmación, cancelación, PDF.
- Garantías: fabricante vs. instalación, vigencia calculada, sugerencias desde catálogo, incidencias, anulación, PDF.
- Búsqueda global con acceso a documentos. Reportes con CSV.
- Configuración: negocio, logotipo, moneda (MXN), zona horaria, impuestos, condiciones, folios, métodos de pago.

### Pendientes / no incluidas en el MVP
- Prueba en dispositivo físico (manual).
- Despliegue a producción y APK firmado de producción.
- Control de inventario (opcional en requisitos; no implementado). Los gastos ya distinguen las compras de mercancía.
- Recuperación de contraseña por correo (requiere servicio de correo).
- Pruebas automatizadas de interfaz móvil (solo lógica).
- Tema oscuro.
- Módulos futuros: catálogo público, asistente con IA (el asistente actual funciona por palabras clave), modo sin conexión, Google Play.

## Errores y limitaciones conocidas
- La app requiere conexión: sin internet muestra error y no guarda localmente (por diseño, para no perder consistencia).
- Logotipos **WEBP** se aceptan pero PDFKit no los dibuja: en el PDF se omiten. Usar PNG o JPG.
- Si una venta se cancela, su cotización no puede convertirse otra vez (se debe duplicar).
- Las imágenes protegidas usan el token vigente; si este expira mientras la pantalla está abierta, la imagen puede no cargar hasta refrescar.
- La copia de OneDrive puede ser lenta por la sincronización de `node_modules`; se trabaja en `C:\dev\ecosur` (ruta corta, también necesaria para el APK).
- La base `ecosur_test` acumula datos de pruebas (no afecta resultados).

## Configuración provisional (debe confirmar el negocio)
- Nombre "EcoSur" y datos de contacto vacíos/provisionales.
- Sin impuestos configurados (los datos demo de pruebas crean impuestos solo en la base de pruebas).
- Métodos de pago genéricos: Efectivo, Transferencia, Tarjeta de débito, Tarjeta de crédito.
- Vigencia de cotización: 15 días. Folios COT/VTA/PAG/OS/GAR.
- Administrador de desarrollo: `admin@ecosur.local` (solo base local; contraseña entregada aparte).

## Decisiones pendientes (del negocio)
1. ¿Se cobra IVA u otro impuesto? ¿Los precios del catálogo incluyen impuesto o se suma?
2. Datos reales para documentos: nombre comercial, razón social/RFC (si se desea mostrar), teléfono, dirección, logotipo, condiciones de venta y garantía.
3. Proveedor de hosting y dominio para producción (implica costo mensual).
4. ¿Se requiere control de inventario?

## Siguiente paso recomendado
Regla de firewall de EcoSur ya activa. El arranque sigue siendo manual (`npm run local`) por decisión del usuario; `npm run local:autostart` queda disponible, sin activar.

1. Etapa 2.6: completar con Expo Go los recorridos de [PRUEBAS_2.6.md](PRUEBAS_2.6.md), incluidas las comprobaciones manuales de las dos correcciones, y reportar cualquier falla.
2. Capturar los datos reales del negocio en Configuración.
3. Etapa 2.7 (último paso): recompilar el APK, instalarlo y validarlo en el teléfono.
4. Producción en internet (opcional): elegir proveedor de hosting y ejecutar [DEPLOYMENT.md](DEPLOYMENT.md).
