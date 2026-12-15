import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularIdade, ehMaiorDeIdade, parseDataNascimentoBR, resolverPerfilEfetivo } from '../src/index.ts';

test('calcularIdade: considera aniversario ainda nao ocorrido e datas invalidas', () => {
  assert.equal(calcularIdade('2008-06-15', '2026-06-14'), 17);
  assert.equal(calcularIdade('2008-06-15', '2026-06-15'), 18);
  assert.equal(calcularIdade('2030-01-01', '2026-01-01'), null);
  assert.equal(calcularIdade('lixo', '2026-01-01'), null);
});

test('ehMaiorDeIdade: 18 anos completos', () => {
  assert.equal(ehMaiorDeIdade('2008-01-01', '2026-01-01'), true);
  assert.equal(ehMaiorDeIdade('2008-01-02', '2026-01-01'), false);
  assert.equal(ehMaiorDeIdade('invalida'), false);
});

test('resolverPerfilEfetivo: aluna maior de idade vira responsavel; demais perfis intactos', () => {
  const hoje = '2026-06-01';
  const adulta = [{ data_nascimento: '2000-01-01' }];
  const menor = [{ data_nascimento: '2015-01-01' }];
  assert.equal(resolverPerfilEfetivo('aluna', adulta, hoje), 'aluno_responsavel');
  assert.equal(resolverPerfilEfetivo('aluna', menor, hoje), 'aluna');
  assert.equal(resolverPerfilEfetivo('aluna', [...adulta, ...menor], hoje), 'aluna');
  assert.equal(resolverPerfilEfetivo('aluna', [], hoje), 'aluna');
  assert.equal(resolverPerfilEfetivo('admin', adulta, hoje), 'admin');
  assert.equal(resolverPerfilEfetivo('aluno_responsavel', menor, hoje), 'aluno_responsavel');
});

test('parseDataNascimentoBR: valida formato, existencia e data futura', () => {
  assert.deepEqual(parseDataNascimentoBR('15/03/2010', '2026-06-01'), { valido: true, iso: '2010-03-15' });
  assert.deepEqual(parseDataNascimentoBR('15032010', '2026-06-01'), { valido: true, iso: '2010-03-15' });
  assert.equal(parseDataNascimentoBR('31/02/2010', '2026-06-01').valido, false);
  assert.equal(parseDataNascimentoBR('2010-03-15', '2026-06-01').valido, false);
  assert.equal(parseDataNascimentoBR('01/01/2030', '2026-06-01').valido, false);
  assert.equal(parseDataNascimentoBR('01/01/1850', '2026-06-01').valido, false);
});
