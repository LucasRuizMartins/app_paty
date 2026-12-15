export type PerfilUsuario = 'admin' | 'aluno_responsavel' | 'aluna' | 'professor';
export type StatusAluno = 'ativo' | 'inativo';
export type TipoPlanoAluno = 'pagante' | 'bolsista_100' | 'bolsista_parcial';
export type TipoDesconto = 'fixo' | 'percentual';
export type TipoTermo = 'uso_imagem' | 'regulamento_interno';
export type TipoEventoCalendario =
  | 'ensaio_extra'
  | 'passagem_palco'
  | 'recesso_feriado'
  | 'apresentacao';
export type StatusCobranca =
  | 'pendente'
  | 'em_analise'
  | 'pago'
  | 'vencido'
  | 'cancelado';
export type CategoriaCobrancaExtra =
  | 'figurino'
  | 'taxa_evento'
  | 'ingresso'
  | 'outro';
export type CategoriaDespesa =
  | 'aluguel'
  | 'costureira_figurinos'
  | 'professores'
  | 'manutencao'
  | 'luz_agua'
  | 'outros';
export type StatusRifa = 'ativa' | 'encerrada' | 'sorteada';
export type StatusBilheteRifa = 'disponivel' | 'vendido';
export type StatusAcertoRifa = 'em_analise' | 'confirmado' | 'rejeitado';

export interface ConfiguracoesEscola {
  id: string;
  nome_escola: string;
  pix_chave: string;
  pix_nome_recebedor: string;
  pix_cidade_recebedor: string;
  whatsapp_template_cobranca: string;
  atualizado_em: string;
}

export interface Usuario {
  id: string;
  nome_completo: string;
  username?: string | null;
  email: string;
  telefone_whatsapp: string | null;
  perfil: PerfilUsuario;
  push_token: string | null;
  ativo: boolean;
  criado_em: string;
}

/** Vinculo N:N: todos os usuarios com acesso a uma aluna (inclui o titular alunos.usuario_id). */
export interface AlunoAcesso {
  aluno_id: string;
  usuario_id: string;
  criado_em: string;
}

export interface Aluno {
  id: string;
  /** Titular (responsavel financeiro); nulo ate o primeiro responsavel aceitar o convite. */
  usuario_id: string | null;
  nome_completo: string;
  foto_url?: string | null;
  data_nascimento: string;
  status: StatusAluno;
  tipo_plano: TipoPlanoAluno;
  valor_mensalidade_base: number;
  tipo_desconto: TipoDesconto | null;
  valor_desconto: number | null;
  dia_vencimento: number;
  autorizacao_imagem_ativa: boolean;
  medida_altura_cm: number | null;
  medida_busto_cm: number | null;
  medida_cintura_cm: number | null;
  medida_quadril_cm: number | null;
  tamanho_collant: string | null;
  numeracao_sapatilha: string | null;
  medidas_atualizadas_em: string | null;
  criado_em: string;
  inativado_em: string | null;
}

export interface TermoVersao {
  id: string;
  tipo: TipoTermo;
  versao: string;
  conteudo_texto: string;
  ativo: boolean;
  criado_em: string;
}

export interface TermoAceite {
  id: string;
  termo_versao_id: string;
  usuario_id: string;
  aluno_id: string;
  aceito: boolean;
  aceito_em: string;
  ip_origem: string | null;
  user_agent_dispositivo: string | null;
}

export interface Turma {
  id: string;
  nome: string;
  valor_mensalidade_padrao?: number;
  professor_id: string | null;
  faixa_etaria_restrita: boolean;
  chat_ativo: boolean;
  ativa: boolean;
  criado_em: string;
}

export interface GradeHoraria {
  id: string;
  turma_id: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fim: string;
  sala: string | null;
}

export interface EventoCalendario {
  id: string;
  turma_id: string | null;
  tipo: TipoEventoCalendario;
  titulo: string;
  descricao: string | null;
  data_inicio: string;
  data_fim: string;
  altera_grade_normal: boolean;
  local: string | null;
  criado_em: string;
}

export interface Mensalidade {
  id: string;
  aluno_id: string;
  competencia: string;
  valor_cobrado: number;
  data_vencimento: string;
  status: StatusCobranca;
  pix_txid: string | null;
  pix_payload: string | null;
  comprovante_url: string | null;
  comprovante_enviado_em: string | null;
  pago_em: string | null;
  validado_por: string | null;
  motivo_rejeicao: string | null;
  criado_em: string;
}

export interface CobrancaExtra {
  id: string;
  grupo_cobranca_id: string;
  aluno_id: string;
  categoria: CategoriaCobrancaExtra;
  descricao: string;
  numero_parcela: number;
  total_parcelas: number;
  valor_cobrado: number;
  data_vencimento: string;
  status: StatusCobranca;
  pix_txid: string | null;
  pix_payload: string | null;
  comprovante_url: string | null;
  comprovante_enviado_em: string | null;
  pago_em: string | null;
  validado_por: string | null;
  motivo_rejeicao: string | null;
  criado_em: string;
}

export interface Despesa {
  id: string;
  categoria: CategoriaDespesa;
  descricao: string;
  valor: number;
  data_despesa: string;
  comprovante_url: string | null;
  criado_por: string;
  criado_em: string;
}

export interface OutraReceita {
  id: string;
  descricao: string;
  valor: number;
  data_recebimento: string;
  criado_por: string;
  criado_em: string;
}

export interface Aviso {
  id: string;
  titulo: string;
  conteudo: string;
  turma_id: string | null;
  criado_por: string;
  criado_em: string;
}

export interface ConviteCadastro {
  id: string;
  telefone_whatsapp_mascara: string;
  perfil_destino: PerfilUsuario;
  expira_em: string;
  usado_em: string | null;
  revogado_em: string | null;
  criado_por: string;
  criado_em: string;
}
