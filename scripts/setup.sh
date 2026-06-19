#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

info() { printf '\n\033[1;36m%s\033[0m\n' "$1"; }
fail() { printf '\n\033[1;31m%s\033[0m\n' "$1" >&2; exit 1; }
has() { command -v "$1" >/dev/null 2>&1; }

install_dependencies() {
  if has node && has npm && has psql && has createdb; then
    return
  fi

  if [[ "$(uname -s)" == "Darwin" ]]; then
    has brew || fail "Homebrew is required. Install it from https://brew.sh, then run this script again."
    info "Installing Node.js and PostgreSQL"
    brew install node@20 postgresql@16
    export PATH="$(brew --prefix node@20)/bin:$(brew --prefix postgresql@16)/bin:$PATH"
    brew services start postgresql@16
  elif has apt-get; then
    info "Installing Node.js and PostgreSQL (sudo access is required)"
    sudo apt-get update
    sudo apt-get install -y nodejs npm postgresql postgresql-client openssl
    sudo systemctl start postgresql
    if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='$USER'" | grep -q 1; then
      sudo -u postgres createuser --createdb "$USER"
    fi
  else
    fail "Automatic installation supports macOS/Homebrew and Debian/Ubuntu. Install Node.js 20+ and PostgreSQL, then rerun this script."
  fi
}

prompt_required() {
  local label="$1" value=""
  while [[ -z "$value" ]]; do
    read -r -p "$label: " value
  done
  printf '%s' "$value"
}

prompt_secret() {
  local label="$1" value=""
  while [[ -z "$value" ]]; do
    read -r -s -p "$label: " value
    printf '\n' >&2
  done
  printf '%s' "$value"
}

install_dependencies

NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
(( NODE_MAJOR >= 20 )) || fail "Node.js 20 or newer is required. Found $(node --version)."

info "Installing application packages"
npm install

info "Creating the local database"
if ! psql -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='coco_muse'" | grep -q 1; then
  createdb coco_muse
fi

if [[ ! -f .env ]]; then
  info "Square Sandbox configuration"
  printf 'Find these values in your Square Developer Dashboard.\n\n'
  SQUARE_APPLICATION_ID="$(prompt_required 'Sandbox application ID')"
  SQUARE_LOCATION_ID="$(prompt_required 'Sandbox location ID')"
  SQUARE_ACCESS_TOKEN="$(prompt_secret 'Sandbox access token')"
  COUPON_HMAC_SECRET="$(openssl rand -hex 32)"
  ADMIN_API_KEY="$(openssl rand -hex 32)"

  umask 077
  {
    printf 'PORT=3000\n'
    printf 'DATABASE_URL=postgresql:///coco_muse\n'
    printf 'COUPON_HMAC_SECRET=%s\n' "$COUPON_HMAC_SECRET"
    printf 'ADMIN_API_KEY=%s\n' "$ADMIN_API_KEY"
    printf 'SQUARE_ENVIRONMENT=sandbox\n'
    printf 'SQUARE_ACCESS_TOKEN=%s\n' "$SQUARE_ACCESS_TOKEN"
    printf 'SQUARE_APPLICATION_ID=%s\n' "$SQUARE_APPLICATION_ID"
    printf 'SQUARE_LOCATION_ID=%s\n' "$SQUARE_LOCATION_ID"
    printf 'SQUARE_API_VERSION=2026-05-20\n'
  } > .env
else
  info "Using the existing .env configuration"
fi

info "Applying database migrations"
npm run db:migrate

printf '\n\033[1;32mCoco Muse is ready.\033[0m\n'
printf 'Start it with: npm run dev\n'
printf 'Checkout:       http://localhost:3000\n'
printf 'Coupon manager: http://localhost:3000/admin.html\n\n'
printf 'Your admin key is stored in .env as ADMIN_API_KEY.\n'
