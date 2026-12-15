-- ============================================================================
-- 0006_correcoes_seguranca_integridade.sql
-- Correcoes de seguranca RLS (restricao de colunas), search_path em funcoes
-- SECURITY DEFINER, bloqueio de usuarios inativos, chat_ativo, silenciamentos
-- unicos no chat geral e leitura segura de nomes de autores no chat.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. HELPERS SECURITY DEFINER COM SEARCH_PATH FIXO E CHECAGEM DE ATIVO
-- ----------------------------------------------------------------------------
create or replace function public.fn_meu_perfil()
returns public.perfil_usuario
language sql
stable
security definer
set search_path = public
as $$
  select perfil from public.usuarios where id = auth.uid() and ativo = true;
$$;

create or replace function public.fn_eh_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select perfil = 'admin' and ativo = true from public.usuarios where id = auth.uid()),
    false
  );
$$;

create or replace function public.fn_eh_responsavel_do_aluno(p_aluno_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.alunos a
    join public.usuarios u on u.id = a.usuario_id
    where a.id = p_aluno_id
      and a.usuario_id = auth.uid()
      and u.ativo = true
  );
$$;

create or replace function public.fn_usuario_pertence_turma(p_turma_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.fn_eh_admin()
    or exists (
      select 1
      from public.turmas t
      join public.usuarios u on u.id = auth.uid()
      where t.id = p_turma_id
        and t.professor_id = auth.uid()
        and u.ativo = true
    )
    or exists (
      select 1
      from public.matriculas_turma mt
      join public.alunos a on a.id = mt.aluno_id
      join public.usuarios u on u.id = a.usuario_id
      where mt.turma_id = p_turma_id
        and mt.ativa = true
        and a.usuario_id = auth.uid()
        and u.ativo = true
    );
$$;

create or replace function public.fn_sync_autorizacao_imagem()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tipo public.tipo_termo;
begin
  select tipo into v_tipo
  from public.termos_versoes
  where id = new.termo_versao_id;

  if v_tipo = 'uso_imagem' then
    update public.alunos
    set autorizacao_imagem_ativa = new.aceito
    where id = new.aluno_id;
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. RESTRICAO DE COLUNAS EM UPDATES DE NAO-ADMINS (TRIGGERS DE GUARDA)
-- ----------------------------------------------------------------------------

-- 2.1 usuarios: nao-admin so pode alterar telefone_whatsapp e push_token
create or replace function public.fn_guard_usuarios_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.fn_eh_admin() then
    if (
      new.id is distinct from old.id or
      new.nome_completo is distinct from old.nome_completo or
      new.email is distinct from old.email or
      new.perfil is distinct from old.perfil or
      new.ativo is distinct from old.ativo or
      new.criado_em is distinct from old.criado_em
    ) then
      raise exception 'Permissao negada: usuario pode atualizar apenas telefone_whatsapp e push_token.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_usuarios_update on public.usuarios;
create trigger trg_guard_usuarios_update
before update on public.usuarios
for each row execute function public.fn_guard_usuarios_update();

-- 2.2 alunos: responsavel so pode alterar campos de medidas e uniformes
create or replace function public.fn_guard_alunos_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.fn_eh_admin() then
    if (
      new.id is distinct from old.id or
      new.usuario_id is distinct from old.usuario_id or
      new.nome_completo is distinct from old.nome_completo or
      new.data_nascimento is distinct from old.data_nascimento or
      new.status is distinct from old.status or
      new.tipo_plano is distinct from old.tipo_plano or
      new.valor_mensalidade_base is distinct from old.valor_mensalidade_base or
      new.tipo_desconto is distinct from old.tipo_desconto or
      new.valor_desconto is distinct from old.valor_desconto or
      new.dia_vencimento is distinct from old.dia_vencimento or
      new.autorizacao_imagem_ativa is distinct from old.autorizacao_imagem_ativa or
      new.criado_em is distinct from old.criado_em or
      new.inativado_em is distinct from old.inativado_em
    ) then
      raise exception 'Permissao negada: responsavel pode atualizar apenas medidas e tamanhos do aluno.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_alunos_update on public.alunos;
create trigger trg_guard_alunos_update
before update on public.alunos
for each row execute function public.fn_guard_alunos_update();

-- 2.3 mensalidades: responsavel so pode enviar comprovante (nao pode alterar valor/vencimento/pago_em)
create or replace function public.fn_guard_mensalidades_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.fn_eh_admin() then
    if (
      new.id is distinct from old.id or
      new.aluno_id is distinct from old.aluno_id or
      new.competencia is distinct from old.competencia or
      new.valor_cobrado is distinct from old.valor_cobrado or
      new.data_vencimento is distinct from old.data_vencimento or
      new.pix_txid is distinct from old.pix_txid or
      new.pix_payload is distinct from old.pix_payload or
      new.pago_em is distinct from old.pago_em or
      new.validado_por is distinct from old.validado_por or
      new.criado_em is distinct from old.criado_em
    ) then
      raise exception 'Permissao negada: responsavel nao pode alterar valores ou metadados da mensalidade.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_mensalidades_update on public.mensalidades;
create trigger trg_guard_mensalidades_update
before update on public.mensalidades
for each row execute function public.fn_guard_mensalidades_update();

-- 2.4 cobrancas_extras: mesma protecao de colunas financeiras
create or replace function public.fn_guard_cobrancas_extras_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.fn_eh_admin() then
    if (
      new.id is distinct from old.id or
      new.grupo_cobranca_id is distinct from old.grupo_cobranca_id or
      new.aluno_id is distinct from old.aluno_id or
      new.categoria is distinct from old.categoria or
      new.descricao is distinct from old.descricao or
      new.numero_parcela is distinct from old.numero_parcela or
      new.total_parcelas is distinct from old.total_parcelas or
      new.valor_cobrado is distinct from old.valor_cobrado or
      new.data_vencimento is distinct from old.data_vencimento or
      new.pix_txid is distinct from old.pix_txid or
      new.pix_payload is distinct from old.pix_payload or
      new.pago_em is distinct from old.pago_em or
      new.validado_por is distinct from old.validado_por or
      new.criado_em is distinct from old.criado_em
    ) then
      raise exception 'Permissao negada: responsavel nao pode alterar valores ou metadados da cobranca extra.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_cobrancas_extras_update on public.cobrancas_extras;
create trigger trg_guard_cobrancas_extras_update
before update on public.cobrancas_extras
for each row execute function public.fn_guard_cobrancas_extras_update();

-- ----------------------------------------------------------------------------
-- 3. FUNCOES FINANCEIRAS: AUTORIZACAO, VALIDACAO E REVOKE PUBLIC/ANON
-- ----------------------------------------------------------------------------
create or replace function public.fn_calcular_valor_mensalidade(
  p_tipo_plano public.tipo_plano_aluno,
  p_valor_base numeric,
  p_tipo_desconto public.tipo_desconto,
  p_valor_desconto numeric
)
returns numeric
language plpgsql
immutable
as $$
declare
  v_base numeric := greatest(0, coalesce(p_valor_base, 0));
  v_desc numeric := greatest(0, coalesce(p_valor_desconto, 0));
begin
  if p_tipo_plano = 'bolsista_100' then
    return 0;
  elsif p_tipo_plano = 'bolsista_parcial' then
    if p_tipo_desconto = 'fixo' then
      return greatest(0, round(v_base - v_desc, 2));
    elsif p_tipo_desconto = 'percentual' then
      return greatest(0, round(v_base * (1 - least(100, v_desc) / 100.0), 2));
    end if;
  end if;
  return greatest(0, round(v_base, 2));
end;
$$;

create or replace function public.gerar_mensalidades_competencia(p_ano integer, p_mes integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_competencia varchar(7);
  v_inseridos integer := 0;
  v_aluno record;
  v_valor numeric(10,2);
  v_vencimento date;
  v_txid varchar(25);
begin
  if auth.uid() is not null and not public.fn_eh_admin() then
    raise exception 'Acesso negado: somente administradores podem gerar mensalidades.';
  end if;

  if p_mes < 1 or p_mes > 12 or p_ano < 2000 or p_ano > 2100 then
    raise exception 'Competencia invalida: mes deve estar entre 1 e 12 e ano entre 2000 e 2100.';
  end if;

  v_competencia := lpad(p_mes::text, 2, '0') || '/' || p_ano::text;

  for v_aluno in
    select *
    from public.alunos
    where status = 'ativo'
      and tipo_plano in ('pagante', 'bolsista_parcial')
  loop
    v_valor := public.fn_calcular_valor_mensalidade(
      v_aluno.tipo_plano,
      v_aluno.valor_mensalidade_base,
      v_aluno.tipo_desconto,
      v_aluno.valor_desconto
    );

    if v_valor <= 0 then
      continue;
    end if;

    v_vencimento := make_date(p_ano, p_mes, least(v_aluno.dia_vencimento, 28));
    v_txid := 'MENS' || p_ano::text || lpad(p_mes::text, 2, '0') || upper(substr(replace(v_aluno.id::text, '-', ''), 1, 12));

    insert into public.mensalidades (
      aluno_id,
      competencia,
      valor_cobrado,
      data_vencimento,
      status,
      pix_txid
    )
    values (
      v_aluno.id,
      v_competencia,
      v_valor,
      v_vencimento,
      'pendente',
      v_txid
    )
    on conflict (aluno_id, competencia) do nothing;

    if found then
      v_inseridos := v_inseridos + 1;
    end if;
  end loop;

  return v_inseridos;
end;
$$;

create or replace function public.atualizar_cobrancas_vencidas()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.fn_eh_admin() then
    raise exception 'Acesso negado: somente administradores podem atualizar vencimentos.';
  end if;

  update public.mensalidades
  set status = 'vencido'
  where status = 'pendente'
    and data_vencimento < current_date;

  update public.cobrancas_extras
  set status = 'vencido'
  where status = 'pendente'
    and data_vencimento < current_date;
end;
$$;

revoke execute on function public.gerar_mensalidades_competencia(integer, integer) from public, anon;
grant execute on function public.gerar_mensalidades_competencia(integer, integer) to authenticated, service_role;

revoke execute on function public.atualizar_cobrancas_vencidas() from public, anon;
grant execute on function public.atualizar_cobrancas_vencidas() to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. BILHETES DE RIFA: REMOVER DELETE/INSERT IRRESTRITO DO RESPONSAVEL
-- ----------------------------------------------------------------------------
drop policy if exists "Responsavel gerencia bilhetes dos seus alunos" on public.bilhetes_rifa;

create policy "Responsavel ve bilhetes dos seus alunos"
  on public.bilhetes_rifa for select
  to authenticated
  using (public.fn_eh_responsavel_do_aluno(aluno_id));

create policy "Responsavel atualiza venda de bilhetes dos seus alunos"
  on public.bilhetes_rifa for update
  to authenticated
  using (public.fn_eh_responsavel_do_aluno(aluno_id))
  with check (public.fn_eh_responsavel_do_aluno(aluno_id));

-- ----------------------------------------------------------------------------
-- 5. CHAT: VALIDAR chat_ativo, INDICE UNICO NO CHAT GERAL E NOMES DE AUTORES
-- ----------------------------------------------------------------------------
create unique index if not exists uq_chat_silenciamentos_geral_usuario
  on public.chat_silenciamentos(usuario_id)
  where turma_id is null;

create policy "Usuario ve proprio silenciamento no chat"
  on public.chat_silenciamentos for select
  to authenticated
  using (usuario_id = auth.uid());

drop policy if exists "Membros nao silenciados enviam mensagens em turmas ou chat geral" on public.mensagens_chat;
create policy "Membros nao silenciados enviam mensagens em turmas ativas ou chat geral"
  on public.mensagens_chat for insert
  to authenticated
  with check (
    usuario_id = auth.uid()
    and (
      turma_id is null
      or (
        public.fn_usuario_pertence_turma(turma_id)
        and exists (
          select 1 from public.turmas t
          where t.id = mensagens_chat.turma_id
            and t.ativa = true
            and t.chat_ativo = true
        )
      )
    )
    and not exists (
      select 1 from public.chat_silenciamentos cs
      where cs.usuario_id = auth.uid()
        and (
          (mensagens_chat.turma_id is null and cs.turma_id is null)
          or cs.turma_id = mensagens_chat.turma_id
        )
        and (cs.silenciado_ate is null or cs.silenciado_ate > now())
    )
  );

-- RPC segura para exibir nome e papel dos participantes no chat sem expor email/telefone
create or replace function public.fn_autores_chat(p_usuario_ids uuid[])
returns table (
  id uuid,
  nome_completo text,
  perfil public.perfil_usuario
)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, u.nome_completo, u.perfil
  from public.usuarios u
  where u.id = any(p_usuario_ids)
    and exists (
      select 1 from public.usuarios eu
      where eu.id = auth.uid() and eu.ativo = true
    );
$$;

revoke execute on function public.fn_autores_chat(uuid[]) from public, anon;
grant execute on function public.fn_autores_chat(uuid[]) to authenticated, service_role;
