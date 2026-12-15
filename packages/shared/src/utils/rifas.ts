/**
 * Regras puras da Gestao de Rifas Sazonais:
 * 1. Distribuicao inicial por ordem alfabetica de alunos ativos.
 * 2. Geracao de lote extra quando um aluno vende todos os seus numeros e o admin aprova
 *    (aumentando o numero_final total da rifa).
 * 3. Consolidacao por turma (total, vendidos e faltam).
 */

export interface AlunoParaRifa {
  id: string;
  nome: string;
  turma: string;
}

export interface BilheteRifaItem {
  id: string;
  rifaId: string;
  numero: number;
  alunoId: string;
  alunoNome: string;
  turmaNome: string;
  status: 'disponivel' | 'vendido';
  compradorNome: string | null;
  compradorContato: string | null;
  vendidoEm: string | null;
}

export interface ResumoRifaTurma {
  turmaNome: string;
  totalNumeros: number;
  vendidos: number;
  faltam: number;
  percentualVendido: number;
}

function criarBilheteDisponivel(
  rifaId: string,
  numero: number,
  aluno: AlunoParaRifa
): BilheteRifaItem {
  return {
    id: `${rifaId}-${numero}`,
    rifaId,
    numero,
    alunoId: aluno.id,
    alunoNome: aluno.nome,
    turmaNome: aluno.turma,
    status: 'disponivel',
    compradorNome: null,
    compradorContato: null,
    vendidoEm: null,
  };
}

/**
 * Ordena os alunos alfabeticamente (PT-BR) e gera exatamente `numerosPorAluno`
 * bilhetes sequenciais para cada um, comecando em `numeroInicial` (padrao 1).
 */
export function distribuirRifaOrdemAlfabetica(params: {
  rifaId: string;
  alunosAtivos: AlunoParaRifa[];
  numerosPorAluno: number;
  numeroInicial?: number;
}): {
  bilhetes: BilheteRifaItem[];
  numeroInicial: number;
  numeroFinal: number;
} {
  const { rifaId, alunosAtivos, numerosPorAluno } = params;
  const inicio = params.numeroInicial ?? 1;

  if (!Number.isInteger(numerosPorAluno) || numerosPorAluno <= 0) {
    throw new Error('Quantidade de numeros por aluno deve ser um inteiro maior que zero.');
  }

  const ordenados = [...alunosAtivos].sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })
  );

  const bilhetes: BilheteRifaItem[] = [];
  let cursor = inicio;

  for (const aluno of ordenados) {
    for (let i = 0; i < numerosPorAluno; i++) {
      bilhetes.push(criarBilheteDisponivel(rifaId, cursor, aluno));
      cursor += 1;
    }
  }

  return {
    bilhetes,
    numeroInicial: inicio,
    numeroFinal: bilhetes.length > 0 ? cursor - 1 : inicio - 1,
  };
}

/**
 * Gera novos bilhetes sequenciais apos o `numeroFinalAtual` da rifa para um aluno
 * cuja solicitacao foi aprovada pela administradora, aumentando o total da rifa.
 */
export function gerarNumerosExtrasAprovados(params: {
  rifaId: string;
  numeroFinalAtual: number;
  aluno: AlunoParaRifa;
  quantidade: number;
}): {
  novosBilhetes: BilheteRifaItem[];
  novoNumeroFinal: number;
  faixaInicio: number;
  faixaFim: number;
} {
  const { rifaId, numeroFinalAtual, aluno, quantidade } = params;
  if (!Number.isInteger(quantidade) || quantidade <= 0) {
    throw new Error('Quantidade extra deve ser maior que zero.');
  }

  const faixaInicio = numeroFinalAtual + 1;
  const faixaFim = numeroFinalAtual + quantidade;
  const novosBilhetes: BilheteRifaItem[] = [];

  for (let numero = faixaInicio; numero <= faixaFim; numero++) {
    novosBilhetes.push(criarBilheteDisponivel(rifaId, numero, aluno));
  }

  return {
    novosBilhetes,
    novoNumeroFinal: faixaFim,
    faixaInicio,
    faixaFim,
  };
}

/** Monta o resumo de uma turma a partir dos totais (usado tambem com dados agregados no servidor). */
export function montarResumoRifaTurma(
  turmaNome: string,
  totalNumeros: number,
  vendidos: number
): ResumoRifaTurma {
  return {
    turmaNome,
    totalNumeros,
    vendidos,
    faltam: totalNumeros - vendidos,
    percentualVendido: totalNumeros > 0 ? Math.round((vendidos / totalNumeros) * 100) : 0,
  };
}

export function resumirRifaPorTurma(bilhetes: BilheteRifaItem[]): ResumoRifaTurma[] {
  const mapa = new Map<string, { total: number; vendidos: number }>();

  for (const b of bilhetes) {
    const atual = mapa.get(b.turmaNome) ?? { total: 0, vendidos: 0 };
    atual.total += 1;
    if (b.status === 'vendido') atual.vendidos += 1;
    mapa.set(b.turmaNome, atual);
  }

  return Array.from(mapa.entries())
    .map(([turmaNome, stats]) => montarResumoRifaTurma(turmaNome, stats.total, stats.vendidos))
    .sort((a, b) => a.turmaNome.localeCompare(b.turmaNome, 'pt-BR'));
}
