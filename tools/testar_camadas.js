#!/usr/bin/env node
/* Testa as camadas do portal (camadas.js) nos HTMLs que vão ser publicados, antes de publicar.
 *   node tools/testar_camadas.js <pasta_htmls>
 * Para cada dash pega o Leite_Alta_<Nome>_<data>.html mais novo da pasta e passa pelas mesmas camadas
 * que o dash.html aplica ao abrir (Notas sobre dados, Clientes extra, Filtro único, Padrão Alta,
 * Só leitura). Hub e Ajustes dependem do servidor e ficam de fora. Sai com erro se alguma camada
 * quebrar, avisar "trecho não encontrado" ou deixar de mudar um dash que ela sempre muda.
 * Roda sozinho no tools/atualizar.sh (passo 3); se falhar, nada é publicado.
 */
const fs = require('fs'), path = require('path');
globalThis.window = globalThis;
const raiz = path.resolve(__dirname, '..');
for (const f of ['dashs.js', 'notas-dados.js', 'clientes-extra.js', 'filtro-unico.js', 'padrao-alta.js', 'somente-leitura.js', 'sem-cashback.js', 'camadas.js'])
  require(path.join(raiz, f));

const pasta = process.argv[2];
if (!pasta) { console.error('uso: node tools/testar_camadas.js <pasta_htmls>'); process.exit(2); }
const NOMES = { Painel: 'painel', CRIA: 'cria', Integra: 'integra', Cashback: 'cashback', Colostro: 'colostro', AltaLYTE: 'altalyte',
  Neonatos: 'neonatos', MarketShare: 'share', Inteligencia: 'intel', Metas: 'metas', Margem: 'margem' };
const CAMADAS = [['Notas sobre dados', 'NotasDados'], ['Clientes extra', 'ClientesExtra'], ['Filtro único', 'FiltroUnico'],
  ['Padrão Alta', 'PadraoAlta'], ['Só leitura', 'SomenteLeitura'], ['Sem cashback', 'SemCashback']];
// Cashback oculto desde 26/12/2026 (dashs.js): testa sempre como fica com ele oculto, mesmo antes da data.
LeiteDashs.cashOculto = () => true;

const maisNovo = {};
for (const f of fs.readdirSync(pasta).sort()) {
  const m = /^Leite_Alta_([A-Za-z]+)_(\d{8}[a-z]?)\.html$/.exec(f);
  if (m && NOMES[m[1]]) maisNovo[NOMES[m[1]]] = f;   // sort() deixa o mais novo por último
}
let erros = 0;
for (const id of Object.keys(maisNovo).sort()) {
  let html = fs.readFileSync(path.join(pasta, maisNovo[id]), 'utf8');
  const falhas = [], cw = console.warn;
  console.warn = () => {};
  // na Margem o dash.html só aplica a aparência
  for (const [nome, mod] of CAMADAS) if (id !== 'margem' || mod === 'PadraoAlta') html = Camadas.aplicar(nome, id, html, h => globalThis[mod].aplicar(h, id), falhas);
  console.warn = cw;
  erros += falhas.length;
  console.log((falhas.length ? 'FALHA ' : 'ok    ') + id.padEnd(9) + maisNovo[id] +
    falhas.map(f => '\n        ' + f.camada + ': ' + f.motivo).join(''));
}
if (!Object.keys(maisNovo).length) { console.error('Nenhum Leite_Alta_*.html em ' + pasta); process.exit(2); }
if (erros) { console.error('\nCamadas com falha: o dash abriria com aviso amarelo. Corrija antes de publicar.'); process.exit(1); }
