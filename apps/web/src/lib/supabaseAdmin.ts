import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let adminClient: SupabaseClient | null = null;

export function isSupabaseAdminConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  return Boolean(
    url &&
      serviceKey &&
      !url.includes('SEU-PROJETO') &&
      !serviceKey.includes('SUA_CHAVE')
  );
}

export function getSupabaseAdmin(): SupabaseClient {
  if (!isSupabaseAdminConfigured()) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY e NEXT_PUBLIC_SUPABASE_URL precisam estar configuradas no servidor.'
    );
  }
  if (!adminClient) {
    adminClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
  }
  return adminClient;
}

export async function verificarAdminPorBearer(
  request: Request
): Promise<{ ok: true; userId: string } | { ok: false; status: number; erro: string }> {
  const authHeader = request.headers.get('authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, erro: 'Token de autenticação ausente.' };
  }

  const supabaseAdmin = getSupabaseAdmin();
  const { data: userData, error: authErr } = await supabaseAdmin.auth.getUser(token);
  if (authErr || !userData.user) {
    return { ok: false, status: 401, erro: 'Sessão inválida ou expirada.' };
  }

  const { data: perfilData, error: perfilErr } = await supabaseAdmin
    .from('usuarios')
    .select('perfil, ativo')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (perfilErr || !perfilData || perfilData.perfil !== 'admin' || perfilData.ativo !== true) {
    return { ok: false, status: 403, erro: 'Acesso restrito a administradores ativos.' };
  }

  return { ok: true, userId: userData.user.id };
}
