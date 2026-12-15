import { useCallback, useState } from 'react';
import {
  calcularValorMensalidade,
  descreverGradeHoraria,
  formatarMoedaBRL,
  obterDataLocalIso,
  parseHorarioTurma,
  type TipoDesconto,
  type TipoPlanoAluno,
} from '@ballet/shared';
import { gerarId } from '@/lib/ids';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  PREVIEW_ALUNAS_SEM_TURMA,
  PREVIEW_TURMAS_RESUMO,
  type AdminTurmaAlunaStatus,
  type AdminTurmaResumo,
} from '@/lib/previewData';
import { COLORS } from '@/theme/colors';

export type Resultado<T extends object = object> = ({ ok: true } & T) | { ok: false; erro: string };

const CORES_AVATAR = ['#8A1538', '#0F766E', '#B45309', '#6D28D9', '#0369A1', '#BE185D'];
const ERRO_HORARIO =
  'Horário inválido. Informe dias e horário, ex.: "Seg e Qua • 16:00 às 16:45".';

export function montarDescontoLabel(
  tipoPlano: TipoPlanoAluno,
  tipoDesconto: TipoDesconto | null,
  valorDesconto: number | null
): string | undefined {
  if (tipoPlano === 'bolsista_100') return 'Bolsa 100%';
  if (tipoPlano === 'bolsista_parcial' && valorDesconto && valorDesconto > 0) {
    return tipoDesconto === 'percentual'
      ? `Bolsa ${valorDesconto}%`
      : `Desc. ${formatarMoedaBRL(valorDesconto)}`;
  }
  return undefined;
}

type PlanoParams = {
  tipoPlano: TipoPlanoAluno;
  tipoDesconto: TipoDesconto | null;
  valorDesconto: number | null;
};

/** Aplica plano/desconto e recalcula o valor do mes (compartilhado por vincular e editar). */
function aplicarPlano(
  base: AdminTurmaAlunaStatus,
  plano: PlanoParams,
  valorFinal: number
): AdminTurmaAlunaStatus {
  return {
    ...base,
    tipoPlano: plano.tipoPlano,
    tipoDesconto: plano.tipoDesconto,
    valorDesconto: plano.valorDesconto,
    descontoLabel: montarDescontoLabel(plano.tipoPlano, plano.tipoDesconto, plano.valorDesconto),
    statusMesAtual:
      plano.tipoPlano === 'bolsista_100'
        ? 'isento'
        : base.statusMesAtual === 'isento'
          ? 'pendente'
          : base.statusMesAtual,
    valorMesAtual: valorFinal,
  };
}

function valorDaTurma(turma: AdminTurmaResumo | null, plano: PlanoParams): number {
  return turma
    ? calcularValorMensalidade({
        tipoPlano: plano.tipoPlano,
        valorBase: turma.valorMensalidade,
        tipoDesconto: plano.tipoDesconto,
        valorDesconto: plano.valorDesconto,
      })
    : 0;
}

type AlunoRow = {
  id: string;
  usuario_id: string | null;
  nome_completo: string;
  data_nascimento: string;
  foto_url?: string | null;
  status: 'ativo' | 'inativo';
  tipo_plano: TipoPlanoAluno;
  tipo_desconto: TipoDesconto | null;
  valor_desconto: number | null;
  valor_mensalidade_base: number | null;
  autorizacao_imagem_ativa: boolean;
  medida_altura_cm: number | null;
  medida_busto_cm: number | null;
  medida_cintura_cm: number | null;
  medida_quadril_cm: number | null;
  tamanho_collant: string | null;
  numeracao_sapatilha: string | null;
  medidas_atualizadas_em: string | null;
  usuarios?: { nome_completo?: string; telefone_whatsapp?: string | null } | null;
};

type MensalidadeRow = {
  aluno_id: string;
  status: string;
  valor_cobrado: number;
  data_vencimento: string;
};

