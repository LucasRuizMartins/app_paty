let contador = 0;

/** Id local unico (prefixo + timestamp + contador), sem colisao em chamadas no mesmo milissegundo. */
export function gerarId(prefixo: string): string {
  contador += 1;
  return `${prefixo}-${Date.now()}-${contador}`;
}
