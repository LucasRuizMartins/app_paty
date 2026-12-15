export interface WhatsAppCobrancaParams {
  telefoneWhatsapp: string;
  template: string;
  nomeResponsavel: string;
  nomeAluno: string;
  descricao: string;
  valorFormatado: string;
  vencimentoFormatado: string;
}

export function normalizarTelefoneBrasil(telefone: string): string {
  // Remove caracteres nao numericos e prefixos internacionais/zeros a esquerda (ex: 0055, 011)
  let digitos = telefone.replace(/\D/g, '');
  if (!digitos) return '';
  digitos = digitos.replace(/^0+/, '');
  if (!digitos) return '';

  if (digitos.startsWith('55') && digitos.length >= 12) {
    // Se tiver zero logo apos o DDI 55 (ex: 55011...), normaliza removendo o zero do DDD
    const resto = digitos.slice(2).replace(/^0+/, '');
    if (resto.length >= 10) {
      return `55${resto}`;
    }
    return digitos;
  }
  return `55${digitos}`;
}

export function montarMensagemWhatsApp(
  params: Omit<WhatsAppCobrancaParams, 'telefoneWhatsapp'>
): string {
  return params.template
    .replaceAll('{nome_responsavel}', params.nomeResponsavel)
    .replaceAll('{nome_aluno}', params.nomeAluno)
    .replaceAll('{descricao}', params.descricao)
    .replaceAll('{valor}', params.valorFormatado)
    .replaceAll('{vencimento}', params.vencimentoFormatado);
}

/**
 * Monta o link wa.me com a mensagem pre-preenchida.
 * Lanca erro se o telefone nao tiver digitos.
 */
export function montarLinkWhatsApp(telefone: string, mensagem: string): string {
  const numero = normalizarTelefoneBrasil(telefone);
  if (!numero) {
    throw new Error('Telefone WhatsApp do responsavel nao informado.');
  }
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}

export function gerarLinkWhatsAppCobranca(params: WhatsAppCobrancaParams): string {
  return montarLinkWhatsApp(params.telefoneWhatsapp, montarMensagemWhatsApp(params));
}
