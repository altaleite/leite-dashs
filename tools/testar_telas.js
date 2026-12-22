#!/usr/bin/env node
/* Abre cada tela de cada dash antes de publicar (22/12/2026, auditoria do bioma: "teste que abre cada tela").
 *
 * Uso: node tools/testar_telas.js <pasta_htmls> [Dash ...]
 *
 * Para o HTML-fonte mais novo de cada dash na pasta (o mesmo que o gerar.py usa), abre no Chromium sem rede,
 * clica em cada aba/tela (botões de navegação: [role=tab], #nav, .tabs, .abas, .nav, filtros de tela do Neonatos...) e falha se:
 * - a página der erro de JavaScript (pageerror) ao abrir ou ao trocar de tela;
 * - aparecer NaN, undefined, Infinity ou [object Object] no texto da tela;
 * - o dash abrir sem nenhuma tela ou com a tela vazia.
 * Não clica em botão de salvar, baixar, enviar, limpar ou apagar. Pedidos de rede são bloqueados (o teste é do
 * HTML; as camadas do portal têm o tools/testar_camadas.js). Roda no passo 3 do tools/atualizar.sh.
 */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const DASHS = ['Painel', 'CRIA', 'Integra', 'Cashback', 'Colostro', 'AltaLYTE', 'Neonatos', 'MarketShare',
  'Inteligencia', 'Metas', 'Margem'];
const PERIGO = /salvar|baixar|download|enviar|limpar|apagar|excluir|remover|sair|imprimir|exportar|copiar|resetar|restaurar|importar|atualizar dados/i;
const SELETOR = '[role=tab], #nav button, .nav button, nav button, .tabs button, #tabs button, .tab, .tabbtn, .tab-btn, ' +
  '.abas button, .cc-tabs button, .exec-link, .areaTile, details > summary, #fProd button, #fSeg button, #fPer button, #fMap button, ' +
  '[data-tab], [data-view], [data-aba]';
const RUIM = /\bNaN\b|\bundefined\b|\bInfinity\b|\[object Object\]/g;

function ultimo(pasta, nome) {
  const re = new RegExp('^Leite_Alta_' + nome + '_\\d{8}[a-z]?\\.html$');
  const fs_ = fs.readdirSync(pasta).filter(f => re.test(f)).sort();
  return fs_.length ? path.join(pasta, fs_[fs_.length - 1]) : null;
}

async function testar(browser, arquivo) {
  const pg = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const erros = [];
  pg.on('pageerror', e => erros.push('erro JS: ' + e.message.split('\n')[0]));
  pg.on('dialog', d => d.dismiss().catch(() => {}));
  await pg.route('**/*', r => /^(file|data|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  await pg.goto('file://' + arquivo, { waitUntil: 'load', timeout: 120000 });
  await pg.waitForTimeout(2500);
  // Acha as abas visíveis ainda não vistas (marca cada uma com data-tt). Depois de cada clique procura de novo,
  // para pegar as abas de segundo nível (ex.: as telas de cada área da Margem). Até 120 telas por dash.
  const achar = () => pg.evaluate(([sel, perigo]) => {
    const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    window.__ttVistos = window.__ttVistos || {}; window.__ttN = window.__ttN || 0;
    const out = [];
    document.querySelectorAll(sel).forEach(e => {
      const t = (e.innerText || e.textContent || '').trim().replace(/\s+/g, ' ');
      // Cada elemento uma vez; o mesmo nome até 6 vezes (a mesma aba dentro de áreas diferentes, como na Margem).
      if (!t || t.length > 50 || !vis(e) || e.hasAttribute('data-tt') || new RegExp(perigo, 'i').test(t) ||
          (window.__ttVistos[t] || 0) >= 6) return;
      window.__ttVistos[t] = (window.__ttVistos[t] || 0) + 1;
      const id = String(++window.__ttN); e.setAttribute('data-tt', id); out.push([id, t]);
    });
    return out;
  }, [SELETOR, PERIGO.source]);
  const ruins = [];
  const olhar = async nome => {
    const txt = await pg.evaluate(() => document.body.innerText);
    const m = txt.match(RUIM);
    if (m) ruins.push(nome + ': ' + [...new Set(m)].join(', '));
    return txt.trim().length;
  };
  const tam0 = await olhar('abertura');
  const fila = await achar();
  let telas = 0;
  while (fila.length && telas < 120) {
    const [id, nome] = fila.shift();
    const n0 = erros.length;
    try {
      await pg.evaluate(id => { const e = document.querySelector('[data-tt="' + id + '"]'); if (e) e.click(); }, id);
      await pg.waitForTimeout(500);
      await olhar(nome);
      fila.push(...await achar());
    } catch (e) { erros.push(nome + ': ' + e.message.split('\n')[0]); }
    for (let k = n0; k < erros.length; k++) erros[k] = '[' + nome + '] ' + erros[k];
    telas++;
  }
  await pg.close();
  const falhas = [...erros, ...ruins.map(r => 'texto estranho em ' + r)];
  if (!tam0) falhas.push('a tela abriu vazia');
  return { telas, falhas };
}

(async () => {
  const pasta = path.resolve(process.argv[2] || '.');
  const pedidos = process.argv.slice(3);
  const browser = await chromium.launch();
  let ruim = 0, total = 0;
  for (const d of (pedidos.length ? pedidos : DASHS)) {
    const f = ultimo(pasta, d);
    if (!f) { console.log('telas: ' + d + ' sem arquivo na pasta (pulado)'); continue; }
    const t0 = Date.now(), r = await testar(browser, f);
    total += r.telas + 1;
    console.log('telas: ' + d + ' (' + path.basename(f) + '): ' + (r.telas + 1) + ' telas, ' +
      (r.falhas.length ? r.falhas.length + ' FALHA(S)' : 'ok') + ' em ' + Math.round((Date.now() - t0) / 1000) + ' s');
    r.falhas.slice(0, 8).forEach(x => console.log('   - ' + x));
    if (r.falhas.length) ruim++;
  }
  await browser.close();
  console.log(ruim ? 'telas: ' + ruim + ' dash(s) com falha' : 'telas: ok (' + total + ' telas abertas)');
  process.exit(ruim ? 1 : 0);
})();
