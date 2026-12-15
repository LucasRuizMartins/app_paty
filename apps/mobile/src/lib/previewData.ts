import type {
  Aluno,
  Aviso,
  ConfiguracoesEscola,
  EventoCalendario,
  GradeHoraria,
  StatusCobranca,
  Usuario,
} from '@ballet/shared';

export type AlunoComMeta = Aluno & {
  foto_url?: string | null;
  turma_principal?: string;
  responsavel_nome?: string;
  responsavel_whatsapp?: string | null;
};

export type AvisoComCategoria = Aviso & {
  categoria?: 'Festival' | 'Feriado' | 'Comunicado' | 'Financeiro';
};

export interface AdminConciliacaoItem {
  id: string;
  origem: 'mensalidades' | 'cobrancas_extras';
  alunoNome: string;
  turma: string;
  descricao: string;
  valor: number;
  vencimento: string;
  enviadoEm: string;
  comprovanteUrl: string | null;
}

export interface AdminInadimplenciaItem {
  id: string;
  origem: 'mensalidades' | 'cobrancas_extras';
  alunoNome: string;
  alunoStatus: 'ativo' | 'inativo';
  responsavelNome: string;
  telefoneWhatsapp: string | null;
  descricao: string;
  valor: number;
  vencimento: string;
}

export interface AdminDespesaItem {
  id: string;
  categoria: string;
  descricao: string;
  valor: number;
  data: string;
}

export interface AdminTurmaAlunaStatus {
  id: string;
  nome: string;
  fotoUrl: string | null;
  corAvatar: string;
  statusAluno?: 'ativo' | 'inativo';
  autorizacaoImagem?: boolean;
  tipoPlano: 'pagante' | 'bolsista_100' | 'bolsista_parcial';
  tipoDesconto?: 'fixo' | 'percentual' | null;
  valorDesconto?: number | null;
  descontoLabel?: string;
  statusMesAtual: 'pago' | 'pendente' | 'vencido' | 'em_analise' | 'isento';
  valorMesAtual: number;
  vencimentoMesAtual?: string;
  responsavelNome: string;
  telefoneWhatsapp: string | null;
  medidaAlturaCm?: number | null;
  medidaBustoCm?: number | null;
  medidaCinturaCm?: number | null;
  medidaQuadrilCm?: number | null;
  tamanhoCollant?: string | null;
  numeracaoSapatilha?: string | null;
  medidasAtualizadasEm?: string | null;
  /** AAAA-MM-DD */
  dataNascimento?: string;
}

export interface AdminTurmaResumo {
  id: string;
  nome: string;
  horario: string;
  sala: string;
  valorMensalidade: number;
  alunas: AdminTurmaAlunaStatus[];
}

