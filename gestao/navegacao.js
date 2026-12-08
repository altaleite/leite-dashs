/* Gestão do Leite — barra do topo em todas as telas: volta ao início do portal
 * e troca entre as ferramentas. Substitui o botão flutuante "Dashs Leite". */
(function () {
  var ITENS = [['equipe', 'Equipe'], ['planejamento', 'Planejamento 2027'], ['balanco', 'Balanço 2026'], ['viagem', 'Viagem México'], ['avaliacoes', 'Avaliação dos encontros'], ['acessos', 'Acessos']];
  var atual = (location.pathname.match(/([a-z]+)\.html$/) || [])[1];
  // A barra mostra só as telas que a pessoa pode abrir (o servidor já bloqueia as outras; 08/12/2026):
  // Gestor de pasta sem Balanço 2026, Avaliação e Acessos; Distrital só a Equipe (leitura).
  // O perfil vem da liberação que o portal já guardou nesta sessão; sem ela, mostra tudo como antes.
  try {
    var lib = JSON.parse(sessionStorage.getItem('leiteDashs.chaves.v2') || 'null');
    var perfil = String((lib && lib.data && lib.data.perfil) || '').trim();
    if (/^gestor(a)?\s+de\s+pasta/i.test(perfil)) ITENS = ITENS.filter(function (i) { return ['balanco', 'avaliacoes', 'acessos'].indexOf(i[0]) < 0; });
    else if (/^distrital/i.test(perfil)) ITENS = ITENS.filter(function (i) { return i[0] === 'equipe'; });
  } catch (e) {}
  var css = document.createElement('style');
  // Mesmo topo do dash.html no padrão da Plataforma Azul (08/12/2026): barra branca com a logo azul,
  // as ferramentas em pílulas e o botão flutuante "← Dashs Leite". O cabeçalho "Alta | Departamento
  // de Leite" que vinha nas telas sai (a barra já mostra a logo e onde a pessoa está).
  css.textContent =
    '#gl-topo{position:relative;z-index:20;display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-height:60px;padding:8px 24px;background:#fff;' +
    'border-bottom:1px solid #e3e8f0;font:700 13.5px/1.2 Lato,Aptos,Calibri,"Segoe UI",system-ui,sans-serif;box-sizing:border-box}' +
    '#gl-topo a{color:#33445e;text-decoration:none;padding:8px 13px;border-radius:8px;white-space:nowrap}' +
    '#gl-topo a:hover{background:#eef2f9;color:#153D88}' +
    '#gl-topo a.gl-logo{padding:0;margin-right:6px}#gl-topo a.gl-logo:hover{background:none}' +
    '#gl-topo img{height:26px;display:block}' +
    '#gl-topo .gl-sep{width:1px;height:24px;background:#d5dce8;margin:0 10px 0 4px}' +
    '#gl-topo a.gl-atual{color:#fff;background:#153D88}' +
    '#gl-topo .gl-rot{color:#18263a;font-size:14px;margin-right:10px}' +
    '#gl-voltar{position:fixed;left:16px;bottom:16px;z-index:30;background:#0d1e3d;color:#fff;font:700 14px Lato,system-ui,sans-serif;padding:10px 16px;border-radius:999px;text-decoration:none;box-shadow:0 6px 18px rgba(13,30,61,.35)}' +
    '#gl-voltar:hover{background:#153D88}' +
    'body > header:has(> .brand){display:none !important}' +
    'html body{background:#f5f7fb}' +
    '#pa-back{display:none !important}' +
    '@media (max-width:640px){#gl-topo{padding:6px 10px;gap:3px}#gl-topo .gl-rot,#gl-topo .gl-sep{display:none}#gl-topo img{height:20px}#gl-topo a{padding:6px 8px}}' +
    '@media print{#gl-topo,#gl-voltar{display:none}}';
  (document.head || document.documentElement).appendChild(css);
  function montar() {
    if (document.getElementById('gl-topo')) return;
    var n = document.createElement('nav');
    n.id = 'gl-topo';
    n.setAttribute('aria-label', 'Gestão do Leite');
    n.innerHTML =
    '<a class="gl-logo" href="../" title="Voltar para a tela inicial"><img src="../logo-alta-azul.png" alt="Alta"></a><span class="gl-sep"></span><span class="gl-rot">Gestão do Leite</span>' +
      ITENS.map(function (i) { return '<a href="' + i[0] + '.html"' + (i[0] === atual ? ' class="gl-atual" aria-current="page"' : '') + '>' + i[1] + '</a>'; }).join('');
    document.body.insertBefore(n, document.body.firstChild);
    var v = document.createElement('a'); v.id = 'gl-voltar'; v.href = '../'; v.textContent = '← Dashs Leite'; document.body.appendChild(v);
  }
  if (document.body) montar(); else document.addEventListener('DOMContentLoaded', montar);
  // Painel de acessos: registra que a pessoa abriu esta tela (auth.js).
  try { if (atual && window.LeiteAuth && LeiteAuth.registrarUso) LeiteAuth.registrarUso('g:' + atual); } catch (e) {}
})();

/* Aviso ao sair sem salvar (pedido do Fael, 07/12/2026). Vale para todas as telas da Gestão do Leite.
 * Quando a pessoa digita ou muda algo num formulário (cadastro, proposta, acompanhamento, encontro)
 * e tenta sair da tela (Início, outra ferramenta, fechar ou recarregar) sem clicar em Salvar,
 * o navegador pergunta antes. Busca e filtros não contam. Ao salvar com sucesso, ou ao clicar em
 * Cancelar/Fechar no formulário, o aviso some. */
(function (g) {
  var sujo = false, salvando = false;
  var IGNORA = /search|filter|busca|filtro/i;
  function campoDeFormulario(el) {
    if (!el || !el.closest || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return false;
    if (el.type === 'search' || el.type === 'file' || IGNORA.test(el.id || '') || IGNORA.test(el.name || '')) return false;
    return !!el.closest('form, dialog, [id*="editor"], [id*="Editor"], .modal');
  }
  function marcar(ev) { if (ev.isTrusted && campoDeFormulario(ev.target)) sujo = true; }
  document.addEventListener('input', marcar, true);
  document.addEventListener('change', marcar, true);
  document.addEventListener('submit', function () { salvando = true; }, true);
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest && ev.target.closest('button');
    if (!b) return;
    var txt = (b.textContent || '').trim();
    if (/^salvar/i.test(txt) || b.type === 'submit') salvando = true;
    else if (/^(cancelar|fechar|×|✕)$/i.test(txt) || /^(close|cancel|eCancelar|closeDetail)$/.test(b.id || '')) { sujo = false; salvando = false; }
  }, true);
  // salvou de verdade = o servidor respondeu ok a um POST depois do clique em Salvar
  var f = g.fetch;
  g.fetch = function (input, init) {
    var post = init && String(init.method || 'GET').toUpperCase() !== 'GET';
    return f.apply(this, arguments).then(function (r) {
      if (post && salvando && r && r.ok) { sujo = false; salvando = false; }
      return r;
    });
  };
  g.addEventListener('beforeunload', function (ev) {
    if (!sujo) return;
    ev.preventDefault(); ev.returnValue = 'Há alteração não salva nesta tela. Se sair agora, ela se perde.';
    return ev.returnValue;
  });
  g.GestaoAvisoSair = { pendente: function () { return sujo; } };
})(window);
