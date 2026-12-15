import React, { useEffect, useState } from 'react';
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
import * as Clipboard from 'expo-clipboard';
import {
  formatarDataBR,
  formatarMoedaBRL,
  gerarPixBrCode,
  rotuloTipoEvento,
  selecionarProximaAula,
  type EventoCalendario,
  type GradeHoraria,
} from '@ballet/shared';
import { SeletorAlunoHeader } from '@/components/SeletorAlunoHeader';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  PREVIEW_AVISOS,
  PREVIEW_EVENTOS,
  PREVIEW_EXTRAS,
  PREVIEW_GRADE,
  PREVIEW_MENSALIDADES,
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

interface CobrancaDestaque {
  id: string;
  descricao: string;
  valor: number;
  vencimento: string;
  status: 'pendente' | 'vencido';
  pixTxid: string | null;
}

interface ProximaAulaInfo {
  turmaNome: string;
  diaSemana: number;
  horaInicio: string;
  horaFim: string;
  sala: string | null;
}

function inferirCategoriaAviso(aviso: AvisoComCategoria): 'Festival' | 'Feriado' | 'Comunicado' {
  if (aviso.categoria === 'Festival' || aviso.categoria === 'Feriado') return aviso.categoria;
  const texto = `${aviso.titulo} ${aviso.conteudo}`.toLowerCase();
  if (texto.includes('festival') || texto.includes('espetáculo') || texto.includes('figurino')) {
    return 'Festival';
  }
  if (texto.includes('feriado') || texto.includes('recesso')) {
    return 'Feriado';
  }
  return 'Comunicado';
}

