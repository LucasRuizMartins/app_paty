import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import {
  formatarDataBR,
  formatarMoedaBRL,
  gerarPixBrCode,
  type BilheteRifaItem,
} from '@ballet/shared';
import { useApp } from '@/contexts/AppContext';
import { RifasTurmaResumoCard } from '@/components/RifasTurmaResumoCard';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

export function RifasAlunaContent() {
  const {
    alunoSelecionado,
    configEscola,
    rifaAtiva,
    temRifaAtiva,
    bilhetesRifa,
    resumoRifaPorTurma,
    solicitacoesRifa,
    acertosRifa,
    registrarVendaBilhete,
    cancelarVendaBilhete,
    solicitarMaisNumerosRifa,
    enviarAcertoRifa,
  } = useApp();

  const [aba, setAba] = useState<'meus' | 'turmas'>('meus');
  const [bilheteModal, setBilheteModal] = useState<BilheteRifaItem | null>(null);
  const [compradorNome, setCompradorNome] = useState('');
  const [compradorContato, setCompradorContato] = useState('');

  const [modalExtraAberto, setModalExtraAberto] = useState(false);
  const [qtdExtra, setQtdExtra] = useState('10');
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!alunoSelecionado) {
    return (
      <View style={styles.emptyWrap}>
        <Text style={styles.emptyText}>Nenhuma aluna selecionada.</Text>
      </View>
    );
  }

  if (!temRifaAtiva) {
    return (
      <View style={styles.emptyWrap}>
        <Text style={styles.emptyText}>Nenhuma rifa ativa no momento.</Text>
      </View>
    );
  }

  const meusBilhetes = bilhetesRifa
    .filter((b) => b.alunoId === alunoSelecionado.id)
    .sort((a, b) => a.numero - b.numero);

  const vendidos = meusBilhetes.filter((b) => b.status === 'vendido').length;
  const faltam = meusBilhetes.length - vendidos;
  const terminouTodos = meusBilhetes.length > 0 && faltam === 0;

  const minhasSolicitacoes = solicitacoesRifa.filter((s) => s.alunoId === alunoSelecionado.id);
  const temSolicitacaoPendente = minhasSolicitacoes.some((s) => s.status === 'pendente');
  const meusAcertos = acertosRifa.filter((a) => a.alunoId === alunoSelecionado.id);
  const bilhetesJaRepassados = meusAcertos
    .filter((a) => a.status === 'confirmado' || a.status === 'em_analise')
    .reduce((acc, a) => acc + a.quantidadeBilhetes, 0);
  const bilhetesParaRepassar = Math.max(0, vendidos - bilhetesJaRepassados);
  const valorParaRepassar = bilhetesParaRepassar * rifaAtiva.valorBilhete;

  async function copiarPixRepasse() {
    if (!configEscola?.pix_chave || valorParaRepassar <= 0) return;
    const codigo = gerarPixBrCode({
      chavePix: configEscola.pix_chave,
      nomeRecebedor: configEscola.pix_nome_recebedor || configEscola.nome_escola,
      cidadeRecebedor: configEscola.pix_cidade_recebedor || 'BRASIL',
      valor: valorParaRepassar,
      txid: `RIFA${alunoSelecionado?.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 12).toUpperCase()}`,
    });
    await Clipboard.setStringAsync(codigo);
    setFeedback(
      `Pix de repasse (${formatarMoedaBRL(valorParaRepassar)}) copiado! Após transferir, anexe o comprovante.`
    );
  }

  async function anexarComprovanteRepasse() {
    if (!alunoSelecionado || bilhetesParaRepassar <= 0) return;
    let nomeArquivo = `comprovante-rifa-${Date.now()}.jpg`;
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });
      if (res.canceled) return;
      if (res.assets?.[0]?.name) nomeArquivo = res.assets[0].name;
    } catch {
      // fallback em ambientes web sem dialogo nativo
    }

    enviarAcertoRifa({
      alunoId: alunoSelecionado.id,
      alunoNome: alunoSelecionado.nome_completo,
      turmaNome: alunoSelecionado.turma_principal ?? 'Turma regular',
      quantidadeBilhetes: bilhetesParaRepassar,
      valorTotal: valorParaRepassar,
      comprovanteNome: nomeArquivo,
      onErro: setFeedback,
    });
    setFeedback(
      `Comprovante do repasse de ${bilhetesParaRepassar} bilhete(s) (${formatarMoedaBRL(valorParaRepassar)}) enviado para conciliação da Administradora!`
    );
  }

  function abrirModalBilhete(b: BilheteRifaItem) {
    setBilheteModal(b);
    setCompradorNome(b.compradorNome ?? '');
    setCompradorContato(b.compradorContato ?? '');
  }

  async function salvarVenda() {
    if (!bilheteModal) return;
    if (!compradorNome.trim() || !compradorContato.trim()) {
      setFeedback('Informe o nome e o telefone de contato de quem comprou o número.');
      return;
    }
    const res = await registrarVendaBilhete(bilheteModal.id, compradorNome, compradorContato);
    if (!res.ok) {
      setFeedback(res.erro);
      return;
    }
    setFeedback(`Número #${String(bilheteModal.numero).padStart(3, '0')} marcado como vendido para ${compradorNome.trim()}!`);
    setBilheteModal(null);
  }

  async function desmarcarVenda() {
    if (!bilheteModal) return;
    const res = await cancelarVendaBilhete(bilheteModal.id);
    if (!res.ok) {
      setFeedback(res.erro);
      return;
    }
    setFeedback(`Número #${String(bilheteModal.numero).padStart(3, '0')} voltou para disponível.`);
    setBilheteModal(null);
  }

  async function enviarSolicitacaoExtra() {
    if (!alunoSelecionado) return;
    const qtd = Number(qtdExtra);
    if (!Number.isInteger(qtd) || qtd <= 0) {
      setFeedback('Informe uma quantidade válida de números extras.');
      return;
    }
    const res = await solicitarMaisNumerosRifa(
      {
        id: alunoSelecionado.id,
        nome: alunoSelecionado.nome_completo,
        turma: alunoSelecionado.turma_principal ?? 'Turma regular',
      },
      qtd
    );
    setFeedback(res.mensagem);
    setModalExtraAberto(false);
  }

  return (
    <View style={styles.screen}>
      <View style={styles.subBar}>
        <TouchableOpacity
          style={[styles.subBtn, aba === 'meus' && styles.subBtnAtivo]}
          onPress={() => setAba('meus')}
        >
          <Ionicons
            name={aba === 'meus' ? 'ticket' : 'ticket-outline'}
            size={15}
            color={aba === 'meus' ? '#FFFFFF' : COLORS.textSecondary}
          />
          <Text style={[styles.subText, aba === 'meus' && styles.subTextAtivo]}>
            Meus Números ({meusBilhetes.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.subBtn, aba === 'turmas' && styles.subBtnAtivo]}
          onPress={() => setAba('turmas')}
        >
          <Ionicons
            name={aba === 'turmas' ? 'podium' : 'podium-outline'}
            size={15}
            color={aba === 'turmas' ? '#FFFFFF' : COLORS.textSecondary}
          />
          <Text style={[styles.subText, aba === 'turmas' && styles.subTextAtivo]}>
            Por Turma
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Card resumo da campanha */}
        <View style={[styles.card, styles.campanhaCard]}>
          <View style={styles.campanhaTop}>
            <View style={styles.campanhaBadge}>
              <Ionicons name="sparkles" size={12} color="#FFE4E6" />
              <Text style={styles.campanhaBadgeText}>RIFA ATIVA</Text>
            </View>
            <Text style={styles.campanhaSorteio}>
              Sorteio: {formatarDataBR(rifaAtiva.dataSorteio)}
            </Text>
          </View>
          <Text style={styles.campanhaNome}>{rifaAtiva.nome}</Text>
          <Text style={styles.campanhaPremio}>Prêmio: {rifaAtiva.premio}</Text>
          <View style={styles.campanhaMetaRow}>
            <Text style={styles.campanhaMeta}>
              Valor: <Text style={styles.boldWhite}>{formatarMoedaBRL(rifaAtiva.valorBilhete)}</Text>
            </Text>
            <Text style={styles.campanhaMeta}>
              Total da escola: <Text style={styles.boldWhite}>{rifaAtiva.numeroFinal} números</Text>
            </Text>
          </View>
        </View>

        {feedback && (
          <View style={styles.feedbackBox}>
            <Ionicons name="checkmark-circle" size={16} color={COLORS.successText} />
            <Text style={styles.feedbackText}>{feedback}</Text>
            <TouchableOpacity onPress={() => setFeedback(null)}>
              <Ionicons name="close" size={15} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>
        )}

        {aba === 'meus' ? (
          <>
            {/* KPIs da aluna */}
            <View style={styles.kpiRow}>
              <View style={styles.kpiCard}>
                <Text style={[styles.kpiNum, { color: COLORS.successText }]}>{vendidos}</Text>
                <Text style={styles.kpiLabel}>Vendidos</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={[styles.kpiNum, { color: COLORS.accentWarmText }]}>{faltam}</Text>
                <Text style={styles.kpiLabel}>Faltam</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={[styles.kpiNum, { color: COLORS.primary }]}>
                  {formatarMoedaBRL(vendidos * rifaAtiva.valorBilhete)}
                </Text>
                <Text style={styles.kpiLabel}>Vendido</Text>
              </View>
            </View>

            {/* Card de solicitacao de mais numeros */}
            {terminouTodos ? (
              <View style={[styles.card, styles.extraCard]}>
                <View style={styles.extraTop}>
                  <Ionicons name="trophy" size={22} color={COLORS.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.extraTitulo}>
                      Parabéns! Todos os números foram vendidos!
                    </Text>
                    <Text style={styles.extraSub}>
                      {temSolicitacaoPendente
                        ? 'Sua solicitação de novos números está aguardando aprovação da Administradora.'
                        : 'Você já pode solicitar mais números. Ao ser aprovado pela Administradora, novos números serão gerados para você.'}
                    </Text>
                  </View>
                </View>

                {!temSolicitacaoPendente && (
                  <TouchableOpacity
                    style={styles.btnPrimario}
                    onPress={() => setModalExtraAberto(true)}
                  >
                    <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.btnPrimarioText}>Solicitar mais números</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <View style={styles.dicaStrip}>
                <Ionicons name="information-circle-outline" size={16} color={COLORS.textSecondary} />
                <Text style={styles.dicaText}>
                  Toque em um número abaixo para registrar nome e telefone de quem comprou. Ao vender todos, você poderá solicitar mais números!
                </Text>
              </View>
            )}

            {/* Repasse financeiro da rifa para a escola */}
            {(bilhetesParaRepassar > 0 || meusAcertos.length > 0) && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Repasse da Rifa para a Escola</Text>
                {bilhetesParaRepassar > 0 ? (
                  <>
                    <Text style={styles.solSub}>
                      Você tem {bilhetesParaRepassar} bilhete(s) vendido(s) aguardando repasse (
                      {formatarMoedaBRL(valorParaRepassar)}).
                    </Text>
                    <View style={styles.modalBtns}>
                      <TouchableOpacity style={styles.btnSecundario} onPress={copiarPixRepasse}>
                        <Text style={styles.btnSecundarioText}>Copiar Pix</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.btnPrimario}
                        onPress={anexarComprovanteRepasse}
                      >
                        <Ionicons name="cloud-upload-outline" size={16} color="#FFFFFF" />
                        <Text style={styles.btnPrimarioText}>Enviar Comprovante</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                ) : (
                  <Text style={styles.solSub}>
                    Todos os bilhetes vendidos já possuem repasse enviado.
                  </Text>
                )}

                {meusAcertos.map((ac) => (
                  <View key={ac.id} style={styles.solRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.solTitle}>
                        {ac.quantidadeBilhetes} bilhete(s) • {formatarMoedaBRL(ac.valorTotal)}
                      </Text>
                      <Text style={styles.solSub}>
                        {ac.comprovanteNome} • {formatarDataBR(ac.enviadoEm)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.solBadge,
                        ac.status === 'confirmado'
                          ? { backgroundColor: COLORS.successBg }
                          : ac.status === 'rejeitado'
                            ? { backgroundColor: COLORS.dangerBg }
                            : { backgroundColor: COLORS.accentWarmBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.solBadgeText,
                          ac.status === 'confirmado'
                            ? { color: COLORS.successText }
                            : ac.status === 'rejeitado'
                              ? { color: COLORS.dangerText }
                              : { color: COLORS.accentWarmText },
                        ]}
                      >
                        {ac.status === 'confirmado'
                          ? 'Confirmado'
                          : ac.status === 'rejeitado'
                            ? 'Recusado'
                            : 'Em análise'}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Status de solicitacoes anteriores da aluna */}
            {minhasSolicitacoes.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Minhas Solicitações de Números Extras</Text>
                {minhasSolicitacoes.map((s) => (
                  <View key={s.id} style={styles.solRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.solTitle}>+{s.quantidadeSolicitada} números extras</Text>
                      <Text style={styles.solSub}>
                        {s.faixaGerada ? `Gerados: ${s.faixaGerada}` : `Enviado em ${formatarDataBR(s.solicitadoEm)}`}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.solBadge,
                        s.status === 'aprovada'
                          ? { backgroundColor: COLORS.successBg }
                          : s.status === 'recusada'
                            ? { backgroundColor: COLORS.dangerBg }
                            : { backgroundColor: COLORS.accentWarmBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.solBadgeText,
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
                            : 'Aguardando Admin'}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Grade de bilhetes da aluna */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Números de {alunoSelecionado.nome_completo} ({meusBilhetes.length})
              </Text>
              <View style={styles.bilhetesGrid}>
                {meusBilhetes.map((b) => {
                  const isVendido = b.status === 'vendido';
                  return (
                    <TouchableOpacity
                      key={b.id}
                      activeOpacity={0.8}
                      onPress={() => abrirModalBilhete(b)}
                      style={[styles.bilheteChip, isVendido && styles.bilheteChipVendido]}
                    >
                      <Text style={[styles.bilheteNum, isVendido && styles.bilheteNumVendido]}>
                        #{String(b.numero).padStart(3, '0')}
                      </Text>
                      <Text
                        style={[styles.bilheteStatus, isVendido && styles.bilheteStatusVendido]}
                        numberOfLines={1}
                      >
                        {isVendido ? b.compradorNome : 'Disponível'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </>
        ) : (
          <RifasTurmaResumoCard
            resumo={resumoRifaPorTurma}
            turmaDestaque={alunoSelecionado.turma_principal}
          />
        )}
      </ScrollView>

      {/* Modal Registrar Venda de Bilhete */}
      <Modal
        visible={Boolean(bilheteModal)}
        transparent
        animationType="fade"
        onRequestClose={() => setBilheteModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalOverline}>REGISTRO DE VENDA</Text>
            <Text style={styles.modalTitulo}>
              Número #{bilheteModal ? String(bilheteModal.numero).padStart(3, '0') : ''}
            </Text>
            <Text style={styles.modalSub}>
              Valor: {formatarMoedaBRL(rifaAtiva.valorBilhete)}
            </Text>

            <Text style={styles.label}>Nome do comprador</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex.: Tia Mariana"
              value={compradorNome}
              onChangeText={setCompradorNome}
            />

            <Text style={styles.label}>Telefone / WhatsApp de contato</Text>
            <TextInput
              style={styles.input}
              placeholder="(11) 99999-8888"
              keyboardType="phone-pad"
              value={compradorContato}
              onChangeText={setCompradorContato}
            />

            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.btnSecundario}
                onPress={() => setBilheteModal(null)}
              >
                <Text style={styles.btnSecundarioText}>Fechar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnPrimario} onPress={salvarVenda}>
                <Text style={styles.btnPrimarioText}>Salvar Venda</Text>
              </TouchableOpacity>
            </View>

            {bilheteModal?.status === 'vendido' && (
              <TouchableOpacity style={styles.desmarcarBtn} onPress={desmarcarVenda}>
                <Text style={styles.desmarcarText}>Voltar número para disponível</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      {/* Modal Solicitar Mais Numeros */}
      <Modal
        visible={modalExtraAberto}
        transparent
        animationType="fade"
        onRequestClose={() => setModalExtraAberto(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalOverline}>SOLICITAÇÃO DE LOTE EXTRA</Text>
            <Text style={styles.modalTitulo}>Pedir mais números</Text>
            <Text style={styles.modalSub}>
              A Administradora irá aprovar seu pedido e gerar novos números adicionando ao total da rifa.
            </Text>

            <View style={styles.presetRow}>
              {['5', '10', '15', '20'].map((n) => (
                <TouchableOpacity
                  key={n}
                  onPress={() => setQtdExtra(n)}
                  style={[styles.presetChip, qtdExtra === n && styles.presetChipAtivo]}
                >
                  <Text style={[styles.presetText, qtdExtra === n && styles.presetTextAtivo]}>
                    +{n}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={qtdExtra}
              onChangeText={setQtdExtra}
              placeholder="Quantidade desejada"
            />

            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.btnSecundario}
                onPress={() => setModalExtraAberto(false)}
              >
                <Text style={styles.btnSecundarioText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnPrimario} onPress={enviarSolicitacaoExtra}>
                <Text style={styles.btnPrimarioText}>Enviar Pedido</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyText: { color: COLORS.textMuted, fontSize: 14 },
  subBar: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  subBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  subBtnAtivo: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  subText: { fontSize: 12.5, fontWeight: '600', color: COLORS.textSecondary },
  subTextAtivo: { color: '#FFFFFF', fontWeight: '700' },
  content: { padding: 18, paddingBottom: 28, gap: 14 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
    ...CARD_SHADOW,
  },
  campanhaCard: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primaryDark,
  },
  campanhaTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  campanhaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  campanhaBadgeText: { fontSize: 10.5, fontWeight: '800', color: '#FFE4E6' },
  campanhaSorteio: { fontSize: 11.5, color: '#FFE4E6', fontWeight: '600' },
  campanhaNome: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  campanhaPremio: { fontSize: 13, color: '#FFE4E6' },
  campanhaMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  campanhaMeta: { fontSize: 12.5, color: '#FFE4E6' },
  boldWhite: { fontWeight: '800', color: '#FFFFFF' },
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
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  kpiNum: { fontSize: 17, fontWeight: '800' },
  kpiLabel: { fontSize: 11, fontWeight: '600', color: COLORS.textMuted, marginTop: 2 },
  extraCard: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
  },
  extraTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  extraTitulo: { fontSize: 14.5, fontWeight: '800', color: COLORS.primaryDark },
  extraSub: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 },
  dicaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dicaText: { flex: 1, fontSize: 12.5, color: COLORS.textSecondary, lineHeight: 18 },
  cardTitle: { fontSize: 15.5, fontWeight: '700', color: COLORS.textPrimary },
  solRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  solTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.textPrimary },
  solSub: { fontSize: 12, color: COLORS.textMuted },
  solBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  solBadgeText: { fontSize: 11, fontWeight: '700' },
  bilhetesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bilheteChip: {
    width: '31%',
    backgroundColor: COLORS.background,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 3,
  },
  bilheteChipVendido: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  bilheteNum: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
  bilheteNumVendido: { color: COLORS.successText },
  bilheteStatus: { fontSize: 11, color: COLORS.textMuted, fontWeight: '600' },
  bilheteStatusVendido: { color: COLORS.successText },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: COLORS.surface, borderRadius: 20, padding: 20, gap: 10 },
  modalOverline: { fontSize: 11, fontWeight: '800', color: COLORS.primary, letterSpacing: 0.7 },
  modalTitulo: { fontSize: 19, fontWeight: '800', color: COLORS.textPrimary },
  modalSub: { fontSize: 13, color: COLORS.textSecondary, marginBottom: 4 },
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
  presetRow: { flexDirection: 'row', gap: 8 },
  presetChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  presetChipAtivo: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
  presetText: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
  presetTextAtivo: { color: COLORS.primary },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 6 },
  btnPrimario: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 12,
  },
  btnPrimarioText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  btnSecundario: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 12,
    paddingVertical: 12,
  },
  btnSecundarioText: { color: COLORS.primary, fontSize: 13.5, fontWeight: '700' },
  desmarcarBtn: { alignItems: 'center', paddingTop: 6 },
  desmarcarText: { fontSize: 12.5, color: COLORS.dangerText, fontWeight: '600' },
});
