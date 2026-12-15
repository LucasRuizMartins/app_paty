-- ============================================================================
-- 0001_schema_inicial.sql
-- Escola de Ballet - Schema Relacional Completo (PostgreSQL / Supabase)
-- Baseado na Especificacao Tecnica v1.1 (Aprovada)
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. ENUMS
-- ----------------------------------------------------------------------------
create type public.perfil_usuario as enum ('admin', 'aluno_responsavel', 'professor');
create type public.status_aluno as enum ('ativo', 'inativo');
create type public.tipo_plano_aluno as enum ('pagante', 'bolsista_100', 'bolsista_parcial');
create type public.tipo_desconto as enum ('fixo', 'percentual');
create type public.tipo_termo as enum ('uso_imagem', 'regulamento_interno');
create type public.tipo_evento_calendario as enum ('ensaio_extra', 'passagem_palco', 'recesso_feriado', 'apresentacao');
create type public.status_cobranca as enum ('pendente', 'em_analise', 'pago', 'vencido', 'cancelado');
create type public.categoria_cobranca_extra as enum ('figurino', 'taxa_evento', 'ingresso', 'outro');
create type public.categoria_despesa as enum ('aluguel', 'costureira_figurinos', 'professores', 'manutencao', 'luz_agua', 'outros');
create type public.status_rifa as enum ('ativa', 'encerrada', 'sorteada');
create type public.status_bilhete_rifa as enum ('disponivel', 'vendido');
create type public.status_acerto_rifa as enum ('em_analise', 'confirmado', 'rejeitado');

-- ----------------------------------------------------------------------------
-- 2. TABELAS PRINCIPAIS
-- ----------------------------------------------------------------------------

-- 2.1 configuracoes_escola
create table public.configuracoes_escola (
  id uuid primary key default gen_random_uuid(),
  nome_escola text not null,
  pix_chave text not null default '',
  pix_nome_recebedor varchar(25) not null default '',
  pix_cidade_recebedor varchar(15) not null default '',
  whatsapp_template_cobranca text not null default
    'Olá {nome_responsavel}, tudo bem? Identificamos uma pendência referente a {descricao} do(a) aluno(a) {nome_aluno}, no valor de {valor}, com vencimento em {vencimento}. Você pode gerar o Pix Copia e Cola e enviar o comprovante diretamente pelo aplicativo da escola.',
  atualizado_em timestamptz not null default now()
);

-- 2.2 usuarios (espelha auth.users)
create table public.usuarios (
  id uuid primary key references auth.users(id) on delete cascade,
  nome_completo text not null,
  email text not null unique,
  telefone_whatsapp varchar(20),
  perfil public.perfil_usuario not null default 'aluno_responsavel',
  push_token text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create index idx_usuarios_perfil on public.usuarios(perfil);

-- 2.3 alunos (suporta 1:N entre usuario responsavel e filhos)
create table public.alunos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.usuarios(id) on delete restrict,
  nome_completo text not null,
  data_nascimento date not null,
  status public.status_aluno not null default 'ativo',
  tipo_plano public.tipo_plano_aluno not null default 'pagante',
  valor_mensalidade_base numeric(10,2) not null default 0 check (valor_mensalidade_base >= 0),
  tipo_desconto public.tipo_desconto,
  valor_desconto numeric(10,2) check (valor_desconto is null or valor_desconto >= 0),
  dia_vencimento smallint not null default 10 check (dia_vencimento between 1 and 28),
  autorizacao_imagem_ativa boolean not null default false,
  medida_altura_cm numeric(5,1),
  medida_busto_cm numeric(5,1),
  medida_cintura_cm numeric(5,1),
  medida_quadril_cm numeric(5,1),
  tamanho_collant varchar(20),
  numeracao_sapatilha varchar(10),
  medidas_atualizadas_em timestamptz,
  criado_em timestamptz not null default now(),
  inativado_em timestamptz,
  constraint chk_bolsista_parcial_desconto check (
    tipo_plano <> 'bolsista_parcial'
    or (tipo_desconto is not null and valor_desconto is not null)
  ),
  constraint chk_percentual_valido check (
    tipo_desconto <> 'percentual'
    or (valor_desconto >= 0 and valor_desconto <= 100)
  )
);

