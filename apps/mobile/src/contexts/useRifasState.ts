import { useCallback, useState } from 'react';
import {
  distribuirRifaOrdemAlfabetica,
  gerarNumerosExtrasAprovados,
  type AlunoParaRifa,
  type BilheteRifaItem,
  type ResumoRifaTurma,
  montarResumoRifaTurma,
  resumirRifaPorTurma,
} from '@ballet/shared';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { gerarId } from '@/lib/ids';
import { PREVIEW_TURMAS_RESUMO, type AdminTurmaResumo } from '@/lib/previewData';

export interface CampanhaRifaEstado {
  id: string;
  nome: string;
  premio: string;
  valorBilhete: number;
  dataSorteio: string;
  numerosPorAlunoInicial: number;
  numeroInicial: number;
  numeroFinal: number;
  status: 'ativa' | 'encerrada' | 'sorteada';
}

export interface SolicitacaoExtraRifa {
  id: string;
  rifaId: string;
  alunoId: string;
  alunoNome: string;
  turmaNome: string;
  quantidadeSolicitada: number;
  status: 'pendente' | 'aprovada' | 'recusada';
  solicitadoEm: string;
  faixaGerada?: string;
}

export interface AcertoRifaEstado {
  id: string;
  rifaId: string;
  alunoId: string;
  alunoNome: string;
  turmaNome: string;
  quantidadeBilhetes: number;
  valorTotal: number;
  status: 'em_analise' | 'confirmado' | 'rejeitado';
  comprovanteNome: string;
  enviadoEm: string;
  motivoRejeicao?: string | null;
}

function criarRifaInicialPreview(): {
  campanha: CampanhaRifaEstado;
  bilhetes: BilheteRifaItem[];
  solicitacoes: SolicitacaoExtraRifa[];
} {
  const alunosAtivos: AlunoParaRifa[] = PREVIEW_TURMAS_RESUMO.flatMap((t) =>
    t.alunas.map((a) => ({ id: a.id, nome: a.nome, turma: t.nome }))
  );

  const dist = distribuirRifaOrdemAlfabetica({
    rifaId: 'rifa-2026-inverno',
    alunosAtivos,
    numerosPorAluno: 10,
    numeroInicial: 1,
  });

  const compradoresExemplo = [
    ['Tia Cláudia', '(11) 99123-4401'],
    ['Vó Helena', '(11) 99234-5502'],
    ['Carlos Eduardo', '(11) 99345-6603'],
    ['Fernanda Costa', '(11) 99456-7704'],
    ['Roberto Silva', '(11) 99567-8805'],
    ['Patrícia Lima', '(11) 99678-9906'],
    ['Marcos Paulo', '(11) 99789-1007'],
    ['Juliana Alves', '(11) 99890-1108'],
    ['Sônia Maria', '(11) 99901-1209'],
    ['André Santos', '(11) 98112-1310'],
  ];

  const contagemPorAluno: Record<string, number> = {};
  const metaVendas: Record<string, number> = {
    'aluno-6': 10, // Alice Ferreira: 10/10 vendidos (solicitou +10)
    'aluno-1': 9, // Maria Clara: 9/10 vendidos (falta 1 para liberar solicitar mais)
    'aluno-2': 6,
    'aluno-10': 5,
    'aluno-11': 4,
    'aluno-4': 7,
    'aluno-12': 6,
    'aluno-3': 8,
    'aluno-14': 5,
  };

  const bilhetes = dist.bilhetes.map((b) => {
    const atual = contagemPorAluno[b.alunoId] ?? 0;
    const limite = metaVendas[b.alunoId] ?? 2;
    if (atual < limite) {
      contagemPorAluno[b.alunoId] = atual + 1;
      const [compNome, compTel] = compradoresExemplo[atual % compradoresExemplo.length];
      return {
        ...b,
        status: 'vendido' as const,
        compradorNome: compNome,
        compradorContato: compTel,
        vendidoEm: '2026-05-03T15:00:00Z',
      };
    }
    return b;
  });

  return {
    campanha: {
      id: 'rifa-2026-inverno',
      nome: 'Rifa Festival de Inverno 2026',
      premio: 'Cesta Gourmet Especial + Kit Ballet',
      valorBilhete: 10,
      dataSorteio: '2026-06-20',
      numerosPorAlunoInicial: 10,
      numeroInicial: dist.numeroInicial,
      numeroFinal: dist.numeroFinal,
      status: 'ativa',
    },
    bilhetes,
    solicitacoes: [
      {
        id: 'sol-inicial-1',
        rifaId: 'rifa-2026-inverno',
        alunoId: 'aluno-6',
        alunoNome: 'Alice Ferreira',
        turmaNome: 'Ballet Infantil I',
        quantidadeSolicitada: 10,
        status: 'pendente',
        solicitadoEm: '2026-05-04T11:30:00Z',
      },
    ],
  };
}

