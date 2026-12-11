/* Margem de Produtos Leite. Carregada pelo mesmo projeto de Apps Script do portal. */
var MARGEM_V10_LISTA='1JBtcyqoB5uItjynrUzD8Kk9wuMjiKTVJC8dZJF74oV8';
var MARGEM_V10_AREAS=['Leite Europeu','Leite Tropical','Neonatos','Transição e Reprodução'];
function margemV10Pode_(u) {
  if (!u || !u.ativo || !/^(gestora?|gerente)(?:\s|\(|$)/i.test(u.perfil.trim())
      || ['total', 'pasta'].indexOf(papel_(u)) < 0) return false;
  if (u.dashs !== 'todos' && u.dashs.split(',').indexOf('margem') < 0) return false;
  var permitido = PropertiesService.getScriptProperties().getProperty('MARGEM_USUARIOS') || '';
  return permitido.split(',').map(norm_).indexOf(u.email) >= 0;
}

function margemV10User_(x) {
  var u = sessaoValida_(x.email, x.token, x.expires);
  if (!margemV10Pode_(u)) return null;
  var k = chaves_().margem;
  return k && k.todos && k.todos.k && k.todos.f ? u : null;
}
function margemV10Date_(x) {
  if (x instanceof Date) return Utilities.formatDate(x, 'America/Sao_Paulo', 'yyyy-MM-dd');
  if (typeof x === 'number' && x > 0) return new Date(Date.UTC(1899, 11, 30) + x * 86400000).toISOString().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(String(x)) ? String(x) : '';
}

function margemV10Price_(x) {
  return typeof x === 'number' && isFinite(x) && x >= 0 ? x : 0;
}

function margemV10Code_(x) {
  var sku = String(x || '').trim().toUpperCase();
  return /^11[A-Z]{2}\d+[A-Z]*$/.test(sku) ? '0' + sku : sku;
}

function margemV10Rows_(ss, name, required) {
  var sh = ss.getSheetByName(name);
  if (!sh) throw Error('Aba ausente: ' + name);
  var rows = sh.getDataRange().getValues(), headers = rows.shift();
  required.forEach(function (k) {
    if (headers.indexOf(k) < 0) throw Error('Campo ausente: ' + k);
  });
  return rows.map(function (r) {
    var obj = Object.create(null);
    headers.forEach(function (k, i) { obj[k] = r[i]; });
    return obj;
  }).filter(function (r) { return String(r.Status).trim() === 'Ativo'; });
}

function margemV10Parse_(ss) {
  var price = {}, bull = {}, blocked = new Set(), tiers = new Map();
  var money = margemV10Price_, date = margemV10Date_, code = margemV10Code_;
  ['Neonatos', 'ID_Transicao'].forEach(function (name) {
    var rows = margemV10Rows_(ss, name, ['Status', 'Codigo', 'Produto', 'Perfil', 'Faixa',
      'Preco_Base', 'IPI_%', 'Preco_Publicado', 'Promo_Preco', 'Promo_Inicio', 'Promo_Fim',
      'Validade', 'Linha', 'Qtd_Min', 'Qtd_Max']);
    rows.forEach(function (r) {
      var sku = code(r.Codigo);
      if (!/^[A-Z0-9_\- ]{1,80}$/.test(sku) || !money(r.Preco_Base)) return;
      var t = [String(r.Perfil), String(r.Faixa), money(r.Preco_Base), money(r['IPI_%']),
        money(r.Preco_Publicado), money(r.Promo_Preco), date(r.Promo_Inicio), date(r.Promo_Fim),
        date(r.Validade), String(r.Linha), money(r.Qtd_Min), money(r.Qtd_Max), String(r.Produto),
        name === 'Neonatos' ? 'Neonatos' : 'Transição e Reprodução'];
      var id = JSON.stringify([sku, t[0], t[10], t[11], t[9]]);
      var bruto = JSON.stringify(t);
      if (tiers.has(id)) {
        if (tiers.get(id) !== bruto) blocked.add(sku);
        return;
      }
      tiers.set(id, bruto);
      (price[sku] || (price[sku] = [])).push(t);
    });
  });
  ['Leite_Europeu', 'Leite_Tropical'].forEach(function (name) {
    var rows = margemV10Rows_(ss, name, ['Status', 'Nome', 'Raca', 'Codigo_Comercial_Conv',
      'Codigo_Comercial_Sex', 'Conv_Lista', 'Sex_Lista', 'Conv_Prom', 'Sex_Prom', 'Promo_Inicio', 'Promo_Fim',
      'Conv_Situacao_Padronizada', 'Sex_Situacao_Padronizada', 'Conv_Qtd_Min_Promo', 'Sex_Qtd_Min_Promo']);
    rows.forEach(function (r) {
      [['Conv', 'Convencional'], ['Sex', 'Sexado']].forEach(function (tipo) {
        var k = tipo[0], sku = code(r['Codigo_Comercial_' + k]);
        var lista = money(r[k + '_Lista']), promo = money(r[k + '_Prom']);
        if (!/^[A-Z0-9_\- ]{1,80}$/.test(sku) || (!lista && !promo)) return;
        var t = [String(r.Nome), String(r.Raca), tipo[1], lista, promo, date(r.Promo_Inicio),
          date(r.Promo_Fim), String(r[k + '_Situacao_Padronizada'] || ''), money(r[k + '_Qtd_Min_Promo']),
          String(r.Promo_Publico || ''), money(r[k + '_Preco_Vigente']), name.replace('_', ' ')];
        if (bull[sku] && JSON.stringify(bull[sku]) !== JSON.stringify(t)) blocked.add(sku);
        else bull[sku] = t;
      });
    });
  });
  blocked.forEach(function (sku) { delete price[sku]; delete bull[sku]; });
  if (Object.keys(price).length < 5 || Object.keys(bull).length < 50) throw Error('Lista incompleta.');
  return { price: price, bull: bull, conflicts: Array.from(blocked).sort() };
}

function margemV10HistoricoPrecos_() {
  var ss = planilhaGestao_();
  var sh = ss.getSheetByName('Margem · Histórico de preços');
  if (!sh) {
    sh = ss.insertSheet('Margem · Histórico de preços');
    sh.appendRow(['capturado_em', 'hash', 'partes', 'JSON']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function margemV10UltimoPreco_(sh) {
  if (sh.getLastRow() < 2) return null;
  var v = sh.getRange(sh.getLastRow(), 1, 1, sh.getLastColumn()).getValues()[0];
  if (!Number.isInteger(v[2]) || v[2] < 1 || v[2] > v.length - 3) return null;
  return { at: new Date(v[0]).toISOString(), hash: v[1], raw: v.slice(3, 3 + v[2]).join('') };
}

function margemV10LoadPrices_(force) {
  return comTrava_(function () {
    var sh = margemV10HistoricoPrecos_(), ultimo = margemV10UltimoPreco_(sh);
    var props = PropertiesService.getScriptProperties();
    var checked = props.getProperty('MARGEM_PRECOS_VERIFICADO_EM') || '';
    var stale = false;
    if (force || !ultimo || Date.now() - Date.parse(checked || 0) >= 30 * 60000) {
      try {
        var lista = margemV10Parse_(SpreadsheetApp.openById(MARGEM_V10_LISTA));
        var raw = JSON.stringify(lista);
        var hash = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw));
        var agora = new Date();
        if (!ultimo || hash !== ultimo.hash) {
          var partes = raw.match(/[\s\S]{1,35000}/g);
          sh.getRange(sh.getLastRow() + 1, 1, 1, partes.length + 3)
            .setValues([[agora, hash, partes.length].concat(partes)]);
          SpreadsheetApp.flush();
          ultimo = { at: agora.toISOString(), hash: hash, raw: raw };
        }
        checked = agora.toISOString();
        props.setProperty('MARGEM_PRECOS_VERIFICADO_EM', checked);
      } catch (err) {
        console.error('Falha ao atualizar a lista oficial de Margem: ' + String(err.message || err));
        stale = true;
        if (!ultimo) return { ok: false, error: 'Lista oficial indisponível e sem captura anterior.' };
      }
    }
    var payload = JSON.parse(ultimo.raw);
    payload.asof = Utilities.formatDate(new Date(checked || ultimo.at), 'America/Sao_Paulo', 'yyyy-MM-dd');
    payload.at = checked || ultimo.at;
    payload.stale = stale;
    payload.ok = true;
    return payload;
  });
}

function margemV10CapturarHistorico() {
  var p = margemV10LoadPrices_(true);
  if (!p.ok || p.stale) throw Error('Não foi possível atualizar a lista oficial de Margem.');
}

function margemV10InstalarHistorico() {
  margemV10CapturarHistorico();
  if (!ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'margemV10CapturarHistorico';
  })) {
    ScriptApp.newTrigger('margemV10CapturarHistorico').timeBased().everyHours(1).create();
  }
}

