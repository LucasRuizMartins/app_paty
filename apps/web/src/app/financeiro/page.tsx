'use client';

import { useState } from 'react';
import {
  calcularDatasParcelas,
  obterDataLocalIso,
  type CategoriaCobrancaExtra,
  type CategoriaDespesa,
} from '@ballet/shared';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

export default function FinanceiroLancamentosPage() {
  const [mensagem, setMensagem] = useState<string | null>(null);

  // Formulario Despesa
  const [despCategoria, setDespCategoria] = useState<CategoriaDespesa>('aluguel');
  const [despDescricao, setDespDescricao] = useState('');
  const [despValor, setDespValor] = useState('');
  const [despData, setDespData] = useState(() => obterDataLocalIso());

  // Formulario Cobranca Extra
  const [extraAlunoId, setExtraAlunoId] = useState('');
  const [extraCategoria, setExtraCategoria] = useState<CategoriaCobrancaExtra>('figurino');
  const [extraDescricao, setExtraDescricao] = useState('');
  const [extraValorParcela, setExtraValorParcela] = useState('');
  const [extraParcelas, setExtraParcelas] = useState(1);
  const [extraPrimeiroVenc, setExtraPrimeiroVenc] = useState(() => obterDataLocalIso());

  async function salvarDespesa(e: React.FormEvent) {
    e.preventDefault();
    const valorNum = Number(despValor);
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      setMensagem('Informe um valor maior que zero para a despesa.');
      return;
    }
    if (!isSupabaseConfigured) {
      setMensagem('Configure o Supabase em .env.local para registrar despesas.');
      return;
    }
    const supabase = getSupabaseClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;

    const { error } = await supabase.from('despesas').insert({
      categoria: despCategoria,
      descricao: despDescricao.trim(),
      valor: valorNum,
      data_despesa: despData,
      criado_por: userData.user.id,
    });

    if (error) {
      setMensagem(`Erro ao lançar despesa: ${error.message}`);
    } else {
      setDespDescricao('');
      setDespValor('');
      setMensagem('Despesa lançada com sucesso no fluxo de caixa.');
    }
  }

  async function salvarCobrancaExtra(e: React.FormEvent) {
    e.preventDefault();
    const valorNum = Number(extraValorParcela);
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      setMensagem('Informe um valor por parcela maior que zero.');
      return;
    }
    let datasVencimento: string[];
    try {
      datasVencimento = calcularDatasParcelas(extraPrimeiroVenc, extraParcelas);
    } catch (err) {
      setMensagem(err instanceof Error ? err.message : 'Dados de parcelamento inválidos.');
      return;
    }
    if (!isSupabaseConfigured) {
      setMensagem('Configure o Supabase em .env.local para lançar cobranças extras.');
      return;
    }
    const supabase = getSupabaseClient();
    const grupoId = crypto.randomUUID();

    const parcelas = datasVencimento.map((vencIso, idx) => {
      const numero = idx + 1;
      const sufixo = extraParcelas > 1 ? ` (${numero}/${extraParcelas})` : '';
      return {
        grupo_cobranca_id: grupoId,
        aluno_id: extraAlunoId.trim(),
        categoria: extraCategoria,
        descricao: `${extraDescricao.trim()}${sufixo}`,
        numero_parcela: numero,
        total_parcelas: extraParcelas,
        valor_cobrado: valorNum,
        data_vencimento: vencIso,
        status: 'pendente',
        pix_txid: `EXTR${grupoId.replace(/-/g, '').slice(0, 16).toUpperCase()}P${numero}`,
      };
    });

    const { error } = await supabase.from('cobrancas_extras').insert(parcelas);
    if (error) {
      setMensagem(`Erro ao gerar cobrança extra: ${error.message}`);
    } else {
      setExtraDescricao('');
      setExtraValorParcela('');
      setMensagem(`Cobrança extra gerada (${extraParcelas}x) sem misturar com mensalidades.`);
    }
  }

  async function gerarMensalidadesMesAtual() {
    if (!isSupabaseConfigured) {
      setMensagem('Configure o Supabase em .env.local para executar a rotina de mensalidades.');
      return;
    }
    const hoje = new Date();
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('gerar_mensalidades_competencia', {
      p_ano: hoje.getFullYear(),
      p_mes: hoje.getMonth() + 1,
    });
    if (error) {
      setMensagem(`Erro ao gerar mensalidades: ${error.message}`);
    } else {
      setMensagem(`Rotina executada: ${data ?? 0} nova(s) mensalidade(s) gerada(s) para o mês atual.`);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Figurinos, Eventos e Despesas</h2>
          <p className="text-sm text-slate-500">
            Lançamentos financeiros separados da receita recorrente de mensalidades.
          </p>
        </div>

        <button
          onClick={gerarMensalidadesMesAtual}
          className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-800 hover:bg-rose-100"
        >
          Gerar Mensalidades do Mês Atual
        </button>
      </div>

      {mensagem && (
        <div className="rounded-xl bg-slate-900 text-white px-4 py-3 text-sm">{mensagem}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={salvarCobrancaExtra}
          className="rounded-2xl bg-white p-6 border border-slate-200 space-y-4"
        >
          <h3 className="text-lg font-semibold text-slate-900">
            Nova Cobrança Extra (Figurino / Evento)
          </h3>
          <div>
            <label className="block text-xs font-medium text-slate-600">ID do Aluno (UUID)</label>
            <input
              required
              value={extraAlunoId}
              onChange={(e) => setExtraAlunoId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="UUID do aluno cadastrado"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600">Categoria</label>
              <select
                value={extraCategoria}
                onChange={(e) => setExtraCategoria(e.target.value as CategoriaCobrancaExtra)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="figurino">Figurino</option>
                <option value="taxa_evento">Taxa de Espetáculo / Festival</option>
                <option value="ingresso">Ingressos</option>
                <option value="outro">Outro</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Parcelas</label>
              <input
                type="number"
                min={1}
                max={12}
                value={extraParcelas}
                onChange={(e) => setExtraParcelas(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Descrição</label>
            <input
              required
              value={extraDescricao}
              onChange={(e) => setExtraDescricao(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Ex.: Figurino Festival de Inverno"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600">Valor por Parcela (R$)</label>
              <input
                type="number"
                step="0.01"
                required
                value={extraValorParcela}
                onChange={(e) => setExtraValorParcela(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">1º Vencimento</label>
              <input
                type="date"
                required
                value={extraPrimeiroVenc}
                onChange={(e) => setExtraPrimeiroVenc(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-rose-700 py-2.5 text-sm font-medium text-white hover:bg-rose-800"
          >
            Lançar Cobrança Extra
          </button>
        </form>

        <form
          onSubmit={salvarDespesa}
          className="rounded-2xl bg-white p-6 border border-slate-200 space-y-4"
        >
          <h3 className="text-lg font-semibold text-slate-900">Lançar Despesa da Escola (Saída)</h3>
          <div>
            <label className="block text-xs font-medium text-slate-600">Categoria</label>
            <select
              value={despCategoria}
              onChange={(e) => setDespCategoria(e.target.value as CategoriaDespesa)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="aluguel">Aluguel</option>
              <option value="costureira_figurinos">Costureira / Figurinos</option>
              <option value="professores">Professores</option>
              <option value="manutencao">Manutenção</option>
              <option value="luz_agua">Luz / Água</option>
              <option value="outros">Outros</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Descrição</label>
            <input
              required
              value={despDescricao}
              onChange={(e) => setDespDescricao(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Ex.: Conta de energia maio"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600">Valor (R$)</label>
              <input
                type="number"
                step="0.01"
                required
                value={despValor}
                onChange={(e) => setDespValor(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Data</label>
              <input
                type="date"
                required
                value={despData}
                onChange={(e) => setDespData(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            Registrar Despesa
          </button>
        </form>
      </div>
    </div>
  );
}
