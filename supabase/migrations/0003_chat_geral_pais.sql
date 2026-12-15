-- ============================================================================
-- 0003_chat_geral_pais.sql
-- Permite Chat Geral para os Pais (turma_id IS NULL) alem dos chats por turma
-- ============================================================================

alter table public.mensagens_chat
  alter column turma_id drop not null;

alter table public.chat_silenciamentos
  alter column turma_id drop not null;

-- Indice para consulta rapida do chat geral (turma_id IS NULL)
create index if not exists idx_mensagens_chat_geral
  on public.mensagens_chat(criado_em desc)
  where turma_id is null;

-- Atualiza policies de leitura e envio para suportar sala geral dos pais (turma_id IS NULL)
drop policy if exists "Membros da turma leem mensagens" on public.mensagens_chat;
create policy "Membros da turma ou pais no chat geral leem mensagens"
  on public.mensagens_chat for select
  to authenticated
  using (
    turma_id is null
    or public.fn_usuario_pertence_turma(turma_id)
  );

drop policy if exists "Membros nao silenciados enviam mensagens" on public.mensagens_chat;
create policy "Membros nao silenciados enviam mensagens em turmas ou chat geral"
  on public.mensagens_chat for insert
  to authenticated
  with check (
    usuario_id = auth.uid()
    and (
      turma_id is null
      or public.fn_usuario_pertence_turma(turma_id)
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
