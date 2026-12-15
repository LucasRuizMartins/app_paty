import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { normalizarUsername } from '@ballet/shared';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { erro: 'Serviço de autenticação não configurado no servidor.' },
      { status: 503, headers: CORS_HEADERS }
    );
  }

  let body: { identificador?: string; senha?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { erro: 'Corpo JSON inválido.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const identificador = (body.identificador ?? '').trim();
  const senha = body.senha ?? '';
  if (!identificador || !senha) {
    return NextResponse.json(
      { erro: 'Informe usuário/e-mail e senha.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const supabaseAdmin = getSupabaseAdmin();
  let emailLogin = identificador;

  if (!identificador.includes('@')) {
    const usernameNorm = normalizarUsername(identificador);
    const { data: usuarioRow } = await supabaseAdmin
      .from('usuarios')
      .select('email, ativo')
      .ilike('username', usernameNorm)
      .maybeSingle();

    if (!usuarioRow || usuarioRow.ativo !== true) {
      return NextResponse.json(
        { erro: 'Usuário ou senha inválidos.' },
        { status: 401, headers: CORS_HEADERS }
      );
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
    return NextResponse.json(
      { erro: 'Usuário ou senha inválidos.' },
      { status: 401, headers: CORS_HEADERS }
    );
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
