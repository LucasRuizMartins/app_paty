import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gerarPixBrCode,
  calcularCrc16Ccitt,
  gerarLinkWhatsAppCobranca,
  calcularValorMensalidade,
  gerarCsvFechamentoFinanceiro,
  gerarCsvMedidasPorTurma,
  distribuirRifaOrdemAlfabetica,
  gerarNumerosExtrasAprovados,
  resumirRifaPorTurma,
} from '../src/index.ts';

test('Pix BR Code: gera payload valido com valor fixo, txid e CRC16 correto', () => {
  const payload = gerarPixBrCode({
    chavePix: '12345678000199',
    nomeRecebedor: 'Escola de Ballet Clássico',
    cidadeRecebedor: 'São Paulo',
    valor: 185.5,
    txid: 'MENS-2026-05-001',
  });

  assert.ok(payload.startsWith('000201'));
  assert.ok(payload.includes('br.gov.bcb.pix'));
  assert.ok(payload.includes('5303986')); // BRL
  assert.ok(payload.includes('5406185.50')); // Valor fixo 185.50
  assert.ok(payload.includes('5802BR'));
  assert.ok(payload.includes('5925ESCOLA DE BALLET CLASSICO'));
  assert.ok(payload.includes('6009SAO PAULO'));
  assert.ok(payload.includes('MENS202605001'));

  const semCrc = payload.slice(0, -4);
  const crcInformado = payload.slice(-4);
  assert.equal(crcInformado, calcularCrc16Ccitt(semCrc));
});

test('Pix BR Code: rejeita valor zero ou chave vazia', () => {
  assert.throws(() =>
    gerarPixBrCode({
      chavePix: '',
      nomeRecebedor: 'Escola',
      cidadeRecebedor: 'SP',
      valor: 100,
    })
  );
  assert.throws(() =>
    gerarPixBrCode({
      chavePix: 'chave@escola.com',
      nomeRecebedor: 'Escola',
      cidadeRecebedor: 'SP',
      valor: 0,
    })
  );
});

test('Calculo de mensalidade: pagante, bolsista 100% e bolsista parcial (fixo e percentual)', () => {
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'pagante',
      valorBase: 220,
      tipoDesconto: null,
      valorDesconto: null,
    }),
    220
  );

  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'bolsista_100',
      valorBase: 220,
      tipoDesconto: null,
      valorDesconto: null,
    }),
    0
  );

  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'bolsista_parcial',
      valorBase: 220,
      tipoDesconto: 'fixo',
      valorDesconto: 50,
    }),
    170
  );

  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'bolsista_parcial',
      valorBase: 200,
      tipoDesconto: 'percentual',
      valorDesconto: 25,
    }),
    150
  );
});

test('WhatsApp: gera link wa.me com DDI 55 e template interpolado', () => {
  const url = gerarLinkWhatsAppCobranca({
    telefoneWhatsapp: '(11) 98765-4321',
    template: 'Ola {nome_responsavel}, pendencia de {descricao} ({nome_aluno}): {valor} venc. {vencimento}',
    nomeResponsavel: 'Ana',
    nomeAluno: 'Clara',
    descricao: 'Mensalidade 05/2026',
    valorFormatado: 'R$ 180,00',
    vencimentoFormatado: '10/05/2026',
  });

  assert.ok(url.startsWith('https://wa.me/5511987654321?text='));
  assert.ok(decodeURIComponent(url).includes('Ola Ana, pendencia de Mensalidade 05/2026 (Clara): R$ 180,00 venc. 10/05/2026'));
});

test('CSV: exportacao financeira mensal e medidas por turma', () => {
  const csvFin = gerarCsvFechamentoFinanceiro('05/2026', [
    {
      data: '2026-05-10',
      tipo: 'Entrada',
      categoria: 'Mensalidade',
      descricao: 'Mensalidade 05/2026',
      aluno: 'Maria Clara',
      status: 'pago',
      valor: 180,
    },
  ]);
  assert.ok(csvFin.includes('05/2026;10/05/2026;Entrada;Mensalidade;Mensalidade 05/2026;Maria Clara;pago;180,00'));

  const csvMed = gerarCsvMedidasPorTurma([
    {
      turma: 'Baby Class',
      aluno: {
        nome_completo: 'Sofia Lima',
        medida_altura_cm: 112,
        medida_busto_cm: 58,
        medida_cintura_cm: 54,
        medida_quadril_cm: 62,
        tamanho_collant: '6 anos',
        numeracao_sapatilha: '28',
        medidas_atualizadas_em: '2026-05-02T12:00:00Z',
      },
    },
  ]);
  assert.ok(csvMed.includes('Baby Class;Sofia Lima;112;58;54;62;6 anos;28;02/05/2026'));
});

test('Rifas: distribui por ordem alfabetica, resume por turma e gera lote extra aumentando total', () => {
  const dist = distribuirRifaOrdemAlfabetica({
    rifaId: 'rifa-1',
    numerosPorAluno: 10,
    alunosAtivos: [
      { id: 'a2', nome: 'Sofia', turma: 'Baby Class' },
      { id: 'a1', nome: 'Alice Ferreira', turma: 'Ballet Infantil I' },
      { id: 'a3', nome: 'Maria Clara', turma: 'Ballet Infantil I' },
    ],
  });

  assert.equal(dist.numeroInicial, 1);
  assert.equal(dist.numeroFinal, 30);
  assert.equal(dist.bilhetes.length, 30);
  // Ordem alfabetica: Alice (1..10), Maria Clara (11..20), Sofia (21..30)
  assert.equal(dist.bilhetes[0].alunoNome, 'Alice Ferreira');
  assert.equal(dist.bilhetes[9].alunoNome, 'Alice Ferreira');
  assert.equal(dist.bilhetes[10].alunoNome, 'Maria Clara');
  assert.equal(dist.bilhetes[20].alunoNome, 'Sofia');
  assert.equal(dist.bilhetes[29].numero, 30);

  // Marca 3 vendidos em Ballet Infantil I
  dist.bilhetes[0].status = 'vendido';
  dist.bilhetes[1].status = 'vendido';
  dist.bilhetes[10].status = 'vendido';

  const resumo = resumirRifaPorTurma(dist.bilhetes);
  const ballet = resumo.find((r) => r.turmaNome === 'Ballet Infantil I');
  assert.equal(ballet?.totalNumeros, 20);
  assert.equal(ballet?.vendidos, 3);
  assert.equal(ballet?.faltam, 17);

  // Admin aprova +5 numeros extras para Alice
  const extra = gerarNumerosExtrasAprovados({
    rifaId: 'rifa-1',
    numeroFinalAtual: dist.numeroFinal,
    aluno: { id: 'a1', nome: 'Alice Ferreira', turma: 'Ballet Infantil I' },
    quantidade: 5,
  });

  assert.equal(extra.faixaInicio, 31);
  assert.equal(extra.faixaFim, 35);
  assert.equal(extra.novoNumeroFinal, 35);
  assert.equal(extra.novosBilhetes.length, 5);
});
