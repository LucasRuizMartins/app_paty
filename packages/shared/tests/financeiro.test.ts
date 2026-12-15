import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arredondarMoeda,
  calcularDatasParcelas,
  calcularValorMensalidade,
  extrairExtensaoSegura,
  extrairIniciais,
  formatarDataBR,
  formatarMoedaBRL,
  gerarCsvFechamentoFinanceiro,
  gerarCsvMedidasPorTurma,
  obterDataLocalIso,
  parseMedidaNumerica,
  rotuloTipoEvento,
  selecionarProximaAula,
} from '../src/utils/financeiro.ts';

test('calcularValorMensalidade: cobre bordas de planos, descontos nulos, clamp em zero e arredondamento', () => {
  // Pagante ignora campos de desconto
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'pagante',
      valorBase: 220.456,
      tipoDesconto: 'fixo',
      valorDesconto: 100,
    }),
    220.46
  );

  // Bolsista 100% sempre zero
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'bolsista_100',
      valorBase: 500,
      tipoDesconto: 'percentual',
      valorDesconto: 10,
    }),
    0
  );

  // Desconto fixo maior que base nao fica negativo
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'bolsista_parcial',
      valorBase: 150,
      tipoDesconto: 'fixo',
      valorDesconto: 300,
    }),
    0
  );

  // Desconto percentual 100% e dizima periodica
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'bolsista_parcial',
      valorBase: 200,
      tipoDesconto: 'percentual',
      valorDesconto: 100,
    }),
    0
  );
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'bolsista_parcial',
      valorBase: 100,
      tipoDesconto: 'percentual',
      valorDesconto: 33.33,
    }),
    66.67
  );

  // Bolsista parcial com desconto nulo volta ao valor base
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'bolsista_parcial',
      valorBase: 210,
      tipoDesconto: null,
      valorDesconto: null,
    }),
    210
  );
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'bolsista_parcial',
      valorBase: 210,
      tipoDesconto: 'fixo',
      valorDesconto: null,
    }),
    210
  );

  // Valor base negativo faz clamp em zero
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'pagante',
      valorBase: -50,
      tipoDesconto: null,
      valorDesconto: null,
    }),
    0
  );
});

test('formatarMoedaBRL: formata zero, centavos, milhares e negativos em pt-BR', () => {
  const norm = (s: string) => s.replace(/\u00A0/g, ' ');
  assert.equal(norm(formatarMoedaBRL(0)), 'R$ 0,00');
  assert.equal(norm(formatarMoedaBRL(185.5)), 'R$ 185,50');
  assert.equal(norm(formatarMoedaBRL(12345.67)), 'R$ 12.345,67');
  assert.equal(norm(formatarMoedaBRL(-42.1)), '-R$ 42,10');
});

test('formatarDataBR: converte ISO date e ISO timestamp e preserva strings invalidas', () => {
  assert.equal(formatarDataBR('2026-05-10'), '10/05/2026');
  assert.equal(formatarDataBR('2026-12-31T23:59:59.000Z'), '31/12/2026');
  assert.equal(formatarDataBR('05/2026'), '05/2026');
  assert.equal(formatarDataBR(''), '');
});

test('gerarCsvFechamentoFinanceiro: inclui BOM UTF-8, CRLF, escape CSV e valores opcionais', () => {
  const csvVazio = gerarCsvFechamentoFinanceiro('05/2026', []);
  assert.ok(csvVazio.startsWith('\uFEFF'));
  assert.equal(
    csvVazio,
    '\uFEFFCompetencia;Data;Tipo;Categoria;Descricao;Aluno;Status;Valor (R$)'
  );

  const csv = gerarCsvFechamentoFinanceiro('05/2026', [
    {
      data: '2026-05-05',
      tipo: 'Saida',
      categoria: 'costureira_figurinos',
      descricao: 'Tecido; "Tule Rosa"\nLote 1',
      status: 'pago',
      valor: 840.5,
    },
    {
      data: '2026-05-10',
      tipo: 'Inadimplencia',
      categoria: 'Mensalidade',
      descricao: 'Mensalidade 05/2026',
      aluno: 'Sofia',
      status: 'vencido',
      valor: 160,
    },
  ]);

  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('\r\n'));
  assert.ok(
    csv.includes(
      '05/2026;05/05/2026;Saida;costureira_figurinos;"Tecido; ""Tule Rosa""\nLote 1";;pago;840,50'
    )
  );
  assert.ok(
    csv.includes('05/2026;10/05/2026;Inadimplencia;Mensalidade;Mensalidade 05/2026;Sofia;vencido;160,00')
  );
});