var MARGEM_LIMITES = {
  target: 80, minimum: 80, freight: 30, decline: 100, financeRate: 100,
  campaignDiscount: 99, campaignCash: 100, campaignBonus: 100, campaignGrowth: 1000
};

function margemV10Numero_(x, max, minimo) {
  return typeof x === 'number' && isFinite(x) && x >= (minimo || 0) && x <= max;
}

function margemV10Texto_(x, limite, obrigatorio) {
  return typeof x === 'string' && x.length <= limite && (!obrigatorio || x.trim().length > 0);
}

function margemV10Objeto_(x) {
  return x && typeof x === 'object' && !Array.isArray(x);
}

function margemV10Valid_(kind, v) {
  if (kind === 'params') {
    if (!margemV10Objeto_(v) || Object.keys(v).some(function (k) {
      return k !== 'items' && (!Object.prototype.hasOwnProperty.call(MARGEM_LIMITES, k)
        || !margemV10Numero_(v[k], MARGEM_LIMITES[k], k === 'decline' ? .01 : 0));
    })) return false;
    if (v.minimum != null && v.minimum > (v.target == null ? 25 : v.target)) return false;
    if (!v.items) return true;
    return margemV10Objeto_(v.items) && Object.keys(v.items).every(function (sku) {
      if (!/^[A-Z0-9_\- ]{1,80}$/.test(sku)) return false;
      var item = v.items[sku];
      return margemV10Objeto_(item) && Object.keys(item).every(function (f) {
        var x = item[f];
        if (f === 'note' || f === 'updated') return margemV10Texto_(x, 500);
        if (['price', 'cost', 'tax', 'comm'].indexOf(f) < 0) return false;
        return x === '' || margemV10Numero_(x, f === 'tax' || f === 'comm' ? 100 : 1e9);
      });
    });
  }
  if (kind !== 'actions' || !Array.isArray(v) || v.length > 100) return false;
  var ids = new Set();
  var campos = ['id', 'title', 'owner', 'due', 'status', 'impact', 'sku', 'opportunity', 'notes', 'result'];
  return v.every(function (a) {
    if (!margemV10Objeto_(a) || Object.keys(a).some(function (k) { return campos.indexOf(k) < 0; })
        || !/^[\w-]{1,100}$/.test(a.id) || ids.has(a.id)) return false;
    ids.add(a.id);
    var d = new Date(a.due + 'T00:00:00Z');
    return margemV10Texto_(a.title, 180, true) && margemV10Texto_(a.owner, 100, true)
      && /^\d{4}-\d{2}-\d{2}$/.test(a.due) && isFinite(d.getTime()) && d.toISOString().slice(0, 10) === a.due
      && ['Aberta', 'Em andamento', 'Concluída', 'Cancelada'].indexOf(a.status) >= 0
      && (a.impact === null || margemV10Numero_(a.impact, 1e12))
      && margemV10Texto_(a.sku || '', 80) && margemV10Texto_(a.opportunity || '', 240)
      && margemV10Texto_(a.notes || '', 1200) && margemV10Texto_(a.result || '', 1200);
  });
}

