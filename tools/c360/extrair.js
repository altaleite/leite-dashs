/* Ficha 360° do cliente — extrai, de UMA versão de um dash (já recortada pela carteira),
 * um resumo por cliente para a tela ficha.html.
 *
 * Uso: node extrair.js <dash> <arquivo.html> <saida.json>
 *   dash = cria | integra | cashback | colostro | altalyte
 *
 * A classificação de produto (grupo/linha, doses) é a do PRÓPRIO dash: o trecho de código
 * do dash (classifyProduto, qtdAjusta e tabelas) roda aqui num sandbox, então os números
 * da ficha batem com os do dash. Nada novo é calculado aqui além de somas por cliente/mês.
 * Só entra 2025 em diante (regra do Fael: 2024 fora da base de vendas dos dashs).
 * Clientes fora da carteira chegam ao dash somados como "DEMAIS CLIENTES": ficam fora. */
'use strict';
const fs = require('fs'), vm = require('vm'), zlib = require('zlib');
const [, , DASH, ARQ, SAIDA] = process.argv;
const t = fs.readFileSync(ARQ, 'utf8');
const ANO0 = 2025;
const OUTROS = /^DEMAIS CLIENTES|^FORA DA CARTEIRA/;

function literal(nome, desde) {
  const re = new RegExp('(?:const|let|var)\\s+' + nome + '\\s*=\\s*', 'g');
  re.lastIndex = desde || 0;
  const m = re.exec(t);
  if (!m) return undefined;
  // acha o fim do literal JSON contando colchetes/chaves fora de strings
  let i = m.index + m[0].length, ini = i, prof = 0, str = false, esc = false;
  for (; i < t.length; i++) {
    const c = t[i];
    if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
    if (c === '"') str = true;
    else if (c === '[' || c === '{') prof++;
    else if (c === ']' || c === '}') { prof--; if (prof === 0) { i++; break; } }
  }
  const txt = t.slice(ini, i);
  try { return JSON.parse(txt); } catch (e) { return vm.runInNewContext('(' + txt + ')'); }
}
const N = s => (s == null ? '' : String(s)).trim().replace(/\s+/g, ' ').toUpperCase();
const ym = (a, m) => a * 100 + m;   // m = 1..12