test('gerarCsvMedidasPorTurma: trata campos nulos, data ausente e escape de separadores', () => {
  const csv = gerarCsvMedidasPorTurma([
    {
      turma: 'Ballet; Infantil "A"',
      aluno: {
        nome_completo: 'Laura Beatriz',
        medida_altura_cm: null,
        medida_busto_cm: null,
        medida_cintura_cm: null,
        medida_quadril_cm: null,
        tamanho_collant: null,
        numeracao_sapatilha: null,
        medidas_atualizadas_em: null,
      },
    },
  ]);

  const linhas = csv.replace(/^\uFEFF/, '').split('\r\n');
  assert.equal(linhas.length, 2);
  assert.equal(
    linhas[0],
    'Turma;Aluno;Altura (cm);Busto (cm);Cintura (cm);Quadril (cm);Collant;Sapatilha;Ultima Atualizacao'
  );
  assert.equal(
    linhas[1],
    '"Ballet; Infantil ""A""";Laura Beatriz;;;;;;;Nunca atualizado'
  );
});

test('calcularValorMensalidade: desconto negativo ou percentual > 100 nunca aumenta o valor base', () => {
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'bolsista_parcial',
      valorBase: 200,
      tipoDesconto: 'fixo',
      valorDesconto: -50,
    }),
    200
  );
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'bolsista_parcial',
      valorBase: 200,
      tipoDesconto: 'percentual',
      valorDesconto: -25,
    }),
    200
  );
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'bolsista_parcial',
      valorBase: 200,
      tipoDesconto: 'percentual',
      valorDesconto: 150,
    }),
    0
  );
  assert.equal(
    calcularValorMensalidade({
      tipoPlano: 'pagante',
      valorBase: Number.NaN,
      tipoDesconto: null,
      valorDesconto: null,
    }),
    0
  );
});

test('arredondarMoeda e obterDataLocalIso: evita -0, erro de float e deslocamento UTC', () => {
  assert.equal(arredondarMoeda(0.1 + 0.2), 0.3);
  assert.equal(Object.is(arredondarMoeda(-0), 0), true);
  assert.equal(arredondarMoeda(Number.NaN), 0);

  const dataLocal = new Date(2026, 4, 15, 23, 30, 0); // 15/05/2026 23:30 local
  assert.equal(obterDataLocalIso(dataLocal), '2026-05-15');
});

test('calcularDatasParcelas: nao pula fevereiro no dia 31 e trata ano bissexto e virada de ano', () => {
  assert.deepEqual(calcularDatasParcelas('2026-01-31', 4), [
    '2026-01-31',
    '2026-02-28',
    '2026-03-31',
    '2026-04-30',
  ]);
  assert.deepEqual(calcularDatasParcelas('2028-01-31', 2), ['2028-01-31', '2028-02-29']);
  assert.deepEqual(calcularDatasParcelas('2026-11-15', 3), [
    '2026-11-15',
    '2026-12-15',
    '2027-01-15',
  ]);

  assert.throws(() => calcularDatasParcelas('2026-02-30', 2));
  assert.throws(() => calcularDatasParcelas('31/01/2026', 2));
  assert.throws(() => calcularDatasParcelas('2026-05-10', 0));
});