function margemV10Records_() {
  var registros = kvTodos_('margem').valores;
  var atual = {};
  Object.keys(registros).forEach(function (chave) {
    var prefixo = chave.split(':').slice(0, 3).join(':');
    var r = registros[chave];
    if (prefixo.indexOf('margem:') !== 0 || !r || !Number.isInteger(r.revision)) return;
    if (!atual[prefixo] || atual[prefixo].revision < r.revision) atual[prefixo] = r;
  });
  return atual;
}

function margemV10Route_(x) {
  var u = margemV10User_(x);
  if (!u) return { ok: false, error: 'Acesso restrito à gestão autorizada de Margem.' };
  if (x.op === 'prices') return margemV10LoadPrices_(false);
  if (x.op === 'load') return comTrava_(function () {
    var o = { ok: true, params: {}, actions: {}, revisions: {} };
    var r = margemV10Records_();
    MARGEM_V10_AREAS.forEach(function (a) {
      ['params', 'actions'].forEach(function (k) {
        var d = r['margem:' + a + ':' + k];
        if (!d) return;
        o[k][a] = d.value;
        o.revisions[a + '|' + k] = d.revision;
      });
    });
    return o;
  });
  if (x.op !== 'save' || MARGEM_V10_AREAS.indexOf(x.area) < 0
      || !Number.isInteger(x.revision) || x.revision < 0 || !margemV10Valid_(x.kind, x.value)) {
    return { ok: false, error: 'Pedido inválido.' };
  }
  if (JSON.stringify(x.value).length > 44000) return { ok: false, error: 'Configuração excede o limite de armazenamento.' };
  return comTrava_(function () {
    var chave = 'margem:' + x.area + ':' + x.kind;
    var anterior = margemV10Records_()[chave];
    var revisao = anterior ? anterior.revision : 0;
    if (x.revision !== revisao) return { ok: false, error: 'A configuração mudou. Recarregue antes de salvar.' };
    var novo = { value: x.value, revision: revisao + 1, at: new Date().toISOString(), by: u.email };
    kvPut_('margem', chave + ':' + novo.revision, novo);
    SpreadsheetApp.flush();
    return { ok: true, revision: novo.revision };
  });
}
