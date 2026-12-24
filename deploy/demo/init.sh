#!/usr/bin/env bash
# Creates demo.env with random secrets. Usage: ./init.sh <origin> <backend image> <frontend image>
set -Eeuo pipefail
cd "$(dirname "$0")"

if [[ $# -ne 3 || ! $1 =~ ^https?://[A-Za-z0-9.:-]+$ ]]; then
  echo "Usage: ./init.sh https://demo.example.com <backend image> <frontend image>" >&2
  exit 2
fi
if [[ -e demo.env ]]; then
  echo "demo.env already exists; nothing was changed." >&2
  exit 1
fi

secret() { openssl rand -base64 48 | tr -d '\n'; }
password() { openssl rand -hex "$1"; }
# The passwords travel through stdin, never as a visible argument.
hash_of() {
  printf '%s' "$1" | docker run --rm -i httpd:2.4-alpine htpasswd -niBC 10 demo | tr -d '\r\n' | cut -d: -f2
}

# Both are published by the demo itself: keep them unique to it.
guest="Huesped$(password 3)"
admin="Admin$(password 3)"
guest_hash=$(hash_of "$guest")
admin_hash=$(hash_of "$admin")
[[ ${#guest_hash} -eq 60 && ${#admin_hash} -eq 60 ]] || { echo "Could not hash the passwords." >&2; exit 1; }

umask 077
cat > demo.env <<ENV
DEMO_ORIGIN=$1
BACKEND_IMAGE=$2
FRONTEND_IMAGE=$3
DEMO_DB_ROOT_PASSWORD=$(password 24)
DEMO_DB_RUNTIME_PASSWORD=$(password 24)
DEMO_DB_MIGRATION_PASSWORD=$(password 24)
DEMO_JWT_SECRET=$(secret)
DEMO_SESSION_KEY=$(secret)
DEMO_GUEST_PASSWORD=$guest
DEMO_ADMIN_PASSWORD=$admin
DEMO_GUEST_PASSWORD_HASH='$guest_hash'
DEMO_ADMIN_PASSWORD_HASH='$admin_hash'
ENV
echo "Created demo.env. Next: ./reset.sh"
