/* Lê do Painel Executivo o Budget 2026 e o Budget 2027 de Neonatos (Colostro 470 g, 4,7 kg, SOS Beef e AltaLYTE),
 * mês a mês, em unidades e R$, do jeito que o próprio Painel calcula (abre o HTML num Chrome sem tela).
 * Fonte única das metas dos dashs Colostro e AltaLYTE (Fael, 07/12/2026): rode depois de toda mudança no Painel
 * e aplique com tools/metas_colyte.py.
 * Uso: NODE_PATH=$(npm root -g) node metas_do_painel.js <painel.html> <saida.json> */
const { chromium } = require('playwright');
(async () => {
  const [src, out] = process.argv.slice(2);
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage();
  await p.goto('file://' + require('path').resolve(src));
  await p.waitForFunction(() => typeof neoState !== 'undefined' && neoState.dados && neoState.dados.b2027, null, { timeout: 30000 });
  const r = await p.evaluate(() => {
    const ids = ['colostro_470g', 'colostro_47kg', 'sos_beef', 'alta_lyte'], o = { fonte: document.title };
    for (const s of ['b2026', 'a2026', 'b2027']) {
      o[s] = {};
      for (const id of ids) {
        const x = neoState.dados[s][id];
        o[s][id] = { d: x.d.map(Number), fat: x.d.map((d, i) => +(typeof biDeptPriceFat === 'function' ? biDeptPriceFat(x, s, i) : d * x.p[i]) || 0) };
      }
    }
    return o;
  });
  require('fs').writeFileSync(out, JSON.stringify(r));
  const soma = a => a.reduce((x, y) => x + y, 0);
  for (const s of ['b2026', 'b2027']) console.log(s, Object.entries(r[s]).map(([k, v]) => k + ' R$ ' + soma(v.fat).toFixed(2)).join(' · '));
  await b.close();
})();
