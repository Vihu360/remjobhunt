#!/usr/bin/env bash
# Deploys the backend on the server with no downtime (blue-green):
#   ./deploy.sh            pull the latest code, start the new version next to the live one, and
#                          switch to it once it answers. Backs up the database first if it's about to change
#   ./deploy.sh --backup   the same, always with a backup
#   ./deploy.sh rollback   switch back to the version that was live before (code only, not the database)
#
# The API runs as api-blue or api-green, and nginx (the `proxy` service) sends every request to the
# live one. If anything fails before the switch, the live version is left as it was.
# New migrations run while the old version still serves, so they must work with the old code too:
# add columns first, and remove or rename them in a later deploy.
#
# Backups go to ~/remjobhunt-backups; the newest KEEP_BACKUPS (default 2) are kept.
set -Eeuo pipefail
cd "$(dirname "$(readlink -f "$0")")"

BACKUPS=${HOME:?HOME is not set}/remjobhunt-backups
KEEP_BACKUPS=${KEEP_BACKUPS:-2}
# Free space needed for a backup, and to build, in MB.
MIN_FREE_BACKUP=1500
MIN_FREE_BUILD=700
LIVE_DIR=deploy/live
LIVE_FILE=$LIVE_DIR/live.conf

say() { printf '\n== %s %s\n' "$(date +%T)" "$*"; }
die() { printf '\nDEPLOY FAILED: %s\n' "$*" >&2; exit 1; }
dc() { docker compose -f docker-compose.prod.yml "$@"; }
# The container of a service: any, or only a running one.
container() { docker ps -aq --filter label=com.docker.compose.project=remjobhunt --filter "label=com.docker.compose.service=$1" | head -1; }
running() { docker ps -q --filter label=com.docker.compose.project=remjobhunt --filter "label=com.docker.compose.service=$1" | head -1; }
free_mb() { df -Pm "$1" | awk 'NR==2 {print $4}'; }
live() { sed -n 's/^set \$live \(api-[a-z]*\);$/\1/p' "$LIVE_FILE" 2>/dev/null || true; }
other() { if [ "$1" = api-blue ]; then echo api-green; else echo api-blue; fi; }
api_port() { local p; p=$(sed -n 's/^API_PORT=//p' .env | tail -1); echo "${p:-4000}"; }

# Waits until a service's API answers. It applies its migrations first, so this can take a while.
wait_ready() {
  local id
  for _ in $(seq 150); do
    id=$(running "$1")
    if [ -n "$id" ] && docker exec "$id" node -e "fetch('http://127.0.0.1:4000/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))" 2>/dev/null; then return 0; fi
    sleep 2
  done
  return 1
}

# Whether requests from outside reach the given service.
serving() {
  local headers
  for _ in $(seq 15); do
    headers=$(curl -fsS -m 5 -D - -o /dev/null "http://127.0.0.1:$(api_port)/api/health" 2>/dev/null | tr -d '\r') || headers=
    if grep -qix "x-served-by: $1" <<< "$headers"; then return 0; fi
    sleep 1
  done
  return 1
}

point_to() {
  mkdir -p "$LIVE_DIR"
  printf 'set $live %s;\n' "$1" > "$LIVE_FILE.new"
  mv "$LIVE_FILE.new" "$LIVE_FILE"
}

reload_proxy() { docker exec "$(running proxy)" nginx -t -q && docker exec "$(running proxy)" nginx -s reload; }

# Sends requests to service $1. Requests already under way finish on the old one.
switch_to() {
  local before old_api
  before=$(live)
  old_api=$(running api)
  point_to "$1"
  if [ -z "$old_api" ]; then
    # Also starts the proxy if it isn't running.
    if dc up -d --no-deps proxy && reload_proxy && serving "$1"; then return 0; fi
    echo "Requests don't reach $1: going back." >&2
    if [ -n "$before" ]; then point_to "$before"; reload_proxy || true; fi
    return 1
  fi
  # The first blue-green deploy: the old single `api` holds the port until the proxy takes over, a gap of seconds.
  docker stop -t 10 "$old_api" >/dev/null
  if dc up -d --no-deps proxy && serving "$1"; then return 0; fi
  echo "Requests don't reach $1: going back." >&2
  dc stop proxy || true
  rm -f deploy/live/live.conf
  docker start "$old_api" >/dev/null
  return 1
}

# The board search running by hand inside a container, if any ("node src/import/discover-cli.ts --source=...").
search_in() { docker top "$1" 2>/dev/null | grep -oE 'node src/import/discover-cli\.ts( --[a-z]+(=[a-z0-9]+)?)*' | sort -u | head -1 || true; }

