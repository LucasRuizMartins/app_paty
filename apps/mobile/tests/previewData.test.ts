import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularCrc16Ccitt,
  calcularValorMensalidade,
  gerarCsvFechamentoFinanceiro,
  gerarCsvMedidasPorTurma,
  gerarLinkWhatsAppCobranca,
  gerarPixBrCode,
  formatarDataBR,
  formatarMoedaBRL,
} from '@ballet/shared';
import {
  PREVIEW_ADMIN,
  PREVIEW_ADMIN_CONCILIACAO,
  PREVIEW_ADMIN_DESPESAS,
  PREVIEW_ADMIN_INADIMPLENCIA,
  PREVIEW_ALUNOS,
  PREVIEW_ALUNOS_ESCOLA,
  PREVIEW_AVISOS,
  PREVIEW_CHAT_MENSAGENS,
  PREVIEW_CHAT_SALAS,
  PREVIEW_CONFIG,
  PREVIEW_EVENTOS,
  PREVIEW_EXTRAS,
  PREVIEW_GRADE,
  PREVIEW_MENSALIDADES,
  PREVIEW_USUARIO,
} from '../src/lib/previewData.ts';

test('previewData: usuarios e configuracao da escola possuem campos obrigatorios validos', () => {
  assert.equal(PREVIEW_USUARIO.perfil, 'aluno_responsavel');
  assert.equal(PREVIEW_USUARIO.ativo, true);
  assert.equal(PREVIEW_ADMIN.perfil, 'admin');
  assert.equal(PREVIEW_ADMIN.ativo, true);

  assert.ok(PREVIEW_CONFIG.pix_chave.length > 0);
  assert.ok(PREVIEW_CONFIG.pix_nome_recebedor.length <= 25);
  assert.ok(PREVIEW_CONFIG.pix_cidade_recebedor.length <= 15);

  const pix = gerarPixBrCode({
    chavePix: PREVIEW_CONFIG.pix_chave,
    nomeRecebedor: PREVIEW_CONFIG.pix_nome_recebedor,
    cidadeRecebedor: PREVIEW_CONFIG.pix_cidade_recebedor,
    valor: 220,
    txid: 'PREVIEW01',
  });
  assert.equal(pix.slice(-4), calcularCrc16Ccitt(pix.slice(0, -4)));
});

test('previewData: alunos possuem IDs unicos, vencimentos validos (1..28) e planos coerentes', () => {
  const ids = new Set(PREVIEW_ALUNOS_ESCOLA.map((a) => a.id));
  assert.equal(ids.size, PREVIEW_ALUNOS_ESCOLA.length);

  for (const filho of PREVIEW_ALUNOS) {
    assert.equal(filho.usuario_id, PREVIEW_USUARIO.id);
    assert.ok(ids.has(filho.id));
  }

  for (const aluno of PREVIEW_ALUNOS_ESCOLA) {
    assert.ok(aluno.dia_vencimento >= 1 && aluno.dia_vencimento <= 28);
    assert.ok(aluno.valor_mensalidade_base >= 0);

    const valor = calcularValorMensalidade({
      tipoPlano: aluno.tipo_plano,
      valorBase: aluno.valor_mensalidade_base,
      tipoDesconto: aluno.tipo_desconto,
      valorDesconto: aluno.valor_desconto,
    });

    if (aluno.tipo_plano === 'bolsista_100') {
      assert.equal(valor, 0);
    } else if (aluno.tipo_plano === 'bolsista_parcial') {
      assert.ok(aluno.tipo_desconto !== null && aluno.valor_desconto !== null);
      assert.ok(valor >= 0 && valor <= aluno.valor_mensalidade_base);
    }
  }

  const csvMedidas = gerarCsvMedidasPorTurma(
    PREVIEW_ALUNOS_ESCOLA.map((a) => ({ turma: a.turma_principal ?? 'Geral', aluno: a }))
  );
  assert.ok(csvMedidas.startsWith('\uFEFF'));
  for (const a of PREVIEW_ALUNOS_ESCOLA) {
    assert.ok(csvMedidas.includes(a.nome_completo));
  }
});

