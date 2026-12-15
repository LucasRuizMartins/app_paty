'use client';

import { useEffect, useState } from 'react';
import { MessageCircle, Bell } from 'lucide-react';
import {
  formatarDataBR,
  formatarMoedaBRL,
  gerarLinkWhatsAppCobranca,
} from '@ballet/shared';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

interface ItemInadimplencia {
  id: string;
  origem: 'mensalidades' | 'cobrancas_extras';
  alunoNome: string;
  alunoStatus: 'ativo' | 'inativo';
  responsavelNome: string;
  telefoneWhatsapp: string | null;
  descricao: string;
  valor: number;
  vencimento: string;
}

export default function InadimplenciaPage() {
  const [filtroStatusAluno, setFiltroStatusAluno] = useState<'ativo' | 'inativo'>('ativo');
  const [itens, setItens] = useState<ItemInadimplencia[]>([]);
  const [template, setTemplate] = useState(
    'Olá {nome_responsavel}, identificamos pendência de {descricao} ({nome_aluno}) no valor de {valor}, vencimento {vencimento}.'
  );

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    async function carregar() {
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      // Prioriza endpoint server-side que descriptografa telefone_whatsapp_enc apenas para admin
      if (accessToken) {
        try {
          const resp = await fetch('/api/admin/inadimplencia', {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (resp.ok) {
            const json = (await resp.json()) as {
              template?: string | null;
              itens?: ItemInadimplencia[];
            };
            if (json.template) setTemplate(json.template);
            setItens(json.itens ?? []);
            return;
          }
        } catch {
          // fallback para consulta direta caso service_role nao esteja configurada
        }
      }

      const [configRes, mensRes, extrasRes] = await Promise.all([
        supabase.from('configuracoes_escola').select('whatsapp_template_cobranca').limit(1).single(),
        supabase
          .from('mensalidades')
          .select('id, competencia, valor_cobrado, data_vencimento, alunos(nome_completo, status, usuarios(nome_completo, telefone_whatsapp))')
          .eq('status', 'vencido')
          .order('data_vencimento', { ascending: true }),
        supabase
          .from('cobrancas_extras')
          .select('id, descricao, valor_cobrado, data_vencimento, alunos(nome_completo, status, usuarios(nome_completo, telefone_whatsapp))')
          .eq('status', 'vencido')
          .order('data_vencimento', { ascending: true }),
      ]);

      if (configRes.data?.whatsapp_template_cobranca) {
        setTemplate(configRes.data.whatsapp_template_cobranca);
      }

      type AlunoJoin = {
        nome_completo?: string;
        status?: 'ativo' | 'inativo';
        usuarios?: { nome_completo?: string; telefone_whatsapp?: string | null } | null;
      } | null;

      const combinados: ItemInadimplencia[] = [
        ...(mensRes.data ?? []).map((m) => {
          const a = m.alunos as unknown as AlunoJoin;
          return {
            id: m.id,
            origem: 'mensalidades' as const,
            alunoNome: a?.nome_completo ?? 'Aluno',
            alunoStatus: a?.status ?? 'ativo',
            responsavelNome: a?.usuarios?.nome_completo ?? 'Responsável',
            telefoneWhatsapp: a?.usuarios?.telefone_whatsapp ?? null,
            descricao: `Mensalidade ${m.competencia}`,
            valor: Number(m.valor_cobrado),
            vencimento: m.data_vencimento,
          };
        }),
        ...(extrasRes.data ?? []).map((c) => {
          const a = c.alunos as unknown as AlunoJoin;
          return {
            id: c.id,
            origem: 'cobrancas_extras' as const,
            alunoNome: a?.nome_completo ?? 'Aluno',
            alunoStatus: a?.status ?? 'ativo',
            responsavelNome: a?.usuarios?.nome_completo ?? 'Responsável',
            telefoneWhatsapp: a?.usuarios?.telefone_whatsapp ?? null,
            descricao: c.descricao,
            valor: Number(c.valor_cobrado),
            vencimento: c.data_vencimento,
          };
        }),
      ];

      setItens(combinados);
    }

    carregar();
  }, []);

  const filtrados = itens.filter((i) => i.alunoStatus === filtroStatusAluno);

  function abrirWhatsApp(item: ItemInadimplencia) {
    if (!item.telefoneWhatsapp) {
      alert('Este responsável não possui WhatsApp cadastrado.');
      return;
    }
    try {
      const url = gerarLinkWhatsAppCobranca({
        telefoneWhatsapp: item.telefoneWhatsapp,
        template,
        nomeResponsavel: item.responsavelNome,
        nomeAluno: item.alunoNome,
        descricao: item.descricao,
        valorFormatado: formatarMoedaBRL(item.valor),
        vencimentoFormatado: formatarDataBR(item.vencimento),
      });
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Telefone WhatsApp inválido.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Controle de Inadimplência</h2>
          <p className="text-sm text-slate-500">
            Mensalidades e parcelas de figurino vencidas (Bolsistas 100% nunca aparecem aqui).
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-1">
          <button
            onClick={() => setFiltroStatusAluno('ativo')}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              filtroStatusAluno === 'ativo' ? 'bg-rose-700 text-white' : 'text-slate-600'
            }`}
          >
            Alunos Ativos
          </button>
          <button
            onClick={() => setFiltroStatusAluno('inativo')}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              filtroStatusAluno === 'inativo' ? 'bg-rose-700 text-white' : 'text-slate-600'
            }`}
          >
            Inativos com Pendência
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Aluno / Responsável</th>
              <th className="px-4 py-3">Cobrança</th>
              <th className="px-4 py-3">Vencimento</th>
              <th className="px-4 py-3">Valor</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtrados.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Nenhuma pendência vencida para o filtro selecionado.
                </td>
              </tr>
            ) : (
              filtrados.map((item) => (
                <tr key={`${item.origem}-${item.id}`}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{item.alunoNome}</p>
                    <p className="text-xs text-slate-500">{item.responsavelNome}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{item.descricao}</td>
                  <td className="px-4 py-3 text-rose-700 font-medium">
                    {formatarDataBR(item.vencimento)}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {formatarMoedaBRL(item.valor)}
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      onClick={() => abrirWhatsApp(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </button>
                    <button
                      onClick={() =>
                        alert(
                          'Serviço de notificações Push ainda não configurado. Utilize o botão WhatsApp para cobrar o responsável.'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50"
                    >
                      <Bell className="w-3.5 h-3.5" /> Push
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
