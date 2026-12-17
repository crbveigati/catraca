#!/usr/bin/env bash
# Derruba tudo que a subida iniciou. Use --purge para apagar também o volume do banco.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${1:-}" = "--purge" ]; then
  docker compose down --remove-orphans --volumes
else
  docker compose down --remove-orphans
fi
