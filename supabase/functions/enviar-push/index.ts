// Supabase Edge Function: enviar-push
// Dispara Push Notifications via Expo Push API (FCM/APNs) para todos os usuarios ativos
// ou segmentado por turma_id / usuario_id especifico.
//
// Deploy: supabase functions deploy enviar-push

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface PushRequestBody {
  titulo: string;
  mensagem: string;
  turma_id?: string | null;
  usuario_id?: string | null;
  dados?: Record<string, unknown>;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  try {
    const body = (await req.json()) as PushRequestBody;
    if (!body.titulo || !body.mensagem) {
      return new Response(JSON.stringify({ error: 'titulo e mensagem sao obrigatorios' }), {
        status: 400,
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    let tokens: string[] = [];

    if (body.usuario_id) {
      const { data } = await supabase
        .from('usuarios')
        .select('push_token')
        .eq('id', body.usuario_id)
        .eq('ativo', true)
        .not('push_token', 'is', null);
      tokens = (data ?? []).map((u) => u.push_token).filter(Boolean);
    } else if (body.turma_id) {
      const { data } = await supabase
        .from('matriculas_turma')
        .select('alunos(status, usuarios(push_token, ativo))')
        .eq('turma_id', body.turma_id)
        .eq('ativa', true);

      type JoinRow = {
        alunos?: {
          status?: string;
          usuarios?: { push_token?: string | null; ativo?: boolean } | null;
        } | null;
      };

      const setTokens = new Set<string>();
      for (const row of (data ?? []) as unknown as JoinRow[]) {
        if (
          row.alunos?.status === 'ativo' &&
          row.alunos.usuarios?.ativo &&
          row.alunos.usuarios.push_token
        ) {
          setTokens.add(row.alunos.usuarios.push_token);
        }
      }
      tokens = Array.from(setTokens);
    } else {
      const { data } = await supabase
        .from('usuarios')
        .select('push_token')
        .eq('ativo', true)
        .not('push_token', 'is', null);
      tokens = (data ?? []).map((u) => u.push_token).filter(Boolean);
    }

    if (tokens.length === 0) {
      return new Response(JSON.stringify({ enviados: 0, detalhe: 'Nenhum push_token elegivel' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const mensagens = tokens.map((to) => ({
      to,
      sound: 'default',
      title: body.titulo,
      body: body.mensagem,
      data: body.dados ?? {},
    }));

    // Expo Push aceita lotes de ate 100 notificacoes por requisicao
    const lotes: typeof mensagens[] = [];
    for (let i = 0; i < mensagens.length; i += 100) {
      lotes.push(mensagens.slice(i, i + 100));
    }

    for (const lote of lotes) {
      await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(lote),
      });
    }

    return new Response(JSON.stringify({ enviados: tokens.length }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Erro interno' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
});
