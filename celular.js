/* Leite no celular (Fael, 09/12/2026): tela enxuta para o técnico no campo (celular.html).
 * Cashback e consulta de clientes saem do PRÓPRIO dash Cashback (mesma chave e mesmas regras salvas no
 * servidor), calculado num quadro escondido; cadastro, VIP e contatos vêm do Alta CRIA Hub (hub-cria.js). */
(function(g){
  'use strict';
  var FORM_URL = 'https://altaleite.github.io/cadastro-alta-cria/';
  var HUB_URL = 'https://altaleite.github.io/cadastro-alta-cria/hub/';
  var CACHE = 'leiteCelular.v1';
  var SEGS = { queima: ['Aproveita 100%', '#1E7D5A'], quase: ['Aproveita 50–99%', '#7BA33A'], esticar: ['Aproveita 25–49%', '#E0A21E'],
    longe: ['Aproveita menos de 25%', '#D9602B'], semgen: ['Sem sêmen no ano', '#B3261E'], baixo: ['Cash baixo', '#8A94A0'] };
  // Cashback oculto desde 26/12/2026 (dashs.js, CASHBACK_ATE): a tela segue com clientes, compras, contatos e cadastro.
  // As compras continuam vindo do arquivo do Cashback (d.baseCompras), sem mostrar nada de cash.
  var SEM_CASH = LeiteDashs.cashOculto();
  var MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var $ = function(id){ return document.getElementById(id); };
  var S = { d: null, cash: null, hub: null, todos: [], escopo: 'meus', dist: '', q: '', fCli: '', fCash: 'ligar', nCli: 40, nCash: 40 };

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s){ return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function limpo(s){ s = String(s == null ? '' : s).trim(); return /^[.\-–—_\s0]*$/.test(s) ? '' : s; }
  function dig(s){ return String(s || '').replace(/\D/g, ''); }
  // mesma regra do servidor (hubNomeBate_): primeiro nome igual e o nome mais curto contido no mais longo
  function nomeBate(a, b){
    var fora = { DE: 1, DA: 1, DO: 1, DOS: 1, DAS: 1, E: 1 };
    var ta = norm(a).split(' ').filter(function(x){ return x && !fora[x]; }), tb = norm(b).split(' ').filter(function(x){ return x && !fora[x]; });
    if (!ta.length || !tb.length || ta[0] !== tb[0]) return false;
    var c = ta.length <= tb.length ? ta : tb, l = c === ta ? tb : ta;
    return c.every(function(x){ return l.indexOf(x) >= 0; });
  }
  function brl(v){ v = +v || 0; return 'R$ ' + (Math.abs(v) >= 1e6 ? (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi'
    : Math.abs(v) >= 1e4 ? (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' mil' : Math.round(v).toLocaleString('pt-BR')); }
  function brlCheio(v){ return 'R$ ' + Math.round(+v || 0).toLocaleString('pt-BR'); }
  function mesK(k){ return k == null || k < 0 ? '—' : MES[k % 12] + '/' + String(Math.floor(k / 12)).slice(2); }
  function primeiro(n){ n = String(n || '').trim().split(/\s+/)[0] || ''; return n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : ''; }
  function tel(t){ var d = dig(t); if (!d) return null; if (d.length <= 11 && d.indexOf('55') !== 0) d = '55' + d; return d; }
  function carga(t, pct, erro){ var c = $('carga'); c.style.display = t ? 'block' : 'none'; c.classList.toggle('erro', !!erro);
    if (t) $('cargaT').innerHTML = t; if (pct != null) $('cargaB').style.width = pct + '%'; }

  /* ---------- dados ---------- */
  // Roda o dash Cashback (o mesmo .bin, com as regras salvas no servidor) num quadro escondido e lê o resultado
  // que ele mesmo calcula (cashD). Assim os números são exatamente os do dash.
  function calcularCash(html){
    return new Promise(function(ok, falha){
      var fr = document.createElement('iframe');
      fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1;
      fr.style.cssText = 'position:fixed;left:-10000px;top:0;width:1280px;height:900px;border:0;visibility:hidden';
      // o dash não precisa do topo de pré-visualização nem de salvar nada: só calcular
      fr.src = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      document.body.appendChild(fr);
      var t0 = Date.now();
      (function espera(){
        var D = null, w = fr.contentWindow;
        try { D = w && w.eval('typeof cashD!=="undefined"&&cashD&&cashD.act?cashD:null'); } catch (e) {}
        if (D) {
          try {
            var dias = null; try { dias = w.eval('cashDias(' + (+D.Y) + ')'); } catch (e) {}
            var r = extrair(D, dias);
            fr.remove(); ok(r);
          } catch (e) { fr.remove(); falha(e); }
          return;
        }
        if (Date.now() - t0 > 90000) { fr.remove(); return falha(new Error('o cálculo do cashback demorou demais')); }
        setTimeout(espera, 400);
      })();
    });
  }
  function extrair(D, dias){
    var cli = (SEM_CASH ? D.rows : D.act).map(function(c){
      var cad = c.cad || {}, b = c.srcBulls || c.bulls || {}, tours = [], ult = -1, sem = 0;
      Object.keys(b).forEach(function(k){ var x = b[k]; if (!(x.q > 0 && x.v > 0)) return; sem += x.v; if (x.lk > ult) ult = x.lk; tours.push([(x.nome || k) + (x.tipo === 'sex' ? ' (sexado)' : ''), x.q, x.v]); });
      tours.sort(function(a, z){ return z[2] - a[2]; });
      return { n: c.nome, t: c.tecnico || '', d: c.distrital || '', r: c.regional || '', uf: c.estado || cad.estado || '', m: cad.municipio || '',
        doc: dig(cad.cnpj), cat: cad.categoria || '', cria: cad.altaCria === 'Sim', integ: cad.altaIntegra === 'Sim',
        cash: SEM_CASH ? 0 : +c.cash || 0, need: SEM_CASH ? 0 : +c.need || 0, oc: SEM_CASH ? 0 : +c.ocioso || 0, burn: SEM_CASH ? 0 : +c.burn || 0, aprov: SEM_CASH ? 0 : +c.aprov || 0,
        // bY = compras do período que gera cash; sem o cashback, vale o sêmen de leite comprado no ano (eY)
        bY: +(SEM_CASH ? c.eY : c.bY) || 0, seg: SEM_CASH ? '' : c.seg, mg: c.merged ? 1 : 0,
        ult: ult, tours: tours.slice(0, 5), nt: tours.length };
    });
    return { Y: D.Y, wl: D.wl, pct: D.pct, cap: D.cap, dias: dias, cli: cli, em: Date.now() };
  }

  // Guardado só nesta aba (sessionStorage, some ao fechar) por 30 min, como as chaves dos dashs.
  function lerCache(email, k){ try { var c = JSON.parse(sessionStorage.getItem(CACHE + k) || 'null'); if (c && c.email === email && c.ate > Date.now()) return c.v; } catch (e) {} return null; }
  function gravarCache(email, v, k){ try { sessionStorage.setItem(CACHE + k, JSON.stringify({ email: email, ate: Date.now() + 30 * 60e3, v: v })); } catch (e) {} }

  // Lê uma lista publicada no HTML do dash (const NOME=[...]) sem rodar o dash.
  function lerLiteral(html, nome){
    var m = new RegExp('(?:const|let|var)\\s+' + nome + '\\s*=\\s*\\[').exec(html); if (!m) return null;
    var i = m.index + m[0].length - 1, prof = 0, str = false, q = '', j;
    for (j = i; j < html.length; j++) {
      var ch = html[j];
      if (str) { if (ch === '\\') j++; else if (ch === q) str = false; continue; }
      if (ch === '"' || ch === "'") { str = true; q = ch; } else if (ch === '[' || ch === '{') prof++; else if (ch === ']' || ch === '}') { if (--prof === 0) break; }
    }
    return JSON.parse(html.slice(i, j + 1));
  }
  function clientesIntegra(html){
    return (lerLiteral(html, 'BASE_CLIENTS') || []).map(function(c){
      return { n: c.cliente || '', t: c.tecnico || '', m: c.municipio || '', uf: c.estado || '', d: c.distrital || '', r: c.regional || '',
        contato: limpo(c.contato1) || limpo(c.compraContato), tel: limpo(c.tel1) || limpo(c.compraTel), contato2: limpo(c.contato2), tel2: limpo(c.tel2), vacas: +c.vacasLact || 0 };
    });
  }

  function iniciar(){
    var s = LeiteAuth.getSession() || {};
    $('sair').onclick = function(){ LeiteAuth.logout(); LeiteDashs.limpar(); try { sessionStorage.removeItem(CACHE); } catch (e) {} location.href = './'; };
    carga('Verificando sua liberação…', 5);
    LeiteDashs.getKeys(function(e, d){
      if (e) { carga('Não foi possível verificar sua liberação: ' + esc(e) + '. <a href="./">Entrar de novo</a>', 0, true); $('heroSub').textContent = ''; return; }
      S.d = d; S.email = s.email;
      var papel = /^(distrital)/i.test(d.perfil || '') ? 'distrital' : /^regional/i.test(d.perfil || '') ? 'regional'
        : /^(t[eé]cnico|administrativo)/i.test(d.perfil || '') ? 'tecnico' : 'gestor';
      S.papel = papel;
      S.semHub = LeiteDashs.semHub(d.perfil, s.email);   // distrital/regional sem Hub, salvo exceção (dashs.js)
      // Técnico vê o Cashback todo (regra de 07/12), mas começa na própria carteira.
      S.escopo = papel === 'tecnico' && (d.carteira||d.minhaCarteira) ? 'meus' : 'todos';
      montarFixos();
      $('heroOla').textContent = 'Olá, ' + (primeiro(d.nome) || 'tudo bem') + '!';
      $('heroPerfil').textContent = (d.perfil || 'Dashs Leite') + ((d.carteira||d.minhaCarteira) ? ' · ' + (d.carteira||d.minhaCarteira) : '');
      try { LeiteAuth.registrarUso('g:celular'); } catch (x) {}
      var semHub = S.semHub;
      var hubP = (!semHub && d.dashs && d.dashs.cria && window.HubCria) ? HubCria.buscar(d.perfil).catch(function(){ return null; }) : Promise.resolve(null);
      hubP.then(function(h){ if (h && h.status === 'ok') { S.hub = h.clientes || []; juntar(); render(); } });
      // Alta Integra: o cadastro (com técnico e contatos) vem da lista publicada no próprio dash (versão da carteira).
      var ik = d.dashs && d.dashs.integra;
      if (ik) {
        var ci = lerCache(s.email, 'integ');
        (ci ? Promise.resolve(ci) : LeiteDashs.decrypt('integra', ik).then(function(h){ var l = clientesIntegra(h); gravarCache(s.email, l, 'integ'); return l; }))
          .then(function(l){ S.integ = l; juntar(); render(); }).catch(function(x){ console.warn('Integra', x); });
      }
      var key = SEM_CASH ? d.baseCompras : d.dashs && d.dashs.cashback;
      if (!key) { carga(''); $('heroSub').textContent = SEM_CASH ? 'Clientes, contatos e cadastro.' : 'Seu usuário não tem o Cashback liberado. Cadastro e Hub continuam aqui.'; S.cash = { cli: [] }; juntar(); render(); return; }
      var c = lerCache(s.email, SEM_CASH ? 'compras' : 'cash');
      if (c) { S.cash = c; carga(''); juntar(); render(); return; }
      var aj = window.Ajustes ? Ajustes.buscar('cashback') : Promise.resolve(null);
      var baixando = SEM_CASH ? 'Baixando os clientes…' : 'Baixando o Cashback…';
      carga(baixando, 10);
      LeiteDashs.decrypt('cashback', key, function(got, tot){ if (tot) carga(baixando, 10 + Math.round(60 * got / tot)); })
        .then(function(html){ return aj.then(function(a){ try { return a ? Ajustes.aplicar(html, 'cashback', a) : html; } catch (x) { return html; } }); })
        .then(function(html){ carga(SEM_CASH ? 'Somando as compras de cada cliente…' : 'Calculando o cash de cada cliente…', 80); return calcularCash(html); })
        .then(function(r){ S.cash = r; gravarCache(s.email, r, SEM_CASH ? 'compras' : 'cash'); carga(''); juntar(); render(); })
        .catch(function(x){ carga(SEM_CASH ? 'Não consegui carregar as compras dos clientes (' + esc(x && x.message || x) + '). Cadastro e Hub continuam aqui.' : 'Não consegui abrir o Cashback (' + esc(x && x.message || x) + '). <a href="dash.html?d=cashback">Abrir o dash completo</a>', 0, true); S.cash = { cli: [] }; juntar(); render(); });
    });
  }

  // Junta o cashback com o cadastro do Hub (CPF/CNPJ; se não tiver, nome).
  function juntar(){
    var cli = (S.cash && S.cash.cli || []).map(function(c){ return Object.assign({}, c); });
    var porDoc = {}, porNome = {};
    cli.forEach(function(c){ if (c.doc) porDoc[c.doc] = c; porNome[norm(c.n)] = c; });
    // Hub = cadastro único do programa (02/12/2026): com o Hub carregado, "no CRIA" = cliente ativo no Hub
    // (o mesmo número do "Meu dia" do Hub); quem saiu continua na lista, com a etiqueta SAÍDA.
    if (S.hub && S.hub.length) cli.forEach(function(c){ c.cria = false; });
    (S.hub || []).forEach(function(h){
      if (h.status === 'excluido' || h.status === 'candidato') return;
      var doc = dig(h.cpfCnpj), c = (doc && porDoc[doc]) || porNome[norm(h.cliente)];
      var x = { hid: h.id, faz: h.fazenda || '', vip: /^(sim|s|true|1)$/i.test(String(h.vip || '')), contato: limpo(h.contato1), tel: limpo(h.tel1), tel2: limpo(h.tel2),
        contato2: limpo(h.contato2), email: limpo(h.email), hubTec: h.tecnico || '', saida: h.status === 'saida' };
      if (c) { Object.assign(c, x); c.cria = h.status === 'ativo'; }
      else { c = Object.assign({ n: h.cliente || '(sem nome)', t: h.tecnico || '', d: '', r: h.regional || '', uf: h.estado || '', m: h.municipio || '', doc: doc,
        cria: h.status === 'ativo', cash: 0, need: 0, oc: 0, bY: 0, seg: '', ult: -1, tours: [], nt: 0, soHub: true }, x); cli.push(c); porNome[norm(c.n)] = c; }
    });
    (S.integ || []).forEach(function(x){
      var c = porNome[norm(x.n)];
      var y = { integ: true, intTec: x.t, vacas: x.vacas };
      if (!c) { c = { n: x.n, t: '', d: x.d, r: x.r, uf: x.uf, m: x.m, doc: '', cash: 0, need: 0, oc: 0, bY: 0, seg: '', ult: -1, tours: [], nt: 0, soInteg: true }; cli.push(c); porNome[norm(x.n)] = c; }
      Object.assign(c, y);
      if (!c.tel && x.tel) { c.tel = x.tel; c.contato = x.contato; c.tel2 = x.tel2; c.contato2 = x.contato2; }
      if (!c.m) c.m = x.m;
    });
    // Minha carteira (técnico): clientes do programa com o nome dele no Hub (CRIA) ou no cadastro do Integra.
    // O técnico do Cashback é o da venda (outra pessoa), por isso não entra nessa conta.
    var cart = S.d && (S.d.carteira||S.d.minhaCarteira);
    cli.forEach(function(c){ c.meu = !cart || S.papel !== 'tecnico' ? true : !!(c.hid || nomeBate(c.hubTec, cart) || nomeBate(c.intTec, cart) || nomeBate(c.t, cart)); });
    S.todos = cli;
  }
  function noEscopo(){
    return S.todos.filter(function(c){
      if (S.escopo === 'meus' && !c.meu) return false;
      if (S.dist && c.d !== S.dist) return false;
      return true;
    });
  }

  /* ---------- telas ---------- */
  function montarFixos(){
    var d = S.d, link = FORM_URL;
    $('waForm').href = 'https://wa.me/?text=' + encodeURIComponent('Olá! Para entrar no programa Alta CRIA, preencha o cadastro neste link: ' + link);
    $('copiaForm').onclick = function(){ (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function(){ $('copiaForm').textContent = 'Copiado ✓'; },
      function(){ prompt('Copie o link:', link); }); };
    var semHub = S.semHub;
    var hubAc = semHub ? '' :
      '<a class="acao" href="' + HUB_URL + '" target="_blank" rel="noopener"><span class="ic" style="background:#fde9d6">📅</span><b>Meu dia no Hub</b><span>Pendências e próximos contatos.</span></a>' +
      '<a class="acao" href="' + HUB_URL + '" target="_blank" rel="noopener"><span class="ic" style="background:#fde9d6">📋</span><b>Fichas no Hub</b><span>Cadastro, VIP e histórico do cliente.</span></a>';
    $('cadAcoes').innerHTML = hubAc || '<div class="vazio" style="grid-column:1/-1">O Alta CRIA Hub é usado pelos técnicos e pela gestão do programa.</div>';
    var ids = Object.keys(LeiteDashs.CATALOGO).filter(function(k){ return d.dashs && d.dashs[k]; });
    $('dashsLista').innerHTML = ids.map(function(k){ var c = LeiteDashs.CATALOGO[k];
      return '<a class="acao" href="dash.html?d=' + k + '" style="border-left:3px solid ' + c.cor + '"><b>' + esc(c.nome) + '</b><span>Versão completa (melhor no computador).</span></a>'; }).join('') ||
      '<div class="vazio" style="grid-column:1/-1">Nenhum dash liberado para o seu e-mail.</div>';
    $('atalhos').innerHTML =
      '<button class="acao" type="button" data-ir="clientes"><span class="ic">🔎</span><b>Consultar cliente</b><span>' + (SEM_CASH ? 'Compras e contato.' : 'Cash, compras e contato.') + '</span></button>' +
      '<a class="acao" href="' + FORM_URL + '" target="_blank" rel="noopener"><span class="ic" style="background:#fde9d6">➕</span><b>Novo cliente</b><span>Formulário do Alta CRIA.</span></a>' +
      (semHub ? '' : '<a class="acao larga" href="' + HUB_URL + '" target="_blank" rel="noopener"><span class="ic" style="background:#fde9d6">📋</span><span class="tx"><b>Alta CRIA Hub</b><br><span>Fichas, VIP e meu dia.</span></span></a>');
    // escopo: técnico escolhe carteira x todos; gestor/coordenação filtra por distrital
    var escHtml = '';
    if (S.papel === 'tecnico' && (d.carteira||d.minhaCarteira)) escHtml = '<div class="escopo"><button type="button" data-esc="meus">Minha carteira</button><button type="button" data-esc="todos">Todos os clientes</button></div>';
    ['escopoCli', 'escopoCash'].forEach(function(id){ if ($(id)) $(id).innerHTML = escHtml; });
  }
  function montarDistritais(){
    if (S.papel !== 'gestor' || S._dist) return;
    var ds = {}; S.todos.forEach(function(c){ if (c.d) ds[c.d] = 1; });
    var l = Object.keys(ds).sort(); if (l.length < 2) return; S._dist = 1;
    var h = '<select class="sel" data-dist><option value="">Todos os distritais</option>' + l.map(function(x){ return '<option>' + esc(x) + '</option>'; }).join('') + '</select>';
    ['escopoCli', 'escopoCash'].forEach(function(id){ if ($(id)) $(id).innerHTML = h; });
  }

  function cartao(c, modo){
    var sg = SEGS[c.seg] || ['', '#c4cfe0'];
    var sub = [c.m || c.uf, modo === 'cash' ? (c.need ? 'pedido p/ usar tudo ' + brl(c.need) : '') : (c.contato || '')].filter(Boolean).join(' · ');
    var val = modo === 'cash' ? '<b>' + brl(c.cash) + '</b><span>' + (c.oc > 0 ? brl(c.oc) + ' parado' : 'cash') + '</span>'
      : (c.cash > 0 ? '<b>' + brl(c.cash) + '</b><span>cash</span>' : (c.bY > 0 ? '<b>' + brl(c.bY) + '</b><span>' + (SEM_CASH ? 'sêmen ' : 'compras ') + (S.cash.Y || '') + '</span>' : '<span>sem compras</span>'));
    return '<button type="button" class="cli" data-i="' + S.todos.indexOf(c) + '">' + (SEM_CASH ? '' : '<span class="dot" style="background:' + sg[1] + '" title="' + esc(sg[0]) + '"></span>') +
      '<span class="mid"><span class="nm">' + esc(c.n) + (c.vip ? '<span class="tag vip">VIP</span>' : '') + (c.cria ? '<span class="tag cria">CRIA</span>' : '') + (c.integ ? '<span class="tag int">INTEGRA</span>' : '') + '</span>' +
      '<span class="sub" style="display:block">' + esc(sub) + '</span></span><span class="val">' + val + '</span></button>';
  }

  function render(){
    if (!S.d) return;
    montarDistritais();
    document.querySelectorAll('[data-esc]').forEach(function(b){ b.classList.toggle('on', b.dataset.esc === S.escopo); });
    document.querySelectorAll('[data-dist]').forEach(function(s){ s.value = S.dist; });
    var L = noEscopo(), comCash = L.filter(function(c){ return c.cash > 0; });
    var tot = comCash.reduce(function(s, c){ return s + c.cash; }, 0), need = comCash.reduce(function(s, c){ return s + c.need; }, 0),
      oc = comCash.reduce(function(s, c){ return s + c.oc; }, 0);
    var C = S.cash || {};
    var dias = C.dias;
    $('heroResg').innerHTML = dias && !SEM_CASH ? '<div class="resg"><b>' + (dias.fase === 'fim' ? '✓' : dias.n) + '</b><span>' + esc(dias.t) + '</span></div>' : '';
    var nome = S.escopo === 'meus' && (S.d.carteira||S.d.minhaCarteira) ? 'sua carteira' : (S.dist ? 'a carteira de ' + primeiro(S.dist) : 'todos os clientes');
    $('heroSub').textContent = C.cli && C.cli.length ? SEM_CASH ? 'Clientes, compras de sêmen de leite em ' + (C.Y || '') + ' e contatos. Mostrando ' + nome + '.' : 'Cash de ' + Math.round((C.pct || .05) * 100) + '% das compras de ' + (C.wl || '') + '/' + (C.Y || '') + ', usado em até ' + Math.round((C.cap || .3) * 100) + '% do pedido de sêmen. Mostrando ' + nome + '.' : $('heroSub').textContent;
    var compraram = L.filter(function(c){ return c.bY > 0; });
    $('kpis').innerHTML = (SEM_CASH ?
      '<div class="kpi"><small>Sêmen de leite ' + (C.Y || '') + '</small><b>' + brl(compraram.reduce(function(s, c){ return s + c.bY; }, 0)) + '</b><span>' + compraram.length.toLocaleString('pt-BR') + ' clientes compraram</span></div>' :
      '<div class="kpi gold"><small>Cash disponível</small><b>' + brl(tot) + '</b><span>' + comCash.length.toLocaleString('pt-BR') + ' clientes com cash</span></div>' +
      '<div class="kpi gold"><small>Cash parado</small><b>' + brl(oc) + '</b><span>não será usado no ritmo de sempre</span></div>' +
      '<div class="kpi"><small>Pedido p/ usar 100%</small><b>' + brl(need) + '</b><span>em sêmen, no resgate</span></div>') +
      '<div class="kpi"><small>Clientes</small><b>' + L.length.toLocaleString('pt-BR') + '</b><span>' + L.filter(function(c){ return c.vip; }).length + ' VIP · ' + L.filter(function(c){ return c.cria; }).length + ' no CRIA</span></div>';
    if (!SEM_CASH) {
    var lig = comCash.filter(function(c){ return c.oc > 0; }).sort(function(a, b){ return b.oc - a.oc; }).slice(0, 5);
    $('ligarHoje').innerHTML = lig.length ? lig.map(function(c){ return cartao(c, 'cash'); }).join('') : '<div class="vazio">' + (C.cli ? 'Nenhum cliente com cash parado.' : 'Carregando…') + '</div>';
    }
    $('notaFonte').innerHTML = C.cli && C.cli.length ? 'Números do <a href="dash.html?d=cashback">dash Cashback 2026</a> (base Power BI publicada, mesmas regras salvas no servidor)' +
      (S.hub ? '; cadastro, VIP e contatos do Alta CRIA Hub ao vivo.' : '.') + ' "Ligar hoje" = os 5 com mais cash parado.' : '';
    if (SEM_CASH) $('notaFonte').innerHTML = C.cli && C.cli.length ? 'Compras: base de vendas dos dashs, sêmen de leite do ano, devoluções descontadas' + (S.hub ? '; cadastro, VIP e contatos do Alta CRIA Hub ao vivo.' : '.') : '';
    // clientes
    var q = norm(S.q), qd = dig(S.q);
    var F = { '': ['Todos', function(){ return true; }], vip: ['VIP', function(c){ return c.vip; }], cria: ['Alta CRIA', function(c){ return c.cria; }],
      cash: ['Com cash', function(c){ return c.cash > 0; }], sem: [SEM_CASH ? 'Sem sêmen no ano' : 'Sem compra no ano', function(c){ return !(c.bY > 0); }] };
    if (SEM_CASH) delete F.cash;
    $('chipsCli').innerHTML = Object.keys(F).map(function(k){ return '<button type="button" class="chip' + (S.fCli === k ? ' on' : '') + '" data-fcli="' + k + '">' + F[k][0] + '</button>'; }).join('');
    var LC = L.filter(F[S.fCli][1]).filter(function(c){
      if (!q) return true;
      return norm(c.n + ' ' + (c.faz || '') + ' ' + c.m + ' ' + (c.contato || '')).indexOf(q) >= 0 || (qd.length >= 4 && c.doc && c.doc.indexOf(qd) >= 0);
    }).sort(function(a, b){ return (b.vip - a.vip) || (b.cash - a.cash) || (b.bY - a.bY) || a.n.localeCompare(b.n, 'pt'); });
    $('listaCli').innerHTML = LC.length ? LC.slice(0, S.nCli).map(function(c){ return cartao(c, 'cli'); }).join('') +
      (LC.length > S.nCli ? '<button class="mais" type="button" data-mais="cli">Mostrar mais (' + (LC.length - S.nCli).toLocaleString('pt-BR') + ')</button>' : '')
      : '<div class="vazio">' + (S.todos.length ? 'Nenhum cliente encontrado.' : 'Carregando clientes…') + '</div>';
    // cashback (a aba sai da tela quando está oculto)
    if (SEM_CASH) return;
    var seg = {}; Object.keys(SEGS).forEach(function(k){ seg[k] = { n: 0, v: 0 }; });
    comCash.forEach(function(c){ if (seg[c.seg]) { seg[c.seg].n++; seg[c.seg].v += c.cash; } });
    var ks = Object.keys(SEGS).filter(function(k){ return seg[k].n; });
    $('segs').innerHTML = tot ? '<div class="segbar">' + ks.map(function(k){ return '<i style="width:' + (100 * seg[k].v / tot) + '%;background:' + SEGS[k][1] + '"></i>'; }).join('') + '</div>' +
      '<div class="segleg">' + ks.map(function(k){ return '<span><i style="background:' + SEGS[k][1] + '"></i>' + SEGS[k][0] + ': <b>' + seg[k].n + '</b> · ' + brl(seg[k].v) + '</span>'; }).join('') + '</div>'
      : '<div class="vazio" style="border:0;padding:6px">Sem cash neste recorte.</div>';
    var FC = { ligar: ['Ligar hoje', function(c){ return c.oc > 0; }, function(a, b){ return b.oc - a.oc; }],
      foco: ['Aproveita ≥ 50%', function(c){ return c.seg === 'queima' || c.seg === 'quase'; }, null],
      longe: ['Aproveita < 50%', function(c){ return c.seg === 'esticar' || c.seg === 'longe'; }, null],
      '': ['Todos', function(){ return true; }, null] };
    $('chipsCash').innerHTML = Object.keys(FC).map(function(k){ return '<button type="button" class="chip' + (S.fCash === k ? ' on' : '') + '" data-fcash="' + k + '">' + FC[k][0] + '</button>'; }).join('');
    var LK = comCash.filter(FC[S.fCash][1]).sort(FC[S.fCash][2] || function(a, b){ return b.cash - a.cash; });
    $('listaCash').innerHTML = LK.length ? LK.slice(0, S.nCash).map(function(c){ return cartao(c, 'cash'); }).join('') +
      (LK.length > S.nCash ? '<button class="mais" type="button" data-mais="cash">Mostrar mais (' + (LK.length - S.nCash).toLocaleString('pt-BR') + ')</button>' : '')
      : '<div class="vazio">' + (C.cli ? 'Nenhum cliente neste filtro.' : 'Carregando…') + '</div>';
    $('notaCash').innerHTML = 'Cash parado = parte do cash que o cliente não vai usar se comprar no ritmo de sempre. Para simular o pedido touro a touro, abra o <a href="dash.html?d=cashback">Cashback completo</a>.';
  }

  function abrirFicha(c){
    var sg = SEGS[c.seg] || null, ap = Math.max(0, Math.min(1, c.aprov || 0));
    var tl = tel(c.tel), tl2 = tel(c.tel2);
    var contato = (c.contato || tl) ? '<div class="linhas">' +
      (c.contato || c.tel ? '<div><span>' + esc(c.contato || 'Contato') + '</span><b>' + esc(c.tel || '') + '</b></div>' : '') +
      (c.contato2 || c.tel2 ? '<div><span>' + esc(c.contato2 || 'Contato 2') + '</span><b>' + esc(c.tel2 || '') + '</b></div>' : '') +
      (c.email ? '<div><span>E-mail</span><b>' + esc(c.email) + '</b></div>' : '') + '</div>' +
      (tl ? '<div class="btns"><a class="btn az" href="tel:+' + tl + '">📞 Ligar</a><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/' + tl +
        '?text=' + encodeURIComponent('Olá, ' + primeiro(c.contato) + '! ' + (c.cash > 0 ? 'Você tem ' + brlCheio(c.cash) + ' de cashback Alta para usar em sêmen até 25/12.' : '')) + '">WhatsApp</a></div>' : '') : '';
    var cash = c.cash > 0 ? '<h2 class="sec"><span>Cashback</span></h2><div class="card">' +
      '<div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:24px;font-weight:900">' + brlCheio(c.cash) + '</b>' +
      (sg ? '<span style="font-size:12.5px;font-weight:700;color:' + sg[1] + '">' + sg[0] + '</span>' : '') + '</div>' +
      '<div class="medidor"><i style="width:' + (ap * 100) + '%;background:' + (sg ? sg[1] : '#153D88') + '"></i></div>' +
      '<div class="linhas" style="border:0;margin-top:6px"><div style="padding:8px 0"><span>Pedido de sêmen para usar 100%</span><b>' + brlCheio(c.need) + '</b></div>' +
      '<div style="padding:8px 0"><span>Usa no ritmo de sempre</span><b>' + brlCheio(c.burn) + ' (' + Math.round(ap * 100) + '%)</b></div>' +
      '<div style="padding:8px 0"><span>Fica parado</span><b>' + brlCheio(c.oc) + '</b></div></div></div>' : '';
    var compras = '<h2 class="sec"><span>Compras ' + (S.cash.Y || '') + '</span></h2><div class="linhas">' +
      '<div><span>' + (SEM_CASH ? 'Sêmen de leite no ano' : 'Total no ano') + '</span><b>' + brlCheio(c.bY) + '</b></div>' +
      '<div><span>Última compra de sêmen</span><b>' + mesK(c.ult) + '</b></div>' +
      (c.hubTec || c.intTec ? '<div><span>Técnico do programa</span><b>' + esc(c.hubTec || c.intTec) + '</b></div>' : '') +
      (c.t ? '<div><span>Vendedor (base de vendas)</span><b>' + esc(c.t) + '</b></div>' : '') + (c.d ? '<div><span>Distrital</span><b>' + esc(c.d) + '</b></div>' : '') +
      (c.vacas ? '<div><span>Vacas em lactação</span><b>' + c.vacas.toLocaleString('pt-BR') + '</b></div>' : '') +
      (c.doc ? '<div><span>CPF/CNPJ</span><b>' + esc(c.doc) + '</b></div>' : '') + '</div>' +
      (c.tours && c.tours.length ? '<h2 class="sec"><span>Touros que mais comprou</span><span style="text-transform:none;letter-spacing:0;font-weight:700">' + c.nt + ' no total</span></h2><div class="linhas"><ul class="touros">' +
        c.tours.map(function(t){ return '<li><b>' + esc(t[0]) + '</b><span>' + t[1].toLocaleString('pt-BR') + ' doses · ' + brl(t[2]) + '</span></li>'; }).join('') + '</ul></div>' : '');
    var acoes = '<div class="btns" style="margin-top:16px">' +
      (c.hid && !S.semHub ? '<a class="btn cl" target="_blank" rel="noopener" href="' + HUB_URL + '#ficha=' + encodeURIComponent(c.hid) + '" style="grid-column:1/-1">Abrir a ficha no Hub</a>' +
        '' : '') +
      (c.cash > 0 ? '<a class="btn cl" href="dash.html?d=cashback" style="grid-column:1/-1">Simular pedido no Cashback completo</a>' : '') + '</div>';
    $('fichaFolha').innerHTML = '<div class="puxa"></div><div class="cab"><h3 id="fichaNome">' + esc(c.n) +
      (c.vip ? ' <span class="tag vip">VIP</span>' : '') + (c.cria ? '<span class="tag cria">CRIA</span>' : '') + (c.integ ? '<span class="tag int">INTEGRA</span>' : '') + (c.saida ? '<span class="tag" style="background:#fde2df;color:#9b2c1f">SAÍDA</span>' : '') + '</h3>' +
      '<button class="x" type="button" data-fecha aria-label="Fechar">×</button></div>' +
      '<p class="loc">' + esc([c.faz, c.m || c.uf, c.cat].filter(Boolean).join(' · ')) + '</p>' + contato + cash + compras + acoes;
    $('ficha').classList.add('on');
    document.body.style.overflow = 'hidden';
  }
  function fecharFicha(){ $('ficha').classList.remove('on'); document.body.style.overflow = ''; }

  function ir(v){
    document.querySelectorAll('.vista').forEach(function(s){ s.classList.toggle('on', s.dataset.v === v); });
    document.querySelectorAll('#abas button').forEach(function(b){ b.classList.toggle('on', b.dataset.v === v); });
    $('hero').style.display = v === 'inicio' ? '' : 'none';
    window.scrollTo(0, 0);
    try { history.replaceState(null, '', '#' + v); } catch (e) {}
  }

  document.addEventListener('click', function(e){
    var t = e.target.closest('button,a'); if (!t) { if (e.target.id === 'ficha') fecharFicha(); return; }
    if (t.dataset.v && t.parentNode.id === 'abas') return ir(t.dataset.v);
    if (t.dataset.ir) { if (t.dataset.flt != null) S.fCash = t.dataset.flt; render(); return ir(t.dataset.ir); }
    if (t.dataset.i != null) return abrirFicha(S.todos[+t.dataset.i]);
    if (t.dataset.fecha != null) return fecharFicha();
    if (t.dataset.esc) { S.escopo = t.dataset.esc; S.nCli = S.nCash = 40; return render(); }
    if (t.dataset.fcli != null) { S.fCli = t.dataset.fcli; S.nCli = 40; return render(); }
    if (t.dataset.fcash != null) { S.fCash = t.dataset.fcash; S.nCash = 40; return render(); }
    if (t.dataset.mais) { S[t.dataset.mais === 'cli' ? 'nCli' : 'nCash'] += 60; return render(); }
  });
  document.addEventListener('change', function(e){ if (e.target.dataset && e.target.dataset.dist != null) { S.dist = e.target.value; S.nCli = S.nCash = 40; render(); } });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') fecharFicha(); });
  var tq; $('q').addEventListener('input', function(e){ clearTimeout(tq); tq = setTimeout(function(){ S.q = e.target.value; S.nCli = 40; render(); }, 150); });

  var h0 = (location.hash || '').slice(1); if (SEM_CASH) document.querySelectorAll('[data-v=cash],.so-cash').forEach(function(e){ e.remove(); });
  if ((SEM_CASH ? /^(clientes|cad)$/ : /^(clientes|cash|cad)$/).test(h0)) ir(h0);

  // Mostra a tela com dados já prontos (d = liberação do login, cash = extrair(), hub = clientes do Hub).
  function mostrar(d, cash, hub, integ){
    S.d = d; S.cash = cash || { cli: [] }; S.hub = hub || null; S.integ = integ || null; S._dist = 0;
    var papel = /^(distrital)/i.test(d.perfil || '') ? 'distrital' : /^regional/i.test(d.perfil || '') ? 'regional'
      : /^(t[eé]cnico|administrativo)/i.test(d.perfil || '') ? 'tecnico' : 'gestor';
    S.papel = papel; S.escopo = papel === 'tecnico' && (d.carteira||d.minhaCarteira) ? 'meus' : 'todos';
    S.semHub = LeiteDashs.semHub(d.perfil, (LeiteAuth.getSession() || {}).email);
    montarFixos(); $('heroOla').textContent = 'Olá, ' + (primeiro(d.nome) || 'tudo bem') + '!';
    $('heroPerfil').textContent = (d.perfil || 'Dashs Leite') + ((d.carteira||d.minhaCarteira) ? ' · ' + (d.carteira||d.minhaCarteira) : '');
    carga(''); juntar(); render();
  }
  g.LeiteCelular = { iniciar: function(){ if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar(); },
    calcularCash: calcularCash, clientesIntegra: clientesIntegra, mostrar: mostrar, ir: ir };
})(window);
