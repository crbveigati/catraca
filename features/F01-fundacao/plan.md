# Plano F01

1. Esqueleto: package.json, Dockerfile, compose.yaml (db + app com healthchecks), .dockerignore.
2. Banco: `src/db.js` (pool, transação, migração com advisory lock) e `src/schema.sql` (users, sessions).
3. Sessão e senhas: `src/auth.js`; layout e formatação: `src/html.js`.
4. Rotas de conta: `src/routes/auth.js`; app e servidor: `src/app.js`, `src/server.js` (espera o banco, migra, semeia, escuta).
5. Seed idempotente: `src/seed.js`.
6. Harness: `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh`, `scripts/test-db.js`.
7. Testes: `test/helpers.js`, `test/f01-auth.test.js`.
8. AGENTS.md / CLAUDE.md e estado do projeto atualizados.
