import crypto from 'node:crypto';

const VERSAO_CIPHER = 'v1';
const ALGORITMO = 'aes-256-gcm';
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

function resolverChave32Bytes(chaveInput?: string): Buffer {
  const raw = (chaveInput ?? process.env.DATA_ENCRYPTION_KEY ?? '').trim();
  if (!raw) {
    throw new Error(
      'Chave de criptografia DATA_ENCRYPTION_KEY nao configurada no ambiente do servidor.'
    );
  }

  // Aceita 64 chars hex (32 bytes) ou base64 de 32 bytes
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  const bufB64 = Buffer.from(raw, 'base64');
  if (bufB64.length === 32) {
    return bufB64;
  }

  throw new Error(
    'DATA_ENCRYPTION_KEY invalida: forneca 32 bytes em hex (64 caracteres) ou base64.'
  );
}

function resolverChaveHmac(chaveInput?: string): Buffer {
  const custom = (chaveInput ?? process.env.DATA_HMAC_KEY ?? '').trim();
  if (custom) {
    return resolverChave32Bytes(custom);
  }
  // Deriva subchave dedicada para Blind Index a partir da chave mestra
  const mestra = resolverChave32Bytes();
  return crypto.createHmac('sha256', mestra).update('ballet-blind-index-v1').digest();
}

export function chaveCriptografiaConfigurada(): boolean {
  try {
    resolverChave32Bytes();
    return true;
  } catch {
    return false;
  }
}

/**
 * Criptografa texto sensivel com AES-256-GCM (confidencialidade + integridade).
 * Formato: v1:<iv_b64url>:<tag_b64url>:<ciphertext_b64url>
 */
export function criptografarTexto(texto: string, chaveMestra?: string): string {
  const key = resolverChave32Bytes(chaveMestra);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITMO, key, iv, {
    authTagLength: AUTH_TAG_BYTES,
  });
  const encrypted = Buffer.concat([cipher.update(texto, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [
    VERSAO_CIPHER,
    iv.toString('base64url'),
    tag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join(':');
}

/**
 * Descriptografa payload AES-256-GCM validando autenticidade da tag GCM.
 */
export function descriptografarTexto(payload: string, chaveMestra?: string): string {
  const partes = payload.split(':');
  if (partes.length !== 4 || partes[0] !== VERSAO_CIPHER) {
    throw new Error('Formato de dado criptografado invalido.');
  }

  const [, ivB64, tagB64, dataB64] = partes;
  const key = resolverChave32Bytes(chaveMestra);
  const iv = Buffer.from(ivB64, 'base64url');
  const tag = Buffer.from(tagB64, 'base64url');
  const data = Buffer.from(dataB64, 'base64url');

  if (iv.length !== IV_BYTES || tag.length !== AUTH_TAG_BYTES) {
    throw new Error('Metadados de criptografia (IV/Tag) invalidos.');
  }

  const decipher = crypto.createDecipheriv(ALGORITMO, key, iv, {
    authTagLength: AUTH_TAG_BYTES,
  });
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Gera Blind Index deterministico (HMAC-SHA256) para busca/unicidade de PII cifrada.
 */
export function gerarBlindIndex(valorNormalizado: string, chaveHmac?: string): string {
  const key = resolverChaveHmac(chaveHmac);
  return crypto
    .createHmac('sha256', key)
    .update(valorNormalizado.trim().toLowerCase())
    .digest('hex');
}

/**
 * Gera token aleatorio de 256 bits para link de convite e seu hash SHA-256 (salvo no banco).
 */
export function gerarTokenConvite(): { token: string; tokenHash: string } {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, tokenHash: hashTokenConvite(token) };
}

export function hashTokenConvite(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}
