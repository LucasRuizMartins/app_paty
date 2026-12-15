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
import {
  calcularValorMensalidade,
  formatarMoedaBRL,
  extrairIniciais,
  gerarCsvMedidasPorTurma,
  formatarDataBR,
  parseDataNascimentoBR,
  parseMedidaNumerica,
  type TipoDesconto,
  type TipoPlanoAluno,
} from '@ballet/shared';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { PREVIEW_ALUNOS_ESCOLA, type AdminTurmaAlunaStatus } from '@/lib/previewData';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

function parseDesconto(texto: string): number {
  return Math.max(0, Number(texto.replace(',', '.')) || 0);
}

export default function AdminAlunosScreen() {
  const {
    turmasAdmin,
    alunasSemTurma,
    cadastrarAlunaEmTurma,
    atualizarCadastroAluna,
    atualizarFotoAluna,
  } = useApp();
  const [busca, setBusca] = useState('');
  const [filtroTurmaId, setFiltroTurmaId] = useState<string>('todas');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modal Completo de Cadastro / Edicao da Aluna (abre ao clicar no card da aluna)
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoAluna, setEditandoAluna] = useState<{
    aluna: AdminTurmaAlunaStatus;
    turmaId: string;
  } | null>(null);

  const [nomeInput, setNomeInput] = useState('');
  const [nascInput, setNascInput] = useState('');
  const [respInput, setRespInput] = useState('');
  const [whatsInput, setWhatsInput] = useState('');
  const [statusInput, setStatusInput] = useState<'ativo' | 'inativo'>('ativo');
  const [autorizacaoImagemInput, setAutorizacaoImagemInput] = useState(true);
  const [turmaIdInput, setTurmaIdInput] = useState(turmasAdmin[0]?.id ?? '');
  const [planoInput, setPlanoInput] = useState<TipoPlanoAluno>('pagante');
  const [tipoDescInput, setTipoDescInput] = useState<TipoDesconto>('fixo');
  const [valorDescInput, setValorDescInput] = useState('20');

  // Medidas e Uniformes
  const [alturaInput, setAlturaInput] = useState('');
  const [bustoInput, setBustoInput] = useState('');
  const [cinturaInput, setCinturaInput] = useState('');
  const [quadrilInput, setQuadrilInput] = useState('');
  const [collantInput, setCollantInput] = useState('');
  const [sapatilhaInput, setSapatilhaInput] = useState('');
  const [fotoInput, setFotoInput] = useState<string | null>(null);

  async function escolherFotoAluna() {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
    });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    const uri = res.assets[0].uri;
    setFotoInput(uri);
    if (editandoAluna) {
      atualizarFotoAluna(editandoAluna.aluna.id, uri);
      setFeedback(`Foto de ${editandoAluna.aluna.nome} atualizada!`);
    }
  }

  const medidasBasePorId = useMemo(
    () => new Map(PREVIEW_ALUNOS_ESCOLA.map((a) => [a.id, a])),
    []
  );

  const listaUnificada = useMemo(() => {
    const montarItem = (
      a: AdminTurmaAlunaStatus,
      turmaId: string,
      turmaNome: string,
      valorTurma: number
    ) => {
      const meta = medidasBasePorId.get(a.id);
      return {
        aluna: a,
        turmaId,
        turmaNome,
        valorTurma,
        statusAluno: a.statusAluno ?? meta?.status ?? 'ativo',
        autorizacaoImagem: a.autorizacaoImagem ?? meta?.autorizacao_imagem_ativa ?? true,
        altura: a.medidaAlturaCm ?? meta?.medida_altura_cm ?? null,
        busto: a.medidaBustoCm ?? meta?.medida_busto_cm ?? null,
        cintura: a.medidaCinturaCm ?? meta?.medida_cintura_cm ?? null,
        quadril: a.medidaQuadrilCm ?? meta?.medida_quadril_cm ?? null,
        collant: a.tamanhoCollant ?? meta?.tamanho_collant ?? null,
        sapatilha: a.numeracaoSapatilha ?? meta?.numeracao_sapatilha ?? null,
        medidasAtualizadasEm: a.medidasAtualizadasEm ?? meta?.medidas_atualizadas_em ?? null,
      };
    };
    return [
      ...alunasSemTurma.map((a) => montarItem(a, 'sem_turma', 'Sem turma', 0)),
      ...turmasAdmin.flatMap((t) =>
        t.alunas.map((a) => montarItem(a, t.id, t.nome, t.valorMensalidade))
      ),
    ];
  }, [turmasAdmin, alunasSemTurma, medidasBasePorId]);

  const filtrados = listaUnificada.filter((item) => {
    const matchTurma = filtroTurmaId === 'todas' || item.turmaId === filtroTurmaId;
    const matchBusca =
      item.aluna.nome.toLowerCase().includes(busca.toLowerCase()) ||
      item.turmaNome.toLowerCase().includes(busca.toLowerCase()) ||
      item.aluna.responsavelNome.toLowerCase().includes(busca.toLowerCase());
    return matchTurma && matchBusca;
  });

  function abrirCadastro() {
    setEditandoAluna(null);
    setNomeInput('');
    setNascInput('');
    setRespInput('');
    setWhatsInput('');
    setStatusInput('ativo');
    setAutorizacaoImagemInput(true);
    setTurmaIdInput(turmasAdmin[0]?.id ?? '');
    setPlanoInput('pagante');
    setTipoDescInput('fixo');
    setValorDescInput('20');
    setAlturaInput('');
    setBustoInput('');
    setCinturaInput('');
    setQuadrilInput('');
    setCollantInput('');
    setSapatilhaInput('');
    setModalAberto(true);
  }

  function abrirEdicao(item: (typeof listaUnificada)[number]) {
    setEditandoAluna({ aluna: item.aluna, turmaId: item.turmaId });
    setNomeInput(item.aluna.nome);
    setNascInput(item.aluna.dataNascimento ? formatarDataBR(item.aluna.dataNascimento) : '');
    setRespInput(item.aluna.responsavelNome);
    setWhatsInput(item.aluna.telefoneWhatsapp ?? '');
    setStatusInput(item.statusAluno);
    setAutorizacaoImagemInput(item.autorizacaoImagem);
    setTurmaIdInput(item.turmaId);
    setPlanoInput(item.aluna.tipoPlano);
    setTipoDescInput(item.aluna.tipoDesconto ?? 'fixo');
    setValorDescInput(item.aluna.valorDesconto ? String(item.aluna.valorDesconto) : '20');
    setAlturaInput(item.altura != null ? String(item.altura) : '');
    setBustoInput(item.busto != null ? String(item.busto) : '');
    setCinturaInput(item.cintura != null ? String(item.cintura) : '');
    setQuadrilInput(item.quadril != null ? String(item.quadril) : '');
    setCollantInput(item.collant ?? '');
    setSapatilhaInput(item.sapatilha ?? '');
    setFotoInput(item.aluna.fotoUrl ?? null);
    setModalAberto(true);
  }

  const turmaAlvoForm =
    turmaIdInput === 'sem_turma'
      ? null
      : turmasAdmin.find((t) => t.id === turmaIdInput) ?? turmasAdmin[0];
  const valorPreview = calcularValorMensalidade({
    tipoPlano: planoInput,
    valorBase: turmaAlvoForm?.valorMensalidade ?? 0,
    tipoDesconto: planoInput === 'bolsista_parcial' ? tipoDescInput : null,
    valorDesconto: planoInput === 'bolsista_parcial' ? parseDesconto(valorDescInput) : null,
  });

  async function salvarModal() {
    if (!nomeInput.trim()) {
      setFeedback('Informe o nome completo da aluna.');
      return;
    }

    const nasc = parseDataNascimentoBR(nascInput);
    if (!nasc.valido) {
      setFeedback(nasc.erro);
      return;
    }

    const descNum = planoInput === 'bolsista_parcial' ? parseDesconto(valorDescInput) : null;

    if (editandoAluna) {
      const medidas = [
        ['altura', alturaInput],
        ['busto', bustoInput],
        ['cintura', cinturaInput],
        ['quadril', quadrilInput],
      ].map(([rotulo, texto]) => ({ rotulo, parsed: parseMedidaNumerica(texto) }));
      const invalida = medidas.find((m) => !m.parsed.valido);
      if (invalida) {
        setFeedback(`Medida de ${invalida.rotulo} inválida: use um número entre 0 e 300 (cm).`);
        return;
      }
      const [altura, busto, cintura, quadril] = medidas.map((m) => m.parsed.numero);
      const res = await atualizarCadastroAluna({
        alunoId: editandoAluna.aluna.id,
        nome: nomeInput,
        responsavelNome: respInput,
        telefoneWhatsapp: whatsInput,
        statusAluno: statusInput,
        autorizacaoImagem: autorizacaoImagemInput,
        novaTurmaId: turmaIdInput === 'sem_turma' ? 'sem_turma' : (turmaAlvoForm?.id ?? 'sem_turma'),
        dataNascimento: nasc.iso,
        tipoPlano: planoInput,
        tipoDesconto: planoInput === 'bolsista_parcial' ? tipoDescInput : null,
        valorDesconto: descNum,
        medidaAlturaCm: altura,
        medidaBustoCm: busto,
        medidaCinturaCm: cintura,
        medidaQuadrilCm: quadril,
        tamanhoCollant: collantInput.trim() || null,
        numeracaoSapatilha: sapatilhaInput.trim() || null,
      });

      if (!res.ok) {
        setFeedback(res.erro);
        return;
      }
      {
        setFeedback(
          `Cadastro de ${nomeInput.trim()} atualizado (${res.turmaNome}) — ${
            res.turmaNome === 'Sem turma'
              ? 'aguardando alocação em turma'
              : planoInput === 'bolsista_100'
                ? 'Bolsista 100% (R$ 0,00)'
                : `${formatarMoedaBRL(res.valorFinal)}/mês`
          }.`
        );
      }
    } else {
      const res = await cadastrarAlunaEmTurma({
        nome: nomeInput,
        turmaId: turmaIdInput === 'sem_turma' ? null : (turmaAlvoForm?.id ?? null),
        responsavelNome: respInput,
        telefoneWhatsapp: whatsInput,
        dataNascimento: nasc.iso,
        tipoPlano: planoInput,
        tipoDesconto: planoInput === 'bolsista_parcial' ? tipoDescInput : null,
        valorDesconto: descNum,
      });
      if (!res.ok) {
        setFeedback(res.erro);
        return;
      }
      setFeedback(`${nomeInput.trim()} cadastrada (${res.turmaNome})!`);
    }

    setModalAberto(false);
  }

  function exportarMedidas() {
    const csv = gerarCsvMedidasPorTurma(
      filtrados.map((item) => ({
        turma: item.turmaNome,
        aluno: {
          nome_completo: item.aluna.nome,
          medida_altura_cm: item.altura,
          medida_busto_cm: item.busto,
          medida_cintura_cm: item.cintura,
          medida_quadril_cm: item.quadril,
          tamanho_collant: item.collant,
          numeracao_sapatilha: item.sapatilha,
          medidas_atualizadas_em: item.medidasAtualizadasEm,
        },
      }))
    );
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'relatorio-medidas-turmas.csv';
      link.click();
      URL.revokeObjectURL(url);
    }
    setFeedback(`Relatório de medidas de ${filtrados.length} aluna(s) exportado em CSV!`);
  }

  return (
    <View style={styles.screen}>
      <PreviewRoleSwitch />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Alunas e Medidas</Text>
            <Text style={styles.subtitle}>
              Toque em qualquer card para editar dados, turma, desconto e medidas.
            </Text>
          </View>
          <TouchableOpacity style={styles.btnSecSmall} onPress={exportarMedidas}>
            <Ionicons name="download-outline" size={15} color={COLORS.primary} />
            <Text style={styles.btnSecSmallText}>CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btnAdd} onPress={abrirCadastro}>
            <Ionicons name="person-add-outline" size={15} color="#FFFFFF" />
            <Text style={styles.btnAddText}>Nova Aluna</Text>
          </TouchableOpacity>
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

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar por aluna, responsável ou turma..."
            value={busca}
            onChangeText={setBusca}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <TouchableOpacity
            onPress={() => setFiltroTurmaId('todas')}
            style={[styles.filterChip, filtroTurmaId === 'todas' && styles.filterChipActive]}
          >
            <Text
              style={[
                styles.filterChipText,
                filtroTurmaId === 'todas' && styles.filterChipTextActive,
              ]}
            >
              Todas ({listaUnificada.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setFiltroTurmaId('sem_turma')}
            style={[styles.filterChip, filtroTurmaId === 'sem_turma' && styles.filterChipActive]}
          >
            <Text
              style={[
                styles.filterChipText,
                filtroTurmaId === 'sem_turma' && styles.filterChipTextActive,
              ]}
            >
              Sem turma ({alunasSemTurma.length})
            </Text>
          </TouchableOpacity>
          {turmasAdmin.map((t) => (
            <TouchableOpacity
              key={t.id}
              onPress={() => setFiltroTurmaId(t.id)}
              style={[styles.filterChip, filtroTurmaId === t.id && styles.filterChipActive]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  filtroTurmaId === t.id && styles.filterChipTextActive,
                ]}
              >
                {t.nome} ({t.alunas.length})
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {filtrados.map((item) => {
          const { aluna, turmaNome, valorTurma, statusAluno, autorizacaoImagem } = item;
          return (
            <TouchableOpacity
              key={aluna.id}
              activeOpacity={0.85}
              onPress={() => abrirEdicao(item)}
              style={[styles.card, statusAluno === 'inativo' && styles.cardInativo]}
            >
              <View style={styles.cardTop}>
                <View style={[styles.avatar, { backgroundColor: aluna.corAvatar, overflow: 'hidden' }]}>
                  {aluna.fotoUrl ? (
                    <Image source={{ uri: aluna.fotoUrl }} style={{ width: '100%', height: '100%' }} />
                  ) : (
                    <Text style={styles.avatarText}>{extrairIniciais(aluna.nome)}</Text>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.nomeRow}>
                    <Text style={styles.nome}>{aluna.nome}</Text>
                    {statusAluno === 'inativo' && (
                      <Text style={styles.tagInativo}>Inativa</Text>
                    )}
                  </View>
                  <Text style={styles.turma}>
                    {turmaNome} ({formatarMoedaBRL(valorTurma)}) • Resp.: {aluna.responsavelNome}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
              </View>

              <View style={styles.badgesRow}>
                <View style={styles.metaBadge}>
                  <Ionicons name="card-outline" size={13} color={COLORS.primary} />
                  <Text style={styles.metaBadgeText}>
                    {aluna.tipoPlano === 'bolsista_100'
                      ? 'Bolsista 100% (R$ 0,00)'
                      : `Paga ${formatarMoedaBRL(aluna.valorMesAtual)}/mês${
                          aluna.descontoLabel ? ` (${aluna.descontoLabel})` : ''
                        }`}
                  </Text>
                </View>

                <View
                  style={[
                    styles.metaBadge,
                    autorizacaoImagem ? styles.lgpdOk : styles.lgpdNo,
                  ]}
                >
                  <Ionicons
                    name={autorizacaoImagem ? 'shield-checkmark-outline' : 'shield-outline'}
                    size={13}
                    color={autorizacaoImagem ? COLORS.successText : COLORS.dangerText}
                  />
                  <Text
                    style={[
                      styles.metaBadgeText,
                      { color: autorizacaoImagem ? COLORS.successText : COLORS.dangerText },
                    ]}
                  >
                    {autorizacaoImagem ? 'Imagem OK' : 'Sem uso de imagem'}
                  </Text>
                </View>
              </View>

              <View style={styles.medidasStrip}>
                <Text style={styles.medidasTexto}>
                  Collant: <Text style={styles.bold}>{item.collant ?? '-'}</Text> • Sapatilha:{' '}
                  <Text style={styles.bold}>{item.sapatilha ?? '-'}</Text> • Alt.:{' '}
                  <Text style={styles.bold}>{item.altura ? `${item.altura}cm` : '-'}</Text>
                </Text>
                <Text style={styles.editarHint}>Toque para editar</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Modal Completo de Edicao / Cadastro da Aluna */}
      <Modal
        visible={modalAberto}
        transparent
        animationType="slide"
        onRequestClose={() => setModalAberto(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalOverline}>
                  {editandoAluna ? 'EDITAR INFORMAÇÕES DA ALUNA' : 'NOVA MATRÍCULA'}
                </Text>
                <Text style={styles.modalTitulo}>
                  {editandoAluna ? editandoAluna.aluna.nome : 'Cadastrar Nova Aluna'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setModalAberto(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalBody}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.secLabel}>DADOS CADASTRAIS</Text>
              {editandoAluna && (
                <View style={styles.fotoEditRow}>
                  <View
                    style={[
                      styles.avatar,
                      {
                        width: 56,
                        height: 56,
                        borderRadius: 28,
                        backgroundColor: editandoAluna.aluna.corAvatar,
                        overflow: 'hidden',
                      },
                    ]}
                  >
                    {fotoInput ? (
                      <Image source={{ uri: fotoInput }} style={{ width: '100%', height: '100%' }} />
                    ) : (
                      <Text style={styles.avatarText}>{extrairIniciais(nomeInput || editandoAluna.aluna.nome)}</Text>
                    )}
                  </View>
                  <TouchableOpacity style={styles.btnFoto} onPress={escolherFotoAluna}>
                    <Ionicons name="camera-outline" size={16} color={COLORS.primary} />
                    <Text style={styles.btnFotoText}>Alterar Foto da Aluna</Text>
                  </TouchableOpacity>
                </View>
              )}
              <Text style={styles.label}>Nome completo da Aluna</Text>
              <TextInput
                style={styles.input}
                placeholder="Ex.: Maria do Baby"
                value={nomeInput}
                onChangeText={setNomeInput}
              />

              <Text style={styles.label}>Data de nascimento (DD/MM/AAAA)</Text>
              <TextInput
                style={styles.input}
                placeholder="15/03/2010"
                keyboardType="numbers-and-punctuation"
                value={nascInput}
                onChangeText={setNascInput}
              />
              <Text style={styles.hintNasc}>
                Alunas com 18 anos completos têm o mesmo acesso de um responsável.
              </Text>

              {isSupabaseConfigured && (
                <Text style={styles.hintNasc}>
                  O responsável é vinculado pelo convite (Convites WhatsApp): quem aceitar o convite
                  vinculado a esta aluna passa a ser o titular.
                </Text>
              )}
              {!isSupabaseConfigured && (
              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Responsável</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Nome do responsável"
                    value={respInput}
                    onChangeText={setRespInput}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>WhatsApp</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="11999998888"
                    keyboardType="phone-pad"
                    value={whatsInput}
                    onChangeText={setWhatsInput}
                  />
                </View>
              </View>
              )}

              {editandoAluna && (
                <View style={styles.switchesBox}>
                  <View style={styles.switchRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.switchTitle}>Aluna Ativa</Text>
                      <Text style={styles.switchSub}>
                        Inativas não geram novas mensalidades (histórico preservado)
                      </Text>
                    </View>
                    <Switch
                      value={statusInput === 'ativo'}
                      onValueChange={(v) => setStatusInput(v ? 'ativo' : 'inativo')}
                    />
                  </View>

                  <View style={[styles.switchRow, styles.switchDivider]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.switchTitle}>Autorização de Uso de Imagem (LGPD)</Text>
                      <Text style={styles.switchSub}>
                        Indica se pode aparecer em álbuns e divulgação
                      </Text>
                    </View>
                    <Switch
                      value={autorizacaoImagemInput}
                      onValueChange={setAutorizacaoImagemInput}
                    />
                  </View>
                </View>
              )}

              <Text style={styles.secLabel}>TURMA E MENSALIDADE</Text>
              <View style={styles.chipsWrap}>
                <TouchableOpacity
                  onPress={() => setTurmaIdInput('sem_turma')}
                  style={[styles.choiceChip, turmaIdInput === 'sem_turma' && styles.choiceChipAtivo]}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      turmaIdInput === 'sem_turma' && styles.choiceTextAtivo,
                    ]}
                  >
                    Sem turma
                  </Text>
                </TouchableOpacity>
                {turmasAdmin.map((t) => {
                  const sel = turmaIdInput !== 'sem_turma' && t.id === turmaAlvoForm?.id;
                  return (
                    <TouchableOpacity
                      key={t.id}
                      onPress={() => setTurmaIdInput(t.id)}
                      style={[styles.choiceChip, sel && styles.choiceChipAtivo]}
                    >
                      <Text style={[styles.choiceText, sel && styles.choiceTextAtivo]}>
                        {t.nome} ({formatarMoedaBRL(t.valorMensalidade)})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Plano / Desconto Individual</Text>
              <View style={styles.chipsWrap}>
                {(
                  [
                    { id: 'pagante', label: 'Valor integral' },
                    { id: 'bolsista_parcial', label: 'Com desconto' },
                    { id: 'bolsista_100', label: 'Bolsista 100%' },
                  ] as const
                ).map((op) => {
                  const sel = planoInput === op.id;
                  return (
                    <TouchableOpacity
                      key={op.id}
                      onPress={() => setPlanoInput(op.id)}
                      style={[styles.choiceChip, sel && styles.choiceChipAtivo]}
                    >
                      <Text style={[styles.choiceText, sel && styles.choiceTextAtivo]}>
                        {op.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {planoInput === 'bolsista_parcial' && (
                <View style={styles.descBox}>
                  <View style={styles.twoCol}>
                    <TouchableOpacity
                      onPress={() => setTipoDescInput('fixo')}
                      style={[
                        styles.choiceChip,
                        { flex: 1, alignItems: 'center' },
                        tipoDescInput === 'fixo' && styles.choiceChipAtivo,
                      ]}
                    >
                      <Text
                        style={[
                          styles.choiceText,
                          tipoDescInput === 'fixo' && styles.choiceTextAtivo,
                        ]}
                      >
                        Desconto em R$
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setTipoDescInput('percentual')}
                      style={[
                        styles.choiceChip,
                        { flex: 1, alignItems: 'center' },
                        tipoDescInput === 'percentual' && styles.choiceChipAtivo,
                      ]}
                    >
                      <Text
                        style={[
                          styles.choiceText,
                          tipoDescInput === 'percentual' && styles.choiceTextAtivo,
                        ]}
                      >
                        Desconto em %
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    value={valorDescInput}
                    onChangeText={setValorDescInput}
                    placeholder="Ex.: 20"
                  />
                </View>
              )}

              <View style={styles.previewBox}>
                <Text style={styles.previewLabel}>
                  Base da turma ({turmaAlvoForm?.nome}):{' '}
                  {formatarMoedaBRL(turmaAlvoForm?.valorMensalidade ?? 0)}
                </Text>
                <Text style={styles.previewFinal}>
                  Valor final desta aluna:{' '}
                  {planoInput === 'bolsista_100'
                    ? 'R$ 0,00 (Isenta)'
                    : `${formatarMoedaBRL(valorPreview)}/mês`}
                </Text>
              </View>

              {editandoAluna && (
                <>
                  <Text style={styles.secLabel}>MEDIDAS E UNIFORMES</Text>
                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Altura (cm)</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="decimal-pad"
                        value={alturaInput}
                        onChangeText={setAlturaInput}
                        placeholder="Ex.: 132"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Busto (cm)</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="decimal-pad"
                        value={bustoInput}
                        onChangeText={setBustoInput}
                        placeholder="Ex.: 64"
                      />
                    </View>
                  </View>

                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Cintura (cm)</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="decimal-pad"
                        value={cinturaInput}
                        onChangeText={setCinturaInput}
                        placeholder="Ex.: 58"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Quadril (cm)</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="decimal-pad"
                        value={quadrilInput}
                        onChangeText={setQuadrilInput}
                        placeholder="Ex.: 68"
                      />
                    </View>
                  </View>

                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Tamanho Collant</Text>
                      <TextInput
                        style={styles.input}
                        value={collantInput}
                        onChangeText={setCollantInput}
                        placeholder="Ex.: 8 anos, P, M"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Nº Sapatilha</Text>
                      <TextInput
                        style={styles.input}
                        value={sapatilhaInput}
                        onChangeText={setSapatilhaInput}
                        placeholder="Ex.: 31"
                      />
                    </View>
                  </View>
                </>
              )}

              <TouchableOpacity style={styles.btnPrimario} onPress={salvarModal}>
                <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                <Text style={styles.btnPrimarioText}>
                  {editandoAluna ? 'Salvar Alterações da Aluna' : 'Cadastrar Aluna'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  hintNasc: { fontSize: 11.5, color: COLORS.textMuted, marginTop: -4 },
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 18, paddingBottom: 28, gap: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 19, fontWeight: '800', color: COLORS.textPrimary },
  subtitle: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 },
  btnAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  btnAddText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  btnSecSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  btnSecSmallText: { color: COLORS.primary, fontSize: 12, fontWeight: '700' },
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
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, paddingVertical: 11, fontSize: 14, color: COLORS.textPrimary },
  filterRow: { gap: 8 },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterChipText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  filterChipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
    ...CARD_SHADOW,
  },
  cardInativo: { opacity: 0.72, borderStyle: 'dashed' },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  nomeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nome: { fontSize: 15.5, fontWeight: '700', color: COLORS.textPrimary },
  tagInativo: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textMuted,
    backgroundColor: '#E5E7EB',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  turma: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primarySoft,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  lgpdOk: { backgroundColor: COLORS.successBg },
  lgpdNo: { backgroundColor: COLORS.dangerBg },
  metaBadgeText: { fontSize: 12, fontWeight: '600', color: COLORS.primaryDark },
  medidasStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  medidasTexto: { fontSize: 12, color: COLORS.textSecondary, flex: 1 },
  bold: { fontWeight: '700', color: COLORS.textPrimary },
  editarHint: { fontSize: 11.5, fontWeight: '700', color: COLORS.primary },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.5)',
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
  modalScroll: {
    flexShrink: 1,
  },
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
  modalBody: { padding: 18, gap: 11 },
  secLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: COLORS.primary,
    marginTop: 6,
  },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  twoCol: { flexDirection: 'row', gap: 10 },
  switchesBox: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
  },
  switchDivider: { borderTopWidth: 1, borderTopColor: COLORS.divider },
  switchTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
  switchSub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 1 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: {
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  choiceChipAtivo: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
  choiceText: { fontSize: 12.5, fontWeight: '600', color: COLORS.textSecondary },
  choiceTextAtivo: { color: COLORS.primary, fontWeight: '700' },
  descBox: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  previewBox: {
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: 12,
    padding: 12,
    gap: 3,
  },
  previewLabel: { fontSize: 12, color: COLORS.textSecondary },
  previewFinal: { fontSize: 15, fontWeight: '800', color: COLORS.successText },
  btnPrimario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 6,
  },
  btnPrimarioText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  fotoEditRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4 },
  btnFoto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  btnFotoText: { fontSize: 12.5, fontWeight: '700', color: COLORS.primary },
});
