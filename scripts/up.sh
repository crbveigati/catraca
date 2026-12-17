#!/usr/bin/env bash
# Sobe tudo (banco + app), aplica migração e seed, e só retorna com o app saudável.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose up -d --build --wait
echo "Catraca no ar: http://localhost:${CATRACA_PORT:-3300} (API de parceiros no mesmo endereço, em /api/partner)"
