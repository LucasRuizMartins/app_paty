import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatarDataBR } from '@ballet/shared';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { gerarId } from '@/lib/ids';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { PREVIEW_AVISOS, type AvisoComCategoria } from '@/lib/previewData';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

interface DestinoOpcao {
  id: string | null; // null = Todos os alunos ativos
  label: string;
}

const DESTINOS_PREVIEW: DestinoOpcao[] = [
  { id: null, label: 'Todos os alunos ativos' },
  { id: 't2', label: 'Baby Class' },
  { id: 't1', label: 'Ballet Infantil I' },
];

export default function AdminComunicacaoScreen() {
  const [avisos, setAvisos] = useState<AvisoComCategoria[]>(
    isSupabaseConfigured ? [] : PREVIEW_AVISOS
  );
  const [destinos, setDestinos] = useState<DestinoOpcao[]>(
    isSupabaseConfigured ? [{ id: null, label: 'Todos os alunos ativos' }] : DESTINOS_PREVIEW
  );
  const [destinoTurmaId, setDestinoTurmaId] = useState<string | null>(null);
  const [titulo, setTitulo] = useState('');
  const [conteudo, setConteudo] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    async function carregar() {
      const [avisosRes, turmasRes] = await Promise.all([
        supabase.from('avisos').select('*').order('criado_em', { ascending: false }).limit(30),
        supabase.from('turmas').select('id, nome').eq('ativa', true).order('nome'),
      ]);

      if (!avisosRes.error) {
        setAvisos((avisosRes.data as AvisoComCategoria[] | null) ?? []);
      }
      if (!turmasRes.error) {
        setDestinos([
          { id: null, label: 'Todos os alunos ativos' },
          ...(turmasRes.data ?? []).map((t) => ({ id: t.id, label: t.nome })),
        ]);
      }
    }

    carregar();
  }, []);

  async function publicar() {
    if (!titulo.trim() || !conteudo.trim()) {
      setFeedback('Preencha o título e a mensagem do comunicado.');
      return;
    }

    const destinoAtual = destinos.find((d) => d.id === destinoTurmaId);
    let novo: AvisoComCategoria = {
      id: gerarId('av'),
      categoria: 'Comunicado',
      titulo: titulo.trim(),
      conteudo: conteudo.trim(),
      turma_id: destinoTurmaId,
      criado_por: 'admin',
      criado_em: new Date().toISOString(),
    };

    if (isSupabaseConfigured) {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        setFeedback('Sessão expirada. Faça login novamente.');
        return;
      }
      const { data, error } = await supabase
        .from('avisos')
        .insert({
          titulo: novo.titulo,
          conteudo: novo.conteudo,
          turma_id: destinoTurmaId,
          criado_por: userData.user.id,
        })
        .select('*')
        .single();

      if (error) {
        setFeedback(`Erro ao publicar aviso: ${error.message}`);
        return;
      }
      if (data) {
        novo = data as AvisoComCategoria;
      }
    }

    setAvisos((prev) => [novo, ...prev]);
    setTitulo('');
    setConteudo('');
    setFeedback(`Aviso publicado no mural para "${destinoAtual?.label ?? 'Todos os alunos ativos'}"!`);
  }

  return (
    <View style={styles.screen}>
      <PreviewRoleSwitch />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Mural de Avisos</Text>

        {feedback && (
          <View style={styles.feedbackBox}>
            <Ionicons name="checkmark-circle" size={16} color={COLORS.successText} />
            <Text style={styles.feedbackText}>{feedback}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Novo Comunicado</Text>
          <View style={styles.destRow}>
            {destinos.map((d) => {
              const ativo = destinoTurmaId === d.id;
              return (
                <TouchableOpacity
                  key={d.id ?? 'todos'}
                  onPress={() => setDestinoTurmaId(d.id)}
                  style={[styles.destChip, ativo && styles.destChipActive]}
                >
                  <Text style={[styles.destText, ativo && styles.destTextActive]}>{d.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput
            style={styles.input}
            placeholder="Título do comunicado"
            value={titulo}
            onChangeText={setTitulo}
          />
          <TextInput
            style={[styles.input, { minHeight: 86, textAlignVertical: 'top' }]}
            multiline
            placeholder="Escreva a mensagem para os alunos e responsáveis..."
            value={conteudo}
            onChangeText={setConteudo}
          />
          <TouchableOpacity style={styles.btnPrimario} onPress={publicar}>
            <Ionicons name="send-outline" size={16} color="#FFFFFF" />
            <Text style={styles.btnPrimarioText}>Publicar no Mural</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.secTitle}>Comunicados Publicados</Text>
        {avisos.map((av) => (
          <View key={av.id} style={styles.card}>
            <Text style={styles.itemTitulo}>{av.titulo}</Text>
            <Text style={styles.itemMeta}>{formatarDataBR(av.criado_em)}</Text>
            <Text style={styles.itemDesc}>{av.conteudo}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 18, paddingBottom: 28, gap: 14 },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  secTitle: { fontSize: 15.5, fontWeight: '700', color: COLORS.primaryDark, marginTop: 4 },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  feedbackText: { flex: 1, fontSize: 12.5, color: COLORS.successText, fontWeight: '600' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
    ...CARD_SHADOW,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  destRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  destChip: {
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  destChipActive: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
  destText: { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' },
  destTextActive: { color: COLORS.primary, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  btnPrimario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 13,
  },
  btnPrimarioText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  itemTitulo: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  itemMeta: { fontSize: 11.5, color: COLORS.textMuted },
  itemDesc: { fontSize: 13.5, color: COLORS.textSecondary, lineHeight: 20 },
});
