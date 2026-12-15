import { NextResponse } from 'next/server';
import {
  gerarLinkWhatsAppConvite,
  mascararTelefoneWhatsapp,
  montarUrlConvite,
  normalizarTelefoneBrasil,
  type PerfilUsuario,
} from '@ballet/shared';
import {
  chaveCriptografiaConfigurada,
  criptografarTexto,
  descriptografarTexto,
  gerarBlindIndex,
  gerarTokenConvite,
} from '@/lib/criptografia';
import {
  getSupabaseAdmin,
  isSupabaseAdminConfigured,
  verificarAdminPorBearer,
} from '@/lib/supabaseAdmin';

const PERFIS_PERMITIDOS: PerfilUsuario[] = ['aluno_responsavel', 'aluna'];

function resolverBaseUrl(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const origin = request.headers.get('origin');
  if (origin) return origin.replace(/\/+$/, '');
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

export async function GET(request: Request) {
  if (!isSupabaseAdminConfigured() || !chaveCriptografiaConfigurada()) {
    return NextResponse.json(
      { erro: 'Configure SUPABASE_SERVICE_ROLE_KEY e DATA_ENCRYPTION_KEY no servidor.' },
      { status: 503 }
    );
  }

  const auth = await verificarAdminPorBearer(request);
  if (!auth.ok) {
    return NextResponse.json({ erro: auth.erro }, { status: auth.status });
  }

  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from('convites_cadastro')
    .select(
      'id, telefone_whatsapp_mascara, nome_responsavel_enc, perfil_destino, expira_em, usado_em, revogado_em, criado_em'
    )
    .order('criado_em', { ascending: false })
    .limit(30);

  if (error) {
    return NextResponse.json({ erro: error.message }, { status: 500 });
  }

  const convites = (data ?? []).map((c) => {
    let nomeResponsavel: string | null = null;
    if (c.nome_responsavel_enc) {
      try {
        nomeResponsavel = descriptografarTexto(c.nome_responsavel_enc);
      } catch {
        nomeResponsavel = null;
      }
    }
    return {
      id: c.id,
      telefoneMascara: c.telefone_whatsapp_mascara,
      nomeResponsavel,
      perfilDestino: c.perfil_destino,
      expiraEm: c.expira_em,
      usadoEm: c.usado_em,
      revogadoEm: c.revogado_em,
      criadoEm: c.criado_em,
    };
  });

  return NextResponse.json({ convites });
}

export async function POST(request: Request) {
  if (!isSupabaseAdminConfigured() || !chaveCriptografiaConfigurada()) {
    return NextResponse.json(
      { erro: 'Configure SUPABASE_SERVICE_ROLE_KEY e DATA_ENCRYPTION_KEY no servidor.' },
      { status: 503 }
    );
  }

  const auth = await verificarAdminPorBearer(request);
  if (!auth.ok) {
    return NextResponse.json({ erro: auth.erro }, { status: auth.status });
  }

  let body: {
    telefoneWhatsapp?: string;
    nomeResponsavel?: string;
    perfilDestino?: PerfilUsuario;
    expiracaoHoras?: number;
    alunoIds?: string[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ erro: 'Corpo JSON inválido.' }, { status: 400 });
  }

  const telefoneNormalizado = normalizarTelefoneBrasil(body.telefoneWhatsapp ?? '');
  if (!telefoneNormalizado || telefoneNormalizado.length < 12) {
    return NextResponse.json(
      { erro: 'Informe um número de WhatsApp válido com DDD (ex.: (11) 98765-4321).' },
      { status: 400 }
    );
  }

  const perfilDestino: PerfilUsuario =
    body.perfilDestino && PERFIS_PERMITIDOS.includes(body.perfilDestino)
      ? body.perfilDestino
      : 'aluno_responsavel';

  const horasBruto = Number(body.expiracaoHoras ?? 72);
  const expiracaoHoras = Number.isFinite(horasBruto)
    ? Math.min(168, Math.max(1, Math.round(horasBruto)))
    : 72;

  const { token, tokenHash } = gerarTokenConvite();
  const telefoneEnc = criptografarTexto(telefoneNormalizado);
  const telefoneHash = gerarBlindIndex(telefoneNormalizado);
  const telefoneMascara = mascararTelefoneWhatsapp(telefoneNormalizado);
  const nomeLimpo = body.nomeResponsavel?.trim() || null;
  const nomeEnc = nomeLimpo ? criptografarTexto(nomeLimpo) : null;
  const expiraEm = new Date(Date.now() + expiracaoHoras * 3600 * 1000).toISOString();

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const alunoIds = Array.isArray(body.alunoIds)
    ? Array.from(new Set(body.alunoIds.filter((id) => typeof id === 'string' && uuidRegex.test(id))))
    : [];

  const supabaseAdmin = getSupabaseAdmin();
  const [insertRes, configRes] = await Promise.all([
    supabaseAdmin
      .from('convites_cadastro')
      .insert({
        token_hash: tokenHash,
        telefone_whatsapp_enc: telefoneEnc,
        telefone_whatsapp_hash: telefoneHash,
        telefone_whatsapp_mascara: telefoneMascara,
        nome_responsavel_enc: nomeEnc,
        perfil_destino: perfilDestino,
        aluno_ids: alunoIds,
        expira_em: expiraEm,
        criado_por: auth.userId,
      })
      .select('id, expira_em')
      .single(),
    supabaseAdmin.from('configuracoes_escola').select('nome_escola').limit(1).maybeSingle(),
  ]);

  if (insertRes.error || !insertRes.data) {
    return NextResponse.json(
      { erro: insertRes.error?.message ?? 'Falha ao registrar convite.' },
      { status: 500 }
    );
  }

  const nomeEscola = configRes.data?.nome_escola ?? 'Escola de Ballet';
  const linkConvite = montarUrlConvite(resolverBaseUrl(request), token);
  const linkWhatsApp = gerarLinkWhatsAppConvite({
    telefoneWhatsapp: telefoneNormalizado,
    nomeEscola,
    nomeResponsavel: nomeLimpo ?? undefined,
    linkConvite,
    expiracaoHoras,
  });

  return NextResponse.json(
    {
      id: insertRes.data.id,
      linkConvite,
      linkWhatsApp,
      telefoneMascara,
      expiraEm: insertRes.data.expira_em,
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ erro: 'Servidor não configurado.' }, { status: 503 });
  }
  const auth = await verificarAdminPorBearer(request);
  if (!auth.ok) {
    return NextResponse.json({ erro: auth.erro }, { status: auth.status });
  }

  let body: { id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ erro: 'Corpo JSON inválido.' }, { status: 400 });
  }
  if (!body.id) {
    return NextResponse.json({ erro: 'ID do convite obrigatório.' }, { status: 400 });
  }

  const supabaseAdmin = getSupabaseAdmin();
  const { error } = await supabaseAdmin
    .from('convites_cadastro')
    .update({ revogado_em: new Date().toISOString() })
    .eq('id', body.id)
    .is('usado_em', null);

  if (error) {
    return NextResponse.json({ erro: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
