import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gerarLinkWhatsAppCobranca,
  montarMensagemWhatsApp,
  normalizarTelefoneBrasil,
} from '../src/utils/whatsapp.ts';

test('normalizarTelefoneBrasil: formata celulares, fixos, mascaras e DDI 55 corretamente', () => {
  assert.equal(normalizarTelefoneBrasil('(11) 98765-4321'), '5511987654321');
  assert.equal(normalizarTelefoneBrasil('+55 (11) 98765-4321'), '5511987654321');
  assert.equal(normalizarTelefoneBrasil('551133334444'), '551133334444');
  assert.equal(normalizarTelefoneBrasil('1133334444'), '551133334444');
  // DDD 55 (Rio Grande do Sul) com 11 digitos locais ainda precisa receber DDI 55
  assert.equal(normalizarTelefoneBrasil('(55) 99999-8888'), '5555999998888');
  assert.equal(normalizarTelefoneBrasil(''), '');
  assert.equal(normalizarTelefoneBrasil('() ---   '), '');
});

test('montarMensagemWhatsApp: interpola todas as variaveis inclusive repetidas', () => {
  const msg = montarMensagemWhatsApp({
    template:
      'Olá {nome_responsavel}! {nome_aluno} possui {descricao} ({valor}) vencendo em {vencimento}. Aluno: {nome_aluno}.',
    nomeResponsavel: 'Ana Paula',
    nomeAluno: 'Maria Clara',
    descricao: 'Figurino Festival (1/2)',
    valorFormatado: 'R$ 145,00',
    vencimentoFormatado: '20/05/2026',
  });

  assert.equal(
    msg,
    'Olá Ana Paula! Maria Clara possui Figurino Festival (1/2) (R$ 145,00) vencendo em 20/05/2026. Aluno: Maria Clara.'
  );
});

test('montarMensagemWhatsApp: preserva texto sem placeholders e quebras de linha', () => {
  const msg = montarMensagemWhatsApp({
    template: 'Lembrete da escola.\nFavor verificar o aplicativo.',
    nomeResponsavel: 'Ana',
    nomeAluno: 'Sofia',
    descricao: 'Mensalidade',
    valorFormatado: 'R$ 200,00',
    vencimentoFormatado: '10/05/2026',
  });

  assert.equal(msg, 'Lembrete da escola.\nFavor verificar o aplicativo.');
});

test('gerarLinkWhatsAppCobranca: codifica caracteres especiais na query string', () => {
  const url = gerarLinkWhatsAppCobranca({
    telefoneWhatsapp: '+55 (21) 99876-5432',
    template: 'Olá {nome_responsavel}!\nValor: {valor} & venc.: {vencimento}?',
    nomeResponsavel: 'José & Maria',
    nomeAluno: 'Clara',
    descricao: 'Taxa 100%',
    valorFormatado: 'R$ 180,00',
    vencimentoFormatado: '10/05/2026',
  });

  assert.ok(url.startsWith('https://wa.me/5521998765432?text='));
  const parsed = new URL(url);
  assert.equal(parsed.hostname, 'wa.me');
  assert.equal(parsed.pathname, '/5521998765432');
  assert.equal(
    parsed.searchParams.get('text'),
    'Olá José & Maria!\nValor: R$ 180,00 & venc.: 10/05/2026?'
  );
});

test('gerarLinkWhatsAppCobranca: lanca erro quando telefone nao contem digitos', () => {
  for (const telefoneWhatsapp of ['', '   ', '( ) -']) {
    assert.throws(
      () =>
        gerarLinkWhatsAppCobranca({
          telefoneWhatsapp,
          template: 'Oi {nome_responsavel}',
          nomeResponsavel: 'Ana',
          nomeAluno: 'Clara',
          descricao: 'Mensalidade',
          valorFormatado: 'R$ 100,00',
          vencimentoFormatado: '10/05/2026',
        }),
      /Telefone WhatsApp/
    );
  }
});

test('normalizarTelefoneBrasil: remove zeros iniciais de DDD e prefixo internacional 0055', () => {
  assert.equal(normalizarTelefoneBrasil('011987654321'), '5511987654321');
  assert.equal(normalizarTelefoneBrasil('(011) 98765-4321'), '5511987654321');
  assert.equal(normalizarTelefoneBrasil('005511987654321'), '5511987654321');
  assert.equal(normalizarTelefoneBrasil('+55 (011) 98765-4321'), '5511987654321');
  assert.equal(normalizarTelefoneBrasil('0000'), '');
});
