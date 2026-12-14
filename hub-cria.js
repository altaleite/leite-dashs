/* Dashs Leite Alta — cadastro ao vivo do Alta CRIA Hub no dash CRIA (dash só leitura).
 * O Hub é o único lugar onde o cadastro muda. Ao abrir o dash CRIA, a lista vem do
 * servidor de login dos dashs (ação hub_cria), já cortada pela carteira de quem abriu,
 * para todos os perfis. Se o servidor ainda não tiver essa ação, usa o caminho antigo
 * (sessão do Hub neste navegador, só Gestor/Técnico).
 * No dash: clientes novos entram, dados de cadastro do Hub valem, Saída vai para Saídas,
 * Excluído e Candidato somem, e quem não existe mais no Hub sai. Vendas não mudam.
 * Nada do Hub fica salvo neste repositório: chega só na hora, para quem está logado. */
(function (g) {
  var HUB_API = 'https://script.google.com/macros/s/AKfycbwRiEIMm6vdmcO4PW0G9Wke3DH4960vr8qWljWvK5EDuu81_TSBX_1figSTqlzRACZGDQ/exec';
  var HUB_URL = 'https://altaleite.github.io/cadastro-alta-cria/hub/';

  function comTempo(p, ms) {
    return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error('tempo')); }, ms); })]);
  }

  // Caminho principal: servidor de login dos dashs. Devolve null se o servidor ainda não tem a ação.
  function buscarLogin() {
    var s = g.LeiteAuth && LeiteAuth.getSession && LeiteAuth.getSession();
    if (!s) return Promise.resolve(null);
    var url = LeiteAuth.APPS_SCRIPT_URL + '?action=hub_cria&email=' + encodeURIComponent(s.email) +
      '&token=' + encodeURIComponent(s.token) + '&expires=' + encodeURIComponent(s.expires);
    return comTempo(fetch(url).then(function (r) { return r.json(); }), 25000).then(function (d) {
      if (d && d.ok && d.clientes) return { status: 'ok', clientes: d.clientes, ids: d.ids || null, completo: !!d.completo, em: d.em, via: 'login' };
      if (d && /desconhecida/.test(d.error || '')) return null;      // Apps Script dos dashs ainda sem a ação
      return { status: 'erro' };
    }).catch(function () { return { status: 'erro' }; });
  }

  // Caminho antigo: sessão do Hub neste navegador. Nunca falha: devolve um status.
  function buscarHub() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem('altaCriaHub.session') || 'null'); } catch (e) {}
    if (!s || !s.token) return Promise.resolve({ status: 'sem-sessao' });
    return comTempo(fetch(HUB_API, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'clientes_dash', token: s.token })
    }).then(function (r) { return r.json(); }), 25000).then(function (d) {
      if (d.ok) return { status: 'ok', clientes: d.clientes, em: d.em, via: 'hub' };
      return { status: d.error === 'sessao' ? 'sem-sessao' : 'erro' };
    }).catch(function () { return { status: 'erro' }; });
  }

  // perfil: perfil do login dos dashs. Distrital/Regional não usam o Hub no caminho antigo.
  function buscar(perfil) {
    return buscarLogin().then(function (r) {
      if (r) return r;
      if (/^(distrital|regional)/i.test(perfil || '')) return { status: 'sem-servidor' };
      return buscarHub();
    });
  }

  // Roda DENTRO do dash (vai como texto para o HTML). Mexe só em clients e saidas.
  function aplicarHub(clients, saidas) {
    var H = window.HUB_CRIA;
    if (!H || H.status !== 'ok') {
      window.HUB_CRIA_MSG = !H ? '' : H.status === 'sem-sessao'
        ? ' · sem o Hub: entre no Alta CRIA Hub neste navegador para ver o cadastro atualizado'
        : ' · Hub indisponível agora: mostrando o cadastro da última atualização';
      return;
    }
    var CAMPOS = ['cliente', 'fazenda', 'municipio', 'estado', 'regional', 'tecnico', 'vip', 'altaIntegra',
      'contato1', 'tel1', 'cargo1', 'contato2', 'tel2', 'cargo2', 'email', 'entrada', 'obs', 'cpfCnpj'];
    var FORA = { excluido: 1, candidato: 1 };   // não aparecem no dash
    function num(v) {
      var s = String(v == null ? '' : v).trim(); if (!s) return '';
      var n = Number(s.replace(/\./g, '').replace(',', '.')); return isFinite(n) ? n : s;
    }
    function idx(a) { var m = {}; (a || []).forEach(function (c, i) { m[String(c.codigo)] = i; }); return m; }
    function tira(a, id) { if (!a) return false; for (var i = a.length - 1; i >= 0; i--) if (String(a[i].codigo) === id) { a.splice(i, 1); return true; } return false; }
    var ci = idx(clients), si = idx(saidas), novos = 0, sai = 0, fora = 0;
    H.clientes.forEach(function (h) {
      var id = String(h.id || '').trim(); if (!id) return;
      if (FORA[h.status]) { if (tira(clients, id)) fora++; tira(saidas, id); ci = idx(clients); si = idx(saidas); return; }
      var extra = {}; try { extra = JSON.parse(h.dados || '{}') || {}; } catch (e) {}
      var antes = ci[id] != null ? clients[ci[id]] : (si[id] != null ? saidas[si[id]] : null);
      var envio = (extra.formulario && extra.formulario['Envio de dados']) || extra.software;
      delete extra.formulario; delete extra.linhaFormulario;
      var x = Object.assign({}, extra, antes || {});
      CAMPOS.forEach(function (k) { if (k in h) x[k] = h[k] == null ? '' : h[k]; });
      if (String(envio || '').trim()) x.software = String(envio).trim();
      if (Array.isArray(extra.stake) && extra.stake.length) x.stake = extra.stake;   // stakeholders do Hub valem
      x.codigo = id; x.vacasLact = num(h.vacasLact); x.leiteDia = num(h.leiteDia);
      if (typeof x.vacasLact === 'number' && typeof x.leiteDia === 'number' && x.vacasLact) x.mediaVaca = x.leiteDia / x.vacasLact;
      if (h.status === 'saida') {
        x.saidaEm = h.saidaEm || x.saidaEm || ''; x.motivo = h.motivoSaida || x.motivo || '';
        if (ci[id] != null) { clients.splice(ci[id], 1); ci = idx(clients); sai++; }
        if (saidas) { if (si[id] != null) saidas[si[id]] = x; else saidas.push(x); si = idx(saidas); }
      } else {
        if (ci[id] != null) clients[ci[id]] = x; else { clients.push(x); ci[id] = clients.length - 1; novos++; }
        if (saidas && si[id] != null) { saidas.splice(si[id], 1); si = idx(saidas); }
      }
    });
    // O Hub manda: quem não existe mais no Hub (ou está Excluído/Candidato) sai do dash.
    // "ids" traz todos os códigos do Hub; sem ele, só vale quando a lista é completa (Gestor).
    var todos = null;
    if (H.ids && H.ids.length) { todos = {}; H.ids.forEach(function (p) { todos[String(p[0]).trim()] = p[1]; }); }
    else if (H.via === 'hub' && H.clientes.length) { todos = {}; H.clientes.forEach(function (h) { todos[String(h.id).trim()] = h.status; }); }
    if (todos) {
      [clients, saidas].forEach(function (a) {
        if (!a) return;
        for (var i = a.length - 1; i >= 0; i--) {
          var st = todos[String(a[i].codigo)];
          if (st === undefined || FORA[st]) { a.splice(i, 1); fora++; }
        }
      });
    }
    window.HUB_CRIA_MSG = ' · cadastro ao vivo do Hub' + (novos ? ' (' + novos + ' novo' + (novos > 1 ? 's' : '') + ')' : '') +
      (sai ? ', ' + sai + ' saída' + (sai > 1 ? 's' : '') : '') + (fora ? ', ' + fora + ' fora do Hub' : '');
  }

  // Roda DENTRO do dash: o dash é só leitura. Tudo que mudaria o cadastro (ficha, VIP,
  // saída, stakeholders) manda a pessoa para o Alta CRIA Hub, que é onde o cadastro vive.
  function somenteLeitura() {
    var W = window;
    function aviso(oque) {
      alert('O dash CRIA é só para consulta. Para mudar ' + oque + ', use o Alta CRIA Hub:\n' + W.HUB_CRIA_URL);
    }
    var trocas = {
      ciToggleVip: function () { aviso('o VIP'); },
      vipToggle: function () { aviso('o VIP'); },
      clCommit: function () { aviso('a ficha do cliente'); },
      clSaveOut: function () { aviso('a saída do cliente'); },
      clDelOut: function () { aviso('a saída do cliente'); },
      clToOut: function () { aviso('a saída do cliente'); },
      clFichaDirty: function () { return false; }
    };
    Object.keys(trocas).forEach(function (k) { if (typeof W[k] === 'function') W[k] = trocas[k]; });
    if (typeof W.skOpen === 'function') {
      var sk = W.skOpen;
      W.skOpen = function (obj, editable, onChange) { return sk(obj, false, onChange); };
    }
  }

  // Encaixa o cadastro do Hub no HTML do dash antes de abrir. Também deixa o dash só leitura.
  function aplicar(html, hub) {
    // linha "const salesRaw=...baseSales();" do carregamento da base (as versões mudam o começo dela)
    var gancho = /\n([ \t]*)const salesRaw=((?:lsGet\(LS\.sales\)\|\|)?baseSales\(\);)/;
    var temHub = hub && hub.status;
    var dados = JSON.stringify(hub || null).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    var bloco = '<script>window.HUB_CRIA=' + dados + ';window.HUB_CRIA_URL=' + JSON.stringify(HUB_URL) + ';' +
      aplicarHub.toString() + somenteLeitura.toString() +
      "document.addEventListener('DOMContentLoaded',somenteLeitura);" + '<\/script>';
    var i = html.indexOf('<head>');
    html = i >= 0 ? html.slice(0, i + 6) + bloco + html.slice(i + 6) : bloco + html;
    if (temHub) {
      if (gancho.test(html)) html = html.replace(gancho, '\n$1try{aplicarHub(clients,state.saidas);}catch(e){console.warn("Hub",e);}\n$1const salesRaw=$2');
      else console.warn('Hub: gancho não encontrado no dash; abrindo sem o cadastro do Hub.');
      html = html.replace(/cf\.textContent=((?:imp|hasSales)\?'[^']*':'[^']*');/, "cf.textContent=($1)+(window.HUB_CRIA_MSG||'');");
    }
    return html;
  }

  g.HubCria = { buscar: buscar, aplicar: aplicar, URL: HUB_URL, _aplicarHub: aplicarHub, _somenteLeitura: somenteLeitura };
})(window);
