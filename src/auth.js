import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { page, esc } from './html.js';

const scryptAsync = promisify(scrypt);

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 32);
  return 'scrypt$' + salt.toString('hex') + '$' + key.toString('hex');
}

export async function verifyPassword(password, stored) {
  const [, saltHex, keyHex] = String(stored || '').split('$');
  if (!saltHex || !keyHex) return false;
  const key = await scryptAsync(password, Buffer.from(saltHex, 'hex'), 32);
  const expected = Buffer.from(keyHex, 'hex');
  return expected.length === key.length && timingSafeEqual(expected, key);
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function sessionMiddleware(pool) {
  return async (req, res, next) => {
    try {
      req.user = null;
      const token = parseCookies(req.headers.cookie).sid;
      if (token) {
        const { rows } = await pool.query(
          'SELECT u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = $1 AND s.expires_at > now()',
          [token],
        );
        req.user = rows[0] || null;
      }
      next();
    } catch (err) { next(err); }
  };
}

export async function createSession(pool, res, userId) {
  const token = randomBytes(24).toString('hex');
  await pool.query("INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, now() + interval '7 days')", [token, userId]);
  res.setHeader('Set-Cookie', 'sid=' + token + '; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800');
}

export async function destroySession(pool, req, res) {
  const token = parseCookies(req.headers.cookie).sid;
  if (token) await pool.query('DELETE FROM sessions WHERE token = $1', [token]);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
}

// Visitante vai para o login; papel errado recebe 403 sem nenhum dado.
export function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) return res.redirect(303, '/login?next=' + encodeURIComponent(req.originalUrl));
    if (req.user.role !== role) {
      return res.status(403).send(page(req.user, 'Acesso negado', '<p class="error">Esta área não está disponível para a sua conta (' + esc(req.user.email) + ').</p>'));
    }
    next();
  };
}
