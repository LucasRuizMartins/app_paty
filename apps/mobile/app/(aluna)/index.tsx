import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatarDataBR } from '@ballet/shared';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { useApp } from '@/contexts/AppContext';
import {
  PREVIEW_AVISOS,
  PREVIEW_EVENTOS,
  PREVIEW_GRADE,
  type AvisoComCategoria,
} from '@/lib/previewData';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

const DIAS_SEMANA = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

export default function AlunaInicioScreen() {
  const router = useRouter();
  const {
    alunoSelecionado,
    rifaAtiva,
    bilhetesRifa,
    avisosLidosIds,
    marcarAvisoComoLido,
  } = useApp();

  const [avisoAberto, setAvisoAberto] = useState<AvisoComCategoria | null>(null);

  const aulas = alunoSelecionado ? PREVIEW_GRADE[alunoSelecionado.id] ?? [] : [];
  const proximaAula = aulas[0] ?? null;
  const proximoEvento = PREVIEW_EVENTOS[0] ?? null;

  const meusBilhetes = alunoSelecionado
    ? bilhetesRifa.filter((b) => b.alunoId === alunoSelecionado.id)
    : [];
  const vendidosRifa = meusBilhetes.filter((b) => b.status === 'vendido').length;
  const faltamRifa = meusBilhetes.length - vendidosRifa;

  return (
    <View style={styles.screen}>
      <PreviewRoleSwitch />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Saudacao da aluna (sem nenhuma secao de pagamento) */}
        <View style={styles.headerBlock}>
          <Text style={styles.saudacao}>
            Olá, {alunoSelecionado?.nome_completo ?? 'Bailarina'}
          </Text>
          <Text style={styles.subtitulo}>
            Turma:{' '}
            <Text style={styles.subDestaque}>
              {alunoSelecionado?.turma_principal ?? 'Ballet Infantil I'}
            </Text>
          </Text>
        </View>

        {/* 1. Card de Proxima Aula */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleGroup}>
              <Ionicons name="sparkles-outline" size={18} color={COLORS.primary} />
              <Text style={styles.cardSectionTitle}>Próxima Aula</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/(aluna)/agenda')}>
              <Text style={styles.linkAcao}>Ver agenda</Text>
            </TouchableOpacity>
          </View>

          {proximaAula ? (
            <View style={styles.aulaBox}>
              <View style={styles.aulaTop}>
                <View style={styles.diaPill}>
                  <Ionicons name="calendar-outline" size={14} color={COLORS.primary} />
                  <Text style={styles.diaPillText}>{DIAS_SEMANA[proximaAula.dia_semana]}</Text>
                </View>
                <Text style={styles.aulaHora}>
                  {proximaAula.hora_inicio.slice(0, 5)} – {proximaAula.hora_fim.slice(0, 5)}
                </Text>
              </View>
              <Text style={styles.aulaTurma}>{proximaAula.turmaNome}</Text>
              <View style={styles.metaRow}>
                <View style={styles.metaChip}>
                  <Ionicons name="location-outline" size={13} color={COLORS.textSecondary} />
                  <Text style={styles.metaText}>{proximaAula.sala ?? 'Sala Principal'}</Text>
                </View>
                <View style={styles.metaChip}>
                  <Ionicons name="shirt-outline" size={13} color={COLORS.textSecondary} />
                  <Text style={styles.metaText}>
                    Collant {alunoSelecionado?.tamanho_collant ?? 'Padrão'} • Sapatilha{' '}
                    {alunoSelecionado?.numeracao_sapatilha ?? '-'}
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <Text style={styles.vazio}>Nenhum horário regular vinculado.</Text>
          )}

          {proximoEvento && (
            <View style={styles.eventoStrip}>
              <Ionicons name="star-outline" size={15} color={COLORS.accentWarmText} />
              <Text style={styles.eventoStripText} numberOfLines={1}>
                <Text style={{ fontWeight: '700' }}>Ensaio Extra: </Text>
                {proximoEvento.titulo} ({formatarDataBR(proximoEvento.data_inicio)})
              </Text>
            </View>
          )}
        </View>

        {/* 2. Card de Rifa Ativa da Aluna */}
        <View style={[styles.card, styles.rifaCard]}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleGroup}>
              <Ionicons name="ticket-outline" size={18} color={COLORS.primary} />
              <Text style={styles.cardSectionTitle}>{rifaAtiva.nome}</Text>
            </View>
          </View>
          <Text style={styles.rifaResumo}>
            Você já vendeu <Text style={styles.bold}>{vendidosRifa}</Text> de{' '}
            <Text style={styles.bold}>{meusBilhetes.length}</Text> números atribuídos.
            {faltamRifa === 0
              ? ' Todos vendidos! Você já pode solicitar mais números.'
              : ` Faltam ${faltamRifa} número(s).`}
          </Text>
          <TouchableOpacity
            style={styles.btnPrimario}
            onPress={() => router.push('/(aluna)/rifas')}
          >
            <Ionicons name="ticket" size={17} color="#FFFFFF" />
            <Text style={styles.btnPrimarioText}>
              {faltamRifa === 0 ? 'Solicitar mais números' : 'Registrar vendas da Rifa'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 3. Acesso Rapido (sem pagamento) */}
        <View style={styles.quickGrid}>
          <QuickAction
            icon="calendar-clear-outline"
            label="Horários"
            onPress={() => router.push('/(aluna)/agenda')}
          />
          <QuickAction
            icon="ticket-outline"
            label="Rifas"
            onPress={() => router.push('/(aluna)/rifas')}
          />
          <QuickAction
            icon="chatbubbles-outline"
            label="Chat"
            onPress={() => router.push('/(aluna)/chat')}
          />
          <QuickAction
            icon="resize-outline"
            label="Medidas"
            onPress={() => router.push('/(aluna)/perfil')}
          />
        </View>

        {/* 4. Ultimos Avisos */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleGroup}>
              <Ionicons name="notifications-outline" size={18} color={COLORS.primary} />
              <Text style={styles.cardSectionTitle}>Últimos Avisos</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/(aluna)/avisos')}>
              <Text style={styles.linkAcao}>Ver mural</Text>
            </TouchableOpacity>
          </View>

          {PREVIEW_AVISOS.map((aviso, idx) => {
            const lido = avisosLidosIds.includes(aviso.id);
            return (
              <View
                key={aviso.id}
                style={[styles.avisoItem, idx === 0 && { borderTopWidth: 0, paddingTop: 4 }]}
              >
                <View style={styles.avisoTop}>
                  <Text style={styles.catTag}>{aviso.categoria ?? 'Comunicado'}</Text>
                  <Text style={styles.avisoData}>{formatarDataBR(aviso.criado_em)}</Text>
                </View>
                <View style={styles.avisoTituloRow}>
                  {!lido && <View style={styles.unreadDot} />}
                  <Text style={styles.avisoTitulo}>{aviso.titulo}</Text>
                </View>
                <Text style={styles.avisoResumo} numberOfLines={2}>
                  {aviso.conteudo}
                </Text>
                <View style={styles.avisoFooter}>
                  <TouchableOpacity onPress={() => setAvisoAberto(aviso)}>
                    <Text style={styles.linkAcao}>Ler comunicado completo ›</Text>
                  </TouchableOpacity>
                  {!lido && (
                    <TouchableOpacity
                      style={styles.confirmBtn}
                      onPress={() => marcarAvisoComoLido(aviso.id)}
                    >
                      <Text style={styles.confirmBtnText}>Confirmar leitura</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      <Modal
        visible={Boolean(avisoAberto)}
        transparent
        animationType="fade"
        onRequestClose={() => setAvisoAberto(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitulo}>{avisoAberto?.titulo}</Text>
            <Text style={styles.modalCorpo}>{avisoAberto?.conteudo}</Text>
            <TouchableOpacity
              style={styles.btnPrimario}
              onPress={() => {
                if (avisoAberto) marcarAvisoComoLido(avisoAberto.id);
                setAvisoAberto(null);
              }}
            >
              <Text style={styles.btnPrimarioText}>Confirmar leitura</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function QuickAction({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity activeOpacity={0.8} style={styles.quickBtn} onPress={onPress}>
      <View style={styles.quickIconBox}>
        <Ionicons name={icon} size={20} color={COLORS.primary} />
      </View>
      <Text style={styles.quickLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 18, paddingBottom: 28, gap: 16 },
  headerBlock: { gap: 3 },
  saudacao: { fontSize: 22, fontWeight: '800', color: COLORS.textPrimary },
  subtitulo: { fontSize: 13.5, color: COLORS.textSecondary },
  subDestaque: { color: COLORS.primary, fontWeight: '700' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
    ...CARD_SHADOW,
  },
  rifaCard: {
    borderColor: COLORS.primaryBorder,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.primary,
  },
  rifaResumo: { fontSize: 13.5, color: COLORS.textSecondary, lineHeight: 20 },
  bold: { fontWeight: '800', color: COLORS.textPrimary },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cardSectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  linkAcao: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  aulaBox: { backgroundColor: COLORS.background, borderRadius: 12, padding: 14, gap: 8 },
  aulaTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  diaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  diaPillText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  aulaHora: { fontSize: 13.5, fontWeight: '700', color: COLORS.textPrimary },
  aulaTurma: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  metaText: { fontSize: 12, color: COLORS.textSecondary },
  eventoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.accentWarmBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: COLORS.accentWarmBorder,
  },
  eventoStripText: { flex: 1, fontSize: 12.5, color: COLORS.accentWarmText },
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
  quickGrid: { flexDirection: 'row', gap: 10 },
  quickBtn: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  quickIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: { fontSize: 11.5, fontWeight: '600', color: COLORS.textPrimary },
  vazio: { fontSize: 13, color: COLORS.textMuted },
  avisoItem: { paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.divider, gap: 6 },
  avisoTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catTag: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.accentWarmText,
    backgroundColor: COLORS.accentWarmBg,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  avisoData: { fontSize: 11.5, color: COLORS.textMuted },
  avisoTituloRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary },
  avisoTitulo: { fontSize: 14.5, fontWeight: '700', color: COLORS.textPrimary, flex: 1 },
  avisoResumo: { fontSize: 13.5, color: COLORS.textSecondary, lineHeight: 20 },
  avisoFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  confirmBtn: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  confirmBtnText: { fontSize: 11.5, fontWeight: '700', color: COLORS.primary },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.48)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: COLORS.surface, borderRadius: 20, padding: 22, gap: 12 },
  modalTitulo: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  modalCorpo: { fontSize: 14, color: COLORS.textSecondary, lineHeight: 22 },
});
