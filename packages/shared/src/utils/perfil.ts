import type { PerfilUsuario } from '../types/database.ts';
import { obterDataLocalIso } from './financeiro.ts';

export const IDADE_MAIORIDADE = 18;

/**
 * Idade completa em anos na data de referencia (YYYY-MM-DD, local). Retorna null se a
 * data de nascimento for invalida.
 */
export function calcularIdade(
  dataNascimentoIso: string,
  hojeIso: string = obterDataLocalIso()
): number | null {
  const nasc = /^(\d{4})-(\d{2})-(\d{2})/.exec(dataNascimentoIso ?? '');
  const hoje = /^(\d{4})-(\d{2})-(\d{2})/.exec(hojeIso);
  if (!nasc || !hoje) return null;
  const [anoN, mesN, diaN] = nasc.slice(1).map(Number);
  const [anoH, mesH, diaH] = hoje.slice(1).map(Number);
  let idade = anoH - anoN;
  if (mesH < mesN || (mesH === mesN && diaH < diaN)) idade -= 1;
  return idade >= 0 ? idade : null;
}

export function ehMaiorDeIdade(dataNascimentoIso: string, hojeIso?: string): boolean {
  const idade = calcularIdade(dataNascimentoIso, hojeIso);
  return idade !== null && idade >= IDADE_MAIORIDADE;
}

/**
 * Perfil efetivo de acesso. Aluna maior de idade e a propria responsavel: quando todas as
 * alunas vinculadas ao usuario tem 18+ anos, o perfil restrito 'aluna' (sem financeiro)
 * passa a ter o acesso completo de 'aluno_responsavel'. As politicas RLS ja se baseiam em
 * alunos.usuario_id, entao nao ha diferenca de permissao no banco.
 */
export function resolverPerfilEfetivo(
  perfil: PerfilUsuario,
  alunosVinculados: Array<{ data_nascimento: string }>,
  hojeIso?: string
): PerfilUsuario {
  if (
    perfil === 'aluna' &&
    alunosVinculados.length > 0 &&
    alunosVinculados.every((a) => ehMaiorDeIdade(a.data_nascimento, hojeIso))
  ) {
    return 'aluno_responsavel';
  }
  return perfil;
}

/**
 * Converte "DD/MM/AAAA" (ou "DDMMAAAA") em ISO "AAAA-MM-DD" validando que a data existe,
 * nao e futura e o ano e plausivel.
 */
export function parseDataNascimentoBR(
  texto: string,
  hojeIso: string = obterDataLocalIso()
): { valido: true; iso: string } | { valido: false; erro: string } {
  const limpo = texto.trim();
  const m = /^(\d{2})\/?(\d{2})\/?(\d{4})$/.exec(limpo);
  if (!m) return { valido: false, erro: 'Informe a data de nascimento no formato DD/MM/AAAA.' };
  const [dia, mes, ano] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const data = new Date(ano, mes - 1, dia);
  const existe =
    data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia;
  if (!existe || ano < 1900) return { valido: false, erro: 'Data de nascimento inexistente.' };
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  if (iso > hojeIso) return { valido: false, erro: 'A data de nascimento não pode ser futura.' };
  return { valido: true, iso };
}
