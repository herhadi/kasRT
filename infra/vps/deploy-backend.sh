#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_DIR="${KASRT_PROJECT_DIR:-/srv/kasrt/app}"
BRANCH="${DEPLOY_BRANCH:-main}"
LOG_DIR="${DEPLOY_LOG_DIR:-${PROJECT_DIR}/logs/deploy}"
LOCK_FILE="${DEPLOY_LOCK_FILE:-/tmp/kasrt-deploy.lock}"
STARTED_AT="$(date +%s)"
HEAD_SHA=""

mkdir -p "$LOG_DIR"
LOG_FILE="$LOG_DIR/deploy-$(date +%Y%m%d-%H%M%S).log"
exec > >(tee -a "$LOG_FILE") 2>&1

on_error() {
  local exit_code="$1"
  local line_no="$2"
  local failed_command="$3"

  echo "Deployment KasRT gagal di line ${line_no}." >&2
  echo "Command: ${failed_command}" >&2
  echo "Exit code: ${exit_code}" >&2
  exit "$exit_code"
}

trap 'on_error "$?" "$LINENO" "$BASH_COMMAND"' ERR

require_command() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "Command wajib tidak ditemukan: $1" >&2
    exit 1
  }
}

require_command git
require_command docker
require_command curl
require_command flock
require_command node

cd "$PROJECT_DIR"

if [[ ! -f docker-compose.vps.yml ]]; then
  echo "docker-compose.vps.yml tidak ditemukan di $PROJECT_DIR" >&2
  exit 1
fi

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "Deployment lain sedang berjalan." >&2
  exit 1
fi

echo "Mulai deploy KasRT"
echo "Root: $PROJECT_DIR"
echo "Branch: $BRANCH"
echo "Log: $LOG_FILE"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Repository production tidak bersih. Bersihkan perubahan lokal sebelum deploy." >&2
  git status --short
  exit 1
fi

git fetch origin "$BRANCH"
git reset --hard "origin/$BRANCH"
HEAD_SHA="$(git rev-parse --short HEAD)"

COMPOSE_FILE="docker-compose.vps.yml"
SERVICE="${KASRT_BACKEND_SERVICE:-}"
AVAILABLE_SERVICES="$(docker compose -f "$COMPOSE_FILE" config --services)"

if [[ -z "$SERVICE" ]]; then
  if grep -Fxq "kasrt-backend" <<<"$AVAILABLE_SERVICES"; then
    SERVICE="kasrt-backend"
  elif grep -Fxq "app-kasrt-backend" <<<"$AVAILABLE_SERVICES"; then
    SERVICE="app-kasrt-backend"
  fi
fi

if [[ -z "$SERVICE" ]] || ! grep -Fxq "$SERVICE" <<<"$AVAILABLE_SERVICES"; then
  echo "Service backend tidak ditemukan pada ${COMPOSE_FILE}." >&2
  echo "Service tersedia:" >&2
  printf '%s\n' "$AVAILABLE_SERVICES" >&2
  exit 1
fi

echo "Service backend: $SERVICE"

if grep -Fxq "kasrt-redis" <<<"$AVAILABLE_SERVICES"; then
  echo "Menyalakan dependency Redis KasRT"
  docker compose -f "$COMPOSE_FILE" up --detach kasrt-redis
  for attempt in {1..30}; do
    REDIS_HEALTH="$(docker inspect -f '{{.State.Health.Status}}' kasrt-redis 2>/dev/null || true)"
    if [[ "$REDIS_HEALTH" == "healthy" ]]; then
      break
    fi
    if [[ "$REDIS_HEALTH" == "unhealthy" ]]; then
      echo "Health check kasrt-redis gagal." >&2
      docker compose -f "$COMPOSE_FILE" logs --tail=50 kasrt-redis >&2
      exit 1
    fi
    sleep 2
  done
  if [[ "$(docker inspect -f '{{.State.Health.Status}}' kasrt-redis 2>/dev/null || true)" != "healthy" ]]; then
    echo "kasrt-redis belum healthy setelah 60 detik." >&2
    docker compose -f "$COMPOSE_FILE" logs --tail=50 kasrt-redis >&2
    exit 1
  fi
fi

docker compose -f "$COMPOSE_FILE" build "$SERVICE"
docker compose -f "$COMPOSE_FILE" up --detach --no-deps --force-recreate "$SERVICE"

if ! docker compose -f "$COMPOSE_FILE" ps --status running --services | grep -Fxq "$SERVICE"; then
  echo "Container service ${SERVICE} tidak berjalan setelah deploy." >&2
  docker compose -f "$COMPOSE_FILE" ps >&2
  exit 1
fi

for attempt in {1..30}; do
  BACKEND_HEALTH="$(curl --fail --silent --show-error http://127.0.0.1:3005/health 2>/dev/null || true)"
  if node -e 'try { const data = JSON.parse(process.argv[1]); process.exit(data?.status === "ok" ? 0 : 1); } catch { process.exit(1); }' "$BACKEND_HEALTH" 2>/dev/null; then
    # Bersihkan image lama yang tidak terpakai
    echo "🧹 Membersihkan image Docker yang tidak terpakai..."
    docker image prune -f -a --filter "until=24h"
    docker builder prune -f
    
    finished_at="$(date +%s)"
    echo "Deploy KasRT berhasil. Commit: $HEAD_SHA, durasi: $((finished_at - STARTED_AT))s"
    docker compose -f "$COMPOSE_FILE" ps
    exit 0
  fi
  sleep 2
done

echo "Health check backend gagal setelah 60 detik." >&2
docker compose -f "$COMPOSE_FILE" logs --tail=100 "$SERVICE" >&2
exit 1
