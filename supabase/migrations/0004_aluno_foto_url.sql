-- ============================================================================
-- 0004_aluno_foto_url.sql
-- Adiciona coluna foto_url na tabela alunos para exibicao nos cards e turmas
-- ============================================================================

alter table public.alunos
  add column if not exists foto_url text;
