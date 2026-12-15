-- ============================================================================
-- 0012_rifas_servidor.sql
-- Rifas persistidas: regras que NAO podem depender so do app.
--  1. Solicitacao de numeros extras so quando a aluna vendeu todos os numeros, sem outra
--     pendente e com a rifa ativa.
--  2. fn_aprovar_solicitacao_rifa: aprovacao atomica (gera os novos numeros, aumenta o total
--     da rifa e marca a solicitacao) - apenas admin.
--  3. fn_resumo_rifa_por_turma: progresso por turma para qualquer usuario, sem expor
--     compradores nem numeros de outras alunas.
--  4. Guarda de colunas em bilhetes: responsavel altera apenas os campos de venda.
-- ============================================================================

-- 1. Solicitacoes
drop policy if exists "Responsavel ou aluna cria solicitacao de numeros extras"
  on public.solicitacoes_numeros_rifa;

create policy "Responsavel ou aluna cria solicitacao de numeros extras"
  on public.solicitacoes_numeros_rifa for insert
  to authenticated
  with check (
    public.fn_eh_responsavel_do_aluno(aluno_id)
    and status = 'pendente'
    and exists (
      select 1 from public.rifas r where r.id = rifa_id and r.status = 'ativa'
    )
    and exists (
      select 1 from public.bilhetes_rifa b
      where b.rifa_id = solicitacoes_numeros_rifa.rifa_id and b.aluno_id = solicitacoes_numeros_rifa.aluno_id
    )
    and not exists (
      select 1 from public.bilhetes_rifa b
      where b.rifa_id = solicitacoes_numeros_rifa.rifa_id
        and b.aluno_id = solicitacoes_numeros_rifa.aluno_id
        and b.status = 'disponivel'
    )
    and not exists (
      select 1 from public.solicitacoes_numeros_rifa s
      where s.rifa_id = solicitacoes_numeros_rifa.rifa_id
        and s.aluno_id = solicitacoes_numeros_rifa.aluno_id
        and s.status = 'pendente'
    )
  );

-- 2. Aprovacao atomica
create or replace function public.fn_aprovar_solicitacao_rifa(p_solicitacao_id uuid)
returns table (faixa_inicio integer, faixa_fim integer, novo_numero_final integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sol public.solicitacoes_numeros_rifa%rowtype;
  v_rifa public.rifas%rowtype;
  v_ini integer;
  v_fim integer;
begin
  if not public.fn_eh_admin() then
    raise exception 'Permissao negada: apenas administradores aprovam solicitacoes.';
  end if;

  select * into v_sol from public.solicitacoes_numeros_rifa where id = p_solicitacao_id for update;
  if not found then
    raise exception 'Solicitacao nao encontrada.';
  end if;
  if v_sol.status <> 'pendente' then
    raise exception 'Solicitacao ja respondida.';
  end if;

  select * into v_rifa from public.rifas where id = v_sol.rifa_id for update;
  if v_rifa.status <> 'ativa' then
    raise exception 'A rifa nao esta ativa.';
  end if;

  v_ini := v_rifa.numero_final + 1;
  v_fim := v_rifa.numero_final + v_sol.quantidade_solicitada;

  insert into public.bilhetes_rifa (rifa_id, numero, aluno_id)
  select v_rifa.id, n, v_sol.aluno_id from generate_series(v_ini, v_fim) as n;

  update public.rifas set numero_final = v_fim where id = v_rifa.id;

  update public.solicitacoes_numeros_rifa
  set status = 'aprovada',
      numero_inicial_gerado = v_ini,
      numero_final_gerado = v_fim,
      respondido_em = now(),
      respondido_por = auth.uid()
  where id = v_sol.id;

  return query select v_ini, v_fim, v_fim;
end;
$$;

revoke execute on function public.fn_aprovar_solicitacao_rifa(uuid) from public, anon;
grant execute on function public.fn_aprovar_solicitacao_rifa(uuid) to authenticated;

-- 3. Resumo por turma (somente agregados)
create or replace function public.fn_resumo_rifa_por_turma(p_rifa_id uuid)
returns table (turma_nome text, total integer, vendidos integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(t.nome, 'Sem turma') as turma_nome,
    count(*)::integer as total,
    count(*) filter (where b.status = 'vendido')::integer as vendidos
  from public.bilhetes_rifa b
  left join lateral (
    select tu.nome
    from public.matriculas_turma mt
    join public.turmas tu on tu.id = mt.turma_id
    where mt.aluno_id = b.aluno_id and mt.ativa = true
    order by tu.nome
    limit 1
  ) t on true
  where b.rifa_id = p_rifa_id
    and auth.uid() is not null
  group by coalesce(t.nome, 'Sem turma')
  order by 1;
$$;

revoke execute on function public.fn_resumo_rifa_por_turma(uuid) from public, anon;
grant execute on function public.fn_resumo_rifa_por_turma(uuid) to authenticated;

-- 4. Guarda de colunas em bilhetes
create or replace function public.fn_guard_bilhetes_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.fn_eh_admin() then
    if (
      new.id is distinct from old.id or
      new.rifa_id is distinct from old.rifa_id or
      new.numero is distinct from old.numero or
      new.aluno_id is distinct from old.aluno_id or
      new.acerto_id is distinct from old.acerto_id
    ) then
      raise exception 'Permissao negada: responsavel pode alterar apenas os dados de venda do bilhete.';
    end if;
    if old.acerto_id is not null then
      raise exception 'Este numero ja foi incluido em um acerto e nao pode mais ser alterado.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_bilhetes_update on public.bilhetes_rifa;
create trigger trg_guard_bilhetes_update
before update on public.bilhetes_rifa
for each row execute function public.fn_guard_bilhetes_update();
