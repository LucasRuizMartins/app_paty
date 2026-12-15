'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  FileCheck2,
  AlertTriangle,
  Users,
  Wallet,
  CalendarDays,
  Images,
  Settings,
  LogOut,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard Financeiro', icon: LayoutDashboard },
  { href: '/conciliacao', label: 'Conciliação Pix', icon: FileCheck2 },
  { href: '/inadimplencia', label: 'Inadimplência', icon: AlertTriangle },
  { href: '/alunos', label: 'Alunos e Medidas', icon: Users },
  { href: '/convites', label: 'Convites WhatsApp', icon: UserPlus },
  { href: '/financeiro', label: 'Figurinos e Despesas', icon: Wallet },
  { href: '/agenda', label: 'Agenda e Avisos', icon: CalendarDays },
  { href: '/albuns', label: 'Álbuns de Fotos', icon: Images },
  { href: '/configuracoes', label: 'Configurações', icon: Settings },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isRotaPublicaConvite = Boolean(pathname?.startsWith('/convite/'));
  const [authState, setAuthState] = useState<'loading' | 'unauth' | 'forbidden' | 'admin'>(
    isSupabaseConfigured ? 'loading' : 'admin'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured || isRotaPublicaConvite) return;
    let mounted = true;
    const supabase = getSupabaseClient();

    async function checkSession() {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;
      if (!mounted) return;
      if (!user) {
        setAuthState('unauth');
        return;
      }
      const { data: perfilData } = await supabase
        .from('usuarios')
        .select('perfil, ativo')
        .eq('id', user.id)
        .single();

      if (!mounted) return;
      if (perfilData?.perfil === 'admin' && perfilData?.ativo === true) {
        setAuthState('admin');
      } else {
        setAuthState('forbidden');
      }
    }

    checkSession();
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      checkSession();
    });
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [isRotaPublicaConvite]);

  if (isRotaPublicaConvite) {
    return <>{children}</>;
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setLoginError(null);
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setLoginError(error.message);
    }
    setSubmitting(false);
  }

  async function handleLogout() {
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    setAuthState('unauth');
  }

  if (authState === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Verificando acesso administrativo...
      </div>
    );
  }

  if (authState === 'unauth' || authState === 'forbidden') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-rose-50/40 p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm border border-rose-100">
          <h1 className="text-2xl font-semibold text-rose-950">Escola de Ballet</h1>
          <p className="text-sm text-slate-500 mt-1">Painel Web Administrativo</p>

          {authState === 'forbidden' ? (
            <div className="mt-6 rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 space-y-3">
              <div className="flex items-center gap-2 font-medium">
                <ShieldAlert className="w-4 h-4" /> Acesso restrito a Administradores
              </div>
              <p>Sua conta não possui perfil administrativo. Use o aplicativo mobile para acessar como Aluno/Responsável.</p>
              <button
                onClick={handleLogout}
                className="w-full rounded-lg bg-rose-700 text-white py-2 font-medium hover:bg-rose-800"
              >
                Sair e entrar com outra conta
              </button>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">E-mail</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  placeholder="admin@escoladeballet.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Senha</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              {loginError && <p className="text-sm text-red-600">{loginError}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-rose-700 text-white py-2.5 text-sm font-medium hover:bg-rose-800 disabled:opacity-60"
              >
                {submitting ? 'Entrando...' : 'Entrar no Painel'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex">
      <aside className="w-64 shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between">
        <div>
          <div className="p-6 border-b border-slate-100">
            <h1 className="text-lg font-bold text-rose-900">Escola de Ballet</h1>
            <p className="text-xs text-slate-500">Painel Administrativo</p>
          </div>

          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? 'bg-rose-50 text-rose-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {isSupabaseConfigured && (
          <div className="p-4 border-t border-slate-100">
            <button
              onClick={handleLogout}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="w-4 h-4" />
              Sair
            </button>
          </div>
        )}
      </aside>

      <main className="flex-1 p-8 overflow-y-auto">
        {!isSupabaseConfigured && (
          <div className="no-print mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <strong>Modo de Pré-visualização Local:</strong> Configure{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5">apps/web/.env.local</code> com a URL e a chave anon do seu projeto Supabase para conectar aos dados reais.
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
