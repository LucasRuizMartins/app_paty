-- ============================================================================
-- 0011_alunos_titular_opcional.sql
-- A administradora cadastra a aluna ANTES de o responsavel ter conta. alunos.usuario_id
-- (titular/responsavel financeiro) passa a ser opcional: o primeiro responsavel que
-- aceitar o convite vinculado a aluna vira o titular (feito pela API de convites).
-- ============================================================================

alter table public.alunos alter column usuario_id drop not null;

-- Sincronizacao do titular tolera usuario_id nulo
create or replace function public.fn_sync_titular_aluno_acesso()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and old.usuario_id is not null
     and old.usuario_id is distinct from new.usuario_id then
    delete from public.alunos_acessos
    where aluno_id = new.id and usuario_id = old.usuario_id;
  end if;
  if new.usuario_id is not null then
    insert into public.alunos_acessos (aluno_id, usuario_id)
    values (new.id, new.usuario_id)
    on conflict (aluno_id, usuario_id) do nothing;
  end if;
  return new;
end;
$$;
