// Roda o classificador do Painel (dept_full.js) sobre a base do Power BI já convertida
// em linhas (bi_aoa.json: [cabeçalho, ...linhas], DATA em AAAA-MM-DD).
// Uso: node classificar.js <work_dir> <AAAA-MM-DD fechamento>
const fs = require('fs'), path = require('path');
const [, , dir, closing] = process.argv;
const aoa = JSON.parse(fs.readFileSync(path.join(dir, 'bi_aoa.json'), 'utf8'));
const XLSX = { utils: { sheet_to_json: (sh) => sh }, SSF: { parse_date_code: () => null } };
const src = fs.readFileSync(path.join(dir, 'dept_full.js'), 'utf8');
const fn = new Function('XLSX', src + '\nreturn departmentBIWorkbook;')(XLSX);
const known = JSON.parse(fs.readFileSync(path.join(dir, 'known.json'), 'utf8'));
const res = fn({ SheetNames: ['P'], Sheets: { P: aoa } }, known, closing);
fs.writeFileSync(path.join(dir, 'rows_cls.json'), JSON.stringify(res.rows));
fs.writeFileSync(path.join(dir, 'painel_actual.json'), JSON.stringify({ actual: res.agg.actual, genexExcluded: res.agg.genexExcluded, latest: res.agg.latest, unmapped: res.agg.unmapped }));
console.log('Realizado do Departamento (classificador do Painel):', res.agg.actual);
