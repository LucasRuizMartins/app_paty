import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { formatarDataBR, type Aviso } from '@ballet/shared';
import { SeletorAlunoHeader } from '@/components/SeletorAlunoHeader';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { PREVIEW_AVISOS } from '@/lib/previewData';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

export default function ComunidadeScreen() {
  const { avisosLidosIds, marcarAvisoComoLido } = useApp();
  const [avisos, setAvisos] = useState<Aviso[]>([]);

  useEffect(() => {
    async function carregar() {
      if (!isSupabaseConfigured) {
        setAvisos(PREVIEW_AVISOS);
        return;
      }
      const { data } = await supabase
        .from('avisos')
        .select('*')
        .order('criado_em', { ascending: false });
      setAvisos((data as Aviso[] | null) ?? []);
    }
    carregar();
  }, []);

  return (
    <View style={styles.screen}>
      <SeletorAlunoHeader />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.secao}>Mural de Avisos</Text>
        {avisos.length === 0 ? (
          <Text style={styles.vazio}>Nenhum comunicado publicado ainda.</Text>
        ) : (
          avisos.map((aviso) => {
            const lido = avisosLidosIds.includes(aviso.id);
            return (
              <View key={aviso.id} style={styles.card}>
                <View style={styles.topoLinha}>
                  <Text style={styles.titulo}>{aviso.titulo}</Text>
                  {lido ? (
                    <Text style={styles.tagLido}>Lido</Text>
                  ) : (
                    <TouchableOpacity
                      style={styles.btnConfirmar}
                      onPress={() => marcarAvisoComoLido(aviso.id)}
                    >
                      <Text style={styles.btnConfirmarTexto}>Confirmar leitura</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <Text style={styles.data}>{formatarDataBR(aviso.criado_em)}</Text>
                <Text style={styles.corpo}>{aviso.conteudo}</Text>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 18, paddingBottom: 28, gap: 14 },
  secao: { fontSize: 16, fontWeight: '700', color: COLORS.primaryDark },
  vazio: { fontSize: 13, color: COLORS.textMuted },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  topoLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titulo: { flex: 1, fontSize: 15.5, fontWeight: '700', color: COLORS.textPrimary },
  tagLido: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.successText,
    backgroundColor: COLORS.successBg,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  btnConfirmar: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  btnConfirmarTexto: { fontSize: 11.5, fontWeight: '700', color: COLORS.primary },
  data: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 3, marginBottom: 8 },
  corpo: { fontSize: 14, color: COLORS.textSecondary, lineHeight: 21 },
});
