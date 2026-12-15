import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_SHADOW, COLORS } from '../src/theme/colors.ts';

test('theme/colors: todos os tokens COLORS sao codigos hexadecimais validos (#RRGGBB)', () => {
  const entries = Object.entries(COLORS);
  assert.ok(entries.length > 10);

  for (const [nome, valor] of entries) {
    assert.match(valor, /^#[0-9A-Fa-f]{6}$/, `Token ${nome} possui cor invalida: ${valor}`);
  }
});

test('theme/colors: CARD_SHADOW define propriedades de sombra validas para iOS e Android', () => {
  assert.match(CARD_SHADOW.shadowColor, /^#[0-9A-Fa-f]{6}$/);
  assert.equal(typeof CARD_SHADOW.shadowOffset.width, 'number');
  assert.equal(typeof CARD_SHADOW.shadowOffset.height, 'number');
  assert.ok(CARD_SHADOW.shadowOpacity >= 0 && CARD_SHADOW.shadowOpacity <= 1);
  assert.ok(CARD_SHADOW.shadowRadius >= 0);
  assert.ok(CARD_SHADOW.elevation >= 0);
});
