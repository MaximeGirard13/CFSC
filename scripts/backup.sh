#!/bin/sh
# Export de la base Supabase : données de l'application + comptes de connexion.
# Conserve les 8 dernières sauvegardes.
set -eu

if [ -z "${SUPABASE_DB_URL:-}" ]; then
  echo "SUPABASE_DB_URL absent : pas de sauvegarde" >&2
  exit 1
fi

stamp=$(date +%Y-%m-%d_%H%M)
tmp="/backups/.en-cours"
rm -rf "$tmp"
mkdir -p "$tmp"

pg_dump "$SUPABASE_DB_URL" --schema=public --schema=private --no-owner -f "$tmp/application.sql"
pg_dump "$SUPABASE_DB_URL" --data-only --table=auth.users --table=auth.identities -f "$tmp/comptes.sql"

tar -czf "/backups/five-$stamp.tar.gz" -C "$tmp" .
rm -rf "$tmp"

ls -1t /backups/five-*.tar.gz | tail -n +9 | xargs -r rm -f
echo "Sauvegarde créée : five-$stamp.tar.gz"
