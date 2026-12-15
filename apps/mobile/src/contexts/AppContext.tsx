import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  calcularValorMensalidade,
  formatarMoedaBRL,
  obterDataLocalIso,
  resolverPerfilEfetivo,
  type AlunoParaRifa,
  type BilheteRifaItem,
  type ConfiguracoesEscola,
  type TipoDesconto,
  type TipoPlanoAluno,
  type Usuario,
} from '@ballet/shared';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { gerarId } from '@/lib/ids';
import {
  useRifasState,
  type AcertoRifaEstado,
  type CampanhaRifaEstado,
  type SolicitacaoExtraRifa,
} from '@/contexts/useRifasState';
import {
  PREVIEW_ADMIN,
  PREVIEW_ADMIN_CONCILIACAO,
  PREVIEW_ALBUNS,
  PREVIEW_ALUNOS,
  PREVIEW_ALUNAS_SEM_TURMA,
  PREVIEW_ALUNA_USER,
  PREVIEW_AVISOS,
  PREVIEW_CHAT_SALAS,
  PREVIEW_CONFIG,
  PREVIEW_EXTRAS,
  PREVIEW_MENSALIDADES,
  PREVIEW_TURMAS_RESUMO,
  PREVIEW_USUARIO,
  type AdminTurmaAlunaStatus,
  type AdminTurmaResumo,
  type AlbumComFotos,
  type AlunoComMeta,
} from '@/lib/previewData';

const STORAGE_AVISOS_LIDOS = '@ballet/avisos_lidos_v1';

export type { AcertoRifaEstado, CampanhaRifaEstado, SolicitacaoExtraRifa };

export type PerfilPreview = 'admin' | 'aluno_responsavel' | 'aluna';


