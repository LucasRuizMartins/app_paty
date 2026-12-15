import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  calcularValorMensalidade,
  distribuirRifaOrdemAlfabetica,
  formatarMoedaBRL,
  gerarNumerosExtrasAprovados,
  type AlunoParaRifa,
  type BilheteRifaItem,
  type ConfiguracoesEscola,
  type TipoDesconto,
  type TipoPlanoAluno,
  type Usuario,
} from '@ballet/shared';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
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

export type PerfilPreview = 'admin' | 'aluno_responsavel' | 'aluna';

export interface CampanhaRifaEstado {
  id: string;
  nome: string;
  premio: string;
  valorBilhete: number;
  dataSorteio: string;
  numerosPorAlunoInicial: number;
  numeroInicial: number;
  numeroFinal: number;
  status: 'ativa' | 'encerrada' | 'sorteada';
}

export interface SolicitacaoExtraRifa {
  id: string;
  rifaId: string;
  alunoId: string;
  alunoNome: string;
  turmaNome: string;
  quantidadeSolicitada: number;
  status: 'pendente' | 'aprovada' | 'recusada';
  solicitadoEm: string;
  faixaGerada?: string;
}

export interface AcertoRifaEstado {
  id: string;
  rifaId: string;
  alunoId: string;
  alunoNome: string;
  turmaNome: string;
  quantidadeBilhetes: number;
  valorTotal: number;
  status: 'em_analise' | 'confirmado' | 'rejeitado';
  comprovanteNome: string;
  enviadoEm: string;
  motivoRejeicao?: string | null;
}

function criarRifaInicialPreview(): {
  campanha: CampanhaRifaEstado;
  bilhetes: BilheteRifaItem[];
  solicitacoes: SolicitacaoExtraRifa[];
} {
  const alunosAtivos: AlunoParaRifa[] = PREVIEW_TURMAS_RESUMO.flatMap((t) =>
    t.alunas.map((a) => ({ id: a.id, nome: a.nome, turma: t.nome }))
  );

  const dist = distribuirRifaOrdemAlfabetica({
    rifaId: 'rifa-2026-inverno',
    alunosAtivos,
    numerosPorAluno: 10,
    numeroInicial: 1,
  });

  const compradoresExemplo = [
    ['Tia Cláudia', '(11) 99123-4401'],
    ['Vó Helena', '(11) 99234-5502'],
    ['Carlos Eduardo', '(11) 99345-6603'],
    ['Fernanda Costa', '(11) 99456-7704'],
    ['Roberto Silva', '(11) 99567-8805'],
    ['Patrícia Lima', '(11) 99678-9906'],
    ['Marcos Paulo', '(11) 99789-1007'],
    ['Juliana Alves', '(11) 99890-1108'],
    ['Sônia Maria', '(11) 99901-1209'],
    ['André Santos', '(11) 98112-1310'],
  ];

  const contagemPorAluno: Record<string, number> = {};
  const metaVendas: Record<string, number> = {
    'aluno-6': 10, // Alice Ferreira: 10/10 vendidos (solicitou +10)
    'aluno-1': 9, // Maria Clara: 9/10 vendidos (falta 1 para liberar solicitar mais)
    'aluno-2': 6,
    'aluno-10': 5,
    'aluno-11': 4,
    'aluno-4': 7,
    'aluno-12': 6,
    'aluno-3': 8,
    'aluno-14': 5,
  };

  const bilhetes = dist.bilhetes.map((b) => {
    const atual = contagemPorAluno[b.alunoId] ?? 0;
    const limite = metaVendas[b.alunoId] ?? 2;
    if (atual < limite) {
      contagemPorAluno[b.alunoId] = atual + 1;
      const [compNome, compTel] = compradoresExemplo[atual % compradoresExemplo.length];
      return {
        ...b,
        status: 'vendido' as const,
        compradorNome: compNome,
        compradorContato: compTel,
        vendidoEm: '2026-05-03T15:00:00Z',
      };
    }
    return b;
  });

  return {
    campanha: {
      id: 'rifa-2026-inverno',
      nome: 'Rifa Festival de Inverno 2026',
      premio: 'Cesta Gourmet Especial + Kit Ballet',
      valorBilhete: 10,
      dataSorteio: '2026-06-20',
      numerosPorAlunoInicial: 10,
      numeroInicial: dist.numeroInicial,
      numeroFinal: dist.numeroFinal,
      status: 'ativa',
    },
    bilhetes,
    solicitacoes: [
      {
        id: 'sol-inicial-1',
        rifaId: 'rifa-2026-inverno',
        alunoId: 'aluno-6',
        alunoNome: 'Alice Ferreira',
        turmaNome: 'Ballet Infantil I',
        quantidadeSolicitada: 10,
        status: 'pendente',
        solicitadoEm: '2026-05-04T11:30:00Z',
      },
    ],
  };
}

