/**
 * Gerador local de Pix Copia e Cola (Padrao EMVCo / BR Code — Banco Central do Brasil)
 * Custo zero de transacao, com valor fixo (campo 54) e identificador txid (campo 62/05).
 */

export interface GerarPixParams {
  chavePix: string;
  nomeRecebedor: string;
  cidadeRecebedor: string;
  valor: number;
  txid?: string;
  descricao?: string;
}

const MAX_CAMPO_EMV = 99;
const PIX_GUI = 'br.gov.bcb.pix';

function normalizarTextoEmv(texto: string, maxLength: number): string {
  if (maxLength <= 0) return '';
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .slice(0, maxLength);
}

function normalizarTxid(txid?: string): string {
  if (!txid) return '***';
  const limpo = txid.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 25);
  return limpo.length > 0 ? limpo : '***';
}

function montarCampoEmv(id: string, valor: string): string {
  const bytes = new TextEncoder().encode(valor).length;
  if (bytes > MAX_CAMPO_EMV) {
    throw new Error(`Campo EMV ${id} excede o limite de ${MAX_CAMPO_EMV} bytes.`);
  }
  const tamanho = bytes.toString().padStart(2, '0');
  return `${id}${tamanho}${valor}`;
}

/**
 * Calcula CRC16-CCITT (Polinomio 0x1021, valor inicial 0xFFFF) sobre bytes UTF-8,
 * exigido pela especificacao oficial do BR Code Pix.
 */
export function calcularCrc16Ccitt(payloadSemCrc: string): string {
  const bytes = new TextEncoder().encode(payloadSemCrc);
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function gerarPixBrCode(params: GerarPixParams): string {
  const chave = params.chavePix.trim();
  if (!chave) {
    throw new Error('Chave Pix da escola nao configurada.');
  }
  if (!Number.isFinite(params.valor) || params.valor <= 0) {
    throw new Error('Valor do Pix deve ser maior que zero.');
  }

  const nome = normalizarTextoEmv(params.nomeRecebedor || 'ESCOLA DE BALLET', 25) || 'ESCOLA';
  const cidade = normalizarTextoEmv(params.cidadeRecebedor || 'BRASIL', 15) || 'BRASIL';
  const valorFormatado = params.valor.toFixed(2);
  const txid = normalizarTxid(params.txid);

  const gui = montarCampoEmv('00', PIX_GUI);
  const chaveBytes = new TextEncoder().encode(chave).length;
  const maxChaveBytes = MAX_CAMPO_EMV - gui.length - 4;
  if (chaveBytes > maxChaveBytes) {
    throw new Error('Chave Pix excede o tamanho maximo permitido pelo padrao EMVCo.');
  }
  const chaveEmv = montarCampoEmv('01', chave);

  // Garante que campo 26 (Merchant Account Info) nunca ultrapasse 99 bytes
  // e que subcampo 02 nunca seja emitido vazio (0200).
  const espacoRestanteMai = MAX_CAMPO_EMV - gui.length - chaveEmv.length;
  let infoAdicional = '';
  if (params.descricao && espacoRestanteMai >= 5) {
    const maxDesc = Math.min(40, espacoRestanteMai - 4);
    const descLimpa = normalizarTextoEmv(params.descricao, maxDesc);
    if (descLimpa.length > 0) {
      infoAdicional = montarCampoEmv('02', descLimpa);
    }
  }
  const merchantAccountInfo = montarCampoEmv('26', `${gui}${chaveEmv}${infoAdicional}`);

  const additionalDataField = montarCampoEmv('62', montarCampoEmv('05', txid));

  const payloadSemCrc =
    montarCampoEmv('00', '01') + // Payload Format Indicator
    merchantAccountInfo + // Merchant Account Information (Pix)
    montarCampoEmv('52', '0000') + // Merchant Category Code
    montarCampoEmv('53', '986') + // Transaction Currency (BRL)
    montarCampoEmv('54', valorFormatado) + // Transaction Amount (valor fixo)
    montarCampoEmv('58', 'BR') + // Country Code
    montarCampoEmv('59', nome) + // Merchant Name
    montarCampoEmv('60', cidade) + // Merchant City
    additionalDataField + // Additional Data Field (txid)
    '6304'; // CRC16 ID + Length

  const crc = calcularCrc16Ccitt(payloadSemCrc);
  return `${payloadSemCrc}${crc}`;
}
