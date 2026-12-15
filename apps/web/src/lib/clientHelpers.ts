import { getSupabaseClient } from '@/lib/supabase';

/** Access token da sessao atual do Supabase (ou null se nao autenticado). */
export async function obterAccessToken(): Promise<string | null> {
  const { data } = await getSupabaseClient().auth.getSession();
  return data.session?.access_token ?? null;
}

export function cabecalhosAuth(accessToken: string, json = false): HeadersInit {
  return json
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` }
    : { Authorization: `Bearer ${accessToken}` };
}

/** Dispara o download de um CSV gerado no navegador. */
export function baixarCsv(conteudo: string, nomeArquivo: string): void {
  const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  link.click();
  URL.revokeObjectURL(url);
}
