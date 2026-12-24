/**
 * DASHS LEITE ALTA — login (lista de acesso própria, separada da Plataforma Azul).
 * Mesmo mecanismo da Azul: código de 6 dígitos por e-mail, validado no
 * Apps Script da planilha "Acessos Dashs Leite". Cada página protegida
 * chama LeiteAuth.guard() no topo.
 */
(function (global) {
  var STORAGE_KEY = 'leiteDashs.session';
  var APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbz3AFkhkV-6zqH6Z9mn8LjglCoDiAxBHgOdRBYc5-hhJyJYOVJD4wC2QI8bn-JHgwgF/exec';

  function getSession() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function setSession(session) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  }

  function clearSession() {
    localStorage.removeItem(STORAGE_KEY);
  }

  // Toda chamada ao servidor de login vai por POST, com os dados no corpo (Fael, 23/12/2026): sessão e código
  // nunca vão no endereço. text/plain evita a consulta prévia (CORS) que o Apps Script não responde.
  function pedir(action, dados, opcoes) {
    var corpo = { action: action }, k, o = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' } };
    for (k in dados || {}) corpo[k] = dados[k];
    for (k in opcoes || {}) o[k] = opcoes[k];
    o.body = JSON.stringify(corpo);
    // De vez em quando o Google entrega o pedido vazio e o servidor responde "ação desconhecida" (Fael, 24/12/2026:
    // o portal abriu sem nenhum dash). Nada foi executado, então repetir é seguro: mais 2 tentativas. Se não der,
    // vale como falha de rede, para não mostrar esse texto nem derrubar a sessão de quem está logado.
    function tentar(espera) {
      return fetch(APPS_SCRIPT_URL, o).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || d.ok || d.error !== 'ação desconhecida') return d;
        if (!espera.length) throw new Error('pedido chegou vazio ao servidor');
        return new Promise(function (ok) { setTimeout(ok, espera[0]); }).then(function () { return tentar(espera.slice(1)); });
      });
    }
    return tentar([600, 1500]);
  }
  // O mesmo, com a sessão de quem está logado.
  function pedirComSessao(action, dados, opcoes) {
    var s = getSession() || {}, d = { email: s.email || '', token: s.token || '', expires: s.expires || '' };
    for (var k in dados || {}) d[k] = dados[k];
    return pedir(action, d, opcoes);
  }

  // Revalida a sessão no servidor (Apps Script). Nunca confia só no que está
  // salvo localmente quando há internet — qualquer um pode editar o
  // localStorage, então a decisão final é sempre do servidor.
  //
  // SEM internet, cai para a validade local: é isso que permite o técnico usar
  // a plataforma em fazenda sem sinal. O custo é que, offline, alguém removido
  // da planilha continua entrando até a sessão expirar.
  function verifySession(callback) {
    var session = getSession();
    if (!session || !session.email || !session.token || !session.expires) {
      callback(false);
      return;
    }

    var localOk = session.expires > Date.now();

    // Offline detectado: não adianta esperar o servidor, decide na hora.
    if (navigator.onLine === false) {
      callback(localOk, session.email);
      return;
    }

    pedirComSessao('verify')
      .then(function (data) {
        if (data.ok) {
          callback(true, session.email);
        } else {
          clearSession();
          callback(false);
        }
      })
      .catch(function () {
        // Servidor inalcançável (sinal fraco, Apps Script fora do ar):
        // usa a validade local em vez de derrubar quem está em campo.
        callback(localOk, session.email);
      });
  }

  // Chame no topo de cada página PROTEGIDA (uma das ferramentas internas).
  // Esconde a página IMEDIATAMENTE e só revela depois que o servidor confirmar
  // a sessão. Sem isso, o conteúdo apareceria por um instante antes do
  // redirecionamento — expondo dado sensível em conexões lentas.
  function guard(opts) {
    opts = opts || {};
    var hubUrl = opts.hubUrl || './';

    // 1) esconde o conteúdo antes de qualquer coisa ser pintada na tela e
    //    mostra um aviso — sem isso a espera de 1-3s parece travamento.
    var blocker = document.createElement('style');
    blocker.id = 'pa-blocker';
    blocker.textContent =
      'body > *{visibility:hidden !important;}' +
      '#pa-wait{visibility:visible !important;position:fixed;inset:0;z-index:2147483600;' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;' +
      'background:linear-gradient(165deg,#0a1730,#060f24 55%,#030812);' +
      'font:500 14px/1.4 Lato,system-ui,-apple-system,"Segoe UI",sans-serif;color:#b9cde8;}' +
      '#pa-wait .pa-sp{width:20px;height:20px;border-radius:50%;' +
      'border:2px solid rgba(111,216,255,.25);border-top-color:#6fd8ff;' +
      'animation:pa-spin .8s linear infinite;}' +
      '@keyframes pa-spin{to{transform:rotate(360deg);}}' +
      '@media (prefers-reduced-motion:reduce){#pa-wait .pa-sp{animation:none;}}';
    (document.head || document.documentElement).appendChild(blocker);

    function showWait() {
      if (document.getElementById('pa-wait') || !document.body) return;
      var w = document.createElement('div');
      w.id = 'pa-wait';
      w.innerHTML = '<div class="pa-sp"></div><div>Verificando seu acesso…</div>';
      document.body.appendChild(w);
    }
    if (document.body) { showWait(); }
    else { document.addEventListener('DOMContentLoaded', showWait); }

    function reveal() {
      var s = document.getElementById('pa-blocker');
      if (s) s.parentNode.removeChild(s);
      var w = document.getElementById('pa-wait');
      if (w) w.parentNode.removeChild(w);
    }

    // rede de segurança: se o servidor não responder em 8s, manda pro hub
    var timeout = setTimeout(function () {
      location.replace(hubUrl + '?returnTo=' + encodeURIComponent(location.href));
    }, 8000);

    verifySession(function (ok) {
      clearTimeout(timeout);
      if (ok) {
        reveal();
        addBackLink(hubUrl);
      } else {
        location.replace(hubUrl + '?returnTo=' + encodeURIComponent(location.href));
      }
    });
  }

  // Botão flutuante de retorno ao hub, injetado em toda ferramenta protegida.
  // Fica no canto inferior esquerdo, discreto, e recolhe para um ícone quando
  // a tela é estreita — para não cobrir os controles da própria ferramenta.
  function addBackLink(hubUrl) {
    if (document.getElementById('pa-back')) return;

    function build() {
      if (document.getElementById('pa-back')) return;
      // telas com a pílula "← Dashs Leite" na barra do topo (Fael, 21/12/2026) não levam o botão flutuante
      if (document.getElementById('voltar')) return;

      var css = document.createElement('style');
      css.textContent =
        '#pa-back{position:fixed;left:16px;bottom:16px;z-index:2147483000;' +
        'display:inline-flex;align-items:center;gap:8px;' +
        'padding:9px 15px 9px 12px;border-radius:100px;' +
        'background:rgba(10,23,45,.93);color:#dbe6f5 !important;' +
        'border:1px solid rgba(111,216,255,.30);' +
        'font:500 13px/1 Lato,system-ui,-apple-system,"Segoe UI",sans-serif;' +
        'text-decoration:none !important;cursor:pointer;' +
        'box-shadow:0 6px 22px -6px rgba(0,0,0,.55);' +
        '-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);' +
        'transition:background .15s ease,border-color .15s ease;}' +
        '#pa-back:hover{background:rgba(16,35,64,.98);border-color:rgba(111,216,255,.55);}' +
        '#pa-back:focus-visible{outline:2px solid #6fd8ff;outline-offset:2px;}' +
        '#pa-back .pa-arrow{font-size:14px;line-height:1;color:#6fd8ff;}' +
        '@media print{#pa-back{display:none !important;}}' +
        '@media (max-width:640px){#pa-back{padding:10px;left:12px;bottom:12px;}' +
        '#pa-back .pa-label{display:none;}}';
      document.head.appendChild(css);

      var a = document.createElement('a');
      a.id = 'pa-back';
      a.href = hubUrl;
      a.title = 'Voltar para os Dashs Leite';
      a.innerHTML = '<span class="pa-arrow" aria-hidden="true">←</span>' +
                    '<span class="pa-label">Dashs Leite</span>';
      document.body.appendChild(a);
    }

    if (document.body) {
      build();
    } else {
      document.addEventListener('DOMContentLoaded', build);
    }
  }

  // Passo 1 do login: pede ao servidor para mandar um código de 6 dígitos para o e-mail.
  function requestCode(email, callback) {
    pedir('request_code', { email: email })
      .then(callback)
      .catch(function () {
        callback({ ok: false, error: 'falha de rede ao contatar o servidor de login' });
      });
  }

  // Passo 2 do login: confirma o código digitado; se bater, salva a sessão.
  function verifyCode(email, code, callback) {
    pedir('verify_code', { email: email, code: code })
      .then(function (data) {
        if (data.ok) {
          setSession({ email: data.email, token: data.token, expires: data.expires });
        }
        callback(data);
      })
      .catch(function () {
        callback({ ok: false, error: 'falha de rede ao contatar o servidor de login' });
      });
  }

  function logout() {
    clearSession();
  }

  // Painel de acessos (08/12/2026): avisa o servidor que a pessoa abriu um dash ou uma tela
  // da Gestão do Leite. Recarregar a mesma tela em menos de 10 minutos não conta de novo.
  function registrarUso(d) {
    var s = getSession();
    if (!s || !d) return;
    var k = 'leiteUso.' + d;
    try { if (Number(sessionStorage.getItem(k) || 0) > Date.now() - 10 * 60e3) return; sessionStorage.setItem(k, String(Date.now())); } catch (e) {}
    try {
      pedirComSessao('uso', { d: d }, { keepalive: true }).catch(function () {});
    } catch (e) {}
  }

  global.LeiteAuth = {
    getSession: getSession,
    verifySession: verifySession,
    guard: guard,
    requestCode: requestCode,
    verifyCode: verifyCode,
    logout: logout,
    registrarUso: registrarUso,
    pedirComSessao: pedirComSessao,
    APPS_SCRIPT_URL: APPS_SCRIPT_URL
  };
})(window);
