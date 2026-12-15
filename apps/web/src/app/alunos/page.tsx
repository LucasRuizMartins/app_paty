'use client';

import { useEffect, useState } from 'react';
import { Download, ShieldCheck, ShieldOff } from 'lucide-react';
import {
  calcularValorMensalidade,
  formatarDataBR,
  formatarMoedaBRL,
  gerarCsvMedidasPorTurma,
  type Aluno,
} from '@ballet/shared';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

type AlunoComTurma = Aluno & { turma_principal: string };

export default function AlunosPage() {
  const [alunos, setAlunos] = useState<AlunoComTurma[]>([]);
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'ativo' | 'inativo'>('ativo');
  const [feedback, setFeedback] = useState<string | null>(null);

  async function carregar() {
    if (!isSupabaseConfigured) return;
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('alunos')
      .select('*, matriculas_turma(ativa, turmas(nome))')
      .order('nome_completo', { ascending: true });
    if (error) {
      setFeedback(`Erro ao carregar alunos: ${error.message}`);
      return;
    }
    type MatJoin = { ativa?: boolean; turmas?: { nome?: string } | null };
    setAlunos(
      (data ?? []).map((row) => {
        const mats = (row.matriculas_turma as unknown as MatJoin[] | null) ?? [];
        const turmasAtivas = mats
          .filter((m) => m.ativa && m.turmas?.nome)
          .map((m) => m.turmas!.nome!);
        return {
          ...(row as Aluno),
          turma_principal: turmasAtivas.length > 0 ? turmasAtivas.join(' / ') : 'Sem turma',
        };
      })
    );
  }

  useEffect(() => {
    carregar();
  }, []);

  const filtrados = alunos.filter((a) => {
    const matchStatus = filtroStatus === 'todos' || a.status === filtroStatus;
    const matchBusca = a.nome_completo.toLowerCase().includes(busca.toLowerCase());
    return matchStatus && matchBusca;
  });

  function exportarMedidasCsv() {
    const csv = gerarCsvMedidasPorTurma(
      filtrados.map((a) => ({
        turma: a.turma_principal,
        aluno: a,
      }))
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'relatorio-medidas-alunos.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function alternarStatus(aluno: AlunoComTurma) {
    if (!isSupabaseConfigured) {
      setFeedback('Configure o Supabase em .env.local para alterar o status do aluno.');
      return;
    }
    const novoStatus = aluno.status === 'ativo' ? 'inativo' : 'ativo';
    const confirmacao =
      novoStatus === 'inativo'
        ? `Inativar ${aluno.nome_completo}? Novas mensalidades não serão geradas, mas cobranças e parcelas de figurino já abertas serão preservadas.`
        : `Reativar ${aluno.nome_completo}?`;

    if (!window.confirm(confirmacao)) return;
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('alunos').update({ status: novoStatus }).eq('id', aluno.id);
    if (error) {
      setFeedback(`Erro ao atualizar status: ${error.message}`);
    } else {
      setFeedback(`Status de ${aluno.nome_completo} atualizado para "${novoStatus}".`);
      carregar();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Alunos, Planos e Medidas</h2>
          <p className="text-sm text-slate-500">
            Controle de status, bolsas, ficha de medidas e autorização LGPD de uso de imagem.
          </p>
        </div>

        <button
          onClick={exportarMedidasCsv}
          className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800"
        >
          <Download className="w-4 h-4" /> Exportar Medidas (CSV)
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-900">
          {feedback}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar aluno por nome..."
          className="flex-1 min-w-64 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <select
          value={filtroStatus}
          onChange={(e) => setFiltroStatus(e.target.value as 'todos' | 'ativo' | 'inativo')}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="ativo">Somente Ativos</option>
          <option value="inativo">Somente Inativos</option>
          <option value="todos">Todos</option>
        </select>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Aluno</th>
              <th className="px-4 py-3">Plano / Mensalidade</th>
              <th className="px-4 py-3">Uso de Imagem (LGPD)</th>
              <th className="px-4 py-3">Medidas (Collant / Sapatilha)</th>
              <th className="px-4 py-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtrados.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Nenhum aluno encontrado.
                </td>
              </tr>
            ) : (
              filtrados.map((aluno) => {
                const valorLiquido = calcularValorMensalidade({
                  tipoPlano: aluno.tipo_plano,
                  valorBase: Number(aluno.valor_mensalidade_base),
                  tipoDesconto: aluno.tipo_desconto,
                  valorDesconto: aluno.valor_desconto !== null ? Number(aluno.valor_desconto) : null,
                });

                return (
                  <tr key={aluno.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{aluno.nome_completo}</p>
                      <p className="text-xs text-slate-500">Venc. dia {aluno.dia_vencimento}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">
                        {aluno.tipo_plano === 'bolsista_100'
                          ? 'Bolsista 100% (Isento)'
                          : `${formatarMoedaBRL(valorLiquido)} (${aluno.tipo_plano})`}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {aluno.autorizacao_imagem_ativa ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                          <ShieldCheck className="w-3.5 h-3.5" /> Autorizado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700">
                          <ShieldOff className="w-3.5 h-3.5" /> Não autorizado
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p>
                        Collant: <strong>{aluno.tamanho_collant ?? '-'}</strong> | Sapatilha:{' '}
                        <strong>{aluno.numeracao_sapatilha ?? '-'}</strong>
                      </p>
                      <p className="text-slate-400">
                        Atualizado:{' '}
                        {aluno.medidas_atualizadas_em
                          ? formatarDataBR(aluno.medidas_atualizadas_em)
                          : 'Pendente'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => alternarStatus(aluno)}
                        className={`rounded-lg px-3 py-1 text-xs font-medium ${
                          aluno.status === 'ativo'
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {aluno.status === 'ativo' ? 'Ativo' : 'Inativo'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
