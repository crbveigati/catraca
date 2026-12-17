import { Router } from 'express';
import { page } from '../html.js';
import { requireRole } from '../auth.js';

// Área do organizador. F01 entrega só a porta protegida; F02 traz os eventos.
export function orgRoutes(pool) {
  const r = Router();
  r.use('/org', requireRole('organizer'));
  r.get('/org', (req, res) => res.send(page(req.user, 'Área do organizador', '<p>Seus eventos aparecem aqui.</p>')));
  return r;
}
