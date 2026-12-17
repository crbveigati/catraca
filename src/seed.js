import { hashPassword } from './auth.js';

// Seed idempotente: pode rodar a cada subida sem erro nem duplicação.
export const SEED_USERS = [
  { id: 'usr_org_a', name: 'Organizador A', email: 'org.a@catraca.test', role: 'organizer' },
  { id: 'usr_org_b', name: 'Organizador B', email: 'org.b@catraca.test', role: 'organizer' },
  { id: 'usr_participante', name: 'Participante Seed', email: 'participante@catraca.test', role: 'participant' },
];
export const SEED_PASSWORD = 'catraca123';

export async function seed(pool) {
  let created = 0;
  for (const u of SEED_USERS) {
    const hash = await hashPassword(SEED_PASSWORD);
    const r = await pool.query(
      'INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING',
      [u.id, u.name, u.email, hash, u.role],
    );
    created += r.rowCount;
  }
  return created;
}
