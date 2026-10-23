#!/usr/bin/env bash
# Restaura un respaldo creado con backup-db.sh.
# ¡ATENCIÓN! Reemplaza los objetos existentes en la base destino (--clean).
# Uso: DATABASE_URL="postgresql://..." ./scripts/restore-db.sh archivo.dump
set -euo pipefail
FILE="${1:?Indica el archivo .dump}"
read -r -p "Se sobrescribirá la base de datos destino. Escribe RESTAURAR para continuar: " ok
[ "$ok" = "RESTAURAR" ] || { echo "Cancelado."; exit 1; }
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" "$FILE"
echo "Restauración terminada."
