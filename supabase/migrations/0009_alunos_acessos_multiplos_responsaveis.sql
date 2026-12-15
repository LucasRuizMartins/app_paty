-- ============================================================================
-- 0009_alunos_acessos_multiplos_responsaveis.sql
-- Uma aluna pode ter mais de um usuario com acesso completo (ex.: aluna maior de
-- idade, que e a propria responsavel, e o responsavel/pagador que continua
-- acompanhando). alunos.usuario_id permanece como TITULAR (responsavel financeiro);
-- alunos_acessos lista TODOS os usuarios com acesso, incluindo o titular.
-- ============================================================================

create table if not exists public.alunos_acessos (
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (aluno_id, usuario_id)
);

create index if not exists idx_alunos_acessos_usuario on public.alunos_acessos(usuario_id);

alter table public.alunos_acessos enable row level security;

create policy "Admin acesso total alunos_acessos"
  on public.alunos_acessos for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Usuario ve seus proprios acessos a alunos"
  on public.alunos_acessos for select
  to authenticated using (usuario_id = auth.uid());

-- Backfill: todo titular atual ja tem acesso
insert into public.alunos_acessos (aluno_id, usuario_id)
select id, usuario_id from public.alunos
on conflict do nothing;

-- Mantem o titular sincronizado em alunos_acessos
create or replace function public.fn_sync_titular_aluno_acesso()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and old.usuario_id is distinct from new.usuario_id then
    delete from public.alunos_acessos
    where aluno_id = new.id and usuario_id = old.usuario_id;
  end if;
  insert into public.alunos_acessos (aluno_id, usuario_id)
  values (new.id, new.usuario_id)
  on conflict (aluno_id, usuario_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_sync_titular_aluno_acesso on public.alunos;
create trigger trg_sync_titular_aluno_acesso
after insert or update of usuario_id on public.alunos
for each row execute function public.fn_sync_titular_aluno_acesso();

-- Acesso = qualquer usuario ativo listado em alunos_acessos
create or replace function public.fn_eh_responsavel_do_aluno(p_aluno_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.alunos_acessos ac
    join public.usuarios u on u.id = ac.usuario_id
    where ac.aluno_id = p_aluno_id
      and ac.usuario_id = auth.uid()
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
      join public.alunos_acessos ac on ac.aluno_id = mt.aluno_id
      join public.usuarios u on u.id = ac.usuario_id
      where mt.turma_id = p_turma_id
        and mt.ativa = true
        and ac.usuario_id = auth.uid()
        and u.ativo = true
    );
$$;

-- Politicas diretas sobre alunos passam a usar o acesso (nao apenas o titular)
drop policy if exists "Responsavel ve seus alunos" on public.alunos;
create policy "Responsavel ve seus alunos"
  on public.alunos for select
  to authenticated using (public.fn_eh_responsavel_do_aluno(id));

drop policy if exists "Responsavel atualiza medidas de seus alunos" on public.alunos;
create policy "Responsavel atualiza medidas de seus alunos"
  on public.alunos for update
  to authenticated
  using (public.fn_eh_responsavel_do_aluno(id))
  with check (public.fn_eh_responsavel_do_aluno(id));
