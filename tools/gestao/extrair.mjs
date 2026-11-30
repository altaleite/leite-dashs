// Carrega um Worker do pacote do GPT e devolve funções internas (sem executar o servidor).
import { readFile } from 'node:fs/promises';
export async function carregar(arquivo, nomes) {
  let src = await readFile(arquivo, 'utf8');
  src = src.replace(/export\s+default\s*\{/, 'const __default={') + `\nexport default __default;\nexport {${nomes.join(',')}};\n`;
  return import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
}