export const PREVIEW_TURMAS_RESUMO: AdminTurmaResumo[] = [
  {
    id: 't2',
    nome: 'Baby Class',
    horario: 'Seg e Qua • 16:00 às 16:45',
    sala: 'Sala Rosa',
    valorMensalidade: 50,
    alunas: [
      {
        id: 'aluno-2',
        nome: 'Sofia',
        fotoUrl: null,
        corAvatar: '#BE185D',
        tipoPlano: 'bolsista_parcial',
        tipoDesconto: 'fixo',
        valorDesconto: 20,
        descontoLabel: 'Desc. R$ 20,00',
        statusMesAtual: 'vencido',
        valorMesAtual: 30,
        vencimentoMesAtual: '2026-05-10',
        responsavelNome: 'Ana Paula',
        telefoneWhatsapp: '11999998888',
      },
      {
        id: 'aluno-10',
        nome: 'Cecília Dias',
        fotoUrl: null,
        corAvatar: '#0369A1',
        tipoPlano: 'pagante',
        statusMesAtual: 'pago',
        valorMesAtual: 50,
        vencimentoMesAtual: '2026-05-10',
        responsavelNome: 'Mariana Dias',
        telefoneWhatsapp: '11977771111',
      },
      {
        id: 'aluno-11',
        nome: 'Isis Carvalho',
        fotoUrl: null,
        corAvatar: '#6D28D9',
        tipoPlano: 'pagante',
        statusMesAtual: 'pago',
        valorMesAtual: 50,
        vencimentoMesAtual: '2026-05-10',
        responsavelNome: 'Luciana Carvalho',
        telefoneWhatsapp: '11977772222',
      },
    ],
  },
  {
    id: 't1',
    nome: 'Ballet Infantil I',
    horario: 'Ter e Qui • 17:00 às 18:00',
    sala: 'Sala Principal',
    valorMensalidade: 100,
    alunas: [
      {
        id: 'aluno-1',
        nome: 'Maria Clara',
        fotoUrl: null,
        corAvatar: '#8A1538',
        tipoPlano: 'pagante',
        statusMesAtual: 'pendente',
        valorMesAtual: 100,
        vencimentoMesAtual: '2026-05-10',
        responsavelNome: 'Ana Paula',
        telefoneWhatsapp: '11999998888',
      },
      {
        id: 'aluno-6',
        nome: 'Alice Ferreira',
        fotoUrl: null,
        corAvatar: '#9D174D',
        tipoPlano: 'pagante',
        statusMesAtual: 'pago',
        valorMesAtual: 100,
        vencimentoMesAtual: '2026-05-10',
        responsavelNome: 'Juliana Ferreira',
        telefoneWhatsapp: '11988881111',
      },
      {
        id: 'aluno-7',
        nome: 'Beatriz Nogueira',
        fotoUrl: null,
        corAvatar: '#B45309',
        tipoPlano: 'bolsista_100',
        descontoLabel: 'Bolsa 100%',
        statusMesAtual: 'isento',
        valorMesAtual: 0,
        responsavelNome: 'Camila Nogueira',
        telefoneWhatsapp: '11988882222',
      },
      {
        id: 'aluno-8',
        nome: 'Clara Mendes',
        fotoUrl: null,
        corAvatar: '#0F766E',
        tipoPlano: 'bolsista_parcial',
        tipoDesconto: 'fixo',
        valorDesconto: 30,
        descontoLabel: 'Desc. R$ 30,00',
        statusMesAtual: 'pago',
        valorMesAtual: 70,
        vencimentoMesAtual: '2026-05-10',
        responsavelNome: 'Fernanda Mendes',
        telefoneWhatsapp: '11988883333',
      },
      {
        id: 'aluno-9',
        nome: 'Manuela Rocha',
        fotoUrl: null,
        corAvatar: '#7C2D12',
        tipoPlano: 'pagante',
        statusMesAtual: 'vencido',
        valorMesAtual: 100,
        vencimentoMesAtual: '2026-05-05',
        responsavelNome: 'Patrícia Rocha',
        telefoneWhatsapp: '11988884444',
      },
    ],
  },
  {
    id: 't3',
    nome: 'Jazz Intermediário',
    horario: 'Ter e Qui • 18:30 às 19:30',
    sala: 'Sala Principal',
    valorMensalidade: 120,
    alunas: [
      {
        id: 'aluno-4',
        nome: 'Laura Beatriz',
        fotoUrl: null,
        corAvatar: '#8A1538',
        tipoPlano: 'bolsista_100',
        descontoLabel: 'Bolsa 100%',
        statusMesAtual: 'isento',
        valorMesAtual: 0,
        responsavelNome: 'Carla Beatriz',
        telefoneWhatsapp: '11966665555',
      },
      {
        id: 'aluno-12',
        nome: 'Giovanna Lima',
        fotoUrl: null,
        corAvatar: '#0F766E',
        tipoPlano: 'pagante',
        statusMesAtual: 'pago',
        valorMesAtual: 120,
        vencimentoMesAtual: '2026-05-10',
        responsavelNome: 'Roberta Lima',
        telefoneWhatsapp: '11966661111',
      },
      {
        id: 'aluno-13',
        nome: 'Lívia Gomes',
        fotoUrl: null,
        corAvatar: '#B45309',
        tipoPlano: 'pagante',
        statusMesAtual: 'em_analise',
        valorMesAtual: 120,
        vencimentoMesAtual: '2026-05-10',
        responsavelNome: 'Sandra Gomes',
        telefoneWhatsapp: '11966662222',
      },
    ],
  },
  {
    id: 't4',
    nome: 'Ballet Adulto',
    horario: 'Seg e Qua • 19:30 às 20:45',
    sala: 'Sala Principal',
    valorMensalidade: 140,
    alunas: [
      {
        id: 'aluno-3',
        nome: 'Helena Martins',
        fotoUrl: null,
        corAvatar: '#881337',
        tipoPlano: 'pagante',
        statusMesAtual: 'em_analise',
        valorMesAtual: 140,
        vencimentoMesAtual: '2026-05-05',
        responsavelNome: 'Helena Martins',
        telefoneWhatsapp: '11977776666',
      },
      {
        id: 'aluno-14',
        nome: 'Camila Andrade',
        fotoUrl: null,
        corAvatar: '#1D4ED8',
        tipoPlano: 'pagante',
        statusMesAtual: 'pago',
        valorMesAtual: 140,
        vencimentoMesAtual: '2026-05-05',
        responsavelNome: 'Camila Andrade',
        telefoneWhatsapp: '11977773333',
      },
    ],
  },
];

