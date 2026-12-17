import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brl, parseMoney, parseLocalInput, toIsoOffset } from '../src/html.js';

test('unit: moeda em reais', () => {
  assert.equal(brl(35000), 'R$ 350,00');
  assert.equal(brl(123456), 'R$ 1.234,56');
  assert.equal(brl(0), 'R$ 0,00');
});

test('unit: preço em reais vira centavos', () => {
  assert.equal(parseMoney('100,00'), 10000);
  assert.equal(parseMoney('150'), 15000);
  assert.equal(parseMoney('19.90'), 1990);
  assert.equal(parseMoney('1.500,00'), 150000);
  assert.equal(parseMoney('abc'), null);
});

test('unit: datas no horário de Brasília', () => {
  const d = parseLocalInput('2027-01-20T21:00');
  assert.equal(d.toISOString(), '2027-01-21T00:00:00.000Z');
  assert.equal(toIsoOffset(d), '2027-01-20T21:00:00-03:00');
  assert.equal(parseLocalInput('20/01/2027'), null);
});
