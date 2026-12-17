# Spec F01 — Fundação: harness, contas, sessão e seed

PRD: [F01](../../docs/PRD.md#f01--fundação-harness-contas-sessão-e-seed)

## Decisões técnicas
- **Stack**: Node.js 22 + Express 4 + PostgreSQL 17, tudo em Docker Compose (projeto `catraca`). A máquina do avaliador só garante Docker e Node LTS; Postgres e a aplicação rodam em container, então nada além de Docker é necessário para subir.
- **Dependências mínimas**: `express` e `pg`. Hash de senha com `crypto.scrypt` nativo; testes com `node:test` nativo.
- **Interface**: HTML renderizado no servidor (template strings com escape), sem build de front-end.
- **Sessão**: cookie `sid` HttpOnly, SameSite=Lax, com o token na tabela `sessions` (7 dias). `req.user` = {id, name, email, role}.
- **Papéis**: `organizer` (só seed) e `participant` (cadastro). `requireRole(role)`: sem sessão → 303 para `/login?next=...`; papel diferente → 403.
- **Migração**: `src/schema.sql` com `CREATE TABLE IF NOT EXISTS`, aplicado na subida sob `pg_advisory_lock`.
- **Seed**: `src/seed.js`, roda em toda subida, `INSERT ... ON CONFLICT (email) DO NOTHING` (idempotente).
- **Rotas**: `GET/POST /signup` (name, email, password ≥ 6), `GET/POST /login` (email, password, next), `POST /logout`, `GET /health`.
- **Harness**: `scripts/up.sh` (`docker compose up -d --build --wait`, que só retorna com o healthcheck do app verde, depois da migração e da seed), `scripts/down.sh` (`docker compose down --remove-orphans`; `--purge` apaga também o volume), `scripts/gates.sh` (build, `node --check` em todo JS e `node --test` num banco `catraca_test` separado, dentro de container).
- **Porta**: 3300 no host (configurável por `CATRACA_PORT`), Postgres sem porta publicada para não colidir com bancos locais.