export const PREVIEW_ALUNAS_SEM_TURMA: AdminTurmaAlunaStatus[] = [
  {
    id: 'aluno-sem-1',
    nome: 'Isabela Oliveira',
    fotoUrl: null,
    corAvatar: '#9333EA',
    statusAluno: 'ativo',
    autorizacaoImagem: true,
    tipoPlano: 'pagante',
    statusMesAtual: 'pendente',
    valorMesAtual: 0,
    responsavelNome: 'Cristina Oliveira',
    telefoneWhatsapp: '11988885555',
    tamanhoCollant: '6 anos',
    numeracaoSapatilha: '27',
  },
  {
    id: 'aluno-sem-2',
    nome: 'Giovana Ribeiro',
    fotoUrl: null,
    corAvatar: '#0284C7',
    statusAluno: 'ativo',
    autorizacaoImagem: true,
    tipoPlano: 'pagante',
    statusMesAtual: 'pendente',
    valorMesAtual: 0,
    responsavelNome: 'Marcos Ribeiro',
    telefoneWhatsapp: '11988886666',
    tamanhoCollant: '8 anos',
    numeracaoSapatilha: '30',
  },
];

export interface FotoAlbumItem {
  id: string;
  urlOriginal: string | null;
  urlThumbnail: string | null;
  legenda: string;
  corFundo: string;
  criadoEm: string;
}

export interface AlbumComFotos {
  id: string;
  ano: number;
  tituloEvento: string;
  publicado: boolean;
  criadoEm: string;
  fotos: FotoAlbumItem[];
}

