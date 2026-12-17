import express, { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { listOnSale } from '../events.js';
import { toIsoOffset } from '../html.js';

function sameKey(given, expected) {
  const a = Buffer.from(String(given)); const b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

// API de parceiros (contrato fixo). Ordem de verificação: chave (401) -> corpo (422) -> evento (404) -> vaga (409).
export function partnerRoutes(pool, config) {
  const r = Router();

  r.use((req, res, next) => {
    const key = req.get('X-Api-Key');
    if (!key || !sameKey(key, config.partnerApiKey)) return res.status(401).json({ error: 'unauthorized' });
    next();
  });
  r.use(express.json({ limit: '16kb' }));

  r.get('/events', async (req, res, next) => {
    try {
      const events = await listOnSale(pool);
      res.json(events.map((ev) => ({ id: ev.id, name: ev.name, startsAt: toIsoOffset(ev.starts_at), priceCents: ev.price_cents, availableSeats: ev.available })));
    } catch (err) { next(err); }
  });

  r.use((req, res) => res.status(404).json({ error: 'not_found' }));
  return r;
}
