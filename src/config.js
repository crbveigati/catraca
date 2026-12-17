// Configuração lida do ambiente. O modo padrão usa o gateway simulado com os atrasos do brief.
export const config = {
  port: Number(process.env.PORT || 3300),
  databaseUrl: process.env.DATABASE_URL || 'postgres://catraca:catraca@localhost:5432/catraca',
  partnerApiKey: process.env.PARTNER_API_KEY || 'catraca-parceiro-2026',
  // Só para testes: multiplica os atrasos do gateway simulado (padrão 1 = atrasos do brief).
  gatewayDelayScale: Number(process.env.GATEWAY_DELAY_SCALE ?? 1),
  gatewayPollMs: Number(process.env.GATEWAY_POLL_MS || 200),
};