export const PREVIEW_ALBUNS: AlbumComFotos[] = [
  {
    id: 'alb-2026-inverno',
    ano: 2026,
    tituloEvento: 'Festival de Inverno',
    publicado: true,
    criadoEm: '2026-05-02T18:00:00Z',
    fotos: [
      {
        id: 'f-1',
        urlOriginal: null,
        urlThumbnail: null,
        legenda: 'Abertura — Turma Ballet Infantil I',
        corFundo: '#8A1538',
        criadoEm: '2026-05-02T18:05:00Z',
      },
      {
        id: 'f-2',
        urlOriginal: null,
        urlThumbnail: null,
        legenda: 'Coreografia Baby Class — Palco Principal',
        corFundo: '#BE185D',
        criadoEm: '2026-05-02T18:10:00Z',
      },
      {
        id: 'f-3',
        urlOriginal: null,
        urlThumbnail: null,
        legenda: 'Solo Jazz Intermediário',
        corFundo: '#9A5B13',
        criadoEm: '2026-05-02T18:15:00Z',
      },
      {
        id: 'f-4',
        urlOriginal: null,
        urlThumbnail: null,
        legenda: 'Encerramento com todas as turmas',
        corFundo: '#0F766E',
        criadoEm: '2026-05-02T18:20:00Z',
      },
    ],
  },
  {
    id: 'alb-2026-ensaio',
    ano: 2026,
    tituloEvento: 'Mostra de Outono — Bastidores',
    publicado: true,
    criadoEm: '2026-04-12T15:00:00Z',
    fotos: [
      {
        id: 'f-5',
        urlOriginal: null,
        urlThumbnail: null,
        legenda: 'Aquecimento na barra',
        corFundo: '#6D28D9',
        criadoEm: '2026-04-12T15:10:00Z',
      },
      {
        id: 'f-6',
        urlOriginal: null,
        urlThumbnail: null,
        legenda: 'Ensaio geral de sábado',
        corFundo: '#0369A1',
        criadoEm: '2026-04-12T15:20:00Z',
      },
    ],
  },
  {
    id: 'alb-2025-quebra',
    ano: 2025,
    tituloEvento: 'Espetáculo O Quebra-Nozes',
    publicado: true,
    criadoEm: '2025-12-10T21:00:00Z',
    fotos: [
      {
        id: 'f-7',
        urlOriginal: null,
        urlThumbnail: null,
        legenda: 'Valsa das Flores — Teatro Municipal',
        corFundo: '#881337',
        criadoEm: '2025-12-10T21:10:00Z',
      },
      {
        id: 'f-8',
        urlOriginal: null,
        urlThumbnail: null,
        legenda: 'Aplausos finais 2025',
        corFundo: '#B45309',
        criadoEm: '2025-12-10T21:30:00Z',
      },
    ],
  },
];

export interface ChatSala {
  id: string;
  turmaId: string | null; // null = Chat Geral para os Pais
  nome: string;
  descricao: string;
  geralPais: boolean;
  faixaEtariaRestrita: boolean;
  naoLidas: number;
}

export interface ChatMensagem {
  id: string;
  salaId: string;
  usuarioId: string;
  autorNome: string;
  autorPapel: 'admin' | 'responsavel';
  conteudo: string;
  criadoEm: string;
  removidaPorModeracao: boolean;
}

export const PREVIEW_CHAT_SALAS: ChatSala[] = [
  {
    id: 'geral-pais',
    turmaId: null,
    nome: 'Chat Geral — Pais e Responsáveis',
    descricao: 'Canal aberto para avisos, dúvidas gerais e troca entre responsáveis e diretoria',
    geralPais: true,
    faixaEtariaRestrita: true,
    naoLidas: 2,
  },
  {
    id: 'turma-infantil-1',
    turmaId: 't1',
    nome: 'Ballet Infantil I',
    descricao: 'Ter e Qui • 17:00 às 18:00',
    geralPais: false,
    faixaEtariaRestrita: true,
    naoLidas: 1,
  },
  {
    id: 'turma-baby',
    turmaId: 't2',
    nome: 'Baby Class',
    descricao: 'Seg e Qua • 16:00 às 16:45',
    geralPais: false,
    faixaEtariaRestrita: true,
    naoLidas: 0,
  },
  {
    id: 'turma-jazz',
    turmaId: 't3',
    nome: 'Jazz Intermediário',
    descricao: 'Ter e Qui • 18:30 às 19:30',
    geralPais: false,
    faixaEtariaRestrita: false,
    naoLidas: 0,
  },
  {
    id: 'turma-adulto',
    turmaId: 't4',
    nome: 'Ballet Adulto',
    descricao: 'Seg e Qua • 19:30 às 20:45',
    geralPais: false,
    faixaEtariaRestrita: false,
    naoLidas: 0,
  },
];

