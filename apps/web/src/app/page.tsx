'use client';

import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  arredondarMoeda,
  formatarMoedaBRL,
  gerarCsvFechamentoFinanceiro,
  type LinhaRelatorioFinanceiro,
} from '@ballet/shared';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

interface ResumoPeriodo {
  mensalidadesPagas: number;
  figurinosEventosPagos: number;
  rifasConfirmadas: number;
  outrasReceitas: number;
  despesas: number;
  previsaoPendente: number;
  linhasExportacao: LinhaRelatorioFinanceiro[];
}

const RESUMO_INICIAL: ResumoPeriodo = {
  mensalidadesPagas: 0,
  figurinosEventosPagos: 0,
  rifasConfirmadas: 0,
  outrasReceitas: 0,
  despesas: 0,
  previsaoPendente: 0,
  linhasExportacao: [],
};

export default function DashboardFinanceiroPage() {
  const hoje = new Date();
  const [mes, setMes] = useState(hoje.getMonth() + 1);
  const [ano, setAno] = useState(hoje.getFullYear());
  const [resumo, setResumo] = useState<ResumoPeriodo>(RESUMO_INICIAL);
  const [loading, setLoading] = useState(false);
  const [erroCarga, setErroCarga] = useState<string | null>(null);

  const anoValido = Number.isInteger(ano) && ano >= 2000 && ano <= 2100;
  const competencia = `${String(mes).padStart(2, '0')}/${ano}`;
  const inicioMes = `${ano}-${String(mes).padStart(2, '0')}-01`;
  const proximoMes = mes === 12 ? `${ano + 1}-01-01` : `${ano}-${String(mes + 1).padStart(2, '0')}-01`;

  useEffect(() => {
    if (!isSupabaseConfigured || !anoValido) return;
    let cancelled = false;

    async function carregar() {
      setLoading(true);
      setErroCarga(null);
      const supabase = getSupabaseClient();
      const inicioMesTs = new Date(ano, mes - 1, 1).toISOString();
      const proximoMesTs = new Date(ano, mes, 1).toISOString();

      const [mensRes, extrasRes, despRes, outrasRes, rifasRes] = await Promise.all([
        supabase
          .from('mensalidades')
          .select('valor_cobrado, status, data_vencimento, pago_em, competencia, alunos(nome_completo)')
          .eq('competencia', competencia),
        supabase
          .from('cobrancas_extras')
          .select('valor_cobrado, status, data_vencimento, pago_em, descricao, categoria, alunos(nome_completo)')
          .gte('data_vencimento', inicioMes)
          .lt('data_vencimento', proximoMes),
        supabase
          .from('despesas')
          .select('valor, categoria, descricao, data_despesa')
          .gte('data_despesa', inicioMes)
          .lt('data_despesa', proximoMes),
        supabase
          .from('outras_receitas')
          .select('valor, descricao, data_recebimento')
          .gte('data_recebimento', inicioMes)
          .lt('data_recebimento', proximoMes),
        supabase
          .from('acertos_rifa')
          .select('valor_total, status, validado_em, alunos(nome_completo)')
          .eq('status', 'confirmado')
          .gte('validado_em', inicioMesTs)
          .lt('validado_em', proximoMesTs),
      ]);

      if (cancelled) return;

      const primeiroErro =
        mensRes.error ?? extrasRes.error ?? despRes.error ?? outrasRes.error ?? rifasRes.error;
      if (primeiroErro) {
        setErroCarga(`Falha ao carregar dados financeiros: ${primeiroErro.message}`);
      }

      let mensalidadesPagas = 0;
      let figurinosEventosPagos = 0;
      let rifasConfirmadas = 0;
      let outrasReceitas = 0;
      let despesas = 0;
      let previsaoPendente = 0;
      const linhas: LinhaRelatorioFinanceiro[] = [];

      for (const m of mensRes.data ?? []) {
        const valor = Number(m.valor_cobrado);
        const alunoNome = (m.alunos as unknown as { nome_completo?: string } | null)?.nome_completo ?? '';
        if (m.status === 'pago') {
          mensalidadesPagas += valor;
          linhas.push({
            data: m.pago_em ?? m.data_vencimento,
            tipo: 'Entrada',
            categoria: 'Mensalidade',
            descricao: `Mensalidade ${m.competencia}`,
            aluno: alunoNome,
            status: 'pago',
            valor,
          });
        } else if (m.status === 'pendente' || m.status === 'vencido' || m.status === 'em_analise') {
          previsaoPendente += valor;
          if (m.status === 'vencido') {
            linhas.push({
              data: m.data_vencimento,
              tipo: 'Inadimplencia',
              categoria: 'Mensalidade',
              descricao: `Mensalidade ${m.competencia}`,
              aluno: alunoNome,
              status: 'vencido',
              valor,
            });
          }
        }
      }

      for (const c of extrasRes.data ?? []) {
        const valor = Number(c.valor_cobrado);
        const alunoNome = (c.alunos as unknown as { nome_completo?: string } | null)?.nome_completo ?? '';
        if (c.status === 'pago') {
          figurinosEventosPagos += valor;
          linhas.push({
            data: c.pago_em ?? c.data_vencimento,
            tipo: 'Entrada',
            categoria: `Extra (${c.categoria})`,
            descricao: c.descricao,
            aluno: alunoNome,
            status: 'pago',
            valor,
          });
        } else if (c.status === 'pendente' || c.status === 'vencido' || c.status === 'em_analise') {
          previsaoPendente += valor;
          if (c.status === 'vencido') {
            linhas.push({
              data: c.data_vencimento,
              tipo: 'Inadimplencia',
              categoria: `Extra (${c.categoria})`,
              descricao: c.descricao,
              aluno: alunoNome,
              status: 'vencido',
              valor,
            });
          }
        }
      }

      for (const r of rifasRes.data ?? []) {
        const valor = Number(r.valor_total);
        rifasConfirmadas += valor;
        const alunoNome = (r.alunos as unknown as { nome_completo?: string } | null)?.nome_completo ?? '';
        linhas.push({
          data: r.validado_em ?? inicioMes,
          tipo: 'Entrada',
          categoria: 'Rifa',
          descricao: 'Repasse de Rifa Confirmado',
          aluno: alunoNome,
          status: 'confirmado',
          valor,
        });
      }

      for (const o of outrasRes.data ?? []) {
        const valor = Number(o.valor);
        outrasReceitas += valor;
        linhas.push({
          data: o.data_recebimento,
          tipo: 'Entrada',
          categoria: 'Outras Receitas',
          descricao: o.descricao,
          status: 'pago',
          valor,
        });
      }

      for (const d of despRes.data ?? []) {
        const valor = Number(d.valor);
        despesas += valor;
        linhas.push({
          data: d.data_despesa,
          tipo: 'Saida',
          categoria: d.categoria,
          descricao: d.descricao,
          status: 'pago',
          valor,
        });
      }

      setResumo({
        mensalidadesPagas: arredondarMoeda(mensalidadesPagas),
        figurinosEventosPagos: arredondarMoeda(figurinosEventosPagos),
        rifasConfirmadas: arredondarMoeda(rifasConfirmadas),
        outrasReceitas: arredondarMoeda(outrasReceitas),
        despesas: arredondarMoeda(despesas),
        previsaoPendente: arredondarMoeda(previsaoPendente),
        linhasExportacao: linhas,
      });
      setLoading(false);
    }

    carregar();
    return () => {
      cancelled = true;
    };
  }, [ano, mes, anoValido, competencia, inicioMes, proximoMes]);

  const totalEntradas = arredondarMoeda(
    resumo.mensalidadesPagas +
      resumo.figurinosEventosPagos +
      resumo.rifasConfirmadas +
      resumo.outrasReceitas
  );
  const saldoLiquido = arredondarMoeda(totalEntradas - resumo.despesas);

  function handleExportCsv() {
    const csv = gerarCsvFechamentoFinanceiro(competencia, resumo.linhasExportacao);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fechamento-financeiro-${ano}-${String(mes).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Dashboard Financeiro Unificado</h2>
          <p className="text-sm text-slate-500">Competência {competencia}</p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <select
            value={mes}
            onChange={(e) => setMes(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                Mês {String(m).padStart(2, '0')}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={2000}
            max={2100}
            value={ano}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) setAno(v);
            }}
            className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-4 h-4" /> Exportar CSV
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-3 py-2 text-sm font-medium text-white hover:bg-rose-800"
          >
            <Printer className="w-4 h-4" /> Imprimir / PDF
          </button>
        </div>
      </div>

      {loading && <p className="text-sm text-slate-500">Carregando dados financeiros...</p>}
      {erroCarga && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800">
          {erroCarga}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <CardResumo titulo="Total de Entradas" valor={totalEntradas} destaque="emerald" />
        <CardResumo titulo="Total de Saídas (Despesas)" valor={resumo.despesas} destaque="rose" />
        <CardResumo titulo="Saldo Líquido do Período" valor={saldoLiquido} destaque={saldoLiquido >= 0 ? 'emerald' : 'rose'} />
        <CardResumo titulo="Previsão a Receber (Pendente)" valor={resumo.previsaoPendente} destaque="amber" />
      </div>

      <div className="rounded-2xl bg-white p-6 border border-slate-200">
        <h3 className="text-base font-semibold text-slate-900 mb-4">Entradas Segmentadas por Categoria</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <SegmentoItem label="Mensalidades Pagas" valor={resumo.mensalidadesPagas} />
          <SegmentoItem label="Figurinos e Eventos" valor={resumo.figurinosEventosPagos} />
          <SegmentoItem label="Rifas Confirmadas" valor={resumo.rifasConfirmadas} />
          <SegmentoItem label="Outras Receitas" valor={resumo.outrasReceitas} />
        </div>
      </div>
    </div>
  );
}

function CardResumo({
  titulo,
  valor,
  destaque,
}: {
  titulo: string;
  valor: number;
  destaque: 'emerald' | 'rose' | 'amber';
}) {
  const cores = {
    emerald: 'text-emerald-700',
    rose: 'text-rose-700',
    amber: 'text-amber-700',
  };
  return (
    <div className="rounded-2xl bg-white p-5 border border-slate-200">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{titulo}</p>
      <p className={`mt-2 text-2xl font-bold ${cores[destaque]}`}>{formatarMoedaBRL(valor)}</p>
    </div>
  );
}

function SegmentoItem({ label, valor }: { label: string; valor: number }) {
  return (
    <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
      <p className="text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-900">{formatarMoedaBRL(valor)}</p>
    </div>
  );
}