test('previewData: mensalidades e cobrancas extras referenciam alunos existentes e geram Pix valido', () => {
  const alunoIds = new Set(PREVIEW_ALUNOS_ESCOLA.map((a) => a.id));

  for (const m of PREVIEW_MENSALIDADES) {
    assert.ok(alunoIds.has(m.aluno_id), `aluno_id inexistente: ${m.aluno_id}`);
    assert.match(m.competencia, /^(0[1-9]|1[0-2])\/\d{4}$/);
    assert.match(m.data_vencimento, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(m.valor_cobrado > 0);

    if (m.status === 'pendente' || m.status === 'vencido') {
      const code = gerarPixBrCode({
        chavePix: PREVIEW_CONFIG.pix_chave,
        nomeRecebedor: PREVIEW_CONFIG.pix_nome_recebedor,
        cidadeRecebedor: PREVIEW_CONFIG.pix_cidade_recebedor,
        valor: m.valor_cobrado,
        txid: m.pix_txid ?? undefined,
      });
      assert.equal(code.slice(-4), calcularCrc16Ccitt(code.slice(0, -4)));
    }
  }

  for (const e of PREVIEW_EXTRAS) {
    assert.ok(alunoIds.has(e.aluno_id), `aluno_id inexistente: ${e.aluno_id}`);
    assert.match(e.data_vencimento, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(e.valor_cobrado > 0);
  }
});

test('previewData: inadimplencia exclui bolsistas 100%, separa ativos/inativos e gera link WhatsApp', () => {
  const bolsistas100Nomes = new Set(
    PREVIEW_ALUNOS_ESCOLA.filter((a) => a.tipo_plano === 'bolsista_100').map((a) => a.nome_completo)
  );

  assert.ok(PREVIEW_ADMIN_INADIMPLENCIA.some((i) => i.alunoStatus === 'ativo'));
  assert.ok(PREVIEW_ADMIN_INADIMPLENCIA.some((i) => i.alunoStatus === 'inativo'));

  for (const item of PREVIEW_ADMIN_INADIMPLENCIA) {
    assert.equal(bolsistas100Nomes.has(item.alunoNome), false);
    assert.ok(item.valor > 0);
    if (item.telefoneWhatsapp) {
      const url = gerarLinkWhatsAppCobranca({
        telefoneWhatsapp: item.telefoneWhatsapp,
        template: PREVIEW_CONFIG.whatsapp_template_cobranca,
        nomeResponsavel: item.responsavelNome,
        nomeAluno: item.alunoNome,
        descricao: item.descricao,
        valorFormatado: formatarMoedaBRL(item.valor),
        vencimentoFormatado: formatarDataBR(item.vencimento),
      });
      assert.ok(url.startsWith('https://wa.me/55'));
    }
  }
});

test('previewData: conciliacao, despesas, grade, eventos, avisos e chat sao consistentes', () => {
  assert.ok(PREVIEW_ADMIN_CONCILIACAO.length > 0);
  assert.ok(PREVIEW_ADMIN_DESPESAS.length > 0);

  const csvFin = gerarCsvFechamentoFinanceiro(
    '05/2026',
    PREVIEW_ADMIN_DESPESAS.map((d) => ({
      data: d.data,
      tipo: 'Saida' as const,
      categoria: d.categoria,
      descricao: d.descricao,
      status: 'pago',
      valor: d.valor,
    }))
  );
  assert.ok(csvFin.startsWith('\uFEFF'));

  for (const [alunoId, horarios] of Object.entries(PREVIEW_GRADE)) {
    assert.ok(PREVIEW_ALUNOS.some((a) => a.id === alunoId));
    for (const h of horarios) {
      assert.ok(h.dia_semana >= 0 && h.dia_semana <= 6);
      assert.ok(h.hora_fim > h.hora_inicio);
    }
  }

  for (const ev of PREVIEW_EVENTOS) {
    assert.ok(new Date(ev.data_fim).getTime() >= new Date(ev.data_inicio).getTime());
  }

  assert.ok(PREVIEW_AVISOS.length > 0);

  const salaGeral = PREVIEW_CHAT_SALAS.find((s) => s.geralPais);
  assert.ok(salaGeral);
  assert.equal(salaGeral.turmaId, null);

  const salaIds = new Set(PREVIEW_CHAT_SALAS.map((s) => s.id));
  for (const msg of PREVIEW_CHAT_MENSAGENS) {
    assert.ok(salaIds.has(msg.salaId), `Mensagem referencia sala inexistente: ${msg.salaId}`);
    assert.ok(!Number.isNaN(new Date(msg.criadoEm).getTime()));
  }
});
