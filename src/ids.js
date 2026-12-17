import { randomBytes, randomInt } from 'node:crypto';

const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
export function newId(prefix) {
  let s = '';
  for (const b of randomBytes(10)) s += ID_ALPHABET[b % 32];
  return prefix + '_' + s;
}

// Código de ingresso: 8 caracteres, sem caracteres ambíguos (0/O, 1/I).
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newTicketCode() {
  let s = '';
  for (let i = 0; i < 8; i++) s += CODE_ALPHABET[randomInt(32)];
  return s;
}