export default function InicioScreen() {
  const router = useRouter();
  const {
    usuario,
    alunoSelecionado,
    configEscola,
    avisosLidosIds,
    marcarAvisoComoLido,
  } = useApp();

  const [cobrancaPrincipal, setCobrancaPrincipal] = useState<CobrancaDestaque | null>(null);
  const [totalPendenciasQtd, setTotalPendenciasQtd] = useState(0);
  const [proximaAula, setProximaAula] = useState<ProximaAulaInfo | null>(null);
  const [proximoEvento, setProximoEvento] = useState<EventoCalendario | null>(null);
  const [ultimosAvisos, setUltimosAvisos] = useState<AvisoComCategoria[]>([]);
  const [pixCopiadoMsg, setPixCopiadoMsg] = useState<string | null>(null);
  const [avisoAberto, setAvisoAberto] = useState<AvisoComCategoria | null>(null);

  useEffect(() => {
    setPixCopiadoMsg(null);

    async function carregarTelaInicial() {
      if (!isSupabaseConfigured) {
        setUltimosAvisos(PREVIEW_AVISOS);
        setProximoEvento(PREVIEW_EVENTOS[0] ?? null);

        if (!alunoSelecionado) return;

        const abertas: CobrancaDestaque[] = [
          ...PREVIEW_MENSALIDADES.filter(
            (m) =>
              m.aluno_id === alunoSelecionado.id &&
              (m.status === 'pendente' || m.status === 'vencido')
          ).map((m) => ({
            id: m.id,
            descricao: `Mensalidade ${m.competencia}`,
            valor: m.valor_cobrado,
            vencimento: m.data_vencimento,
            status: m.status as 'pendente' | 'vencido',
            pixTxid: m.pix_txid,
          })),
          ...PREVIEW_EXTRAS.filter(
            (e) =>
              e.aluno_id === alunoSelecionado.id &&
              (e.status === 'pendente' || e.status === 'vencido')
          ).map((e) => ({
            id: e.id,
            descricao: e.descricao,
            valor: e.valor_cobrado,
            vencimento: e.data_vencimento,
            status: e.status as 'pendente' | 'vencido',
            pixTxid: e.pix_txid,
          })),
        ].sort((a, b) => a.vencimento.localeCompare(b.vencimento));

        setTotalPendenciasQtd(abertas.length);
        setCobrancaPrincipal(abertas[0] ?? null);

        const aulas = PREVIEW_GRADE[alunoSelecionado.id] ?? [];
        const proxima = selecionarProximaAula(aulas);
        if (proxima) {
          setProximaAula({
            turmaNome: proxima.turmaNome,
            diaSemana: proxima.dia_semana,
            horaInicio: proxima.hora_inicio,
            horaFim: proxima.hora_fim,
            sala: proxima.sala,
          });
        } else {
          setProximaAula(null);
        }
        return;
      }

      const [avisosRes, eventosRes] = await Promise.all([
        supabase.from('avisos').select('*').order('criado_em', { ascending: false }).limit(3),
        supabase
          .from('eventos_calendario')
          .select('*')
          .gte('data_fim', new Date().toISOString())
          .order('data_inicio', { ascending: true })
          .limit(1),
      ]);

      setUltimosAvisos((avisosRes.data as AvisoComCategoria[] | null) ?? []);
      setProximoEvento((eventosRes.data?.[0] as EventoCalendario | undefined) ?? null);

      if (!alunoSelecionado) return;

      const [mensRes, extrasRes, matsRes] = await Promise.all([
        supabase
          .from('mensalidades')
          .select('id, competencia, valor_cobrado, data_vencimento, status, pix_txid')
          .eq('aluno_id', alunoSelecionado.id)
          .in('status', ['pendente', 'vencido'])
          .order('data_vencimento', { ascending: true }),
        supabase
          .from('cobrancas_extras')
          .select('id, descricao, valor_cobrado, data_vencimento, status, pix_txid')
          .eq('aluno_id', alunoSelecionado.id)
          .in('status', ['pendente', 'vencido'])
          .order('data_vencimento', { ascending: true }),
        supabase
          .from('matriculas_turma')
          .select('turma_id, turmas(nome)')
          .eq('aluno_id', alunoSelecionado.id)
          .eq('ativa', true),
      ]);

      const abertas: CobrancaDestaque[] = [
        ...(mensRes.data ?? []).map((m) => ({
          id: m.id,
          descricao: `Mensalidade ${m.competencia}`,
          valor: Number(m.valor_cobrado),
          vencimento: m.data_vencimento,
          status: m.status as 'pendente' | 'vencido',
          pixTxid: m.pix_txid,
        })),
        ...(extrasRes.data ?? []).map((c) => ({
          id: c.id,
          descricao: c.descricao,
          valor: Number(c.valor_cobrado),
          vencimento: c.data_vencimento,
          status: c.status as 'pendente' | 'vencido',
          pixTxid: c.pix_txid,
        })),
      ].sort((a, b) => a.vencimento.localeCompare(b.vencimento));

      setTotalPendenciasQtd(abertas.length);
      setCobrancaPrincipal(abertas[0] ?? null);

      const turmaIds = (matsRes.data ?? []).map((m) => m.turma_id);
      if (turmaIds.length > 0) {
        const { data: gradeData } = await supabase
          .from('grade_horaria')
          .select('*')
          .in('turma_id', turmaIds)
          .order('dia_semana')
          .order('hora_inicio');

        const g = selecionarProximaAula((gradeData as GradeHoraria[] | null) ?? []);
        if (g) {
          const mat = (matsRes.data ?? []).find((m) => m.turma_id === g.turma_id);
          const turmaNome =
            (mat?.turmas as unknown as { nome?: string } | null)?.nome ?? 'Turma regular';
          setProximaAula({
            turmaNome,
            diaSemana: g.dia_semana,
            horaInicio: g.hora_inicio,
            horaFim: g.hora_fim,
            sala: g.sala,
          });
        } else {
          setProximaAula(null);
        }
      } else {
        setProximaAula(null);
      }
    }

    carregarTelaInicial();
  }, [alunoSelecionado]);

  async function copiarPixDireto() {
    if (!cobrancaPrincipal || !configEscola?.pix_chave) {
      setPixCopiadoMsg('Chave Pix da escola ainda não configurada.');
      return;
    }
    try {
      const codigo = gerarPixBrCode({
        chavePix: configEscola.pix_chave,
        nomeRecebedor: configEscola.pix_nome_recebedor || configEscola.nome_escola,
        cidadeRecebedor: configEscola.pix_cidade_recebedor || 'BRASIL',
        valor: cobrancaPrincipal.valor,
        txid: cobrancaPrincipal.pixTxid ?? undefined,
      });
      await Clipboard.setStringAsync(codigo);
      setPixCopiadoMsg(
        `Código Pix de ${formatarMoedaBRL(cobrancaPrincipal.valor)} copiado! Cole no app do seu banco.`
      );
    } catch (err) {
      setPixCopiadoMsg(
        err instanceof Error ? err.message : 'Não foi possível gerar o código Pix.'
      );
    }
  }

  return (
    <View style={styles.screen}>
      <SeletorAlunoHeader />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Saudacao */}
        <View style={styles.headerBlock}>
          <Text style={styles.saudacao}>
            Olá, {usuario?.nome_completo?.split(' ')[0] ?? 'Família'}
          </Text>
          {alunoSelecionado && (
            <Text style={styles.subtitulo}>
              Resumo de{' '}
              <Text style={styles.subtituloDestaque}>{alunoSelecionado.nome_completo}</Text>
              {alunoSelecionado.turma_principal
                ? ` • ${alunoSelecionado.turma_principal}`
                : ''}
            </Text>
          )}
        </View>

        {/* 1. Card de Resumo Financeiro com CTA direto */}
        {cobrancaPrincipal ? (
          <View
            style={[
              styles.card,
              styles.financeCard,
              cobrancaPrincipal.status === 'vencido' && styles.financeCardVencido,
            ]}
          >
            <View style={styles.financeTopRow}>
              <View style={styles.iconCircleWarm}>
                <Ionicons
                  name="wallet-outline"
                  size={20}
                  color={
                    cobrancaPrincipal.status === 'vencido'
                      ? COLORS.dangerText
                      : COLORS.accentWarmIcon
                  }
                />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.financeBadgeRow}>
                  <Text style={styles.financeOverline}>RESUMO FINANCEIRO</Text>
                  <View
                    style={[
                      styles.statusPill,
                      cobrancaPrincipal.status === 'vencido'
                        ? styles.statusPillDanger
                        : styles.statusPillWarm,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        cobrancaPrincipal.status === 'vencido'
                          ? styles.statusPillTextDanger
                          : styles.statusPillTextWarm,
                      ]}
                    >
                      {cobrancaPrincipal.status === 'vencido' ? 'Vencida' : 'Em aberto'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.financeDescricao}>{cobrancaPrincipal.descricao}</Text>
              </View>
            </View>

            <View style={styles.financeValueRow}>
              <View>
                <Text style={styles.financeValor}>
                  {formatarMoedaBRL(cobrancaPrincipal.valor)}
                </Text>
                <View style={styles.vencimentoRow}>
                  <Ionicons name="time-outline" size={14} color={COLORS.textSecondary} />
                  <Text style={styles.vencimentoTexto}>
                    Vencimento em {formatarDataBR(cobrancaPrincipal.vencimento)}
                  </Text>
                </View>
              </View>
              {totalPendenciasQtd > 1 && (
                <Text style={styles.maisPendencias}>+{totalPendenciasQtd - 1} outra(s)</Text>
              )}
            </View>

            {pixCopiadoMsg && (
              <View style={styles.pixFeedback}>
                <Ionicons name="checkmark-circle" size={16} color={COLORS.successText} />
                <Text style={styles.pixFeedbackText}>{pixCopiadoMsg}</Text>
              </View>
            )}

            <View style={styles.ctaRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.btnPrimario}
                onPress={copiarPixDireto}
              >
                <Ionicons name="copy-outline" size={17} color="#FFFFFF" />
                <Text style={styles.btnPrimarioText}>Copiar código Pix</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.btnSecundario}
                onPress={() => router.push('/(tabs)/financeiro')}
              >
                <Text style={styles.btnSecundarioText}>Enviar comprovante</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={[styles.card, styles.financeCardOk]}>
            <View style={styles.financeTopRow}>
              <View style={styles.iconCircleOk}>
                <Ionicons name="checkmark-circle-outline" size={22} color={COLORS.successText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.okTitulo}>Financeiro em dia</Text>
                <Text style={styles.okSub}>
                  Nenhuma mensalidade ou taxa pendente para {alunoSelecionado?.nome_completo}.
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* 2. Secao Proxima Aula (preenchimento inteligente) */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleGroup}>
              <Ionicons name="sparkles-outline" size={18} color={COLORS.primary} />
              <Text style={styles.cardSectionTitle}>Próxima Aula</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/(tabs)/agenda')}>
              <Text style={styles.linkAcao}>Ver agenda</Text>
            </TouchableOpacity>
          </View>

          {proximaAula ? (
            <View style={styles.aulaBox}>
              <View style={styles.aulaInfoTop}>
                <View style={styles.aulaDiaBadge}>
                  <Ionicons name="calendar-outline" size={14} color={COLORS.primary} />
                  <Text style={styles.aulaDiaTexto}>
                    {DIAS_SEMANA[proximaAula.diaSemana]}
                  </Text>
                </View>
                <Text style={styles.aulaHorario}>
                  {proximaAula.horaInicio.slice(0, 5)} – {proximaAula.horaFim.slice(0, 5)}
                </Text>
              </View>

              <Text style={styles.aulaTurma}>{proximaAula.turmaNome}</Text>

              <View style={styles.aulaMetaRow}>
                <View style={styles.metaChip}>
                  <Ionicons name="location-outline" size={13} color={COLORS.textSecondary} />
                  <Text style={styles.metaChipText}>
                    {proximaAula.sala ?? 'Sala Principal'}
                  </Text>
                </View>
                <View style={styles.metaChip}>
                  <Ionicons name="shirt-outline" size={13} color={COLORS.textSecondary} />
                  <Text style={styles.metaChipText}>
                    Collant {alunoSelecionado?.tamanho_collant ?? 'Padrão'} • Sapatilha{' '}
                    {alunoSelecionado?.numeracao_sapatilha ?? '-'}
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <Text style={styles.vazio}>Nenhum horário regular vinculado ainda.</Text>
          )}

          {proximoEvento && (
            <View style={styles.eventoStrip}>
              <Ionicons name="star-outline" size={15} color={COLORS.accentWarmText} />
              <Text style={styles.eventoStripText} numberOfLines={1}>
                <Text style={{ fontWeight: '700' }}>{rotuloTipoEvento(proximoEvento.tipo)}: </Text>
                {proximoEvento.titulo} ({formatarDataBR(proximoEvento.data_inicio)})
              </Text>
            </View>
          )}
        </View>

        {/* 3. Acesso Rapido */}
        <View style={styles.quickGrid}>
          <QuickAction
            icon="qr-code-outline"
            label="Pagar Pix"
            onPress={() => router.push('/(tabs)/financeiro')}
          />
          <QuickAction
            icon="calendar-clear-outline"
            label="Horários"
            onPress={() => router.push('/(tabs)/agenda')}
          />
          <QuickAction
            icon="resize-outline"
            label="Medidas"
            onPress={() => router.push('/(tabs)/perfil')}
          />
          <QuickAction
            icon="chatbubbles-outline"
            label="Chats"
            onPress={() => router.push('/(tabs)/chat')}
          />
        </View>

        {/* 4. Ultimos Avisos da Escola */}
        <View style={styles.card}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleGroup}>
              <Ionicons name="notifications-outline" size={18} color={COLORS.primary} />
              <Text style={styles.cardSectionTitle}>Últimos Avisos</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/(tabs)/comunidade')}>
              <Text style={styles.linkAcao}>Ver mural</Text>
            </TouchableOpacity>
          </View>

          {ultimosAvisos.length === 0 ? (
            <Text style={styles.vazio}>Nenhum comunicado publicado recentemente.</Text>
          ) : (
            ultimosAvisos.map((aviso, index) => {
              const categoria = inferirCategoriaAviso(aviso);
              const lido = avisosLidosIds.includes(aviso.id);
              const isFestival = categoria === 'Festival';

              return (
                <View
                  key={aviso.id}
                  style={[styles.avisoItem, index === 0 && { borderTopWidth: 0, paddingTop: 4 }]}
                >
                  <View style={styles.avisoTopRow}>
                    <View
                      style={[
                        styles.catTag,
                        isFestival ? styles.catTagWarm : styles.catTagPrimary,
                      ]}
                    >
                      <Ionicons
                        name={isFestival ? 'sparkles' : 'calendar'}
                        size={11}
                        color={isFestival ? COLORS.accentWarmText : COLORS.primary}
                      />
                      <Text
                        style={[
                          styles.catTagText,
                          isFestival ? styles.catTagTextWarm : styles.catTagTextPrimary,
                        ]}
                      >
                        {categoria}
                      </Text>
                    </View>
                    <Text style={styles.avisoData}>{formatarDataBR(aviso.criado_em)}</Text>
                  </View>

                  <View style={styles.avisoTituloRow}>
                    {!lido && <View style={styles.unreadDot} />}
                    <Text style={styles.avisoTitulo} numberOfLines={1}>
                      {aviso.titulo}
                    </Text>
                  </View>

                  <Text style={styles.avisoResumo} numberOfLines={2}>
                    {aviso.conteudo}
                  </Text>

                  <View style={styles.avisoFooterRow}>
                    <TouchableOpacity
                      style={styles.lerMaisBtn}
                      onPress={() => setAvisoAberto(aviso)}
                    >
                      <Text style={styles.lerMaisText}>Ler comunicado completo</Text>
                      <Ionicons name="chevron-forward" size={14} color={COLORS.primary} />
                    </TouchableOpacity>

                    {lido ? (
                      <View style={styles.lidoTag}>
                        <Ionicons name="checkmark-done" size={14} color={COLORS.successText} />
                        <Text style={styles.lidoTagText}>Lido</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.confirmarBtn}
                        onPress={() => marcarAvisoComoLido(aviso.id)}
                      >
                        <Text style={styles.confirmarBtnText}>Confirmar leitura</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Modal de leitura completa do comunicado */}
      <Modal
        visible={Boolean(avisoAberto)}
        transparent
        animationType="fade"
        onRequestClose={() => setAvisoAberto(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTag}>
                {avisoAberto ? inferirCategoriaAviso(avisoAberto) : 'Comunicado'}
              </Text>
              <TouchableOpacity onPress={() => setAvisoAberto(null)}>
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalTitulo}>{avisoAberto?.titulo}</Text>
            {avisoAberto && (
              <Text style={styles.modalData}>
                Publicado em {formatarDataBR(avisoAberto.criado_em)}
              </Text>
            )}
            <Text style={styles.modalCorpo}>{avisoAberto?.conteudo}</Text>

            <TouchableOpacity
              style={styles.btnPrimario}
              onPress={() => {
                if (avisoAberto) marcarAvisoComoLido(avisoAberto.id);
                setAvisoAberto(null);
              }}
            >
              <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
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
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: 18,
    paddingBottom: 28,
    gap: 16,
  },
  headerBlock: {
    gap: 3,
  },
  saudacao: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
  },
  subtitulo: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
  },
  subtituloDestaque: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  financeCard: {
    borderColor: COLORS.accentWarmBorder,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.accentWarmIcon,
    gap: 14,
  },
  financeCardVencido: {
    borderColor: COLORS.dangerBorder,
    borderLeftColor: COLORS.dangerText,
  },
  financeCardOk: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  financeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircleWarm: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.accentWarmBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleOk: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  financeBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  financeOverline: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: COLORS.textMuted,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusPillWarm: {
    backgroundColor: COLORS.accentWarmBg,
  },
  statusPillDanger: {
    backgroundColor: COLORS.dangerBg,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusPillTextWarm: {
    color: COLORS.accentWarmText,
  },
  statusPillTextDanger: {
    color: COLORS.dangerText,
  },
  financeDescricao: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  financeValueRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 14,
  },
  financeValor: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.5,
  },
  vencimentoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  vencimentoTexto: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  maisPendencias: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  pixFeedback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  pixFeedbackText: {
    flex: 1,
    fontSize: 12.5,
    color: COLORS.successText,
    fontWeight: '600',
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  btnPrimario: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  btnPrimarioText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  btnSecundario: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.primarySoft,
    paddingVertical: 13,
    paddingHorizontal: 12,
  },
  btnSecundarioText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  okTitulo: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.successText,
  },
  okSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  cardSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  linkAcao: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  aulaBox: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  aulaInfoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  aulaDiaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  aulaDiaTexto: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  aulaHorario: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  aulaTurma: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  aulaMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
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
  metaChipText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  eventoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 12,
    backgroundColor: COLORS.accentWarmBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: COLORS.accentWarmBorder,
  },
  eventoStripText: {
    flex: 1,
    fontSize: 12.5,
    color: COLORS.accentWarmText,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 10,
  },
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
  quickLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  vazio: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  avisoItem: {
    paddingTop: 14,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    gap: 6,
  },
  avisoTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  catTagWarm: {
    backgroundColor: COLORS.accentWarmBg,
  },
  catTagPrimary: {
    backgroundColor: COLORS.primarySoft,
  },
  catTagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  catTagTextWarm: {
    color: COLORS.accentWarmText,
  },
  catTagTextPrimary: {
    color: COLORS.primary,
  },
  avisoData: {
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  avisoTituloRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
  avisoTitulo: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  avisoResumo: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  avisoFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  lerMaisBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  lerMaisText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  confirmarBtn: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  confirmarBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  lidoTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  lidoTagText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.successText,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 22,
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTag: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  modalTitulo: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  modalData: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  modalCorpo: {
    fontSize: 14,
    color: COLORS.textSecondary,
    lineHeight: 22,
    marginVertical: 8,
  },
});
