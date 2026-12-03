/* Gestão do Leite — barra do topo em todas as telas: volta ao início do portal
 * e troca entre as ferramentas. Substitui o botão flutuante "Dashs Leite". */
(function () {
  var ITENS = [['equipe', 'Equipe'], ['planejamento', 'Planejamento 2027'], ['balanco', 'Balanço 2026'], ['viagem', 'Viagem México'], ['avaliacoes', 'Avaliação dos encontros']];
  var atual = (location.pathname.match(/([a-z]+)\.html$/) || [])[1];
  var css = document.createElement('style');
  // Mesmo topo do dash.html (padrão Alta): faixa azul #153D88, borda na cor da Gestão.
  css.textContent =
    '#gl-topo{position:relative;z-index:20;display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-height:44px;padding:5px 14px;background:#153D88;' +
    'border-bottom:3px solid #7B4FA0;font:700 13px/1.2 Lato,Aptos,Calibri,"Segoe UI",system-ui,sans-serif;box-sizing:border-box}' +
    '#gl-topo a{color:#dbe6f5;text-decoration:none;padding:6px 11px;border-radius:8px;white-space:nowrap}' +
    '#gl-topo a:hover{background:rgba(255,255,255,.12);color:#fff}' +
    '#gl-topo a.gl-inicio{color:#fff;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.35)}' +
    '#gl-topo img{height:18px;margin:0 4px 0 8px;display:block}' +
    '#gl-topo .gl-sep{width:1px;height:18px;background:rgba(255,255,255,.35);margin:0 6px}' +
    '#gl-topo a.gl-atual{color:#fff;background:rgba(255,255,255,.16);box-shadow:inset 0 -2px 0 #fff}' +
    '#gl-topo .gl-rot{color:#c9d6ee;font-size:11px;letter-spacing:.08em;text-transform:uppercase;margin-right:4px}' +
    '#pa-back{display:none !important}' +
    '@media (max-width:640px){#gl-topo{padding:5px 8px;gap:3px}#gl-topo .gl-rot,#gl-topo img,#gl-topo .gl-sep{display:none}#gl-topo a{padding:6px 8px}}' +
    '@media print{#gl-topo{display:none}}';
  (document.head || document.documentElement).appendChild(css);
  function montar() {
    if (document.getElementById('gl-topo')) return;
    var n = document.createElement('nav');
    n.id = 'gl-topo';
    n.setAttribute('aria-label', 'Gestão do Leite');
    n.innerHTML = // Sem logo aqui: as telas já têm o cabeçalho Alta logo abaixo.
    '<a class="gl-inicio" href="../">← Início</a><span class="gl-sep"></span><span class="gl-rot">Gestão do Leite</span>' +
      ITENS.map(function (i) { return '<a href="' + i[0] + '.html"' + (i[0] === atual ? ' class="gl-atual" aria-current="page"' : '') + '>' + i[1] + '</a>'; }).join('');
    document.body.insertBefore(n, document.body.firstChild);
  }
  if (document.body) montar(); else document.addEventListener('DOMContentLoaded', montar);
})();
