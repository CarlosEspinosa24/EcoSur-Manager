#!/usr/bin/env bash
# Respaldo de PostgreSQL en formato comprimido (pg_dump -Fc).
# Uso: DATABASE_URL="postgresql://..." ./scripts/backup-db.sh [carpeta_destino]
# Requiere pg_dump (cliente de PostgreSQL 17) o Docker.
set -euo pipefail
DEST="${1:-./backups}"
mkdir -p "$DEST"
FILE="$DEST/ecosur_$(date -u +%Y%m%d_%H%M%S).dump"
if command -v pg_dump >/dev/null 2>&1; then
  pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" --file="$FILE"
else
  docker run --rm --network host -v "$(cd "$DEST" && pwd)":/out postgres:17-alpine \
    pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" --file="/out/$(basename "$FILE")"
fi
echo "Respaldo creado: $FILE"
