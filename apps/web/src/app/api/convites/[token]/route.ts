import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { validarSenhaForte, validarUsername } from '@ballet/shared';
import {
  chaveCriptografiaConfigurada,
  criptografarTexto,
  descriptografarTexto,
  hashTokenConvite,
} from '@/lib/criptografia';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  if (!isSupabaseAdminConfigured() || !chaveCriptografiaConfigurada()) {
    return NextResponse.json(
      { erro: 'Serviço de convites não configurado no servidor.' },
      { status: 503 }
    );
  }

  const { token } = await context.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ erro: 'Link de convite inválido.' }, { status: 400 });
  }

  const tokenHash = hashTokenConvite(token);
  const supabaseAdmin = getSupabaseAdmin();

  const [conviteRes, configRes] = await Promise.all([
    supabaseAdmin
      .from('convites_cadastro')
      .select(
        'id, telefone_whatsapp_mascara, nome_responsavel_enc, perfil_destino, expira_em, usado_em, revogado_em'
      )
      .eq('token_hash', tokenHash)
      .maybeSingle(),
    supabaseAdmin.from('configuracoes_escola').select('nome_escola').limit(1).maybeSingle(),
  ]);

  const convite = conviteRes.data;
  if (!convite) {
    return NextResponse.json({ erro: 'Convite não encontrado.' }, { status: 404 });
  }
  if (convite.revogado_em) {
    return NextResponse.json({ erro: 'Este convite foi revogado pela escola.' }, { status: 410 });
  }
  if (convite.usado_em) {
    return NextResponse.json({ erro: 'Este convite já foi utilizado.' }, { status: 410 });
  }
  if (new Date(convite.expira_em).getTime() <= Date.now()) {
    return NextResponse.json(
      { erro: 'Este convite expirou. Solicite um novo link à diretoria.' },
      { status: 410 }
    );
  }

  let nomeResponsavel = '';
  if (convite.nome_responsavel_enc) {
    try {
      nomeResponsavel = descriptografarTexto(convite.nome_responsavel_enc);
    } catch {
      nomeResponsavel = '';
    }
  }

  return NextResponse.json({
    valido: true,
    telefoneMascara: convite.telefone_whatsapp_mascara,
    nomeResponsavel,
    perfilDestino: convite.perfil_destino,
    expiraEm: convite.expira_em,
    nomeEscola: configRes.data?.nome_escola ?? 'Escola de Ballet',
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  if (!isSupabaseAdminConfigured() || !chaveCriptografiaConfigurada()) {
    return NextResponse.json(
      { erro: 'Serviço de convites não configurado no servidor.' },
      { status: 503 }
    );
  }

  const { token } = await context.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ erro: 'Link de convite inválido.' }, { status: 400 });
  }

  let body: { nomeCompleto?: string; username?: string; senha?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ erro: 'Corpo JSON inválido.' }, { status: 400 });
  }

  const nomeCompleto = (body.nomeCompleto ?? '').trim();
  if (nomeCompleto.length < 3) {
    return NextResponse.json(
      { erro: 'Informe seu nome completo (mínimo 3 caracteres).' },
      { status: 400 }
    );
  }

  const checkUser = validarUsername(body.username ?? '');
  if (!checkUser.valido) {
    return NextResponse.json({ erro: checkUser.erro }, { status: 400 });
  }

  const checkSenha = validarSenhaForte(body.senha ?? '');
  if (!checkSenha.valida) {
    return NextResponse.json({ erro: checkSenha.erro }, { status: 400 });
  }

  const tokenHash = hashTokenConvite(token);
  const supabaseAdmin = getSupabaseAdmin();

  const { data: convite } = await supabaseAdmin
    .from('convites_cadastro')
    .select('*')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (!convite) {
    return NextResponse.json({ erro: 'Convite não encontrado.' }, { status: 404 });
  }
  if (convite.revogado_em || convite.usado_em) {
    return NextResponse.json({ erro: 'Este convite já foi usado ou revogado.' }, { status: 410 });
  }
  if (new Date(convite.expira_em).getTime() <= Date.now()) {
    return NextResponse.json({ erro: 'Este convite expirou.' }, { status: 410 });
  }

  // Checa unicidade do username antes de criar conta no Auth
  const { data: existente } = await supabaseAdmin
    .from('usuarios')
    .select('id')
    .ilike('username', checkUser.normalizado)
    .maybeSingle();

  if (existente) {
    return NextResponse.json(
      { erro: 'Este nome de usuário já está em uso. Escolha outro.' },
      { status: 409 }
    );
  }

  // Descriptografa e re-criptografa o WhatsApp com IV novo para o registro do usuario
  let telefoneReal: string;
  try {
    telefoneReal = descriptografarTexto(convite.telefone_whatsapp_enc);
  } catch {
    return NextResponse.json(
      { erro: 'Falha ao validar os dados protegidos do convite.' },
      { status: 500 }
    );
  }

  const emailInterno = `${crypto.randomUUID()}@auth.escolaballet.local`;
  const { data: createdAuth, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: emailInterno,
    password: body.senha!,
    email_confirm: true,
    user_metadata: {
      username: checkUser.normalizado,
      nome_completo: nomeCompleto,
    },
  });

  if (authError || !createdAuth.user) {
    return NextResponse.json(
      { erro: authError?.message ?? 'Não foi possível criar sua conta.' },
      { status: 500 }
    );
  }

  const novoUserId = createdAuth.user.id;
  const telefoneEncUsuario = criptografarTexto(telefoneReal);
  const emailEncUsuario = criptografarTexto(emailInterno);

  const { error: insertUserErr } = await supabaseAdmin.from('usuarios').insert({
    id: novoUserId,
    nome_completo: nomeCompleto,
    username: checkUser.normalizado,
    email: emailInterno,
    email_enc: emailEncUsuario,
    // Armazena somente a mascara na coluna legivel; o numero real fica em telefone_whatsapp_enc
    telefone_whatsapp: convite.telefone_whatsapp_mascara,
    telefone_whatsapp_enc: telefoneEncUsuario,
    telefone_whatsapp_hash: convite.telefone_whatsapp_hash,
    perfil: convite.perfil_destino,
    ativo: true,
  });

  if (insertUserErr) {
    await supabaseAdmin.auth.admin.deleteUser(novoUserId);
    const status = insertUserErr.code === '23505' ? 409 : 500;
    return NextResponse.json(
      {
        erro:
          insertUserErr.code === '23505'
            ? 'Este nome de usuário já está em uso. Escolha outro.'
            : insertUserErr.message,
      },
      { status }
    );
  }

  // Marca o convite como usado de forma atomica (evita corrida de duplo uso)
  const { data: conviteAtualizado, error: updateConvErr } = await supabaseAdmin
    .from('convites_cadastro')
    .update({
      usado_em: new Date().toISOString(),
      usado_por: novoUserId,
    })
    .eq('id', convite.id)
    .is('usado_em', null)
    .is('revogado_em', null)
    .select('id')
    .maybeSingle();

  if (updateConvErr || !conviteAtualizado) {
    await supabaseAdmin.auth.admin.deleteUser(novoUserId);
    return NextResponse.json(
      { erro: 'Este convite já foi utilizado por outra tentativa simultânea.' },
      { status: 409 }
    );
  }

  // Se a administradora pre-vinculou aluno(s) ao convite, transfere a titularidade automaticamente
  const alunoIdsVinculados: string[] = Array.isArray(convite.aluno_ids) ? convite.aluno_ids : [];
  if (alunoIdsVinculados.length > 0) {
    await supabaseAdmin
      .from('alunos')
      .update({ usuario_id: novoUserId })
      .in('id', alunoIdsVinculados);
  }

  return NextResponse.json(
    {
      ok: true,
      username: checkUser.normalizado,
      telefoneMascara: convite.telefone_whatsapp_mascara,
      alunosVinculados: alunoIdsVinculados.length,
      deepLinkApp: 'escolaballet://login',
    },
    { status: 201 }
  );
}
