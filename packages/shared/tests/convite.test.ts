import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gerarLinkWhatsAppConvite,
  mascararTelefoneWhatsapp,
  montarUrlConvite,
  normalizarUsername,
  validarSenhaForte,
  validarUsername,
} from '../src/utils/convite.ts';

test('validarUsername: aceita formatos validos, normaliza minusculas e rejeita reservados/invalidos', () => {
  assert.equal(normalizarUsername('  Ana.Paula_01  '), 'ana.paula_01');

  const ok = validarUsername('Ana.Paula_01');
  assert.equal(ok.valido, true);
  assert.equal(ok.normalizado, 'ana.paula_01');

  for (const invalido of [
    'ab',
    'a'.repeat(31),
    '.ana',
    'ana.',
    '_ana',
    'ana_',
    'ana..paula',
    'ana paula',
    'ana@paula',
    'aná.paula',
    'admin',
    'Suporte',
  ]) {
    const res = validarUsername(invalido);
    assert.equal(res.valido, false, `Username "${invalido}" deveria ser rejeitado`);
    assert.ok(res.erro);
  }
});

test('validarSenhaForte: exige minimo 8 caracteres com letra e numero', () => {
  assert.equal(validarSenhaForte('Ballet2026').valida, true);
  assert.equal(validarSenhaForte('abc12345').valida, true);

  assert.equal(validarSenhaForte('abc1234').valida, false); // 7 chars
  assert.equal(validarSenhaForte('somenteletras').valida, false);
  assert.equal(validarSenhaForte('123456789').valida, false);
});

test('mascararTelefoneWhatsapp: preserva DDD e ultimos 4 digitos escondendo o miolo', () => {
  assert.equal(mascararTelefoneWhatsapp('(11) 98765-4321'), '(11) •••••-4321');
  assert.equal(mascararTelefoneWhatsapp('+55 (21) 3333-4444'), '(21) ••••-4444');
  assert.equal(mascararTelefoneWhatsapp(''), '');
});

test('montarUrlConvite e gerarLinkWhatsAppConvite: montam URLs validas com token escapado e DDI 55', () => {
  const link = montarUrlConvite('https://ballet.vercel.app///', 'tok_abc-123');
  assert.equal(link, 'https://ballet.vercel.app/convite/tok_abc-123');

  assert.throws(() => montarUrlConvite('', 'abc'));
  assert.throws(() => montarUrlConvite('https://ballet.vercel.app', '   '));

  const wa = gerarLinkWhatsAppConvite({
    telefoneWhatsapp: '(011) 98765-4321',
    nomeEscola: 'Studio Paty Ballet',
    nomeResponsavel: 'Ana Paula',
    linkConvite: link,
    expiracaoHoras: 48,
  });

  assert.ok(wa.startsWith('https://wa.me/5511987654321?text='));
  const texto = new URL(wa).searchParams.get('text') ?? '';
  assert.ok(texto.includes('Olá Ana Paula!'));
  assert.ok(texto.includes('Studio Paty Ballet'));
  assert.ok(texto.includes(link));
  assert.ok(texto.includes('48 horas'));

  assert.throws(() =>
    gerarLinkWhatsAppConvite({
      telefoneWhatsapp: '---',
      nomeEscola: 'Escola',
      linkConvite: link,
    })
  );
});