create index idx_alunos_usuario on public.alunos(usuario_id);
create index idx_alunos_status on public.alunos(status);

-- 2.4 termos_versoes
create table public.termos_versoes (
  id uuid primary key default gen_random_uuid(),
  tipo public.tipo_termo not null,
  versao varchar(20) not null,
  conteudo_texto text not null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (tipo, versao)
);

create unique index uq_termos_versoes_ativo_por_tipo
  on public.termos_versoes(tipo)
  where ativo = true;

-- 2.5 termos_aceite (auditoria LGPD por usuario + aluno)
create table public.termos_aceite (
  id uuid primary key default gen_random_uuid(),
  termo_versao_id uuid not null references public.termos_versoes(id) on delete restrict,
  usuario_id uuid not null references public.usuarios(id) on delete restrict,
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  aceito boolean not null,
  aceito_em timestamptz not null default now(),
  ip_origem inet,
  user_agent_dispositivo text
);

create index idx_termos_aceite_aluno on public.termos_aceite(aluno_id, aceito_em desc);
create index idx_termos_aceite_usuario on public.termos_aceite(usuario_id);

-- 2.6 turmas (professor_id preparado para uso futuro)
create table public.turmas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  professor_id uuid references public.usuarios(id) on delete set null,
  faixa_etaria_restrita boolean not null default false,
  chat_ativo boolean not null default true,
  ativa boolean not null default true,
  criado_em timestamptz not null default now()
);

-- 2.7 matriculas_turma (N:N)
create table public.matriculas_turma (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  turma_id uuid not null references public.turmas(id) on delete cascade,
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (aluno_id, turma_id)
);

create index idx_matriculas_turma_turma on public.matriculas_turma(turma_id) where ativa = true;

-- 2.8 grade_horaria
create table public.grade_horaria (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas(id) on delete cascade,
  dia_semana smallint not null check (dia_semana between 0 and 6),
  hora_inicio time not null,
  hora_fim time not null,
  sala text,
  constraint chk_grade_horario check (hora_fim > hora_inicio)
);

create index idx_grade_horaria_turma on public.grade_horaria(turma_id, dia_semana);

-- 2.9 eventos_calendario
create table public.eventos_calendario (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid references public.turmas(id) on delete cascade,
  tipo public.tipo_evento_calendario not null,
  titulo text not null,
  descricao text,
  data_inicio timestamptz not null,
  data_fim timestamptz not null,
  altera_grade_normal boolean not null default false,
  local text,
  criado_em timestamptz not null default now(),
  constraint chk_evento_periodo check (data_fim >= data_inicio)
);

create index idx_eventos_calendario_inicio on public.eventos_calendario(data_inicio);

-- 2.10 mensalidades (valor_cobrado imutavel por competencia)
create table public.mensalidades (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.alunos(id) on delete restrict,
  competencia varchar(7) not null check (competencia ~ '^(0[1-9]|1[0-2])/[0-9]{4}$'),
  valor_cobrado numeric(10,2) not null check (valor_cobrado >= 0),
  data_vencimento date not null,
  status public.status_cobranca not null default 'pendente',
  pix_txid varchar(25),
  pix_payload text,
  comprovante_url text,
  comprovante_enviado_em timestamptz,
  pago_em timestamptz,
  validado_por uuid references public.usuarios(id) on delete set null,
  motivo_rejeicao text,
  criado_em timestamptz not null default now(),
  unique (aluno_id, competencia)
);

create index idx_mensalidades_status_vencimento on public.mensalidades(status, data_vencimento);
create index idx_mensalidades_competencia on public.mensalidades(competencia);

