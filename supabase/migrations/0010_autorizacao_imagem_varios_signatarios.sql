-- ============================================================================
-- 0010_autorizacao_imagem_varios_signatarios.sql
-- Com varios usuarios por aluna (aluna maior de idade + responsavel), cada um assina
-- os termos. A autorizacao de uso de imagem passa a valer somente se o ULTIMO aceite de
-- CADA signatario for positivo: uma recusa (ex.: da propria aluna adulta) nao e
-- sobrescrita pelo aceite posterior de outra pessoa.
-- ============================================================================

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
    set autorizacao_imagem_ativa = coalesce((
      select bool_and(ultimo.aceito)
      from (
        select distinct on (ta.usuario_id) ta.aceito
        from public.termos_aceite ta
        join public.termos_versoes tv on tv.id = ta.termo_versao_id
        where ta.aluno_id = new.aluno_id
          and tv.tipo = 'uso_imagem'
        order by ta.usuario_id, ta.aceito_em desc, ta.id
      ) ultimo
    ), false)
    where id = new.aluno_id;
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- Correcao: o aceite do termo de uso de imagem falhava para nao-admins.
-- O gatilho fn_sync_autorizacao_imagem atualiza alunos.autorizacao_imagem_ativa, mas o
-- guarda fn_guard_alunos_update (0006) bloqueava a coluna para qualquer usuario nao-admin
-- (auth.uid() continua preenchido dentro de funcoes security definer), abortando o INSERT
-- em termos_aceite com "Permissao negada". O guarda passa a aceitar a mudanca dessa coluna
-- apenas quando disparada por outro gatilho (pg_trigger_depth() > 1); updates diretos do
-- usuario (profundidade 1) continuam bloqueados.
-- ----------------------------------------------------------------------------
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
      (
        pg_trigger_depth() = 1 and
        new.autorizacao_imagem_ativa is distinct from old.autorizacao_imagem_ativa
      ) or
      new.criado_em is distinct from old.criado_em or
      new.inativado_em is distinct from old.inativado_em
    ) then
      raise exception 'Permissao negada: responsavel pode atualizar apenas medidas e tamanhos do aluno.';
    end if;
  end if;
  return new;
end;
$$;
