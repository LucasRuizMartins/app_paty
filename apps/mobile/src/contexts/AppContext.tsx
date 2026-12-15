import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  resolverPerfilEfetivo,
  type AlunoParaRifa,
  type BilheteRifaItem,
  type ResumoRifaTurma,
  type ConfiguracoesEscola,
  type Usuario,
} from '@ballet/shared';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { gerarId } from '@/lib/ids';
import { useTurmasAdminState } from '@/contexts/useTurmasAdminState';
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
  PREVIEW_ALUNA_USER,
  PREVIEW_AVISOS,
  PREVIEW_CHAT_SALAS,
  PREVIEW_CONFIG,
  PREVIEW_EXTRAS,
  PREVIEW_MENSALIDADES,
  PREVIEW_USUARIO,
  type AdminTurmaAlunaStatus,
  type AdminTurmaResumo,
  type AlbumComFotos,
  type AlunoComMeta,
} from '@/lib/previewData';

const STORAGE_AVISOS_LIDOS = '@ballet/avisos_lidos_v1';

export type { AcertoRifaEstado, CampanhaRifaEstado, SolicitacaoExtraRifa };

export type PerfilPreview = 'admin' | 'aluno_responsavel' | 'aluna';


type AcoesTurmasAdmin = Pick<
  ReturnType<typeof useTurmasAdminState>,
  | 'carregarTurmasAdmin'
  | 'criarTurmaAdmin'
  | 'atualizarTurmaAdmin'
  | 'cadastrarAlunaEmTurma'
  | 'vincularAlunaExistenteATurma'
  | 'atualizarCadastroAluna'
>;

interface AppContextValue extends AcoesTurmasAdmin {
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
  /** false quando ainda nao ha campanha cadastrada (modo conectado). */
  temRifaAtiva: boolean;
  bilhetesRifa: BilheteRifaItem[];
  resumoRifaPorTurma: ResumoRifaTurma[];
  solicitacoesRifa: SolicitacaoExtraRifa[];
  solicitacoesRifaPendentesCount: number;
  criarNovaRifa: (params: {
    nome: string;
    premio: string;
    valorBilhete: number;
    dataSorteio: string;
    numerosPorAluno: number;
  }) => Promise<{ ok: true } | { ok: false; erro: string }>;
  registrarVendaBilhete: (
    bilheteId: string,
    compradorNome: string,
    compradorContato: string
  ) => Promise<{ ok: true } | { ok: false; erro: string }>;
  cancelarVendaBilhete: (bilheteId: string) => Promise<{ ok: true } | { ok: false; erro: string }>;
  solicitarMaisNumerosRifa: (
    aluno: AlunoParaRifa,
    quantidade: number
  ) => Promise<{ ok: boolean; mensagem: string }>;
  responderSolicitacaoRifa: (solicitacaoId: string, aprovar: boolean) => Promise<string>;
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
  alunasSemTurma: AdminTurmaAlunaStatus[];
  recarregarContexto: () => Promise<void>;
  sair: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [perfilPreview, setPerfilPreview] = useState<PerfilPreview>('admin');
  const {
    turmasAdmin,
    alunasSemTurma,
    carregarTurmasAdmin,
    criarTurmaAdmin,
    atualizarTurmaAdmin,
    cadastrarAlunaEmTurma,
    vincularAlunaExistenteATurma,
    atualizarCadastroAluna,
    atualizarFotoLocal,
  } = useTurmasAdminState();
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
    temRifaAtiva,
    bilhetesRifa,
    resumoRifaPorTurma,
    solicitacoesRifa,
    solicitacoesRifaPendentesCount,
    acertosRifa,
    carregarRifa,
    limparRifa,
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
      limparRifa();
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
      limparRifa();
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

    // Rifa: campanha mais recente e o que este usuario pode ver dela (RLS).
    carregarRifa().then((r) => {
      if (!r.ok) console.warn('Falha ao carregar a rifa:', r.erro);
    });

    if (perfilEfetivo === 'admin') {
      carregarTurmasAdmin();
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
    atualizarFotoLocal(alunoId, fotoUri);
    setAlunos((prev) => prev.map((a) => (a.id === alunoId ? { ...a, foto_url: fotoUri } : a)));

    if (isSupabaseConfigured) {
      supabase.from('alunos').update({ foto_url: fotoUri }).eq('id', alunoId).then(({ error }) => {
        if (error) console.warn('Falha ao gravar a foto da aluna:', error.message);
      });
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
        temRifaAtiva,
        bilhetesRifa,
        resumoRifaPorTurma,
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
        carregarTurmasAdmin,
        alunasSemTurma,
        criarTurmaAdmin,
        atualizarTurmaAdmin,
        cadastrarAlunaEmTurma,
        vincularAlunaExistenteATurma,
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