function mapearAluna(
  a: AlunoRow,
  mens: MensalidadeRow | undefined,
  valorTurma: number
): AdminTurmaAlunaStatus {
  const plano: PlanoParams = {
    tipoPlano: a.tipo_plano,
    tipoDesconto: a.tipo_desconto,
    valorDesconto: a.valor_desconto,
  };
  const telefone = a.usuarios?.telefone_whatsapp ?? null;
  return {
    id: a.id,
    nome: a.nome_completo,
    fotoUrl: a.foto_url ?? null,
    corAvatar: COLORS.primary,
    statusAluno: a.status,
    autorizacaoImagem: a.autorizacao_imagem_ativa,
    ...plano,
    descontoLabel: montarDescontoLabel(plano.tipoPlano, plano.tipoDesconto, plano.valorDesconto),
    statusMesAtual:
      a.tipo_plano === 'bolsista_100'
        ? 'isento'
        : ((mens?.status as AdminTurmaAlunaStatus['statusMesAtual']) ?? 'pendente'),
    valorMesAtual: mens
      ? Number(mens.valor_cobrado)
      : calcularValorMensalidade({
          ...plano,
          valorBase: Number(a.valor_mensalidade_base) || valorTurma,
        }),
    vencimentoMesAtual: mens?.data_vencimento,
    responsavelNome:
      a.usuarios?.nome_completo ??
      (a.usuario_id ? 'Responsável' : 'Aguardando convite do responsável'),
    // O telefone legivel e mascarado desde a 0008 ("(11) •••••-4321"): nao serve para discar.
    telefoneWhatsapp: telefone && !telefone.includes('•') ? telefone : null,
    medidaAlturaCm: a.medida_altura_cm,
    medidaBustoCm: a.medida_busto_cm,
    medidaCinturaCm: a.medida_cintura_cm,
    medidaQuadrilCm: a.medida_quadril_cm,
    tamanhoCollant: a.tamanho_collant,
    numeracaoSapatilha: a.numeracao_sapatilha,
    medidasAtualizadasEm: a.medidas_atualizadas_em,
    dataNascimento: a.data_nascimento,
  };
}

/**
 * Estado e acoes de turmas, matriculas e alunas do Admin. Com Supabase configurado, le do
 * banco e GRAVA ANTES de atualizar o estado local (sem "sucesso" falso); em
 * pre-visualizacao, opera somente em memoria.
 */
