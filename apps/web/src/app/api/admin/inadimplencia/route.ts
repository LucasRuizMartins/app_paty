import { NextResponse } from 'next/server';
import { chaveCriptografiaConfigurada, descriptografarTexto } from '@/lib/criptografia';
import {
  getSupabaseAdmin,
  isSupabaseAdminConfigured,
  verificarAdminPorBearer,
} from '@/lib/supabaseAdmin';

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
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ erro: 'Servidor admin não configurado.' }, { status: 503 });
  }

  const auth = await verificarAdminPorBearer(request);
  if (!auth.ok) {
    return NextResponse.json({ erro: auth.erro }, { status: auth.status });
  }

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
        'id, competencia, valor_cobrado, data_vencimento, alunos(nome_completo, status, usuarios(nome_completo, telefone_whatsapp, telefone_whatsapp_enc))'
      )
      .eq('status', 'vencido')
      .order('data_vencimento', { ascending: true }),
    supabaseAdmin
      .from('cobrancas_extras')
      .select(
        'id, descricao, valor_cobrado, data_vencimento, alunos(nome_completo, status, usuarios(nome_completo, telefone_whatsapp, telefone_whatsapp_enc))'
      )
      .eq('status', 'vencido')
      .order('data_vencimento', { ascending: true }),
  ]);

  if (mensRes.error || extrasRes.error) {
    return NextResponse.json(
      { erro: mensRes.error?.message ?? extrasRes.error?.message ?? 'Falha ao carregar inadimplência.' },
      { status: 500 }
    );
  }

  const itens = [
    ...(mensRes.data ?? []).map((m) => {
      const a = m.alunos as unknown as AlunoJoin;
      return {
        id: m.id,
        origem: 'mensalidades' as const,
        alunoNome: a?.nome_completo ?? 'Aluno',
        alunoStatus: a?.status ?? 'ativo',
        responsavelNome: a?.usuarios?.nome_completo ?? 'Responsável',
        telefoneWhatsapp: resolverTelefoneSeguro(a?.usuarios),
        descricao: `Mensalidade ${m.competencia}`,
        valor: Number(m.valor_cobrado),
        vencimento: m.data_vencimento,
      };
    }),
    ...(extrasRes.data ?? []).map((c) => {
      const a = c.alunos as unknown as AlunoJoin;
      return {
        id: c.id,
        origem: 'cobrancas_extras' as const,
        alunoNome: a?.nome_completo ?? 'Aluno',
        alunoStatus: a?.status ?? 'ativo',
        responsavelNome: a?.usuarios?.nome_completo ?? 'Responsável',
        telefoneWhatsapp: resolverTelefoneSeguro(a?.usuarios),
        descricao: c.descricao,
        valor: Number(c.valor_cobrado),
        vencimento: c.data_vencimento,
      };
    }),
  ];

  return NextResponse.json({
    template: configRes.data?.whatsapp_template_cobranca ?? null,
    itens,
  });
}
