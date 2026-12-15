import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const supabaseModulePath = path.resolve(import.meta.dirname, '../src/lib/supabase.ts');

async function importFreshSupabase(env: { url?: string; key?: string }) {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (env.url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = env.url;

  if (env.key === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = env.key;

  try {
    const url = `${pathToFileURL(supabaseModulePath).href}?t=${Date.now()}-${Math.random()}`;
    return await import(url);
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;

    if (prevKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevKey;
  }
}

test('web/supabase: isSupabaseConfigured e false quando variaveis nao estao definidas', async () => {
  const mod = await importFreshSupabase({});
  assert.equal(mod.isSupabaseConfigured, false);
});

test('web/supabase: isSupabaseConfigured e false quando URL contem placeholder SEU-PROJETO', async () => {
  const mod = await importFreshSupabase({
    url: 'https://SEU-PROJETO.supabase.co',
    key: 'anon-key-123',
  });
  assert.equal(mod.isSupabaseConfigured, false);
});

test('web/supabase: isSupabaseConfigured e false quando falta a anon key', async () => {
  const mod = await importFreshSupabase({
    url: 'https://ballet-prod.supabase.co',
    key: '',
  });
  assert.equal(mod.isSupabaseConfigured, false);
});

test('web/supabase: isSupabaseConfigured e true com URL e key validas e getSupabaseClient retorna singleton', async () => {
  const mod = await importFreshSupabase({
    url: 'https://ballet-prod.supabase.co',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.fake',
  });
  assert.equal(mod.isSupabaseConfigured, true);

  const client1 = mod.getSupabaseClient();
  const client2 = mod.getSupabaseClient();
  assert.ok(client1);
  assert.strictEqual(client1, client2);
  assert.equal(typeof client1.from, 'function');
  assert.equal(typeof client1.auth.getSession, 'function');
});
