import { useState } from 'react';
import {
  distribuirRifaOrdemAlfabetica,
  gerarNumerosExtrasAprovados,
  type AlunoParaRifa,
  type BilheteRifaItem,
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

/** Estado e acoes da gestao de rifas (campanha, bilhetes, solicitacoes extras e acertos). */
export function useRifasState(turmasAdmin: AdminTurmaResumo[]) {
  const [rifaAtiva, setRifaAtiva] = useState<CampanhaRifaEstado>(RIFA_INICIAL.campanha);
  const [bilhetesRifa, setBilhetesRifa] = useState<BilheteRifaItem[]>(RIFA_INICIAL.bilhetes);
  const [solicitacoesRifa, setSolicitacoesRifa] = useState<SolicitacaoExtraRifa[]>(
    RIFA_INICIAL.solicitacoes
  );
  const [acertosRifa, setAcertosRifa] = useState<AcertoRifaEstado[]>([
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
  ]);

  function criarNovaRifa(params: {
    nome: string;
    premio: string;
    valorBilhete: number;
    dataSorteio: string;
    numerosPorAluno: number;
  }) {
    const rifaId = gerarId('rifa');
    const alunosAtivos: AlunoParaRifa[] = turmasAdmin.flatMap((t) =>
      t.alunas.map((a) => ({ id: a.id, nome: a.nome, turma: t.nome }))
    );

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
  }

  function registrarVendaBilhete(
    bilheteId: string,
    compradorNome: string,
    compradorContato: string
  ) {
    setBilhetesRifa((prev) =>
      prev.map((b) =>
        b.id === bilheteId
          ? {
              ...b,
              status: 'vendido',
              compradorNome: compradorNome.trim(),
              compradorContato: compradorContato.trim(),
              vendidoEm: new Date().toISOString(),
            }
          : b
      )
    );
  }

  function cancelarVendaBilhete(bilheteId: string) {
    setBilhetesRifa((prev) =>
      prev.map((b) =>
        b.id === bilheteId
          ? {
              ...b,
              status: 'disponivel',
              compradorNome: null,
              compradorContato: null,
              vendidoEm: null,
            }
          : b
      )
    );
  }

  function solicitarMaisNumerosRifa(
    aluno: AlunoParaRifa,
    quantidade: number
  ): { ok: boolean; mensagem: string } {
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

    const nova: SolicitacaoExtraRifa = {
      id: gerarId('sol'),
      rifaId: rifaAtiva.id,
      alunoId: aluno.id,
      alunoNome: aluno.nome,
      turmaNome: aluno.turma,
      quantidadeSolicitada: quantidade,
      status: 'pendente',
      solicitadoEm: new Date().toISOString(),
    };

    setSolicitacoesRifa((prev) => [nova, ...prev]);
    return {
      ok: true,
      mensagem: `Solicitação de +${quantidade} números enviada! A Administradora será notificada para aprovar.`,
    };
  }

  function responderSolicitacaoRifa(solicitacaoId: string, aprovar: boolean): string {
    const sol = solicitacoesRifa.find((s) => s.id === solicitacaoId);
    if (!sol || sol.status !== 'pendente') return 'Solicitação já respondida.';

    if (!aprovar) {
      setSolicitacoesRifa((prev) =>
        prev.map((s) => (s.id === solicitacaoId ? { ...s, status: 'recusada' } : s))
      );
      return `Solicitação de ${sol.alunoNome} recusada.`;
    }

    const extra = gerarNumerosExtrasAprovados({
      rifaId: rifaAtiva.id,
      numeroFinalAtual: rifaAtiva.numeroFinal,
      aluno: { id: sol.alunoId, nome: sol.alunoNome, turma: sol.turmaNome },
      quantidade: sol.quantidadeSolicitada,
    });

    setRifaAtiva((prev) => ({
      ...prev,
      numeroFinal: extra.novoNumeroFinal,
    }));
    setBilhetesRifa((prev) => [...prev, ...extra.novosBilhetes]);
    setSolicitacoesRifa((prev) =>
      prev.map((s) =>
        s.id === solicitacaoId
          ? {
              ...s,
              status: 'aprovada',
              faixaGerada: `#${extra.faixaInicio} a #${extra.faixaFim}`,
            }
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
        .then(({ error }) => {
          if (!error) return;
          console.warn('Falha ao gravar acerto de rifa; revertendo estado local:', error.message);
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
      supabase
        .from('acertos_rifa')
        .update({
          status: aprovar ? 'confirmado' : 'rejeitado',
          validado_em: aprovar ? new Date().toISOString() : null,
          motivo_rejeicao: aprovar ? null : (motivoRejeicao ?? null),
        })
        .eq('id', acertoId)
        .then(({ error }) => {
          if (!error) return;
          console.warn('Falha ao atualizar acerto de rifa; revertendo estado local:', error.message);
          setAcertosRifa((prev) => prev.map((a) => (a.id === acertoId ? alvo : a)));
          onErro?.('Não foi possível registrar a resposta do acerto. Tente novamente.');
        });
    }

    return alvo;
  }

  const solicitacoesRifaPendentesCount = solicitacoesRifa.filter(
    (s) => s.status === 'pendente'
  ).length;

  return {
    rifaAtiva,
    bilhetesRifa,
    solicitacoesRifa,
    solicitacoesRifaPendentesCount,
    acertosRifa,
    criarNovaRifa,
    registrarVendaBilhete,
    cancelarVendaBilhete,
    solicitarMaisNumerosRifa,
    responderSolicitacaoRifa,
    enviarAcertoRifa,
    responderAcertoRifa,
  };
}
