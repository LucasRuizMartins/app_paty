import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { validarSenhaForte, validarUsername } from '@ballet/shared';
import { criptografarTexto, descriptografarTexto, hashTokenConvite } from '@/lib/criptografia';
import {
  descriptografarOuNull,
  erroJson,
  lerCorpoJson,
  tokenConviteValido,
  validarConviteUtilizavel,
  verificarConfiguracaoServidor,
} from '@/lib/apiHelpers';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

const OPCOES_CONVITES = {
  exigeCriptografia: true,
  mensagem: 'Serviço de convites não configurado no servidor.',
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const naoConfigurado = verificarConfiguracaoServidor(OPCOES_CONVITES);
  if (naoConfigurado) return naoConfigurado;

  const { token } = await context.params;
  if (!tokenConviteValido(token)) {
    return erroJson('Link de convite inválido.', 400);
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
    return erroJson('Convite não encontrado.', 404);
  }
  const invalido = validarConviteUtilizavel(convite);
  if (invalido) return invalido;

  const nomeResponsavel = descriptografarOuNull(convite.nome_responsavel_enc) ?? '';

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
  const naoConfigurado = verificarConfiguracaoServidor(OPCOES_CONVITES);
  if (naoConfigurado) return naoConfigurado;

  const { token } = await context.params;
  if (!tokenConviteValido(token)) {
    return erroJson('Link de convite inválido.', 400);
  }

  const leitura = await lerCorpoJson<{ nomeCompleto?: string; username?: string; senha?: string }>(
    request
  );
  if ('resposta' in leitura) return leitura.resposta;
  const body = leitura.corpo;

  const nomeCompleto = (body.nomeCompleto ?? '').trim();
  if (nomeCompleto.length < 3) {
    return erroJson('Informe seu nome completo (mínimo 3 caracteres).', 400);
  }

  const checkUser = validarUsername(body.username ?? '');
  if (!checkUser.valido) {
    return erroJson(checkUser.erro ?? 'Nome de usuário inválido.', 400);
  }

  const senha = body.senha ?? '';
  const checkSenha = validarSenhaForte(senha);
  if (!checkSenha.valida) {
    return erroJson(checkSenha.erro ?? 'Senha inválida.', 400);
  }

  const tokenHash = hashTokenConvite(token);
  const supabaseAdmin = getSupabaseAdmin();

  const { data: convite } = await supabaseAdmin
    .from('convites_cadastro')
    .select('*')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (!convite) {
    return erroJson('Convite não encontrado.', 404);
  }
  const invalido = validarConviteUtilizavel(convite);
  if (invalido) return invalido;

  // Checa unicidade do username antes de criar conta no Auth
  const { data: existente } = await supabaseAdmin
    .from('usuarios')
    .select('id')
    .eq('username', checkUser.normalizado)
    .maybeSingle();

  if (existente) {
    return erroJson('Este nome de usuário já está em uso. Escolha outro.', 409);
  }

  // Descriptografa e re-criptografa o WhatsApp com IV novo para o registro do usuario
  let telefoneReal: string;
  try {
    telefoneReal = descriptografarTexto(convite.telefone_whatsapp_enc);
  } catch {
    return erroJson('Falha ao validar os dados protegidos do convite.', 500);
  }

  const emailInterno = `${crypto.randomUUID()}@auth.escolaballet.local`;
  const { data: createdAuth, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: emailInterno,
    password: senha,
    email_confirm: true,
    user_metadata: {
      username: checkUser.normalizado,
      nome_completo: nomeCompleto,
    },
  });

  if (authError || !createdAuth.user) {
    return erroJson(authError?.message ?? 'Não foi possível criar sua conta.', 500);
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
    return insertUserErr.code === '23505'
      ? erroJson('Este nome de usuário já está em uso. Escolha outro.', 409)
      : erroJson(insertUserErr.message, 500);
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
    return erroJson('Este convite já foi utilizado por outra tentativa simultânea.', 409);
  }

  // Se a administradora pre-vinculou aluno(s) ao convite, concede acesso ao novo usuario sem
  // remover os demais (ex.: aluna maior de idade + responsavel/pagador). O titular
  // (alunos.usuario_id) nao e alterado.
  const alunoIdsVinculados: string[] = Array.isArray(convite.aluno_ids) ? convite.aluno_ids : [];
  let alunosVinculados = 0;
  if (alunoIdsVinculados.length > 0) {
    const { data: vinculados, error: vinculoErr } = await supabaseAdmin
      .from('alunos_acessos')
      .upsert(
        alunoIdsVinculados.map((alunoId) => ({ aluno_id: alunoId, usuario_id: novoUserId })),
        { onConflict: 'aluno_id,usuario_id', ignoreDuplicates: true }
      )
      .select('aluno_id');
    if (vinculoErr) {
      // A conta ja existe e o convite foi consumido: nao desfaz, mas nao reporta vinculo falso.
      console.error('Falha ao vincular alunos ao novo usuario:', vinculoErr.message);
    }
    alunosVinculados = vinculados?.length ?? 0;

    // O primeiro responsavel a aceitar vira o titular (responsavel financeiro) das alunas
    // cadastradas sem titular. Alunas que ja tem titular nao sao alteradas.
    if (convite.perfil_destino === 'aluno_responsavel') {
      const { error: titularErr } = await supabaseAdmin
        .from('alunos')
        .update({ usuario_id: novoUserId })
        .in('id', alunoIdsVinculados)
        .is('usuario_id', null);
      if (titularErr) {
        console.error('Falha ao definir o titular das alunas:', titularErr.message);
      }
    }
  }

  return NextResponse.json(
    {
      ok: true,
      username: checkUser.normalizado,
      telefoneMascara: convite.telefone_whatsapp_mascara,
      alunosVinculados,
      deepLinkApp: 'escolaballet://login',
    },
    { status: 201 }
  );
}
