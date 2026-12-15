import test from 'node:test';
import assert from 'node:assert/strict';
import { descreverGradeHoraria, parseHorarioTurma } from '../src/index.ts';

test('parseHorarioTurma: dias, inicio e fim a partir do texto livre', () => {
  assert.deepEqual(parseHorarioTurma('Seg e Qua • 16:00 às 16:45'), [
    { dia_semana: 1, hora_inicio: '16:00', hora_fim: '16:45' },
    { dia_semana: 3, hora_inicio: '16:00', hora_fim: '16:45' },
  ]);
});

test('parseHorarioTurma: aceita acentos, "h" e assume 1 hora sem horario final', () => {
  assert.deepEqual(parseHorarioTurma('Sáb 9h30'), [
    { dia_semana: 6, hora_inicio: '09:30', hora_fim: '10:30' },
  ]);
  assert.deepEqual(parseHorarioTurma('Terça e Quinta 18:00'), [
    { dia_semana: 2, hora_inicio: '18:00', hora_fim: '19:00' },
    { dia_semana: 4, hora_inicio: '18:00', hora_fim: '19:00' },
  ]);
});

test('parseHorarioTurma: rejeita texto sem dia ou sem horario e fim invalido vira +1h', () => {
  assert.equal(parseHorarioTurma('A combinar'), null);
  assert.equal(parseHorarioTurma('Seg'), null);
  assert.equal(parseHorarioTurma('16:00'), null);
  assert.deepEqual(parseHorarioTurma('Seg 16:00 às 15:00'), [
    { dia_semana: 1, hora_inicio: '16:00', hora_fim: '17:00' },
  ]);
  assert.equal(parseHorarioTurma('Seg 23:30'), null);
});

test('descreverGradeHoraria: formata e tem fallback', () => {
  assert.equal(descreverGradeHoraria([]), 'Horário a definir');
  assert.equal(
    descreverGradeHoraria([
      { dia_semana: 1, hora_inicio: '16:00:00' },
      { dia_semana: 3, hora_inicio: '16:00:00' },
    ]),
    'Seg 16:00 • Qua 16:00'
  );
});
