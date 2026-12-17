#!/usr/bin/env bash
# Gates do projeto: verificação de sintaxe e testes automatizados (node:test),
# dentro de container, num banco separado (catraca_test) e com o gateway acelerado.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose build app
started_db=0
if [ -z "$(docker compose ps -q --status running db)" ]; then started_db=1; fi
docker compose up -d --wait db
set +e
docker compose run --rm --no-deps \
  -e DATABASE_URL=postgres://catraca:catraca@db:5432/catraca_test \
  -e GATEWAY_DELAY_SCALE=0.01 -e GATEWAY_POLL_MS=20 \
  app npm run --silent gates:in-container
status=$?
set -e
# Se o banco foi iniciado só para os gates, ele é parado de novo.
if [ "$started_db" = "1" ]; then docker compose stop db >/dev/null; docker compose rm -f db >/dev/null; fi
if [ "$status" -eq 0 ]; then echo "gates: OK"; else echo "gates: FALHOU"; fi
exit $status
