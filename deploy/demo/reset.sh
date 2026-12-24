#!/usr/bin/env bash
# Recreates the demo data from scratch and (re)starts the demo. Also the first start.
# Stay dates are relative to the day of the seed, so running it nightly keeps them current.
set -Eeuo pipefail
cd "$(dirname "$0")"

exec 9> .reset.lock
flock -n 9 || { echo "Another reset is running." >&2; exit 1; }

compose() { docker compose --env-file demo.env "$@"; }
sql() { compose exec -T db sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -uroot -N -B'; }
drop_seed() { compose --profile reset rm -fsv seed > /dev/null 2>&1 || true; }
trap drop_seed EXIT

load_data() {
  drop_seed
  sql <<< "DROP DATABASE IF EXISTS tuhospedaje_dev_demo; CREATE DATABASE tuhospedaje_dev_demo CHARACTER SET utf8mb4;" || return 1
  compose --profile reset run --rm -T accounts < /dev/null || return 1
  # The seed checks its input in temporary tables; production migrations do not need them.
  sql <<< "GRANT CREATE TEMPORARY TABLES ON tuhospedaje_dev_demo.* TO 'demo_migrations'@'%';" || return 1
  compose --profile reset up -d --no-deps seed || return 1
  local ready=no
  for _ in $(seq 1 90); do
    if compose --profile reset exec -T seed curl -fsS http://localhost:8080/actuator/health/readiness > /dev/null 2>&1; then
      ready=yes
      break
    fi
    [[ -n $(compose --profile reset ps -q --status running seed) ]] || break
    sleep 2
  done
  [[ $ready == yes ]] || { compose --profile reset logs --tail 40 seed >&2; return 1; }
  drop_seed
  # The seed points to a local backend; here the frontend serves the photos itself.
  sql <<< "UPDATE tuhospedaje_dev_demo.lodging_images SET image_url = REPLACE(image_url, 'http://localhost:8080/', '/');" || return 1
  [[ $(sql <<< "SELECT COUNT(*) FROM tuhospedaje_dev_demo.lodging_images WHERE image_url LIKE '/canonical-lodging-images/%';") == 190 ]]
}

# nginx looks the API up as "backend" and is also on the shared "web" network: another
# container with that name there could receive the demo traffic.
for container in $(docker network inspect web --format '{{range $id, $_ := .Containers}}{{$id}} {{end}}'); do
  if docker inspect "$container" --format '{{range (index .NetworkSettings.Networks "web").DNSNames}}{{println .}}{{end}}' | grep -qx backend; then
    echo "Another container is called \"backend\" on the web network: $(docker inspect "$container" --format '{{.Name}}')" >&2
    exit 1
  fi
done

echo "$(date -Is) resetting the demo"
compose up -d --wait db
compose stop backend > /dev/null 2>&1 || true
loaded=no
for attempt in 1 2 3; do
  if load_data; then
    loaded=yes
    break
  fi
  echo "Attempt $attempt failed." >&2
done
[[ $loaded == yes ]] || { echo "The demo is down: its data could not be loaded." >&2; exit 1; }

compose up -d --wait backend
# nginx resolves the backend only when it starts.
compose up -d tuhospedaje-demo
compose restart tuhospedaje-demo > /dev/null
compose up -d --wait tuhospedaje-demo
echo "$(date -Is) demo ready"
