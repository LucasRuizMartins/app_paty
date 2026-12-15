import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '../..');
const migrationsDir = path.join(rootDir, 'supabase/migrations');
const migrationFiles = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const allMigrationsSql = migrationFiles
  .map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8'))
  .join('\n\n');

const sql0001 = fs.readFileSync(path.join(migrationsDir, '0001_schema_inicial.sql'), 'utf8');
const sql0002 = fs.readFileSync(path.join(migrationsDir, '0002_rls_policies.sql'), 'utf8');
const sql0003 = fs.readFileSync(path.join(migrationsDir, '0003_chat_geral_pais.sql'), 'utf8');
const sql0006 = fs.readFileSync(
  path.join(migrationsDir, '0006_correcoes_seguranca_integridade.sql'),
  'utf8'
);
const sql0008 = fs.readFileSync(
  path.join(migrationsDir, '0008_convites_username_criptografia.sql'),
  'utf8'
);
const seedSql = fs.readFileSync(path.join(rootDir, 'supabase/seed.sql'), 'utf8');
const databaseTs = fs.readFileSync(
  path.join(rootDir, 'packages/shared/src/types/database.ts'),
  'utf8'
);

test('supabase/schema: todas as tabelas criadas nas migrations possuem RLS habilitado', () => {
  const tabelasCriadas = [
    ...allMigrationsSql.matchAll(/create table(?:\s+if not exists)?\s+public\.([a-z_]+)\s*\(/g),
  ].map((m) => m[1]);
  const tabelasComRls = new Set(
    [...allMigrationsSql.matchAll(/alter table public\.([a-z_]+)\s+enable row level security;/g)].map(
      (m) => m[1]
    )
  );

  assert.ok(tabelasCriadas.length >= 21, 'Esperadas pelo menos 21 tabelas no schema');

  for (const tabela of tabelasCriadas) {
    assert.ok(
      tabelasComRls.has(tabela),
      `Tabela public.${tabela} esta sem "enable row level security"`
    );
  }
});

test('supabase/schema: todos os ENUMs SQL (incluindo ALTER TYPE) correspondem aos tipos TypeScript de @ballet/shared', () => {
  const enumMapSqlToTs: Record<string, string> = {
    perfil_usuario: 'PerfilUsuario',
    status_aluno: 'StatusAluno',
    tipo_plano_aluno: 'TipoPlanoAluno',
    tipo_desconto: 'TipoDesconto',
    tipo_termo: 'TipoTermo',
    tipo_evento_calendario: 'TipoEventoCalendario',
    status_cobranca: 'StatusCobranca',
    categoria_cobranca_extra: 'CategoriaCobrancaExtra',
    categoria_despesa: 'CategoriaDespesa',
    status_rifa: 'StatusRifa',
    status_bilhete_rifa: 'StatusBilheteRifa',
    status_acerto_rifa: 'StatusAcertoRifa',
  };

  for (const [sqlEnum, tsType] of Object.entries(enumMapSqlToTs)) {
    const sqlMatch = allMigrationsSql.match(
      new RegExp(`create type public\\.${sqlEnum} as enum \\(([^)]+)\\);`)
    );
    assert.ok(sqlMatch, `Enum SQL public.${sqlEnum} nao encontrado`);
    const sqlValues = new Set([...sqlMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));

    const alterMatches = allMigrationsSql.matchAll(
      new RegExp(`alter type public\\.${sqlEnum} add value(?: if not exists)? '([^']+)';`, 'g')
    );
    for (const m of alterMatches) {
      sqlValues.add(m[1]);
    }

    const tsMatch = databaseTs.match(new RegExp(`export type ${tsType}\\s*=([\\s\\S]*?);`));
    assert.ok(tsMatch, `Tipo TS ${tsType} nao encontrado em database.ts`);
    const tsValues = new Set([...tsMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));

    assert.deepEqual(
      [...tsValues].sort(),
      [...sqlValues].sort(),
      `Divergencia de valores entre SQL enum ${sqlEnum} e TS type ${tsType}`
    );
  }
});

test('supabase/schema: interfaces TypeScript em database.ts possuem todas as colunas correspondentes no SQL', () => {
  const interfaceToTable: Record<string, string> = {
    ConfiguracoesEscola: 'configuracoes_escola',
    Usuario: 'usuarios',
    Aluno: 'alunos',
    TermoVersao: 'termos_versoes',
    TermoAceite: 'termos_aceite',
    Turma: 'turmas',
    GradeHoraria: 'grade_horaria',
    EventoCalendario: 'eventos_calendario',
    Mensalidade: 'mensalidades',
    CobrancaExtra: 'cobrancas_extras',
    Despesa: 'despesas',
    OutraReceita: 'outras_receitas',
    Aviso: 'avisos',
  };

  for (const [ifaceName, tableName] of Object.entries(interfaceToTable)) {
    const ifaceMatch = databaseTs.match(
      new RegExp(`export interface ${ifaceName} \\{([\\s\\S]*?)\\n\\}`)
    );
    assert.ok(ifaceMatch, `Interface ${ifaceName} nao encontrada`);
    const tsCols = [...ifaceMatch[1].matchAll(/^\s*([a-z_]+)\s*\??\s*:/gm)].map((m) => m[1]);

    const tableMatch = sql0001.match(
      new RegExp(`create table public\\.${tableName} \\(([\\s\\S]*?)\\n\\);`)
    );
    assert.ok(tableMatch, `Tabela SQL public.${tableName} nao encontrada`);
    const sqlBody = tableMatch[1];

    for (const col of tsCols) {
      const existeNaCriacao = new RegExp(`^\\s*${col}\\s+`, 'm').test(sqlBody);
      const existeEmAlterTable = new RegExp(
        `alter table public\\.${tableName}[\\s\\S]*?add column(?: if not exists)?\\s+${col}\\b`,
        'i'
      ).test(allMigrationsSql);

      assert.ok(
        existeNaCriacao || existeEmAlterTable,
        `Coluna "${col}" da interface ${ifaceName} nao encontrada na tabela public.${tableName}`
      );
    }
  }
});

test('supabase/schema: triggers, funcoes financeiras, storage privado, chat geral e seed estao presentes', () => {
  assert.ok(sql0001.includes('create trigger trg_sync_autorizacao_imagem'));
  assert.ok(sql0001.includes('create trigger trg_touch_medidas_atualizadas'));
  assert.ok(sql0001.includes('create or replace function public.fn_calcular_valor_mensalidade'));
  assert.ok(sql0001.includes('create or replace function public.gerar_mensalidades_competencia'));
  assert.ok(sql0001.includes('create or replace function public.atualizar_cobrancas_vencidas'));

  assert.ok(sql0002.includes("('comprovantes', 'comprovantes', false)"));
  assert.ok(sql0002.includes("('albuns', 'albuns', false)"));
  assert.ok(sql0002.includes('on storage.objects for insert'));
  assert.ok(sql0002.includes('on storage.objects for select'));

  assert.ok(sql0003.includes('alter table public.mensagens_chat'));
  assert.ok(sql0003.includes('alter column turma_id drop not null'));
  assert.ok(sql0003.includes('alter table public.chat_silenciamentos'));
  assert.ok(sql0003.includes('turma_id is null'));

  assert.ok(seedSql.includes('insert into public.configuracoes_escola'));
  assert.ok(seedSql.includes("'regulamento_interno'"));
  assert.ok(seedSql.includes("'uso_imagem'"));
});

test('supabase/seguranca (0006): triggers de guarda restringem colunas em usuarios, alunos, mensalidades e cobrancas_extras', () => {
  assert.ok(sql0006.includes('create trigger trg_guard_usuarios_update'));
  assert.ok(sql0006.includes('create trigger trg_guard_alunos_update'));
  assert.ok(sql0006.includes('create trigger trg_guard_mensalidades_update'));
  assert.ok(sql0006.includes('create trigger trg_guard_cobrancas_extras_update'));
  assert.ok(sql0006.includes('new.tipo_plano is distinct from old.tipo_plano'));
  assert.ok(sql0006.includes('new.valor_cobrado is distinct from old.valor_cobrado'));
});

test('supabase/seguranca (0006): revoga EXECUTE de PUBLIC/anon em RPCs financeiras, fixa search_path e exige ativo = true', () => {
  assert.ok(sql0006.includes('set search_path = public'));
  assert.ok(sql0006.includes("perfil = 'admin' and ativo = true"));
  assert.ok(
    sql0006.includes(
      'revoke execute on function public.gerar_mensalidades_competencia(integer, integer) from public, anon;'
    )
  );
  assert.ok(
    sql0006.includes(
      'revoke execute on function public.atualizar_cobrancas_vencidas() from public, anon;'
    )
  );
  assert.ok(sql0006.includes('p_mes < 1 or p_mes > 12'));
});

test('supabase/seguranca (0006): chat valida chat_ativo, impede silenciamento duplicado com NULL e expoe fn_autores_chat', () => {
  assert.ok(sql0006.includes('t.chat_ativo = true'));
  assert.ok(sql0006.includes('uq_chat_silenciamentos_geral_usuario'));
  assert.ok(sql0006.includes('where turma_id is null'));
  assert.ok(sql0006.includes('create or replace function public.fn_autores_chat'));
  assert.ok(
    sql0006.includes('drop policy if exists "Responsavel gerencia bilhetes dos seus alunos"')
  );
});

test('supabase/convites (0008): username unico, colunas PII cifradas, aluno_ids e convites_cadastro com token_hash e RLS', () => {
  assert.ok(sql0008.includes('uq_usuarios_username_lower'));
  assert.ok(sql0008.includes('telefone_whatsapp_enc text'));
  assert.ok(sql0008.includes('telefone_whatsapp_hash text'));
  assert.ok(sql0008.includes('email_enc text'));
  assert.ok(sql0008.includes('data_nascimento_enc text'));
  assert.ok(sql0008.includes("aluno_ids uuid[] not null default '{}'"));
  assert.ok(sql0008.includes('create table if not exists public.convites_cadastro'));
  assert.ok(sql0008.includes('token_hash text not null unique'));
  assert.ok(sql0008.includes('alter table public.convites_cadastro enable row level security'));
});

test('supabase/0009: alunos_acessos permite varios usuarios por aluna e alimenta as funcoes de RLS', () => {
  const sql0009 = fs.readFileSync(
    path.join(migrationsDir, '0009_alunos_acessos_multiplos_responsaveis.sql'),
    'utf8'
  );
  assert.match(sql0009, /primary key \(aluno_id, usuario_id\)/);
  assert.match(sql0009, /alter table public\.alunos_acessos enable row level security/);
  // backfill do titular atual
  assert.match(sql0009, /insert into public\.alunos_acessos[\s\S]*from public\.alunos/);
  // funcoes de autorizacao passam a consultar alunos_acessos, nao so o titular
  const fnResp = sql0009.match(/function public\.fn_eh_responsavel_do_aluno[\s\S]*?\$\$;/)![0];
  assert.ok(fnResp.includes('alunos_acessos'));
  assert.ok(!fnResp.includes('a.usuario_id'));
  const fnTurma = sql0009.match(/function public\.fn_usuario_pertence_turma[\s\S]*?\$\$;/)![0];
  assert.ok(fnTurma.includes('alunos_acessos'));
  // politicas diretas em alunos deixam de depender apenas do titular
  const politicasAlunos = sql0009.match(/create policy "Responsavel[^;]*on public\.alunos[^;]*;/g) ?? [];
  assert.equal(politicasAlunos.length, 2);
  for (const p of politicasAlunos) {
    assert.ok(p.includes('fn_eh_responsavel_do_aluno(id)'));
    assert.ok(!p.includes('usuario_id = auth.uid()'));
  }
});

test('supabase/0010: imagem exige ultimo aceite positivo de cada signatario e guarda libera so update aninhado', () => {
  const sql0010 = fs.readFileSync(
    path.join(migrationsDir, '0010_autorizacao_imagem_varios_signatarios.sql'),
    'utf8'
  );
  assert.match(sql0010, /distinct on \(ta\.usuario_id\)/);
  assert.match(sql0010, /bool_and\(ultimo\.aceito\)/);
  // guarda: autorizacao_imagem_ativa so pode mudar via gatilho aninhado (aceite de termo)
  assert.match(
    sql0010,
    /pg_trigger_depth\(\) = 1 and\s+new\.autorizacao_imagem_ativa is distinct from old\.autorizacao_imagem_ativa/
  );
});

test('supabase/0011: titular da aluna e opcional e o gatilho de acesso tolera usuario_id nulo', () => {
  const sql = fs.readFileSync(
    path.join(migrationsDir, '0011_alunos_titular_opcional.sql'),
    'utf8'
  );
  assert.match(sql, /alter column usuario_id drop not null/);
  assert.match(sql, /new\.usuario_id is not null/);
});

test('supabase/0012: regras de rifa no servidor (solicitacao, aprovacao atomica, resumo, guarda de bilhetes)', () => {
  const sql = fs.readFileSync(
    path.join(migrationsDir, '0012_rifas_servidor.sql'),
    'utf8'
  );
  assert.match(sql, /function public\.fn_aprovar_solicitacao_rifa/);
  assert.match(sql, /function public\.fn_resumo_rifa_por_turma/);
  assert.match(sql, /function public\.fn_guard_bilhetes_update/);
  const aprovar = sql.match(/function public\.fn_aprovar_solicitacao_rifa[\s\S]*?\$\$;/)![0];
  assert.ok(aprovar.includes('fn_eh_admin()'));
  assert.ok(aprovar.includes('for update'));
});
