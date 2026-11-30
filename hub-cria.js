/* Dashs Leite Alta — cadastro ao vivo do Alta CRIA Hub no dash CRIA.
 * Ao abrir o dash CRIA, busca os clientes no Hub (com a sessão do Hub deste navegador)
 * e aplica por cima da base embutida: clientes novos entram, dados de cadastro
 * atualizados no Hub valem, e quem saiu no Hub vai para Saídas. Vendas não mudam.
 * Nada do Hub fica salvo neste repositório: chega só na hora, para quem está logado. */
(function (g) {
  var HUB_API = 'https://script.google.com/macros/s/AKfycbwRiEIMm6vdmcO4PW0G9Wke3DH4960vr8qWljWvK5EDuu81_TSBX_1figSTqlzRACZGDQ/exec';
  var HUB_URL = 'https://altaleite.github.io/cadastro-alta-cria/hub/';
  var GANCHO = '  const salesRaw=lsGet(LS.sales)||baseSales();';
  var FLAG = "cf.textContent=imp?'base salva no navegador':'base embutida 2026';";

  // Busca os clientes no Hub. Nunca falha: devolve um status.
  function buscar() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem('altaCriaHub.session') || 'null'); } catch (e) {}
    if (!s || !s.token) return Promise.resolve({ status: 'sem-sessao' });
    var ctrl = g.AbortController ? new AbortController() : null;
    var t = ctrl ? setTimeout(function () { ctrl.abort(); }, 25000) : null;
    return fetch(HUB_API, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'clientes_dash', token: s.token }), signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) { return r.json(); }).then(function (d) {
      clearTimeout(t);
      if (d.ok) return { status: 'ok', clientes: d.clientes, em: d.em };
      return { status: d.error === 'sessao' ? 'sem-sessao' : 'erro' };
    }).catch(function () { clearTimeout(t); return { status: 'erro' }; });
  }

  // Roda DENTRO do dash (vai como texto para o HTML). Mexe só em clients e saidas.
  function aplicarHub(clients, saidas) {
    var H = window.HUB_CRIA;
    if (!H || H.status !== 'ok') {
      window.HUB_CRIA_MSG = !H ? '' : H.status === 'sem-sessao'
        ? ' · sem o Hub: entre no Alta CRIA Hub neste navegador para ver os clientes novos'
        : ' · Hub indisponível agora: mostrando só a base embutida';
      return;
    }
    var CAMPOS = ['cliente', 'fazenda', 'municipio', 'estado', 'regional', 'tecnico', 'vip', 'altaIntegra',
      'contato1', 'tel1', 'cargo1', 'contato2', 'tel2', 'cargo2', 'email', 'entrada', 'obs'];
    function num(v) {
      var s = String(v == null ? '' : v).trim(); if (!s) return '';
      var n = Number(s.replace(/\./g, '').replace(',', '.')); return isFinite(n) ? n : s;
    }
    function idx(a) { var m = {}; (a || []).forEach(function (c, i) { m[String(c.codigo)] = i; }); return m; }
    var ci = idx(clients), si = idx(saidas), novos = 0, atu = 0, sai = 0;
    H.clientes.forEach(function (h) {
      var id = String(h.id || '').trim(); if (!id) return;
      var extra = {}; try { extra = JSON.parse(h.dados || '{}') || {}; } catch (e) {}
      var antes = ci[id] != null ? clients[ci[id]] : (si[id] != null ? saidas[si[id]] : null);
      var x = Object.assign({}, extra, antes || {});
      CAMPOS.forEach(function (k) { if (k in h) x[k] = h[k] == null ? '' : h[k]; });
      x.codigo = id; x.vacasLact = num(h.vacasLact); x.leiteDia = num(h.leiteDia);
      if (typeof x.vacasLact === 'number' && typeof x.leiteDia === 'number' && x.vacasLact) x.mediaVaca = x.leiteDia / x.vacasLact;
      if (h.status === 'saida') {
        x.saidaEm = h.saidaEm || x.saidaEm || ''; x.motivo = h.motivoSaida || x.motivo || '';
        if (ci[id] != null) { clients.splice(ci[id], 1); ci = idx(clients); sai++; }
        if (saidas) { if (si[id] != null) saidas[si[id]] = x; else saidas.push(x); si = idx(saidas); }
      } else {
        if (ci[id] != null) { clients[ci[id]] = x; atu++; } else { clients.push(x); ci[id] = clients.length - 1; novos++; }
        if (saidas && si[id] != null) { saidas.splice(si[id], 1); si = idx(saidas); }
      }
    });
    window.HUB_CRIA_MSG = ' · cadastro ao vivo do Hub' + (novos ? ' (' + novos + ' novo' + (novos > 1 ? 's' : '') + ')' : '') + (sai ? ', ' + sai + ' saída' + (sai > 1 ? 's' : '') : '');
  }

  // Roda DENTRO do dash: quando alguém marca ou tira a estrela de VIP, grava no Hub.
  // Se não conseguir gravar, desfaz a marcação e avisa, para os dois nunca ficarem diferentes.
  function ligarVipHub() {
    if (typeof window.ciToggleVip !== 'function' || window.ciToggleVip._hub) return;
    var orig0 = window.ciToggleVip;
    var orig = function (c) { try { orig0(c); } catch (e) { console.warn('VIP', e); } };
    var noHub = {};
    ((window.HUB_CRIA && window.HUB_CRIA.clientes) || []).forEach(function (h) { noHub[String(h.id || '').trim()] = 1; });
    var f = function (c) {
      var H = window.HUB_CRIA;
      if (!H || H.status !== 'ok') {
        alert('Para marcar VIP, o dash precisa estar ligado ao Alta CRIA Hub. Entre no Hub neste navegador e abra o dash de novo:\n' + window.HUB_CRIA_URL);
        return;
      }
      var id = String(c && c.codigo || '').trim();
      if (!noHub[id]) { alert('Este cliente ainda não está no Alta CRIA Hub. Cadastre ou aprove pelo Hub primeiro:\n' + window.HUB_CRIA_URL); return; }
      orig(c);
      var s = null; try { s = JSON.parse(localStorage.getItem('altaCriaHub.session') || 'null'); } catch (e) {}
      function desfaz(msg) { orig(c); alert(msg + ' Desfiz a marcação de VIP para o dash e o Hub continuarem iguais.'); }
      if (!s || !s.token) return desfaz('Sua sessão do Hub acabou.');
      fetch(window.HUB_CRIA_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'save_cliente', token: s.token, cliente: { id: id, vip: c.vip } }) })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (!d.ok) desfaz('Não consegui salvar no Hub (' + (d.message || d.error) + ').'); })
        .catch(function () { desfaz('Sem conexão com o Hub.'); });
    };
    f._hub = 1; window.ciToggleVip = f;
  }

  // Encaixa o cadastro do Hub no HTML do dash antes de abrir.
  function aplicar(html, hub) {
    if (html.indexOf(GANCHO) < 0) { console.warn('Hub: gancho não encontrado no dash; abrindo sem o cadastro do Hub.'); return html; }
    var dados = JSON.stringify(hub).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    var bloco = '<script>window.HUB_CRIA=' + dados + ';window.HUB_CRIA_URL=' + JSON.stringify(HUB_URL) + ';window.HUB_CRIA_API=' + JSON.stringify(HUB_API) + ';' + aplicarHub.toString() + ligarVipHub.toString() +
      "document.addEventListener('DOMContentLoaded',ligarVipHub);" + '<\/script>' +
      // Com o Hub ativo, o aviso antigo "Cadastro alterado... gere o arquivo" não vale mais: o cadastro já fica salvo no Hub.
      (hub && hub.status === 'ok' ? '<style>#clDirty{display:none!important}</style>' : '');
    var i = html.indexOf('<head>');
    html = i >= 0 ? html.slice(0, i + 6) + bloco + html.slice(i + 6) : bloco + html;
    html = html.replace(GANCHO, '  try{aplicarHub(clients,state.saidas);}catch(e){console.warn("Hub",e);}\n' + GANCHO);
    if (html.indexOf(FLAG) >= 0) html = html.replace(FLAG, FLAG.replace(/;$/, '') + "+(window.HUB_CRIA_MSG||'');");
    return html;
  }

  g.HubCria = { buscar: buscar, aplicar: aplicar, _aplicarHub: aplicarHub, _ligarVipHub: ligarVipHub };
})(window);
