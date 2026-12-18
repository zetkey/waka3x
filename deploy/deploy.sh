#!/usr/bin/env bash
# Deploy / maintain a Wakapi instance with Docker Compose.
#
#   ./deploy.sh init      create .env with generated secrets (first run)
#   ./deploy.sh up        build image, start container, wait until healthy
#   ./deploy.sh update    rebuild from current source and recreate container
#   ./deploy.sh down      stop and remove container (data volume is kept)
#   ./deploy.sh backup    write consistent snapshot of the database to backups/
#                        (safe to run from cron, the instance stays up)
#   ./deploy.sh restore <file>  replace the database with a backup
#   ./deploy.sh logs      follow container logs
#   ./deploy.sh status    show container state and health
#
set -euo pipefail

# resolve the script path before cd, so $0 stays valid for the help text
SCRIPT_PATH="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"
cd "$(dirname "$0")"

COMPOSE_FILE="docker-compose.yml"
ENV_FILE=".env"
BACKUP_DIR="backups"
VOLUME="wakapi-data"
HELPER_IMAGE="wakapi-backup-helper:latest"
APP_UID=65532  # uid of the "nonroot" user inside the wakapi image
APP_GID=65532

# Docker Desktop on WSL2: the credential helper lives in the Windows install
# dir and is usually not on PATH, which breaks "docker pull" with
# "error getting credentials - err: exec: docker-credential-desktop.exe".
if [ -n "${WSL_DISTRO_NAME:-}" ] && ! command -v docker-credential-desktop.exe >/dev/null 2>&1; then
  for helper_dir in "/mnt/c/Program Files/Docker/Docker/resources/bin"; do
    if [ -x "$helper_dir/docker-credential-desktop.exe" ]; then
      PATH="$helper_dir:$PATH"
      export PATH
      break
    fi
  done
fi

if docker compose version >/dev/null 2>&1; then
  compose() {
    local args=(-f "$COMPOSE_FILE")
    [ "${WAKAPI_UI:-legacy}" = "next" ] && args+=(-f docker-compose.ui.yml)
    [ -f "$ENV_FILE" ] && args+=(--env-file "$ENV_FILE")
    docker compose "${args[@]}" "$@"
  }
elif command -v docker-compose >/dev/null 2>&1; then
  compose() {
    local args=(-f "$COMPOSE_FILE")
    [ "${WAKAPI_UI:-legacy}" = "next" ] && args+=(-f docker-compose.ui.yml)
    [ -f "$ENV_FILE" ] && args+=(--env-file "$ENV_FILE")
    docker-compose "${args[@]}" "$@"
  }
else
  echo "docker compose is required but not installed" >&2
  exit 1
fi

log()  { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!!\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31mxx\033[0m %s\n' "$*" >&2; exit 1; }

load_env() {
  [ -f "$ENV_FILE" ] || die "no $ENV_FILE found, run: ./deploy.sh init"
  local ui_override="${WAKAPI_UI:-}"
  set -a; . "./$ENV_FILE"; set +a
  if [ -n "$ui_override" ]; then export WAKAPI_UI="$ui_override"; fi
  case "${WAKAPI_UI:-legacy}" in
    legacy|next) ;;
    *) die "WAKAPI_UI must be 'legacy' or 'next'" ;;
  esac
}

gen_secret() {
  # 32 hex chars, alphanumeric only (od avoids the SIGPIPE that tr|head causes under pipefail)
  od -An -tx1 -N16 /dev/urandom | tr -d ' \n'
}

gen_cookie_key() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -base64 32 | tr -d '\n'
  else
    head -c 32 /dev/urandom | base64 | tr -d '\n'
  fi
}

init() {
  if [ -f "$ENV_FILE" ]; then
    warn "$ENV_FILE already exists, keeping it (delete it first to regenerate secrets)"
  else
    cp .env.example "$ENV_FILE"
    local salt cookie
    salt="$(gen_secret)"
    cookie="$(gen_cookie_key)"
    sed -i "s|^WAKAPI_PASSWORD_SALT=.*|WAKAPI_PASSWORD_SALT=$salt|" "$ENV_FILE"
    sed -i "s|^WAKAPI_COOKIE_KEY=.*|WAKAPI_COOKIE_KEY=$cookie|" "$ENV_FILE"
    chmod 600 "$ENV_FILE"
    log "created $ENV_FILE with generated salt and cookie key"
  fi
  mkdir -p "$BACKUP_DIR"
  log "edit $ENV_FILE to set WAKAPI_PUBLIC_URL (and WAKAPI_HOST_PORT) before going live"
}

