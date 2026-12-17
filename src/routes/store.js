import { Router } from 'express';
import { page } from '../html.js';

// Vitrine pública. F01 entrega a página; F02 lista os eventos à venda.
export function storeRoutes(pool) {
  const r = Router();
  r.get('/', (req, res) => res.send(page(req.user, 'Vitrine', '<p>Nenhum evento à venda no momento.</p>')));
  return r;
}