-- 2.11 cobrancas_extras (figurinos, taxas de espetaculo, ingressos)
create table public.cobrancas_extras (
  id uuid primary key default gen_random_uuid(),
  grupo_cobranca_id uuid not null default gen_random_uuid(),
  aluno_id uuid not null references public.alunos(id) on delete restrict,
  categoria public.categoria_cobranca_extra not null,
  descricao text not null,
  numero_parcela smallint not null default 1 check (numero_parcela >= 1),
  total_parcelas smallint not null default 1 check (total_parcelas >= numero_parcela),
  valor_cobrado numeric(10,2) not null check (valor_cobrado > 0),
  data_vencimento date not null,
  status public.status_cobranca not null default 'pendente',
  pix_txid varchar(25),
  pix_payload text,
  comprovante_url text,
  comprovante_enviado_em timestamptz,
  pago_em timestamptz,
  validado_por uuid references public.usuarios(id) on delete set null,
  motivo_rejeicao text,
  criado_em timestamptz not null default now()
);

create index idx_cobrancas_extras_aluno on public.cobrancas_extras(aluno_id, status);
create index idx_cobrancas_extras_grupo on public.cobrancas_extras(grupo_cobranca_id);
create index idx_cobrancas_extras_vencimento on public.cobrancas_extras(status, data_vencimento);

-- 2.12 despesas
create table public.despesas (
  id uuid primary key default gen_random_uuid(),
  categoria public.categoria_despesa not null,
  descricao text not null,
  valor numeric(10,2) not null check (valor > 0),
  data_despesa date not null,
  comprovante_url text,
  criado_por uuid not null references public.usuarios(id) on delete restrict,
  criado_em timestamptz not null default now()
);

create index idx_despesas_data on public.despesas(data_despesa);

-- 2.13 outras_receitas
create table public.outras_receitas (
  id uuid primary key default gen_random_uuid(),
  descricao text not null,
  valor numeric(10,2) not null check (valor > 0),
  data_recebimento date not null,
  criado_por uuid not null references public.usuarios(id) on delete restrict,
  criado_em timestamptz not null default now()
);

create index idx_outras_receitas_data on public.outras_receitas(data_recebimento);

-- 2.14 rifas (V2)
create table public.rifas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  premio text not null,
  valor_bilhete numeric(10,2) not null check (valor_bilhete > 0),
  data_sorteio date not null,
  numero_inicial integer not null,
  numero_final integer not null,
  status public.status_rifa not null default 'ativa',
  criado_em timestamptz not null default now(),
  constraint chk_rifa_intervalo check (numero_final >= numero_inicial)
);

-- 2.15 acertos_rifa (V2)
create table public.acertos_rifa (
  id uuid primary key default gen_random_uuid(),
  rifa_id uuid not null references public.rifas(id) on delete cascade,
  aluno_id uuid not null references public.alunos(id) on delete restrict,
  quantidade_bilhetes integer not null check (quantidade_bilhetes > 0),
  valor_total numeric(10,2) not null check (valor_total > 0),
  status public.status_acerto_rifa not null default 'em_analise',
  comprovante_url text not null,
  validado_por uuid references public.usuarios(id) on delete set null,
  validado_em timestamptz,
  motivo_rejeicao text,
  criado_em timestamptz not null default now()
);

create index idx_acertos_rifa_status on public.acertos_rifa(status, validado_em);

-- 2.16 bilhetes_rifa (V2)
create table public.bilhetes_rifa (
  id uuid primary key default gen_random_uuid(),
  rifa_id uuid not null references public.rifas(id) on delete cascade,
  numero integer not null,
  aluno_id uuid not null references public.alunos(id) on delete restrict,
  status public.status_bilhete_rifa not null default 'disponivel',
  comprador_nome text,
  comprador_contato text,
  acerto_id uuid references public.acertos_rifa(id) on delete set null,
  vendido_em timestamptz,
  unique (rifa_id, numero)
);

