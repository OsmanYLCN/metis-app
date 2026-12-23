#!/usr/bin/env bash
set -euo pipefail
umask 027
# Never log subprocess output, which may contain keys, object paths or DB identifiers.
stage=settings
trap 'printf "Backup failed during %s\n" "$stage" >&2' ERR
[[ ${METIS_PROJECT_REF:-} =~ ^[a-z0-9][a-z0-9-]{0,62}$ ]]
[[ ${METIS_FILES:-} == disabled || ${METIS_FILES:-} == r2 ]]
[[ ${RCLONE_CONFIG_VAULT_TYPE:-} == crypt && ${RCLONE_CONFIG_VAULT_REMOTE:-} == archive:?* ]]
[[ -n ${RCLONE_CONFIG_VAULT_PASSWORD:-} && -n ${RCLONE_CONFIG_VAULT_PASSWORD2:-} ]]
[[ -n ${PGUSER:-} && -n ${PGHOST:-} && -r ${PGPASSFILE:-} && -r ${RCLONE_CONFIG:-} ]]
export PGSSLMODE=verify-full PGCONNECT_TIMEOUT=10
state=/var/lib/metis-backup
exec 9>"$state/lock"
flock -n 9
stage=installation
project=$(psql -XAtw -v ON_ERROR_STOP=1 -c 'SELECT project_ref FROM metis.installation WHERE id=1' 2>/dev/null)
[[ "$project" == "$METIS_PROJECT_REF" ]]
stamp=$(date -u +%Y%m%dT%H%M%SZ)
dest="vault:$project/database/$stamp.dump"
stage=database
pg_dump -w --format=custom --schema=metis 2>/dev/null | rclone rcat "$dest" 2>/dev/null
stage=verification
rclone cat "$dest" 2>/dev/null | pg_restore --file=/dev/null 2>/dev/null
if [[ "$METIS_FILES" == r2 ]]; then
    stage=files
    [[ ${METIS_BUCKET:-} =~ ^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$ ]]
    # Chunk keys contain the content hash. Copy only, never mirror deletions.
    source="source:$METIS_BUCKET/$project"
    rclone copy "$source" "vault:$project/chunks" --immutable --size-only 2>/dev/null
    rclone check "$source" "vault:$project/chunks" --one-way --size-only 2>/dev/null
fi
stage=receipt
printf 'metis_backup_seconds %s\n' "$(date +%s)" > "$state/backup.tmp"
mv "$state/backup.tmp" "$state/backup.prom"
printf 'Backup verified %s\n' "$stamp"
