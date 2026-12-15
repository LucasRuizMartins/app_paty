import { NextResponse } from 'next/server';
import {
  gerarLinkWhatsAppConvite,
  mascararTelefoneWhatsapp,
  montarUrlConvite,
  normalizarTelefoneBrasil,
  resolverPerfilEfetivo,
  type PerfilUsuario,
} from '@ballet/shared';
import { criptografarTexto, gerarBlindIndex, gerarTokenConvite } from '@/lib/criptografia';
import {
  descriptografarOuNull,
  erroJson,
  exigirAdmin,
  lerCorpoJson,
} from '@/lib/apiHelpers';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

const PERFIS_PERMITIDOS: PerfilUsuario[] = ['aluno_responsavel', 'aluna'];
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPCOES_CONVITES = {
  exigeCriptografia: true,
  mensagem: 'Configure SUPABASE_SERVICE_ROLE_KEY e DATA_ENCRYPTION_KEY no servidor.',
};

function resolverBaseUrl(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const origin = request.headers.get('origin');
  if (origin) return origin.replace(/\/+$/, '');
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

export async function GET(request: Request) {
  const guarda = await exigirAdmin(request, OPCOES_CONVITES);
  if ('resposta' in guarda) return guarda.resposta;

  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from('convites_cadastro')
    .select(
      'id, telefone_whatsapp_mascara, nome_responsavel_enc, perfil_destino, expira_em, usado_em, revogado_em, criado_em'
    )
    .order('criado_em', { ascending: false })
    .limit(30);

  if (error) {
    return erroJson(error.message, 500);
  }

  const convites = (data ?? []).map((c) => ({
    id: c.id,
    telefoneMascara: c.telefone_whatsapp_mascara,
    nomeResponsavel: descriptografarOuNull(c.nome_responsavel_enc),
    perfilDestino: c.perfil_destino,
    expiraEm: c.expira_em,
    usadoEm: c.usado_em,
    revogadoEm: c.revogado_em,
    criadoEm: c.criado_em,
  }));

  return NextResponse.json({ convites });
}

export async function POST(request: Request) {
  const guarda = await exigirAdmin(request, OPCOES_CONVITES);
  if ('resposta' in guarda) return guarda.resposta;

  const leitura = await lerCorpoJson<{
    telefoneWhatsapp?: string;
    nomeResponsavel?: string;
    perfilDestino?: PerfilUsuario;
    expiracaoHoras?: number;
    alunoIds?: string[];
  }>(request);
  if ('resposta' in leitura) return leitura.resposta;
  const body = leitura.corpo;

  const telefoneNormalizado = normalizarTelefoneBrasil(body.telefoneWhatsapp ?? '');
  if (!telefoneNormalizado || telefoneNormalizado.length < 12) {
    return erroJson('Informe um número de WhatsApp válido com DDD (ex.: (11) 98765-4321).', 400);
  }

  let perfilDestino: PerfilUsuario =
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

  const alunoIds = Array.isArray(body.alunoIds)
    ? Array.from(new Set(body.alunoIds.filter((id) => typeof id === 'string' && UUID_REGEX.test(id))))
    : [];

  const supabaseAdmin = getSupabaseAdmin();

  // Aluna maior de idade e a propria responsavel: o convite passa a dar acesso completo.
  if (perfilDestino === 'aluna' && alunoIds.length > 0) {
    const { data: alunosConvite } = await supabaseAdmin
      .from('alunos')
      .select('data_nascimento')
      .in('id', alunoIds);
    perfilDestino = resolverPerfilEfetivo(perfilDestino, alunosConvite ?? []);
  }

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
        criado_por: guarda.userId,
      })
      .select('id, expira_em')
      .single(),
    supabaseAdmin.from('configuracoes_escola').select('nome_escola').limit(1).maybeSingle(),
  ]);

  if (insertRes.error || !insertRes.data) {
    return erroJson(insertRes.error?.message ?? 'Falha ao registrar convite.', 500);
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
      perfilDestino,
      expiraEm: insertRes.data.expira_em,
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const guarda = await exigirAdmin(request);
  if ('resposta' in guarda) return guarda.resposta;

  const leitura = await lerCorpoJson<{ id?: string }>(request);
  if ('resposta' in leitura) return leitura.resposta;
  const body = leitura.corpo;
  if (!body.id) {
    return erroJson('ID do convite obrigatório.', 400);
  }

  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin
    .from('convites_cadastro')
    .update({ revogado_em: new Date().toISOString() })
    .eq('id', body.id)
    .is('usado_em', null)
    .is('revogado_em', null)
    .select('id');

  if (error) {
    return erroJson(error.message, 500);
  }
  if (!data || data.length === 0) {
    return erroJson('Convite não encontrado, já utilizado ou já revogado.', 404);
  }
  return NextResponse.json({ ok: true });
}
