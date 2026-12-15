-- ============================================================================
-- 0002_rls_policies.sql
-- Row Level Security (RBAC) + Buckets de Storage (Supabase)
-- ============================================================================

-- Helper: retorna perfil do usuario autenticado
create or replace function public.fn_meu_perfil()
returns public.perfil_usuario
language sql
stable
security definer
as $$
  select perfil from public.usuarios where id = auth.uid();
$$;

create or replace function public.fn_eh_admin()
returns boolean
language sql
stable
security definer
as $$
  select coalesce((select perfil = 'admin' from public.usuarios where id = auth.uid()), false);
$$;

create or replace function public.fn_eh_responsavel_do_aluno(p_aluno_id uuid)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.alunos a
    where a.id = p_aluno_id and a.usuario_id = auth.uid()
  );
$$;

create or replace function public.fn_usuario_pertence_turma(p_turma_id uuid)
returns boolean
language sql
stable
security definer
as $$
  select
    public.fn_eh_admin()
    or exists (
      select 1 from public.turmas t
      where t.id = p_turma_id and t.professor_id = auth.uid()
    )
    or exists (
      select 1
      from public.matriculas_turma mt
      join public.alunos a on a.id = mt.aluno_id
      where mt.turma_id = p_turma_id
        and mt.ativa = true
        and a.usuario_id = auth.uid()
    );
$$;

-- Habilitar RLS em todas as tabelas
alter table public.configuracoes_escola enable row level security;
alter table public.usuarios enable row level security;
alter table public.alunos enable row level security;
alter table public.termos_versoes enable row level security;
alter table public.termos_aceite enable row level security;
alter table public.turmas enable row level security;
alter table public.matriculas_turma enable row level security;
alter table public.grade_horaria enable row level security;
alter table public.eventos_calendario enable row level security;
alter table public.mensalidades enable row level security;
alter table public.cobrancas_extras enable row level security;
alter table public.despesas enable row level security;
alter table public.outras_receitas enable row level security;
alter table public.rifas enable row level security;
alter table public.bilhetes_rifa enable row level security;
alter table public.acertos_rifa enable row level security;
alter table public.avisos enable row level security;
alter table public.albuns enable row level security;
alter table public.fotos enable row level security;
alter table public.mensagens_chat enable row level security;
alter table public.chat_silenciamentos enable row level security;

-- ----------------------------------------------------------------------------
-- configuracoes_escola
-- ----------------------------------------------------------------------------
create policy "Autenticados leem configuracoes da escola (para BR Code Pix)"
  on public.configuracoes_escola for select
  to authenticated using (true);

create policy "Somente admin gerencia configuracoes"
  on public.configuracoes_escola for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

-- ----------------------------------------------------------------------------
-- usuarios
-- ----------------------------------------------------------------------------
create policy "Admin acesso total usuarios"
  on public.usuarios for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Usuario ve e atualiza proprio perfil"
  on public.usuarios for select
  to authenticated using (id = auth.uid());

create policy "Usuario atualiza proprio telefone e push_token"
  on public.usuarios for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and perfil = public.fn_meu_perfil());

-- ----------------------------------------------------------------------------
-- alunos
-- ----------------------------------------------------------------------------
create policy "Admin acesso total alunos"
  on public.alunos for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Responsavel ve seus alunos"
  on public.alunos for select
  to authenticated using (usuario_id = auth.uid());

create policy "Responsavel atualiza medidas de seus alunos"
  on public.alunos for update
  to authenticated
  using (usuario_id = auth.uid())
  with check (usuario_id = auth.uid());

-- ----------------------------------------------------------------------------
-- termos_versoes & termos_aceite
-- ----------------------------------------------------------------------------
create policy "Autenticados leem versoes de termos"
  on public.termos_versoes for select
  to authenticated using (true);

create policy "Admin gerencia versoes de termos"
  on public.termos_versoes for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Admin ve todos aceites"
  on public.termos_aceite for select
  to authenticated using (public.fn_eh_admin());

create policy "Responsavel ve aceites dos seus alunos"
  on public.termos_aceite for select
  to authenticated using (usuario_id = auth.uid() or public.fn_eh_responsavel_do_aluno(aluno_id));

create policy "Responsavel registra aceite para seus alunos"
  on public.termos_aceite for insert
  to authenticated
  with check (usuario_id = auth.uid() and public.fn_eh_responsavel_do_aluno(aluno_id));

-- ----------------------------------------------------------------------------
-- turmas, matriculas_turma, grade_horaria, eventos_calendario
-- ----------------------------------------------------------------------------
create policy "Admin acesso total turmas"
  on public.turmas for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Usuarios veem turmas em que participam"
  on public.turmas for select
  to authenticated using (public.fn_usuario_pertence_turma(id));

create policy "Admin acesso total matriculas"
  on public.matriculas_turma for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Responsavel ve matriculas dos seus alunos"
  on public.matriculas_turma for select
  to authenticated using (public.fn_eh_responsavel_do_aluno(aluno_id));

create policy "Admin acesso total grade"
  on public.grade_horaria for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Usuarios veem grade das suas turmas"
  on public.grade_horaria for select
  to authenticated using (public.fn_usuario_pertence_turma(turma_id));

