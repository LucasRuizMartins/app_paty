import React, { useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { formatarDataBR } from '@ballet/shared';
import { useApp } from '@/contexts/AppContext';
import {
  PREVIEW_ALUNOS_ESCOLA,
  type AlbumComFotos,
  type FotoAlbumItem,
} from '@/lib/previewData';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

export function AlbunsScreenContent({ modoAdmin }: { modoAdmin: boolean }) {
  const { albunsEscola, turmasAdmin, criarAlbumAdmin, adicionarFotosAlbumAdmin } = useApp();

  const [anoFiltro, setAnoFiltro] = useState<number | 'todos'>('todos');
  const [albumAbertoId, setAlbumAbertoId] = useState<string | null>(null);
  const [fotoModal, setFotoModal] = useState<FotoAlbumItem | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modal Criar Album / Upload em Lote (Admin)
  const [modalUploadAberto, setModalUploadAberto] = useState(false);
  const [destinoAlbumId, setDestinoAlbumId] = useState<string | null>(null);
  const [anoInput, setAnoInput] = useState(String(new Date().getFullYear()));
  const [tituloInput, setTituloInput] = useState('');
  const [fotosSelecionadas, setFotosSelecionadas] = useState<Array<{ uri: string; legenda?: string }>>([]);
  const [confirmouLgpd, setConfirmouLgpd] = useState(false);
  const [filtroTurmaLgpd, setFiltroTurmaLgpd] = useState<string>('todas');

  const anosDisponiveis = useMemo(() => {
    const set = new Set(albunsEscola.map((a) => a.ano));
    return Array.from(set).sort((a, b) => b - a);
  }, [albunsEscola]);

  const albunsFiltrados = useMemo(
    () =>
      albunsEscola
        .filter((a) => anoFiltro === 'todos' || a.ano === anoFiltro)
        .sort((a, b) => b.ano - a.ano || b.criadoEm.localeCompare(a.criadoEm)),
    [albunsEscola, anoFiltro]
  );

  const albumAberto: AlbumComFotos | null =
    albunsEscola.find((a) => a.id === albumAbertoId) ?? null;

  // Lista de alunas ativas SEM autorizacao de uso de imagem (LGPD)
  const alunasSemAutorizacao = useMemo(() => {
    const metaPorId = new Map(PREVIEW_ALUNOS_ESCOLA.map((a) => [a.id, a]));
    return turmasAdmin
      .filter((t) => filtroTurmaLgpd === 'todas' || t.id === filtroTurmaLgpd)
      .flatMap((t) =>
        t.alunas
          .filter((a) => {
            const autorizada =
              a.autorizacaoImagem ?? metaPorId.get(a.id)?.autorizacao_imagem_ativa ?? true;
            const ativa = (a.statusAluno ?? 'ativo') === 'ativo';
            return ativa && !autorizada;
          })
          .map((a) => ({ id: a.id, nome: a.nome, turma: t.nome }))
      );
  }, [turmasAdmin, filtroTurmaLgpd]);

  function abrirModalNovoAlbum() {
    setDestinoAlbumId(null);
    setAnoInput(String(new Date().getFullYear()));
    setTituloInput('');
    setFotosSelecionadas([]);
    setConfirmouLgpd(false);
    setModalUploadAberto(true);
  }

  function abrirModalAdicionarFotos(album: AlbumComFotos) {
    setDestinoAlbumId(album.id);
    setAnoInput(String(album.ano));
    setTituloInput(album.tituloEvento);
    setFotosSelecionadas([]);
    setConfirmouLgpd(false);
    setModalUploadAberto(true);
  }

  async function escolherFotosLote() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.75,
    });
    if (result.canceled || !result.assets?.length) return;
    setFotosSelecionadas((prev) => [
      ...prev,
      ...result.assets.map((asset, i) => ({
        uri: asset.uri,
        legenda: asset.fileName ?? `Foto ${prev.length + i + 1}`,
      })),
    ]);
  }

  function publicarFotos() {
    if (!confirmouLgpd) {
      setFeedback('Marque a confirmação de verificação LGPD antes de publicar.');
      return;
    }

    const listaFinal =
      fotosSelecionadas.length > 0
        ? fotosSelecionadas
        : [{ uri: '', legenda: `${tituloInput.trim() || 'Evento'} — Registro 1` }];

    if (destinoAlbumId) {
      adicionarFotosAlbumAdmin(destinoAlbumId, listaFinal);
      setFeedback(`${listaFinal.length} foto(s) adicionada(s) ao álbum com sucesso!`);
    } else {
      const anoNum = Number(anoInput) || new Date().getFullYear();
      if (!tituloInput.trim()) {
        setFeedback('Informe o título do evento / apresentação.');
        return;
      }
      criarAlbumAdmin({
        ano: anoNum,
        tituloEvento: tituloInput,
        fotos: listaFinal,
      });
      setFeedback(`Álbum "${anoNum} › ${tituloInput.trim()}" publicado!`);
    }

    setModalUploadAberto(false);
  }

  function baixarFoto(foto: FotoAlbumItem) {
    if (Platform.OS === 'web' && foto.urlOriginal && typeof document !== 'undefined') {
      const a = document.createElement('a');
      a.href = foto.urlOriginal;
      a.download = `${foto.legenda.replace(/\s+/g, '-').toLowerCase()}.jpg`;
      a.click();
    }
    setFeedback(`Download em alta resolução iniciado: "${foto.legenda}".`);
  }

  // VISUALIZACAO DENTRO DE UM ALBUM (Grade de Fotos)
  if (albumAberto) {
    return (
      <View style={styles.screen}>
        <View style={styles.albumTopBar}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setAlbumAbertoId(null)}>
            <Ionicons name="arrow-back" size={19} color={COLORS.primary} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.albumBreadcrumb}>{albumAberto.ano} › ÁLBUM</Text>
            <Text style={styles.albumTopTitle} numberOfLines={1}>
              {albumAberto.tituloEvento}
            </Text>
          </View>
          {modoAdmin && (
            <TouchableOpacity
              style={styles.btnAddSmall}
              onPress={() => abrirModalAdicionarFotos(albumAberto)}
            >
              <Ionicons name="cloud-upload-outline" size={15} color="#FFFFFF" />
              <Text style={styles.btnAddSmallText}>+ Fotos</Text>
            </TouchableOpacity>
          )}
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

          <View style={styles.fotosGrid}>
            {albumAberto.fotos.map((foto) => (
              <TouchableOpacity
                key={foto.id}
                activeOpacity={0.88}
                style={styles.fotoTile}
                onPress={() => setFotoModal(foto)}
              >
                {foto.urlThumbnail ? (
                  <Image source={{ uri: foto.urlThumbnail }} style={styles.fotoThumbImg} />
                ) : (
                  <View style={[styles.fotoPlaceholder, { backgroundColor: foto.corFundo }]}>
                    <Ionicons name="image-outline" size={28} color="rgba(255,255,255,0.85)" />
                  </View>
                )}
                <Text style={styles.fotoCaption} numberOfLines={2}>
                  {foto.legenda}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        {/* Modal Visualizador em Tela Cheia + Download */}
        <Modal
          visible={Boolean(fotoModal)}
          transparent
          animationType="fade"
          onRequestClose={() => setFotoModal(null)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.viewerCard}>
              <View style={styles.viewerTop}>
                <Text style={styles.viewerTitle} numberOfLines={1}>
                  {fotoModal?.legenda}
                </Text>
                <TouchableOpacity onPress={() => setFotoModal(null)}>
                  <Ionicons name="close" size={22} color={COLORS.textPrimary} />
                </TouchableOpacity>
              </View>

              {fotoModal?.urlOriginal ? (
                <Image
                  source={{ uri: fotoModal.urlOriginal }}
                  style={styles.viewerImage}
                  resizeMode="contain"
                />
              ) : (
                <View
                  style={[
                    styles.viewerPlaceholder,
                    { backgroundColor: fotoModal?.corFundo ?? COLORS.primary },
                  ]}
                >
                  <Ionicons name="sparkles" size={40} color="#FFE4E6" />
                  <Text style={styles.viewerPlaceholderText}>{fotoModal?.legenda}</Text>
                </View>
              )}

              {fotoModal && (
                <View style={styles.viewerFooter}>
                  <Text style={styles.viewerDate}>
                    Publicado em {formatarDataBR(fotoModal.criadoEm)}
                  </Text>
                  <TouchableOpacity
                    style={styles.btnPrimario}
                    onPress={() => baixarFoto(fotoModal)}
                  >
                    <Ionicons name="download-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.btnPrimarioText}>Baixar em alta resolução</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        </Modal>

        {renderModalUpload()}
      </View>
    );
  }

  function renderModalUpload() {
    return (
      <Modal
        visible={modalUploadAberto}
        transparent
        animationType="slide"
        onRequestClose={() => setModalUploadAberto(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalOverline}>UPLOAD EM LOTE • LGPD</Text>
                <Text style={styles.modalTitulo}>
                  {destinoAlbumId ? 'Adicionar Fotos ao Álbum' : 'Criar Novo Álbum de Fotos'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setModalUploadAberto(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalBody}>
              {/* Alerta obrigatorio LGPD */}
              <View style={styles.lgpdBox}>
                <View style={styles.lgpdHeader}>
                  <Ionicons name="shield-half" size={18} color={COLORS.dangerText} />
                  <Text style={styles.lgpdTitle}>
                    Atenção LGPD: Alunas SEM Autorização de Imagem ({alunasSemAutorizacao.length})
                  </Text>
                </View>

                <View style={styles.chipsWrap}>
                  <TouchableOpacity
                    onPress={() => setFiltroTurmaLgpd('todas')}
                    style={[
                      styles.smallChip,
                      filtroTurmaLgpd === 'todas' && styles.smallChipAtivo,
                    ]}
                  >
                    <Text
                      style={[
                        styles.smallChipText,
                        filtroTurmaLgpd === 'todas' && styles.smallChipTextAtivo,
                      ]}
                    >
                      Todas turmas
                    </Text>
                  </TouchableOpacity>
                  {turmasAdmin.map((t) => (
                    <TouchableOpacity
                      key={t.id}
                      onPress={() => setFiltroTurmaLgpd(t.id)}
                      style={[
                        styles.smallChip,
                        filtroTurmaLgpd === t.id && styles.smallChipAtivo,
                      ]}
                    >
                      <Text
                        style={[
                          styles.smallChipText,
                          filtroTurmaLgpd === t.id && styles.smallChipTextAtivo,
                        ]}
                      >
                        {t.nome}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {alunasSemAutorizacao.length === 0 ? (
                  <Text style={styles.lgpdOkText}>
                    Todas as alunas ativas deste filtro autorizaram o uso de imagem.
                  </Text>
                ) : (
                  alunasSemAutorizacao.map((a) => (
                    <Text key={a.id} style={styles.lgpdItem}>
                      • {a.nome} ({a.turma}) — NÃO publicar fotos
                    </Text>
                  ))
                )}
              </View>

              {!destinoAlbumId && (
                <View style={styles.twoCol}>
                  <View style={{ width: 96 }}>
                    <Text style={styles.label}>Ano</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="number-pad"
                      value={anoInput}
                      onChangeText={setAnoInput}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Evento / Apresentação</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Ex.: Festival de Inverno"
                      value={tituloInput}
                      onChangeText={setTituloInput}
                    />
                  </View>
                </View>
              )}

              <TouchableOpacity style={styles.btnSecundario} onPress={escolherFotosLote}>
                <Ionicons name="images-outline" size={18} color={COLORS.primary} />
                <Text style={styles.btnSecundarioText}>
                  Selecionar Fotos em Lote ({fotosSelecionadas.length} selecionada(s))
                </Text>
              </TouchableOpacity>

              {fotosSelecionadas.length > 0 && (
                <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
                  {fotosSelecionadas.map((f, i) => (
                    <Image
                      key={`${f.uri}-${i}`}
                      source={{ uri: f.uri }}
                      style={styles.previewThumb}
                    />
                  ))}
                </ScrollView>
              )}

              <View style={styles.confirmLgpdRow}>
                <Switch value={confirmouLgpd} onValueChange={setConfirmouLgpd} />
                <Text style={styles.confirmLgpdText}>
                  Confirmo que verifiquei a lista de alunas sem autorização de imagem antes de publicar estas fotos.
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.btnPrimario, !confirmouLgpd && { opacity: 0.45 }]}
                disabled={!confirmouLgpd}
                onPress={publicarFotos}
              >
                <Ionicons name="cloud-upload-outline" size={18} color="#FFFFFF" />
                <Text style={styles.btnPrimarioText}>Publicar no Álbum</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  }

  // LISTA HIERARQUICA: ANO > EVENTO
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Álbuns de Fotos</Text>
            <Text style={styles.subtitle}>Organizados por Ano › Evento / Apresentação</Text>
          </View>
          {modoAdmin && (
            <TouchableOpacity style={styles.btnAddSmall} onPress={abrirModalNovoAlbum}>
              <Ionicons name="add" size={16} color="#FFFFFF" />
              <Text style={styles.btnAddSmallText}>Novo Álbum</Text>
            </TouchableOpacity>
          )}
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

        {/* Alerta LGPD resumido na tela do Admin */}
        {modoAdmin && alunasSemAutorizacao.length > 0 && (
          <View style={styles.lgpdBanner}>
            <Ionicons name="shield-outline" size={18} color={COLORS.dangerText} />
            <Text style={styles.lgpdBannerText}>
              <Text style={{ fontWeight: '800' }}>LGPD: </Text>
              {alunasSemAutorizacao.map((a) => `${a.nome} (${a.turma})`).join(', ')} não possuem autorização de imagem.
            </Text>
          </View>
        )}

        {/* Filtro de Ano */}
        <View style={styles.chipsWrap}>
          <TouchableOpacity
            onPress={() => setAnoFiltro('todos')}
            style={[styles.anoChip, anoFiltro === 'todos' && styles.anoChipAtivo]}
          >
            <Text style={[styles.anoChipText, anoFiltro === 'todos' && styles.anoChipTextAtivo]}>
              Todos os anos
            </Text>
          </TouchableOpacity>
          {anosDisponiveis.map((ano) => (
            <TouchableOpacity
              key={ano}
              onPress={() => setAnoFiltro(ano)}
              style={[styles.anoChip, anoFiltro === ano && styles.anoChipAtivo]}
            >
              <Text style={[styles.anoChipText, anoFiltro === ano && styles.anoChipTextAtivo]}>
                {ano}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Cards de Albuns agrupados por Ano > Evento */}
        {albunsFiltrados.map((album) => {
          const capa = album.fotos[0];
          return (
            <TouchableOpacity
              key={album.id}
              activeOpacity={0.86}
              style={styles.albumCard}
              onPress={() => setAlbumAbertoId(album.id)}
            >
              {capa?.urlThumbnail ? (
                <Image source={{ uri: capa.urlThumbnail }} style={styles.albumCapaImg} />
              ) : (
                <View
                  style={[
                    styles.albumCapaPlaceholder,
                    { backgroundColor: capa?.corFundo ?? COLORS.primary },
                  ]}
                >
                  <Ionicons name="images-outline" size={28} color="#FFE4E6" />
                </View>
              )}

              <View style={styles.albumInfo}>
                <Text style={styles.albumAnoTag}>{album.ano} › APRESENTAÇÃO</Text>
                <Text style={styles.albumTitle}>{album.tituloEvento}</Text>
                <Text style={styles.albumMeta}>
                  {album.fotos.length} foto(s) • {formatarDataBR(album.criadoEm)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {renderModalUpload()}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 18, paddingBottom: 28, gap: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  subtitle: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 },
  btnAddSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  btnAddSmallText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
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
  lgpdBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderColor: COLORS.dangerBorder,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  lgpdBannerText: { flex: 1, fontSize: 12.5, color: COLORS.dangerText, lineHeight: 18 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  anoChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  anoChipAtivo: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  anoChipText: { fontSize: 12.5, fontWeight: '600', color: COLORS.textSecondary },
  anoChipTextAtivo: { color: '#FFFFFF', fontWeight: '700' },
  albumCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  albumCapaImg: { width: 68, height: 68, borderRadius: 12 },
  albumCapaPlaceholder: {
    width: 68,
    height: 68,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  albumInfo: { flex: 1, gap: 2 },
  albumAnoTag: { fontSize: 10.5, fontWeight: '800', color: COLORS.primary, letterSpacing: 0.6 },
  albumTitle: { fontSize: 15.5, fontWeight: '700', color: COLORS.textPrimary },
  albumMeta: { fontSize: 12, color: COLORS.textMuted },
  albumTopBar: {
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
  albumBreadcrumb: { fontSize: 10.5, fontWeight: '800', color: COLORS.primary },
  albumTopTitle: { fontSize: 15.5, fontWeight: '800', color: COLORS.textPrimary },
  fotosGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  fotoTile: {
    width: '48%',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  fotoThumbImg: { width: '100%', height: 132 },
  fotoPlaceholder: {
    width: '100%',
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fotoCaption: {
    padding: 10,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
    lineHeight: 16,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 560,
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    maxHeight: '88%',
    flexShrink: 1,
    overflow: 'hidden',
  },
  modalScroll: { flexShrink: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 18,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  modalOverline: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7, color: COLORS.primary },
  modalTitulo: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginTop: 2 },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: { padding: 18, gap: 12 },
  lgpdBox: {
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  lgpdHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lgpdTitle: { fontSize: 12.5, fontWeight: '800', color: COLORS.dangerText, flex: 1 },
  lgpdOkText: { fontSize: 12, color: COLORS.successText, fontWeight: '600' },
  lgpdItem: { fontSize: 12.5, color: COLORS.dangerText, fontWeight: '600' },
  smallChip: {
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
  },
  smallChipAtivo: { backgroundColor: COLORS.dangerText, borderColor: COLORS.dangerText },
  smallChipText: { fontSize: 11, fontWeight: '700', color: COLORS.dangerText },
  smallChipTextAtivo: { color: '#FFFFFF' },
  twoCol: { flexDirection: 'row', gap: 10 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  btnSecundario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 12,
    paddingVertical: 12,
  },
  btnSecundarioText: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  previewThumb: { width: 72, height: 72, borderRadius: 10 },
  confirmLgpdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  confirmLgpdText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: COLORS.textPrimary },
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
  viewerCard: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 18,
    gap: 12,
  },
  viewerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  viewerTitle: { flex: 1, fontSize: 15.5, fontWeight: '700', color: COLORS.textPrimary },
  viewerImage: { width: '100%', height: 280, borderRadius: 12, backgroundColor: '#111827' },
  viewerPlaceholder: {
    width: '100%',
    height: 240,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 10,
  },
  viewerPlaceholderText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  viewerFooter: { gap: 10 },
  viewerDate: { fontSize: 12, color: COLORS.textMuted },
});
