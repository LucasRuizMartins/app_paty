import type { Aluno, TipoDesconto, TipoEventoCalendario, TipoPlanoAluno } from '../types/database.ts';

export function arredondarMoeda(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  const arredondado = Math.round((valor + Number.EPSILON) * 100) / 100;
  return Object.is(arredondado, -0) ? 0 : arredondado;
}

export function calcularValorMensalidade(params: {
  tipoPlano: TipoPlanoAluno;
  valorBase: number;
  tipoDesconto: TipoDesconto | null;
  valorDesconto: number | null;
}): number {
  const { tipoPlano, valorBase, tipoDesconto, valorDesconto } = params;
  if (tipoPlano === 'bolsista_100') return 0;
  if (!Number.isFinite(valorBase) || valorBase <= 0) return 0;

  if (tipoPlano === 'bolsista_parcial') {
    const descBruto = valorDesconto ?? 0;
    const desc = Number.isFinite(descBruto) ? Math.max(0, descBruto) : 0;
    if (tipoDesconto === 'fixo') {
      return Math.max(0, arredondarMoeda(valorBase - desc));
    }
    if (tipoDesconto === 'percentual') {
      const percentual = Math.min(100, desc);
      return Math.max(0, arredondarMoeda(valorBase * (1 - percentual / 100)));
    }
  }

  return Math.max(0, arredondarMoeda(valorBase));
}

export function formatarMoedaBRL(valor: number): string {
  const seguro = Number.isFinite(valor) ? (Object.is(valor, -0) ? 0 : valor) : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(seguro);
}

export function formatarDataBR(isoDate: string): string {
  const [ano, mes, dia] = isoDate.slice(0, 10).split('-');
  if (!ano || !mes || !dia) return isoDate;
  return `${dia}/${mes}/${ano}`;
}

/**
 * Retorna a data local no formato YYYY-MM-DD (evita deslocamento de dia apos 21h BRT
 * causado por Date.prototype.toISOString()).
 */
export function obterDataLocalIso(data: Date = new Date()): string {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

/**
 * Gera datas mensais de vencimento a partir de YYYY-MM-DD sem overflow de mes
 * (ex: 2026-01-31 em 3x -> 2026-01-31, 2026-02-28, 2026-03-31).
 */
export function calcularDatasParcelas(
  primeiroVencimentoIso: string,
  totalParcelas: number
): string[] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(primeiroVencimentoIso.trim());
  if (!match) {
    throw new Error('Data do primeiro vencimento invalida (esperado AAAA-MM-DD).');
  }
  const anoBase = Number(match[1]);
  const mesBase = Number(match[2]);
  const diaBase = Number(match[3]);

  if (mesBase < 1 || mesBase > 12 || diaBase < 1 || diaBase > 31) {
    throw new Error('Data do primeiro vencimento fora do intervalo valido.');
  }
  const ultimoDiaMesInicial = new Date(anoBase, mesBase, 0).getDate();
  if (diaBase > ultimoDiaMesInicial) {
    throw new Error('Data do primeiro vencimento nao existe no calendario.');
  }
  if (!Number.isInteger(totalParcelas) || totalParcelas < 1 || totalParcelas > 24) {
    throw new Error('Numero de parcelas deve ser um inteiro entre 1 e 24.');
  }

  return Array.from({ length: totalParcelas }, (_, idx) => {
    const mesAbsoluto = mesBase - 1 + idx;
    const ano = anoBase + Math.floor(mesAbsoluto / 12);
    const mes = (mesAbsoluto % 12) + 1;
    const ultimoDiaMes = new Date(ano, mes, 0).getDate();
    const dia = Math.min(diaBase, ultimoDiaMes);
    return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  });
}

export function extrairIniciais(nome?: string | null, fallback = '?'): string {
  if (!nome) return fallback;
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return fallback;
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

export function parseMedidaNumerica(
  texto: string
): { valido: true; numero: number | null } | { valido: false; numero: null } {
  const limpo = texto.trim();
  if (!limpo) return { valido: true, numero: null };
  const normalizado = limpo.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalizado)) {
    return { valido: false, numero: null };
  }
  const num = Number(normalizado);
  if (!Number.isFinite(num) || num <= 0 || num > 300) {
    return { valido: false, numero: null };
  }
  return { valido: true, numero: num };
}

export function selecionarProximaAula<
  T extends { dia_semana: number; hora_inicio: string }
>(horarios: T[], agora: Date = new Date()): T | null {
  if (horarios.length === 0) return null;

  const diaAtual = agora.getDay();
  const minutosAtual = agora.getHours() * 60 + agora.getMinutes();

  const paraMinutos = (hora: string): number => {
    const [h, m] = hora.split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  };

  let melhor: T = horarios[0];
  let menorDelta = Number.POSITIVE_INFINITY;

  for (const h of horarios) {
    const minAula = paraMinutos(h.hora_inicio);
    let deltaDias = (h.dia_semana - diaAtual + 7) % 7;
    if (deltaDias === 0 && minAula < minutosAtual) {
      deltaDias = 7;
    }
    const deltaTotal = deltaDias * 1440 + (minAula - minutosAtual);
    if (deltaTotal < menorDelta) {
      menorDelta = deltaTotal;
      melhor = h;
    }
  }

  return melhor;
}

