// Amostra o gateway simulado no modo padrão (escala 1): resultado e faixa de atraso por final de cartão.
// Uso: docker compose exec -T app node scripts/gateway-sample.js
import { decideCharge } from '../src/gateway.js';

for (const last4 of ['0001', '0002', '0003', '0004', '9999']) {
  const card = '400000000000' + last4;
  const draws = Array.from({ length: 2000 }, () => decideCharge(card, 1));
  const outcomes = [...new Set(draws.map((d) => d.outcome))].join(',');
  const ms = draws.map((d) => d.delayMs);
  console.log('final ' + last4 + ': resultado=' + outcomes + ' atraso_min=' + (Math.min(...ms) / 1000).toFixed(2) + 's atraso_max=' + (Math.max(...ms) / 1000).toFixed(2) + 's');
}
