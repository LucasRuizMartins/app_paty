import { NextResponse } from 'next/server';
import { chaveCriptografiaConfigurada, descriptografarTexto } from '@/lib/criptografia';
import { erroJson, exigirAdmin } from '@/lib/apiHelpers';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

const SELECT_ALUNO_RESPONSAVEL =
  'alunos(nome_completo, status, usuarios(nome_completo, telefone_whatsapp, telefone_whatsapp_enc))';

type Origem = 'mensalidades' | 'cobrancas_extras';

function montarItem(
  origem: Origem,
  linha: {
    id: string;
    alunos: unknown;
    valor_cobrado: number | string;
    data_vencimento: string;
  },
  descricao: string
) {
  const a = linha.alunos as AlunoJoin;
  return {
    id: linha.id,
    origem,
    alunoNome: a?.nome_completo ?? 'Aluno',
    alunoStatus: a?.status ?? 'ativo',
    responsavelNome: a?.usuarios?.nome_completo ?? 'Responsável',
    telefoneWhatsapp: resolverTelefoneSeguro(a?.usuarios),
    descricao,
    valor: Number(linha.valor_cobrado),
    vencimento: linha.data_vencimento,
  };
}

type AlunoJoin = {
  nome_completo?: string;
  status?: 'ativo' | 'inativo';
  usuarios?: {
    nome_completo?: string;
    telefone_whatsapp?: string | null;
    telefone_whatsapp_enc?: string | null;
  } | null;
} | null;

function resolverTelefoneSeguro(
  u: NonNullable<AlunoJoin>['usuarios']
): string | null {
  if (!u) return null;
  if (u.telefone_whatsapp_enc && chaveCriptografiaConfigurada()) {
    try {
      return descriptografarTexto(u.telefone_whatsapp_enc);
    } catch {
      // fallback abaixo se chave diferente ou dado legado
    }
  }
  // Evita retornar mascara "(11) •••••-4321" como numero discavel
  if (u.telefone_whatsapp && !u.telefone_whatsapp.includes('•')) {
    return u.telefone_whatsapp;
  }
  return null;
}

export async function GET(request: Request) {
  const guarda = await exigirAdmin(request, { mensagem: 'Servidor admin não configurado.' });
  if ('resposta' in guarda) return guarda.resposta;

  const supabaseAdmin = getSupabaseAdmin();
  const [configRes, mensRes, extrasRes] = await Promise.all([
    supabaseAdmin
      .from('configuracoes_escola')
      .select('whatsapp_template_cobranca')
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from('mensalidades')
      .select(
        `id, competencia, valor_cobrado, data_vencimento, ${SELECT_ALUNO_RESPONSAVEL}`
      )
      .eq('status', 'vencido')
      .order('data_vencimento', { ascending: true }),
    supabaseAdmin
      .from('cobrancas_extras')
      .select(
        `id, descricao, valor_cobrado, data_vencimento, ${SELECT_ALUNO_RESPONSAVEL}`
      )
      .eq('status', 'vencido')
      .order('data_vencimento', { ascending: true }),
  ]);

  if (mensRes.error || extrasRes.error) {
    return erroJson(
      mensRes.error?.message ?? extrasRes.error?.message ?? 'Falha ao carregar inadimplência.',
      500
    );
  }

  const itens = [
    ...(mensRes.data ?? []).map((m) =>
      montarItem('mensalidades', m, `Mensalidade ${m.competencia}`)
    ),
    ...(extrasRes.data ?? []).map((c) => montarItem('cobrancas_extras', c, c.descricao)),
  ];

  return NextResponse.json({
    template: configRes.data?.whatsapp_template_cobranca ?? null,
    itens,
  });
}