export function useTurmasAdminState() {
  const [turmasAdmin, setTurmasAdmin] = useState<AdminTurmaResumo[]>(
    isSupabaseConfigured ? [] : PREVIEW_TURMAS_RESUMO
  );
  const [alunasSemTurma, setAlunasSemTurma] = useState<AdminTurmaAlunaStatus[]>(
    isSupabaseConfigured ? [] : PREVIEW_ALUNAS_SEM_TURMA
  );

  /** Recarrega turmas, grade, matriculas ativas, alunas e mensalidades do mes. */
  const carregarTurmasAdmin = useCallback(async (): Promise<Resultado> => {
    if (!isSupabaseConfigured) return { ok: true };
    const hoje = new Date();
    const competencia = `${String(hoje.getMonth() + 1).padStart(2, '0')}/${hoje.getFullYear()}`;

    const [turmasRes, gradeRes, matRes, alunosRes, mensRes] = await Promise.all([
      supabase
        .from('turmas')
        .select('id, nome, valor_mensalidade_padrao')
        .eq('ativa', true)
        .order('nome'),
      supabase.from('grade_horaria').select('turma_id, dia_semana, hora_inicio, hora_fim, sala'),
      supabase.from('matriculas_turma').select('turma_id, aluno_id').eq('ativa', true),
      supabase
        .from('alunos')
        .select('*, usuarios(nome_completo, telefone_whatsapp)')
        .order('nome_completo'),
      supabase
        .from('mensalidades')
        .select('aluno_id, status, valor_cobrado, data_vencimento')
        .eq('competencia', competencia),
    ]);

    const falha = [turmasRes, gradeRes, matRes, alunosRes, mensRes].find((r) => r.error);
    if (falha?.error) return { ok: false, erro: falha.error.message };

    const mensPorAluno = new Map(
      ((mensRes.data ?? []) as MensalidadeRow[]).map((m) => [m.aluno_id, m])
    );
    const alunos = (alunosRes.data ?? []) as unknown as AlunoRow[];
    const alunoPorId = new Map(alunos.map((a) => [a.id, a]));
    const idsComTurma = new Set<string>();

    const lista: AdminTurmaResumo[] = (turmasRes.data ?? []).map((t) => {
      const grades = (gradeRes.data ?? []).filter((g) => g.turma_id === t.id);
      const valorTurma = Number(t.valor_mensalidade_padrao ?? 0);
      const alunas = (matRes.data ?? [])
        .filter((m) => m.turma_id === t.id)
        .map((m) => alunoPorId.get(m.aluno_id))
        .filter((a): a is AlunoRow => Boolean(a && a.status === 'ativo'))
        .map((a) => {
          idsComTurma.add(a.id);
          return mapearAluna(a, mensPorAluno.get(a.id), valorTurma);
        });
      return {
        id: t.id,
        nome: t.nome,
        horario: descreverGradeHoraria(grades),
        sala: grades[0]?.sala ?? 'Sala Principal',
        valorMensalidade: valorTurma,
        alunas,
      };
    });

    setTurmasAdmin(lista);
    setAlunasSemTurma(
      alunos
        .filter((a) => !idsComTurma.has(a.id))
        .map((a) => mapearAluna(a, mensPorAluno.get(a.id), 0))
    );
    return { ok: true };
  }, []);

  function localizarAluna(alunoId: string): AdminTurmaAlunaStatus | null {
    return (
      alunasSemTurma.find((a) => a.id === alunoId) ??
      turmasAdmin.flatMap((t) => t.alunas).find((a) => a.id === alunoId) ??
      null
    );
  }

  /** Move/atualiza a aluna no estado local (turma destino ou "sem turma"). */
  function aplicarAlunaNoEstado(
    atualizada: AdminTurmaAlunaStatus,
    turmaDestinoId: string | null,
    removerDeOutrasTurmas: boolean
  ) {
    setAlunasSemTurma((prev) => {
      const semEla = prev.filter((a) => a.id !== atualizada.id);
      return turmaDestinoId ? semEla : [...semEla, atualizada];
    });
    setTurmasAdmin((prev) =>
      prev.map((t) => {
        const semEla = t.alunas.filter((a) => a.id !== atualizada.id);
        if (t.id === turmaDestinoId) return { ...t, alunas: [...semEla, atualizada] };
        return removerDeOutrasTurmas ? { ...t, alunas: semEla } : t;
      })
    );
  }

  async function gravarMatricula(
    alunoId: string,
    turmaDestinoId: string | null,
    manterOutras: boolean
  ): Promise<string | null> {
    if (turmaDestinoId) {
      const { error } = await supabase
        .from('matriculas_turma')
        .upsert(
          { aluno_id: alunoId, turma_id: turmaDestinoId, ativa: true },
          { onConflict: 'aluno_id,turma_id' }
        );
      if (error) return error.message;
    }
    if (!manterOutras) {
      let consulta = supabase
        .from('matriculas_turma')
        .update({ ativa: false })
        .eq('aluno_id', alunoId)
        .eq('ativa', true);
      if (turmaDestinoId) consulta = consulta.neq('turma_id', turmaDestinoId);
      const { error } = await consulta;
      if (error) return error.message;
    }
    return null;
  }

  async function gravarGrade(
    turmaId: string,
    grade: NonNullable<ReturnType<typeof parseHorarioTurma>>,
    sala: string
  ): Promise<string | null> {
    const { error } = await supabase.from('grade_horaria').insert(
      grade.map((g) => ({ turma_id: turmaId, ...g, sala }))
    );
    return error?.message ?? null;
  }

  async function criarTurmaAdmin(params: {
    nome: string;
    horario: string;
    sala: string;
    valorMensalidade: number;
  }): Promise<Resultado> {
    const sala = params.sala.trim() || 'Sala Principal';
    const valor = Math.max(0, Number(params.valorMensalidade.toFixed(2)));
    let id = gerarId('turma');
    let horario = params.horario.trim();

    if (isSupabaseConfigured) {
      const grade = parseHorarioTurma(params.horario);
      if (!grade) return { ok: false, erro: ERRO_HORARIO };

      const { data, error } = await supabase
        .from('turmas')
        .insert({ nome: params.nome.trim(), valor_mensalidade_padrao: valor, ativa: true })
        .select('id')
        .single();
      if (error || !data) return { ok: false, erro: error?.message ?? 'Falha ao criar a turma.' };

      const erroGrade = await gravarGrade(data.id, grade, sala);
      if (erroGrade) {
        await supabase.from('turmas').delete().eq('id', data.id);
        return { ok: false, erro: erroGrade };
      }
      id = data.id;
      horario = descreverGradeHoraria(grade);
    }

    setTurmasAdmin((prev) => [
      ...prev,
      { id, nome: params.nome.trim(), horario, sala, valorMensalidade: valor, alunas: [] },
    ]);
    return { ok: true };
  }

  async function atualizarTurmaAdmin(
    turmaId: string,
    params: { nome: string; horario: string; sala: string; valorMensalidade: number }
  ): Promise<Resultado> {
    const sala = params.sala.trim() || 'Sala Principal';
    const valorNovo = Math.max(0, Number(params.valorMensalidade.toFixed(2)));
    let horario = params.horario.trim();

    if (isSupabaseConfigured) {
      const grade = parseHorarioTurma(params.horario);
      if (!grade) return { ok: false, erro: ERRO_HORARIO };

      const { error } = await supabase
        .from('turmas')
        .update({ nome: params.nome.trim(), valor_mensalidade_padrao: valorNovo })
        .eq('id', turmaId);
      if (error) return { ok: false, erro: error.message };

      // Insere a nova grade antes de remover a antiga: uma falha nao deixa a turma sem horario.
      const { data: antigas } = await supabase
        .from('grade_horaria')
        .select('id')
        .eq('turma_id', turmaId);
      const erroGrade = await gravarGrade(turmaId, grade, sala);
      if (erroGrade) return { ok: false, erro: erroGrade };
      const idsAntigos = (antigas ?? []).map((g) => g.id);
      if (idsAntigos.length > 0) {
        await supabase.from('grade_horaria').delete().in('id', idsAntigos);
      }
      horario = descreverGradeHoraria(grade);
    }

    setTurmasAdmin((prev) =>
      prev.map((t) => {
        if (t.id !== turmaId) return t;
        return {
          ...t,
          nome: params.nome.trim(),
          horario,
          sala,
          valorMensalidade: valorNovo,
          alunas: t.alunas.map((a) => ({
            ...a,
            valorMesAtual:
              a.statusMesAtual === 'pago'
                ? a.valorMesAtual
                : calcularValorMensalidade({
                    tipoPlano: a.tipoPlano,
                    valorBase: valorNovo,
                    tipoDesconto: a.tipoDesconto ?? null,
                    valorDesconto: a.valorDesconto ?? null,
                  }),
          })),
        };
      })
    );
    return { ok: true };
  }

  async function cadastrarAlunaEmTurma(params: {
    nome: string;
    turmaId: string | null;
    responsavelNome: string;
    telefoneWhatsapp: string;
    /** AAAA-MM-DD */
    dataNascimento: string;
    tipoPlano: TipoPlanoAluno;
    tipoDesconto: TipoDesconto | null;
    valorDesconto: number | null;
  }): Promise<Resultado<{ valorFinal: number; turmaNome: string }>> {
    const turma = params.turmaId ? (turmasAdmin.find((t) => t.id === params.turmaId) ?? null) : null;
    const valorFinal = valorDaTurma(turma, params);
    let id = gerarId('aluno');

    if (isSupabaseConfigured) {
      // Sem titular ate o primeiro responsavel aceitar o convite vinculado a aluna (0011).
      const { data, error } = await supabase
        .from('alunos')
        .insert({
          usuario_id: null,
          nome_completo: params.nome.trim(),
          data_nascimento: params.dataNascimento,
          status: 'ativo',
          tipo_plano: params.tipoPlano,
          tipo_desconto: params.tipoDesconto,
          valor_desconto: params.valorDesconto,
          valor_mensalidade_base: turma?.valorMensalidade ?? 0,
        })
        .select('id')
        .single();
      if (error || !data) return { ok: false, erro: error?.message ?? 'Falha ao cadastrar a aluna.' };
      id = data.id;

      if (turma) {
        const erroMat = await gravarMatricula(id, turma.id, true);
        if (erroMat) {
          await supabase.from('alunos').delete().eq('id', id);
          return { ok: false, erro: erroMat };
        }
      }
    }

    const nova: AdminTurmaAlunaStatus = aplicarPlano(
      {
        id,
        dataNascimento: params.dataNascimento,
        nome: params.nome.trim(),
        fotoUrl: null,
        corAvatar: CORES_AVATAR[Math.floor(Math.random() * CORES_AVATAR.length)],
        statusAluno: 'ativo',
        autorizacaoImagem: true,
        tipoPlano: params.tipoPlano,
        statusMesAtual: 'pendente',
        valorMesAtual: valorFinal,
        vencimentoMesAtual: obterDataLocalIso(),
        responsavelNome: isSupabaseConfigured
          ? 'Aguardando convite do responsável'
          : params.responsavelNome.trim() || params.nome.trim(),
        telefoneWhatsapp: isSupabaseConfigured ? null : params.telefoneWhatsapp.trim() || null,
      },
      params,
      valorFinal
    );
    aplicarAlunaNoEstado(nova, turma?.id ?? null, false);
    return { ok: true, valorFinal: turma ? valorFinal : 0, turmaNome: turma?.nome ?? 'Sem turma' };
  }

  async function vincularAlunaExistenteATurma(
    params: {
      alunoId: string;
      turmaDestinoId: string;
      transferirDaTurmaAtual: boolean;
    } & PlanoParams
  ): Promise<Resultado<{ alunoNome: string; turmaNome: string; valorFinal: number }>> {
    const turmaDestino = turmasAdmin.find((t) => t.id === params.turmaDestinoId);
    const origem = localizarAluna(params.alunoId);
    if (!turmaDestino || !origem) return { ok: false, erro: 'Aluna ou turma não encontrada.' };

    if (isSupabaseConfigured) {
      const { error } = await supabase
        .from('alunos')
        .update({
          tipo_plano: params.tipoPlano,
          tipo_desconto: params.tipoDesconto,
          valor_desconto: params.valorDesconto,
        })
        .eq('id', params.alunoId);
      if (error) return { ok: false, erro: error.message };
      const erroMat = await gravarMatricula(
        params.alunoId,
        turmaDestino.id,
        !params.transferirDaTurmaAtual
      );
      if (erroMat) return { ok: false, erro: erroMat };
    }

    const valorFinal = valorDaTurma(turmaDestino, params);
    aplicarAlunaNoEstado(
      aplicarPlano(origem, params, valorFinal),
      turmaDestino.id,
      params.transferirDaTurmaAtual
    );
    return { ok: true, alunoNome: origem.nome, turmaNome: turmaDestino.nome, valorFinal };
  }

  async function atualizarCadastroAluna(
    params: {
      alunoId: string;
      nome: string;
      responsavelNome: string;
      telefoneWhatsapp: string;
      statusAluno: 'ativo' | 'inativo';
      autorizacaoImagem: boolean;
      novaTurmaId: string;
      dataNascimento: string;
      medidaAlturaCm: number | null;
      medidaBustoCm: number | null;
      medidaCinturaCm: number | null;
      medidaQuadrilCm: number | null;
      tamanhoCollant: string | null;
      numeracaoSapatilha: string | null;
    } & PlanoParams
  ): Promise<Resultado<{ valorFinal: number; turmaNome: string }>> {
    const alunaAtual = localizarAluna(params.alunoId);
    if (!alunaAtual) return { ok: false, erro: 'Aluna não encontrada.' };
    const turmaDestino =
      params.novaTurmaId === 'sem_turma'
        ? null
        : (turmasAdmin.find((t) => t.id === params.novaTurmaId) ?? null);

    if (isSupabaseConfigured) {
      // Responsavel (nome/WhatsApp) pertence ao usuario titular e nao e editado aqui.
      const { error } = await supabase
        .from('alunos')
        .update({
          nome_completo: params.nome.trim() || alunaAtual.nome,
          data_nascimento: params.dataNascimento,
          status: params.statusAluno,
          autorizacao_imagem_ativa: params.autorizacaoImagem,
          tipo_plano: params.tipoPlano,
          tipo_desconto: params.tipoDesconto,
          valor_desconto: params.valorDesconto,
          medida_altura_cm: params.medidaAlturaCm,
          medida_busto_cm: params.medidaBustoCm,
          medida_cintura_cm: params.medidaCinturaCm,
          medida_quadril_cm: params.medidaQuadrilCm,
          tamanho_collant: params.tamanhoCollant,
          numeracao_sapatilha: params.numeracaoSapatilha,
        })
        .eq('id', params.alunoId);
      if (error) return { ok: false, erro: error.message };
      const erroMat = await gravarMatricula(params.alunoId, turmaDestino?.id ?? null, false);
      if (erroMat) return { ok: false, erro: erroMat };
    }

    const valorFinal = valorDaTurma(turmaDestino, params);
    const atualizada: AdminTurmaAlunaStatus = {
      ...aplicarPlano(alunaAtual, params, valorFinal),
      nome: params.nome.trim() || alunaAtual.nome,
      responsavelNome: params.responsavelNome.trim() || alunaAtual.responsavelNome,
      telefoneWhatsapp: params.telefoneWhatsapp.trim() || null,
      statusAluno: params.statusAluno,
      autorizacaoImagem: params.autorizacaoImagem,
      dataNascimento: params.dataNascimento,
      medidaAlturaCm: params.medidaAlturaCm,
      medidaBustoCm: params.medidaBustoCm,
      medidaCinturaCm: params.medidaCinturaCm,
      medidaQuadrilCm: params.medidaQuadrilCm,
      tamanhoCollant: params.tamanhoCollant,
      numeracaoSapatilha: params.numeracaoSapatilha,
    };
    aplicarAlunaNoEstado(atualizada, turmaDestino?.id ?? null, true);
    return { ok: true, valorFinal, turmaNome: turmaDestino?.nome ?? 'Sem turma' };
  }

  function atualizarFotoLocal(alunoId: string, fotoUri: string) {
    setTurmasAdmin((prev) =>
      prev.map((t) => ({
        ...t,
        alunas: t.alunas.map((a) => (a.id === alunoId ? { ...a, fotoUrl: fotoUri } : a)),
      }))
    );
    setAlunasSemTurma((prev) =>
      prev.map((a) => (a.id === alunoId ? { ...a, fotoUrl: fotoUri } : a))
    );
  }

  return {
    turmasAdmin,
    alunasSemTurma,
    carregarTurmasAdmin,
    criarTurmaAdmin,
    atualizarTurmaAdmin,
    cadastrarAlunaEmTurma,
    vincularAlunaExistenteATurma,
    atualizarCadastroAluna,
    atualizarFotoLocal,
  };
}