export const PREVIEW_CHAT_MENSAGENS: ChatMensagem[] = [
  {
    id: 'msg-1',
    salaId: 'geral-pais',
    usuarioId: 'preview-admin',
    autorNome: 'Patrícia (Diretoria)',
    autorPapel: 'admin',
    conteudo:
      'Olá famílias! Abrimos este canal geral para dúvidas rápidas sobre o Festival de Inverno e combinados da escola.',
    criadoEm: '2026-05-03T10:15:00Z',
    removidaPorModeracao: false,
  },
  {
    id: 'msg-2',
    salaId: 'geral-pais',
    usuarioId: 'resp-3',
    autorNome: 'Carla Beatriz (Mãe da Laura)',
    autorPapel: 'responsavel',
    conteudo: 'Bom dia! Os ingressos extras para avós também serão cobrados pelo aplicativo?',
    criadoEm: '2026-05-03T10:28:00Z',
    removidaPorModeracao: false,
  },
  {
    id: 'msg-3',
    salaId: 'geral-pais',
    usuarioId: 'preview-admin',
    autorNome: 'Patrícia (Diretoria)',
    autorPapel: 'admin',
    conteudo:
      'Sim! Assim que liberarmos o lote, lançaremos na aba Financeiro > Figurinos / Eventos com Pix Copia e Cola.',
    criadoEm: '2026-05-03T10:34:00Z',
    removidaPorModeracao: false,
  },
  {
    id: 'msg-4',
    salaId: 'turma-infantil-1',
    usuarioId: 'preview-admin',
    autorNome: 'Patrícia (Diretoria)',
    autorPapel: 'admin',
    conteudo:
      'Lembrete para a turma Ballet Infantil I: amanhã faremos a passagem da coreografia completa com sapatilha meia ponta.',
    criadoEm: '2026-05-03T14:10:00Z',
    removidaPorModeracao: false,
  },
  {
    id: 'msg-5',
    salaId: 'turma-infantil-1',
    usuarioId: 'preview-user',
    autorNome: 'Ana Paula (Mãe da Maria Clara)',
    autorPapel: 'responsavel',
    conteudo: 'Combinado! Maria Clara já está com o coque e uniforme prontos.',
    criadoEm: '2026-05-03T14:22:00Z',
    removidaPorModeracao: false,
  },
  {
    id: 'msg-6',
    salaId: 'turma-baby',
    usuarioId: 'preview-admin',
    autorNome: 'Patrícia (Diretoria)',
    autorPapel: 'admin',
    conteudo:
      'Pessoal do Baby Class, favor enviar uma garrafinha de água identificada com o nome da pequena.',
    criadoEm: '2026-05-02T15:00:00Z',
    removidaPorModeracao: false,
  },
];

export const PREVIEW_CONFIG: ConfiguracoesEscola = {
  id: 'preview-config',
  nome_escola: 'Escola de Ballet',
  pix_chave: '12345678000199',
  pix_nome_recebedor: 'ESCOLA DE BALLET',
  pix_cidade_recebedor: 'SAO PAULO',
  whatsapp_template_cobranca:
    'Olá {nome_responsavel}, tudo bem? Identificamos uma pendência referente a {descricao} do(a) aluno(a) {nome_aluno}, no valor de {valor}, com vencimento em {vencimento}. Você pode gerar o Pix Copia e Cola e enviar o comprovante diretamente pelo aplicativo da escola.',
  atualizado_em: '2026-05-01T10:00:00Z',
};

export const PREVIEW_USUARIO: Usuario = {
  id: 'preview-user',
  nome_completo: 'Ana Paula',
  email: 'ana@exemplo.com',
  telefone_whatsapp: '11999998888',
  perfil: 'aluno_responsavel',
  push_token: null,
  ativo: true,
  criado_em: '2026-01-10T10:00:00Z',
};

export const PREVIEW_ADMIN: Usuario = {
  id: 'preview-admin',
  nome_completo: 'Patrícia (Diretoria)',
  email: 'admin@escoladeballet.com',
  telefone_whatsapp: '11988887777',
  perfil: 'admin',
  push_token: null,
  ativo: true,
  criado_em: '2026-01-01T10:00:00Z',
};

export const PREVIEW_ALUNA_USER: Usuario = {
  id: 'preview-aluna',
  nome_completo: 'Maria Clara',
  email: 'mariaclara@exemplo.com',
  telefone_whatsapp: null,
  perfil: 'aluna',
  push_token: null,
  ativo: true,
  criado_em: '2026-01-10T10:00:00Z',
};

