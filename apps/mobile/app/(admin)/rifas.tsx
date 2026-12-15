import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatarDataBR, formatarMoedaBRL } from '@ballet/shared';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { RifasTurmaResumoCard } from '@/components/RifasTurmaResumoCard';
import { useApp } from '@/contexts/AppContext';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

type SubAbaAdminRifa = 'resumo' | 'solicitacoes' | 'alfabetica' | 'nova';

export default function AdminRifasScreen() {
  const {
    rifaAtiva,
    bilhetesRifa,
    solicitacoesRifa,
    solicitacoesRifaPendentesCount,
    criarNovaRifa,
    responderSolicitacaoRifa,
  } = useApp();

  const [subAba, setSubAba] = useState<SubAbaAdminRifa>('resumo');
  const [nome, setNome] = useState('');
  const [premio, setPremio] = useState('');
  const [valorBilhete, setValorBilhete] = useState('10');
  const [numerosPorAluno, setNumerosPorAluno] = useState('10');
  const [dataSorteio, setDataSorteio] = useState('2026-07-18');
  const [feedback, setFeedback] = useState<string | null>(null);

  const totalVendidos = bilhetesRifa.filter((b) => b.status === 'vendido').length;
  const totalFaltam = bilhetesRifa.length - totalVendidos;

  // Agrupamento por aluna em ordem alfabetica mostrando todas as faixas atribuidas
  const distribuicaoPorAluna = useMemo(() => {
    const mapa = new Map<
      string,
      {
        alunoId: string;
        alunoNome: string;
        turmaNome: string;
        numeros: number[];
        vendidos: number;
      }
    >();

    for (const b of bilhetesRifa) {
      const atual = mapa.get(b.alunoId) ?? {
        alunoId: b.alunoId,
        alunoNome: b.alunoNome,
        turmaNome: b.turmaNome,
        numeros: [],
        vendidos: 0,
      };
      atual.numeros.push(b.numero);
      if (b.status === 'vendido') atual.vendidos += 1;
      mapa.set(b.alunoId, atual);
    }

    return Array.from(mapa.values())
      .map((item) => {
        const nums = [...item.numeros].sort((a, b) => a - b);
        // Agrupa faixas continuas (ex.: "#1-#10, #131-#140")
        const faixas: string[] = [];
        let inicio = nums[0];
        let anterior = nums[0];
        for (let i = 1; i < nums.length; i++) {
          if (nums[i] === anterior + 1) {
            anterior = nums[i];
          } else {
            faixas.push(inicio === anterior ? `#${inicio}` : `#${inicio}–#${anterior}`);
            inicio = nums[i];
            anterior = nums[i];
          }
        }
        if (nums.length > 0) {
          faixas.push(inicio === anterior ? `#${inicio}` : `#${inicio}–#${anterior}`);
        }
        return {
          ...item,
          total: nums.length,
          faltam: nums.length - item.vendidos,
          faixasLabel: faixas.join(', '),
        };
      })
      .sort((a, b) => a.alunoNome.localeCompare(b.alunoNome, 'pt-BR'));
  }, [bilhetesRifa]);

  function handleCriarRifa() {
    const val = Number(valorBilhete.replace(',', '.'));
    const qtd = Number(numerosPorAluno);
    if (!nome.trim() || !premio.trim() || !Number.isFinite(val) || val <= 0 || !Number.isInteger(qtd) || qtd <= 0) {
      setFeedback('Preencha nome, prêmio, valor do bilhete e quantidade de números por aluna.');
      return;
    }

    criarNovaRifa({
      nome: nome.trim(),
      premio: premio.trim(),
      valorBilhete: val,
      dataSorteio,
      numerosPorAluno: qtd,
    });
    setNome('');
    setPremio('');
    setFeedback(
      `Nova rifa criada! Distribuídos ${qtd} números por aluna em ordem alfabética a ${formatarMoedaBRL(val)} cada.`
    );
    setSubAba('alfabetica');
  }

  return (
    <View style={styles.screen}>
      <PreviewRoleSwitch />

      <View style={styles.subTabsBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subTabsContent}>
          <SubTabBtn label="Por Turma" ativo={subAba === 'resumo'} onPress={() => setSubAba('resumo')} />
          <SubTabBtn
            label={`Solicitações (${solicitacoesRifaPendentesCount})`}
            ativo={subAba === 'solicitacoes'}
            destaque={solicitacoesRifaPendentesCount > 0}
            onPress={() => setSubAba('solicitacoes')}
          />
          <SubTabBtn
            label="Ordem Alfabética"
            ativo={subAba === 'alfabetica'}
            onPress={() => setSubAba('alfabetica')}
          />
          <SubTabBtn label="+ Nova Rifa" ativo={subAba === 'nova'} onPress={() => setSubAba('nova')} />
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {feedback && (
          <View style={styles.feedbackBox}>
            <Ionicons name="checkmark-circle" size={16} color={COLORS.successText} />
            <Text style={styles.feedbackText}>{feedback}</Text>
            <TouchableOpacity onPress={() => setFeedback(null)}>
              <Ionicons name="close" size={15} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>
        )}

        {/* Header resumo da rifa ativa */}
        <View style={[styles.card, styles.heroCard]}>
          <View style={styles.rowBetween}>
            <Text style={styles.heroOverline}>
              CAMPANHA ATIVA • SORTEIO {formatarDataBR(rifaAtiva.dataSorteio)}
            </Text>
            {subAba !== 'nova' && (
              <TouchableOpacity style={styles.btnNovaRifaTopo} onPress={() => setSubAba('nova')}>
                <Ionicons name="add" size={14} color={COLORS.primary} />
                <Text style={styles.btnNovaRifaTopoText}>Criar Rifa</Text>
              </TouchableOpacity>
            )}
          </View>
          <Text style={styles.heroTitle}>{rifaAtiva.nome}</Text>
          <Text style={styles.heroSub}>
            {rifaAtiva.premio} • {formatarMoedaBRL(rifaAtiva.valorBilhete)} / número
          </Text>
          <View style={styles.heroKpiRow}>
            <View>
              <Text style={styles.heroKpiNum}>{rifaAtiva.numeroFinal}</Text>
              <Text style={styles.heroKpiLabel}>Total emitidos</Text>
            </View>
            <View>
              <Text style={styles.heroKpiNum}>{totalVendidos}</Text>
              <Text style={styles.heroKpiLabel}>Vendidos</Text>
            </View>
            <View>
              <Text style={styles.heroKpiNum}>{totalFaltam}</Text>
              <Text style={styles.heroKpiLabel}>Faltam</Text>
            </View>
            <View>
              <Text style={styles.heroKpiNum}>
                {formatarMoedaBRL(totalVendidos * rifaAtiva.valorBilhete)}
              </Text>
              <Text style={styles.heroKpiLabel}>Arrecadado</Text>
            </View>
          </View>
        </View>

        {subAba === 'resumo' && <RifasTurmaResumoCard bilhetes={bilhetesRifa} />}

        {subAba === 'solicitacoes' && (
          <View style={styles.secWrap}>
            <Text style={styles.secTitle}>Solicitações de Números Extras</Text>
            <Text style={styles.secSub}>
              Quando uma aluna vende todos os seus números e pede mais, ao aprovar o sistema aumenta o total da rifa (atualmente #{rifaAtiva.numeroFinal}) e gera os novos números automaticamente para ela.
            </Text>

            {solicitacoesRifa.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.emptyText}>Nenhuma solicitação de números extras no momento.</Text>
              </View>
            ) : (
              solicitacoesRifa.map((s) => (
                <View key={s.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.alunaNome}>{s.alunoNome}</Text>
                      <Text style={styles.itemMeta}>
                        {s.turmaNome} • Solicitou +{s.quantidadeSolicitada} números
                      </Text>
                      {s.faixaGerada && (
                        <Text style={styles.faixaOk}>Novos números gerados: {s.faixaGerada}</Text>
                      )}
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        s.status === 'aprovada'
                          ? { backgroundColor: COLORS.successBg }
                          : s.status === 'recusada'
                            ? { backgroundColor: COLORS.dangerBg }
                            : { backgroundColor: COLORS.accentWarmBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          s.status === 'aprovada'
                            ? { color: COLORS.successText }
                            : s.status === 'recusada'
                              ? { color: COLORS.dangerText }
                              : { color: COLORS.accentWarmText },
                        ]}
                      >
                        {s.status === 'aprovada'
                          ? 'Aprovada'
                          : s.status === 'recusada'
                            ? 'Recusada'
                            : 'Pendente'}
                      </Text>
                    </View>
                  </View>

                  {s.status === 'pendente' && (
                    <View style={styles.actionsRow}>
                      <TouchableOpacity
                        style={styles.btnAprovar}
                        onPress={() => setFeedback(responderSolicitacaoRifa(s.id, true))}
                      >
                        <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
                        <Text style={styles.btnTextWhite}>
                          Aprovar (+{s.quantidadeSolicitada} nºs)
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.btnRecusar}
                        onPress={() => setFeedback(responderSolicitacaoRifa(s.id, false))}
                      >
                        <Text style={styles.btnRecusarText}>Recusar</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ))
            )}
          </View>
        )}

        {subAba === 'alfabetica' && (
          <View style={styles.card}>
            <Text style={styles.secTitle}>Distribuição por Ordem Alfabética</Text>
            <Text style={styles.secSub}>
              Faixa de números atribuída a cada aluna (incluindo lotes extras aprovados).
            </Text>
            {distribuicaoPorAluna.map((item, idx) => (
              <View
                key={item.alunoId}
                style={[styles.distRow, idx === 0 && { borderTopWidth: 0, paddingTop: 4 }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.alunaNome}>{item.alunoNome}</Text>
                  <Text style={styles.itemMeta}>
                    {item.turmaNome} • Números: <Text style={styles.bold}>{item.faixasLabel}</Text>
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.distCount}>
                    {item.vendidos}/{item.total}
                  </Text>
                  <Text style={styles.itemMeta}>
                    {item.faltam === 0 ? 'Concluído' : `Faltam ${item.faltam}`}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {subAba === 'nova' && (
          <View style={styles.card}>
            <Text style={styles.secTitle}>Gerar Nova Rifa (Ordem Alfabética)</Text>
            <Text style={styles.secSub}>
              O sistema ordena automaticamente todas as alunas ativas de A a Z e distribui a quantidade escolhida para cada uma.
            </Text>

            <Text style={styles.label}>Nome da Rifa</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex.: Rifa Espetáculo de Encerramento"
              value={nome}
              onChangeText={setNome}
            />

            <Text style={styles.label}>Prêmio</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex.: Cesta Especial + Ingressos VIP"
              value={premio}
              onChangeText={setPremio}
            />

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Números por aluna</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  value={numerosPorAluno}
                  onChangeText={setNumerosPorAluno}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Valor por número (R$)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="decimal-pad"
                  value={valorBilhete}
                  onChangeText={setValorBilhete}
                />
              </View>
            </View>

            <Text style={styles.label}>Data do Sorteio (AAAA-MM-DD)</Text>
            <TextInput style={styles.input} value={dataSorteio} onChangeText={setDataSorteio} />

            <TouchableOpacity style={styles.btnPrimario} onPress={handleCriarRifa}>
              <Ionicons name="ticket-outline" size={18} color="#FFFFFF" />
              <Text style={styles.btnTextWhite}>Gerar e Distribuir em Ordem Alfabética</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function SubTabBtn({
  label,
  ativo,
  destaque,
  onPress,
}: {
  label: string;
  ativo: boolean;
  destaque?: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[
        styles.subTabBtn,
        ativo && styles.subTabBtnAtivo,
        !ativo && destaque && styles.subTabBtnDestaque,
      ]}
    >
      <Text
        style={[
          styles.subTabText,
          ativo && styles.subTabTextAtivo,
          !ativo && destaque && styles.subTabTextDestaque,
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  subTabsBar: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 10,
  },
  subTabsContent: { paddingHorizontal: 16, gap: 8 },
  subTabBtn: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  subTabBtnAtivo: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  subTabBtnDestaque: { backgroundColor: COLORS.accentWarmBg, borderColor: COLORS.accentWarmBorder },
  subTabText: { fontSize: 12.5, fontWeight: '600', color: COLORS.textSecondary },
  subTabTextAtivo: { color: '#FFFFFF', fontWeight: '700' },
  subTabTextDestaque: { color: COLORS.accentWarmText, fontWeight: '700' },
  content: { padding: 18, paddingBottom: 28, gap: 14 },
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
  heroCard: { backgroundColor: COLORS.primary, borderColor: COLORS.primaryDark },
  heroOverline: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.7, color: '#FECDD3', flex: 1 },
  btnNovaRifaTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  btnNovaRifaTopoText: { fontSize: 11.5, fontWeight: '800', color: COLORS.primary },
  heroTitle: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 13, color: '#FFE4E6' },
  heroKpiRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  heroKpiNum: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  heroKpiLabel: { fontSize: 11, color: '#FFE4E6' },
  secWrap: { gap: 12 },
  secTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  secSub: { fontSize: 12.5, color: COLORS.textSecondary, lineHeight: 18 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  alunaNome: { fontSize: 14.5, fontWeight: '700', color: COLORS.textPrimary },
  itemMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  bold: { fontWeight: '700', color: COLORS.textPrimary },
  faixaOk: { fontSize: 12, fontWeight: '700', color: COLORS.successText, marginTop: 4 },
  statusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  btnAprovar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0F766E',
    borderRadius: 12,
    paddingVertical: 11,
  },
  btnRecusar: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 16,
  },
  btnRecusarText: { color: COLORS.dangerText, fontSize: 13, fontWeight: '700' },
  btnPrimario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 6,
  },
  btnTextWhite: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  distRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    gap: 8,
  },
  distCount: { fontSize: 14.5, fontWeight: '800', color: COLORS.primary },
  label: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  twoCol: { flexDirection: 'row', gap: 10 },
  emptyText: { textAlign: 'center', color: COLORS.textMuted, fontSize: 13 },
});
