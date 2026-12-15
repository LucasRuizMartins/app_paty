import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularCrc16Ccitt, gerarPixBrCode } from '../src/utils/pix.ts';

function parseTlv(payload: string): Map<string, string> {
  const fields = new Map<string, string>();
  let i = 0;
  while (i < payload.length) {
    const id = payload.slice(i, i + 2);
    const lenStr = payload.slice(i + 2, i + 4);
    assert.match(lenStr, /^\d{2}$/, `Tamanho EMV invalido no campo ${id}: "${lenStr}"`);
    const len = Number(lenStr);
    const value = payload.slice(i + 4, i + 4 + len);
    assert.equal(value.length, len, `Comprimento divergente no campo ${id}`);
    fields.set(id, value);
    i += 4 + len;
  }
  return fields;
}

test('calcularCrc16Ccitt: valida vetor padrao CCITT-FALSE ("123456789" -> 29B1)', () => {
  assert.equal(calcularCrc16Ccitt('123456789'), '29B1');
  assert.equal(calcularCrc16Ccitt(''), 'FFFF');
  assert.match(calcularCrc16Ccitt('0002016304'), /^[0-9A-F]{4}$/);
});

test('gerarPixBrCode: estrutura TLV completa e valida conforme EMVCo/BCB', () => {
  const payload = gerarPixBrCode({
    chavePix: 'financeiro@escolaballet.com.br',
    nomeRecebedor: 'Studio Paty Ballet Clássico Ltda',
    cidadeRecebedor: 'São José dos Campos',
    valor: 1234.5,
    txid: 'mens-2026/05#001',
    descricao: 'Mensalidade Maio/2026 - Maria',
  });

  const campos = parseTlv(payload);
  assert.equal(campos.get('00'), '01');
  assert.equal(campos.get('52'), '0000');
  assert.equal(campos.get('53'), '986');
  assert.equal(campos.get('54'), '1234.50');
  assert.equal(campos.get('58'), 'BR');
  assert.equal(campos.get('59'), 'STUDIO PATY BALLET CLASSI'); // max 25 chars sem acento
  assert.equal(campos.get('60'), 'SAO JOSE DOS CA'); // max 15 chars sem acento

  const mai = parseTlv(campos.get('26') ?? '');
  assert.equal(mai.get('00'), 'br.gov.bcb.pix');
  assert.equal(mai.get('01'), 'financeiro@escolaballet.com.br');
  assert.equal(mai.get('02'), 'MENSALIDADE MAIO 2026 MARIA');

  const adf = parseTlv(campos.get('62') ?? '');
  assert.equal(adf.get('05'), 'MENS202605001');

  assert.equal(campos.get('63'), calcularCrc16Ccitt(payload.slice(0, -4)));
});

test('gerarPixBrCode: usa fallbacks quando nome, cidade ou txid estao vazios ou so com simbolos', () => {
  const payload = gerarPixBrCode({
    chavePix: '  +5511999998888  ',
    nomeRecebedor: '   !!!   ',
    cidadeRecebedor: '@@@',
    valor: 0.01,
    txid: '---',
  });

  const campos = parseTlv(payload);
  assert.equal(campos.get('54'), '0.01');
  assert.equal(campos.get('59'), 'ESCOLA');
  assert.equal(campos.get('60'), 'BRASIL');

  const mai = parseTlv(campos.get('26') ?? '');
  assert.equal(mai.get('01'), '+5511999998888');
  assert.equal(mai.has('02'), false);

  const adf = parseTlv(campos.get('62') ?? '');
  assert.equal(adf.get('05'), '***');
});

test('gerarPixBrCode: trunca txid em 25 caracteres alfanumericos', () => {
  const payload = gerarPixBrCode({
    chavePix: '12345678000199',
    nomeRecebedor: 'Escola',
    cidadeRecebedor: 'SP',
    valor: 50,
    txid: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  });

  const campos = parseTlv(payload);
  const adf = parseTlv(campos.get('62') ?? '');
  assert.equal(adf.get('05')?.length, 25);
  assert.equal(adf.get('05'), 'ABCDEFGHIJKLMNOPQRSTUVWXY');
});

test('gerarPixBrCode: rejeita chaves invalidas e valores nao positivos ou nao finitos', () => {
  for (const chavePix of ['', '   ', '\t\n']) {
    assert.throws(
      () =>
        gerarPixBrCode({
          chavePix,
          nomeRecebedor: 'Escola',
          cidadeRecebedor: 'SP',
          valor: 100,
        }),
      /Chave Pix/
    );
  }

  for (const valor of [0, -0.01, -100, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.throws(
      () =>
        gerarPixBrCode({
          chavePix: '12345678000199',
          nomeRecebedor: 'Escola',
          cidadeRecebedor: 'SP',
          valor,
        }),
      /maior que zero/
    );
  }
});

test('gerarPixBrCode: nao emite subcampo 02 vazio (0200) quando descricao contem apenas simbolos', () => {
  const payload = gerarPixBrCode({
    chavePix: '12345678000199',
    nomeRecebedor: 'Escola',
    cidadeRecebedor: 'SP',
    valor: 100,
    descricao: '   !!!@@@---   ',
  });

  const campos = parseTlv(payload);
  const mai = parseTlv(campos.get('26') ?? '');
  assert.equal(mai.has('02'), false);
  assert.equal(payload.includes('0200'), false);
  assert.equal(campos.get('63'), calcularCrc16Ccitt(payload.slice(0, -4)));
});

test('gerarPixBrCode: respeita limite EMVCo de 99 bytes no campo 26 mesmo com chave e descricao longas', () => {
  const chaveLonga = 'financeiro.escola.ballet.classico.sp.2026@dominio-muito-longo.com.br'; // 68 chars
  const payload = gerarPixBrCode({
    chavePix: chaveLonga,
    nomeRecebedor: 'Escola de Ballet',
    cidadeRecebedor: 'Sao Paulo',
    valor: 250,
    descricao: 'Mensalidade Referente Ao Mes De Maio De 2026 Com Desconto',
  });

  const campos = parseTlv(payload);
  const maiRaw = campos.get('26') ?? '';
  assert.ok(maiRaw.length <= 99, `Campo 26 ultrapassou 99 bytes: ${maiRaw.length}`);
  const mai = parseTlv(maiRaw);
  assert.equal(mai.get('01'), chaveLonga);
  assert.equal(campos.get('63'), calcularCrc16Ccitt(payload.slice(0, -4)));
});

test('gerarPixBrCode: rejeita chave Pix acima do limite EMVCo (77 bytes)', () => {
  assert.throws(
    () =>
      gerarPixBrCode({
        chavePix: 'a'.repeat(78),
        nomeRecebedor: 'Escola',
        cidadeRecebedor: 'SP',
        valor: 50,
      }),
    /tamanho maximo/
  );
});