export const PREVIEW_ALUNOS: AlunoComMeta[] = [
  {
    id: 'aluno-1',
    usuario_id: 'preview-user',
    nome_completo: 'Maria Clara',
    turma_principal: 'Ballet Infantil I',
    responsavel_nome: 'Ana Paula',
    responsavel_whatsapp: '11999998888',
    foto_url: null,
    data_nascimento: '2017-04-12',
    status: 'ativo',
    tipo_plano: 'pagante',
    valor_mensalidade_base: 220,
    tipo_desconto: null,
    valor_desconto: null,
    dia_vencimento: 10,
    autorizacao_imagem_ativa: true,
    medida_altura_cm: 132,
    medida_busto_cm: 64,
    medida_cintura_cm: 58,
    medida_quadril_cm: 68,
    tamanho_collant: '8 anos',
    numeracao_sapatilha: '31',
    medidas_atualizadas_em: '2026-05-02T14:00:00Z',
    criado_em: '2026-01-10T10:00:00Z',
    inativado_em: null,
  },
  {
    id: 'aluno-2',
    usuario_id: 'preview-user',
    nome_completo: 'Sofia',
    turma_principal: 'Baby Class',
    responsavel_nome: 'Ana Paula',
    responsavel_whatsapp: '11999998888',
    foto_url: null,
    data_nascimento: '2020-08-20',
    status: 'ativo',
    tipo_plano: 'bolsista_parcial',
    valor_mensalidade_base: 200,
    tipo_desconto: 'percentual',
    valor_desconto: 20,
    dia_vencimento: 10,
    autorizacao_imagem_ativa: false,
    medida_altura_cm: 108,
    medida_busto_cm: 56,
    medida_cintura_cm: 52,
    medida_quadril_cm: 60,
    tamanho_collant: '6 anos',
    numeracao_sapatilha: '26',
    medidas_atualizadas_em: '2026-05-02T14:05:00Z',
    criado_em: '2026-01-10T10:00:00Z',
    inativado_em: null,
  },
];

export const PREVIEW_ALUNOS_ESCOLA: AlunoComMeta[] = [
  ...PREVIEW_ALUNOS,
  {
    id: 'aluno-3',
    usuario_id: 'resp-2',
    nome_completo: 'Helena Martins',
    turma_principal: 'Ballet Adulto',
    responsavel_nome: 'Helena Martins',
    responsavel_whatsapp: '11977776666',
    foto_url: null,
    data_nascimento: '1998-03-18',
    status: 'ativo',
    tipo_plano: 'pagante',
    valor_mensalidade_base: 260,
    tipo_desconto: null,
    valor_desconto: null,
    dia_vencimento: 5,
    autorizacao_imagem_ativa: true,
    medida_altura_cm: 165,
    medida_busto_cm: 88,
    medida_cintura_cm: 68,
    medida_quadril_cm: 96,
    tamanho_collant: 'M',
    numeracao_sapatilha: '37',
    medidas_atualizadas_em: '2026-04-28T10:00:00Z',
    criado_em: '2026-01-12T10:00:00Z',
    inativado_em: null,
  },
  {
    id: 'aluno-4',
    usuario_id: 'resp-3',
    nome_completo: 'Laura Beatriz',
    turma_principal: 'Jazz Intermediário',
    responsavel_nome: 'Carla Beatriz',
    responsavel_whatsapp: '11966665555',
    foto_url: null,
    data_nascimento: '2013-11-05',
    status: 'ativo',
    tipo_plano: 'bolsista_100',
    valor_mensalidade_base: 240,
    tipo_desconto: null,
    valor_desconto: null,
    dia_vencimento: 10,
    autorizacao_imagem_ativa: true,
    medida_altura_cm: 154,
    medida_busto_cm: 78,
    medida_cintura_cm: 62,
    medida_quadril_cm: 84,
    tamanho_collant: 'P',
    numeracao_sapatilha: '35',
    medidas_atualizadas_em: '2026-04-20T15:00:00Z',
    criado_em: '2026-02-01T10:00:00Z',
    inativado_em: null,
  },
  {
    id: 'aluno-5',
    usuario_id: 'resp-4',
    nome_completo: 'Valentina Souza',
    turma_principal: 'Ballet Infantil I',
    responsavel_nome: 'Renata Souza',
    responsavel_whatsapp: '11955554444',
    foto_url: null,
    data_nascimento: '2016-09-09',
    status: 'inativo',
    tipo_plano: 'pagante',
    valor_mensalidade_base: 220,
    tipo_desconto: null,
    valor_desconto: null,
    dia_vencimento: 10,
    autorizacao_imagem_ativa: false,
    medida_altura_cm: 128,
    medida_busto_cm: 62,
    medida_cintura_cm: 56,
    medida_quadril_cm: 66,
    tamanho_collant: '8 anos',
    numeracao_sapatilha: '30',
    medidas_atualizadas_em: '2026-02-10T10:00:00Z',
    criado_em: '2025-08-01T10:00:00Z',
    inativado_em: '2026-04-15T10:00:00Z',
  },
];

