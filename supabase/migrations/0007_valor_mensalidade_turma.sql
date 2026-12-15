-- ============================================================================
-- 0007_valor_mensalidade_turma.sql
-- Permite definir valor padrao da mensalidade por turma (ex: Baby R$ 50, Infantil R$ 100)
-- mantendo descontos individuais ou bolsa no cadastro de cada aluno
-- ============================================================================

alter table public.turmas
  add column if not exists valor_mensalidade_padrao numeric(10,2) not null default 0
  check (valor_mensalidade_padrao >= 0);

-- Atualiza calculo de mensalidade para herdar valor da turma quando o aluno nao tiver
-- valor_mensalidade_base personalizado (> 0), aplicando o desconto individual do aluno
create or replace function public.fn_valor_base_efetivo_aluno(p_aluno_id uuid)
returns numeric
language sql
stable
as $$
  select coalesce(
    nullif(a.valor_mensalidade_base, 0),
    (
      select max(t.valor_mensalidade_padrao)
      from public.matriculas_turma mt
      join public.turmas t on t.id = mt.turma_id
      where mt.aluno_id = a.id and mt.ativa = true
    ),
    0
  )
  from public.alunos a
  where a.id = p_aluno_id;
$$;
