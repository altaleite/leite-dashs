/* Gestão do Leite — barra do topo em todas as telas: volta ao início do portal
 * e troca entre as 4 ferramentas. Substitui o botão flutuante "Dashs Leite". */
(function () {
  var ITENS = [['equipe', 'Equipe'], ['planejamento', 'Planejamento 2027'], ['balanco', 'Balanço 2026'], ['viagem', 'Viagem México']];
  var atual = (location.pathname.match(/([a-z]+)\.html$/) || [])[1];
  var css = document.createElement('style');
  css.textContent =
    '#gl-topo{position:relative;z-index:20;display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 16px;background:#0d1e3d;' +
    'font:600 13px/1.2 Aptos,Calibri,"Segoe UI",system-ui,sans-serif;border-bottom:1px solid rgba(111,216,255,.25)}' +
    '#gl-topo a{color:#dbe6f5;text-decoration:none;padding:7px 12px;border-radius:8px;white-space:nowrap}' +
    '#gl-topo a:hover{background:rgba(111,216,255,.15);color:#fff}' +
    '#gl-topo a.gl-inicio{color:#fff;background:rgba(111,216,255,.15);border:1px solid rgba(111,216,255,.4);margin-right:10px}' +
    '#gl-topo a.gl-atual{color:#fff;background:rgba(255,255,255,.12);box-shadow:inset 0 -2px 0 #6fd8ff}' +
    '#gl-topo .gl-rot{color:#8fa6c6;font-weight:700;font-size:11px;letter-spacing:.08em;text-transform:uppercase;margin-right:4px}' +
    '#pa-back{display:none !important}' +
    '@media (max-width:640px){#gl-topo{padding:8px 10px;gap:4px}#gl-topo .gl-rot{display:none}#gl-topo a{padding:6px 9px}}' +
    '@media print{#gl-topo{display:none}}';
  (document.head || document.documentElement).appendChild(css);
  function montar() {
    if (document.getElementById('gl-topo')) return;
    var n = document.createElement('nav');
    n.id = 'gl-topo';
    n.setAttribute('aria-label', 'Gestão do Leite');
    n.innerHTML = '<a class="gl-inicio" href="../">← Voltar ao início</a><span class="gl-rot">Gestão do Leite</span>' +
      ITENS.map(function (i) { return '<a href="' + i[0] + '.html"' + (i[0] === atual ? ' class="gl-atual" aria-current="page"' : '') + '>' + i[1] + '</a>'; }).join('');
    document.body.insertBefore(n, document.body.firstChild);
  }
  if (document.body) montar(); else document.addEventListener('DOMContentLoaded', montar);
})();