create index idx_bilhetes_rifa_aluno on public.bilhetes_rifa(rifa_id, aluno_id);

-- 2.17 avisos
create table public.avisos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  conteudo text not null,
  turma_id uuid references public.turmas(id) on delete cascade,
  criado_por uuid not null references public.usuarios(id) on delete restrict,
  criado_em timestamptz not null default now()
);

create index idx_avisos_criado_em on public.avisos(criado_em desc);

-- 2.18 albuns (V2)
create table public.albuns (
  id uuid primary key default gen_random_uuid(),
  ano smallint not null,
  titulo_evento text not null,
  capa_url text,
  publicado boolean not null default true,
  criado_em timestamptz not null default now()
);

create index idx_albuns_ano on public.albuns(ano desc, criado_em desc);

-- 2.19 fotos (V2)
create table public.fotos (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.albuns(id) on delete cascade,
  url_original text not null,
  url_thumbnail text not null,
  criado_em timestamptz not null default now()
);

create index idx_fotos_album on public.fotos(album_id, criado_em);

-- 2.20 mensagens_chat (V2)
create table public.mensagens_chat (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas(id) on delete cascade,
  usuario_id uuid not null references public.usuarios(id) on delete restrict,
  conteudo text not null,
  removida_por_moderacao boolean not null default false,
  moderada_por uuid references public.usuarios(id) on delete set null,
  criado_em timestamptz not null default now()
);

create index idx_mensagens_chat_turma on public.mensagens_chat(turma_id, criado_em desc);

-- 2.21 chat_silenciamentos (V2)
create table public.chat_silenciamentos (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas(id) on delete cascade,
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  silenciado_ate timestamptz,
  criado_por uuid not null references public.usuarios(id) on delete restrict,
  criado_em timestamptz not null default now(),
  unique (turma_id, usuario_id)
);

-- ----------------------------------------------------------------------------
-- 3. TRIGGERS DE INTEGRIDADE
-- ----------------------------------------------------------------------------

-- Sincroniza alunos.autorizacao_imagem_ativa sempre que houver novo aceite de uso_imagem
create or replace function public.fn_sync_autorizacao_imagem()
returns trigger
language plpgsql
security definer
as $$
declare
  v_tipo public.tipo_termo;
begin
  select tipo into v_tipo
  from public.termos_versoes
  where id = new.termo_versao_id;

  if v_tipo = 'uso_imagem' then
    update public.alunos
    set autorizacao_imagem_ativa = new.aceito
    where id = new.aluno_id;
  end if;

  return new;
end;
$$;

create trigger trg_sync_autorizacao_imagem
after insert on public.termos_aceite
for each row execute function public.fn_sync_autorizacao_imagem();

-- Atualiza automaticamente medidas_atualizadas_em quando qualquer medida mudar
create or replace function public.fn_touch_medidas_atualizadas()
returns trigger
language plpgsql
as $$
begin
  if (
    new.medida_altura_cm is distinct from old.medida_altura_cm or
    new.medida_busto_cm is distinct from old.medida_busto_cm or
    new.medida_cintura_cm is distinct from old.medida_cintura_cm or
    new.medida_quadril_cm is distinct from old.medida_quadril_cm or
    new.tamanho_collant is distinct from old.tamanho_collant or
    new.numeracao_sapatilha is distinct from old.numeracao_sapatilha
  ) then
    new.medidas_atualizadas_em := now();
  end if;

  if new.status = 'inativo' and old.status = 'ativo' and new.inativado_em is null then
    new.inativado_em := now();
  elsif new.status = 'ativo' and old.status = 'inativo' then
    new.inativado_em := null;
  end if;

  return new;
end;
$$;

create trigger trg_touch_medidas_atualizadas
before update on public.alunos
for each row execute function public.fn_touch_medidas_atualizadas();

