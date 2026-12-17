# Plano F06

1. `src/cancel.js` (transação de cancelamento).
2. Rota `POST /org/events/:id/cancel` e ajustes da página de gestão (botão só em publicado; aviso e nenhuma edição em cancelado; edição/publicação rejeitadas com 409).
3. Testes `test/f06-cancel.test.js` (estorno, cancelamento de pendente, resposta tardia, API, check-in, painel).
