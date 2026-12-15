import { normalizarTelefoneBrasil } from './whatsapp.ts';

const USERNAMES_RESERVADOS = new Set([
  'admin',
  'administrador',
  'administradora',
  'root',
  'suporte',
  'sistema',
  'escola',
  'diretoria',
]);

export function normalizarUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validarUsername(raw: string): {
  valido: boolean;
  normalizado: string;
  erro?: string;
} {
  const normalizado = normalizarUsername(raw);
  if (normalizado.length < 3 || normalizado.length > 30) {
    return {
      valido: false,
      normalizado,
      erro: 'O nome de usuário deve ter entre 3 e 30 caracteres.',
    };
  }
  if (!/^[a-z0-9._]+$/.test(normalizado)) {
    return {
      valido: false,
      normalizado,
      erro: 'Use apenas letras minúsculas, números, ponto (.) ou sublinhado (_).',
    };
  }
  if (/^[._]|[._]$/.test(normalizado) || normalizado.includes('..')) {
    return {
      valido: false,
      normalizado,
      erro: 'O nome de usuário não pode começar/terminar com ponto ou sublinhado nem ter ".." seguidos.',
    };
  }
  if (USERNAMES_RESERVADOS.has(normalizado)) {
    return {
      valido: false,
      normalizado,
      erro: 'Este nome de usuário é reservado pelo sistema.',
    };
  }
  return { valido: true, normalizado };
}

export function validarSenhaForte(senha: string): { valida: boolean; erro?: string } {
  if (senha.length < 8) {
    return { valida: false, erro: 'A senha deve ter no mínimo 8 caracteres.' };
  }
  if (!/[A-Za-z]/.test(senha) || !/[0-9]/.test(senha)) {
    return {
      valida: false,
      erro: 'A senha deve conter pelo menos uma letra e um número.',
    };
  }
  return { valida: true };
}

/**
 * Mascara um telefone brasileiro para exibicao segura em telas publicas de convite
 * (ex: "5511987654321" -> "(11) •••••-4321").
 */
export function mascararTelefoneWhatsapp(telefone: string): string {
  const normalizado = normalizarTelefoneBrasil(telefone);
  if (!normalizado) return '';
  const semDdi = normalizado.startsWith('55') && normalizado.length >= 12
    ? normalizado.slice(2)
    : normalizado;
  const ultimos4 = semDdi.slice(-4);
  if (semDdi.length >= 10) {
    const ddd = semDdi.slice(0, 2);
    const meioLen = Math.max(4, semDdi.length - 6);
    return `(${ddd}) ${'•'.repeat(meioLen)}-${ultimos4}`;
  }
  return `••••-${ultimos4}`;
}

export function montarUrlConvite(baseUrl: string, token: string): string {
  const baseLimpa = baseUrl.trim().replace(/\/+$/, '');
  if (!baseLimpa) {
    throw new Error('URL base do aplicativo web nao configurada.');
  }
  const tokenLimpo = token.trim();
  if (!tokenLimpo) {
    throw new Error('Token do convite nao informado.');
  }
  return `${baseLimpa}/convite/${encodeURIComponent(tokenLimpo)}`;
}

export interface WhatsAppConviteParams {
  telefoneWhatsapp: string;
  nomeEscola: string;
  nomeResponsavel?: string;
  linkConvite: string;
  expiracaoHoras?: number;
}

export function gerarLinkWhatsAppConvite(params: WhatsAppConviteParams): string {
  const numero = normalizarTelefoneBrasil(params.telefoneWhatsapp);
  if (!numero) {
    throw new Error('Telefone WhatsApp do responsavel nao informado.');
  }
  const saudacao = params.nomeResponsavel?.trim()
    ? `Olá ${params.nomeResponsavel.trim()}!`
    : 'Olá!';
  const validade = params.expiracaoHoras ?? 72;
  const mensagem =
    `${saudacao} Você recebeu um convite oficial da ${params.nomeEscola} para criar seu acesso ao aplicativo.\n\n` +
    `Acesse o link abaixo para escolher seu nome de usuário e senha (este número de WhatsApp já ficará vinculado ao seu cadastro):\n` +
    `${params.linkConvite}\n\n` +
    `O convite é pessoal, de uso único e válido por ${validade} horas.`;

  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}
