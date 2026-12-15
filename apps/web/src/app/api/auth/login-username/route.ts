import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { normalizarUsername } from '@ballet/shared';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { erroJson, lerCorpoJson, verificarConfiguracaoServidor } from '@/lib/apiHelpers';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const CREDENCIAIS_INVALIDAS = 'Usuário ou senha inválidos.';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  const naoConfigurado = verificarConfiguracaoServidor({
    mensagem: 'Serviço de autenticação não configurado no servidor.',
    headers: CORS_HEADERS,
  });
  if (naoConfigurado) return naoConfigurado;

  const leitura = await lerCorpoJson<{ identificador?: string; senha?: string }>(
    request,
    CORS_HEADERS
  );
  if ('resposta' in leitura) return leitura.resposta;
  const body = leitura.corpo;

  const identificador = (body.identificador ?? '').trim();
  const senha = body.senha ?? '';
  if (!identificador || !senha) {
    return erroJson('Informe usuário/e-mail e senha.', 400, CORS_HEADERS);
  }

  const supabaseAdmin = getSupabaseAdmin();
  let emailLogin = identificador;

  if (!identificador.includes('@')) {
    const usernameNorm = normalizarUsername(identificador);
    const { data: usuarioRow } = await supabaseAdmin
      .from('usuarios')
      .select('email, ativo')
      .eq('username', usernameNorm)
      .maybeSingle();

    if (!usuarioRow || usuarioRow.ativo !== true) {
      return erroJson(CREDENCIAIS_INVALIDAS, 401, CORS_HEADERS);
    }
    emailLogin = usuarioRow.email;
  }

  const anonClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    }
  );

  const { data: signInData, error: signInErr } = await anonClient.auth.signInWithPassword({
    email: emailLogin,
    password: senha,
  });

  if (signInErr || !signInData.session) {
    return erroJson(CREDENCIAIS_INVALIDAS, 401, CORS_HEADERS);
  }

  return NextResponse.json(
    {
      access_token: signInData.session.access_token,
      refresh_token: signInData.session.refresh_token,
      user: {
        id: signInData.user.id,
        email: signInData.user.email,
      },
    },
    { status: 200, headers: CORS_HEADERS }
  );
}
