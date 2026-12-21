/* Gestão do Leite — barra do topo em todas as telas.
 * Fael, 09/12/2026: dentro de uma ferramenta não aparecem mais os links de todas as outras.
 * A barra mostra só onde a pessoa está e o botão "← Dashs Leite" (o portal, onde ficam
 * todos os dashs e ferramentas). Para mudar de ferramenta, volta para a página inicial. */
(function () {
  var NOMES = { equipe: 'Equipe Leite', planejamento: 'Ações e eventos 2027', tecnicas: 'Ações técnicas 2027', balanco: 'Balanço 2026', viagem: 'Viagem México', avaliacoes: 'Avaliação dos encontros', acessos: 'Acessos aos Dashs' };
  var atual = (location.pathname.match(/([a-z]+)\.html$/) || [])[1];
  if (atual) document.documentElement.setAttribute('data-gl', atual);   // usado por padrao-alta.css
  var css = document.createElement('style');
  css.textContent =
    '#gl-topo{position:relative;z-index:20;display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-height:60px;padding:8px 24px;background:#fff;' +
    'border-bottom:1px solid #e3e8f0;font:700 13.5px/1.2 Lato,Aptos,Calibri,"Segoe UI",system-ui,sans-serif;box-sizing:border-box}' +
    '#gl-topo a.gl-logo{padding:0;margin-right:6px}' +
    '#gl-topo img{height:26px;display:block}' +
    '#gl-topo .gl-sep{width:1px;height:24px;background:#d5dce8;margin:0 10px 0 4px}' +
    '#gl-topo .gl-rot{color:#5f7088;font-size:14px}' +
    '#gl-topo .gl-aqui{color:#18263a;font-size:15px;font-weight:900}' +
    '#gl-topo .gl-esp{flex:1}' +
    // Botão de voltar ao portal: padrão único em todas as telas (Fael 21/12/2026).
    '#gl-topo a.gl-inicio{display:inline-flex;align-items:center;gap:6px;flex:none;background:#153D88;color:#fff;font:700 13.5px/1 Lato,system-ui,sans-serif;padding:10px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.25);text-decoration:none;white-space:nowrap;cursor:pointer}' +
    '#gl-topo a.gl-inicio:hover{background:#0d1e3d}' +
    'body > header:has(> .brand){display:none !important}' +
    'html body{background:#f5f7fb}' +
    '#pa-back{display:none !important}' +
    '@media (max-width:640px){#gl-topo{padding:6px 10px;gap:3px}#gl-topo .gl-rot,#gl-topo .gl-sep{display:none}#gl-topo img{height:20px}}' +
    '@media print{#gl-topo{display:none}}';
  (document.head || document.documentElement).appendChild(css);
  function montar() {
    if (document.getElementById('gl-topo')) return;
    var n = document.createElement('nav');
    n.id = 'gl-topo';
    n.setAttribute('aria-label', 'Gestão do Leite');
    n.innerHTML =
      '<a class="gl-logo" href="../" title="Voltar para a página inicial"><img src="../logo-alta-azul.png" alt="Alta"></a><span class="gl-sep"></span>' +
      '<span class="gl-rot">Gestão do Leite' + (NOMES[atual] ? ' ·&nbsp;' : '') + '</span>' + (NOMES[atual] ? '<span class="gl-aqui">' + NOMES[atual] + '</span>' : '') +
      '<span class="gl-esp"></span><a class="gl-inicio" href="../" title="Voltar para a tela inicial">← Dashs Leite</a>';
    document.body.insertBefore(n, document.body.firstChild);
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
