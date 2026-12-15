-- ============================================================================
-- 0005_aluna_e_rifas_extras.sql
-- 1. Adiciona perfil 'aluna' no RBAC (visao sem pagamentos)
-- 2. Adiciona tabela solicitacoes_numeros_rifa para pedidos de numeros extras
-- ============================================================================

alter type public.perfil_usuario add value if not exists 'aluna';

create type public.status_solicitacao_rifa as enum ('pendente', 'aprovada', 'recusada');

create table if not exists public.solicitacoes_numeros_rifa (
  id uuid primary key default gen_random_uuid(),
  rifa_id uuid not null references public.rifas(id) on delete cascade,
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  quantidade_solicitada integer not null check (quantidade_solicitada > 0),
  status public.status_solicitacao_rifa not null default 'pendente',
  numero_inicial_gerado integer,
  numero_final_gerado integer,
  solicitado_em timestamptz not null default now(),
  respondido_em timestamptz,
  respondido_por uuid references public.usuarios(id) on delete set null
);

create index if not exists idx_solicitacoes_rifa_status
  on public.solicitacoes_numeros_rifa(rifa_id, status);

alter table public.solicitacoes_numeros_rifa enable row level security;

create policy "Admin acesso total solicitacoes_numeros_rifa"
  on public.solicitacoes_numeros_rifa for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Responsavel ou aluna ve proprias solicitacoes de rifa"
  on public.solicitacoes_numeros_rifa for select
  to authenticated using (public.fn_eh_responsavel_do_aluno(aluno_id));

create policy "Responsavel ou aluna cria solicitacao de numeros extras"
  on public.solicitacoes_numeros_rifa for insert
  to authenticated
  with check (
    public.fn_eh_responsavel_do_aluno(aluno_id)
    and status = 'pendente'
  );
