import React, { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  calcularValorMensalidade,
  formatarDataBR,
  formatarMoedaBRL,
  gerarLinkWhatsAppCobranca,
  type EventoCalendario,
  type TipoDesconto,
  type TipoPlanoAluno,
} from '@ballet/shared';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  PREVIEW_EVENTOS,
  type AdminTurmaAlunaStatus,
  type AdminTurmaResumo,
} from '@/lib/previewData';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function extrairIniciais(nome: string): string {
  const p = nome.trim().split(/\s+/).filter(Boolean);
  if (p.length <= 1) return (p[0] ?? '?').slice(0, 2).toUpperCase();
  return `${p[0][0]}${p[p.length - 1][0]}`.toUpperCase();
}

function AvatarFotoAluna({
  nome,
  fotoUrl,
  cor,
  size = 42,
  statusDotColor,
}: {
  nome: string;
  fotoUrl: string | null;
  cor: string;
  size?: number;
  statusDotColor?: string;
}) {
  const [erro, setErro] = useState(false);

  return (
    <View style={{ width: size, height: size, position: 'relative' }}>
      <View
        style={[
          styles.avatarCirculo,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: cor,
          },
        ]}
      >
        {fotoUrl && !erro ? (
          <Image
            source={{ uri: fotoUrl }}
            style={{ width: '100%', height: '100%' }}
            onError={() => setErro(true)}
          />
        ) : (
          <Text style={[styles.avatarIniciais, { fontSize: Math.max(11, Math.round(size * 0.34)) }]}>
            {extrairIniciais(nome)}
          </Text>
        )}
      </View>
      {statusDotColor && (
        <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
      )}
    </View>
  );
}

function resumirTurma(turma: AdminTurmaResumo) {
  const pagaram = turma.alunas.filter((a) => a.statusMesAtual === 'pago');
  const naoPagaram = turma.alunas.filter(
    (a) =>
      a.tipoPlano !== 'bolsista_100' &&
      (a.statusMesAtual === 'pendente' ||
        a.statusMesAtual === 'vencido' ||
        a.statusMesAtual === 'em_analise')
  );
  const bolsistas = turma.alunas.filter(
    (a) => a.tipoPlano === 'bolsista_100' || a.tipoPlano === 'bolsista_parcial'
  );
  const bolsistas100 = bolsistas.filter((a) => a.tipoPlano === 'bolsista_100');
  const bolsistasParciais = bolsistas.filter((a) => a.tipoPlano === 'bolsista_parcial');

  return { pagaram, naoPagaram, bolsistas, bolsistas100, bolsistasParciais };
}

