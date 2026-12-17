# Spec F02 — Eventos e área do organizador

PRD: [F02](../../docs/PRD.md#f02--eventos-e-área-do-organizador)

## Decisões técnicas
- **Modelo**: tabela `events` com id string `evt_xxxxxxxxxx`, `organizer_id`, `name`, `starts_at timestamptz`, `venue`, `capacity int CHECK >= 1`, `price_cents int CHECK > 0`, `status draft|published|cancelled`, `occupied int` e a restrição `occupied_within_capacity CHECK (occupied >= 0 AND occupied <= capacity)`.
- **Vagas ocupadas** (R05) ficam materializadas em `occupied`, mantido na mesma transação de cada mudança de status de ingresso (F03/F06). Isso permite que R03 e R07 sejam condições de um único UPDATE atômico, e o CHECK é a última barreira.
- **Edição atômica (R03)**: `UPDATE events SET ... capacity=$c ... WHERE id=$1 AND organizer_id=$2 AND status <> 'cancelled' AND occupied <= $c`. Se não atualiza, a resposta diz o motivo (lotação menor que as ocupadas ou evento cancelado). Não existe janela entre ler as ocupadas e gravar a lotação.
- **Validação (R01)**: nome e local obrigatórios; `startsAt` em `AAAA-MM-DDTHH:MM`, interpretado em -03:00, precisa ser maior que agora ao criar e ao editar; lotação inteira ≥ 1; preço em reais (`100,00`, `100.00` ou `100`) > 0, guardado em centavos. Erro → 422 com a lista de mensagens.
- **Publicação (R02)**: `UPDATE ... SET status='published' WHERE status='draft'`.
- **Rotas**: `GET /org` (lista do organizador), `GET /org/events/new`, `POST /org/events` (303 para a gestão), `GET /org/events/:id` (gestão, R04), `POST /org/events/:id/edit`, `POST /org/events/:id/publish`. Vitrine: `GET /`.
- **Isolamento (R13)**: todas as rotas `/org` passam por `requireRole('organizer')` e toda leitura ou escrita de evento filtra por `organizer_id`. Evento de outro organizador responde 404 "Evento não encontrado." sem nenhum dado.