function vendasDash() {
  // tabelas e funções de classificação do próprio dash
  const a = t.indexOf('const G_EUR='), qi = t.indexOf('function qtdAjusta('), b = t.indexOf('\n}', qi) + 2;
  const ni = t.indexOf('const norm=s=>'), ne = t.indexOf('\n', ni);
  if (a < 0 || qi < 0 || ni < 0) throw new Error('classificação do dash não encontrada');
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(t.slice(ni, ne) + '\n' + t.slice(a, b) +
    '\nthis.cls=classifyProduto;this.qtdAjusta=qtdAjusta;this.GR=PROD_GROUPS;', ctx);
  const m = /const SALES\s*=\s*JSON\.parse\(pako\.ungzip\(_b64bytes_\("([A-Za-z0-9+/=]+)"\)/.exec(t);
  const SALES = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], 'base64')).toString('utf8'));
  // SN/SC/SP/SM/SR: a primeira declaração (a segunda é texto de código)
  const SN = literal('SN'), SC = literal('SC'), SP = literal('SP'), SM = literal('SM'), SR = literal('SR');
  const G = [], gi = {}, gIdx = g => gi[g] !== undefined ? gi[g] : (gi[g] = G.push(g) - 1);
  const C = {};
  let corte = '';
  const LD = [];
  SALES.forEach(r => {
    const cli = SN[r[0]]; const ano = r[8], mes = r[7] + 1;
    if (!cli || OUTROS.test(N(cli)) || ano < ANO0) return;
    const [grupo, linha] = ctx.cls(r[1], SC[r[2]] || '', r[4]);
    const x = ctx.qtdAjusta({ grupo, linha, codigo: r[1], produto: SP[r[3]] || r[1], qtd: r[5] });
    const c = C[cli] || (C[cli] = { n: cli, s: {}, p: {}, d: {}, rg: {}, uf: {}, mu: {}, ve: {}, ult: '' });
    const k = gIdx(grupo), key = ym(ano, mes);
    LD.push({ k: cli, cod: r[1], q: x.un || 0, v: r[6], d: r[13] || '', ref: { c, k } });
    const S = c.s[k] || (c.s[k] = {}); const v = S[key] || (S[key] = [0, 0, 0]);
    v[0] += r[6]; v[1] += x.qtd || 0; v[2] += x.un || 0;
    if (ano === 2026 || ano === 2025) {
      const pk = ano + '|' + r[1]; const p = c.p[pk] || (c.p[pk] = [ano, x.produto, k, 0, 0]);
      p[3] += x.qtd || x.un || 0; p[4] += r[6];
    }
    const dt = r[13] || ''; if (r[6] > 0 && dt > c.ult) c.ult = dt; if (dt > corte) corte = dt;
    const cnt = (o, v) => { if (v) o[v] = (o[v] || 0) + Math.abs(r[6]) + 1; };
    cnt(c.d, r[12]); cnt(c.rg, SR[r[11]]); cnt(c.uf, r[15]); cnt(c.mu, SM[r[10]]); cnt(c.ve, r[14]);
  });
  // Devolução tardia (cashback): a ligação devolução → compra é a do próprio dash (cashDevLinks,
  // tools/cashback_devolucoes.py). c.dv = [grupo, mês da compra, mês da devolução, valor], meses em AAAAMM, só 2026.
  const li = t.indexOf('function cashDevLinks('), lf = li < 0 ? -1 : t.indexOf('\n}', li) + 2;
  if (li >= 0) {
    vm.runInContext(t.slice(li, lf) + '\nthis.links=cashDevLinks;', ctx);
    const am = n => ym(Math.floor(n / 12), n % 12 + 1);
    ctx.links(LD).forEach(l => {
      const de = am(l.de), em = am(l.em); if (de < 202601 || em <= de) return;
      (l.ref.c.dv || (l.ref.c.dv = [])).push([l.ref.k, de, em, Math.round(l.v * 100) / 100]);
    });
  }
  const top = o => Object.keys(o).sort((a, b) => o[b] - o[a])[0] || '';
  const clientes = Object.values(C).map(c => {
    const s = {}; Object.keys(c.s).forEach(k => { s[k] = Object.keys(c.s[k]).map(Number).sort().map(m => [m].concat(c.s[k][m].map(v => Math.round(v * 100) / 100))); });
    const prods = Object.values(c.p).filter(p => p[4] > 0).sort((a, b) => b[4] - a[4]);
    const p = [2026, 2025].map(a => prods.filter(x => x[0] === a).slice(0, 10).map(x => [x[1], x[2], Math.round(x[3]), Math.round(x[4])]));
    return { n: c.n, d: top(c.d), rg: top(c.rg), uf: top(c.uf), mu: top(c.mu), ve: top(c.ve), ult: c.ult, s, dv: c.dv, p26: p[0], p25: p[1] };
  });
  return { G, clientes, corte };
}

const CAMPOS_PROG = ['cliente', 'nome2', 'nome3', 'codigo', 'fazenda', 'proprietario', 'categoria', 'regional', 'municipio', 'estado',
  'tecnico', 'distrital', 'vendedor', 'gerReg', 'vacasLact', 'leiteDia', 'mediaVaca', 'software', 'altaIntegra', 'entrada',
  'coletaJan', 'criaJan', 'coletaAbr', 'coletaSet', 'questionario', 'status', 'vip', 'perfil', 'contato1', 'tel1', 'cargo1',
  'contato2', 'tel2', 'cargo2', 'email', 'saidaEm', 'motivo', 'situacao', 'monitoramento', 'projeto', 'obs'];
function programa(lista) {
  return (lista || []).map(c => { const o = {}; CAMPOS_PROG.forEach(k => { const v = c[k]; if (v !== undefined && v !== '' && v !== '.' && v !== null) o[k] = v; }); return o; });
}