create policy "Admin acesso total eventos"
  on public.eventos_calendario for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Usuarios veem eventos gerais ou da sua turma"
  on public.eventos_calendario for select
  to authenticated using (turma_id is null or public.fn_usuario_pertence_turma(turma_id));

-- ----------------------------------------------------------------------------
-- Financeiro: mensalidades, cobrancas_extras, despesas, outras_receitas
-- ----------------------------------------------------------------------------
create policy "Admin acesso total mensalidades"
  on public.mensalidades for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Responsavel ve mensalidades dos seus alunos"
  on public.mensalidades for select
  to authenticated using (public.fn_eh_responsavel_do_aluno(aluno_id));

create policy "Responsavel envia comprovante em mensalidade aberta"
  on public.mensalidades for update
  to authenticated
  using (
    public.fn_eh_responsavel_do_aluno(aluno_id)
    and status in ('pendente', 'vencido')
  )
  with check (
    public.fn_eh_responsavel_do_aluno(aluno_id)
    and status = 'em_analise'
  );

create policy "Admin acesso total cobrancas_extras"
  on public.cobrancas_extras for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Responsavel ve cobrancas extras dos seus alunos"
  on public.cobrancas_extras for select
  to authenticated using (public.fn_eh_responsavel_do_aluno(aluno_id));

create policy "Responsavel envia comprovante em cobranca extra aberta"
  on public.cobrancas_extras for update
  to authenticated
  using (
    public.fn_eh_responsavel_do_aluno(aluno_id)
    and status in ('pendente', 'vencido')
  )
  with check (
    public.fn_eh_responsavel_do_aluno(aluno_id)
    and status = 'em_analise'
  );

create policy "Somente admin gerencia despesas"
  on public.despesas for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Somente admin gerencia outras_receitas"
  on public.outras_receitas for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

-- ----------------------------------------------------------------------------
-- Rifas (V2)
-- ----------------------------------------------------------------------------
create policy "Admin acesso total rifas"
  on public.rifas for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Autenticados veem rifas"
  on public.rifas for select
  to authenticated using (true);

create policy "Admin acesso total bilhetes"
  on public.bilhetes_rifa for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Responsavel gerencia bilhetes dos seus alunos"
  on public.bilhetes_rifa for all
  to authenticated
  using (public.fn_eh_responsavel_do_aluno(aluno_id))
  with check (public.fn_eh_responsavel_do_aluno(aluno_id));

create policy "Admin acesso total acertos_rifa"
  on public.acertos_rifa for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Responsavel ve e envia acertos_rifa dos seus alunos"
  on public.acertos_rifa for select
  to authenticated using (public.fn_eh_responsavel_do_aluno(aluno_id));

create policy "Responsavel cria acerto_rifa"
  on public.acertos_rifa for insert
  to authenticated
  with check (public.fn_eh_responsavel_do_aluno(aluno_id) and status = 'em_analise');

-- ----------------------------------------------------------------------------
-- Avisos, Albuns, Fotos, Chat
-- ----------------------------------------------------------------------------
create policy "Admin acesso total avisos"
  on public.avisos for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Usuarios veem avisos gerais ou das suas turmas"
  on public.avisos for select
  to authenticated using (turma_id is null or public.fn_usuario_pertence_turma(turma_id));

create policy "Admin acesso total albuns"
  on public.albuns for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Autenticados veem albuns publicados"
  on public.albuns for select
  to authenticated using (publicado = true);

create policy "Admin acesso total fotos"
  on public.fotos for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Autenticados veem fotos de albuns publicados"
  on public.fotos for select
  to authenticated using (
    exists (select 1 from public.albuns a where a.id = album_id and a.publicado = true)
  );

create policy "Admin acesso total mensagens_chat"
  on public.mensagens_chat for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

create policy "Membros da turma leem mensagens"
  on public.mensagens_chat for select
  to authenticated using (public.fn_usuario_pertence_turma(turma_id));

create policy "Membros nao silenciados enviam mensagens"
  on public.mensagens_chat for insert
  to authenticated
  with check (
    usuario_id = auth.uid()
    and public.fn_usuario_pertence_turma(turma_id)
    and not exists (
      select 1 from public.chat_silenciamentos cs
      where cs.turma_id = mensagens_chat.turma_id
        and cs.usuario_id = auth.uid()
        and (cs.silenciado_ate is null or cs.silenciado_ate > now())
    )
  );

create policy "Somente admin gerencia silenciamentos"
  on public.chat_silenciamentos for all
  to authenticated using (public.fn_eh_admin()) with check (public.fn_eh_admin());

-- ----------------------------------------------------------------------------
-- STORAGE BUCKETS (Supabase Storage)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values
  ('comprovantes', 'comprovantes', false),
  ('albuns', 'albuns', false)
on conflict (id) do nothing;

-- Comprovantes: cada usuario sobe apenas na pasta com seu auth.uid(); Admin le tudo
create policy "Usuario sobe comprovante na propria pasta"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'comprovantes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Usuario le proprios comprovantes ou admin le todos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'comprovantes'
    and (
      public.fn_eh_admin()
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- Albuns: somente admin envia/apaga; autenticados visualizam
create policy "Admin gerencia fotos de albuns"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'albuns' and public.fn_eh_admin())
  with check (bucket_id = 'albuns' and public.fn_eh_admin());

create policy "Autenticados visualizam fotos de albuns"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'albuns');