export function rotuloTipoEvento(tipo: TipoEventoCalendario): string {
  switch (tipo) {
    case 'ensaio_extra':
      return 'Ensaio Extra';
    case 'passagem_palco':
      return 'Passagem de Palco';
    case 'recesso_feriado':
      return 'Recesso / Feriado';
    case 'apresentacao':
      return 'Apresentação';
  }
}

export function extrairExtensaoSegura(nomeArquivo?: string | null, fallback = 'jpg'): string {
  if (!nomeArquivo) return fallback;
  const base = nomeArquivo.trim().split(/[\\/]/).pop() ?? '';
  const idx = base.lastIndexOf('.');
  if (idx <= 0 || idx === base.length - 1) return fallback;
  const ext = base.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
  return ext.length > 0 && ext.length <= 10 ? ext : fallback;
}

/** Valor numerico ja formatado (ex: "-10,00"); nao recebe protecao contra formulas. */
type CsvNumeroFormatado = { numeroFormatado: string };
type CelulaCsv = string | number | null | undefined | CsvNumeroFormatado;

/**
 * Neutraliza CSV/formula injection: textos iniciados por = + - @ (ou TAB/CR) sao
 * interpretados como formula pelo Excel; o prefixo ' forca a leitura como texto.
 */
function escaparCsv(celula: CelulaCsv): string {
  let str: string;
  if (celula === null || celula === undefined) {
    str = '';
  } else if (typeof celula === 'object') {
    str = celula.numeroFormatado;
  } else {
    str = String(celula);
    if (typeof celula === 'string' && /^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
  }
  if (/[";\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

/**
 * Monta CSV com BOM UTF-8, separador ';' e quebras CRLF (compativel com Excel PT-BR).
 */
function montarCsv(
  cabecalho: string[],
  linhas: CelulaCsv[][]
): string {
  const corpo = linhas.map((linha) => linha.map(escaparCsv).join(';'));
  return `﻿${[cabecalho.join(';'), ...corpo].join('\r\n')}`;
}

export interface LinhaRelatorioFinanceiro {
  data: string;
  tipo: 'Entrada' | 'Saida' | 'Inadimplencia';
  categoria: string;
  descricao: string;
  aluno?: string;
  status: string;
  valor: number;
}

/**
 * Gera CSV com BOM UTF-8 e separador ';' para abertura direta no Excel (PT-BR).
 */
export function gerarCsvFechamentoFinanceiro(
  competencia: string,
  linhas: LinhaRelatorioFinanceiro[]
): string {
  const cabecalho = [
    'Competencia',
    'Data',
    'Tipo',
    'Categoria',
    'Descricao',
    'Aluno',
    'Status',
    'Valor (R$)',
  ];

  return montarCsv(
    cabecalho,
    linhas.map((l) => [
      competencia,
      formatarDataBR(l.data),
      l.tipo,
      l.categoria,
      l.descricao,
      l.aluno ?? '',
      l.status,
      { numeroFormatado: arredondarMoeda(l.valor).toFixed(2).replace('.', ',') },
    ])
  );
}

export interface LinhaRelatorioMedidas {
  turma: string;
  aluno: Pick<
    Aluno,
    | 'nome_completo'
    | 'medida_altura_cm'
    | 'medida_busto_cm'
    | 'medida_cintura_cm'
    | 'medida_quadril_cm'
    | 'tamanho_collant'
    | 'numeracao_sapatilha'
    | 'medidas_atualizadas_em'
  >;
}

export function gerarCsvMedidasPorTurma(linhas: LinhaRelatorioMedidas[]): string {
  const cabecalho = [
    'Turma',
    'Aluno',
    'Altura (cm)',
    'Busto (cm)',
    'Cintura (cm)',
    'Quadril (cm)',
    'Collant',
    'Sapatilha',
    'Ultima Atualizacao',
  ];

  return montarCsv(
    cabecalho,
    linhas.map(({ turma, aluno }) => [
      turma,
      aluno.nome_completo,
      aluno.medida_altura_cm ?? '',
      aluno.medida_busto_cm ?? '',
      aluno.medida_cintura_cm ?? '',
      aluno.medida_quadril_cm ?? '',
      aluno.tamanho_collant ?? '',
      aluno.numeracao_sapatilha ?? '',
      aluno.medidas_atualizadas_em ? formatarDataBR(aluno.medidas_atualizadas_em) : 'Nunca atualizado',
    ])
  );
}