function cashParams() {
  const i = t.indexOf('cashSt={pct:');
  const m = /cashSt=\{pct:([\d.]+),cap:([\d.]+),refMode:'(\w+)',minCash:([\d.]+),mi:(\d+),mf:(\d+)/.exec(t.slice(i, i + 200));
  const excl = literal('CASH_EXCL_DEF');
  const glbl = (() => { const j = t.indexOf('const CASH_GLBL='); const k = t.indexOf('};', j); return vm.runInNewContext('(' + t.slice(j + 16, k + 1) + ')'); })();
  return m ? { pct: +m[1], cap: +m[2], refMode: m[3], minCash: +m[4], mi: +m[5], mf: +m[6], excl, nomes: glbl } : null;
}

function vendasProduto() {
  const m = /var DB\s*=\s*/.exec(t);
  const DB = JSON.parse(t.slice(m.index + m[0].length, (() => {
    let i = m.index + m[0].length, prof = 0, str = false, esc = false;
    for (; i < t.length; i++) { const c = t[i];
      if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
      if (c === '"') str = true; else if (c === '{' || c === '[') prof++; else if (c === '}' || c === ']') { prof--; if (!prof) return i + 1; } }
  })()));
  let comp = [];
  try { comp = literal('DB_COMPLEMENTO') || []; if (!Array.isArray(comp)) comp = comp.rows || []; } catch (e) {}
  const C = {};
  (DB.rows || []).concat(comp).forEach(r => {
    if ((r.op !== 'V' && r.op !== 'D') || !r.cli || OUTROS.test(N(r.cli)) || r.ano < ANO0) return;
    const c = C[r.cli] || (C[r.cli] = { n: r.cli, d: r.dist || '', rg: r.reg || '', uf: r.uf || '', mu: r.cidade || '', ve: r.vend || '', ult: '', m: {}, pr: {} });
    const k = ym(r.ano, r.mes), v = c.m[k] || (c.m[k] = [0, 0, 0]);
    v[0] += r.fat || 0; v[1] += r.qtd || 0; v[2] += r.kg || 0;
    c.pr[r.prod] = (c.pr[r.prod] || 0) + (r.fat || 0);
    if (r.op === 'V' && (r.data || '') > c.ult) c.ult = r.data;
  });
  const clientes = Object.values(C).map(c => ({ n: c.n, d: c.d, rg: c.rg, uf: c.uf, mu: c.mu, ve: c.ve, ult: c.ult,
    m: Object.keys(c.m).map(Number).sort().map(k => [k].concat(c.m[k].map(v => Math.round(v * 100) / 100))), pr: c.pr }));
  return { clientes, corte: DB.ultima_data || '' };
}

// Integra: as vendas de quem já está na versão do CRIA do mesmo recorte não se repetem
// (a ficha junta as duas). argv[5] = extrato do CRIA do mesmo recorte, se houver.
const JA = new Set();
if (process.argv[5] && fs.existsSync(process.argv[5])) JSON.parse(fs.readFileSync(process.argv[5], 'utf8')).clientes.forEach(c => JA.add(c.n));

let out = { v: 1, dash: DASH, gerado: new Date().toISOString().slice(0, 16) };
if (DASH === 'cria' || DASH === 'integra') {
  Object.assign(out, vendasDash());
  if (JA.size) { out.base = 'cria'; out.clientes = out.clientes.filter(c => !JA.has(c.n)); }
  out.prog = programa(literal('BASE_CLIENTS'));
  out.saidas = programa(literal('BASE_SAIDAS'));
} else if (DASH === 'cashback') {
  // Cashback: só as regras (o valor de cada cliente sai das vendas da ficha, com estas regras
  // ou com as salvas no servidor pelo "Salvar alteração"). Não leva nenhum cliente.
  out.regras = cashParams();
  out.programas = Object.fromEntries(Object.entries(literal('CASH_PROGRAM_NAMES') || {}).map(([k, v]) => [k, v.length]));
} else if (DASH === 'colostro' || DASH === 'altalyte') {
  Object.assign(out, vendasProduto());
} else throw new Error('dash desconhecido: ' + DASH);
fs.writeFileSync(SAIDA, JSON.stringify(out));
console.log(DASH, (out.clientes || []).length, 'clientes', (fs.statSync(SAIDA).size / 1e6).toFixed(2) + ' MB');
