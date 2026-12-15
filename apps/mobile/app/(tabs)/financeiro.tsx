import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import {
  extrairExtensaoSegura,
  formatarDataBR,
  formatarMoedaBRL,
  gerarPixBrCode,
  type StatusCobranca,
} from '@ballet/shared';
import { PixQrCodeView } from '@/components/PixQrCodeView';
import { SeletorAlunoHeader } from '@/components/SeletorAlunoHeader';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { PREVIEW_EXTRAS, PREVIEW_MENSALIDADES } from '@/lib/previewData';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

interface CobrancaItem {
  id: string;
  tabela: 'mensalidades' | 'cobrancas_extras';
  alunoId: string;
  alunoNome: string;
  descricao: string;
  valor: number;
  vencimento: string;
  status: StatusCobranca;
  pixTxid: string | null;
  motivoRejeicao: string | null;
}

export default function FinanceiroScreen() {
  const { usuario, alunos, alunoSelecionado, configEscola, recarregarContexto } = useApp();
  const [abaTipo, setAbaTipo] = useState<'mensalidades' | 'cobrancas_extras'>('mensalidades');
  const [verTodosFilhos, setVerTodosFilhos] = useState(alunos.length > 1);
  const [itens, setItens] = useState<CobrancaItem[]>([]);
  const [enviandoId, setEnviandoId] = useState<string | null>(null);
  const [pixCopiadoBanner, setPixCopiadoBanner] = useState<string | null>(null);
  const [pixModal, setPixModal] = useState<{ item: CobrancaItem; payload: string } | null>(null);

  useEffect(() => {
    if (alunos.length > 1) {
      setVerTodosFilhos(true);
    }
  }, [alunos.length]);

  const carregarCobrancas = useCallback(async () => {
    const idsAlvo =
      verTodosFilhos && alunos.length > 1
        ? alunos.map((a) => a.id)
        : alunoSelecionado
          ? [alunoSelecionado.id]
          : [];

    if (idsAlvo.length === 0) {
      setItens([]);
      return;
    }

    const mapaNomes = new Map(alunos.map((a) => [a.id, a.nome_completo]));

    if (!isSupabaseConfigured) {
      if (abaTipo === 'mensalidades') {
        setItens(
          PREVIEW_MENSALIDADES.filter((m) => idsAlvo.includes(m.aluno_id)).map((m) => ({
            id: m.id,
            tabela: 'mensalidades',
            alunoId: m.aluno_id,
            alunoNome: mapaNomes.get(m.aluno_id) ?? 'Aluno',
            descricao: `Mensalidade ${m.competencia}`,
            valor: m.valor_cobrado,
            vencimento: m.data_vencimento,
            status: m.status,
            pixTxid: m.pix_txid,
            motivoRejeicao: m.motivo_rejeicao,
          }))
        );
      } else {
        setItens(
          PREVIEW_EXTRAS.filter((c) => idsAlvo.includes(c.aluno_id)).map((c) => ({
            id: c.id,
            tabela: 'cobrancas_extras',
            alunoId: c.aluno_id,
            alunoNome: mapaNomes.get(c.aluno_id) ?? 'Aluno',
            descricao: c.descricao,
            valor: c.valor_cobrado,
            vencimento: c.data_vencimento,
            status: c.status,
            pixTxid: c.pix_txid,
            motivoRejeicao: c.motivo_rejeicao,
          }))
        );
      }
      return;
    }

    if (abaTipo === 'mensalidades') {
      const { data } = await supabase
        .from('mensalidades')
        .select('*')
        .in('aluno_id', idsAlvo)
        .order('data_vencimento', { ascending: false });

      setItens(
        (data ?? []).map((m) => ({
          id: m.id,
          tabela: 'mensalidades',
          alunoId: m.aluno_id,
          alunoNome: mapaNomes.get(m.aluno_id) ?? 'Aluno',
          descricao: `Mensalidade ${m.competencia}`,
          valor: Number(m.valor_cobrado),
          vencimento: m.data_vencimento,
          status: m.status,
          pixTxid: m.pix_txid,
          motivoRejeicao: m.motivo_rejeicao,
        }))
      );
    } else {
      const { data } = await supabase
        .from('cobrancas_extras')
        .select('*')
        .in('aluno_id', idsAlvo)
        .order('data_vencimento', { ascending: false });

      setItens(
        (data ?? []).map((c) => ({
          id: c.id,
          tabela: 'cobrancas_extras',
          alunoId: c.aluno_id,
          alunoNome: mapaNomes.get(c.aluno_id) ?? 'Aluno',
          descricao: c.descricao,
          valor: Number(c.valor_cobrado),
          vencimento: c.data_vencimento,
          status: c.status,
          pixTxid: c.pix_txid,
          motivoRejeicao: c.motivo_rejeicao,
        }))
      );
    }
  }, [abaTipo, alunos, alunoSelecionado, verTodosFilhos]);

  useEffect(() => {
    carregarCobrancas();
  }, [carregarCobrancas]);

  async function abrirModalPix(item: CobrancaItem) {
    if (!configEscola?.pix_chave) {
      Alert.alert('Pix indisponível', 'A escola ainda não configurou a chave Pix.');
      return;
    }
    try {
      const codigo = gerarPixBrCode({
        chavePix: configEscola.pix_chave,
        nomeRecebedor: configEscola.pix_nome_recebedor || configEscola.nome_escola,
        cidadeRecebedor: configEscola.pix_cidade_recebedor || 'BRASIL',
        valor: item.valor,
        txid: item.pixTxid ?? undefined,
      });
      setPixModal({ item, payload: codigo });
    } catch (err) {
      Alert.alert('Erro ao gerar Pix', err instanceof Error ? err.message : 'Tente novamente.');
    }
  }

  async function copiarCodigoModalPix() {
    if (!pixModal) return;
    await Clipboard.setStringAsync(pixModal.payload);
    setPixCopiadoBanner(
      `Pix Copia e Cola copiado (${formatarMoedaBRL(pixModal.item.valor)})! Cole no app do banco e envie o comprovante.`
    );
  }

  async function enviarComprovante(item: CobrancaItem) {
    if (!isSupabaseConfigured) {
      setPixCopiadoBanner(
        `Modo Pré-visualização: no ambiente conectado ao Supabase, o comprovante de "${item.descricao}" será enviado para a Fila de Conciliação.`
      );
      return;
    }
    if (!usuario) return;
    const result = await DocumentPicker.getDocumentAsync({
      type: ['image/*', 'application/pdf'],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.[0]) return;

    const arquivo = result.assets[0];
    setEnviandoId(item.id);
    try {
      const resp = await fetch(arquivo.uri);
      const buffer = await resp.arrayBuffer();
      const ext = extrairExtensaoSegura(arquivo.name, 'jpg');
      const caminho = `${usuario.id}/${item.tabela}-${item.id}-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('comprovantes')
        .upload(caminho, buffer, { contentType: arquivo.mimeType ?? 'application/octet-stream' });

      if (uploadError) throw uploadError;

      const { error: updateError } = await supabase
        .from(item.tabela)
        .update({
          comprovante_url: caminho,
          comprovante_enviado_em: new Date().toISOString(),
          status: 'em_analise',
          motivo_rejeicao: null,
        })
        .eq('id', item.id);

      if (updateError) throw updateError;

      Alert.alert('Comprovante enviado!', 'A escola irá conferir e confirmar seu pagamento.');
      await Promise.all([carregarCobrancas(), recarregarContexto()]);
    } catch (err) {
      Alert.alert('Erro no envio', err instanceof Error ? err.message : 'Falha ao enviar arquivo.');
    } finally {
      setEnviandoId(null);
    }
  }

  return (
    <View style={styles.screen}>
      <SeletorAlunoHeader />

      <View style={styles.filtros}>
        <View style={styles.segmento}>
          <TouchableOpacity
            onPress={() => setAbaTipo('mensalidades')}
            style={[styles.segBtn, abaTipo === 'mensalidades' && styles.segBtnAtivo]}
          >
            <Text style={[styles.segTexto, abaTipo === 'mensalidades' && styles.segTextoAtivo]}>
              Mensalidades
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setAbaTipo('cobrancas_extras')}
            style={[styles.segBtn, abaTipo === 'cobrancas_extras' && styles.segBtnAtivo]}
          >
            <Text style={[styles.segTexto, abaTipo === 'cobrancas_extras' && styles.segTextoAtivo]}>
              Figurinos / Eventos
            </Text>
          </TouchableOpacity>
        </View>

        {alunos.length > 1 && (
          <TouchableOpacity
            onPress={() => setVerTodosFilhos((v) => !v)}
            style={styles.toggleTodos}
          >
            <Text style={styles.toggleTodosTexto}>
              {verTodosFilhos ? 'Mostrando: Todos os filhos (tocar para filtrar)' : `Filtrado: ${alunoSelecionado?.nome_completo}`}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.lista}>
        {pixCopiadoBanner && (
          <View style={styles.bannerPix}>
            <Text style={styles.bannerPixTexto}>{pixCopiadoBanner}</Text>
          </View>
        )}
        {itens.length === 0 ? (
          <Text style={styles.vazio}>Nenhuma cobrança encontrada.</Text>
        ) : (
          itens.map((item) => {
            const podePagar = item.status === 'pendente' || item.status === 'vencido';
            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.linhaTopo}>
                  <View style={{ flex: 1 }}>
                    {alunos.length > 1 && <Text style={styles.alunoTag}>{item.alunoNome}</Text>}
                    <Text style={styles.descricao}>{item.descricao}</Text>
                    <Text style={styles.vencimento}>
                      Vencimento: {formatarDataBR(item.vencimento)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.valor}>{formatarMoedaBRL(item.valor)}</Text>
                    <Text style={styles.badge}>{item.status.toUpperCase()}</Text>
                  </View>
                </View>

                {item.motivoRejeicao && (
                  <View style={styles.rejeicaoBox}>
                    <Text style={styles.rejeicaoTexto}>
                      Comprovante recusado: {item.motivoRejeicao}
                    </Text>
                  </View>
                )}

                {podePagar && (
                  <View style={styles.acoes}>
                    <TouchableOpacity style={styles.btnPix} onPress={() => abrirModalPix(item)}>
                      <Text style={styles.btnPixTexto}>Pagar Pix (QR / Copia)</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.btnComp}
                      onPress={() => enviarComprovante(item)}
                      disabled={enviandoId === item.id}
                    >
                      <Text style={styles.btnCompTexto}>
                        {enviandoId === item.id ? 'Enviando...' : 'Enviar Comprovante'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Modal Pix com QR Code Visual + Copia e Cola */}
      <Modal
        visible={Boolean(pixModal)}
        transparent
        animationType="fade"
        onRequestClose={() => setPixModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalOverline}>PAGAMENTO PIX • VALOR FIXO</Text>
                <Text style={styles.modalTitulo}>{pixModal?.item.descricao}</Text>
              </View>
              <TouchableOpacity onPress={() => setPixModal(null)}>
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            {pixModal && (
              <>
                <Text style={styles.modalValor}>{formatarMoedaBRL(pixModal.item.valor)}</Text>
                <View style={{ alignItems: 'center', marginVertical: 6 }}>
                  <PixQrCodeView payload={pixModal.payload} size={196} />
                </View>
                <Text style={styles.modalCode} numberOfLines={3} selectable>
                  {pixModal.payload}
                </Text>
                <TouchableOpacity style={styles.btnPix} onPress={copiarCodigoModalPix}>
                  <Text style={styles.btnPixTexto}>Copiar Pix Copia e Cola</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.btnComp}
                  onPress={() => {
                    const alvo = pixModal.item;
                    setPixModal(null);
                    enviarComprovante(alvo);
                  }}
                >
                  <Text style={styles.btnCompTexto}>Já paguei — Enviar Comprovante</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  filtros: { padding: 18, paddingBottom: 6, gap: 10 },
  segmento: {
    flexDirection: 'row',
    backgroundColor: '#ECEEF2',
    borderRadius: 12,
    padding: 4,
  },
  segBtn: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 9 },
  segBtnAtivo: { backgroundColor: COLORS.surface, ...CARD_SHADOW },
  segTexto: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  segTextoAtivo: { color: COLORS.primary, fontWeight: '700' },
  toggleTodos: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  toggleTodosTexto: { fontSize: 12.5, fontWeight: '600', color: COLORS.primary },
  lista: { padding: 18, paddingBottom: 28, gap: 14 },
  vazio: { textAlign: 'center', color: COLORS.textMuted, marginTop: 24 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
    ...CARD_SHADOW,
  },
  linhaTopo: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  alunoTag: { fontSize: 11.5, fontWeight: '700', color: COLORS.primary, marginBottom: 3 },
  descricao: { fontSize: 15.5, fontWeight: '700', color: COLORS.textPrimary },
  vencimento: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 3 },
  valor: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  badge: { fontSize: 11, fontWeight: '700', color: COLORS.accentWarmText, marginTop: 3 },
  rejeicaoBox: {
    backgroundColor: COLORS.dangerBg,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
  },
  rejeicaoTexto: { fontSize: 12.5, color: COLORS.dangerText },
  acoes: { flexDirection: 'row', gap: 10, marginTop: 4 },
  btnPix: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnPixTexto: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  btnComp: {
    flex: 1,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnCompTexto: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
  bannerPix: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  bannerPixTexto: { fontSize: 12.5, color: COLORS.successText, fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 20,
    gap: 10,
  },
  modalTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  modalOverline: { fontSize: 10.5, fontWeight: '800', color: COLORS.primary, letterSpacing: 0.7 },
  modalTitulo: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, marginTop: 2 },
  modalValor: { fontSize: 26, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center' },
  modalCode: {
    fontSize: 11,
    color: COLORS.textSecondary,
    backgroundColor: COLORS.background,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
});
