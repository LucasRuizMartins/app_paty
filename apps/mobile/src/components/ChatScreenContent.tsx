import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  PREVIEW_CHAT_MENSAGENS,
  PREVIEW_CHAT_SALAS,
  type ChatMensagem,
  type ChatSala,
} from '@/lib/previewData';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

function formatarHora(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function ChatScreenContent({
  modoAdmin,
  ocultarChatGeralPais = false,
}: {
  modoAdmin: boolean;
  ocultarChatGeralPais?: boolean;
}) {
  const { usuario, alunos, setChatNaoLidasBadgeCount } = useApp();
  const [salas, setSalas] = useState<ChatSala[]>([]);
  const [salaAtivaId, setSalaAtivaId] = useState<string | null>(null);
  const [mensagens, setMensagens] = useState<ChatMensagem[]>(
    isSupabaseConfigured ? [] : PREVIEW_CHAT_MENSAGENS
  );
  const [texto, setTexto] = useState('');
  const [usuariosSilenciados, setUsuariosSilenciados] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    const total = salas.reduce((acc, s) => acc + s.naoLidas, 0);
    setChatNaoLidasBadgeCount(total);
  }, [salas, setChatNaoLidasBadgeCount]);

  useEffect(() => {
    async function carregarSalas() {
      if (!isSupabaseConfigured) {
        if (modoAdmin) {
          setSalas(PREVIEW_CHAT_SALAS);
        } else {
          const turmasDosFilhos = new Set(
            alunos.map((a) => (a.turma_principal ?? '').toLowerCase())
          );
          setSalas(
            PREVIEW_CHAT_SALAS.filter(
              (s) =>
                (!ocultarChatGeralPais && s.geralPais) ||
                (!s.geralPais && turmasDosFilhos.has(s.nome.toLowerCase()))
            )
          );
        }
        return;
      }

      const salaGeral: ChatSala = {
        id: 'geral-pais',
        turmaId: null,
        nome: 'Chat Geral — Pais e Responsáveis',
        descricao: 'Canal geral para comunicação entre responsáveis e diretoria',
        geralPais: true,
        faixaEtariaRestrita: true,
        naoLidas: 0,
      };

      const { data: turmasData } = await supabase
        .from('turmas')
        .select('id, nome, faixa_etaria_restrita, chat_ativo')
        .eq('ativa', true)
        .eq('chat_ativo', true)
        .order('nome');

      const salasTurma: ChatSala[] = (turmasData ?? []).map((t) => ({
        id: t.id,
        turmaId: t.id,
        nome: t.nome,
        descricao: t.faixa_etaria_restrita
          ? 'Chat da turma (Restrito a responsáveis e diretoria)'
          : 'Chat exclusivo da turma',
        geralPais: false,
        faixaEtariaRestrita: t.faixa_etaria_restrita,
        naoLidas: 0,
      }));

      setSalas(ocultarChatGeralPais ? salasTurma : [salaGeral, ...salasTurma]);
    }

    carregarSalas();
  }, [modoAdmin, alunos, ocultarChatGeralPais]);

  const salaAtiva = salas.find((s) => s.id === salaAtivaId) ?? null;

  useEffect(() => {
    if (!isSupabaseConfigured || !salaAtiva) return;
    let cancelled = false;
    const salaAtual = salaAtiva;

    async function carregarMensagensSala() {
      const msgQuery = supabase
        .from('mensagens_chat')
        .select('id, turma_id, usuario_id, conteudo, removida_por_moderacao, criado_em')
        .order('criado_em', { ascending: true })
        .limit(80);

      const silQuery = supabase
        .from('chat_silenciamentos')
        .select('usuario_id, silenciado_ate');

      const [msgRes, silRes] = await Promise.all([
        salaAtual.turmaId
          ? msgQuery.eq('turma_id', salaAtual.turmaId)
          : msgQuery.is('turma_id', null),
        salaAtual.turmaId
          ? silQuery.eq('turma_id', salaAtual.turmaId)
          : silQuery.is('turma_id', null),
      ]);

      if (cancelled) return;

      const rows = msgRes.data ?? [];
      const autorIds = Array.from(new Set(rows.map((m) => m.usuario_id)));
      const mapaAutores = new Map<string, { nome: string; papel: 'admin' | 'responsavel' }>();

      if (autorIds.length > 0) {
        const { data: autoresData } = await supabase.rpc('fn_autores_chat', {
          p_usuario_ids: autorIds,
        });
        for (const a of (autoresData as Array<{
          id: string;
          nome_completo: string;
          perfil: string;
        }> | null) ?? []) {
          mapaAutores.set(a.id, {
            nome: a.nome_completo,
            papel: a.perfil === 'admin' ? 'admin' : 'responsavel',
          });
        }
      }

      if (cancelled) return;

      const agoraMs = Date.now();
      const silMap: Record<string, boolean> = {};
      for (const s of silRes.data ?? []) {
        const ativo = !s.silenciado_ate || new Date(s.silenciado_ate).getTime() > agoraMs;
        if (ativo) {
          silMap[`${salaAtual.id}:${s.usuario_id}`] = true;
        }
      }
      setUsuariosSilenciados((prev) => {
        const limpo = { ...prev };
        for (const key of Object.keys(limpo)) {
          if (key.startsWith(`${salaAtual.id}:`)) delete limpo[key];
        }
        return { ...limpo, ...silMap };
      });

      const msgsConvertidas: ChatMensagem[] = rows.map((m) => {
        const autor = mapaAutores.get(m.usuario_id);
        return {
          id: m.id,
          salaId: m.turma_id ?? 'geral-pais',
          usuarioId: m.usuario_id,
          autorNome: autor?.nome ?? 'Participante',
          autorPapel: autor?.papel ?? 'responsavel',
          conteudo: m.conteudo,
          criadoEm: m.criado_em,
          removidaPorModeracao: m.removida_por_moderacao,
        };
      });

      setMensagens((prev) => [
        ...prev.filter((m) => m.salaId !== salaAtual.id),
        ...msgsConvertidas,
      ]);
    }

    carregarMensagensSala();

    const channel = supabase
      .channel(`chat-${salaAtual.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'mensagens_chat' },
        () => {
          carregarMensagensSala();
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [salaAtiva]);

  function abrirSala(sala: ChatSala) {
    setSalaAtivaId(sala.id);
    setSalas((prev) => prev.map((s) => (s.id === sala.id ? { ...s, naoLidas: 0 } : s)));
  }

  async function enviarMensagem() {
    if (!texto.trim() || !salaAtiva || !usuario) return;
    const conteudoLimpo = texto.trim();

    if (usuariosSilenciados[`${salaAtiva.id}:${usuario.id}`]) {
      setFeedback('Você está silenciado nesta sala pela moderação.');
      return;
    }

    let msgId = `msg-${Date.now()}`;
    let criadoEm = new Date().toISOString();

    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('mensagens_chat')
        .insert({
          turma_id: salaAtiva.turmaId,
          usuario_id: usuario.id,
          conteudo: conteudoLimpo,
        })
        .select('id, criado_em')
        .single();
      if (error) {
        setFeedback(`Não foi possível enviar: ${error.message}`);
        return;
      }
      if (data) {
        msgId = data.id;
        criadoEm = data.criado_em;
      }
    }

    const nova: ChatMensagem = {
      id: msgId,
      salaId: salaAtiva.id,
      usuarioId: usuario.id,
      autorNome: usuario.nome_completo,
      autorPapel: modoAdmin ? 'admin' : 'responsavel',
      conteudo: conteudoLimpo,
      criadoEm,
      removidaPorModeracao: false,
    };

    setMensagens((prev) => (prev.some((m) => m.id === nova.id) ? prev : [...prev, nova]));
    setTexto('');
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  }

  async function removerMensagemModeracao(msg: ChatMensagem) {
    if (!modoAdmin) return;
    if (isSupabaseConfigured && usuario) {
      const { error } = await supabase
        .from('mensagens_chat')
        .update({ removida_por_moderacao: true, moderada_por: usuario.id })
        .eq('id', msg.id);
      if (error) {
        setFeedback(`Erro ao remover mensagem: ${error.message}`);
        return;
      }
    }
    setMensagens((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, removidaPorModeracao: true } : m))
    );
    setFeedback('Mensagem removida pela moderação (registro mantido para auditoria).');
  }

  async function alternarSilenciarUsuario(sala: ChatSala, usuarioId: string, nome: string) {
    if (!modoAdmin) return;
    const chave = `${sala.id}:${usuarioId}`;
    const jaSilenciado = Boolean(usuariosSilenciados[chave]);

    if (isSupabaseConfigured && usuario) {
      if (jaSilenciado) {
        const delQuery = supabase
          .from('chat_silenciamentos')
          .delete()
          .eq('usuario_id', usuarioId);
        const { error } = sala.turmaId
          ? await delQuery.eq('turma_id', sala.turmaId)
          : await delQuery.is('turma_id', null);
        if (error) {
          setFeedback(`Erro ao liberar usuário: ${error.message}`);
          return;
        }
      } else {
        const { error } = await supabase.from('chat_silenciamentos').insert({
          turma_id: sala.turmaId,
          usuario_id: usuarioId,
          silenciado_ate: null,
          criado_por: usuario.id,
        });
        if (error) {
          setFeedback(`Erro ao silenciar usuário: ${error.message}`);
          return;
        }
      }
    }

    setUsuariosSilenciados((prev) => ({ ...prev, [chave]: !jaSilenciado }));
    setFeedback(
      jaSilenciado
        ? `${nome} foi liberado(a) para enviar mensagens nesta sala.`
        : `${nome} foi silenciado(a) nesta sala pela moderação.`
    );
  }

  async function alternarRestricaoTurma(sala: ChatSala) {
    if (!modoAdmin || sala.geralPais) return;
    const novoValor = !sala.faixaEtariaRestrita;
    if (isSupabaseConfigured && sala.turmaId) {
      const { error } = await supabase
        .from('turmas')
        .update({ faixa_etaria_restrita: novoValor })
        .eq('id', sala.turmaId);
      if (error) {
        setFeedback(`Erro ao alterar restrição da turma: ${error.message}`);
        return;
      }
    }
    setSalas((prev) =>
      prev.map((s) => (s.id === sala.id ? { ...s, faixaEtariaRestrita: novoValor } : s))
    );
    setFeedback(
      novoValor
        ? `Sala "${sala.nome}" restrita apenas para Responsáveis e Diretoria.`
        : `Sala "${sala.nome}" aberta para alunos e responsáveis da turma.`
    );
  }

  // LISTA DE SALAS (Chat Geral dos Pais + Chats por Turma)
  if (!salaAtiva) {
    const salaGeral = salas.find((s) => s.geralPais);
    const salasTurmas = salas.filter((s) => !s.geralPais);

    return (
      <ScrollView contentContainerStyle={styles.listaContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>Comunidades e Chats</Text>
        <Text style={styles.pageSub}>
          {modoAdmin
            ? 'Gerencie o Chat Geral dos Pais e todas as salas por turma com moderação ativa.'
            : 'Converse no Chat Geral dos Pais e nas salas das turmas matriculadas.'}
        </Text>

        {salaGeral && (
          <View style={styles.secBlock}>
            <Text style={styles.secLabel}>CANAL GERAL DA ESCOLA</Text>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => abrirSala(salaGeral)}
              style={[styles.salaCard, styles.salaCardGeral]}
            >
              <View style={styles.salaIconGeral}>
                <Ionicons name="people" size={22} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.salaTopRow}>
                  <Text style={styles.salaNomeGeral}>{salaGeral.nome}</Text>
                  {salaGeral.naoLidas > 0 && (
                    <View style={styles.unreadBadge}>
                      <Text style={styles.unreadBadgeText}>{salaGeral.naoLidas}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.salaDesc} numberOfLines={2}>
                  {salaGeral.descricao}
                </Text>
                <View style={styles.tagRow}>
                  <View style={styles.tagWarm}>
                    <Ionicons name="shield-checkmark-outline" size={12} color={COLORS.accentWarmText} />
                    <Text style={styles.tagWarmText}>Pais, Responsáveis e Diretoria</Text>
                  </View>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.secBlock}>
          <Text style={styles.secLabel}>CHATS POR TURMA</Text>
          {salasTurmas.map((sala) => {
            const ultimaMsg = [...mensagens]
              .reverse()
              .find((m) => m.salaId === sala.id && !m.removidaPorModeracao);

            return (
              <TouchableOpacity
                key={sala.id}
                activeOpacity={0.85}
                onPress={() => abrirSala(sala)}
                style={styles.salaCard}
              >
                <View style={styles.salaIconTurma}>
                  <Ionicons name="chatbubbles-outline" size={20} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.salaTopRow}>
                    <Text style={styles.salaNome}>{sala.nome}</Text>
                    {sala.naoLidas > 0 && (
                      <View style={styles.unreadBadge}>
                        <Text style={styles.unreadBadgeText}>{sala.naoLidas}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.salaDesc} numberOfLines={1}>
                    {ultimaMsg ? `${ultimaMsg.autorNome.split(' ')[0]}: ${ultimaMsg.conteudo}` : sala.descricao}
                  </Text>
                  {sala.faixaEtariaRestrita && (
                    <View style={styles.tagRow}>
                      <View style={styles.tagSafe}>
                        <Ionicons name="lock-closed-outline" size={11} color={COLORS.primary} />
                        <Text style={styles.tagSafeText}>Restrito a Responsáveis / Admin</Text>
                      </View>
                    </View>
                  )}
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    );
  }

  // SALA DE CONVERSA ABERTA
  const msgsSala = mensagens.filter((m) => m.salaId === salaAtiva.id);

  return (
    <KeyboardAvoidingView
      style={styles.chatContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Cabecalho da sala */}
      <View style={styles.chatHeader}>
        <TouchableOpacity onPress={() => setSalaAtivaId(null)} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={COLORS.primary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.chatHeaderTitle} numberOfLines={1}>
            {salaAtiva.nome}
          </Text>
          <Text style={styles.chatHeaderSub} numberOfLines={1}>
            {salaAtiva.geralPais
              ? 'Canal geral de pais e diretoria'
              : salaAtiva.faixaEtariaRestrita
                ? 'Proteção infantil: somente responsáveis e diretoria'
                : 'Chat aberto aos membros da turma'}
          </Text>
        </View>

        {modoAdmin && !salaAtiva.geralPais && (
          <TouchableOpacity
            onPress={() => alternarRestricaoTurma(salaAtiva)}
            style={styles.modChip}
          >
            <Ionicons
              name={salaAtiva.faixaEtariaRestrita ? 'lock-closed' : 'lock-open-outline'}
              size={14}
              color={COLORS.primary}
            />
            <Text style={styles.modChipText}>
              {salaAtiva.faixaEtariaRestrita ? 'Restrito' : 'Aberto'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {feedback && (
        <View style={styles.feedbackBar}>
          <Text style={styles.feedbackText}>{feedback}</Text>
          <TouchableOpacity onPress={() => setFeedback(null)}>
            <Ionicons name="close" size={15} color={COLORS.primaryDark} />
          </TouchableOpacity>
        </View>
      )}

      {/* Mensagens */}
      <ScrollView
        ref={scrollRef}
        style={styles.messagesScroll}
        contentContainerStyle={styles.messagesContent}
        showsVerticalScrollIndicator={false}
      >
        {msgsSala.length === 0 ? (
          <Text style={styles.emptyChat}>Nenhuma mensagem nesta sala ainda. Inicie a conversa!</Text>
        ) : (
          msgsSala.map((msg) => {
            const minha = msg.usuarioId === usuario?.id;
            const silenciado = Boolean(usuariosSilenciados[`${salaAtiva.id}:${msg.usuarioId}`]);

            return (
              <View
                key={msg.id}
                style={[styles.bubbleWrap, minha ? styles.bubbleWrapRight : styles.bubbleWrapLeft]}
              >
                <View
                  style={[
                    styles.bubble,
                    minha ? styles.bubbleMine : styles.bubbleOther,
                    msg.removidaPorModeracao && styles.bubbleRemoved,
                  ]}
                >
                  {!minha && (
                    <View style={styles.autorRow}>
                      <Text style={styles.autorNome}>{msg.autorNome}</Text>
                      {msg.autorPapel === 'admin' && (
                        <Text style={styles.badgeDiretoria}>Diretoria</Text>
                      )}
                      {silenciado && <Text style={styles.badgeSilenciado}>Silenciado</Text>}
                    </View>
                  )}

                  {msg.removidaPorModeracao ? (
                    <View style={styles.removedRow}>
                      <Ionicons name="shield-outline" size={14} color={COLORS.textMuted} />
                      <Text style={styles.removedText}>Mensagem removida pela moderação</Text>
                    </View>
                  ) : (
                    <Text style={[styles.msgText, minha && styles.msgTextMine]}>
                      {msg.conteudo}
                    </Text>
                  )}

                  <View style={styles.msgFooter}>
                    <Text style={[styles.msgHora, minha && styles.msgHoraMine]}>
                      {formatarHora(msg.criadoEm)}
                    </Text>

                    {modoAdmin && !minha && !msg.removidaPorModeracao && (
                      <View style={styles.modActions}>
                        <TouchableOpacity onPress={() => removerMensagemModeracao(msg)}>
                          <Text style={styles.modActionText}>Apagar</Text>
                        </TouchableOpacity>
                        <Text style={styles.modSep}>•</Text>
                        <TouchableOpacity
                          onPress={() =>
                            alternarSilenciarUsuario(salaAtiva, msg.usuarioId, msg.autorNome)
                          }
                        >
                          <Text style={styles.modActionText}>
                            {silenciado ? 'Liberar' : 'Silenciar'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Barra de envio */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.textInput}
          placeholder={`Enviar mensagem em ${salaAtiva.geralPais ? 'Chat Geral dos Pais' : salaAtiva.nome}...`}
          value={texto}
          onChangeText={setTexto}
          onSubmitEditing={enviarMensagem}
          returnKeyType="send"
        />
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={enviarMensagem}
          style={[styles.sendBtn, !texto.trim() && styles.sendBtnDisabled]}
          disabled={!texto.trim()}
        >
          <Ionicons name="send" size={17} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  listaContent: { padding: 18, paddingBottom: 28, gap: 16 },
  pageTitle: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  pageSub: { fontSize: 13, color: COLORS.textSecondary, marginTop: -10 },
  secBlock: { gap: 10 },
  secLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.textMuted,
  },
  salaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  salaCardGeral: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.primary,
  },
  salaIconGeral: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  salaIconTurma: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  salaTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  salaNomeGeral: { fontSize: 15, fontWeight: '800', color: COLORS.primaryDark, flex: 1 },
  salaNome: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary, flex: 1 },
  salaDesc: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 3 },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  tagRow: { flexDirection: 'row', marginTop: 6 },
  tagWarm: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.accentWarmBg,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagWarmText: { fontSize: 11, fontWeight: '700', color: COLORS.accentWarmText },
  tagSafe: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagSafeText: { fontSize: 11, fontWeight: '600', color: COLORS.primary },

  chatContainer: { flex: 1, backgroundColor: COLORS.background },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatHeaderTitle: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  chatHeaderSub: { fontSize: 11.5, color: COLORS.textSecondary },
  modChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  modChipText: { fontSize: 11.5, fontWeight: '700', color: COLORS.primary },
  feedbackBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.accentWarmBg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.accentWarmBorder,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  feedbackText: { flex: 1, fontSize: 12, color: COLORS.accentWarmText, fontWeight: '600' },
  messagesScroll: { flex: 1 },
  messagesContent: { padding: 16, gap: 10 },
  emptyChat: { textAlign: 'center', color: COLORS.textMuted, marginTop: 28, fontSize: 13 },
  bubbleWrap: { flexDirection: 'row' },
  bubbleWrapRight: { justifyContent: 'flex-end' },
  bubbleWrapLeft: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '84%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 4,
  },
  bubbleMine: {
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderBottomLeftRadius: 4,
  },
  bubbleRemoved: {
    backgroundColor: '#F1F3F5',
    borderColor: '#E2E8F0',
  },
  autorRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  autorNome: { fontSize: 12, fontWeight: '700', color: COLORS.primaryDark },
  badgeDiretoria: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.accentWarmText,
    backgroundColor: COLORS.accentWarmBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeSilenciado: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.dangerText,
    backgroundColor: COLORS.dangerBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  msgText: { fontSize: 14, color: COLORS.textPrimary, lineHeight: 20 },
  msgTextMine: { color: '#FFFFFF' },
  removedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  removedText: { fontSize: 13, fontStyle: 'italic', color: COLORS.textMuted },
  msgFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 2,
  },
  msgHora: { fontSize: 10.5, color: COLORS.textMuted },
  msgHoraMine: { color: '#FECDD3' },
  modActions: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  modActionText: { fontSize: 11, fontWeight: '700', color: COLORS.dangerText },
  modSep: { fontSize: 11, color: COLORS.textMuted },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  textInput: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.45 },
});