export const PREVIEW_ADMIN_CONCILIACAO: AdminConciliacaoItem[] = [
  {
    id: 'conc-1',
    origem: 'cobrancas_extras',
    alunoNome: 'Sofia',
    turma: 'Baby Class',
    descricao: 'Taxa de Participação — Festival',
    valor: 90,
    vencimento: '2026-05-25',
    enviadoEm: '2026-05-03T16:20:00Z',
    comprovanteUrl: null,
  },
  {
    id: 'conc-2',
    origem: 'mensalidades',
    alunoNome: 'Helena Martins',
    turma: 'Ballet Adulto',
    descricao: 'Mensalidade 05/2026',
    valor: 260,
    vencimento: '2026-05-05',
    enviadoEm: '2026-05-04T09:15:00Z',
    comprovanteUrl: null,
  },
];

export const PREVIEW_ADMIN_INADIMPLENCIA: AdminInadimplenciaItem[] = [
  {
    id: 'inad-1',
    origem: 'mensalidades',
    alunoNome: 'Sofia',
    alunoStatus: 'ativo',
    responsavelNome: 'Ana Paula',
    telefoneWhatsapp: '11999998888',
    descricao: 'Mensalidade 05/2026',
    valor: 160,
    vencimento: '2026-05-10',
  },
  {
    id: 'inad-2',
    origem: 'cobrancas_extras',
    alunoNome: 'Valentina Souza',
    alunoStatus: 'inativo',
    responsavelNome: 'Renata Souza',
    telefoneWhatsapp: '11955554444',
    descricao: 'Figurino Festival (Parcela 2/2)',
    valor: 145,
    vencimento: '2026-04-20',
  },
];

export const PREVIEW_ADMIN_DESPESAS: AdminDespesaItem[] = [
  { id: 'd1', categoria: 'Aluguel', descricao: 'Aluguel do estúdio — Maio', valor: 2200, data: '2026-05-05' },
  { id: 'd2', categoria: 'Costureira / Figurinos', descricao: 'Adiantamento tecidos Festival', valor: 840, data: '2026-05-08' },
  { id: 'd3', categoria: 'Luz / Água', descricao: 'Energia e água estúdio', valor: 390, data: '2026-05-10' },
];

export const PREVIEW_MENSALIDADES: Array<{
  id: string;
  aluno_id: string;
  competencia: string;
  valor_cobrado: number;
  data_vencimento: string;
  status: StatusCobranca;
  pix_txid: string | null;
  motivo_rejeicao: string | null;
}> = [
  {
    id: 'mens-1',
    aluno_id: 'aluno-1',
    competencia: '05/2026',
    valor_cobrado: 220,
    data_vencimento: '2026-05-10',
    status: 'pendente',
    pix_txid: 'MENS202605ALUNO1',
    motivo_rejeicao: null,
  },
  {
    id: 'mens-2',
    aluno_id: 'aluno-2',
    competencia: '05/2026',
    valor_cobrado: 160,
    data_vencimento: '2026-05-10',
    status: 'vencido',
    pix_txid: 'MENS202605ALUNO2',
    motivo_rejeicao: null,
  },
  {
    id: 'mens-3',
    aluno_id: 'aluno-1',
    competencia: '04/2026',
    valor_cobrado: 220,
    data_vencimento: '2026-04-10',
    status: 'pago',
    pix_txid: 'MENS202604ALUNO1',
    motivo_rejeicao: null,
  },
];

