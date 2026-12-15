'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, RotateCcw } from 'lucide-react';
import { formatarDataBR, formatarMoedaBRL, obterDataLocalIso } from '@ballet/shared';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

interface ItemConciliacao {
  id: string;
  origem: 'mensalidades' | 'cobrancas_extras';
  alunoNome: string;
  descricao: string;
  valor: number;
  vencimento: string;
  comprovanteUrl: string | null;
  enviadoEm: string | null;
  status: string;
}

export default function ConciliacaoPage() {
  const [itens, setItens] = useState<ItemConciliacao[]>([]);
  const [selecionado, setSelecionado] = useState<ItemConciliacao | null>(null);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [motivoRejeicao, setMotivoRejeicao] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  async function carregarFila() {
    if (!isSupabaseConfigured) return;
    const supabase = getSupabaseClient();

    const [mensRes, extrasRes] = await Promise.all([
      supabase
        .from('mensalidades')
        .select('id, competencia, valor_cobrado, data_vencimento, comprovante_url, comprovante_enviado_em, status, alunos(nome_completo)')
        .eq('status', 'em_analise')
        .order('comprovante_enviado_em', { ascending: true }),
      supabase
        .from('cobrancas_extras')
        .select('id, descricao, valor_cobrado, data_vencimento, comprovante_url, comprovante_enviado_em, status, alunos(nome_completo)')
        .eq('status', 'em_analise')
        .order('comprovante_enviado_em', { ascending: true }),
    ]);

    const lista: ItemConciliacao[] = [
      ...(mensRes.data ?? []).map((m) => ({
        id: m.id,
        origem: 'mensalidades' as const,
        alunoNome: (m.alunos as unknown as { nome_completo?: string } | null)?.nome_completo ?? 'Aluno',
        descricao: `Mensalidade ${m.competencia}`,
        valor: Number(m.valor_cobrado),
        vencimento: m.data_vencimento,
        comprovanteUrl: m.comprovante_url,
        enviadoEm: m.comprovante_enviado_em,
        status: m.status,
      })),
      ...(extrasRes.data ?? []).map((c) => ({
        id: c.id,
        origem: 'cobrancas_extras' as const,
        alunoNome: (c.alunos as unknown as { nome_completo?: string } | null)?.nome_completo ?? 'Aluno',
        descricao: c.descricao,
        valor: Number(c.valor_cobrado),
        vencimento: c.data_vencimento,
        comprovanteUrl: c.comprovante_url,
        enviadoEm: c.comprovante_enviado_em,
        status: c.status,
      })),
    ];

    setItens(lista);
    setSelecionado(lista[0] ?? null);
  }

  useEffect(() => {
    carregarFila();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setMotivoRejeicao('');

    async function resolverUrl() {
      if (!selecionado?.comprovanteUrl || !isSupabaseConfigured) {
        setSignedUrl(null);
        return;
      }
      setSignedUrl(null);
      const supabase = getSupabaseClient();
      const { data } = await supabase.storage
        .from('comprovantes')
        .createSignedUrl(selecionado.comprovanteUrl, 300);
      if (!cancelled) {
        setSignedUrl(data?.signedUrl ?? null);
      }
    }
    resolverUrl();
    return () => {
      cancelled = true;
    };
  }, [selecionado]);

  async function aprovar(item: ItemConciliacao) {
    if (!isSupabaseConfigured) return;
    const supabase = getSupabaseClient();
    const { data: userData } = await supabase.auth.getUser();
    const { error } = await supabase
      .from(item.origem)
      .update({
        status: 'pago',
        pago_em: new Date().toISOString(),
        validado_por: userData.user?.id ?? null,
        motivo_rejeicao: null,
      })
      .eq('id', item.id);

    if (error) {
      setFeedback(`Erro ao aprovar pagamento: ${error.message}`);
    } else {
      setFeedback(`Pagamento de ${item.alunoNome} aprovado com sucesso.`);
      carregarFila();
    }
  }

  async function rejeitar(item: ItemConciliacao) {
    if (!motivoRejeicao.trim()) {
      setFeedback('Informe o motivo da rejeição para notificar o responsável.');
      return;
    }
    if (!isSupabaseConfigured) return;
    const supabase = getSupabaseClient();
    const hojeIso = obterDataLocalIso();
    const novoStatus = item.vencimento < hojeIso ? 'vencido' : 'pendente';

    const { error } = await supabase
      .from(item.origem)
      .update({
        status: novoStatus,
        motivo_rejeicao: motivoRejeicao.trim(),
      })
      .eq('id', item.id);

    if (error) {
      setFeedback(`Erro ao rejeitar comprovante: ${error.message}`);
    } else {
      setMotivoRejeicao('');
      setFeedback(`Comprovante de ${item.alunoNome} rejeitado. Status retornou para "${novoStatus}".`);
      carregarFila();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Mesa de Conciliação Pix</h2>
        <p className="text-sm text-slate-500">
          Valide os comprovantes enviados pelos alunos/responsáveis lado a lado.
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-900">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
          <div className="p-4 font-semibold text-sm text-slate-700">
            Fila em Análise ({itens.length})
          </div>
          {itens.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">Nenhum comprovante aguardando aprovação.</p>
          ) : (
            itens.map((item) => (
              <button
                key={`${item.origem}-${item.id}`}
                onClick={() => setSelecionado(item)}
                className={`w-full text-left p-4 transition hover:bg-slate-50 ${
                  selecionado?.id === item.id && selecionado?.origem === item.origem
                    ? 'bg-rose-50/70'
                    : ''
                }`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{item.alunoNome}</p>
                    <p className="text-xs text-slate-500">{item.descricao}</p>
                  </div>
                  <span className="font-bold text-sm text-rose-800">
                    {formatarMoedaBRL(item.valor)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Vencimento: {formatarDataBR(item.vencimento)}
                </p>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6">
          {!selecionado ? (
            <p className="text-sm text-slate-500">Selecione um item à esquerda para analisar o comprovante.</p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{selecionado.alunoNome}</h3>
                  <p className="text-sm text-slate-500">
                    {selecionado.descricao} — Vencimento {formatarDataBR(selecionado.vencimento)}
                  </p>
                </div>
                <p className="text-xl font-bold text-emerald-700">
                  {formatarMoedaBRL(selecionado.valor)}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 min-h-64 flex items-center justify-center">
                {signedUrl ? (
                  selecionado.comprovanteUrl?.toLowerCase().endsWith('.pdf') ? (
                    <a
                      href={signedUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
                    >
                      Abrir Comprovante PDF em Nova Aba
                    </a>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={signedUrl}
                      alt="Comprovante Pix"
                      className="max-h-96 rounded-lg object-contain"
                    />
                  )
                ) : (
                  <p className="text-sm text-slate-400">Pré-visualização do comprovante indisponível.</p>
                )}
              </div>

              <div className="space-y-3 pt-2">
                <textarea
                  rows={2}
                  value={motivoRejeicao}
                  onChange={(e) => setMotivoRejeicao(e.target.value)}
                  placeholder="Motivo da rejeição (obrigatório apenas se for recusar o comprovante)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => aprovar(selecionado)}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Aprovar Pagamento
                  </button>
                  <button
                    onClick={() => rejeitar(selecionado)}
                    className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800"
                  >
                    <XCircle className="w-4 h-4" /> Rejeitar Comprovante
                  </button>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500 ml-auto">
                    <RotateCcw className="w-3.5 h-3.5" /> Comprovante rejeitado volta a Pendente/Vencido
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
