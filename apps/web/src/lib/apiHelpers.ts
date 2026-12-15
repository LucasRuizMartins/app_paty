import { NextResponse } from 'next/server';
import { chaveCriptografiaConfigurada, descriptografarTexto } from '@/lib/criptografia';
import { isSupabaseAdminConfigured, verificarAdminPorBearer } from '@/lib/supabaseAdmin';

export function erroJson(erro: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ erro }, { status, headers });
}

/**
 * Retorna uma resposta 503 quando o servidor nao tem as credenciais necessarias
 * (service role e, opcionalmente, chave de criptografia). `null` = tudo configurado.
 */
export function verificarConfiguracaoServidor(
  opcoes: { exigeCriptografia?: boolean; mensagem?: string; headers?: HeadersInit } = {}
): NextResponse | null {
  const { exigeCriptografia = false, mensagem, headers } = opcoes;
  if (!isSupabaseAdminConfigured()) {
    return erroJson(mensagem ?? 'Servidor não configurado.', 503, headers);
  }
  if (exigeCriptografia && !chaveCriptografiaConfigurada()) {
    return erroJson(mensagem ?? 'Servidor não configurado.', 503, headers);
  }
  return null;
}

/**
 * Valida configuracao do servidor + bearer de administrador ativo.
 * Retorna `{ resposta }` quando a requisicao deve ser interrompida.
 */
export async function exigirAdmin(
  request: Request,
  opcoes: { exigeCriptografia?: boolean; mensagem?: string } = {}
): Promise<{ resposta: NextResponse } | { userId: string }> {
  const naoConfigurado = verificarConfiguracaoServidor(opcoes);
  if (naoConfigurado) return { resposta: naoConfigurado };

  const auth = await verificarAdminPorBearer(request);
  if (!auth.ok) return { resposta: erroJson(auth.erro, auth.status) };
  return { userId: auth.userId };
}

export async function lerCorpoJson<T>(
  request: Request,
  headers?: HeadersInit
): Promise<{ corpo: T } | { resposta: NextResponse }> {
  try {
    return { corpo: (await request.json()) as T };
  } catch {
    return { resposta: erroJson('Corpo JSON inválido.', 400, headers) };
  }
}

/** Descriptografa um campo opcional; devolve null se ausente, ilegivel ou chave divergente. */
export function descriptografarOuNull(valor: string | null | undefined): string | null {
  if (!valor) return null;
  try {
    return descriptografarTexto(valor);
  } catch {
    return null;
  }
}

export function tokenConviteValido(token: string | undefined): token is string {
  return Boolean(token) && (token as string).length >= 16;
}

/** Retorna a resposta de erro adequada quando o convite nao pode mais ser usado, ou null. */
export function validarConviteUtilizavel(convite: {
  revogado_em: string | null;
  usado_em: string | null;
  expira_em: string;
}): NextResponse | null {
  if (convite.revogado_em) {
    return erroJson('Este convite foi revogado pela escola.', 410);
  }
  if (convite.usado_em) {
    return erroJson('Este convite já foi utilizado.', 410);
  }
  if (new Date(convite.expira_em).getTime() <= Date.now()) {
    return erroJson('Este convite expirou. Solicite um novo link à diretoria.', 410);
  }
  return null;
}
