'use client';

import { useEffect, useState } from 'react';
import { gerarPixBrCode, type ConfiguracoesEscola } from '@ballet/shared';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

export default function ConfiguracoesPage() {
  const [config, setConfig] = useState<Partial<ConfiguracoesEscola>>({
    nome_escola: 'Escola de Ballet',
    pix_chave: '',
    pix_nome_recebedor: 'ESCOLA DE BALLET',
    pix_cidade_recebedor: 'SAO PAULO',
    whatsapp_template_cobranca:
      'Olá {nome_responsavel}, tudo bem? Identificamos uma pendência referente a {descricao} do(a) aluno(a) {nome_aluno}, no valor de {valor}, com vencimento em {vencimento}.',
  });
  const [pixTeste, setPixTeste] = useState<string>('');
  const [salvoMsg, setSalvoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    async function carregar() {
      const supabase = getSupabaseClient();
      const { data } = await supabase.from('configuracoes_escola').select('*').limit(1).maybeSingle();
      if (data) setConfig(data as ConfiguracoesEscola);
    }
    carregar();
  }, []);

  function testarPix() {
    try {
      const codigo = gerarPixBrCode({
        chavePix: config.pix_chave ?? '',
        nomeRecebedor: config.pix_nome_recebedor ?? 'ESCOLA DE BALLET',
        cidadeRecebedor: config.pix_cidade_recebedor ?? 'BRASIL',
        valor: 150.0,
        txid: 'TESTE2026',
      });
      setPixTeste(codigo);
    } catch (err) {
      setPixTeste(err instanceof Error ? err.message : 'Erro ao gerar Pix.');
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      setSalvoMsg('Configure o Supabase em .env.local para persistir as alterações.');
      return;
    }
    const supabase = getSupabaseClient();
    const payload = {
      nome_escola: config.nome_escola ?? 'Escola de Ballet',
      pix_chave: config.pix_chave ?? '',
      pix_nome_recebedor: config.pix_nome_recebedor ?? '',
      pix_cidade_recebedor: config.pix_cidade_recebedor ?? '',
      whatsapp_template_cobranca: config.whatsapp_template_cobranca ?? '',
      atualizado_em: new Date().toISOString(),
    };

    if (config.id) {
      const { error } = await supabase
        .from('configuracoes_escola')
        .update(payload)
        .eq('id', config.id);
      setSalvoMsg(error ? `Erro: ${error.message}` : 'Configurações atualizadas com sucesso.');
    } else {
      const { data, error } = await supabase
        .from('configuracoes_escola')
        .insert(payload)
        .select('*')
        .single();
      if (error) {
        setSalvoMsg(`Erro: ${error.message}`);
      } else {
        if (data) setConfig(data as ConfiguracoesEscola);
        setSalvoMsg('Configurações salvas com sucesso.');
      }
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Configurações da Escola</h2>
        <p className="text-sm text-slate-500">
          Parâmetros do Pix Copia e Cola (valor fixo, custo zero) e template de cobrança via WhatsApp.
        </p>
      </div>

      {salvoMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900">
          {salvoMsg}
        </div>
      )}

      <form onSubmit={salvar} className="rounded-2xl bg-white p-6 border border-slate-200 space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-600">Nome da Escola</label>
          <input
            value={config.nome_escola ?? ''}
            onChange={(e) => setConfig({ ...config, nome_escola: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600">Chave Pix da Escola</label>
            <input
              value={config.pix_chave ?? ''}
              onChange={(e) => setConfig({ ...config, pix_chave: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="CNPJ, e-mail, telefone ou chave aleatória"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Nome Recebedor (máx. 25)
            </label>
            <input
              maxLength={25}
              value={config.pix_nome_recebedor ?? ''}
              onChange={(e) => setConfig({ ...config, pix_nome_recebedor: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Cidade (máx. 15)</label>
            <input
              maxLength={15}
              value={config.pix_cidade_recebedor ?? ''}
              onChange={(e) => setConfig({ ...config, pix_cidade_recebedor: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600">
            Template de Cobrança WhatsApp
          </label>
          <textarea
            rows={4}
            value={config.whatsapp_template_cobranca ?? ''}
            onChange={(e) => setConfig({ ...config, whatsapp_template_cobranca: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <p className="mt-1 text-xs text-slate-400">
            Variáveis disponíveis: {'{nome_responsavel}'}, {'{nome_aluno}'}, {'{descricao}'},{' '}
            {'{valor}'}, {'{vencimento}'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="submit"
            className="rounded-lg bg-rose-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-rose-800"
          >
            Salvar Configurações
          </button>
          <button
            type="button"
            onClick={testarPix}
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Testar Geração Pix (R$ 150,00)
          </button>
        </div>

        {pixTeste && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <p className="text-xs font-medium text-slate-500 mb-1">Payload BR Code Gerado:</p>
            <code className="block break-all text-xs text-slate-800">{pixTeste}</code>
          </div>
        )}
      </form>
    </div>
  );
}
