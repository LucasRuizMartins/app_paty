'use client';

import { use, useEffect, useState } from 'react';
import { CheckCircle2, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { validarSenhaForte, validarUsername } from '@ballet/shared';

interface DadosConvite {
  valido: boolean;
  telefoneMascara: string;
  nomeResponsavel: string;
  perfilDestino: string;
  expiraEm: string;
  nomeEscola: string;
}

export default function AceitarConvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [carregando, setCarregando] = useState(true);
  const [convite, setConvite] = useState<DadosConvite | null>(null);
  const [erroConvite, setErroConvite] = useState<string | null>(null);

  const [nomeCompleto, setNomeCompleto] = useState('');
  const [username, setUsername] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [erroForm, setErroForm] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [concluido, setConcluido] = useState<{ username: string; deepLinkApp: string } | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;

    async function validar() {
      setCarregando(true);
      try {
        const resp = await fetch(`/api/convites/${encodeURIComponent(token)}`);
        const json = await resp.json();
        if (cancelled) return;
        if (!resp.ok) {
          setErroConvite(json.erro ?? 'Convite inválido ou expirado.');
        } else {
          const dados = json as DadosConvite;
          setConvite(dados);
          if (dados.nomeResponsavel) {
            setNomeCompleto(dados.nomeResponsavel);
          }
        }
      } catch {
        if (!cancelled) setErroConvite('Não foi possível validar seu convite no momento.');
      } finally {
        if (!cancelled) setCarregando(false);
      }
    }

    validar();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function concluirCadastro(e: React.FormEvent) {
    e.preventDefault();
    setErroForm(null);

    if (nomeCompleto.trim().length < 3) {
      setErroForm('Informe seu nome completo.');
      return;
    }

    const userCheck = validarUsername(username);
    if (!userCheck.valido) {
      setErroForm(userCheck.erro ?? 'Nome de usuário inválido.');
      return;
    }

    const senhaCheck = validarSenhaForte(senha);
    if (!senhaCheck.valida) {
      setErroForm(senhaCheck.erro ?? 'Senha inválida.');
      return;
    }

    if (senha !== confirmarSenha) {
      setErroForm('A confirmação de senha não confere.');
      return;
    }

    setEnviando(true);
    try {
      const resp = await fetch(`/api/convites/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nomeCompleto: nomeCompleto.trim(),
          username: userCheck.normalizado,
          senha,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setErroForm(json.erro ?? 'Erro ao concluir cadastro.');
        return;
      }

      setConcluido({
        username: json.username,
        deepLinkApp: json.deepLinkApp ?? 'escolaballet://login',
      });
    } catch {
      setErroForm('Falha de rede ao enviar cadastro. Tente novamente.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-rose-50/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-sm border border-rose-100 space-y-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">
            Convite Oficial
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            {convite?.nomeEscola ?? 'Escola de Ballet'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Crie seu nome de usuário único e senha para acessar o aplicativo.
          </p>
        </div>

        {carregando ? (
          <p className="text-sm text-slate-500 py-6 text-center">Validando link de convite...</p>
        ) : erroConvite ? (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900">
            {erroConvite}
          </div>
        ) : concluido ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-emerald-900">
                <CheckCircle2 className="w-5 h-5" /> Cadastro concluído com sucesso!
              </div>
              <p className="text-sm text-emerald-800">
                Seu nome de usuário é <strong>@{concluido.username}</strong>. Use esse usuário e a
                senha escolhida para entrar no aplicativo da escola.
              </p>
            </div>

            <a
              href={concluido.deepLinkApp}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-700 py-3 text-sm font-semibold text-white hover:bg-rose-800"
            >
              <Smartphone className="w-4 h-4" /> Abrir no Aplicativo
            </a>
          </div>
        ) : (
          <form onSubmit={concluirCadastro} className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center gap-3 text-xs text-slate-700">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <p className="font-semibold text-slate-900">
                  WhatsApp vinculado: {convite?.telefoneMascara}
                </p>
                <p className="text-slate-500">
                  Seus dados pessoais são armazenados com criptografia AES-256-GCM.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Nome completo</label>
              <input
                required
                value={nomeCompleto}
                onChange={(e) => setNomeCompleto(e.target.value)}
                placeholder="Seu nome completo"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Nome de usuário único
              </label>
              <input
                required
                autoCapitalize="none"
                autoCorrect="off"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                placeholder="ex.: ana.paula"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
              <p className="mt-1 text-xs text-slate-400">
                3 a 30 caracteres: letras minúsculas, números, ponto (.) ou sublinhado (_).
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Senha</label>
              <input
                type="password"
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="Mínimo 8 caracteres (letras e números)"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Confirmar senha</label>
              <input
                type="password"
                required
                value={confirmarSenha}
                onChange={(e) => setConfirmarSenha(e.target.value)}
                placeholder="Repita sua senha"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>

            {erroForm && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-800">
                {erroForm}
              </div>
            )}

            <button
              type="submit"
              disabled={enviando}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-700 py-3 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              {enviando ? 'Criando acesso...' : 'Concluir Cadastro'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