const RIFA_INICIAL = criarRifaInicialPreview();

/** Rifa "vazia": usada no modo conectado enquanto nao ha campanha cadastrada. */
const RIFA_VAZIA: CampanhaRifaEstado = {
  id: '',
  nome: '',
  premio: '',
  valorBilhete: 0,
  dataSorteio: '',
  numerosPorAlunoInicial: 0,
  numeroInicial: 0,
  numeroFinal: 0,
  status: 'encerrada',
};

type Resultado = { ok: true } | { ok: false; erro: string };

const TAMANHO_PAGINA = 1000;
const TAMANHO_LOTE_INSERT = 500;

type AlunoJoin = {
  nome_completo?: string;
  matriculas_turma?: { ativa?: boolean; turmas?: { nome?: string } | null }[] | null;
} | null;

function nomesDoAluno(aluno: AlunoJoin): { alunoNome: string; turmaNome: string } {
  const turma = aluno?.matriculas_turma?.find((m) => m.ativa)?.turmas?.nome;
  return { alunoNome: aluno?.nome_completo ?? 'Aluna', turmaNome: turma ?? 'Turma regular' };
}

const SELECT_ALUNO = 'alunos(nome_completo, matriculas_turma(ativa, turmas(nome)))';

/** Le todas as paginas de uma consulta (o PostgREST limita cada resposta a ~1000 linhas). */
async function lerTodasAsPaginas<T>(
  consulta: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<{ data: T[]; erro: string | null }> {
  const todas: T[] = [];
  for (let de = 0; ; de += TAMANHO_PAGINA) {
    const { data, error } = await consulta(de, de + TAMANHO_PAGINA - 1);
    if (error) return { data: todas, erro: error.message };
    todas.push(...(data ?? []));
    if (!data || data.length < TAMANHO_PAGINA) return { data: todas, erro: null };
  }
}

/**
 * Estado e acoes da gestao de rifas (campanha, bilhetes, solicitacoes extras e acertos).
 * Modo conectado: tudo e lido/gravado no Supabase (gravar primeiro, atualizar a tela depois).
 * Modo pre-visualizacao: dados de exemplo em memoria.
 */
export function useRifasState(turmasAdmin: AdminTurmaResumo[]) {
  const [rifaAtiva, setRifaAtiva] = useState<CampanhaRifaEstado>(
    isSupabaseConfigured ? RIFA_VAZIA : RIFA_INICIAL.campanha
  );
  const [bilhetesRifa, setBilhetesRifa] = useState<BilheteRifaItem[]>(
    isSupabaseConfigured ? [] : RIFA_INICIAL.bilhetes
  );
  const [solicitacoesRifa, setSolicitacoesRifa] = useState<SolicitacaoExtraRifa[]>(
    isSupabaseConfigured ? [] : RIFA_INICIAL.solicitacoes
  );
  const [acertosRifa, setAcertosRifa] = useState<AcertoRifaEstado[]>(
    isSupabaseConfigured
      ? []
      : [
          {
            id: 'acerto-inicial-1',
            rifaId: RIFA_INICIAL.campanha.id,
            alunoId: 'aluno-6',
            alunoNome: 'Alice Ferreira',
            turmaNome: 'Ballet Infantil I',
            quantidadeBilhetes: 10,
            valorTotal: 100,
            status: 'em_analise',
            comprovanteNome: 'comprovante-rifa-alice.jpg',
            enviadoEm: '2026-05-04T11:32:00Z',
          },
        ]
  );
  // Resumo por turma vindo do servidor (todos os perfis veem so os totais agregados).
  const [resumoServidor, setResumoServidor] = useState<ResumoRifaTurma[]>([]);

  const temRifaAtiva = rifaAtiva.id !== '';
  const resumoRifaPorTurma = isSupabaseConfigured
    ? resumoServidor
    : resumirRifaPorTurma(bilhetesRifa);

  const limparRifa = useCallback(() => {
    setRifaAtiva(RIFA_VAZIA);
    setBilhetesRifa([]);
    setSolicitacoesRifa([]);
    setAcertosRifa([]);
    setResumoServidor([]);
  }, []);

  const carregarResumo = useCallback(async (rifaId: string) => {
    const { data, error } = await supabase.rpc('fn_resumo_rifa_por_turma', { p_rifa_id: rifaId });
    if (error) {
      console.warn('Falha ao carregar resumo da rifa:', error.message);
      return;
    }
    const linhas = (data ?? []) as { turma_nome: string; total: number; vendidos: number }[];
    setResumoServidor(
      linhas
        .map((l) => montarResumoRifaTurma(l.turma_nome, Number(l.total), Number(l.vendidos)))
        .sort((a, b) => a.turmaNome.localeCompare(b.turmaNome, 'pt-BR'))
    );
  }, []);

  /** Carrega a campanha mais recente e tudo que o usuario logado pode ver dela. */
  const carregarRifa = useCallback(async (): Promise<Resultado> => {
    if (!isSupabaseConfigured) return { ok: true };

    const { data: rifa, error: erroRifa } = await supabase
      .from('rifas')
      .select('*')
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (erroRifa) return { ok: false, erro: erroRifa.message };
    if (!rifa) {
      limparRifa();
      return { ok: true };
    }

    const [bilhetesRes, solicitacoesRes, acertosRes] = await Promise.all([
      lerTodasAsPaginas<Record<string, unknown>>((de, ate) =>
        supabase
          .from('bilhetes_rifa')
          .select(`id, rifa_id, numero, aluno_id, status, comprador_nome, comprador_contato, vendido_em, ${SELECT_ALUNO}`)
          .eq('rifa_id', rifa.id)
          .order('numero')
          .range(de, ate)
      ),
      supabase
        .from('solicitacoes_numeros_rifa')
        .select(`*, ${SELECT_ALUNO}`)
        .eq('rifa_id', rifa.id)
        .order('solicitado_em', { ascending: false }),
      supabase
        .from('acertos_rifa')
        .select(`*, ${SELECT_ALUNO}`)
        .eq('rifa_id', rifa.id)
        .order('criado_em', { ascending: false }),
    ]);

    const erro = bilhetesRes.erro ?? solicitacoesRes.error?.message ?? acertosRes.error?.message;
    if (erro) return { ok: false, erro };

    setRifaAtiva({
      id: rifa.id,
      nome: rifa.nome,
      premio: rifa.premio,
      valorBilhete: Number(rifa.valor_bilhete),
      dataSorteio: rifa.data_sorteio,
      // A quantidade inicial por aluna nao e gravada; a media de bilhetes e so informativa.
      numerosPorAlunoInicial: 0,
      numeroInicial: rifa.numero_inicial,
      numeroFinal: rifa.numero_final,
      status: rifa.status,
    });

    setBilhetesRifa(
      bilhetesRes.data.map((b) => ({
        id: b.id as string,
        rifaId: b.rifa_id as string,
        numero: b.numero as number,
        alunoId: b.aluno_id as string,
        ...nomesDoAluno(b.alunos as AlunoJoin),
        status: b.status as 'disponivel' | 'vendido',
        compradorNome: (b.comprador_nome as string | null) ?? null,
        compradorContato: (b.comprador_contato as string | null) ?? null,
        vendidoEm: (b.vendido_em as string | null) ?? null,
      }))
    );

    setSolicitacoesRifa(
      (solicitacoesRes.data ?? []).map((s) => ({
        id: s.id,
        rifaId: s.rifa_id,
        alunoId: s.aluno_id,
        ...nomesDoAluno(s.alunos as unknown as AlunoJoin),
        quantidadeSolicitada: s.quantidade_solicitada,
        status: s.status,
        solicitadoEm: s.solicitado_em,
        faixaGerada:
          s.numero_inicial_gerado != null && s.numero_final_gerado != null
            ? `#${s.numero_inicial_gerado} a #${s.numero_final_gerado}`
            : undefined,
      }))
    );

    setAcertosRifa(
      (acertosRes.data ?? []).map((a) => ({
        id: a.id,
        rifaId: a.rifa_id,
        alunoId: a.aluno_id,
        ...nomesDoAluno(a.alunos as unknown as AlunoJoin),
        quantidadeBilhetes: a.quantidade_bilhetes,
        valorTotal: Number(a.valor_total),
        status: a.status,
        comprovanteNome: a.comprovante_url,
        enviadoEm: a.criado_em,
        motivoRejeicao: a.motivo_rejeicao,
      }))
    );

    await carregarResumo(rifa.id);
    return { ok: true };
  }, [carregarResumo, limparRifa]);

  async function criarNovaRifa(params: {
    nome: string;
    premio: string;
    valorBilhete: number;
    dataSorteio: string;
    numerosPorAluno: number;
  }): Promise<Resultado> {
    const alunosAtivos: AlunoParaRifa[] = turmasAdmin.flatMap((t) =>
      t.alunas.map((a) => ({ id: a.id, nome: a.nome, turma: t.nome }))
    );
    if (alunosAtivos.length === 0) {
      return { ok: false, erro: 'Cadastre ao menos uma aluna em uma turma antes de criar a rifa.' };
    }

    if (!isSupabaseConfigured) {
      const rifaId = gerarId('rifa');
      const dist = distribuirRifaOrdemAlfabetica({
        rifaId,
        alunosAtivos,
        numerosPorAluno: params.numerosPorAluno,
        numeroInicial: 1,
      });
      setRifaAtiva({
        id: rifaId,
        nome: params.nome,
        premio: params.premio,
        valorBilhete: params.valorBilhete,
        dataSorteio: params.dataSorteio,
        numerosPorAlunoInicial: params.numerosPorAluno,
        numeroInicial: dist.numeroInicial,
        numeroFinal: dist.numeroFinal,
        status: 'ativa',
      });
      setBilhetesRifa(dist.bilhetes);
      setSolicitacoesRifa([]);
      return { ok: true };
    }

    // O banco gera os ids dos bilhetes; a distribuicao so define numero -> aluna.
    const dist = distribuirRifaOrdemAlfabetica({
      rifaId: 'novo',
      alunosAtivos,
      numerosPorAluno: params.numerosPorAluno,
      numeroInicial: 1,
    });

    const { data: rifa, error: erroRifa } = await supabase
      .from('rifas')
      .insert({
        nome: params.nome,
        premio: params.premio,
        valor_bilhete: params.valorBilhete,
        data_sorteio: params.dataSorteio,
        numero_inicial: dist.numeroInicial,
        numero_final: dist.numeroFinal,
        status: 'ativa',
      })
      .select('id')
      .single();
    if (erroRifa || !rifa) {
      return { ok: false, erro: erroRifa?.message ?? 'Não foi possível criar a rifa.' };
    }

    for (let i = 0; i < dist.bilhetes.length; i += TAMANHO_LOTE_INSERT) {
      const lote = dist.bilhetes.slice(i, i + TAMANHO_LOTE_INSERT).map((b) => ({
        rifa_id: rifa.id,
        numero: b.numero,
        aluno_id: b.alunoId,
        status: 'disponivel' as const,
      }));
      const { error } = await supabase.from('bilhetes_rifa').insert(lote);
      if (error) {
        // Remove a campanha incompleta (os bilhetes ja gravados saem em cascata).
        await supabase.from('rifas').delete().eq('id', rifa.id);
        return { ok: false, erro: `Falha ao gerar os números: ${error.message}` };
      }
    }

    // Campanhas anteriores deixam de ficar "ativas".
    await supabase.from('rifas').update({ status: 'encerrada' }).eq('status', 'ativa').neq('id', rifa.id);

    const carregada = await carregarRifa();
    return carregada.ok ? { ok: true } : carregada;
  }

  async function atualizarBilhete(
    bilheteId: string,
    campos: {
      status: 'disponivel' | 'vendido';
      comprador_nome: string | null;
      comprador_contato: string | null;
      vendido_em: string | null;
    }
  ): Promise<Resultado> {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('bilhetes_rifa')
        .update(campos)
        .eq('id', bilheteId)
        .select('id');
      if (error) return { ok: false, erro: error.message };
      if (!data || data.length === 0) {
        return { ok: false, erro: 'Não foi possível alterar este número (sem permissão ou já fechado em acerto).' };
      }
    }
    setBilhetesRifa((prev) =>
      prev.map((b) =>
        b.id === bilheteId
          ? {
              ...b,
              status: campos.status,
              compradorNome: campos.comprador_nome,
              compradorContato: campos.comprador_contato,
              vendidoEm: campos.vendido_em,
            }
          : b
      )
    );
    if (isSupabaseConfigured) void carregarResumo(rifaAtiva.id);
    return { ok: true };
  }

  function registrarVendaBilhete(
    bilheteId: string,
    compradorNome: string,
    compradorContato: string
  ): Promise<Resultado> {
    return atualizarBilhete(bilheteId, {
      status: 'vendido',
      comprador_nome: compradorNome.trim(),
      comprador_contato: compradorContato.trim(),
      vendido_em: new Date().toISOString(),
    });
  }

  function cancelarVendaBilhete(bilheteId: string): Promise<Resultado> {
    return atualizarBilhete(bilheteId, {
      status: 'disponivel',
      comprador_nome: null,
      comprador_contato: null,
      vendido_em: null,
    });
  }

  async function solicitarMaisNumerosRifa(
    aluno: AlunoParaRifa,
    quantidade: number
  ): Promise<{ ok: boolean; mensagem: string }> {
    if (!temRifaAtiva) return { ok: false, mensagem: 'Não há rifa ativa no momento.' };
    const meus = bilhetesRifa.filter((b) => b.alunoId === aluno.id);
    const disponiveis = meus.filter((b) => b.status === 'disponivel').length;

    if (meus.length === 0) {
      return { ok: false, mensagem: 'Você ainda não possui números nesta rifa.' };
    }
    if (disponiveis > 0) {
      return {
        ok: false,
        mensagem: `Ainda restam ${disponiveis} número(s) disponível(is) para vender antes de solicitar novos.`,
      };
    }

    const jaTemPendente = solicitacoesRifa.some(
      (s) => s.alunoId === aluno.id && s.status === 'pendente'
    );
    if (jaTemPendente) {
      return {
        ok: false,
        mensagem: 'Você já possui uma solicitação pendente aguardando aprovação da Administradora.',
      };
    }

    let id = gerarId('sol');
    let solicitadoEm = new Date().toISOString();
    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('solicitacoes_numeros_rifa')
        .insert({
          rifa_id: rifaAtiva.id,
          aluno_id: aluno.id,
          quantidade_solicitada: quantidade,
          status: 'pendente',
        })
        .select('id, solicitado_em')
        .single();
      if (error || !data) {
        return {
          ok: false,
          mensagem: 'Não foi possível enviar a solicitação agora. Confirme que todos os seus números foram vendidos e tente novamente.',
        };
      }
      id = data.id;
      solicitadoEm = data.solicitado_em;
    }

    const nova: SolicitacaoExtraRifa = {
      id,
      rifaId: rifaAtiva.id,
      alunoId: aluno.id,
      alunoNome: aluno.nome,
      turmaNome: aluno.turma,
      quantidadeSolicitada: quantidade,
      status: 'pendente',
      solicitadoEm,
    };
    setSolicitacoesRifa((prev) => [nova, ...prev]);
    return {
      ok: true,
      mensagem: `Solicitação de +${quantidade} números enviada! A Administradora será notificada para aprovar.`,
    };
  }

  async function responderSolicitacaoRifa(
    solicitacaoId: string,
    aprovar: boolean
  ): Promise<string> {
    const sol = solicitacoesRifa.find((s) => s.id === solicitacaoId);
    if (!sol || sol.status !== 'pendente') return 'Solicitação já respondida.';

    if (!aprovar) {
      if (isSupabaseConfigured) {
        const { data: userData } = await supabase.auth.getUser();
        const { data, error } = await supabase
          .from('solicitacoes_numeros_rifa')
          .update({
            status: 'recusada',
            respondido_em: new Date().toISOString(),
            respondido_por: userData.user?.id ?? null,
          })
          .eq('id', solicitacaoId)
          .eq('status', 'pendente')
          .select('id');
        if (error || !data || data.length === 0) {
          return 'Não foi possível recusar a solicitação agora. Tente novamente.';
        }
      }
      setSolicitacoesRifa((prev) =>
        prev.map((s) => (s.id === solicitacaoId ? { ...s, status: 'recusada' } : s))
      );
      return `Solicitação de ${sol.alunoNome} recusada.`;
    }

    if (isSupabaseConfigured) {
      // Aprovacao atomica no servidor: gera os numeros, amplia a rifa e fecha a solicitacao.
      const { data, error } = await supabase.rpc('fn_aprovar_solicitacao_rifa', {
        p_solicitacao_id: solicitacaoId,
      });
      const linha = (Array.isArray(data) ? data[0] : data) as
        | { faixa_inicio: number; faixa_fim: number; novo_numero_final: number }
        | null;
      if (error || !linha) {
        return 'Não foi possível aprovar a solicitação agora. Atualize a tela e tente novamente.';
      }
      await carregarRifa();
      return `Aprovado! Gerados novos números #${linha.faixa_inicio} a #${linha.faixa_fim} para ${sol.alunoNome}. Total da rifa atualizado para ${linha.novo_numero_final} números.`;
    }

    const extra = gerarNumerosExtrasAprovados({
      rifaId: rifaAtiva.id,
      numeroFinalAtual: rifaAtiva.numeroFinal,
      aluno: { id: sol.alunoId, nome: sol.alunoNome, turma: sol.turmaNome },
      quantidade: sol.quantidadeSolicitada,
    });

    setRifaAtiva((prev) => ({ ...prev, numeroFinal: extra.novoNumeroFinal }));
    setBilhetesRifa((prev) => [...prev, ...extra.novosBilhetes]);
    setSolicitacoesRifa((prev) =>
      prev.map((s) =>
        s.id === solicitacaoId
          ? { ...s, status: 'aprovada', faixaGerada: `#${extra.faixaInicio} a #${extra.faixaFim}` }
          : s
      )
    );

    return `Aprovado! Gerados novos números #${extra.faixaInicio} a #${extra.faixaFim} para ${sol.alunoNome}. Total da rifa atualizado para ${extra.novoNumeroFinal} números.`;
  }

  function enviarAcertoRifa(params: {
    alunoId: string;
    alunoNome: string;
    turmaNome: string;
    quantidadeBilhetes: number;
    valorTotal: number;
    comprovanteNome: string;
    /** Chamado se a gravacao no servidor falhar (o estado local ja foi revertido). */
    onErro?: (mensagem: string) => void;
  }) {
    const novo: AcertoRifaEstado = {
      id: gerarId('acerto'),
      rifaId: rifaAtiva.id,
      alunoId: params.alunoId,
      alunoNome: params.alunoNome,
      turmaNome: params.turmaNome,
      quantidadeBilhetes: params.quantidadeBilhetes,
      valorTotal: params.valorTotal,
      status: 'em_analise',
      comprovanteNome: params.comprovanteNome,
      enviadoEm: new Date().toISOString(),
    };
    setAcertosRifa((prev) => [novo, ...prev]);

    if (isSupabaseConfigured) {
      supabase
        .from('acertos_rifa')
        .insert({
          rifa_id: rifaAtiva.id,
          aluno_id: params.alunoId,
          quantidade_bilhetes: params.quantidadeBilhetes,
          valor_total: params.valorTotal,
          status: 'em_analise',
          comprovante_url: params.comprovanteNome,
        })
        .select('id')
        .single()
        .then(({ data, error }) => {
          if (!error && data) {
            // Troca o id provisorio pelo id real, usado nas respostas da administradora.
            setAcertosRifa((prev) => prev.map((a) => (a.id === novo.id ? { ...a, id: data.id } : a)));
            return;
          }
          console.warn('Falha ao gravar acerto de rifa; revertendo estado local:', error?.message);
          setAcertosRifa((prev) => prev.filter((a) => a.id !== novo.id));
          params.onErro?.('Não foi possível enviar o comprovante agora. Tente novamente.');
        });
    }
  }

  function responderAcertoRifa(
    acertoId: string,
    aprovar: boolean,
    motivoRejeicao?: string,
    onErro?: (mensagem: string) => void
  ): AcertoRifaEstado | null {
    const alvo = acertosRifa.find((a) => a.id === acertoId) ?? null;
    if (!alvo || alvo.status !== 'em_analise') return null;

    setAcertosRifa((prev) =>
      prev.map((a) =>
        a.id === acertoId
          ? {
              ...a,
              status: aprovar ? 'confirmado' : 'rejeitado',
              motivoRejeicao: aprovar ? null : (motivoRejeicao ?? 'Comprovante recusado'),
            }
          : a
      )
    );

    if (isSupabaseConfigured) {
      const reverter = () => {
        setAcertosRifa((prev) => prev.map((a) => (a.id === acertoId ? alvo : a)));
        onErro?.('Não foi possível registrar a resposta do acerto. Tente novamente.');
      };
      supabase.auth
        .getUser()
        .then(({ data: userData }) =>
          supabase
            .from('acertos_rifa')
            .update({
              status: aprovar ? 'confirmado' : 'rejeitado',
              validado_por: userData.user?.id ?? null,
              validado_em: new Date().toISOString(),
              motivo_rejeicao: aprovar ? null : (motivoRejeicao ?? null),
            })
            .eq('id', acertoId)
            .eq('status', 'em_analise')
            .select('id')
        )
        .then(({ data, error }) => {
          if (!error && data && data.length > 0) return;
          console.warn('Falha ao atualizar acerto de rifa; revertendo estado local:', error?.message);
          reverter();
        });
    }

    return alvo;
  }

  const solicitacoesRifaPendentesCount = solicitacoesRifa.filter(
    (s) => s.status === 'pendente'
  ).length;

  return {
    rifaAtiva,
    temRifaAtiva,
    bilhetesRifa,
    resumoRifaPorTurma,
    solicitacoesRifa,
    solicitacoesRifaPendentesCount,
    acertosRifa,
    carregarRifa,
    limparRifa,
    criarNovaRifa,
    registrarVendaBilhete,
    cancelarVendaBilhete,
    solicitarMaisNumerosRifa,
    responderSolicitacaoRifa,
    enviarAcertoRifa,
    responderAcertoRifa,
  };
}
