'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy, Link2, MessageCircle, ShieldCheck, Trash2 } from 'lucide-react';
import {
  formatarDataBR,
  gerarLinkWhatsAppConvite,
  mascararTelefoneWhatsapp,
  montarUrlConvite,
  normalizarTelefoneBrasil,
  type PerfilUsuario,
} from '@ballet/shared';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

interface ConviteResumo {
  id: string;
  telefoneMascara: string;
  nomeResponsavel: string | null;
  perfilDestino: PerfilUsuario;
  expiraEm: string;
  usadoEm: string | null;
  revogadoEm: string | null;
  criadoEm: string;
}

interface ConviteGerado {
  id: string;
  linkConvite: string;
  linkWhatsApp: string;
  telefoneMascara: string;
  expiraEm: string;
}

export default function ConvitesPage() {
  const [telefoneWhatsapp, setTelefoneWhatsapp] = useState('');
  const [nomeResponsavel, setNomeResponsavel] = useState('');
  const [perfilDestino, setPerfilDestino] = useState<PerfilUsuario>('aluno_responsavel');
  const [expiracaoHoras, setExpiracaoHoras] = useState(72);
  const [alunosDisponiveis, setAlunosDisponiveis] = useState<Array<{ id: string; nome_completo: string }>>([]);
  const [alunosSelecionados, setAlunosSelecionados] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [conviteRecente, setConviteRecente] = useState<ConviteGerado | null>(null);
  const [convites, setConvites] = useState<ConviteResumo[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const carregarConvites = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const supabase = getSupabaseClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return;

    const [resp, alunosRes] = await Promise.all([
      fetch('/api/convites', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      supabase.from('alunos').select('id, nome_completo').eq('status', 'ativo').order('nome_completo'),
    ]);
    if (resp.ok) {
      const json = (await resp.json()) as { convites?: ConviteResumo[] };
      setConvites(json.convites ?? []);
    }
    if (!alunosRes.error) {
      setAlunosDisponiveis((alunosRes.data as Array<{ id: string; nome_completo: string }>) ?? []);
    }
  }, []);

  useEffect(() => {
    carregarConvites();
  }, [carregarConvites]);

  async function gerarConvite(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setConviteRecente(null);

    const telNorm = normalizarTelefoneBrasil(telefoneWhatsapp);
    if (!telNorm || telNorm.length < 12) {
      setFeedback('Informe um WhatsApp válido com DDD (ex.: (11) 98765-4321).');
      return;
    }

    if (!isSupabaseConfigured) {
      const tokenDemo = `preview-${Date.now()}`;
      const base =
        typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
      const linkConvite = montarUrlConvite(base, tokenDemo);
      const linkWhatsApp = gerarLinkWhatsAppConvite({
        telefoneWhatsapp: telNorm,
        nomeEscola: 'Escola de Ballet',
        nomeResponsavel: nomeResponsavel.trim() || undefined,
        linkConvite,
        expiracaoHoras,
      });
      const mascara = mascararTelefoneWhatsapp(telNorm);
      const expiraEm = new Date(Date.now() + expiracaoHoras * 3600 * 1000).toISOString();

      setConviteRecente({
        id: tokenDemo,
        linkConvite,
        linkWhatsApp,
        telefoneMascara: mascara,
        expiraEm,
      });
      setConvites((prev) => [
        {
          id: tokenDemo,
          telefoneMascara: mascara,
          nomeResponsavel: nomeResponsavel.trim() || null,
          perfilDestino,
          expiraEm,
          usadoEm: null,
          revogadoEm: null,
          criadoEm: new Date().toISOString(),
        },
        ...prev,
      ]);
      setTelefoneWhatsapp('');
      setNomeResponsavel('');
      setFeedback('Convite gerado em modo de pré-visualização local.');
      return;
    }

    setEnviando(true);
    try {
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        setFeedback('Sessão expirada. Faça login novamente.');
        return;
      }

      const resp = await fetch('/api/convites', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          telefoneWhatsapp,
          nomeResponsavel,
          perfilDestino,
          expiracaoHoras,
          alunoIds: alunosSelecionados,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setFeedback(json.erro ?? 'Não foi possível gerar o convite.');
        return;
      }

      setConviteRecente(json as ConviteGerado);
      setTelefoneWhatsapp('');
      setNomeResponsavel('');
      setAlunosSelecionados([]);
      setFeedback('Convite criptografado criado! Envie pelo WhatsApp para o responsável.');
      await carregarConvites();
    } catch {
      setFeedback('Erro de conexão ao gerar o convite.');
    } finally {
      setEnviando(false);
    }
  }

  async function revogarConvite(id: string) {
    if (!isSupabaseConfigured) {
      setConvites((prev) =>
        prev.map((c) => (c.id === id ? { ...c, revogadoEm: new Date().toISOString() } : c))
      );
      return;
    }
    const supabase = getSupabaseClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) return;

    const resp = await fetch('/api/convites', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ id }),
    });
    if (resp.ok) {
      setFeedback('Convite revogado com sucesso.');
      await carregarConvites();
    }
  }

  async function copiarLink(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setFeedback('Link de convite copiado para a área de transferência!');
    } catch {
      setFeedback('Não foi possível copiar automaticamente; copie o link manualmente.');
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Convites de Cadastro via WhatsApp</h2>
        <p className="text-sm text-slate-500">
          Gere um link único com o WhatsApp do responsável já vinculado e criptografado (AES-256-GCM) no banco.
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-900">
          {feedback}
        </div>
      )}

      <form
        onSubmit={gerarConvite}
        className="rounded-2xl bg-white p-6 border border-slate-200 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-rose-900">
          <ShieldCheck className="w-4 h-4" />
          Novo Convite Protegido (Uso Único)
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              WhatsApp do Responsável (com DDD) *
            </label>
            <input
              required
              value={telefoneWhatsapp}
              onChange={(e) => setTelefoneWhatsapp(e.target.value)}
              placeholder="(11) 98765-4321"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Nome do Responsável (opcional)
            </label>
            <input
              value={nomeResponsavel}
              onChange={(e) => setNomeResponsavel(e.target.value)}
              placeholder="Ex.: Ana Paula"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600">Perfil de Acesso</label>
            <select
              value={perfilDestino}
              onChange={(e) => setPerfilDestino(e.target.value as PerfilUsuario)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="aluno_responsavel">Responsável / Aluno (Acesso completo)</option>
              <option value="aluna">Aluna (Sem aba financeira)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Validade do Link</label>
            <select
              value={expiracaoHoras}
              onChange={(e) => setExpiracaoHoras(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value={24}>24 horas</option>
              <option value={72}>72 horas (Recomendado)</option>
              <option value={168}>7 dias</option>
            </select>
          </div>
        </div>

        {alunosDisponiveis.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Pré-vincular aluno(s) já cadastrado(s) (opcional)
            </label>
            <div className="flex flex-wrap gap-2">
              {alunosDisponiveis.map((a) => {
                const marcado = alunosSelecionados.includes(a.id);
                return (
                  <button
                    type="button"
                    key={a.id}
                    onClick={() =>
                      setAlunosSelecionados((prev) =>
                        prev.includes(a.id) ? prev.filter((id) => id !== a.id) : [...prev, a.id]
                      )
                    }
                    className={`rounded-full px-3 py-1 text-xs font-medium border transition ${
                      marcado
                        ? 'bg-rose-700 text-white border-rose-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {a.nome_completo}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={enviando}
          className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60"
        >
          <Link2 className="w-4 h-4" />
          {enviando ? 'Gerando link...' : 'Gerar Link de Cadastro'}
        </button>
      </form>

      {conviteRecente && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-emerald-950">
              Convite Pronto para Envio ({conviteRecente.telefoneMascara})
            </h3>
            <p className="text-xs text-emerald-800 mt-1">
              Ao abrir o link, o responsável escolherá seu nome de usuário único e senha. O WhatsApp já estará vinculado ao cadastro.
            </p>
          </div>

          <code className="block break-all rounded-lg bg-white border border-emerald-200 p-3 text-xs text-slate-800">
            {conviteRecente.linkConvite}
          </code>

          <div className="flex flex-wrap gap-3">
            <a
              href={conviteRecente.linkWhatsApp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <MessageCircle className="w-4 h-4" /> Enviar pelo WhatsApp
            </a>
            <button
              type="button"
              onClick={() => copiarLink(conviteRecente.linkConvite)}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-white px-4 py-2.5 text-sm font-medium text-emerald-900 hover:bg-emerald-100"
            >
              <Copy className="w-4 h-4" /> Copiar Link
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-100 font-semibold text-sm text-slate-800">
          Convites Emitidos Recentemente
        </div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Responsável / WhatsApp</th>
              <th className="px-4 py-3">Perfil</th>
              <th className="px-4 py-3">Validade</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {convites.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  Nenhum convite emitido ainda.
                </td>
              </tr>
            ) : (
              convites.map((c) => {
                const expirado = new Date(c.expiraEm).getTime() <= Date.now();
                const status = c.usadoEm
                  ? 'Utilizado'
                  : c.revogadoEm
                    ? 'Revogado'
                    : expirado
                      ? 'Expirado'
                      : 'Ativo';
                const podeRevogar = status === 'Ativo';

                return (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {c.nomeResponsavel ?? 'Responsável'}
                      </p>
                      <p className="text-xs text-slate-500">{c.telefoneMascara}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{c.perfilDestino}</td>
                    <td className="px-4 py-3 text-slate-600">{formatarDataBR(c.expiraEm)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          status === 'Ativo'
                            ? 'bg-emerald-50 text-emerald-700'
                            : status === 'Utilizado'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {podeRevogar && (
                        <button
                          onClick={() => revogarConvite(c.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Revogar
                        </button>
                      )}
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