test('extrairIniciais: seguro contra null, vazio e espacos em branco', () => {
  assert.equal(extrairIniciais('Maria Clara'), 'MC');
  assert.equal(extrairIniciais('Sofia'), 'SO');
  assert.equal(extrairIniciais('   ', 'EB'), 'EB');
  assert.equal(extrairIniciais('', '?'), '?');
  assert.equal(extrairIniciais(null, 'EB'), 'EB');
});

test('parseMedidaNumerica: valida decimais com virgula/ponto e rejeita texto invalido', () => {
  assert.deepEqual(parseMedidaNumerica(''), { valido: true, numero: null });
  assert.deepEqual(parseMedidaNumerica('   '), { valido: true, numero: null });
  assert.deepEqual(parseMedidaNumerica('132,5'), { valido: true, numero: 132.5 });
  assert.deepEqual(parseMedidaNumerica('64.2'), { valido: true, numero: 64.2 });
  assert.deepEqual(parseMedidaNumerica('132 cm'), { valido: false, numero: null });
  assert.deepEqual(parseMedidaNumerica('abc'), { valido: false, numero: null });
  assert.deepEqual(parseMedidaNumerica('-10'), { valido: false, numero: null });
  assert.deepEqual(parseMedidaNumerica('0'), { valido: false, numero: null });
  assert.deepEqual(parseMedidaNumerica('500'), { valido: false, numero: null });
});

test('selecionarProximaAula: retorna a proxima aula considerando dia e horario atuais', () => {
  const grade = [
    { id: 'seg', dia_semana: 1, hora_inicio: '16:00:00' },
    { id: 'qua', dia_semana: 3, hora_inicio: '16:00:00' },
  ];

  // Terca-feira 10:00 -> proxima aula deve ser Quarta
  const terca = new Date(2026, 4, 12, 10, 0, 0); // 12/05/2026 = Terca (dia 2)
  assert.equal(selecionarProximaAula(grade, terca)?.id, 'qua');

  // Quarta-feira 15:30 -> proxima aula ainda e Quarta
  const quartaAntes = new Date(2026, 4, 13, 15, 30, 0);
  assert.equal(selecionarProximaAula(grade, quartaAntes)?.id, 'qua');

  // Quarta-feira 17:00 -> ja passou, proxima aula e Segunda
  const quartaDepois = new Date(2026, 4, 13, 17, 0, 0);
  assert.equal(selecionarProximaAula(grade, quartaDepois)?.id, 'seg');

  assert.equal(selecionarProximaAula([], terca), null);
});

test('rotuloTipoEvento e extrairExtensaoSegura: cobrem todos os tipos e nomes de arquivo sem ponto', () => {
  assert.equal(rotuloTipoEvento('ensaio_extra'), 'Ensaio Extra');
  assert.equal(rotuloTipoEvento('passagem_palco'), 'Passagem de Palco');
  assert.equal(rotuloTipoEvento('recesso_feriado'), 'Recesso / Feriado');
  assert.equal(rotuloTipoEvento('apresentacao'), 'Apresentação');

  assert.equal(extrairExtensaoSegura('comprovante.PDF'), 'pdf');
  assert.equal(extrairExtensaoSegura('comprovante_sem_extensao'), 'jpg');
  assert.equal(extrairExtensaoSegura('.env'), 'jpg');
  assert.equal(extrairExtensaoSegura('foto.final.png'), 'png');
  assert.equal(extrairExtensaoSegura(null, 'pdf'), 'pdf');
});

test('CSV: neutraliza formula injection em textos e preserva valores negativos', () => {
  const csv = gerarCsvFechamentoFinanceiro('05/2026', [
    {
      data: '2026-05-10',
      tipo: 'Saida',
      categoria: 'Outros',
      descricao: '=HYPERLINK("http://x")',
      aluno: '@cmd',
      status: 'Pago',
      valor: -10,
    },
  ]);
  assert.ok(csv.includes(`"'=HYPERLINK(""http://x"")"`));
  assert.ok(csv.includes(";'@cmd;"));
  assert.ok(csv.endsWith(';-10,00'));
});
