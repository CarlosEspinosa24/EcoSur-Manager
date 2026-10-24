# Estado del proyecto

_Última actualización: 2026-10-24_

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
- 2.4 ⏳ APK (script de compilación y firma) · 2.5 ⏳ Firewall y arranque automático · 2.6 ⏳ Regresión completa con el teléfono.
- Requisitos encontrados al intentar compilar el APK en esta PC (2026-10-24): `expo prebuild` y el plugin funcionan, pero la compilación nativa no terminó por tres motivos:
  1. **Disco C: casi lleno**: menos de 3 GB libres; compilar requiere unos 5–8 GB.
  2. **Rutas demasiado largas**: el límite de Windows es de 260 caracteres y la carpeta actual (OneDrive) las supera en la compilación C++. Se resuelve con el proyecto en una ruta corta fuera de OneDrive (p. ej. `C:\dev\ecosur`).
  3. Expo pide el **NDK 27.1.12297006**; hay instalado el 28.2 (se puede declarar ese en `android/build.gradle` o instalar el 27.1 desde Android Studio).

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
- Control de inventario (opcional en requisitos; no implementado).
- Recuperación de contraseña por correo (requiere servicio de correo).
- Pruebas automatizadas de interfaz móvil (solo lógica).
- Tema oscuro.
- Módulos futuros: catálogo público, asistente, modo sin conexión, Google Play.

## Errores y limitaciones conocidas
- La app requiere conexión: sin internet muestra error y no guarda localmente (por diseño, para no perder consistencia).
- Logotipos **WEBP** se aceptan pero PDFKit no los dibuja: en el PDF se omiten. Usar PNG o JPG.
- Si una venta se cancela, su cotización no puede convertirse otra vez (se debe duplicar).
- Las imágenes protegidas usan el token vigente; si este expira mientras la pantalla está abierta, la imagen puede no cargar hasta refrescar.
- El proyecto está en OneDrive: puede haber lentitud por sincronización de `node_modules`.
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
1. Probar la app en el teléfono con Expo Go siguiendo los recorridos de [TESTING.md](TESTING.md#pruebas-manuales-en-el-teléfono-pendiente-de-ejecutar-por-el-usuario) y reportar cualquier falla.
2. Capturar los datos reales del negocio en Configuración.
3. Elegir proveedor de hosting y ejecutar [DEPLOYMENT.md](DEPLOYMENT.md).
