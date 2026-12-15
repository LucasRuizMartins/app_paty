import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  chaveCriptografiaConfigurada,
  criptografarTexto,
  descriptografarTexto,
  gerarBlindIndex,
  gerarTokenConvite,
  hashTokenConvite,
} from '../src/lib/criptografia.ts';

const CHAVE_HEX_1 = crypto.randomBytes(32).toString('hex');
const CHAVE_HEX_2 = crypto.randomBytes(32).toString('hex');
const CHAVE_B64 = crypto.randomBytes(32).toString('base64');

test('criptografia AES-256-GCM: cifra e decifra UTF-8 com IV aleatorio diferente a cada chamada', () => {
  const original = '+55 (11) 98765-4321 — Ana Paula (Mãe da Sofia) 🩰';
  const c1 = criptografarTexto(original, CHAVE_HEX_1);
  const c2 = criptografarTexto(original, CHAVE_HEX_1);

  assert.notEqual(c1, c2, 'IV aleatorio deve produzir ciphertexts distintos');
  assert.ok(c1.startsWith('v1:'));
  assert.equal(c1.includes('98765'), false);
  assert.equal(descriptografarTexto(c1, CHAVE_HEX_1), original);
  assert.equal(descriptografarTexto(c2, CHAVE_HEX_1), original);

  // Tambem aceita chave de 32 bytes em base64
  const c3 = criptografarTexto('dados-sensíveis', CHAVE_B64);
  assert.equal(descriptografarTexto(c3, CHAVE_B64), 'dados-sensíveis');
});

test('criptografia AES-256-GCM: detecta adulteracao de ciphertext, tag, formato ou chave incorreta', () => {
  const cifrado = criptografarTexto('5511999998888', CHAVE_HEX_1);

  // Chave diferente falha na autenticacao GCM
  assert.throws(() => descriptografarTexto(cifrado, CHAVE_HEX_2));

  // Adulteracao no ciphertext falha na autenticacao GCM. Altera o PRIMEIRO caractere (6 bits
  // significativos); o ultimo pode conter bits de padding base64url ignorados (teste intermitente).
  const partes = cifrado.split(':');
  const dados = partes[3];
  const alterado = `${partes[0]}:${partes[1]}:${partes[2]}:${dados[0] === 'A' ? 'B' : 'A'}${dados.slice(1)}`;
  assert.throws(() => descriptografarTexto(alterado, CHAVE_HEX_1));

  // Formato invalido
  assert.throws(() => descriptografarTexto('v0:abc:def:ghi', CHAVE_HEX_1));
  assert.throws(() => descriptografarTexto('texto-puro', CHAVE_HEX_1));

  // Chave invalida ou ausente
  assert.throws(() => criptografarTexto('abc', 'chave-curta'));
});

test('chaveCriptografiaConfigurada: reflete DATA_ENCRYPTION_KEY no ambiente', () => {
  const prev = process.env.DATA_ENCRYPTION_KEY;
  try {
    delete process.env.DATA_ENCRYPTION_KEY;
    assert.equal(chaveCriptografiaConfigurada(), false);

    process.env.DATA_ENCRYPTION_KEY = 'invalida';
    assert.equal(chaveCriptografiaConfigurada(), false);

    process.env.DATA_ENCRYPTION_KEY = CHAVE_HEX_1;
    assert.equal(chaveCriptografiaConfigurada(), true);
  } finally {
    if (prev === undefined) delete process.env.DATA_ENCRYPTION_KEY;
    else process.env.DATA_ENCRYPTION_KEY = prev;
  }
});

test('gerarBlindIndex: deterministico para mesmo valor e isolado por chave HMAC', () => {
  const h1 = gerarBlindIndex('5511987654321', CHAVE_HEX_1);
  const h2 = gerarBlindIndex('  5511987654321  ', CHAVE_HEX_1);
  const h3 = gerarBlindIndex('5511987654322', CHAVE_HEX_1);
  const hOutroKey = gerarBlindIndex('5511987654321', CHAVE_HEX_2);

  assert.match(h1, /^[0-9a-f]{64}$/);
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.notEqual(h1, hOutroKey);
});

test('gerarTokenConvite e hashTokenConvite: geram tokens unicos de 256 bits e SHA-256 consistente', () => {
  const a = gerarTokenConvite();
  const b = gerarTokenConvite();

  assert.notEqual(a.token, b.token);
  assert.notEqual(a.tokenHash, b.tokenHash);
  assert.ok(a.token.length >= 40);
  assert.match(a.tokenHash, /^[0-9a-f]{64}$/);
  assert.equal(hashTokenConvite(a.token), a.tokenHash);
});