interface AppContextValue {
  loading: boolean;
  usuario: Usuario | null;
  alunos: AlunoComMeta[];
  alunoSelecionado: AlunoComMeta | null;
  setAlunoSelecionadoId: (id: string) => void;
  precisaOnboardingTermos: boolean;
  configEscola: ConfiguracoesEscola | null;
  pendenciasBadgeCount: number;
  adminConciliacaoBadgeCount: number;
  setAdminConciliacaoBadgeCount: (count: number) => void;
  chatNaoLidasBadgeCount: number;
  setChatNaoLidasBadgeCount: (count: number) => void;
  avisosLidosIds: string[];
  avisosNaoLidosCount: number;
  marcarAvisoComoLido: (avisoId: string) => void;
  alternarPerfilPreview: (perfil: PerfilPreview) => void;
  rifaAtiva: CampanhaRifaEstado;
  bilhetesRifa: BilheteRifaItem[];
  solicitacoesRifa: SolicitacaoExtraRifa[];
  solicitacoesRifaPendentesCount: number;
  criarNovaRifa: (params: {
    nome: string;
    premio: string;
    valorBilhete: number;
    dataSorteio: string;
    numerosPorAluno: number;
  }) => void;
  registrarVendaBilhete: (
    bilheteId: string,
    compradorNome: string,
    compradorContato: string
  ) => void;
  cancelarVendaBilhete: (bilheteId: string) => void;
  solicitarMaisNumerosRifa: (
    aluno: AlunoParaRifa,
    quantidade: number
  ) => { ok: boolean; mensagem: string };
  responderSolicitacaoRifa: (solicitacaoId: string, aprovar: boolean) => string;
  acertosRifa: AcertoRifaEstado[];
  enviarAcertoRifa: (params: {
    alunoId: string;
    alunoNome: string;
    turmaNome: string;
    quantidadeBilhetes: number;
    valorTotal: number;
    comprovanteNome: string;
    onErro?: (mensagem: string) => void;
  }) => void;
  responderAcertoRifa: (
    acertoId: string,
    aprovar: boolean,
    motivoRejeicao?: string,
    onErro?: (mensagem: string) => void
  ) => AcertoRifaEstado | null;
  // Albuns de Fotos (Ano > Evento)
  albunsEscola: AlbumComFotos[];
  criarAlbumAdmin: (params: {
    ano: number;
    tituloEvento: string;
    fotos: Array<{ uri: string; legenda?: string }>;
  }) => void;
  adicionarFotosAlbumAdmin: (
    albumId: string,
    fotos: Array<{ uri: string; legenda?: string }>
  ) => void;
  atualizarFotoAluna: (alunoId: string, fotoUri: string) => void;
  // Gestao viva de turmas, horarios, valores e alunas (Admin)
  turmasAdmin: AdminTurmaResumo[];
  setTurmasAdmin: React.Dispatch<React.SetStateAction<AdminTurmaResumo[]>>;
  alunasSemTurma: AdminTurmaAlunaStatus[];
  criarTurmaAdmin: (params: {
    nome: string;
    horario: string;
    sala: string;
    valorMensalidade: number;
  }) => void;
  atualizarTurmaAdmin: (
    turmaId: string,
    params: { nome: string; horario: string; sala: string; valorMensalidade: number }
  ) => void;
  cadastrarAlunaEmTurma: (params: {
    nome: string;
    turmaId: string | null;
    responsavelNome: string;
    telefoneWhatsapp: string;
    tipoPlano: TipoPlanoAluno;
    tipoDesconto: TipoDesconto | null;
    valorDesconto: number | null;
  }) => { valorFinal: number; turmaNome: string };
  vincularAlunaExistenteATurma: (params: {
    alunoId: string;
    turmaDestinoId: string;
    transferirDaTurmaAtual: boolean;
    tipoPlano: TipoPlanoAluno;
    tipoDesconto: TipoDesconto | null;
    valorDesconto: number | null;
  }) => { alunoNome: string; turmaNome: string; valorFinal: number } | null;
  atualizarPlanoETurmaAluna: (params: {
    alunoId: string;
    novaTurmaId: string;
    tipoPlano: TipoPlanoAluno;
    tipoDesconto: TipoDesconto | null;
    valorDesconto: number | null;
  }) => { valorFinal: number; turmaNome: string } | null;
  atualizarCadastroAluna: (params: {
    alunoId: string;
    nome: string;
    responsavelNome: string;
    telefoneWhatsapp: string;
    statusAluno: 'ativo' | 'inativo';
    autorizacaoImagem: boolean;
    novaTurmaId: string;
    tipoPlano: TipoPlanoAluno;
    tipoDesconto: TipoDesconto | null;
    valorDesconto: number | null;
    medidaAlturaCm: number | null;
    medidaBustoCm: number | null;
    medidaCinturaCm: number | null;
    medidaQuadrilCm: number | null;
    tamanhoCollant: string | null;
    numeracaoSapatilha: string | null;
  }) => { valorFinal: number; turmaNome: string } | null;
  recarregarContexto: () => Promise<void>;
  sair: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [perfilPreview, setPerfilPreview] = useState<PerfilPreview>('admin');
  const [turmasAdmin, setTurmasAdmin] = useState<AdminTurmaResumo[]>(PREVIEW_TURMAS_RESUMO);
  const [alunasSemTurma, setAlunasSemTurma] = useState<AdminTurmaAlunaStatus[]>(
    PREVIEW_ALUNAS_SEM_TURMA
  );
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [alunos, setAlunos] = useState<AlunoComMeta[]>([]);
  const [alunoSelecionadoId, setAlunoSelecionadoId] = useState<string | null>(null);
  const [precisaOnboardingTermos, setPrecisaOnboardingTermos] = useState(false);
  const [configEscola, setConfigEscola] = useState<ConfiguracoesEscola | null>(null);
  const [pendenciasBadgeCount, setPendenciasBadgeCount] = useState(0);
  const [adminConciliacaoBadgeCount, setAdminConciliacaoBadgeCount] = useState(
    isSupabaseConfigured ? 0 : PREVIEW_ADMIN_CONCILIACAO.length
  );
  const [chatNaoLidasBadgeCount, setChatNaoLidasBadgeCount] = useState(
    isSupabaseConfigured
      ? 0
      : PREVIEW_CHAT_SALAS.reduce((acc, s) => acc + s.naoLidas, 0)
  );
  const [totalAvisosIds, setTotalAvisosIds] = useState<string[]>([]);
  const [avisosLidosIds, setAvisosLidosIds] = useState<string[]>([]);

