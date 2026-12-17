// Gateway de pagamento simulado (modo padrão do produto).
// Decide pelo final do cartão, com atrasos dentro das faixas do brief:
//   0001 aprova em 2-5 s, 0002 recusa em 2-5 s, 0003 aprova em 30-40 s,
//   0004 recusa em 30-40 s, qualquer outro final recusa em 2-5 s.
// As faixas usadas (2-4,5 s e 30-39 s) ficam dentro das do brief, com folga para o laço de entrega.
// GATEWAY_DELAY_SCALE (padrão 1) existe só para acelerar os testes.
export const GATEWAY_RULES = {
  '0001': { outcome: 'approved', minMs: 2000, maxMs: 4500 },
  '0002': { outcome: 'declined', minMs: 2000, maxMs: 4500 },
  '0003': { outcome: 'approved', minMs: 30000, maxMs: 39000 },
  '0004': { outcome: 'declined', minMs: 30000, maxMs: 39000 },
};
export const DEFAULT_RULE = { outcome: 'declined', minMs: 2000, maxMs: 4500 };

export function decideCharge(cardNumber, scale = 1, random = Math.random) {
  const rule = GATEWAY_RULES[String(cardNumber).slice(-4)] || DEFAULT_RULE;
  const delayMs = Math.round((rule.minMs + random() * (rule.maxMs - rule.minMs)) * scale);
  return { outcome: rule.outcome, delayMs };
}
