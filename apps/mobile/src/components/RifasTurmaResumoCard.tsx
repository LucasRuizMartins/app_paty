import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resumirRifaPorTurma, type BilheteRifaItem } from '@ballet/shared';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

export function RifasTurmaResumoCard({
  bilhetes,
  turmaDestaque,
}: {
  bilhetes: BilheteRifaItem[];
  turmaDestaque?: string | null;
}) {
  const resumoTurmas = resumirRifaPorTurma(bilhetes);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Ionicons name="podium-outline" size={18} color={COLORS.primary} />
        <Text style={styles.titulo}>Progresso por Turma</Text>
      </View>
      <Text style={styles.sub}>
        Total de números distribuídos, quantos já foram vendidos e quantos faltam em cada turma.
      </Text>

      {resumoTurmas.map((t, idx) => {
        const destaque =
          Boolean(turmaDestaque) &&
          t.turmaNome.toLowerCase() === turmaDestaque?.toLowerCase();

        return (
          <View
            key={t.turmaNome}
            style={[
              styles.turmaBox,
              idx === 0 && { marginTop: 4 },
              destaque && styles.turmaBoxDestaque,
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={styles.nomeRow}>
                <Text style={styles.turmaNome}>{t.turmaNome}</Text>
                {destaque && <Text style={styles.tagSua}>Sua turma</Text>}
              </View>
              <Text style={styles.percent}>{t.percentualVendido}%</Text>
            </View>

            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.min(100, t.percentualVendido)}%` },
                ]}
              />
            </View>

            <View style={styles.statsRow}>
              <Text style={styles.statItem}>
                Total: <Text style={styles.bold}>{t.totalNumeros}</Text>
              </Text>
              <Text style={[styles.statItem, { color: COLORS.successText }]}>
                Vendidos: <Text style={styles.bold}>{t.vendidos}</Text>
              </Text>
              <Text style={[styles.statItem, { color: COLORS.accentWarmText }]}>
                Faltam: <Text style={styles.bold}>{t.faltam}</Text>
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
    ...CARD_SHADOW,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  titulo: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  sub: { fontSize: 12.5, color: COLORS.textSecondary },
  turmaBox: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  turmaBoxDestaque: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nomeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  turmaNome: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  tagSua: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  percent: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#E5E7EB',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: COLORS.primary,
  },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statItem: { fontSize: 12, color: COLORS.textSecondary },
  bold: { fontWeight: '800' },
});
