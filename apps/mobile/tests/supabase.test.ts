import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { extrairIniciais } from '@ballet/shared';

const mobileRoot = path.resolve(import.meta.dirname, '..');
const supabaseModulePath = path.join(mobileRoot, 'src/lib/supabase.ts');
const mockAsyncStorageUrl = pathToFileURL(path.join(mobileRoot, '__mock_async_storage__.mjs')).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@react-native-async-storage/async-storage') {
      return { url: mockAsyncStorageUrl, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === mockAsyncStorageUrl) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          const store = new Map();
          export default {
            async getItem(k) { return store.has(k) ? store.get(k) : null; },
            async setItem(k, v) { store.set(k, v); },
            async removeItem(k) { store.delete(k); },
          };
        `,
      };
    }
    return nextLoad(url, context);
  },
});

async function importFreshMobileSupabase(env: { url?: string; key?: string }) {
  const prevUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  if (env.url === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  else process.env.EXPO_PUBLIC_SUPABASE_URL = env.url;

  if (env.key === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  else process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = env.key;

  try {
    const url = `${pathToFileURL(supabaseModulePath).href}?t=${Date.now()}-${Math.random()}`;
    return await import(url);
  } finally {
    if (prevUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    else process.env.EXPO_PUBLIC_SUPABASE_URL = prevUrl;

    if (prevKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = prevKey;
  }
}

test('mobile/supabase: isSupabaseConfigured e false sem variaveis de ambiente', async () => {
  const mod = await importFreshMobileSupabase({});
  assert.equal(mod.isSupabaseConfigured, false);
  assert.ok(mod.supabase);
});

test('mobile/supabase: isSupabaseConfigured rejeita URLs com SEU-PROJETO ou placeholder', async () => {
  const mod1 = await importFreshMobileSupabase({
    url: 'https://SEU-PROJETO.supabase.co',
    key: 'anon-key',
  });
  assert.equal(mod1.isSupabaseConfigured, false);

  const mod2 = await importFreshMobileSupabase({
    url: 'https://placeholder.supabase.co',
    key: 'anon-key',
  });
  assert.equal(mod2.isSupabaseConfigured, false);
});

test('mobile/supabase: isSupabaseConfigured e true quando URL e anon key reais estao configuradas', async () => {
  const mod = await importFreshMobileSupabase({
    url: 'https://escola-ballet.supabase.co',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.fake',
  });
  assert.equal(mod.isSupabaseConfigured, true);
  assert.equal(typeof mod.supabase.from, 'function');
  assert.equal(typeof mod.supabase.auth.getSession, 'function');
});

test('regressao (mobile/SideDrawerLayout): usa extrairIniciais seguro contra espacos em branco', () => {
  assert.equal(extrairIniciais('   ', 'EB'), 'EB');
  const src = fs.readFileSync(path.join(mobileRoot, 'src/components/SideDrawerLayout.tsx'), 'utf8');
  assert.ok(src.includes('extrairIniciais'));
  assert.ok(src.includes('useWindowDimensions'));
});

test('regressao (mobile/admin/index): persiste despesas com enum SQL, filtra mes e consulta rifas/outras receitas', () => {
  const src = fs.readFileSync(path.join(mobileRoot, 'app/(admin)/index.tsx'), 'utf8');
  assert.ok(src.includes("from('despesas')"));
  assert.ok(src.includes("from('outras_receitas')"));
  assert.ok(src.includes("from('acertos_rifa')"));
  assert.ok(src.includes('costureira_figurinos'));
  assert.ok(src.includes('deslocarCompetencia'));
  assert.ok(src.includes('obterDataLocalIso()'));
});

test('regressao (mobile/admin/agenda): integra eventos_calendario e turmas com Supabase', () => {
  const src = fs.readFileSync(path.join(mobileRoot, 'app/(admin)/agenda.tsx'), 'utf8');
  assert.ok(src.includes("from('eventos_calendario')"));
  assert.ok(src.includes('.insert('));
  // turmas/matriculas/alunas: leitura e gravacao centralizadas no hook (gravar antes de atualizar o estado)
  const hook = fs.readFileSync(path.join(mobileRoot, 'src/contexts/useTurmasAdminState.ts'), 'utf8');
  for (const tabela of ['turmas', 'grade_horaria', 'matriculas_turma', 'alunos']) {
    assert.ok(hook.includes(`from('${tabela}')`), `hook deve acessar ${tabela}`);
  }
  assert.ok(hook.includes('.insert(') && hook.includes('.update(') && hook.includes('.upsert('));
  assert.ok(!src.includes("from('turmas')"), 'tela nao deve gravar turmas direto');
});

test('regressao (mobile/admin/comunicacao): carrega turmas e envia turma_id selecionada ao publicar aviso', () => {
  const src = fs.readFileSync(path.join(mobileRoot, 'app/(admin)/comunicacao.tsx'), 'utf8');
  assert.ok(src.includes("from('turmas')"));
  assert.ok(src.includes('turma_id: destinoTurmaId'));
});

test('regressao (mobile/admin/mais): possui botao Salvar persistindo configuracoes_escola', () => {
  const src = fs.readFileSync(path.join(mobileRoot, 'app/(admin)/mais.tsx'), 'utf8');
  assert.ok(src.includes('salvarConfiguracoes'));
  assert.ok(src.includes("from('configuracoes_escola')"));
  assert.ok(src.includes('Salvar Configurações'));
});

test('regressao (mobile/ChatScreenContent): persiste silenciamento, usa fn_autores_chat e grava UUID real', () => {
  const src = fs.readFileSync(path.join(mobileRoot, 'src/components/ChatScreenContent.tsx'), 'utf8');
  assert.ok(src.includes("rpc('fn_autores_chat'"));
  assert.ok(src.includes("from('chat_silenciamentos')"));
  assert.ok(src.includes(".select('id, criado_em')"));
  assert.ok(src.includes('postgres_changes'));
});

test('mobile/convites e login: gera link WhatsApp de convite, suporta deep link /convite/[token] e autentica por username', () => {
  const convitesSrc = fs.readFileSync(path.join(mobileRoot, 'app/(admin)/convites.tsx'), 'utf8');
  assert.ok(convitesSrc.includes('/api/convites'));
  assert.ok(convitesSrc.includes('gerarLinkWhatsAppConvite'));

  const loginSrc = fs.readFileSync(path.join(mobileRoot, 'app/login.tsx'), 'utf8');
  assert.ok(loginSrc.includes('/api/auth/login-username'));
  assert.ok(loginSrc.includes('normalizarUsername'));
  assert.ok(loginSrc.includes('supabase.auth.setSession'));

  const layoutSrc = fs.readFileSync(path.join(mobileRoot, 'app/_layout.tsx'), 'utf8');
  assert.ok(layoutSrc.includes("rotaAtual !== 'convite'"));

  const deepLinkSrc = fs.readFileSync(path.join(mobileRoot, 'app/convite/[token].tsx'), 'utf8');
  assert.ok(deepLinkSrc.includes('/api/convites/'));
  assert.ok(deepLinkSrc.includes('validarUsername'));
  assert.ok(deepLinkSrc.includes('validarSenhaForte'));
});

test('regressao (mobile/rifas): modo conectado le e grava rifas, bilhetes, solicitacoes e acertos no banco', () => {
  const src = fs.readFileSync(path.join(mobileRoot, 'src/contexts/useRifasState.ts'), 'utf8');
  for (const tabela of ['rifas', 'bilhetes_rifa', 'solicitacoes_numeros_rifa', 'acertos_rifa']) {
    assert.ok(src.includes(`from('${tabela}')`), `deve consultar ${tabela}`);
  }
  assert.ok(src.includes("rpc('fn_aprovar_solicitacao_rifa'"));
  assert.ok(src.includes("rpc('fn_resumo_rifa_por_turma'"));
  // o estado inicial do modo conectado nao pode herdar dados de demonstracao
  assert.match(src, /isSupabaseConfigured \? RIFA_VAZIA : RIFA_INICIAL\.campanha/);
  // consultas de bilhetes paginam (limite de ~1000 linhas por resposta)
  assert.ok(src.includes('.range(de, ate)'));
  const ctx = fs.readFileSync(path.join(mobileRoot, 'src/contexts/AppContext.tsx'), 'utf8');
  assert.ok(ctx.includes('carregarRifa()'));
});
