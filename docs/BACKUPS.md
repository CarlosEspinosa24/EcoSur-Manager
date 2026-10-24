# Respaldos y restauración (PC local con Windows)

Los respaldos se hacen con Node y Docker: no hace falta instalar las herramientas de PostgreSQL ni usar bash.

## Dónde quedan

`C:\Users\<usuario>\EcoSur-Respaldos\`, **fuera de OneDrive** a propósito: contienen datos personales de clientes y no deben subirse a la nube sin decidirlo.

| Archivo | Contenido |
|---|---|
| `ecosur_dev_AAAAMMDD_HHMMSS.dump` | Copia completa de la base (formato comprimido de `pg_dump`) |
| `ecosur_dev_….dump.sha256` | Huella para detectar si el archivo se dañó |
| `archivos_AAAAMMDD_HHMMSS.tar` | Logotipo y fotos subidas (solo si existen) |
| `respaldos.log` | Registro de cada respaldo, correcto o fallido |

> Recomendación: copia de vez en cuando la carpeta a una memoria USB o disco externo. Un respaldo en la misma PC no protege si el disco falla o la PC se pierde.

## Comandos

| Comando (desde la raíz) | Qué hace |
|---|---|
| `npm run backup` | Respaldo inmediato y verificado |
| `npm run backup:schedule` | Programa el respaldo diario a las 20:00 en el Programador de tareas de Windows |
| `npm run backup:schedule -- --hora 14:30` | Lo programa a otra hora |
| `npm run backup:schedule -- --estado` | Última ejecución (resultado `0` = correcto) y próxima |
| `npm run backup:schedule -- --quitar` | Elimina la tarea (no borra respaldos) |
| `npm run backup:restore -- "<archivo.dump>"` | Restaura en una base **nueva** y muestra cuántos registros tiene cada tabla |
| `npm run backup:restore -- --activate <base>` | Hace que la app use la base restaurada (ver abajo) |

### Cómo funciona el respaldo

1. Si el contenedor estaba detenido, lo enciende. Docker Desktop debe estar abierto.
2. Ejecuta `pg_dump` dentro del contenedor y copia el archivo a la carpeta de respaldos.
3. Comprueba que el archivo no esté vacío y que PostgreSQL pueda leer su índice (`pg_restore --list`).
4. Guarda la huella SHA-256 y empaqueta los archivos subidos.
5. **Retención**: borra respaldos con más de 60 días, pero conserva siempre los 10 más recientes. Solo toca archivos con el patrón de nombre de respaldo.
6. Si algo falla, lo anota en `respaldos.log` y termina con error. El Programador de tareas mostrará un resultado distinto de `0`.

Si la PC está apagada a la hora programada, el respaldo se hace al encenderla.

## Restaurar

La restauración **nunca sobrescribe ni borra** una base existente.

### 1. Restaurar en una base nueva y revisarla

```powershell
npm run backup:restore -- "$env:USERPROFILE\EcoSur-Respaldos\ecosur_dev_20261024_013625.dump"
```

> En PowerShell, `$env:USERPROFILE` equivale a `C:\Users\<usuario>`. Cambia el nombre del archivo por el del respaldo que quieras restaurar (`dir $env:USERPROFILE\EcoSur-Respaldos` los lista).

- Comprueba la huella SHA-256: si el archivo está dañado, se detiene.
- Crea la base `ecosur_restaurada_AAAAMMDD_HHMMSS`, restaura el respaldo y lista los registros por tabla.
- La app sigue usando su base actual (`ecosur_dev`); no cambia nada para ella.

### 2. Activar la base restaurada (solo si hace falta recuperar datos)

```powershell
npm run stop                                                        # detiene la API
npm run backup:restore -- --activate ecosur_restaurada_20261024_090000
npm run dev
```

- La base actual **no se borra**: se renombra a `ecosur_dev_anterior_AAAAMMDD_HHMMSS`.
- Si la API sigue conectada, el script se niega y te pide detenerla.
- Para deshacer, activa la base `_anterior_` de la misma forma.

### 3. Restaurar los archivos subidos

Extrae el `.tar` en `backend\` (crea o reemplaza la carpeta `storage`):

```powershell
tar -xf "$env:USERPROFILE\EcoSur-Respaldos\archivos_20261024_013625.tar" -C backend
```

### Borrar una base restaurada que ya no necesitas

Después de revisarla, y solo si estás seguro:

```powershell
docker exec ecosur-postgres dropdb -U ecosur ecosur_restaurada_20261024_090000
```

## Contraseña de la base de datos

- Está en `.env` (raíz, `POSTGRES_PASSWORD`) y en `backend/.env` (`DATABASE_URL` y `TEST_DATABASE_URL`). Los tres valores deben coincidir.
- `POSTGRES_PASSWORD` solo se aplica cuando el volumen de datos se crea por primera vez. **Cambiarla en `.env` no cambia la contraseña real.**

Para cambiarla, con la API detenida:

1. `docker exec -it ecosur-postgres psql -U ecosur -d postgres`, y dentro: `ALTER USER ecosur WITH PASSWORD 'nueva';`, luego `\q`.
2. Pon la misma contraseña en los tres lugares de arriba.
3. `npm run dev`.

Los scripts de respaldo entran por el socket interno del contenedor y no necesitan la contraseña.

## Seguridad del puerto

`docker-compose.yml` publica PostgreSQL en `127.0.0.1:5433`: solo esta PC puede conectarse. El celular no necesita acceso a la base, porque habla con la API (puerto 3000).
