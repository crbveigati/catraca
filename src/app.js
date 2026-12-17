import express from 'express';
import { sessionMiddleware } from './auth.js';
import { page } from './html.js';
import { authRoutes } from './routes/auth.js';
import { orgRoutes } from './routes/org.js';
import { storeRoutes } from './routes/store.js';
import { partnerRoutes } from './routes/partner.js';

export function createApp({ pool, config }) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', async (req, res) => {
    try { await pool.query('SELECT 1'); res.json({ ok: true }); } catch { res.status(503).json({ ok: false }); }
  });

  // API de parceiros: JSON e chave própria, antes do formulário e da sessão da interface.
  app.use('/api/partner', partnerRoutes(pool, config));

  app.use(express.urlencoded({ extended: false, limit: '32kb' }));
  app.use(sessionMiddleware(pool));
  app.use(authRoutes(pool));
  app.use(storeRoutes(pool, config));
  app.use(orgRoutes(pool, config));

  app.use((req, res) => res.status(404).send(page(req.user, 'Página não encontrada', '<p>Página não encontrada.</p>')));
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    console.error(err);
    res.status(500).send(page(req.user, 'Erro', '<p class="error">Erro inesperado. Tente de novo.</p>'));
  });
  return app;
}