  const {
    rifaAtiva,
    bilhetesRifa,
    solicitacoesRifa,
    solicitacoesRifaPendentesCount,
    acertosRifa,
    criarNovaRifa,
    registrarVendaBilhete,
    cancelarVendaBilhete,
    solicitarMaisNumerosRifa,
    responderSolicitacaoRifa,
    enviarAcertoRifa,
    responderAcertoRifa,
  } = useRifasState(turmasAdmin);
  const [albunsEscola, setAlbunsEscola] = useState<AlbumComFotos[]>(PREVIEW_ALBUNS);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_AVISOS_LIDOS)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setAvisosLidosIds(parsed.filter((id): id is string => typeof id === 'string'));
        }
      })
      .catch(() => {});
  }, []);

  async function recarregarContexto(overridePerfil?: PerfilPreview) {
    if (!isSupabaseConfigured) {
      const alvo = overridePerfil ?? perfilPreview;
      if (alvo === 'admin') {
        setUsuario(PREVIEW_ADMIN);
        setAlunos(PREVIEW_ALUNOS);
        setAlunoSelecionadoId(PREVIEW_ALUNOS[0].id);
      } else if (alvo === 'aluna') {
        setUsuario(PREVIEW_ALUNA_USER);
        setAlunos([PREVIEW_ALUNOS[0]]);
        setAlunoSelecionadoId(PREVIEW_ALUNOS[0].id);
      } else {
        setUsuario(PREVIEW_USUARIO);
        setAlunos(PREVIEW_ALUNOS);
        setAlunoSelecionadoId((atual) => atual ?? PREVIEW_ALUNOS[0].id);
      }
      setConfigEscola(PREVIEW_CONFIG);
      setPrecisaOnboardingTermos(false);
      const pendencias = [...PREVIEW_MENSALIDADES, ...PREVIEW_EXTRAS].filter(
        (c) => c.status === 'pendente' || c.status === 'vencido'
      ).length;
      setPendenciasBadgeCount(pendencias);
      setTotalAvisosIds(PREVIEW_AVISOS.map((a) => a.id));
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const authUser = sessionData.session?.user;

    if (!authUser) {
      setUsuario(null);
      setAlunos([]);
      setAlunoSelecionadoId(null);
      setPrecisaOnboardingTermos(false);
      setPendenciasBadgeCount(0);
      setAdminConciliacaoBadgeCount(0);
      setTotalAvisosIds([]);
      setLoading(false);
      return;
    }

    const [userRes, alunosRes, configRes, termosAtivosRes, avisosRes] = await Promise.all([
      supabase.from('usuarios').select('*').eq('id', authUser.id).maybeSingle(),
      supabase
        .from('alunos')
        .select('*, matriculas_turma(ativa, turmas(nome)), alunos_acessos!inner(usuario_id)')
        .eq('alunos_acessos.usuario_id', authUser.id)
        .order('nome_completo'),
      supabase.from('configuracoes_escola').select('*').limit(1).maybeSingle(),
      supabase.from('termos_versoes').select('id, tipo').eq('ativo', true),
      supabase.from('avisos').select('id').order('criado_em', { ascending: false }).limit(20),
    ]);

    const userData = (userRes.data as Usuario | null) ?? null;

    if (!userData || userData.ativo === false) {
      await supabase.auth.signOut();
      setUsuario(null);
      setAlunos([]);
      setAlunoSelecionadoId(null);
      setPrecisaOnboardingTermos(false);
      setPendenciasBadgeCount(0);
      setAdminConciliacaoBadgeCount(0);
      setTotalAvisosIds([]);
      setLoading(false);
      return;
    }

    type MatriculaJoin = { ativa?: boolean; turmas?: { nome?: string } | null };
    const alunosList: AlunoComMeta[] = (alunosRes.data ?? []).map((row) => {
      const mats = (row.matriculas_turma as unknown as MatriculaJoin[] | null) ?? [];
      const turmaAtiva = mats.find((m) => m.ativa)?.turmas?.nome;
      return {
        ...(row as AlunoComMeta),
        turma_principal: turmaAtiva ?? 'Turma regular',
      };
    });

    // Aluna maior de idade e a propria responsavel: recebe o acesso completo do responsavel.
    const perfilEfetivo = resolverPerfilEfetivo(userData.perfil, alunosList);
    setUsuario({ ...userData, perfil: perfilEfetivo });
    setAlunos(alunosList);
    setConfigEscola((configRes.data as ConfiguracoesEscola | null) ?? null);
    setTotalAvisosIds((avisosRes.data ?? []).map((a) => a.id));

    if (perfilEfetivo === 'admin') {
      const [mensAnalise, extrasAnalise] = await Promise.all([
        supabase.from('mensalidades').select('id').eq('status', 'em_analise'),
        supabase.from('cobrancas_extras').select('id').eq('status', 'em_analise'),
      ]);
      setAdminConciliacaoBadgeCount(
        (mensAnalise.data?.length ?? 0) + (extrasAnalise.data?.length ?? 0)
      );
    }

    if (alunosList.length > 0) {
      setAlunoSelecionadoId((atual) =>
        atual && alunosList.some((a) => a.id === atual) ? atual : alunosList[0].id
      );

      if (perfilEfetivo === 'aluno_responsavel') {
        const alunoIds = alunosList.map((a) => a.id);
        const [mensRes, extrasRes] = await Promise.all([
          supabase
            .from('mensalidades')
            .select('id')
            .in('aluno_id', alunoIds)
            .in('status', ['pendente', 'vencido']),
          supabase
            .from('cobrancas_extras')
            .select('id')
            .in('aluno_id', alunoIds)
            .in('status', ['pendente', 'vencido']),
        ]);
        setPendenciasBadgeCount((mensRes.data?.length ?? 0) + (extrasRes.data?.length ?? 0));
      } else {
        setPendenciasBadgeCount(0);
      }
    } else {
      setAlunoSelecionadoId(null);
      setPendenciasBadgeCount(0);
    }

    if (
      perfilEfetivo === 'aluno_responsavel' &&
      alunosList.length > 0 &&
      termosAtivosRes.data?.length
    ) {
      const termosAtivos = termosAtivosRes.data as Array<{ id: string; tipo: string }>;
      const versaoIds = termosAtivos.map((t) => t.id);
      const alunoIds = alunosList.map((a) => a.id);

      const { data: aceites } = await supabase
        .from('termos_aceite')
        .select('aluno_id, usuario_id, termo_versao_id, aceito, aceito_em')
        .in('aluno_id', alunoIds)
        .eq('usuario_id', userData.id)
        .in('termo_versao_id', versaoIds)
        .order('aceito_em', { ascending: false });

      // Cada pessoa com acesso (ex.: aluna 18+ e responsavel) assina os proprios termos.
      const pendente = alunoIds.some((alunoId) =>
        termosAtivos.some((termo) => {
          const registroMaisRecente = (aceites ?? []).find(
            (ac) => ac.aluno_id === alunoId && ac.termo_versao_id === termo.id
          );
          if (!registroMaisRecente) return true;
          if (termo.tipo === 'regulamento_interno') {
            return registroMaisRecente.aceito !== true;
          }
          return false;
        })
      );
      setPrecisaOnboardingTermos(pendente);
    } else {
      setPrecisaOnboardingTermos(false);
    }

    setLoading(false);
  }

  useEffect(() => {
    recarregarContexto();
    if (!isSupabaseConfigured) return;
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      recarregarContexto();
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  function alternarPerfilPreview(perfil: PerfilPreview) {
    setPerfilPreview(perfil);
    recarregarContexto(perfil);
  }

  function marcarAvisoComoLido(avisoId: string) {
    setAvisosLidosIds((prev) => {
      if (prev.includes(avisoId)) return prev;
      const atualizado = [...prev, avisoId];
      AsyncStorage.setItem(STORAGE_AVISOS_LIDOS, JSON.stringify(atualizado)).catch(() => {});
      return atualizado;
    });
  }

  function montarDescontoLabel(
    tipoPlano: TipoPlanoAluno,
    tipoDesconto: TipoDesconto | null,
    valorDesconto: number | null
  ): string | undefined {
    if (tipoPlano === 'bolsista_100') return 'Bolsa 100%';
    if (tipoPlano === 'bolsista_parcial' && valorDesconto && valorDesconto > 0) {
      return tipoDesconto === 'percentual'
        ? `Bolsa ${valorDesconto}%`
        : `Desc. ${formatarMoedaBRL(valorDesconto)}`;
    }
    return undefined;
  }

  function criarTurmaAdmin(params: {
    nome: string;
    horario: string;
    sala: string;
    valorMensalidade: number;
  }) {
    const nova: AdminTurmaResumo = {
      id: gerarId('turma'),
      nome: params.nome.trim(),
      horario: params.horario.trim(),
      sala: params.sala.trim() || 'Sala Principal',
      valorMensalidade: Math.max(0, Number(params.valorMensalidade.toFixed(2))),
      alunas: [],
    };
    setTurmasAdmin((prev) => [...prev, nova]);
  }

  function atualizarTurmaAdmin(
    turmaId: string,
    params: { nome: string; horario: string; sala: string; valorMensalidade: number }
  ) {
    const valorNovo = Math.max(0, Number(params.valorMensalidade.toFixed(2)));
    setTurmasAdmin((prev) =>
      prev.map((t) => {
        if (t.id !== turmaId) return t;
        return {
          ...t,
          nome: params.nome.trim(),
          horario: params.horario.trim(),
          sala: params.sala.trim() || 'Sala Principal',
          valorMensalidade: valorNovo,
          alunas: t.alunas.map((a) => {
            const valorCalc = calcularValorMensalidade({
              tipoPlano: a.tipoPlano,
              valorBase: valorNovo,
              tipoDesconto: a.tipoDesconto ?? null,
              valorDesconto: a.valorDesconto ?? null,
            });
            return {
              ...a,
              valorMesAtual: a.statusMesAtual === 'pago' ? a.valorMesAtual : valorCalc,
            };
          }),
        };
      })
    );
  }

  function cadastrarAlunaEmTurma(params: {
    nome: string;
    turmaId: string | null;
    responsavelNome: string;
    telefoneWhatsapp: string;
    tipoPlano: TipoPlanoAluno;
    tipoDesconto: TipoDesconto | null;
    valorDesconto: number | null;
  }): { valorFinal: number; turmaNome: string } {
    const turma = params.turmaId
      ? turmasAdmin.find((t) => t.id === params.turmaId) ?? null
      : null;
    const valorBase = turma?.valorMensalidade ?? 0;
    const valorFinal = calcularValorMensalidade({
      tipoPlano: params.tipoPlano,
      valorBase,
      tipoDesconto: params.tipoDesconto,
      valorDesconto: params.valorDesconto,
    });

    const cores = ['#8A1538', '#0F766E', '#B45309', '#6D28D9', '#0369A1', '#BE185D'];
    const novaAluna: AdminTurmaAlunaStatus = {
      id: gerarId('aluno'),
      nome: params.nome.trim(),
      fotoUrl: null,
      corAvatar: cores[Math.floor(Math.random() * cores.length)],
      statusAluno: 'ativo',
      autorizacaoImagem: true,
      tipoPlano: params.tipoPlano,
      tipoDesconto: params.tipoDesconto,
      valorDesconto: params.valorDesconto,
      descontoLabel: montarDescontoLabel(
        params.tipoPlano,
        params.tipoDesconto,
        params.valorDesconto
      ),
      statusMesAtual: params.tipoPlano === 'bolsista_100' ? 'isento' : 'pendente',
      valorMesAtual: valorFinal,
      vencimentoMesAtual: obterDataLocalIso(),
      responsavelNome: params.responsavelNome.trim() || params.nome.trim(),
      telefoneWhatsapp: params.telefoneWhatsapp.trim() || null,
    };

    if (turma) {
      setTurmasAdmin((prev) =>
        prev.map((t) => (t.id === turma.id ? { ...t, alunas: [...t.alunas, novaAluna] } : t))
      );
      return { valorFinal, turmaNome: turma.nome };
    }

    setAlunasSemTurma((prev) => [...prev, novaAluna]);
    return { valorFinal: 0, turmaNome: 'Sem turma' };
  }

  function vincularAlunaExistenteATurma(params: {
    alunoId: string;
    turmaDestinoId: string;
    transferirDaTurmaAtual: boolean;
    tipoPlano: TipoPlanoAluno;
    tipoDesconto: TipoDesconto | null;
    valorDesconto: number | null;
  }): { alunoNome: string; turmaNome: string; valorFinal: number } | null {
    const turmaDestino = turmasAdmin.find((t) => t.id === params.turmaDestinoId);
    if (!turmaDestino) return null;

    let origemAluna: AdminTurmaAlunaStatus | null =
      alunasSemTurma.find((a) => a.id === params.alunoId) ?? null;

    if (!origemAluna) {
      for (const t of turmasAdmin) {
        const achou = t.alunas.find((a) => a.id === params.alunoId);
        if (achou) {
          origemAluna = achou;
          break;
        }
      }
    }
    if (!origemAluna) return null;

    const valorFinal = calcularValorMensalidade({
      tipoPlano: params.tipoPlano,
      valorBase: turmaDestino.valorMensalidade,
      tipoDesconto: params.tipoDesconto,
      valorDesconto: params.valorDesconto,
    });

    const vinculada: AdminTurmaAlunaStatus = {
      ...origemAluna,
      tipoPlano: params.tipoPlano,
      tipoDesconto: params.tipoDesconto,
      valorDesconto: params.valorDesconto,
      descontoLabel: montarDescontoLabel(
        params.tipoPlano,
        params.tipoDesconto,
        params.valorDesconto
      ),
      statusMesAtual:
        params.tipoPlano === 'bolsista_100'
          ? 'isento'
          : origemAluna.statusMesAtual === 'isento'
            ? 'pendente'
            : origemAluna.statusMesAtual,
      valorMesAtual: valorFinal,
    };

    // Remove da lista de sem turma se estava la
    setAlunasSemTurma((prev) => prev.filter((a) => a.id !== params.alunoId));

    setTurmasAdmin((prev) =>
      prev.map((t) => {
        if (t.id === turmaDestino.id) {
          const semDup = t.alunas.filter((a) => a.id !== params.alunoId);
          return { ...t, alunas: [...semDup, vinculada] };
        }
        if (params.transferirDaTurmaAtual) {
          return { ...t, alunas: t.alunas.filter((a) => a.id !== params.alunoId) };
        }
        return t;
      })
    );

    if (isSupabaseConfigured) {
      supabase
        .from('matriculas_turma')
        .upsert(
          { aluno_id: params.alunoId, turma_id: params.turmaDestinoId, ativa: true },
          { onConflict: 'aluno_id,turma_id' }
        )
        .then(() => {});
    }

    return { alunoNome: vinculada.nome, turmaNome: turmaDestino.nome, valorFinal };
  }

  function atualizarPlanoETurmaAluna(params: {
    alunoId: string;
    novaTurmaId: string;
    tipoPlano: TipoPlanoAluno;
    tipoDesconto: TipoDesconto | null;
    valorDesconto: number | null;
  }): { valorFinal: number; turmaNome: string } | null {
    let alunaEncontrada: AdminTurmaAlunaStatus | null =
      alunasSemTurma.find((a) => a.id === params.alunoId) ?? null;
    if (!alunaEncontrada) {
      for (const t of turmasAdmin) {
        const a = t.alunas.find((al) => al.id === params.alunoId);
        if (a) {
          alunaEncontrada = a;
          break;
        }
      }
    }
    const turmaDestino =
      params.novaTurmaId === 'sem_turma'
        ? null
        : turmasAdmin.find((t) => t.id === params.novaTurmaId) ?? null;
    if (!alunaEncontrada) return null;

    const valorFinal = turmaDestino
      ? calcularValorMensalidade({
          tipoPlano: params.tipoPlano,
          valorBase: turmaDestino.valorMensalidade,
          tipoDesconto: params.tipoDesconto,
          valorDesconto: params.valorDesconto,
        })
      : 0;

    const atualizada: AdminTurmaAlunaStatus = {
      ...alunaEncontrada,
      tipoPlano: params.tipoPlano,
      tipoDesconto: params.tipoDesconto,
      valorDesconto: params.valorDesconto,
      descontoLabel: montarDescontoLabel(
        params.tipoPlano,
        params.tipoDesconto,
        params.valorDesconto
      ),
      statusMesAtual:
        params.tipoPlano === 'bolsista_100'
          ? 'isento'
          : alunaEncontrada.statusMesAtual === 'isento'
            ? 'pendente'
            : alunaEncontrada.statusMesAtual,
      valorMesAtual: valorFinal,
    };

    if (turmaDestino) {
      setAlunasSemTurma((prev) => prev.filter((a) => a.id !== params.alunoId));
      setTurmasAdmin((prev) =>
        prev.map((t) => {
          const semAluna = t.alunas.filter((a) => a.id !== params.alunoId);
          if (t.id === turmaDestino.id) {
            return { ...t, alunas: [...semAluna, atualizada] };
          }
          return { ...t, alunas: semAluna };
        })
      );
    } else {
      setTurmasAdmin((prev) =>
        prev.map((t) => ({ ...t, alunas: t.alunas.filter((a) => a.id !== params.alunoId) }))
      );
      setAlunasSemTurma((prev) => [...prev.filter((a) => a.id !== params.alunoId), atualizada]);
    }

    return { valorFinal, turmaNome: turmaDestino?.nome ?? 'Sem turma' };
  }

  function atualizarCadastroAluna(params: {
    alunoId: string;
    nome: string;
    responsavelNome: string;
    telefoneWhatsapp: string;
    statusAluno: 'ativo' | 'inativo';
    autorizacaoImagem: boolean;
    novaTurmaId: string;
    tipoPlano: TipoPlanoAluno;
    tipoDesconto: TipoDesconto | null;
    valorDesconto: number | null;
    medidaAlturaCm: number | null;
    medidaBustoCm: number | null;
    medidaCinturaCm: number | null;
    medidaQuadrilCm: number | null;
    tamanhoCollant: string | null;
    numeracaoSapatilha: string | null;
  }): { valorFinal: number; turmaNome: string } | null {
    let alunaEncontrada: AdminTurmaAlunaStatus | null =
      alunasSemTurma.find((a) => a.id === params.alunoId) ?? null;
    if (!alunaEncontrada) {
      for (const t of turmasAdmin) {
        const a = t.alunas.find((al) => al.id === params.alunoId);
        if (a) {
          alunaEncontrada = a;
          break;
        }
      }
    }
    const turmaDestino =
      params.novaTurmaId === 'sem_turma'
        ? null
        : turmasAdmin.find((t) => t.id === params.novaTurmaId) ?? null;
    if (!alunaEncontrada) return null;

    const valorFinal = turmaDestino
      ? calcularValorMensalidade({
          tipoPlano: params.tipoPlano,
          valorBase: turmaDestino.valorMensalidade,
          tipoDesconto: params.tipoDesconto,
          valorDesconto: params.valorDesconto,
        })
      : 0;

    const atualizada: AdminTurmaAlunaStatus = {
      ...alunaEncontrada,
      nome: params.nome.trim() || alunaEncontrada.nome,
      responsavelNome: params.responsavelNome.trim() || alunaEncontrada.responsavelNome,
      telefoneWhatsapp: params.telefoneWhatsapp.trim() || null,
      statusAluno: params.statusAluno,
      autorizacaoImagem: params.autorizacaoImagem,
      tipoPlano: params.tipoPlano,
      tipoDesconto: params.tipoDesconto,
      valorDesconto: params.valorDesconto,
      descontoLabel: montarDescontoLabel(
        params.tipoPlano,
        params.tipoDesconto,
        params.valorDesconto
      ),
      statusMesAtual:
        params.tipoPlano === 'bolsista_100'
          ? 'isento'
          : alunaEncontrada.statusMesAtual === 'isento'
            ? 'pendente'
            : alunaEncontrada.statusMesAtual,
      valorMesAtual: valorFinal,
      medidaAlturaCm: params.medidaAlturaCm,
      medidaBustoCm: params.medidaBustoCm,
      medidaCinturaCm: params.medidaCinturaCm,
      medidaQuadrilCm: params.medidaQuadrilCm,
      tamanhoCollant: params.tamanhoCollant,
      numeracaoSapatilha: params.numeracaoSapatilha,
    };

    if (turmaDestino) {
      setAlunasSemTurma((prev) => prev.filter((a) => a.id !== params.alunoId));
      setTurmasAdmin((prev) =>
        prev.map((t) => {
          const semAluna = t.alunas.filter((a) => a.id !== params.alunoId);
          if (t.id === turmaDestino.id) {
            return { ...t, alunas: [...semAluna, atualizada] };
          }
          return { ...t, alunas: semAluna };
        })
      );
    } else {
      setTurmasAdmin((prev) =>
        prev.map((t) => ({ ...t, alunas: t.alunas.filter((a) => a.id !== params.alunoId) }))
      );
      setAlunasSemTurma((prev) => [...prev.filter((a) => a.id !== params.alunoId), atualizada]);
    }

    if (isSupabaseConfigured) {
      supabase
        .from('alunos')
        .update({
          nome_completo: atualizada.nome,
          status: params.statusAluno,
          autorizacao_imagem_ativa: params.autorizacaoImagem,
          tipo_plano: params.tipoPlano,
          tipo_desconto: params.tipoDesconto,
          valor_desconto: params.valorDesconto,
          medida_altura_cm: params.medidaAlturaCm,
          medida_busto_cm: params.medidaBustoCm,
          medida_cintura_cm: params.medidaCinturaCm,
          medida_quadril_cm: params.medidaQuadrilCm,
          tamanho_collant: params.tamanhoCollant,
          numeracao_sapatilha: params.numeracaoSapatilha,
        })
        .eq('id', params.alunoId)
        .then(() => {});
    }

    return { valorFinal, turmaNome: turmaDestino?.nome ?? 'Sem turma' };
  }

  function criarAlbumAdmin(params: {
    ano: number;
    tituloEvento: string;
    fotos: Array<{ uri: string; legenda?: string }>;
  }) {
    const cores = ['#8A1538', '#BE185D', '#0F766E', '#9A5B13', '#6D28D9'];
    const novoAlbum: AlbumComFotos = {
      id: gerarId('alb'),
      ano: params.ano,
      tituloEvento: params.tituloEvento.trim(),
      publicado: true,
      criadoEm: new Date().toISOString(),
      fotos: params.fotos.map((f, idx) => ({
        id: gerarId('foto'),
        urlOriginal: f.uri,
        urlThumbnail: f.uri,
        legenda: f.legenda?.trim() || `${params.tituloEvento.trim()} — Foto ${idx + 1}`,
        corFundo: cores[idx % cores.length],
        criadoEm: new Date().toISOString(),
      })),
    };
    setAlbunsEscola((prev) => [novoAlbum, ...prev]);

    if (isSupabaseConfigured) {
      supabase
        .from('albuns')
        .insert({ ano: params.ano, titulo_evento: params.tituloEvento.trim(), publicado: true })
        .then(() => {});
    }
  }

  function adicionarFotosAlbumAdmin(
    albumId: string,
    fotos: Array<{ uri: string; legenda?: string }>
  ) {
    const cores = ['#8A1538', '#BE185D', '#0F766E', '#9A5B13'];
    setAlbunsEscola((prev) =>
      prev.map((alb) => {
        if (alb.id !== albumId) return alb;
        const novas = fotos.map((f, idx) => ({
          id: gerarId('foto'),
          urlOriginal: f.uri,
          urlThumbnail: f.uri,
          legenda: f.legenda?.trim() || `${alb.tituloEvento} — Foto ${alb.fotos.length + idx + 1}`,
          corFundo: cores[idx % cores.length],
          criadoEm: new Date().toISOString(),
        }));
        return { ...alb, fotos: [...novas, ...alb.fotos] };
      })
    );
  }

  function atualizarFotoAluna(alunoId: string, fotoUri: string) {
    setTurmasAdmin((prev) =>
      prev.map((t) => ({
        ...t,
        alunas: t.alunas.map((a) => (a.id === alunoId ? { ...a, fotoUrl: fotoUri } : a)),
      }))
    );
    setAlunasSemTurma((prev) =>
      prev.map((a) => (a.id === alunoId ? { ...a, fotoUrl: fotoUri } : a))
    );
    setAlunos((prev) =>
      prev.map((a) => (a.id === alunoId ? { ...a, foto_url: fotoUri } : a))
    );

    if (isSupabaseConfigured) {
      supabase.from('alunos').update({ foto_url: fotoUri }).eq('id', alunoId).then(() => {});
    }
  }

  async function sair() {
    if (!isSupabaseConfigured) return;
    await supabase.auth.signOut();
  }

  const alunoSelecionado = alunos.find((a) => a.id === alunoSelecionadoId) ?? alunos[0] ?? null;
  const avisosNaoLidosCount = totalAvisosIds.filter((id) => !avisosLidosIds.includes(id)).length;

  return (
    <AppContext.Provider
      value={{
        loading,
        usuario,
        alunos,
        alunoSelecionado,
        setAlunoSelecionadoId,
        precisaOnboardingTermos,
        configEscola,
        pendenciasBadgeCount,
        adminConciliacaoBadgeCount,
        setAdminConciliacaoBadgeCount,
        chatNaoLidasBadgeCount,
        setChatNaoLidasBadgeCount,
        avisosLidosIds,
        avisosNaoLidosCount,
        marcarAvisoComoLido,
        alternarPerfilPreview,
        rifaAtiva,
        bilhetesRifa,
        solicitacoesRifa,
        solicitacoesRifaPendentesCount,
        criarNovaRifa,
        registrarVendaBilhete,
        cancelarVendaBilhete,
        solicitarMaisNumerosRifa,
        responderSolicitacaoRifa,
        acertosRifa,
        enviarAcertoRifa,
        responderAcertoRifa,
        albunsEscola,
        criarAlbumAdmin,
        adicionarFotosAlbumAdmin,
        atualizarFotoAluna,
        turmasAdmin,
        setTurmasAdmin,
        alunasSemTurma,
        criarTurmaAdmin,
        atualizarTurmaAdmin,
        cadastrarAlunaEmTurma,
        vincularAlunaExistenteATurma,
        atualizarPlanoETurmaAluna,
        atualizarCadastroAluna,
        recarregarContexto,
        sair,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp deve ser usado dentro de AppProvider');
  return ctx;
}
