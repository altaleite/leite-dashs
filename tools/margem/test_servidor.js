/* Exercita perfis, revisões concorrentes e continuidade da captura de preços. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const root = __dirname;
const props = new Map([['MARGEM_ATIVA', 'SIM']]);
const rows = [['colunas']];
const kv = {};
const base = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2])) : null;
const planilha = {
  getLastRow: () => rows.length,
  getLastColumn: () => Math.max(...rows.map(r => r.length)),
  getRange: (linha, col, altura, largura) => ({
    getValues: () => [rows[linha - 1]],
    setValues: v => { rows[linha - 1] = v[0]; }
  })
};
let falha = false;
const ctx = vm.createContext({
  console: { error() {} },
  Date,
  PropertiesService: { getScriptProperties: () => ({
    getProperty: k => props.get(k),
    setProperty: (k, v) => props.set(k, v)
  }) },
  Utilities: {
    DigestAlgorithm: { SHA_256: 'sha256' },
    computeDigest: (k, v) => crypto.createHash(k).update(v).digest(),
    base64EncodeWebSafe: v => v.toString('base64url'),
    formatDate: d => d.toISOString().slice(0, 10)
  },
  SpreadsheetApp: {
    flush() {},
    openById: () => {
      if (falha) throw Error('Planilha indisponível');
      return { getSheetByName: n => base && base[n] && { getDataRange: () => ({ getValues: () => base[n].slice() }) } };
    }
  },
});
vm.runInContext(fs.readFileSync(path.join(root, '../Codigo.gs'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'Margem.gs'), 'utf8'), ctx);
ctx.props = props;
ctx.planilhaGestao_ = () => ({ getSheetByName: () => planilha });
ctx.comTrava_ = fn => fn();
ctx.kvTodos_ = () => ({ valores: kv });
ctx.kvPut_ = (_mod, k, v) => { kv[k] = v; };
ctx.chaves_ = () => ({ margem: { todos: { k: 'ficticia', f: 'fixture' } } });
ctx.sessaoValida_ = (email, token) => token === 'fixture' ? ({
  email, perfil: email.split('@')[0], dashs: 'todos', ativo: true
}) : null;
vm.runInContext(`
const gestor = { email:'gestor@example.invalid', token:'fixture' };
const tecnico = { email:'tecnico@example.invalid', token:'fixture' };
const area = MARGEM_V10_AREAS[0];
const pedido = {...gestor,op:'save',area,kind:'params',revision:0,value:{target:30,minimum:20}};
globalThis.resultados = [
  margemV10Route_({op:'load'}).ok,
  margemV10Route_({...tecnico,op:'load'}).ok,
  margemV10Route_({...gestor,email:'coordenador@example.invalid',op:'load'}).ok,
  escopo_({perfil:'Gestor de pasta',ativo:true,dashs:'todos'}, 'margem'),
  escopo_({perfil:'Administrativo',ativo:true,dashs:'todos'}, 'margem'),
  escopo_({perfil:'Gestor',ativo:false,dashs:'todos'}, 'margem'),
  escopo_({perfil:'Coordenador(a)',ativo:true,dashs:'painel'}, 'margem'),
  escopo_({perfil:'Coordenador(a)',ativo:true,dashs:'painel,margem'}, 'margem'),
  escopo_({email:gestor.email,perfil:'Gestor',ativo:true,dashs:'todos'}, 'margem'),
  escopo_({email:tecnico.email,perfil:'Técnico',ativo:true,dashs:'todos'}, 'margem'),
  // Técnico vê todos os clientes no CRIA desde 21/12/2026 (Fael; PR leite-dashs #128): a Margem não muda isso.
  escopo_({email:tecnico.email,perfil:'Técnico',ativo:true,dashs:'todos',carteira:'Carteira'}, 'cria'),
  margemV10Route_(pedido).revision,
  margemV10Route_(pedido).ok,
  margemV10Route_({...gestor,op:'load'}).params[area].target,
  margemV10Route_({...pedido,revision:1,value:{target:25}}).revision,
  margemV10Route_({...pedido,kind:'actions',value:[{id:'a-1',title:'Ação',sku:'SKU',opportunity:'Teste',owner:'Responsável',due:'2027-01-01',impact:123,status:'Concluída',result:'Acompanhado',notes:'Texto'}]}).revision,
  margemV10Route_({...gestor,op:'load'}).actions[area][0].result
];
`, ctx);
assert.deepEqual(Array.from(ctx.resultados), [false, false, true, 'todos', null, null, null, 'todos', 'todos', null, 'todos', 1, false, 30, 2, 1, 'Acompanhado']);
assert.equal(Object.keys(kv).length, 3);
props.delete('MARGEM_ATIVA');
assert.equal(vm.runInContext("margemV10Route_({...gestor,op:'load'}).ok", ctx), false);
props.set('MARGEM_ATIVA', 'SIM');
if (base) {
  const captura = ctx.margemV10LoadPrices_(true);
  assert.equal(captura.ok, true);
  assert.ok(Object.keys(captura.price).length >= 5);
  assert.ok(Object.keys(captura.bull).length >= 50);
  assert.equal(rows.length, 2);
  const ultimaVerificacao = ctx.margemV10LoadPrices_(true);
  assert.equal(rows.length, 2);
  falha = true;
  const anterior = ctx.margemV10LoadPrices_(true);
  assert.equal(anterior.stale, true);
  assert.equal(anterior.at, ultimaVerificacao.at);
  assert.deepEqual(anterior.bull, captura.bull);
  console.log('Lista oficial lida no teste', Object.keys(captura.price).length, Object.keys(captura.bull).length, 'conflitos', captura.conflicts.length);
}
console.log('Permissões, histórico de revisões, gravação e conflito passaram.');