export const PREVIEW_EXTRAS: Array<{
  id: string;
  aluno_id: string;
  descricao: string;
  valor_cobrado: number;
  data_vencimento: string;
  status: StatusCobranca;
  pix_txid: string | null;
  motivo_rejeicao: string | null;
}> = [
  {
    id: 'extr-1',
    aluno_id: 'aluno-1',
    descricao: 'Figurino Festival de Inverno (1/2)',
    valor_cobrado: 145,
    data_vencimento: '2026-05-20',
    status: 'pendente',
    pix_txid: 'EXTR202605FIG1',
    motivo_rejeicao: null,
  },
  {
    id: 'extr-2',
    aluno_id: 'aluno-2',
    descricao: 'Taxa de Participação — Festival',
    valor_cobrado: 90,
    data_vencimento: '2026-05-25',
    status: 'em_analise',
    pix_txid: 'EXTR202605TAXA2',
    motivo_rejeicao: null,
  },
];

export const PREVIEW_GRADE: Record<string, Array<GradeHoraria & { turmaNome: string }>> = {
  'aluno-1': [
    {
      id: 'g1',
      turma_id: 't1',
      turmaNome: 'Ballet Infantil I',
      dia_semana: 2,
      hora_inicio: '17:00:00',
      hora_fim: '18:00:00',
      sala: 'Sala Principal',
    },
    {
      id: 'g2',
      turma_id: 't1',
      turmaNome: 'Ballet Infantil I',
      dia_semana: 4,
      hora_inicio: '17:00:00',
      hora_fim: '18:00:00',
      sala: 'Sala Principal',
    },
  ],
  'aluno-2': [
    {
      id: 'g3',
      turma_id: 't2',
      turmaNome: 'Baby Class',
      dia_semana: 1,
      hora_inicio: '16:00:00',
      hora_fim: '16:45:00',
      sala: 'Sala Rosa',
    },
    {
      id: 'g4',
      turma_id: 't2',
      turmaNome: 'Baby Class',
      dia_semana: 3,
      hora_inicio: '16:00:00',
      hora_fim: '16:45:00',
      sala: 'Sala Rosa',
    },
  ],
};

export const PREVIEW_EVENTOS: EventoCalendario[] = [
  {
    id: 'ev-1',
    turma_id: null,
    tipo: 'ensaio_extra',
    titulo: 'Ensaio Geral de Sábado — Pré-Festival',
    descricao: 'Trazer coque pronto, collant da escola e sapatilha limpa.',
    data_inicio: '2026-05-23T09:00:00Z',
    data_fim: '2026-05-23T12:00:00Z',
    altera_grade_normal: true,
    local: 'Sala Principal',
    criado_em: '2026-05-01T10:00:00Z',
  },
];

export const PREVIEW_AVISOS: AvisoComCategoria[] = [
  {
    id: 'av-1',
    categoria: 'Festival',
    titulo: 'Atualização de Medidas para o Festival',
    conteudo:
      'Pedimos que todos os responsáveis confiram e atualizem as medidas (altura, busto, cintura, quadril) e a numeração de sapatilha na aba Perfil até esta sexta-feira para fecharmos a encomenda com a costureira.',
    turma_id: null,
    criado_por: 'admin',
    criado_em: '2026-05-03T11:00:00Z',
  },
  {
    id: 'av-2',
    categoria: 'Feriado',
    titulo: 'Recesso de Feriado Municipal',
    conteudo:
      'Informamos que não haverá aulas regulares na próxima quinta-feira devido ao feriado municipal. As aulas retornam normalmente na sexta-feira no horário habitual.',
    turma_id: null,
    criado_por: 'admin',
    criado_em: '2026-05-01T09:00:00Z',
  },
];