export default function AdminAgendaScreen() {
  const {
    configEscola,
    turmasAdmin,
    setTurmasAdmin,
    alunasSemTurma,
    criarTurmaAdmin,
    atualizarTurmaAdmin,
    vincularAlunaExistenteATurma,
  } = useApp();

  const [subAba, setSubAba] = useState<'turmas' | 'eventos'>('turmas');
  const [turmaModalId, setTurmaModalId] = useState<string | null>(null);

  // Modal Criar / Editar Turma (Horario, Sala e Valor)
  const [modalTurmaAberto, setModalTurmaAberto] = useState(false);
  const [editandoTurmaId, setEditandoTurmaId] = useState<string | null>(null);
  const [turmaNomeInput, setTurmaNomeInput] = useState('');
  const [turmaHorarioInput, setTurmaHorarioInput] = useState('');
  const [turmaSalaInput, setTurmaSalaInput] = useState('Sala Principal');
  const [turmaValorInput, setTurmaValorInput] = useState('50');

  // Modal Vincular Aluna Ja Cadastrada via Dropbox (sem digitacao)
  const [modalAlunaAberto, setModalAlunaAberto] = useState(false);
  const [alunaTurmaId, setAlunaTurmaId] = useState<string>(turmasAdmin[0]?.id ?? '');
  const [filtroOrigemDropbox, setFiltroOrigemDropbox] = useState<string>('sem_turma');
  const [dropboxAberta, setDropboxAberta] = useState(false);
  const [alunaSelecionadaDropboxId, setAlunaSelecionadaDropboxId] = useState<string | null>(null);
  const [transferirTurmaAtual, setTransferirTurmaAtual] = useState(true);
  const [alunaPlano, setAlunaPlano] = useState<TipoPlanoAluno>('pagante');
  const [alunaTipoDesc, setAlunaTipoDesc] = useState<TipoDesconto>('fixo');
  const [alunaValorDesc, setAlunaValorDesc] = useState('20');

  // Ensaios extras e eventos
  const [eventos, setEventos] = useState<EventoCalendario[]>(PREVIEW_EVENTOS);
  const [titulo, setTitulo] = useState('');
  const [dataTexto, setDataTexto] = useState('2026-05-30');
  const [alteraGrade, setAlteraGrade] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const hoje = new Date();
  const competenciaAtual = `${String(hoje.getMonth() + 1).padStart(2, '0')}/${hoje.getFullYear()}`;
  const turmaModal = turmasAdmin.find((t) => t.id === turmaModalId) ?? null;

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    async function carregarReal() {
      const [turmasRes, gradeRes, matRes, mensRes, evRes] = await Promise.all([
        supabase
          .from('turmas')
          .select('id, nome, valor_mensalidade_padrao')
          .eq('ativa', true)
          .order('nome'),
        supabase.from('grade_horaria').select('turma_id, dia_semana, hora_inicio, hora_fim, sala'),
        supabase
          .from('matriculas_turma')
          .select(
            'turma_id, alunos(id, nome_completo, foto_url, status, tipo_plano, tipo_desconto, valor_desconto, valor_mensalidade_base, usuarios(nome_completo, telefone_whatsapp))'
          )
          .eq('ativa', true),
        supabase
          .from('mensalidades')
          .select('aluno_id, status, valor_cobrado, data_vencimento')
          .eq('competencia', competenciaAtual),
        supabase.from('eventos_calendario').select('*').order('data_inicio', { ascending: true }),
      ]);

      setEventos((evRes.data as EventoCalendario[] | null) ?? []);
      const mensPorAluno = new Map((mensRes.data ?? []).map((m) => [m.aluno_id, m]));

      type AlunoJoin = {
        id: string;
        nome_completo: string;
        foto_url?: string | null;
        status: 'ativo' | 'inativo';
        tipo_plano: TipoPlanoAluno;
        tipo_desconto: TipoDesconto | null;
        valor_desconto: number | null;
        valor_mensalidade_base: number;
        usuarios?: { nome_completo?: string; telefone_whatsapp?: string | null } | null;
      } | null;

      const listaTurmas: AdminTurmaResumo[] = (turmasRes.data ?? []).map((t) => {
        const grades = (gradeRes.data ?? []).filter((g) => g.turma_id === t.id);
        const horario =
          grades.length > 0
            ? grades
                .map((g) => `${DIAS_CURTOS[g.dia_semana]} ${g.hora_inicio.slice(0, 5)}`)
                .join(' • ')
            : 'Horário a definir';
        const sala = grades[0]?.sala ?? 'Sala Principal';
        const valorTurma = Number(t.valor_mensalidade_padrao ?? 0);

        const alunasTurma: AdminTurmaAlunaStatus[] = (matRes.data ?? [])
          .filter((m) => m.turma_id === t.id)
          .map((m) => m.alunos as unknown as AlunoJoin)
          .filter((a): a is NonNullable<AlunoJoin> => Boolean(a && a.status === 'ativo'))
          .map((a) => {
            const mens = mensPorAluno.get(a.id);
            const statusMesAtual: AdminTurmaAlunaStatus['statusMesAtual'] =
              a.tipo_plano === 'bolsista_100'
                ? 'isento'
                : ((mens?.status as AdminTurmaAlunaStatus['statusMesAtual']) ?? 'pendente');

            const descontoLabel =
              a.tipo_plano === 'bolsista_100'
                ? 'Bolsa 100%'
                : a.tipo_plano === 'bolsista_parcial'
                  ? a.tipo_desconto === 'percentual'
                    ? `Bolsa ${a.valor_desconto ?? 0}%`
                    : `Desc. R$ ${a.valor_desconto ?? 0}`
                  : undefined;

            return {
              id: a.id,
              nome: a.nome_completo,
              fotoUrl: a.foto_url ?? null,
              corAvatar: COLORS.primary,
              tipoPlano: a.tipo_plano,
              tipoDesconto: a.tipo_desconto,
              valorDesconto: a.valor_desconto,
              descontoLabel,
              statusMesAtual,
              valorMesAtual: mens
                ? Number(mens.valor_cobrado)
                : calcularValorMensalidade({
                    tipoPlano: a.tipo_plano,
                    valorBase: Number(a.valor_mensalidade_base) || valorTurma,
                    tipoDesconto: a.tipo_desconto,
                    valorDesconto: a.valor_desconto,
                  }),
              vencimentoMesAtual: mens?.data_vencimento,
              responsavelNome: a.usuarios?.nome_completo ?? 'Responsável',
              telefoneWhatsapp: a.usuarios?.telefone_whatsapp ?? null,
            };
          });

        return {
          id: t.id,
          nome: t.nome,
          horario,
          sala,
          valorMensalidade: valorTurma,
          alunas: alunasTurma,
        };
      });

      setTurmasAdmin(listaTurmas);
    }

    carregarReal();
  }, [competenciaAtual, setTurmasAdmin]);

  function abrirModalNovaTurma() {
    setEditandoTurmaId(null);
    setTurmaNomeInput('');
    setTurmaHorarioInput('Seg e Qua • 15:00 às 16:00');
    setTurmaSalaInput('Sala Principal');
    setTurmaValorInput('80');
    setModalTurmaAberto(true);
  }

  function abrirModalEditarTurma(turma: AdminTurmaResumo) {
    setEditandoTurmaId(turma.id);
    setTurmaNomeInput(turma.nome);
    setTurmaHorarioInput(turma.horario);
    setTurmaSalaInput(turma.sala);
    setTurmaValorInput(String(turma.valorMensalidade));
    setModalTurmaAberto(true);
  }

  async function salvarTurma() {
    const valorNum = Number(turmaValorInput.replace(',', '.'));
    if (!turmaNomeInput.trim() || !turmaHorarioInput.trim() || !Number.isFinite(valorNum) || valorNum < 0) {
      setFeedback('Preencha nome, horário e valor válido da mensalidade da turma.');
      return;
    }

    if (editandoTurmaId) {
      if (isSupabaseConfigured) {
        await supabase
          .from('turmas')
          .update({ nome: turmaNomeInput.trim(), valor_mensalidade_padrao: valorNum })
          .eq('id', editandoTurmaId);
      }
      atualizarTurmaAdmin(editandoTurmaId, {
        nome: turmaNomeInput,
        horario: turmaHorarioInput,
        sala: turmaSalaInput,
        valorMensalidade: valorNum,
      });
      setFeedback(
        `Turma "${turmaNomeInput.trim()}" atualizada! Horário: ${turmaHorarioInput.trim()} • Mensalidade: ${formatarMoedaBRL(valorNum)}.`
      );
    } else {
      criarTurmaAdmin({
        nome: turmaNomeInput,
        horario: turmaHorarioInput,
        sala: turmaSalaInput,
        valorMensalidade: valorNum,
      });
      setFeedback(
        `Nova turma "${turmaNomeInput.trim()}" criada com mensalidade de ${formatarMoedaBRL(valorNum)}!`
      );
    }

    setModalTurmaAberto(false);
  }

  function abrirModalVincularAluna(turmaPreSelecionada?: string) {
    const destino = turmaPreSelecionada ?? turmasAdmin[0]?.id ?? '';
    setAlunaTurmaId(destino);
    setFiltroOrigemDropbox(alunasSemTurma.length > 0 ? 'sem_turma' : 'todas');
    setAlunaSelecionadaDropboxId(null);
    setDropboxAberta(false);
    setTransferirTurmaAtual(true);
    setAlunaPlano('pagante');
    setAlunaTipoDesc('fixo');
    setAlunaValorDesc('20');
    setModalAlunaAberto(true);
  }

  const turmaSelecionadaForm =
    turmasAdmin.find((t) => t.id === alunaTurmaId) ?? turmasAdmin[0] ?? null;

  // Pool de alunas ja cadastradas (sem digitacao), filtraveis por "Sem turma", "Todas" ou turma especifica
  const opcoesAlunasDropbox = (() => {
    const jaNaTurmaDestino = new Set((turmaSelecionadaForm?.alunas ?? []).map((a) => a.id));
    const lista: Array<{
      aluna: AdminTurmaAlunaStatus;
      origemId: string;
      origemLabel: string;
    }> = [];

    const vistos = new Set<string>();

    for (const a of alunasSemTurma) {
      if (jaNaTurmaDestino.has(a.id) || vistos.has(a.id)) continue;
      vistos.add(a.id);
      lista.push({ aluna: a, origemId: 'sem_turma', origemLabel: 'Sem turma' });
    }

    for (const t of turmasAdmin) {
      for (const a of t.alunas) {
        if (jaNaTurmaDestino.has(a.id) || vistos.has(a.id)) continue;
        vistos.add(a.id);
        lista.push({ aluna: a, origemId: t.id, origemLabel: t.nome });
      }
    }

    return lista
      .filter((item) => {
        if (filtroOrigemDropbox === 'todas') return true;
        return item.origemId === filtroOrigemDropbox;
      })
      .sort((a, b) => a.aluna.nome.localeCompare(b.aluna.nome, 'pt-BR'));
  })();

  const alunaSelecionadaDropbox =
    opcoesAlunasDropbox.find((o) => o.aluna.id === alunaSelecionadaDropboxId) ?? null;

  const valorFinalPreviewAluna = calcularValorMensalidade({
    tipoPlano: alunaPlano,
    valorBase: turmaSelecionadaForm?.valorMensalidade ?? 0,
    tipoDesconto: alunaPlano === 'bolsista_parcial' ? alunaTipoDesc : null,
    valorDesconto:
      alunaPlano === 'bolsista_parcial'
        ? Math.max(0, Number(alunaValorDesc.replace(',', '.')) || 0)
        : null,
  });

  function salvarVinculoAluna() {
    if (!alunaSelecionadaDropbox || !turmaSelecionadaForm) {
      setFeedback('Selecione uma aluna já cadastrada na lista.');
      return;
    }

    const descNum =
      alunaPlano === 'bolsista_parcial'
        ? Math.max(0, Number(alunaValorDesc.replace(',', '.')) || 0)
        : null;

    const res = vincularAlunaExistenteATurma({
      alunoId: alunaSelecionadaDropbox.aluna.id,
      turmaDestinoId: turmaSelecionadaForm.id,
      transferirDaTurmaAtual:
        alunaSelecionadaDropbox.origemId !== 'sem_turma' && transferirTurmaAtual,
      tipoPlano: alunaPlano,
      tipoDesconto: alunaPlano === 'bolsista_parcial' ? alunaTipoDesc : null,
      valorDesconto: descNum,
    });

    if (res) {
      setFeedback(
        `${res.alunoNome} adicionada em "${res.turmaNome}" — valor mensal: ${
          alunaPlano === 'bolsista_100' ? 'Isenta (Bolsa 100%)' : formatarMoedaBRL(res.valorFinal)
        }!`
      );
    }
    setModalAlunaAberto(false);
  }

  function cobrarAlunaWhats(aluna: AdminTurmaAlunaStatus) {
    if (!aluna.telefoneWhatsapp) {
      setFeedback(`Responsável de ${aluna.nome} não possui WhatsApp cadastrado.`);
      return;
    }
    const url = gerarLinkWhatsAppCobranca({
      telefoneWhatsapp: aluna.telefoneWhatsapp,
      template:
        configEscola?.whatsapp_template_cobranca ??
        'Olá {nome_responsavel}, pendência de {descricao} ({nome_aluno}) no valor de {valor}, vencimento {vencimento}.',
      nomeResponsavel: aluna.responsavelNome,
      nomeAluno: aluna.nome,
      descricao: `Mensalidade ${isSupabaseConfigured ? competenciaAtual : '05/2026'}`,
      valorFormatado: formatarMoedaBRL(aluna.valorMesAtual),
      vencimentoFormatado: aluna.vencimentoMesAtual
        ? formatarDataBR(aluna.vencimentoMesAtual)
        : 'mês atual',
    });
    Linking.openURL(url);
  }

  async function adicionarEvento() {
    if (!titulo.trim()) {
      setFeedback('Informe o título do evento.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataTexto.trim())) {
      setFeedback('Informe a data no formato AAAA-MM-DD (ex.: 2026-05-30).');
      return;
    }

    let novo: EventoCalendario = {
      id: `ev-${Date.now()}`,
      turma_id: null,
      tipo: 'ensaio_extra',
      titulo: titulo.trim(),
      descricao: 'Cadastrado pela Diretoria.',
      data_inicio: `${dataTexto.trim()}T09:00:00Z`,
      data_fim: `${dataTexto.trim()}T12:00:00Z`,
      altera_grade_normal: alteraGrade,
      local: 'Sala Principal',
      criado_em: new Date().toISOString(),
    };

    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('eventos_calendario')
        .insert({
          turma_id: novo.turma_id,
          tipo: novo.tipo,
          titulo: novo.titulo,
          descricao: novo.descricao,
          data_inicio: novo.data_inicio,
          data_fim: novo.data_fim,
          altera_grade_normal: novo.altera_grade_normal,
          local: novo.local,
        })
        .select('*')
        .single();
      if (error) {
        setFeedback(`Erro ao salvar evento: ${error.message}`);
        return;
      }
      if (data) novo = data as EventoCalendario;
    }

    setEventos((prev) => [novo, ...prev]);
    setTitulo('');
    setFeedback(`Evento "${novo.titulo}" adicionado ao calendário!`);
  }

  const resumoModal = turmaModal ? resumirTurma(turmaModal) : null;

  return (
    <View style={styles.screen}>
      <PreviewRoleSwitch />

      <View style={styles.subBar}>
        <TouchableOpacity
          style={[styles.subBtn, subAba === 'turmas' && styles.subBtnAtivo]}
          onPress={() => setSubAba('turmas')}
        >
          <Ionicons
            name={subAba === 'turmas' ? 'people' : 'people-outline'}
            size={15}
            color={subAba === 'turmas' ? '#FFFFFF' : COLORS.textSecondary}
          />
          <Text style={[styles.subText, subAba === 'turmas' && styles.subTextAtivo]}>
            Turmas ({turmasAdmin.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.subBtn, subAba === 'eventos' && styles.subBtnAtivo]}
          onPress={() => setSubAba('eventos')}
        >
          <Ionicons
            name={subAba === 'eventos' ? 'calendar' : 'calendar-outline'}
            size={15}
            color={subAba === 'eventos' ? '#FFFFFF' : COLORS.textSecondary}
          />
          <Text style={[styles.subText, subAba === 'eventos' && styles.subTextAtivo]}>
            Ensaios e Recessos
          </Text>
        </TouchableOpacity>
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

        {subAba === 'turmas' ? (
          <>
            <View>
              <Text style={styles.title}>Turmas, Horários e Mensalidades</Text>
              <Text style={styles.subtitle}>
                Defina o horário e o valor padrão de cada turma, cadastre alunas com descontos individuais e toque na turma para ver o resumo.
              </Text>
            </View>

            {/* Acoes principais: Adicionar Aluna a Turma e Nova Turma */}
            <View style={styles.topActionRow}>
              <TouchableOpacity style={styles.btnPrimario} onPress={() => abrirModalVincularAluna()}>
                <Ionicons name="person-add-outline" size={16} color="#FFFFFF" />
                <Text style={styles.btnPrimarioText}>+ Aluna na Turma</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnSecundario} onPress={abrirModalNovaTurma}>
                <Ionicons name="add-circle-outline" size={16} color={COLORS.primary} />
                <Text style={styles.btnSecundarioText}>Nova Turma</Text>
              </TouchableOpacity>
            </View>

            {turmasAdmin.map((turma) => {
              const { pagaram, naoPagaram, bolsistas } = resumirTurma(turma);

              return (
                <View key={turma.id} style={styles.card}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => setTurmaModalId(turma.id)}
                    style={{ gap: 12 }}
                  >
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.turmaTitulo}>{turma.nome}</Text>
                        <Text style={styles.itemMeta}>
                          {turma.horario} • {turma.sala}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <View style={styles.pillValor}>
                          <Text style={styles.pillValorText}>
                            {formatarMoedaBRL(turma.valorMensalidade)}/mês
                          </Text>
                        </View>
                        <Text style={styles.countText}>{turma.alunas.length} alunas</Text>
                      </View>
                    </View>

                    {/* Fotos / Avatares das alunas */}
                    {turma.alunas.length > 0 ? (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.fotosStrip}
                      >
                        {turma.alunas.map((aluna) => {
                          const dotColor =
                            aluna.tipoPlano === 'bolsista_100'
                              ? COLORS.primary
                              : aluna.statusMesAtual === 'pago'
                                ? COLORS.successText
                                : COLORS.dangerText;
                          return (
                            <View key={aluna.id} style={styles.fotoItem}>
                              <AvatarFotoAluna
                                nome={aluna.nome}
                                fotoUrl={aluna.fotoUrl}
                                cor={aluna.corAvatar}
                                size={44}
                                statusDotColor={dotColor}
                              />
                              <Text style={styles.fotoNome} numberOfLines={1}>
                                {aluna.nome.split(' ')[0]}
                              </Text>
                            </View>
                          );
                        })}
                      </ScrollView>
                    ) : (
                      <Text style={styles.emptySec}>Nenhuma aluna matriculada ainda.</Text>
                    )}

                    <View style={styles.miniKpiRow}>
                      <View style={[styles.miniKpi, { backgroundColor: COLORS.successBg }]}>
                        <Text style={[styles.miniKpiText, { color: COLORS.successText }]}>
                          {pagaram.length} pagaram
                        </Text>
                      </View>
                      <View style={[styles.miniKpi, { backgroundColor: COLORS.dangerBg }]}>
                        <Text style={[styles.miniKpiText, { color: COLORS.dangerText }]}>
                          {naoPagaram.length} em aberto
                        </Text>
                      </View>
                      <View style={[styles.miniKpi, { backgroundColor: COLORS.primarySoft }]}>
                        <Text style={[styles.miniKpiText, { color: COLORS.primary }]}>
                          {bolsistas.length} bolsista(s)
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>

                  {/* Botoes de acao da turma */}
                  <View style={styles.cardFooterActions}>
                    <TouchableOpacity
                      style={styles.footerBtn}
                      onPress={() => abrirModalEditarTurma(turma)}
                    >
                      <Ionicons name="create-outline" size={15} color={COLORS.primary} />
                      <Text style={styles.footerBtnText}>Editar horário / valor</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.footerBtn}
                      onPress={() => setTurmaModalId(turma.id)}
                    >
                      <Text style={styles.footerBtnText}>Ver resumo</Text>
                      <Ionicons name="chevron-forward" size={15} color={COLORS.primary} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </>
        ) : (
          <>
            <Text style={styles.title}>Ensaios Extras e Recessos</Text>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Cadastrar Novo Evento</Text>
              <TextInput
                style={styles.input}
                placeholder="Título (ex.: Passagem de Palco — Teatro)"
                value={titulo}
                onChangeText={setTitulo}
              />
              <TextInput
                style={styles.input}
                placeholder="Data (AAAA-MM-DD)"
                value={dataTexto}
                onChangeText={setDataTexto}
              />
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Destacar como alteração da grade normal</Text>
                <Switch value={alteraGrade} onValueChange={setAlteraGrade} />
              </View>
              <TouchableOpacity style={styles.btnPrimario} onPress={adicionarEvento}>
                <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                <Text style={styles.btnPrimarioText}>Publicar no Calendário</Text>
              </TouchableOpacity>
            </View>

            {eventos.map((ev) => (
              <View
                key={ev.id}
                style={[styles.card, ev.altera_grade_normal && styles.cardDestaque]}
              >
                {ev.altera_grade_normal && (
                  <Text style={styles.badgeWarm}>ALTERA GRADE NORMAL</Text>
                )}
                <Text style={styles.turmaTitulo}>{ev.titulo}</Text>
                <Text style={styles.itemMeta}>Data: {formatarDataBR(ev.data_inicio)}</Text>
                {ev.descricao && <Text style={styles.itemDesc}>{ev.descricao}</Text>}
              </View>
            ))}
          </>
        )}
      </ScrollView>

      {/* POP-UP 1: RESUMO COMPLETO DA TURMA */}
      <Modal
        visible={Boolean(turmaModal)}
        transparent
        animationType="slide"
        onRequestClose={() => setTurmaModalId(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {turmaModal && resumoModal && (
              <>
                <View style={styles.modalHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalOverline}>
                      RESUMO DA TURMA • {formatarMoedaBRL(turmaModal.valorMensalidade)}/MÊS
                    </Text>
                    <Text style={styles.modalTitulo}>{turmaModal.nome}</Text>
                    <Text style={styles.itemMeta}>
                      {turmaModal.horario} • {turmaModal.sala}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setTurmaModalId(null)}
                    style={styles.modalCloseBtn}
                  >
                    <Ionicons name="close" size={20} color={COLORS.textPrimary} />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  style={styles.modalScroll}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.modalBody}
                >
                  <View style={styles.kpiGrid}>
                    <View
                      style={[
                        styles.kpiBox,
                        { backgroundColor: COLORS.successBg, borderColor: COLORS.successBorder },
                      ]}
                    >
                      <Text style={[styles.kpiNum, { color: COLORS.successText }]}>
                        {resumoModal.pagaram.length}
                      </Text>
                      <Text style={[styles.kpiLabel, { color: COLORS.successText }]}>
                        Pagaram no mês
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.kpiBox,
                        { backgroundColor: COLORS.dangerBg, borderColor: COLORS.dangerBorder },
                      ]}
                    >
                      <Text style={[styles.kpiNum, { color: COLORS.dangerText }]}>
                        {resumoModal.naoPagaram.length}
                      </Text>
                      <Text style={[styles.kpiLabel, { color: COLORS.dangerText }]}>
                        Não pagaram
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.kpiBox,
                        { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder },
                      ]}
                    >
                      <Text style={[styles.kpiNum, { color: COLORS.primary }]}>
                        {resumoModal.bolsistas.length}
                      </Text>
                      <Text style={[styles.kpiLabel, { color: COLORS.primary }]}>Bolsistas</Text>
                    </View>
                  </View>

                  <View style={styles.bolsaResumoStrip}>
                    <Ionicons name="ribbon-outline" size={16} color={COLORS.primary} />
                    <Text style={styles.bolsaResumoTexto}>
                      Bolsistas:{' '}
                      <Text style={styles.bold}>{resumoModal.bolsistas100.length} integral (100%)</Text>{' '}
                      e <Text style={styles.bold}>{resumoModal.bolsistasParciais.length} com desconto</Text>
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={styles.btnSecundario}
                    onPress={() => {
                      const idAtual = turmaModal.id;
                      setTurmaModalId(null);
                      abrirModalVincularAluna(idAtual);
                    }}
                  >
                    <Ionicons name="person-add-outline" size={16} color={COLORS.primary} />
                    <Text style={styles.btnSecundarioText}>
                      + Adicionar aluna em {turmaModal.nome}
                    </Text>
                  </TouchableOpacity>

                  <View style={styles.modalSec}>
                    <View style={styles.modalSecHeader}>
                      <Ionicons name="alert-circle" size={16} color={COLORS.dangerText} />
                      <Text style={[styles.modalSecTitle, { color: COLORS.dangerText }]}>
                        Ainda não pagaram ({resumoModal.naoPagaram.length})
                      </Text>
                    </View>
                    {resumoModal.naoPagaram.length === 0 ? (
                      <Text style={styles.emptySec}>Todas as alunas pagantes estão em dia!</Text>
                    ) : (
                      resumoModal.naoPagaram.map((aluna) => (
                        <View key={aluna.id} style={styles.alunaRow}>
                          <AvatarFotoAluna
                            nome={aluna.nome}
                            fotoUrl={aluna.fotoUrl}
                            cor={aluna.corAvatar}
                            size={40}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.alunaNome}>{aluna.nome}</Text>
                            <Text style={styles.alunaSub}>
                              {aluna.statusMesAtual === 'vencido'
                                ? 'Vencido'
                                : aluna.statusMesAtual === 'em_analise'
                                  ? 'Em análise'
                                  : 'Pendente'}{' '}
                              • {formatarMoedaBRL(aluna.valorMesAtual)}
                              {aluna.descontoLabel ? ` (${aluna.descontoLabel})` : ''}
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.whatsMiniBtn}
                            onPress={() => cobrarAlunaWhats(aluna)}
                          >
                            <Ionicons name="logo-whatsapp" size={15} color="#FFFFFF" />
                          </TouchableOpacity>
                        </View>
                      ))
                    )}
                  </View>

                  <View style={styles.modalSec}>
                    <View style={styles.modalSecHeader}>
                      <Ionicons name="checkmark-circle" size={16} color={COLORS.successText} />
                      <Text style={[styles.modalSecTitle, { color: COLORS.successText }]}>
                        Pagaram no mês atual ({resumoModal.pagaram.length})
                      </Text>
                    </View>
                    {resumoModal.pagaram.length === 0 ? (
                      <Text style={styles.emptySec}>Nenhum pagamento confirmado neste mês ainda.</Text>
                    ) : (
                      resumoModal.pagaram.map((aluna) => (
                        <View key={aluna.id} style={styles.alunaRow}>
                          <AvatarFotoAluna
                            nome={aluna.nome}
                            fotoUrl={aluna.fotoUrl}
                            cor={aluna.corAvatar}
                            size={40}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.alunaNome}>{aluna.nome}</Text>
                            <Text style={styles.alunaSub}>
                              {formatarMoedaBRL(aluna.valorMesAtual)}
                              {aluna.descontoLabel ? ` • ${aluna.descontoLabel}` : ''}
                            </Text>
                          </View>
                          <View style={styles.badgePago}>
                            <Text style={styles.badgePagoText}>Pago</Text>
                          </View>
                        </View>
                      ))
                    )}
                  </View>

                  <View style={styles.modalSec}>
                    <View style={styles.modalSecHeader}>
                      <Ionicons name="ribbon" size={16} color={COLORS.primary} />
                      <Text style={[styles.modalSecTitle, { color: COLORS.primary }]}>
                        Bolsistas / Descontos ({resumoModal.bolsistas.length})
                      </Text>
                    </View>
                    {resumoModal.bolsistas.length === 0 ? (
                      <Text style={styles.emptySec}>Nenhum bolsista ou desconto nesta turma.</Text>
                    ) : (
                      resumoModal.bolsistas.map((aluna) => (
                        <View key={aluna.id} style={styles.alunaRow}>
                          <AvatarFotoAluna
                            nome={aluna.nome}
                            fotoUrl={aluna.fotoUrl}
                            cor={aluna.corAvatar}
                            size={40}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.alunaNome}>{aluna.nome}</Text>
                            <Text style={styles.alunaSub}>
                              {aluna.tipoPlano === 'bolsista_100'
                                ? 'Isenta de mensalidade'
                                : `Paga ${formatarMoedaBRL(aluna.valorMesAtual)} (valor turma ${formatarMoedaBRL(turmaModal.valorMensalidade)})`}
                            </Text>
                          </View>
                          <View style={styles.badgeBolsa}>
                            <Text style={styles.badgeBolsaText}>
                              {aluna.descontoLabel ?? 'Bolsista'}
                            </Text>
                          </View>
                        </View>
                      ))
                    )}
                  </View>
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* POP-UP 2: CRIAR / EDITAR TURMA (HORARIO, SALA E VALOR) */}
      <Modal
        visible={modalTurmaAberto}
        transparent
        animationType="fade"
        onRequestClose={() => setModalTurmaAberto(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalFormCard}>
            <Text style={styles.modalOverline}>
              {editandoTurmaId ? 'EDITAR TURMA' : 'NOVA TURMA'}
            </Text>
            <Text style={styles.modalTitulo}>Horário e Mensalidade da Turma</Text>

            <Text style={styles.label}>Nome da Turma</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex.: Baby Class, Ballet Infantil I"
              value={turmaNomeInput}
              onChangeText={setTurmaNomeInput}
            />

            <Text style={styles.label}>Dias e Horário</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex.: Seg e Qua • 16:00 às 16:45"
              value={turmaHorarioInput}
              onChangeText={setTurmaHorarioInput}
            />

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Sala</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Sala Rosa"
                  value={turmaSalaInput}
                  onChangeText={setTurmaSalaInput}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Mensalidade (R$)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="decimal-pad"
                  placeholder="50.00"
                  value={turmaValorInput}
                  onChangeText={setTurmaValorInput}
                />
              </View>
            </View>

            <View style={styles.topActionRow}>
              <TouchableOpacity
                style={styles.btnSecundario}
                onPress={() => setModalTurmaAberto(false)}
              >
                <Text style={styles.btnSecundarioText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnPrimario} onPress={salvarTurma}>
                <Text style={styles.btnPrimarioText}>Salvar Turma</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* POP-UP 3: ADICIONAR ALUNA JA CADASTRADA VIA DROPBOX (SEM DIGITACAO) */}
      <Modal
        visible={modalAlunaAberto}
        transparent
        animationType="slide"
        onRequestClose={() => setModalAlunaAberto(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalOverline}>SELEÇÃO DE ALUNA CADASTRADA</Text>
                <Text style={styles.modalTitulo}>Adicionar Aluna à Turma</Text>
              </View>
              <TouchableOpacity
                onPress={() => setModalAlunaAberto(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalBody}>
              <Text style={styles.label}>1. Turma de destino</Text>
              <View style={styles.chipsWrap}>
                {turmasAdmin.map((t) => {
                  const sel = t.id === turmaSelecionadaForm?.id;
                  return (
                    <TouchableOpacity
                      key={t.id}
                      onPress={() => {
                        setAlunaTurmaId(t.id);
                        setAlunaSelecionadaDropboxId(null);
                      }}
                      style={[styles.choiceChip, sel && styles.choiceChipAtivo]}
                    >
                      <Text style={[styles.choiceText, sel && styles.choiceTextAtivo]}>
                        {t.nome} ({formatarMoedaBRL(t.valorMensalidade)})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>2. Filtrar alunas já cadastradas por origem</Text>
              <View style={styles.chipsWrap}>
                <TouchableOpacity
                  onPress={() => {
                    setFiltroOrigemDropbox('sem_turma');
                    setAlunaSelecionadaDropboxId(null);
                    setDropboxAberta(true);
                  }}
                  style={[
                    styles.choiceChip,
                    filtroOrigemDropbox === 'sem_turma' && styles.choiceChipAtivo,
                  ]}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      filtroOrigemDropbox === 'sem_turma' && styles.choiceTextAtivo,
                    ]}
                  >
                    Sem turma ({alunasSemTurma.length})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setFiltroOrigemDropbox('todas');
                    setAlunaSelecionadaDropboxId(null);
                    setDropboxAberta(true);
                  }}
                  style={[
                    styles.choiceChip,
                    filtroOrigemDropbox === 'todas' && styles.choiceChipAtivo,
                  ]}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      filtroOrigemDropbox === 'todas' && styles.choiceTextAtivo,
                    ]}
                  >
                    Todas disponíveis
                  </Text>
                </TouchableOpacity>

                {turmasAdmin
                  .filter((t) => t.id !== turmaSelecionadaForm?.id)
                  .map((t) => (
                    <TouchableOpacity
                      key={t.id}
                      onPress={() => {
                        setFiltroOrigemDropbox(t.id);
                        setAlunaSelecionadaDropboxId(null);
                        setDropboxAberta(true);
                      }}
                      style={[
                        styles.choiceChip,
                        filtroOrigemDropbox === t.id && styles.choiceChipAtivo,
                      ]}
                    >
                      <Text
                        style={[
                          styles.choiceText,
                          filtroOrigemDropbox === t.id && styles.choiceTextAtivo,
                        ]}
                      >
                        {t.nome} ({t.alunas.length})
                      </Text>
                    </TouchableOpacity>
                  ))}
              </View>

              <Text style={styles.label}>3. Selecione a aluna (Dropbox)</Text>
              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.dropboxTrigger}
                onPress={() => setDropboxAberta((v) => !v)}
              >
                {alunaSelecionadaDropbox ? (
                  <View style={styles.dropboxSelectedRow}>
                    <AvatarFotoAluna
                      nome={alunaSelecionadaDropbox.aluna.nome}
                      fotoUrl={alunaSelecionadaDropbox.aluna.fotoUrl}
                      cor={alunaSelecionadaDropbox.aluna.corAvatar}
                      size={30}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.dropboxSelectedNome}>
                        {alunaSelecionadaDropbox.aluna.nome}
                      </Text>
                      <Text style={styles.dropboxSelectedSub}>
                        Origem: {alunaSelecionadaDropbox.origemLabel}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.dropboxPlaceholder}>
                    Toque para selecionar uma aluna ({opcoesAlunasDropbox.length} encontrada(s))
                  </Text>
                )}
                <Ionicons
                  name={dropboxAberta ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={COLORS.primary}
                />
              </TouchableOpacity>

              {dropboxAberta && (
                <View style={styles.dropboxList}>
                  {opcoesAlunasDropbox.length === 0 ? (
                    <Text style={styles.dropboxEmpty}>
                      Nenhuma aluna cadastrada neste filtro disponível para esta turma.
                    </Text>
                  ) : (
                    opcoesAlunasDropbox.map((op) => {
                      const selecionada = op.aluna.id === alunaSelecionadaDropboxId;
                      return (
                        <TouchableOpacity
                          key={op.aluna.id}
                          style={[styles.dropboxOption, selecionada && styles.dropboxOptionActive]}
                          onPress={() => {
                            setAlunaSelecionadaDropboxId(op.aluna.id);
                            setAlunaPlano(op.aluna.tipoPlano);
                            setAlunaTipoDesc(op.aluna.tipoDesconto ?? 'fixo');
                            setAlunaValorDesc(
                              op.aluna.valorDesconto ? String(op.aluna.valorDesconto) : '20'
                            );
                            setDropboxAberta(false);
                          }}
                        >
                          <AvatarFotoAluna
                            nome={op.aluna.nome}
                            fotoUrl={op.aluna.fotoUrl}
                            cor={op.aluna.corAvatar}
                            size={32}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.dropboxOptNome}>{op.aluna.nome}</Text>
                            <Text style={styles.dropboxOptSub}>{op.origemLabel}</Text>
                          </View>
                          {selecionada && (
                            <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
                          )}
                        </TouchableOpacity>
                      );
                    })
                  )}
                </View>
              )}

              {alunaSelecionadaDropbox && alunaSelecionadaDropbox.origemId !== 'sem_turma' && (
                <View style={styles.transferBox}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.transferTitle}>
                      Transferir de {alunaSelecionadaDropbox.origemLabel}?
                    </Text>
                    <Text style={styles.transferSub}>
                      {transferirTurmaAtual
                        ? 'A aluna sairá da turma anterior e ficará nesta turma'
                        : 'A aluna participará das duas turmas ao mesmo tempo'}
                    </Text>
                  </View>
                  <Switch
                    value={transferirTurmaAtual}
                    onValueChange={setTransferirTurmaAtual}
                  />
                </View>
              )}

              <Text style={styles.label}>4. Condição Financeira na Turma</Text>
              <View style={styles.chipsWrap}>
                {(
                  [
                    { id: 'pagante', label: 'Valor integral da turma' },
                    { id: 'bolsista_parcial', label: 'Com desconto individual' },
                    { id: 'bolsista_100', label: 'Bolsista 100% (Isenta)' },
                  ] as const
                ).map((op) => {
                  const sel = alunaPlano === op.id;
                  return (
                    <TouchableOpacity
                      key={op.id}
                      onPress={() => setAlunaPlano(op.id)}
                      style={[styles.choiceChip, sel && styles.choiceChipAtivo]}
                    >
                      <Text style={[styles.choiceText, sel && styles.choiceTextAtivo]}>
                        {op.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {alunaPlano === 'bolsista_parcial' && (
                <View style={styles.descontoBox}>
                  <Text style={styles.label}>Tipo e Valor do Desconto</Text>
                  <View style={styles.twoCol}>
                    <TouchableOpacity
                      onPress={() => setAlunaTipoDesc('fixo')}
                      style={[
                        styles.choiceChip,
                        { flex: 1, alignItems: 'center' },
                        alunaTipoDesc === 'fixo' && styles.choiceChipAtivo,
                      ]}
                    >
                      <Text
                        style={[
                          styles.choiceText,
                          alunaTipoDesc === 'fixo' && styles.choiceTextAtivo,
                        ]}
                      >
                        Desconto em R$
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setAlunaTipoDesc('percentual')}
                      style={[
                        styles.choiceChip,
                        { flex: 1, alignItems: 'center' },
                        alunaTipoDesc === 'percentual' && styles.choiceChipAtivo,
                      ]}
                    >
                      <Text
                        style={[
                          styles.choiceText,
                          alunaTipoDesc === 'percentual' && styles.choiceTextAtivo,
                        ]}
                      >
                        Desconto em %
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    value={alunaValorDesc}
                    onChangeText={setAlunaValorDesc}
                    placeholder={alunaTipoDesc === 'fixo' ? 'Ex.: 20 (reais)' : 'Ex.: 25 (%)'}
                  />
                </View>
              )}

              <View style={styles.previewValorBox}>
                <Text style={styles.previewValorLabel}>
                  Valor da turma ({turmaSelecionadaForm?.nome ?? '-'}):{' '}
                  {formatarMoedaBRL(turmaSelecionadaForm?.valorMensalidade ?? 0)}
                </Text>
                <Text style={styles.previewValorFinal}>
                  Esta aluna pagará:{' '}
                  {alunaPlano === 'bolsista_100'
                    ? 'R$ 0,00 (Bolsista 100%)'
                    : `${formatarMoedaBRL(valorFinalPreviewAluna)}/mês`}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.btnPrimario, !alunaSelecionadaDropbox && { opacity: 0.5 }]}
                disabled={!alunaSelecionadaDropbox}
                onPress={salvarVinculoAluna}
              >
                <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                <Text style={styles.btnPrimarioText}>Adicionar Aluna Selecionada</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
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
  title: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  topActionRow: { flexDirection: 'row', gap: 10 },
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
    gap: 12,
    ...CARD_SHADOW,
  },
  cardDestaque: { backgroundColor: COLORS.accentWarmBg, borderColor: COLORS.accentWarmBorder },
  cardTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  turmaTitulo: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  itemDesc: { fontSize: 13.5, color: COLORS.textSecondary },
  itemMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  pillValor: {
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillValorText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
  countText: { fontSize: 11.5, fontWeight: '600', color: COLORS.textMuted },
  fotosStrip: { gap: 12, paddingVertical: 2 },
  fotoItem: { alignItems: 'center', width: 56, gap: 5 },
  fotoNome: { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary },
  avatarCirculo: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: COLORS.surface,
  },
  avatarIniciais: { color: '#FFFFFF', fontWeight: '800' },
  statusDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.surface,
  },
  miniKpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  miniKpi: { borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  miniKpiText: { fontSize: 11.5, fontWeight: '700' },
  cardFooterActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  footerBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 2 },
  footerBtnText: { fontSize: 12.5, fontWeight: '700', color: COLORS.primary },
  badgeWarm: { fontSize: 10.5, fontWeight: '800', color: COLORS.accentWarmText },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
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
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  switchLabel: { flex: 1, fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  btnPrimario: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  btnPrimarioText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  btnSecundario: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  btnSecundarioText: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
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
  modalFormCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 20,
    gap: 10,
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
  modalOverline: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: COLORS.primary,
  },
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
  kpiGrid: { flexDirection: 'row', gap: 8 },
  kpiBox: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 2,
  },
  kpiNum: { fontSize: 22, fontWeight: '800' },
  kpiLabel: { fontSize: 11, fontWeight: '700', textAlign: 'center' },
  bolsaResumoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  bolsaResumoTexto: { flex: 1, fontSize: 12.5, color: COLORS.primaryDark },
  bold: { fontWeight: '800' },
  modalSec: { gap: 10 },
  modalSecHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  modalSecTitle: { fontSize: 14, fontWeight: '800' },
  emptySec: { fontSize: 12.5, color: COLORS.textMuted, fontStyle: 'italic' },
  alunaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  alunaNome: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  alunaSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 1 },
  whatsMiniBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#15803D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgePago: {
    backgroundColor: COLORS.successBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgePagoText: { fontSize: 11.5, fontWeight: '700', color: COLORS.successText },
  badgeBolsa: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  badgeBolsaText: { fontSize: 11, fontWeight: '700', color: COLORS.primary },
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
  descontoBox: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  previewValorBox: {
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: 12,
    padding: 12,
    gap: 3,
  },
  previewValorLabel: { fontSize: 12, color: COLORS.textSecondary },
  previewValorFinal: { fontSize: 15, fontWeight: '800', color: COLORS.successText },
  chipsScrollRow: { gap: 8 },
  dropboxTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: COLORS.background,
    borderWidth: 1.5,
    borderColor: COLORS.primaryBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  dropboxSelectedRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  dropboxSelectedNome: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  dropboxSelectedSub: { fontSize: 11.5, color: COLORS.textSecondary },
  dropboxPlaceholder: { fontSize: 13.5, color: COLORS.textMuted, flex: 1 },
  dropboxList: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
  },
  dropboxEmpty: {
    padding: 14,
    textAlign: 'center',
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  dropboxOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  dropboxOptionActive: { backgroundColor: COLORS.primarySoft },
  dropboxOptNome: { fontSize: 13.5, fontWeight: '700', color: COLORS.textPrimary },
  dropboxOptSub: { fontSize: 11.5, color: COLORS.textMuted },
  transferBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: COLORS.accentWarmBg,
    borderWidth: 1,
    borderColor: COLORS.accentWarmBorder,
    borderRadius: 12,
    padding: 12,
  },
  transferTitle: { fontSize: 13, fontWeight: '700', color: COLORS.accentWarmText },
  transferSub: { fontSize: 11.5, color: COLORS.textSecondary, marginTop: 1 },
});
