// Realizado do mês em andamento, por linha, com a MESMA classificação do Painel (departmentBIWorkbook do próprio HTML).
// Uso: node painel_dezembro.js <painel.html> <linhas.json> <AAAA-MM>   (linhas.json: matriz com cabeçalho do BI)
const fs = require('fs'), [,, html, arq, mes] = process.argv;
const t = fs.readFileSync(html, 'utf8'), a = t.indexOf('function departmentBIWorkbook'), b = t.indexOf('/* versão dos dados do arquivo', a);
if (a < 0 || b < 0) throw Error('classificador do Painel não encontrado');
const matriz = JSON.parse(fs.readFileSync(arq, 'utf8'));
const XLSX = { utils: { sheet_to_json: s => s } };
const conhecidos = (() => { const m = /const BI_SCOPE_KNOWN\s*=\s*(\{[^\n]*?\})\s*[;\n]/.exec(t); return m ? JSON.parse(m[1]) : {}; })();
const f = new Function('XLSX', t.slice(a, b) + '\nreturn departmentBIWorkbook;')(XLSX);
const r = f({ SheetNames: ['x'], Sheets: { x: matriz } }, conhecidos);
const i = +mes.slice(5) - 1, ano = mes.slice(0, 4), S = (ar, ids, k) => Object.entries(r.areas[ar] || {}).filter(([id]) => !ids || ids.includes(id)).reduce((s, [id, y]) => s + (['acw_sub', 'acw_direct'].includes(id) ? 0 : (y[ano] ? y[ano][k][i] : 0)), 0);
const semNome = Object.keys(r.unmapped); if (semNome.length || Math.abs(r.vasUnclassified) > 0.01) throw Error('produto sem classificação no Painel: ' + JSON.stringify(r.unmapped) + ' VAS ' + r.vasUnclassified);
const col = ['colostro_470g', 'colostro_47kg', 'sos_beef'];
console.log(JSON.stringify({ linhas: { semen: S('eu', 0, 'f') + S('tr', 0, 'f') + S('other', 0, 'f'), colostro: S('neo', col, 'f'), lyte: S('neo', ['alta_lyte'], 'f'), rt: S('rt', 0, 'f'), pr: S('pr', 0, 'f') },
  doses: S('eu', 0, 'd') + S('tr', 0, 'd'), total: r.actual[ano], ate: r.latest[ano], corte: r.beef[ano], genexFora: r.genexExcluded[ano] }));
