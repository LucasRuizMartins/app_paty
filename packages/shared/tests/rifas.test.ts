import test from 'node:test';
import assert from 'node:assert/strict';
import {
  distribuirRifaOrdemAlfabetica,
  gerarNumerosExtrasAprovados,
  resumirRifaPorTurma,
} from '../src/utils/rifas.ts';

test('distribuirRifaOrdemAlfabetica: ordena em pt-BR com acentos, respeita numeroInicial e trata lista vazia', () => {
  const res = distribuirRifaOrdemAlfabetica({
    rifaId: 'rifa-1',
    alunosAtivos: [
      { id: '3', nome: 'Zoe', turma: 'Baby Class' },
      { id: '1', nome: 'Ágata', turma: 'Ballet Infantil I' },
      { id: '2', nome: 'Ana', turma: 'Baby Class' },
    ],
    numerosPorAluno: 2,
    numeroInicial: 100,
  });

  assert.equal(res.numeroInicial, 100);
  assert.equal(res.numeroFinal, 105);
  assert.equal(res.bilhetes.length, 6);
  assert.deepEqual(
    res.bilhetes.map((b) => [b.numero, b.alunoNome]),
    [
      [100, 'Ágata'],
      [101, 'Ágata'],
      [102, 'Ana'],
      [103, 'Ana'],
      [104, 'Zoe'],
      [105, 'Zoe'],
    ]
  );

  const vazio = distribuirRifaOrdemAlfabetica({
    rifaId: 'rifa-vazia',
    alunosAtivos: [],
    numerosPorAluno: 5,
  });
  assert.equal(vazio.bilhetes.length, 0);
  assert.equal(vazio.numeroFinal, 0);

  assert.throws(() =>
    distribuirRifaOrdemAlfabetica({
      rifaId: 'rifa-erro',
      alunosAtivos: [{ id: '1', nome: 'Ana', turma: 'Baby' }],
      numerosPorAluno: 0,
    })
  );
  assert.throws(() =>
    distribuirRifaOrdemAlfabetica({
      rifaId: 'rifa-erro',
      alunosAtivos: [{ id: '1', nome: 'Ana', turma: 'Baby' }],
      numerosPorAluno: 2.5,
    })
  );
});

test('gerarNumerosExtrasAprovados e resumirRifaPorTurma: calcula faixas extras e percentuais por turma', () => {
  const { bilhetes, numeroFinal } = distribuirRifaOrdemAlfabetica({
    rifaId: 'rifa-2',
    alunosAtivos: [
      { id: 'a1', nome: 'Beatriz', turma: 'Turma B' },
      { id: 'a2', nome: 'Amanda', turma: 'Turma A' },
    ],
    numerosPorAluno: 2,
  });

  bilhetes[0].status = 'vendido';
  bilhetes[1].status = 'vendido';

  const extras = gerarNumerosExtrasAprovados({
    rifaId: 'rifa-2',
    numeroFinalAtual: numeroFinal,
    aluno: { id: 'a2', nome: 'Amanda', turma: 'Turma A' },
    quantidade: 3,
  });

  assert.equal(extras.faixaInicio, 5);
  assert.equal(extras.faixaFim, 7);
  assert.equal(extras.novoNumeroFinal, 7);
  assert.equal(extras.novosBilhetes.length, 3);

  const resumo = resumirRifaPorTurma([...bilhetes, ...extras.novosBilhetes]);
  assert.deepEqual(resumo, [
    { turmaNome: 'Turma A', totalNumeros: 5, vendidos: 2, faltam: 3, percentualVendido: 40 },
    { turmaNome: 'Turma B', totalNumeros: 2, vendidos: 0, faltam: 2, percentualVendido: 0 },
  ]);

  assert.throws(() =>
    gerarNumerosExtrasAprovados({
      rifaId: 'rifa-2',
      numeroFinalAtual: 7,
      aluno: { id: 'a2', nome: 'Amanda', turma: 'Turma A' },
      quantidade: 0,
    })
  );
});