-- ----------------------------------------------------------------------------
-- 4. FUNCOES FINANCEIRAS (GERACAO MENSAL E ATUALIZACAO DE VENCIDOS)
-- ----------------------------------------------------------------------------

-- Calcula o valor liquido mensal de um aluno
create or replace function public.fn_calcular_valor_mensalidade(
  p_tipo_plano public.tipo_plano_aluno,
  p_valor_base numeric,
  p_tipo_desconto public.tipo_desconto,
  p_valor_desconto numeric
)
returns numeric
language plpgsql
immutable
as $$
begin
  if p_tipo_plano = 'bolsista_100' then
    return 0;
  elsif p_tipo_plano = 'bolsista_parcial' then
    if p_tipo_desconto = 'fixo' then
      return greatest(0, round(p_valor_base - coalesce(p_valor_desconto, 0), 2));
    elsif p_tipo_desconto = 'percentual' then
      return greatest(0, round(p_valor_base * (1 - coalesce(p_valor_desconto, 0) / 100.0), 2));
    end if;
  end if;
  return round(p_valor_base, 2);
end;
$$;

-- Gera mensalidades da competencia 'MM/AAAA' para todos os alunos ativos pagantes/parciais
-- Ignora alunos inativos e bolsistas 100%
create or replace function public.gerar_mensalidades_competencia(p_ano integer, p_mes integer)
returns integer
language plpgsql
security definer
as $$
declare
  v_competencia varchar(7);
  v_inseridos integer := 0;
  v_aluno record;
  v_valor numeric(10,2);
  v_vencimento date;
  v_txid varchar(25);
begin
  v_competencia := lpad(p_mes::text, 2, '0') || '/' || p_ano::text;

  for v_aluno in
    select *
    from public.alunos
    where status = 'ativo'
      and tipo_plano in ('pagante', 'bolsista_parcial')
  loop
    v_valor := public.fn_calcular_valor_mensalidade(
      v_aluno.tipo_plano,
      v_aluno.valor_mensalidade_base,
      v_aluno.tipo_desconto,
      v_aluno.valor_desconto
    );

    if v_valor <= 0 then
      continue;
    end if;

    v_vencimento := make_date(p_ano, p_mes, least(v_aluno.dia_vencimento, 28));
    v_txid := 'MENS' || p_ano::text || lpad(p_mes::text, 2, '0') || upper(substr(replace(v_aluno.id::text, '-', ''), 1, 12));

    insert into public.mensalidades (
      aluno_id,
      competencia,
      valor_cobrado,
      data_vencimento,
      status,
      pix_txid
    )
    values (
      v_aluno.id,
      v_competencia,
      v_valor,
      v_vencimento,
      'pendente',
      v_txid
    )
    on conflict (aluno_id, competencia) do nothing;

    if found then
      v_inseridos := v_inseridos + 1;
    end if;
  end loop;

  return v_inseridos;
end;
$$;

-- Atualiza diariamente cobrancas pendentes que passaram da data_vencimento
create or replace function public.atualizar_cobrancas_vencidas()
returns void
language plpgsql
security definer
as $$
begin
  update public.mensalidades
  set status = 'vencido'
  where status = 'pendente'
    and data_vencimento < current_date;

  update public.cobrancas_extras
  set status = 'vencido'
  where status = 'pendente'
    and data_vencimento < current_date;
end;
$$;

-- Exemplo de agendamento no Supabase (ativar extensao pg_cron no Dashboard > Extensions):
-- select cron.schedule('gerar-mensalidades-dia-1', '0 3 1 * *',
--   $$select public.gerar_mensalidades_competencia(extract(year from current_date)::int, extract(month from current_date)::int);$$
-- );
-- select cron.schedule('marcar-cobrancas-vencidas', '5 3 * * *',
--   $$select public.atualizar_cobrancas_vencidas();$$
-- );
