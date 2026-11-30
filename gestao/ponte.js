/* Gestão do Leite — ponte entre as telas (vindas do GPT) e o servidor no Apps Script.
 * As telas chamam fetch('/api/...') como faziam no GPT. Aqui essas chamadas viram
 * um POST para o mesmo Apps Script do login (LeiteAuth.APPS_SCRIPT_URL), levando a
 * sessão de quem está logado. Quem decide se pode ou não é sempre o servidor.
 * Página define window.PONTE_MODULO = 'central' | 'planejamento' | 'balanco' | 'viagem'. */
(function (g) {
  var nativo = g.fetch.bind(g);

  function rotaDe(input) {
    var u = typeof input === 'string' ? input : (input && input.url) || '';
    if (u.indexOf('/api/') === 0) return u;
    try { var x = new URL(u, location.href); if (x.origin === location.origin && x.pathname.indexOf('/api/') === 0) return x.pathname + x.search; } catch (e) {}
    return null;
  }

  function chamar(rota, metodo, corpo) {
    var s = (g.LeiteAuth && LeiteAuth.getSession()) || {};
    var pedido = { acao: 'gestao', modulo: g.PONTE_MODULO, rota: rota, metodo: metodo, corpo: corpo,
      email: s.email || '', token: s.token || '', expires: s.expires || '' };
    return nativo(LeiteAuth.APPS_SCRIPT_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(pedido)
    }).then(function (r) { return r.json(); });
  }

  g.fetch = function (input, init) {
    var rota = rotaDe(input);
    if (!rota) return nativo(input, init);
    init = init || {};
    var metodo = String(init.method || 'GET').toUpperCase(), corpo = null;
    if (init.body) { try { corpo = JSON.parse(init.body); } catch (e) { corpo = null; } }
    return chamar(rota, metodo, corpo).then(function (d) {
      var st = d && d.status ? d.status : 500;
      var b = d && 'body' in d ? d.body : { error: 'Resposta inválida do servidor.' };
      return new Response(JSON.stringify(b), { status: st, headers: { 'content-type': 'application/json' } });
    }, function () {
      return new Response(JSON.stringify({ error: 'Sem conexão com o servidor. Tente novamente.' }), { status: 503, headers: { 'content-type': 'application/json' } });
    });
  };

  // "Baixar backup JSON": era um link direto no GPT; aqui baixa pelo servidor.
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest && ev.target.closest('a[href="/api/backup"]');
    if (!a) return;
    ev.preventDefault();
    var txt = a.textContent; a.textContent = 'Gerando backup…';
    chamar('/api/backup', 'GET', null).then(function (d) {
      a.textContent = txt;
      if (!d || d.status !== 200) return alert((d && d.body && d.body.error) || 'Não foi possível gerar o backup.');
      var blob = new Blob([JSON.stringify(d.body, null, 2)], { type: 'application/json' });
      var l = document.createElement('a');
      l.href = URL.createObjectURL(blob);
      l.download = 'alta-leite-' + g.PONTE_MODULO + '-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(l); l.click(); l.remove();
    }, function () { a.textContent = txt; alert('Sem conexão com o servidor.'); });
  });
})(window);