up() {
  load_env
  log "building image"
  compose build
  log "starting container"
  compose up -d
  wait_healthy
  log "wakapi is up on http://${WAKAPI_BIND_ADDR:-0.0.0.0}:${WAKAPI_HOST_PORT:-3000}"
}

wait_healthy() {
  local deadline=$((SECONDS + 120)) status
  while [ $SECONDS -lt $deadline ]; do
    status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' wakapi 2>/dev/null || echo "missing")"
    case "$status" in
      healthy) log "container reports healthy"; return 0 ;;
      unhealthy) warn "container reports unhealthy, see: ./deploy.sh logs"; return 1 ;;
    esac
    sleep 2
  done
  warn "timed out waiting for a healthy container, see: ./deploy.sh logs"
  return 1
}

update() {
  load_env
  log "rebuilding image from current source"
  compose build
  log "recreating container"
  compose up -d --force-recreate
  wait_healthy
}

down() {
  compose down
  log "container removed, data volume '$VOLUME' kept"
}

backup() {
  load_env
  mkdir -p "$BACKUP_DIR"
  local stamp file ctr attempt
  stamp="$(date +%Y%m%d-%H%M%S)"
  file="$BACKUP_DIR/wakapi-$stamp.db"
  ensure_helper_image
  ctr="wakapi-backup-$$"
  docker rm -f "$ctr" >/dev/null 2>&1 || true
  # SQLite's .backup API takes a consistent snapshot of a live database, so the
  # instance keeps running. The snapshot is written inside the container and
  # copied out with "docker cp", which leaves the file owned by the invoking
  # user; a bind mount would leave it root-owned on Docker Desktop/WSL.
  # Retry: a long-running write (e.g. a data import) can hold the lock longer
  # than the busy timeout, so give it a few tries before giving up.
  for attempt in 1 2 3; do
    docker create --name "$ctr" -v "$VOLUME:/data" "$HELPER_IMAGE" \
      sqlite3 /data/wakapi.db ".timeout 60000" ".backup /tmp/snapshot.db" >/dev/null 2>&1
    if docker start -a "$ctr" >/dev/null 2>&1; then
      if docker cp "$ctr:/tmp/snapshot.db" "$file" >/dev/null 2>&1; then
        docker rm -f "$ctr" >/dev/null 2>&1 || true
        log "backup written to $file"
        prune_backups
        return 0
      fi
    fi
    docker rm -f "$ctr" >/dev/null 2>&1 || true
    warn "backup attempt $attempt failed (database busy?), retrying in 30s"
    sleep 30
  done
  die "backup failed after 3 attempts (database busy?)"
}

ensure_helper_image() {
  docker image inspect "$HELPER_IMAGE" >/dev/null 2>&1 && return 0
  log "building backup helper image (one time)"
  printf 'FROM alpine:3.20\nRUN apk add --no-cache sqlite\n' \
    | docker build -t "$HELPER_IMAGE" - >/dev/null || die "could not build $HELPER_IMAGE"
}

prune_backups() {
  # keep the 10 most recent snapshots
  ls -1t "$BACKUP_DIR"/wakapi-*.db 2>/dev/null | tail -n +11 | while read -r old; do
    log "removing old backup $old"
    rm -f "$old"
  done
}


restore() {
  load_env
  [ $# -ge 1 ] || die "usage: ./deploy.sh restore <backup-file.db>"
  local file="$1"
  [ -f "$file" ] || die "backup file not found: $file"
  ensure_helper_image
  log "stopping instance"
  compose stop wakapi
  docker run --rm -v "$VOLUME:/data" -v "$(cd "$(dirname "$file")" && pwd):/backup:ro" "$HELPER_IMAGE" \
    sh -c "rm -f /data/wakapi.db /data/wakapi.db-wal /data/wakapi.db-shm && cp /backup/$(basename "$file") /data/wakapi.db && chown $APP_UID:$APP_GID /data/wakapi.db" \
    || { compose start wakapi; die "restore failed"; }
  log "database restored from $file"
  compose up -d
  wait_healthy
}

logs()   { load_env; if [ $# -gt 0 ]; then compose logs -f "$@"; else compose logs -f; fi; }
status() { load_env; compose ps; docker inspect --format 'health: {{if .State.Health}}{{.State.Health.Status}}{{else}}n/a{{end}}' wakapi 2>/dev/null || true; }

case "${1:-}" in
  init)    init ;;
  up)      up ;;
  update)  update ;;
  down)    down ;;
  backup)  backup ;;
  restore) shift; restore "$@" ;;
  logs)    shift; logs "$@" ;;
  status)  status ;;
  *)       sed -n '2,12p' "$SCRIPT_PATH" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