backup() {
  local free file old partial
  mkdir -p "$BACKUPS"
  chmod 700 "$BACKUPS"
  free=$(free_mb "$BACKUPS")
  [ "$free" -ge "$MIN_FREE_BACKUP" ] || die "only $free MB free, and a backup needs $MIN_FREE_BACKUP MB. Nothing was changed."
  # One name for an unfinished backup, so one that was cut off is written over by the next.
  partial=$BACKUPS/unfinished.part
  file=$BACKUPS/remjobhunt-$(date +%Y%m%d-%H%M%S)-$(git rev-parse --short HEAD).dump
  # It holds customers' details: readable by this user only.
  (umask 077; docker exec "$(running db)" pg_dump -U remotejobs -d remotejobs -Fc --compress=zstd:6 > "$partial") \
    || die "the database backup failed. Nothing was changed."
  docker exec -i "$(running db)" pg_restore --list < "$partial" > /dev/null \
    || die "the database backup can't be read back. Nothing was changed."
  mv "$partial" "$file"
  echo "$file ($(du -h "$file" | cut -f1))"

  # Older backups go only once the new one is good.
  while IFS= read -r old; do
    echo "Removing old backup $old"
    rm -f "$HOME/remjobhunt-backups/$old"
  done < <(find "$BACKUPS" -maxdepth 1 -type f -name 'remjobhunt-*.dump' -printf '%f\n' | sort -r | tail -n "+$((KEEP_BACKUPS + 1))")
}

# Migrations in the code that the database hasn't had yet. All of them when it can't say.
new_migrations() {
  local applied
  applied=$(docker exec "$(running db)" psql -U remotejobs -d remotejobs -Atc "select migration_name from _prisma_migrations where finished_at is not null" 2>/dev/null) || applied=
  find backend/prisma/migrations -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort | grep -vxF -f <(printf '%s\n' "${applied:-none}") || true
}

deploy() {
  local old new old_id search migrations free
  [ -n "$(running db)" ] || die "the database isn't running: docker compose -f docker-compose.prod.yml up -d db"
  old=$(live)
  new=$(other "${old:-api-green}")

  migrations=$(new_migrations)
  if [ -n "$migrations" ] || [ "${1:-}" = --backup ]; then
    say "Backing up the database${migrations:+, which these will change: ${migrations//$'\n'/, }}"
    backup
  else
    say "No database changes, so no backup (./deploy.sh --backup takes one)"
  fi
  free=$(free_mb .)
  [ "$free" -ge "$MIN_FREE_BUILD" ] || die "only $free MB free, too little to build. The live version wasn't touched."

  say "Building $new"
  dc build "$new" || die "the build failed. The live version wasn't touched."

  # The API works without it, only slower.
  dc up -d --no-deps redis || echo "Redis didn't start: going on without it." >&2

  say "Starting $new next to ${old:-the live version}"
  # What the first blue-green deploy left stopped, from before there were two.
  if [ -n "$old" ] && [ -n "$(container api)" ]; then docker rm "$(container api)" >/dev/null; fi
  dc up -d --no-deps --force-recreate "$new" || die "$new didn't start. The live version wasn't touched."
  if ! wait_ready "$new"; then
    docker logs --tail 40 "$(container "$new")" >&2 || true
    dc stop "$new"
    die "$new never answered. The old version is still live. New migrations may have been applied: see the log above."
  fi

  say "Switching to $new"
  old_id=$(running "${old:-api}")
  search=
  if [ -n "$old_id" ]; then search=$(search_in "$old_id"); fi
  if ! switch_to "$new"; then dc stop "$new"; die "the switch failed, back on the old version."; fi

  # Kept, stopped, for a rollback. An import it was running is taken up by the new version's next one.
  if [ -n "$old_id" ]; then
    sleep 10
    docker stop -t 10 "$old_id" >/dev/null
  fi
  if [ -n "$search" ]; then
    docker exec -d "$(running "$new")" sh -c "$search >> /tmp/discover.log 2>&1"
    echo "Restarted the board search: $search"
  fi
  docker image prune -f --filter label=com.docker.compose.project=remjobhunt >/dev/null
  # Some 900 MB a build, on a small disk. The next build takes about a minute longer without it.
  docker builder prune -af >/dev/null || true

  say "Live: $new, $(git log --oneline -1)"
  df -h . | tail -1
}

rollback() {
  local now back
  now=$(live)
  [ -n "$now" ] || die "nothing to go back to: no blue-green deploy yet"
  back=$(other "$now")
  [ -n "$(container "$back")" ] || die "there is no earlier version to go back to"
  say "Going back from $now to $back"
  docker start "$(container "$back")" >/dev/null
  if ! wait_ready "$back"; then dc stop "$back"; die "$back didn't answer. $now is still live."; fi
  if ! switch_to "$back"; then dc stop "$back"; die "the switch failed, still on $now."; fi
  sleep 10
  dc stop "$now"
  say "Live: $back"
}

# One at a time.
lock() {
  exec 9>/tmp/remjobhunt-deploy.lock
  flock -n 9 || die "another deploy is running"
}

case "${1:-}" in
  ""|--backup)
    lock
    say "Pulling the latest code"
    git pull --ff-only || die "couldn't pull. Nothing was changed."
    # Go on with the script as just pulled; it keeps the lock.
    exec bash ./deploy.sh --pulled "${1:-}"
    ;;
  --pulled) deploy "${2:-}" ;;
  rollback) lock; rollback ;;
  *) sed -n '2,6s/^# \{0,1\}//p' "$0"; exit 2 ;;
esac