const RIFA_INICIAL = criarRifaInicialPreview();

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
  }) => void;
  responderAcertoRifa: (
    acertoId: string,
    aprovar: boolean,
    motivoRejeicao?: string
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

  const [rifaAtiva, setRifaAtiva] = useState<CampanhaRifaEstado>(RIFA_INICIAL.campanha);
  const [bilhetesRifa, setBilhetesRifa] = useState<BilheteRifaItem[]>(RIFA_INICIAL.bilhetes);
  const [solicitacoesRifa, setSolicitacoesRifa] = useState<SolicitacaoExtraRifa[]>(
    RIFA_INICIAL.solicitacoes
  );
  const [acertosRifa, setAcertosRifa] = useState<AcertoRifaEstado[]>([
    {
      id: 'acerto-inicial-1',
      rifaId: RIFA_INICIAL.campanha.id,
      alunoId: 'aluno-6',
      alunoNome: 'Alice Ferreira',
      turmaNome: 'Ballet Infantil I',
      quantidadeBilhetes: 10,
      valorTotal: 100,
      status: 'em_analise',
      comprovanteNome: 'comprovante-rifa-alice.jpg',
      enviadoEm: '2026-05-04T11:32:00Z',
    },
  ]);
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
        .select('*, matriculas_turma(ativa, turmas(nome))')
        .eq('usuario_id', authUser.id)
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

    setUsuario(userData);
    setAlunos(alunosList);
    setConfigEscola((configRes.data as ConfiguracoesEscola | null) ?? null);
    setTotalAvisosIds((avisosRes.data ?? []).map((a) => a.id));

    if (userData.perfil === 'admin') {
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

      if (userData.perfil === 'aluno_responsavel') {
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
      userData.perfil === 'aluno_responsavel' &&
      alunosList.length > 0 &&
      termosAtivosRes.data?.length
    ) {
      const termosAtivos = termosAtivosRes.data as Array<{ id: string; tipo: string }>;
      const versaoIds = termosAtivos.map((t) => t.id);
      const alunoIds = alunosList.map((a) => a.id);

      const { data: aceites } = await supabase
        .from('termos_aceite')
        .select('aluno_id, termo_versao_id, aceito, aceito_em')
        .in('aluno_id', alunoIds)
        .in('termo_versao_id', versaoIds)
        .order('aceito_em', { ascending: false });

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

  function criarNovaRifa(params: {
    nome: string;
    premio: string;
    valorBilhete: number;
    dataSorteio: string;
    numerosPorAluno: number;
  }) {
    const rifaId = `rifa-${Date.now()}`;
    const alunosAtivos: AlunoParaRifa[] = turmasAdmin.flatMap((t) =>
      t.alunas.map((a) => ({ id: a.id, nome: a.nome, turma: t.nome }))
    );

    const dist = distribuirRifaOrdemAlfabetica({
      rifaId,
      alunosAtivos,
      numerosPorAluno: params.numerosPorAluno,
      numeroInicial: 1,
    });

    setRifaAtiva({
      id: rifaId,
      nome: params.nome,
      premio: params.premio,
      valorBilhete: params.valorBilhete,
      dataSorteio: params.dataSorteio,
      numerosPorAlunoInicial: params.numerosPorAluno,
      numeroInicial: dist.numeroInicial,
      numeroFinal: dist.numeroFinal,
      status: 'ativa',
    });
    setBilhetesRifa(dist.bilhetes);
    setSolicitacoesRifa([]);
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
      id: `turma-${Date.now()}`,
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
      id: `aluno-${Date.now()}`,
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
      vencimentoMesAtual: new Date().toISOString().slice(0, 10),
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

  function registrarVendaBilhete(
    bilheteId: string,
    compradorNome: string,
    compradorContato: string
  ) {
    setBilhetesRifa((prev) =>
      prev.map((b) =>
        b.id === bilheteId
          ? {
              ...b,
              status: 'vendido',
              compradorNome: compradorNome.trim(),
              compradorContato: compradorContato.trim(),
              vendidoEm: new Date().toISOString(),
            }
          : b
      )
    );
  }

  function cancelarVendaBilhete(bilheteId: string) {
    setBilhetesRifa((prev) =>
      prev.map((b) =>
        b.id === bilheteId
          ? {
              ...b,
              status: 'disponivel',
              compradorNome: null,
              compradorContato: null,
              vendidoEm: null,
            }
          : b
      )
    );
  }

  function solicitarMaisNumerosRifa(
    aluno: AlunoParaRifa,
    quantidade: number
  ): { ok: boolean; mensagem: string } {
    const meus = bilhetesRifa.filter((b) => b.alunoId === aluno.id);
    const disponiveis = meus.filter((b) => b.status === 'disponivel').length;

    if (meus.length === 0 || disponiveis > 0) {
      return {
        ok: false,
        mensagem: `Ainda restam ${disponiveis} número(s) disponível(is) para vender antes de solicitar novos.`,
      };
    }

    const jaTemPendente = solicitacoesRifa.some(
      (s) => s.alunoId === aluno.id && s.status === 'pendente'
    );
    if (jaTemPendente) {
      return {
        ok: false,
        mensagem: 'Você já possui uma solicitação pendente aguardando aprovação da Administradora.',
      };
    }

    const nova: SolicitacaoExtraRifa = {
      id: `sol-${Date.now()}`,
      rifaId: rifaAtiva.id,
      alunoId: aluno.id,
      alunoNome: aluno.nome,
      turmaNome: aluno.turma,
      quantidadeSolicitada: quantidade,
      status: 'pendente',
      solicitadoEm: new Date().toISOString(),
    };

    setSolicitacoesRifa((prev) => [nova, ...prev]);
    return {
      ok: true,
      mensagem: `Solicitação de +${quantidade} números enviada! A Administradora será notificada para aprovar.`,
    };
  }

  function responderSolicitacaoRifa(solicitacaoId: string, aprovar: boolean): string {
    const sol = solicitacoesRifa.find((s) => s.id === solicitacaoId);
    if (!sol || sol.status !== 'pendente') return 'Solicitação já respondida.';

    if (!aprovar) {
      setSolicitacoesRifa((prev) =>
        prev.map((s) => (s.id === solicitacaoId ? { ...s, status: 'recusada' } : s))
      );
      return `Solicitação de ${sol.alunoNome} recusada.`;
    }

    const extra = gerarNumerosExtrasAprovados({
      rifaId: rifaAtiva.id,
      numeroFinalAtual: rifaAtiva.numeroFinal,
      aluno: { id: sol.alunoId, nome: sol.alunoNome, turma: sol.turmaNome },
      quantidade: sol.quantidadeSolicitada,
    });

    setRifaAtiva((prev) => ({
      ...prev,
      numeroFinal: extra.novoNumeroFinal,
    }));
    setBilhetesRifa((prev) => [...prev, ...extra.novosBilhetes]);
    setSolicitacoesRifa((prev) =>
      prev.map((s) =>
        s.id === solicitacaoId
          ? {
              ...s,
              status: 'aprovada',
              faixaGerada: `#${extra.faixaInicio} a #${extra.faixaFim}`,
            }
          : s
      )
    );

    return `Aprovado! Gerados novos números #${extra.faixaInicio} a #${extra.faixaFim} para ${sol.alunoNome}. Total da rifa atualizado para ${extra.novoNumeroFinal} números.`;
  }

  function enviarAcertoRifa(params: {
    alunoId: string;
    alunoNome: string;
    turmaNome: string;
    quantidadeBilhetes: number;
    valorTotal: number;
    comprovanteNome: string;
  }) {
    const novo: AcertoRifaEstado = {
      id: `acerto-${Date.now()}`,
      rifaId: rifaAtiva.id,
      alunoId: params.alunoId,
      alunoNome: params.alunoNome,
      turmaNome: params.turmaNome,
      quantidadeBilhetes: params.quantidadeBilhetes,
      valorTotal: params.valorTotal,
      status: 'em_analise',
      comprovanteNome: params.comprovanteNome,
      enviadoEm: new Date().toISOString(),
    };
    setAcertosRifa((prev) => [novo, ...prev]);

    if (isSupabaseConfigured) {
      supabase
        .from('acertos_rifa')
        .insert({
          rifa_id: rifaAtiva.id,
          aluno_id: params.alunoId,
          quantidade_bilhetes: params.quantidadeBilhetes,
          valor_total: params.valorTotal,
          status: 'em_analise',
          comprovante_url: params.comprovanteNome,
        })
        .then(() => {});
    }
  }

  function responderAcertoRifa(
    acertoId: string,
    aprovar: boolean,
    motivoRejeicao?: string
  ): AcertoRifaEstado | null {
    const alvo = acertosRifa.find((a) => a.id === acertoId) ?? null;
    if (!alvo) return null;

    setAcertosRifa((prev) =>
      prev.map((a) =>
        a.id === acertoId
          ? {
              ...a,
              status: aprovar ? 'confirmado' : 'rejeitado',
              motivoRejeicao: aprovar ? null : (motivoRejeicao ?? 'Comprovante recusado'),
            }
          : a
      )
    );

    if (isSupabaseConfigured) {
      supabase
        .from('acertos_rifa')
        .update({
          status: aprovar ? 'confirmado' : 'rejeitado',
          validado_em: aprovar ? new Date().toISOString() : null,
          motivo_rejeicao: aprovar ? null : (motivoRejeicao ?? null),
        })
        .eq('id', acertoId)
        .then(() => {});
    }

    return alvo;
  }

  function criarAlbumAdmin(params: {
    ano: number;
    tituloEvento: string;
    fotos: Array<{ uri: string; legenda?: string }>;
  }) {
    const cores = ['#8A1538', '#BE185D', '#0F766E', '#9A5B13', '#6D28D9'];
    const novoAlbum: AlbumComFotos = {
      id: `alb-${Date.now()}`,
      ano: params.ano,
      tituloEvento: params.tituloEvento.trim(),
      publicado: true,
      criadoEm: new Date().toISOString(),
      fotos: params.fotos.map((f, idx) => ({
        id: `foto-${Date.now()}-${idx}`,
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
          id: `foto-${Date.now()}-${idx}`,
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
  const solicitacoesRifaPendentesCount = solicitacoesRifa.filter(
    (s) => s.status === 'pendente'
  ).length;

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
