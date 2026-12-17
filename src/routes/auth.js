import { Router } from 'express';
import { page, esc, errorsBlock } from '../html.js';
import { hashPassword, verifyPassword, createSession, destroySession } from '../auth.js';
import { EMAIL_RE } from '../validate.js';
import { newId } from '../ids.js';

function signupPage(user, form = {}, errors = []) {
  return page(user, 'Criar conta', errorsBlock(errors)
    + '<form method="post" action="/signup">'
    + '<label>Nome <input name="name" value="' + esc(form.name) + '" required></label>'
    + '<label>E-mail <input name="email" type="email" value="' + esc(form.email) + '" required></label>'
    + '<label>Senha <input name="password" type="password" minlength="6" required></label>'
    + '<button type="submit">Criar conta</button></form>');
}

function loginPage(user, form = {}, errors = []) {
  return page(user, 'Entrar', errorsBlock(errors)
    + '<form method="post" action="/login">'
    + '<input type="hidden" name="next" value="' + esc(form.next) + '">'
    + '<label>E-mail <input name="email" type="email" value="' + esc(form.email) + '" required></label>'
    + '<label>Senha <input name="password" type="password" required></label>'
    + '<button type="submit">Entrar</button></form><p>Não tem conta? <a href="/signup">Crie a sua</a>.</p>');
}

const safeNext = (n) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : null);

export function authRoutes(pool) {
  const r = Router();

  r.get('/signup', (req, res) => res.send(signupPage(req.user)));

  // Cadastro só cria participante: não existe cadastro de organizador pelo produto (R13).
  r.post('/signup', async (req, res, next) => {
    try {
      const name = String(req.body.name || '').trim();
      const email = String(req.body.email || '').trim().toLowerCase();
      const password = String(req.body.password || '');
      const errors = [];
      if (!name) errors.push('Informe o nome.');
      if (!EMAIL_RE.test(email)) errors.push('E-mail inválido.');
      if (password.length < 6) errors.push('A senha precisa ter pelo menos 6 caracteres.');
      if (errors.length) return res.status(422).send(signupPage(req.user, { name, email }, errors));
      const id = newId('usr');
      const hash = await hashPassword(password);
      const ins = await pool.query(
        "INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, 'participant') ON CONFLICT (email) DO NOTHING RETURNING id",
        [id, name, email, hash],
      );
      if (!ins.rowCount) return res.status(422).send(signupPage(req.user, { name, email }, ['Já existe uma conta com este e-mail.']));
      await createSession(pool, res, id);
      res.redirect(303, '/');
    } catch (err) { next(err); }
  });

  r.get('/login', (req, res) => res.send(loginPage(req.user, { next: req.query.next })));

  r.post('/login', async (req, res, next) => {
    try {
      const email = String(req.body.email || '').trim().toLowerCase();
      const password = String(req.body.password || '');
      const { rows } = await pool.query('SELECT id, role, password_hash FROM users WHERE email = $1', [email]);
      const user = rows[0];
      if (!user || !(await verifyPassword(password, user.password_hash))) {
        return res.status(401).send(loginPage(null, { email, next: req.body.next }, ['E-mail ou senha inválidos.']));
      }
      await createSession(pool, res, user.id);
      res.redirect(303, safeNext(req.body.next) || (user.role === 'organizer' ? '/org' : '/'));
    } catch (err) { next(err); }
  });

  r.post('/logout', async (req, res, next) => {
    try { await destroySession(pool, req, res); res.redirect(303, '/'); } catch (err) { next(err); }
  });

  return r;
}
