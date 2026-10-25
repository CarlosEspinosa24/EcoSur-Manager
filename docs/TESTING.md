# Pruebas

## Resumen (última ejecución: 2026-10-25)

Todo junto desde la raíz: `npm test` (scripts, backend unitarias e integración, móvil).

| Suite | Comando | Resultado |
|---|---|---|
| Scripts del modo local (firewall, arranque automático, registro, dependencias) | `npm run test:scripts` (`node:test`, sin dependencias) | **13/13** ✔ |
| Backend unitarias (cálculos, fechas/zonas horarias) | `cd backend && npm test` | **21/21** ✔ |
| Backend integración (API completa + PostgreSQL real) | `cd backend && npm run test:e2e` | **74/74** ✔ (7 archivos) |
| Móvil (formatos, validaciones, conceptos, cliente HTTP, dirección del servidor) | `cd mobile && npm test` | **36/36** ✔ |
| Tipos | `npx tsc --noEmit` (backend y móvil) | sin errores |
| Lint | `npm run lint` (backend) · `npx expo lint` (móvil) | sin errores |
| Dependencias Expo | `npx expo-doctor` | 20/20 ✔ |
| Bundle Android | `npx expo export --platform android` | compila (Hermes) |
| Imagen Docker de producción | `docker build` + arranque contra PostgreSQL | migraciones, salud y cabeceras OK |

## Qué cubren las pruebas de integración

Están en `backend/test/*.e2e-spec.ts` y levantan la aplicación real (mismo `setupApp` que producción) contra la base `ecosur_test`.

- **Autenticación**: rutas privadas sin token, tokens inválidos, sin registro público, mismo mensaje para correo inexistente y contraseña errónea, rotación de refresh token, detección de reutilización, bloqueo tras 5 intentos, usuario desactivado con token vigente, cambio de contraseña que cierra sesiones.
- **Clientes y catálogo**: validación, normalización, aviso de duplicados y confirmación, nombres iguales permitidos, búsqueda por nombre/teléfono/correo, desactivación sin borrado, precios decimales exactos, bitácora de cambios de precio, validación real del tipo de imagen.
- **Cotizaciones**: cálculo en servidor con descuentos e impuestos, precio especial sin alterar el catálogo, rechazo de importes enviados por el cliente, **snapshots** tras cambiar el catálogo, flujo de estados y bloqueo de edición, historial, duplicar, cancelar con motivo, vencimiento automático, **folios únicos con 8 solicitudes simultáneas**, vista previa sin guardar, PDF solo con sesión.
- **Ventas y pagos**: conversión solo de aceptadas, **5 conversiones simultáneas → 1 venta**, idempotencia de venta directa, pagos parciales/totales con estado, rechazo de sobrepago/cero/negativo, reintento con mismo `clientRequestId`, **4 pagos simultáneos no rebasan el saldo**, cancelación auditable y recálculo, venta con pagos no cancelable, PDFs.
- **Servicios y garantías**: dirección tomada del cliente, programar/reprogramar con historial, **completar exige `confirm: true` y notas**, orden cerrada inmodificable, fotos con acceso autenticado, venta de otro cliente rechazada, sugerencias de garantía solo con meses del catálogo, estados vigente/por vencer/vencida/sin fecha/anulada, validación de fechas, incidencias.
- **Reportes**: vendido ≠ cobrado, canceladas excluidas, agrupación por día local (incluye horario de verano histórico), CSV, más vendidos, saldos por cliente, periodo inválido, dashboard por diferencias, búsqueda global con ruta de PDF.

### Base de pruebas no destructiva

`test/global-setup.ts` solo ejecuta `prisma migrate deploy` (nunca borra) y exige que el nombre de la base contenga "test". Cada corrida usa datos únicos (sufijo `RUN`, teléfonos aleatorios, un día pasado único para reportes), por lo que las pruebas no dependen de una base vacía. La base `ecosur_test` crece con el tiempo; si quieres vaciarla manualmente:

```bash
# ¡Borra todos los datos de ecosur_test!
docker exec ecosur-postgres psql -U ecosur -d postgres -c "DROP DATABASE ecosur_test;" -c "CREATE DATABASE ecosur_test;"
```

## Pruebas manuales en el teléfono (pendiente de ejecutar por el usuario)

Recorridos sugeridos con Expo Go:

1. Iniciar sesión; cerrar y abrir la app (la sesión persiste); cerrar sesión.
2. Crear cliente; intentar otro con el mismo teléfono (aviso de duplicado).
3. Crear artículo del catálogo; cotizar con precio especial y descuento; verificar totales en vivo.
4. Emitir → Ver PDF → Compartir por WhatsApp.
5. Aceptar → Convertir en venta → registrar anticipo → comprobante PDF.
6. Crear orden de instalación desde la venta → programar → tomar foto → completar con confirmación.
7. Registrar garantía desde la orden; ver en "Por vencer".
8. Revisar dashboard y reportes; exportar CSV.
9. Modo avión durante una acción: debe mostrar "No hay conexión con el servidor".

## Limitaciones conocidas de las pruebas

- No hay pruebas automatizadas de interfaz (navegación/pantallas) en el móvil; solo de lógica.
- No se ha probado en un dispositivo físico desde este entorno.
- No hay pruebas de carga.
