-- ============================================================================
-- 0008_convites_username_criptografia.sql
-- 1. Suporte a nome de usuario unico (username) em public.usuarios
-- 2. Colunas cifradas (AES-256-GCM) + Blind Index (HMAC-SHA256) para PII
-- 3. Tabela public.convites_cadastro com token hasheado (SHA-256) e uso unico
-- ============================================================================

-- 1. Username unico e colunas cifradas em usuarios
alter table public.usuarios
  add column if not exists username varchar(30),
  add column if not exists telefone_whatsapp_enc text,
  add column if not exists telefone_whatsapp_hash text,
  add column if not exists email_enc text;

alter table public.usuarios
  drop constraint if exists chk_usuarios_username_formato;

alter table public.usuarios
  add constraint chk_usuarios_username_formato check (
    username is null
    or (
      username ~ '^[a-z0-9._]{3,30}$'
      and username !~ '^[._]|[._]$'
      and position('..' in username) = 0
    )
  );

create unique index if not exists uq_usuarios_username_lower
  on public.usuarios (lower(username))
  where username is not null;

create index if not exists idx_usuarios_telefone_hash
  on public.usuarios (telefone_whatsapp_hash)
  where telefone_whatsapp_hash is not null;

-- 2. Colunas cifradas adicionais para PII de alunos
alter table public.alunos
  add column if not exists data_nascimento_enc text,
  add column if not exists medidas_enc text;

-- 3. Atualiza trigger de guarda de usuarios para proteger username e campos cifrados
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
      new.username is distinct from old.username or
      new.email is distinct from old.email or
      new.email_enc is distinct from old.email_enc or
      new.telefone_whatsapp_enc is distinct from old.telefone_whatsapp_enc or
      new.telefone_whatsapp_hash is distinct from old.telefone_whatsapp_hash or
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

-- 4. Tabela de convites de cadastro via link WhatsApp (somente token_hash armazenado)
create table if not exists public.convites_cadastro (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  telefone_whatsapp_enc text not null,
  telefone_whatsapp_hash text not null,
  telefone_whatsapp_mascara varchar(30) not null,
  nome_responsavel_enc text,
  perfil_destino public.perfil_usuario not null default 'aluno_responsavel',
  aluno_ids uuid[] not null default '{}',
  expira_em timestamptz not null,
  usado_em timestamptz,
  usado_por uuid references public.usuarios(id) on delete set null,
  revogado_em timestamptz,
  criado_por uuid not null references public.usuarios(id) on delete restrict,
  criado_em timestamptz not null default now(),
  constraint chk_convite_expira_apos_criacao check (expira_em > criado_em)
);

create index if not exists idx_convites_cadastro_telefone_hash
  on public.convites_cadastro (telefone_whatsapp_hash);

create index if not exists idx_convites_cadastro_ativos
  on public.convites_cadastro (expira_em desc)
  where usado_em is null and revogado_em is null;

alter table public.convites_cadastro enable row level security;

create policy "Somente admin gerencia convites_cadastro"
  on public.convites_cadastro for all
  to authenticated
  using (public.fn_eh_admin())
  with check (public.fn_eh_admin());
