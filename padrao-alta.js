/* Padrão visual Alta para os dashs abertos no portal (dash.html).
 * Os dashs vêm de origens diferentes (Painel, CRIA, Integra, Cashback, Colostro,
 * AltaLYTE, Neonatos, Market Share). Em vez de mexer em cada HTML criptografado,
 * o portal aplica este padrão na hora de abrir: vale para todas as versões
 * (completa e de carteira) e continua valendo nas atualizações mensais.
 *
 * Padrão: fonte Lato em tudo (inclusive gráficos), cabeçalho azul Alta com a
 * logo oficial e a cor do dash só como detalhe, botões sem emoji.
 * Se um dash novo entrar, basta (se precisar) incluir um bloco em AJUSTES. */
(function (g) {
  var FONTE = "'Lato', system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
  var CORES = { alta: '#153D88', escuro: '#0d1e3d', tinta: '#14213d' };

  var CSS_BASE =
    // Lato em todo o texto (o !important vence estilos inline dos dashs);
    // código e números monoespaçados continuam monoespaçados.
    'html body, html body *:not(code):not(pre):not(kbd):not(samp):not(.mono){font-family:' + FONTE + ' !important}' +
    'html body{-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:optimizeLegibility}';

  function url(arq) {
    try { return new URL(arq, location.href).href; } catch (e) { return arq; }
  }
  function logo() { return url('logo-alta-branca.png'); }

  // Cabeçalho dos dashs de Colostro e AltaLYTE (mesma base): troca o texto
  // "▲ Alta Genetics Brasil" pela logo e o fundo laranja/azul pelo azul Alta.
  function cabecalhoVendas(nome, cor) {
    return {
      css:
        '.hdr{background:linear-gradient(112deg,' + CORES.escuro + ',' + CORES.alta + ' 70%,#1d4fa8) !important;border-bottom:4px solid ' + cor + ' !important;padding:12px 24px !important}' +
        '.hdr-brand{gap:12px !important;font-size:18px !important;font-weight:900 !important;letter-spacing:.01em}' +
        '.hdr-brand img{height:26px;display:block}' +
        '.hdr-brand i{width:1px;height:24px;background:rgba(255,255,255,.35);display:block}' +
        '.hdr-sub{font-size:12px !important;color:rgba(255,255,255,.75) !important;margin-top:2px}' +
        '.hdr-badge{font-size:11.5px !important;font-weight:700 !important;background:rgba(255,255,255,.1) !important;border:1px solid rgba(255,255,255,.18)}' +
        '.btn-upload{font-size:13px !important;font-weight:700 !important;border-radius:8px !important}',
      html: function (h) {
        return h
          .replace(/<div class="hdr-brand">[^<]*<\/div>/, '<div class="hdr-brand"><img src="' + logo() + '" alt="Alta"><i></i><span>' + nome + '</span></div>')
          .replace(/<div class="hdr-sub">Dashboard Comercial — [^<]*<\/div>/, '<div class="hdr-sub">Dashboard comercial · Leite</div>')
          .replace(/(<button class="btn-upload"[^>]*>)\s*(?:📊|🎯)\s*/g, '$1')
          // emojis no começo de frases da "Leitura do período" (já há a bolinha colorida)
          .replace(/(?:📋|🟢|🔴|🟡|🏆|👤|📈|📉|💡) (?=[A-Za-zÀ-ú'"])/g, '')
          .split("'+it.icon+' '+it.txt+'").join("'+it.txt+'");
      }
    };
  }

  var AJUSTES = {
    colostro: cabecalhoVendas('Colostro', '#2E7D32'),
    altalyte: cabecalhoVendas('AltaLYTE', '#E8740C'),
    // Alta CRIA: logo colorida no mesmo selo branco, no lugar do texto "Alta CRIA".
    cria: {
      css:
        '.brand-mark .cria-selo{display:flex;align-items:center;background:#fff;border-radius:9px;padding:4px 10px;box-shadow:0 1px 4px rgba(0,0,0,.18)}' +
        '.brand-mark .cria-selo img{height:30px;width:auto;display:block}',
      html: function (h) {
        return h.replace(/<div class="txt">\s*<div class="t1"><b>Alta<\/b> CRIA<\/div>\s*<\/div>/,
          '<span class="cria-selo"><img src="' + url('logos/alta-cria.png') + '" alt="Alta CRIA"></span>');
      }
    },
    // Alta Integra: logo aprovada (colorida) num selo branco ao lado da logo Alta,
    // no lugar do texto "Alta Integra".
    integra: {
      css:
        '.brand-mark .integra-selo{display:flex;align-items:center;background:#fff;border-radius:9px;padding:6px 12px;box-shadow:0 1px 4px rgba(0,0,0,.18)}' +
        '.brand-mark .integra-selo img{height:24px;width:auto;display:block}',
      html: function (h) {
        return h.replace(/<div class="txt">\s*<div class="t1"><b>Alta<\/b> Integra<\/div>\s*<\/div>/,
          '<span class="integra-selo"><img src="' + url('logos/alta-integra.png') + '" alt="Alta INTEGRA"></span>');
      }
    }
  };

  // ---------------------------------------------------------------------------
  // MOLDURA no padrão da Plataforma Azul (08/12/2026):
  // fundo cinza-claro, cabeçalho do dash como um cartão azul em gradiente com
  // cantos arredondados, abas em pílula num cartão branco e filtros em cartão.
  // A barra branca com a logo e o botão "← Dashs Leite" ficam no dash.html.
  // Só visual: nenhum dado, filtro, login ou botão muda de função.
  // Uma cara só (prioridade 5, 17/12/2026): mesmos tokens da entrada nova do portal (index.html, PR #117):
  // fundo #f3f6fb, superfícies brancas com borda #e3e9f2, faixa azul com raio 22, cartões com raio 18,
  // filtros/abas com raio 16, abas e botões em pílula (100px), cor de cada dash só como detalhe (--c).
  var PA = {
    fundo: '#f3f6fb',
    hero: 'linear-gradient(120deg,#0d1e3d 0%,#153D88 58%,#1d4fa8 100%)',
    sombra: '0 10px 30px -8px rgba(21,61,136,.28)',
    borda: '#e3e9f2',
    sombraCartao: '0 1px 2px rgba(20,33,61,.06),0 4px 14px rgba(20,33,61,.06)'
  };
  var HERO = 'background:' + PA.hero + ' !important;border-radius:22px !important;box-shadow:' + PA.sombra + ' !important;border:0 !important;';
  var CARTAO = 'background:#fff !important;border:1px solid ' + PA.borda + ' !important;border-radius:16px !important;box-shadow:' + PA.sombraCartao + ' !important;';
  // ---------------------------------------------------------------------------
  // CARTÕES E FILTROS IGUAIS (21/12/2026). Um desenho só para os 11 dashs. Cada dash usa classes próprias;
  // as listas abaixo dizem qual classe faz qual papel. Dash novo: incluir a classe na lista, não criar estilo.
  //   Cartão de número: branco, raio 18, faixa de 4px em cima na cor do dash (nunca do lado), rótulo 12px em
  //   maiúsculas, número 24px/900, apoio 12,5px. Mini-cartão (dentro de outro cartão): cinza-claro, raio 12.
  //   Filtro: cartão branco logo abaixo das abas, rótulo em cima, campo de 32px, colunas da mesma largura,
  //   botão "Limpar" em pílula. Botões de escolha (Neonatos, Market Share): pílula azul, também 32px.
  // Cor de número com significado (verde/vermelho escrito no próprio dash) continua valendo: a cor aqui vai
  // sem !important de propósito.
  function com(pais, filho) { return pais.map(function (p) { return p + ' ' + filho; }).join(','); }
  var KPI = '.card.kpi,.ukpi,article.exec-metric,.kpis3 > .kpi,.kpis > .kpi,.cash-kpis > .cash-kpi,.bp27-kpi,.cards > .kpi,.executive-area';
  var KPI_ROTULO = '.card.kpi .label,.ukpi-label,.exec-metric .exec-label,.kpi-label,.kpis > .kpi > .k,.kpis > .kpi > .t,.kpis > .kpi > .l,' +
    '.cash-kpi > .l,.bp27-kpi > span,.cards > .kpi > small,.cc-stat > .l,.stat-box > .stat-label';
  var KPI_NUMERO = '.card.kpi .val,.ukpi-val,.exec-metric > strong,.kpis3 > .kpi .kpi-value,.kpis > .kpi > .v,.kpis > .kpi > .kpi-val,' +
    '.cash-kpi > .v,.bp27-kpi > strong,.cards > .kpi > strong,.executive-area > strong';
  var KPI_APOIO = '.card.kpi .delta,.card.kpi .delta .ctx,.card.kpi .kpi-context,.ukpi-delta,.ukpi-meta,.ukpi-falta,.exec-metric .exec-desc,.kpi-foot,.kpis > .kpi > .d,' +
    '.kpis > .kpi > .s,.kpis > .kpi > .kpi-delta,.cash-kpi > .s,.bp27-kpi > small,.cards > .kpi > .muted,.cc-stat > .s,.stat-box > .stat-sub';
  var KPI_GRADE = '#kpis.g-kpi,.g-kpi,.kpis,.ukpis,.exec-kpis,.exec-metrics,.kpis3,.cash-kpis,.bp27-kpis,.cards,.executive-areas';
  // campos de filtro; dentro de tabela (edição de valores) ficam como estão
  var CAMPO = ':is(select:not([multiple]):not([size]),input[type=text],input[type=search],input[type=number],input[type=date]):not(td *)';
  var ROTULO_FILTRO = '.fgroup > label,.fg > .fl,.fgroup > .flabel,.ci-f > span,.cc-field > label,.exec-filter,.business-picker > span,.field > label,.barra .fgroup > label';
  var KIT =
    KPI + '{background:#fff !important;border:1px solid ' + PA.borda + ' !important;border-top:4px solid var(--alta-c,#153D88) !important;' +
      'border-radius:18px !important;box-shadow:' + PA.sombraCartao + ' !important;padding:14px 18px !important;min-width:0;text-align:left !important}' +
    '.kpis3 > .kpi::before{display:none !important}' +
    KPI_GRADE + '{gap:14px !important}' +
    KPI_ROTULO + '{font-size:12px !important;font-weight:700 !important;letter-spacing:.05em !important;text-transform:uppercase !important;color:#5b6b82 !important;line-height:1.35 !important;opacity:1 !important;text-align:left !important}' +
    KPI_NUMERO + '{font-size:clamp(19px,1.75vw,24px) !important;font-weight:900 !important;letter-spacing:-.02em !important;line-height:1.2 !important;margin:4px 0 !important;text-align:left !important;font-variant-numeric:tabular-nums}' +
    ':is(' + KPI_NUMERO + '):not(.up):not(.down):not(.pos):not(.neg){color:#14213d}' +
    KPI_APOIO + '{font-size:12.5px !important;line-height:1.4 !important;text-align:left !important}' +
    '.cards > .kpi > strong{color:#14213d !important}.cards > .kpi.primarykpi > strong{color:#1e7d5a !important}' +
    // faixa de números do Cashback (era uma tira dividida): vira cartões separados
    '.cash-kpis{background:transparent !important;border:0 !important;box-shadow:none !important;border-radius:0 !important;overflow:visible !important}' +
    // Colostro/AltaLYTE: a grade dos números tinha fundo cinza e sombra próprios
    '.kpis,.exec-kpis,.ukpis{background:transparent !important;box-shadow:none !important;border:0 !important;padding:0 !important}' +
    // mini-cartões
    '.cc-stat:not(.key),.stat-box{background:#f7f9fc !important;border:1px solid ' + PA.borda + ' !important;border-radius:12px !important;padding:10px 14px !important;text-align:left !important}' +
    '.cc-stat.key{border-radius:12px !important;padding:10px 14px !important}.cc-stat.key > .l{color:#c9d5ee !important}' +
    '.cc-stat > .v,.stat-box > .stat-val{font-size:19px !important;font-weight:900 !important;letter-spacing:-.02em !important;line-height:1.25 !important}' +
    '.stat-box{display:flex !important;flex-direction:column}.stat-box > .stat-label{order:-1;margin:0 0 2px !important}' +
    // cartões de conteúdo
    '.card:not(.kpi),.exec-card,.panel:not(#filters),.fold,.ach,.brief .bx{border-radius:18px !important;border-color:' + PA.borda + ' !important;box-shadow:' + PA.sombraCartao + ' !important}' +
    // campos
    CAMPO + '{height:32px !important;min-height:32px !important;box-sizing:border-box !important;padding:0 10px !important;font-size:13px !important;font-weight:400 !important;' +
      'border-radius:10px !important;border:1px solid ' + PA.borda + ' !important;background-color:#f7f9fc !important;color:#14213d !important}' +
    CAMPO + ':focus{outline:2px solid rgba(21,61,136,.3) !important;border-color:#153D88 !important;background-color:#fff !important}' +
    ROTULO_FILTRO + '{font-size:11.5px !important;font-weight:700 !important;letter-spacing:.05em !important;text-transform:uppercase !important;color:#5b6b82 !important;line-height:1.3 !important;opacity:1 !important}' +
    // a barra de filtros
    '.filters,.filtros,.barra,.alta-filtros{' + CARTAO + 'padding:10px 16px 12px !important;gap:8px 12px !important;align-items:end !important}' +
    // (há telas em que o dash esconde a barra de filtros, com display:none no próprio elemento: continua escondida)
    ':is(.topwrap .filters,.filtros,.barra,.alta-filtros):not([style*="none"]){display:grid !important;grid-template-columns:repeat(auto-fill,minmax(150px,1fr)) !important}' +
    ':is(.topwrap .filters,.filtros,.barra,.alta-filtros) > :is(.fgroup,.fg,.business-picker) > :is(select,input:not([type=checkbox]):not([type=radio])){width:100% !important;min-width:0 !important;max-width:none !important}' +
    ':is(.fgroup,.fg):not(.filter-extra){gap:4px !important;min-width:0}' +
    '.fclear,.alta-limpar,#reset{height:32px !important;width:auto !important;justify-self:start !important;align-self:end !important;margin:0 !important;padding:0 16px !important;' +
      'font-size:13px !important;font-weight:700 !important;line-height:1 !important;border-radius:100px !important;border:1px solid #c9d5ea !important;background:#fff !important;color:#153D88 !important;cursor:pointer}' +
    '.fclear:hover,.alta-limpar:hover,#reset:hover{background:#e8eefb !important}' +
    // botões de escolha
    '.seg{background:#eef2f8 !important;border-radius:100px !important;padding:3px !important;gap:2px !important}' +
    '.seg button{border-radius:100px !important;min-height:32px !important;padding:4px 14px !important;font-size:13px !important;font-weight:700 !important;box-shadow:none !important;justify-content:center;align-items:center !important}' +
    '.seg button.on{background:#153D88 !important;color:#fff !important}' +
    // títulos de seção e quadro "Sobre estes dados"
    '.card-h h3,.card > h3,.card > h2,.card-title,.card .cc-heading,.exec-card h2,.card-head h2,.panel > h2{font-size:15px !important;font-weight:900 !important;letter-spacing:-.01em !important;color:#14213d !important}' +
    '.section-h h2,.exec-toolbar h1,.subhead h2{font-size:20px !important;font-weight:900 !important;letter-spacing:-.01em !important;color:#14213d !important}' +
    'details.sobre-dados{background:#fff !important;border:1px solid ' + PA.borda + ' !important;border-left:1px solid ' + PA.borda + ' !important;border-radius:16px !important;box-shadow:' + PA.sombraCartao + ' !important}' +
    'details.sobre-dados > summary{color:#153D88 !important;font-weight:700 !important}' +
    '@media (max-width:700px){' + KPI_GRADE + '{gap:10px !important}' + KPI + '{padding:12px 14px !important}' +
      '.topwrap .filters,.filtros,.barra,.alta-filtros{grid-template-columns:repeat(2,minmax(0,1fr)) !important;padding:10px 12px !important}' +
      '.seg{border-radius:16px !important}}';
  // ---------------------------------------------------------------------------
  // TABELAS E BOTÕES IGUAIS (21/12/2026). Mesma ideia: as listas dizem qual classe faz qual papel.
  //   Tabela: cabeçalho azul-claro (#edf3fa), 12px/700 em maiúsculas; linhas de 13px separadas por um fio; linha de
  //   total no mesmo azul-claro, 900. Tabela densa (calendário, mês a mês, edição de valores) mantém o respiro dela.
  //   Botão: pílula. Principal = azul cheio; comum = branco com borda; pequeno (canto de cartão, linha de tabela) = 28px.
  // Cor com significado (convencional/sexado, VIP, verde/vermelho, linhas destacadas) continua do dash.
  var DENSA = ':is(.actmatrix,.an-tbl,.det-tbl,.cc-sugt,.db-table,.semen-table,.ph-tab,.cf-mes,.motor-fit table,.comparison-fit table,.tw > table:not(.dept-table),.compact,.comp-table-mini,.qt)';
  var BTN_PRINCIPAL = '.cl-btn.pri,.cc-btn.pri,.comp-btn:not(.comp-btn-secondary),.btn.p,.ph-btn:not(.sec),.actionrow > button:is(.primary,.active),.hist-actions > button.primary,.modal-btns > .btn:not(.ghost)';
  var BTN_COMUM = '.cl-btn:not(.pri),.cc-btn:not(.pri):not(.sm):not(.conv):not(.sex),.cash-reset,.comp-btn-light,.comp-btn-secondary,.btn.ghost,.aptnow > .btn,.ph-btn.sec,' +
    '.actionrow > button:not(.primary):not(.active):not(.smallbtn),.hist-actions > button:not(.primary)';
  var BTN_PEQUENO = '.png-btn,.an-btn,.cc-btn.sm:not(.conv):not(.sex),.smallbtn,.tableactions > button,.tabletools > button,.tbl-inline-filter > button,.scope-actions > button,.btn-mini,.btn.clear-table,.ph-banner button';
  var BTN_COR = '.cc-btn.sm:is(.conv,.sex),.vip-mk';   // só o formato; a cor diz o tipo
  function algum(l) { return ':is(' + l + ')'; }
  KIT +=
    'table thead th,table tr > th{background:#edf3fa !important;color:#536780 !important;font-size:12px !important;font-weight:700 !important;letter-spacing:.04em !important;text-transform:uppercase !important;border-bottom:1px solid #d8e2f0 !important;line-height:1.3 !important}' +
    'table' + DENSA + ' th{letter-spacing:.01em !important}table.actmatrix th{font-size:12px !important;letter-spacing:0 !important}' +
    // Portfólio (cliente x produto): com muitos produtos a coluna do nome encolhia até uma letra por linha
    'table.actmatrix :is(td,th):first-child{min-width:190px !important}' +
    'table.sem-tbl :is(th,td){border-left:0 !important;border-right:0 !important;border-top:0 !important}' +
    'table:not(' + DENSA + ') :is(th,td){padding:8px 10px !important}' +
    'table td{font-size:13px !important}table:not(' + DENSA + ') td{border-bottom-color:#e7edf6 !important;font-variant-numeric:tabular-nums}' +
    'thead th.sortable:not(.sort-asc):not(.sort-desc)::after{opacity:.4 !important}' +
    ':is(thead th.sortable,th.sortable):hover{background:#dfe9f6 !important;color:#153D88 !important}' +
    ':is(th.sorted,th.sort-asc,th.sort-desc){color:#153D88 !important}.actmatrix thead th.sorted{background:#153D88 !important;color:#fff !important}' +
    ':is(tr.tot,tr.exec-total,tr.ph-tot) > td,tfoot td{background:#edf3fa !important;font-weight:900 !important;border-top:1px solid #d8e2f0 !important;border-bottom:1px solid #d8e2f0 !important}' +
    ':is(.tbl-wrap,.tw,.exec-table-wrap,.cc-tblwrap,.cc-table,.cash-listscroll){border-radius:12px !important}' +
    // botões
    algum(BTN_PRINCIPAL + ',' + BTN_COMUM + ',' + BTN_PEQUENO + ',' + BTN_COR) + '{border-radius:100px !important;font-weight:700 !important;line-height:1.2 !important;box-sizing:border-box !important;box-shadow:none !important;cursor:pointer}' +
    algum(BTN_PRINCIPAL + ',' + BTN_COMUM) + '{min-height:32px !important;height:auto !important;padding:6px 16px !important;font-size:13px !important}' +
    algum(BTN_PEQUENO + ',' + BTN_COR) + '{min-height:28px !important;height:auto !important;padding:4px 12px !important;font-size:13px !important}' +
    algum(BTN_PRINCIPAL) + '{background:#153D88 !important;border:1px solid #153D88 !important;color:#fff !important}' +
    algum(BTN_PRINCIPAL) + ':hover{background:#0d1e3d !important}' +
    algum(BTN_COMUM + ',' + BTN_PEQUENO) + '{background:#fff !important;border:1px solid #c9d5ea !important;color:#153D88 !important}' +
    algum(BTN_COMUM + ',' + BTN_PEQUENO) + ':hover{background:#e8eefb !important}' +
    algum(BTN_PRINCIPAL + ',' + BTN_COMUM + ',' + BTN_PEQUENO) + ':disabled{opacity:.5 !important;cursor:default !important}' +
    // PNG/Excel do cartão ficam juntos, no canto direito
    '.png-btn{white-space:nowrap}.card-h > .png-btn{flex:none}.card-h > :is(.png-btn,[style*="margin-left:auto"]) + .png-btn{margin-left:0 !important}' +
    '.sorthead{font-size:12px !important;font-weight:700 !important;text-transform:uppercase !important;letter-spacing:.04em !important}' +
    '.cash-link{color:#153D88 !important;font-weight:700 !important;font-size:13px !important}.exec-link{color:#153D88 !important;font-size:13px !important;font-weight:700 !important}' +
    // escolhas que ainda eram caixinhas ou abas sublinhadas: mesma pílula dos outros botões de escolha
    ':is(.pa-seg,.ph-seg,.cc-tabs){display:inline-flex !important;flex-wrap:wrap;background:#eef2f8 !important;border:0 !important;border-radius:100px !important;padding:3px !important;gap:2px !important;overflow:visible !important}' +
    ':is(.pa-seg,.ph-seg,.cc-tabs) button{border:0 !important;border-radius:100px !important;margin:0 !important;min-height:28px;padding:4px 14px !important;font-size:13px !important;font-weight:700 !important;background:transparent !important;color:#33445e !important}' +
    ':is(.pa-seg,.ph-seg,.cc-tabs) button.on{background:#153D88 !important;color:#fff !important}' +
    '@media (max-width:700px){:is(.pa-seg,.ph-seg,.cc-tabs){border-radius:16px !important}}';
  function pilulas(sel, ativa) {
    return sel + '{color:#33445e !important;border-radius:100px !important;font-weight:700 !important;border:0 !important;box-shadow:none !important;background:transparent !important}' +
      sel + ':hover{background:#e8eefb !important;color:#153D88 !important}' +
      ativa + '{background:#153D88 !important;color:#fff !important}' +
      sel + '::after,' + sel + '::before{display:none !important}';
  }
  // Colostro/AltaLYTE: o cabeçalho deixa de ser fixo; abas e filtros continuam fixos, um logo abaixo do
  // outro, na mesma ordem dos outros dashs (abas em cima, filtros embaixo). Ganham o botão "Limpar", que
  // devolve os filtros ao que estavam quando o dash abriu.
  var JS_PILHA_VENDAS =
    '(function(){var ini=null;function q(s){return document.querySelector(s)}' +
    'function f(){var a=q(".filtros"),t=q(".tabs");if(t)t.style.top="0px";if(a)a.style.top=(t?t.offsetHeight+8:0)+"px";}' +
    'function campos(){return Array.prototype.slice.call(document.querySelectorAll(".filtros select"))}' +
    'function monta(){var a=q(".filtros"),t=q(".tabs");if(!a||!t)return;a.parentNode.insertBefore(t,a);' +
    'var b=document.createElement("button");b.type="button";b.className="alta-limpar";b.textContent="Limpar";a.appendChild(b);' +
    'b.onclick=function(){if(!ini)return;var m=ini.filter(function(x){return x[0].value!==x[1]});m.forEach(function(x){x[0].value=x[1]});' +
    'm.forEach(function(x){x[0].dispatchEvent(new Event("change",{bubbles:true}))});};f();}' +
    'window.addEventListener("resize",f);document.addEventListener("DOMContentLoaded",monta);' +
    'window.addEventListener("load",function(){f();ini=campos().map(function(s){return [s,s.value]});});setTimeout(f,800);})();';
  // Metas: as abas (Ranking/Carteira) saem de dentro da barra e viram o cartão de abas; cada filtro ganha o rótulo em cima.
  var JS_METAS =
    'document.addEventListener("DOMContentLoaded",function(){var b=document.getElementById("barra");if(!b)return;' +
    'var a=b.querySelector(".abas");if(a){a.classList.add("alta-abas");b.parentNode.insertBefore(a,b);}' +
    'Array.prototype.slice.call(b.querySelectorAll(":scope > label")).forEach(function(l){var s=l.nextElementSibling;if(!s||s.tagName!=="SELECT")return;' +
    'var g=document.createElement("div");g.className="fgroup";b.insertBefore(g,l);g.appendChild(l);g.appendChild(s);if(!l.htmlFor&&s.id)l.htmlFor=s.id;});});';
  // Inteligência: as abas saem de dentro do cabeçalho azul e viram o mesmo cartão branco dos outros.
  var JS_INTEL =
    'document.addEventListener("DOMContentLoaded",function(){var h=document.querySelector("body > .hdr"),t=document.getElementById("tabs");' +
    'if(h&&t){t.classList.add("alta-abas");h.parentNode.insertBefore(t,h.nextSibling);}});';
  // Painel: "Ver" e "Escopo" saem do cabeçalho azul e viram a barra de filtros, abaixo das abas, como nos outros.
  var JS_PAINEL =
    'document.addEventListener("DOMContentLoaded",function(){var n=document.getElementById("businessNav"),p=document.querySelector(".business-picker"),e=document.getElementById("scopeBar");' +
    'if(!n||!p)return;var c=document.createElement("div");c.className="alta-filtros no-print";n.parentNode.insertBefore(c,n.nextSibling);c.appendChild(p);if(e)c.appendChild(e);' +
    'window.dispatchEvent(new Event("resize"));});';

  // Neonatos e Market Share: a faixa azul de cima sai (a barra branca já mostra
  // Alta e o nome) e a apresentação (.intro) vira o cartão azul.
  var MOLDURA_INTRO = {
    css:
      'html body{background:' + PA.fundo + ' !important}' +
      'header.top{display:none !important}' +
      '.wrap{max-width:none !important;padding:16px 24px 40px !important}' +
      '.wrap > .intro{' + HERO + 'padding:16px 22px !important;margin-bottom:10px !important;color:#fff !important;align-items:center !important}' +
      '.wrap > .intro h1{font-size:21px !important;font-weight:900 !important;letter-spacing:-.01em !important;line-height:1.2 !important;margin:3px 0 !important}' +
      '.wrap > .intro h1 br{content:"";display:inline-block !important;width:.28em}.wrap > .intro p{font-size:13px !important;line-height:1.45 !important}' +
      '.wrap > .intro .asof{padding:9px 14px !important}' +
      // os rótulos ficam na mesma linha mesmo quando um filtro tem nota embaixo
      '.wrap > .filters{align-items:flex-start !important;gap:10px 18px !important}' +
      // aba única não é aba; o "Trocar mercado" já está na barra de filtros
      '.vtabs:not(:has(> button ~ button)),.vtabs > .vapt{display:none !important}' +
      '.vtabs{margin-bottom:10px !important}' +
      '.wrap > .intro h1,.wrap > .intro p,.wrap > .intro b,.wrap > .intro span{color:#fff !important}' +
      '.wrap > .intro .eyebrow{color:rgba(255,255,255,.75) !important}' +
      '.wrap > .intro .asof{background:rgba(255,255,255,.1) !important;border:1px solid rgba(255,255,255,.22) !important;box-shadow:none !important;color:#fff !important}' +
      '.wrap > .intro .asof small,.wrap > .intro .asof strong{color:#fff !important}' +
      '.wrap > .intro .asof small{color:rgba(255,255,255,.7) !important}' +
      '.filters,.vtabs{' + CARTAO + '}' +
      '.vtabs{padding:6px !important}' +
      pilulas('.vtabs > button', '.vtabs > button.on') + '.vtabs > button{padding:8px 14px !important}'
  };

  var MOLDURA = {
    // Painel Executivo: <header> vira o cartão azul; abas num cartão branco.
    painel: {
      css:
        'html body{background:' + PA.fundo + ' !important}' +
        'body > header{' + HERO + 'margin:16px 24px 0 !important;padding:10px 8px 4px !important}' +
        'body > header .hbar > img:first-child{display:none !important}' +
        'body > header .scope-bar{background:rgba(255,255,255,.07) !important;border-top:1px solid rgba(255,255,255,.12) !important;margin:6px -8px -4px !important;border-radius:0 0 12px 12px}' +
        '#businessNav{background:transparent !important;box-shadow:none !important;border:0 !important;padding:12px 24px 0 !important}' +
        '#businessNav #tabs{' + CARTAO + 'padding:6px !important;gap:4px !important}' +
        pilulas('#businessNav #tabs .tab', '#businessNav #tabs .tab.on') +
        '#businessNav #tabs .tab{font-size:13.5px !important;padding:8px 14px !important}' +
        'body > details.sobre-dados,#neoBaseSistema{margin-left:24px !important;margin-right:24px !important;border-radius:16px !important}' +
        '.alta-filtros{margin:10px 24px 0 !important}' +
        '.alta-filtros .business-picker{display:flex !important;flex-direction:column !important;align-items:stretch !important;gap:4px !important;background:none !important;border:0 !important;padding:0 !important;grid-column:span 2;width:auto !important}' +
        '.alta-filtros .scope-bar{grid-column:3 / -1;display:flex !important;flex-wrap:wrap;align-items:center;gap:6px 14px;background:none !important;border:0 !important;padding:0 !important;margin:0 !important;max-width:none !important;color:#5b6b82 !important;min-height:32px}' +
        '.alta-filtros .scope-bar > details > summary{color:#14213d !important;background:#f7f9fc !important;border:1px solid ' + PA.borda + ' !important;border-radius:10px !important;min-height:32px;box-sizing:border-box;padding:0 10px !important;align-items:center}' +
        '.alta-filtros .scope-bar #scopeSummary,.alta-filtros .scope-bar #scopeCount,.alta-filtros .scope-bar #scopeAmount{color:#5b6b82 !important}' +
        '.alta-filtros .scope-bar #scopeNotice{color:#8a5a00 !important}' +
        'body > header .hbar{padding:8px 14px !important}' +
        'body > header .htitle{font-size:21px !important;font-weight:900 !important;line-height:1.25 !important}' +
        'body > header .htitle small{font-size:12px !important;line-height:1.4 !important}' +
        '.exec-filter select{min-width:170px}' +
        '@media (max-width:900px){.alta-filtros .business-picker,.alta-filtros .scope-bar{grid-column:1/-1}.alta-filtros .business-picker{order:0 !important}' +
          'body > header .htitle{flex:1 1 100% !important}.alta-filtros .scope-bar > details > summary{flex-wrap:wrap;padding:6px 10px !important}}' +
        'body > main{padding-left:24px !important;padding-right:24px !important;max-width:none !important}',
      js: JS_PAINEL
    },
    // CRIA, Integra e Cashback (mesma base): faixa de cima vira o cartão azul,
    // abas e filtros em cartões brancos logo abaixo (o bloco continua fixo).
    cria: null, integra: null, cashback: null,
    colostro: {
      css:
        'html body{background:' + PA.fundo + ' !important}' +
        '.hdr{position:relative !important;top:auto !important;' + HERO + 'margin:16px 24px 10px !important}' +
        '.hdr-brand img,.hdr-brand i{display:none !important}' +
        '.tabs{' + CARTAO + 'margin:0 24px !important;padding:5px 6px !important}' +
        '.filtros{margin:8px 24px 0 !important}' +
        '.filtros > .sep{display:none !important}.fg:has(> #sel-ate) > .fl{font-size:0 !important}.fg:has(> #sel-ate) > .fl::after{content:"Até";font-size:11.5px}' +
        pilulas('.tabs .tab', '.tabs .tab.active') +
        '.tabs .tab{margin-right:2px;padding:8px 14px !important}' +
        'html body :is(#tbl-clientes,#tbl-inativos,#tbl-perdidos) td:nth-child(n+7){white-space:nowrap}' +
        // tabelas de até 13 colunas: um pouco menos de respiro, para caberem sem rolar mais do que antes
        'html body :is(.tbl-wrap,.cc-table) table :is(th,td){padding:8px 7px !important}html body .tbl-wrap table th.sortable{padding-right:19px !important;letter-spacing:0 !important;white-space:normal !important}' +
        'details.sobre-dados{margin:10px 24px 0 !important;border-radius:16px !important}',
      js: JS_PILHA_VENDAS
    },
    altalyte: null,
    neonatos: MOLDURA_INTRO,
    share: MOLDURA_INTRO,
    // Inteligência: o cabeçalho escuro vira o cartão azul; as abas (com o
    // número embaixo) ficam num cartão branco logo abaixo dele.
    intel: {
      css:
        'html body{background:' + PA.fundo + ' !important}' +
        'body > .hdr{' + HERO + 'margin:16px 24px 0 !important;padding:20px 22px 14px !important}' +
        '#tabs.alta-abas{' + CARTAO + 'margin:10px 24px 0 !important;padding:5px 6px !important;gap:2px !important}' +
        pilulas('#tabs.alta-abas > button', '#tabs.alta-abas > button.on') +
        '#tabs.alta-abas > button.on *{color:#fff !important}' +
        '#tabs.alta-abas > button{border-radius:14px !important;padding:6px 11px !important}' +   // abas de duas linhas: pílula vira oval
        '#tabs.alta-abas .n{font-size:13px !important}#tabs.alta-abas .v{opacity:.85}' +
        // no celular os cartões de achado passavam da largura da tela
        '@media (max-width:700px){.achados{grid-template-columns:minmax(0,1fr) !important}.achados .ach,.achados .ach *{min-width:0}}' +
        'body > .hdr h1{font-size:21px !important;font-weight:900 !important}' +
        'body > main{padding-left:24px !important;padding-right:24px !important;max-width:none !important}',
      js: JS_INTEL
    },
    metas: {
      css:
        'html body{background:' + PA.fundo + ' !important}' +
        'body > .hdr{' + HERO + 'margin:16px 24px 10px !important;padding:16px 22px !important}' +
        'body > .hdr h1{font-size:21px !important}' +
        '.alta-abas{' + CARTAO + 'margin:0 24px !important;padding:5px 6px !important;display:flex;gap:4px;flex-wrap:wrap}' +
        pilulas('.alta-abas > button', '.alta-abas > button.on') +
        '.alta-abas > button{font-size:13px !important;padding:8px 14px !important}' +
        '.barra{margin:8px 24px 0 !important;top:0 !important}.card svg{max-height:300px}' +
        '.barra .fgroup{display:flex;flex-direction:column}.barra .fgroup:first-child{grid-column:span 2}' +
        'body > main{max-width:none !important;padding:16px 24px 60px !important}',
      js: JS_METAS
    },
    // Margem V10: arquivo pronto do Fael. Aqui entra só CSS (nenhum texto, número ou script dela muda): o
    // cabeçalho vira o cartão azul, as áreas e as abas viram pílulas e os filtros vêm depois das abas.
    margem: {
      css:
        'html body{background:' + PA.fundo + ' !important}' +
        'body > header{' + HERO + 'margin:16px 24px 10px !important;padding:0 !important}' +
        'body > header .headwrap{max-width:none !important;padding:16px 22px !important;margin:0 !important}' +
        // logo e "Voltar" já estão na barra branca do portal
        'body > header .brandlogo,body > header .portalback,body > header .headtitle small{display:none !important}' +
        'body > header .headtitle{border-left:0 !important;padding-left:0 !important}' +
        'body > header .headtitle h1{font-size:21px !important;margin:0 0 2px !important}' +
        'body > header .headtitle div{color:rgba(255,255,255,.8) !important}' +
        'body > main{max-width:none !important;padding:0 24px 40px !important;display:flex;flex-direction:column}' +
        'body > main > *{min-width:0;width:100%;order:5}' +
        'body > main > .workspace{display:none !important}' +
        'body > main > #areatiles{order:1;' + CARTAO + 'display:flex !important;flex-wrap:wrap;padding:5px 6px !important;margin:0 0 8px !important;gap:4px !important}' +
        'body > main > .navwrap{order:2;' + CARTAO + 'padding:5px 6px !important;margin:0 0 8px !important;position:relative;z-index:6}' +
        'body > main > #filters{order:3;' + CARTAO + 'padding:10px 16px 12px !important;margin:0 0 14px !important}' +
        '#filters .filters{display:grid !important;grid-template-columns:repeat(auto-fill,minmax(150px,1fr)) !important;background:none !important;border:0 !important;box-shadow:none !important;padding:0 !important;border-radius:0 !important}' +
        '#filters .field{gap:4px !important}#filters .field :is(select,input){width:100% !important;max-width:none !important}' +
        ':is(.simgrid,#out) .filters{background:none !important;border:0 !important;box-shadow:none !important;padding:0 !important;border-radius:0 !important}' +
        'body > main nav{padding:0 !important;gap:4px !important}' +
        pilulas('#areatiles > .areaTile', '#areatiles > .areaTile.active') + pilulas('#nav > button', '#nav > button.active') +
        '#areatiles > .areaTile,#nav > button{padding:8px 14px !important;font-size:13px !important;min-height:32px !important}' +
        '#areatiles > .areaTile .tilelabel{font-size:13px !important;color:inherit !important}' +
        '.executive-area{border-top-color:var(--accent) !important}' +
        '#out .cards{margin-bottom:14px !important}.executive-areas{margin-bottom:14px !important}' +
        '.panel:not(#filters){padding:16px 18px !important;margin-bottom:14px !important}.fold{padding:12px 18px !important;margin-bottom:10px !important}' +
        '.fold > .panel{border-radius:0 !important;box-shadow:none !important;padding:0 !important}'
    }
  };
  MOLDURA.altalyte = MOLDURA.colostro;
  MOLDURA.cria = MOLDURA.integra = MOLDURA.cashback = {
    css:
      'html body{background:' + PA.fundo + ' !important}' +
      '.topwrap{background:' + PA.fundo + ' !important;padding:16px 24px 6px !important;box-shadow:none !important}' +
      '.topwrap header.top{background:none !important;padding:0 !important;box-shadow:none !important;border:0 !important}' +
      '.topwrap .top-row{' + HERO + 'padding:12px 18px !important}' +
      '.topwrap .brand-mark img.logo{display:none !important}' +
      '.topwrap .tabs-shell{' + CARTAO + 'padding:5px 6px !important;margin-top:8px !important}' +
      pilulas('.topwrap .tabs-shell .tab', '.topwrap .tabs-shell .tab.active') +
      // "Mais ▾" era branco (feito para a faixa escura) e sumia no cartão branco das abas
      '.topwrap .tabmore-btn{border:0 !important;border-radius:100px !important;padding:7px 14px !important;font-weight:700 !important;color:#33445e !important}' +
      '.topwrap .tabmore-btn:hover{background:#e8eefb !important;color:#153D88 !important}.topwrap .tabmore-btn.active{background:#153D88 !important;color:#fff !important}' +
      '.tabmore-menu{background:#fff !important;border:1px solid ' + PA.borda + ' !important;border-radius:14px !important;box-shadow:0 10px 24px rgba(20,33,61,.18) !important}' +
      // ao abrir, o dash tira o menu de dentro das abas e põe no fim da página: os itens precisam de cor própria
      'html body .tabmore-menu .tab{background:transparent !important;color:#33445e !important;border:0 !important;border-radius:9px !important;box-shadow:none !important;margin:0 !important;padding:8px 12px !important;font-size:13px !important;font-weight:700 !important;line-height:16px !important}' +
      'html body .tabmore-menu .tab:hover{background:#e8eefb !important;color:#153D88 !important}html body .tabmore-menu .tab.active{background:#153D88 !important;color:#fff !important}' +
      '.topwrap .tabs-shell > *{align-items:center !important}.wrap{max-width:none !important}' +
      '.topwrap .filters{' + CARTAO + 'margin-top:8px !important}'
  };

  // ---------- ENQUADRAMENTO (23/12/2026, Fael: "aproveitar a capacidade da tela do computador") ----------
  // Medida de referência: notebook com 1280 x 600 px úteis. Igual em todos os dashs:
  //   1. abas e filtros numa faixa só (.alta-fixo), sempre presa no topo, com os filtros numa linha;
  //   2. sem o cartão azul de cima: o nome e a logo já estão na barra do portal. O que ele explicava (base, data de
  //      corte, observações) vira uma linha pequena (.alta-info) no começo da página, que rola junto;
  //   3. cartões, títulos e tabelas com menos respiro; a página usa a largura toda.
  // QUADRO: abas, filtros e info de cada dash (seletores). Margem não recebe script: resolve só no CSS dela.
  var QUADRO = {
    painel: { abas: '#businessNav', filtros: '.alta-filtros', info: 'body > header' },
    cria: { abas: '.topwrap .tabs-shell', filtros: '#filters', info: '.topwrap .top-actions', dentro: '.topwrap' },
    colostro: { abas: '.tabs', filtros: '.filtros', info: '.hdr' },
    intel: { abas: '#tabs', info: 'body > .hdr' },
    neonatos: { abas: '.vtabs', filtros: '.wrap > .filters', info: '.wrap > .intro' }
  };
  QUADRO.integra = QUADRO.cashback = QUADRO.cria; QUADRO.altalyte = QUADRO.colostro; QUADRO.share = QUADRO.neonatos;

  // Roda dentro do dash, depois dos scripts de MOLDURA.
  function enquadrar(Q) {
    document.addEventListener('DOMContentLoaded', function () {
      function q(s) { return s && document.querySelector(s); }
      var abas = q(Q.abas), fil = q(Q.filtros), info = q(Q.info), fixo = q(Q.dentro);
      if (!abas && !fil) return;
      if (!fixo) { fixo = document.createElement('div'); document.body.insertBefore(fixo, document.body.firstChild); if (abas) fixo.appendChild(abas); if (fil) fixo.appendChild(fil); }
      fixo.classList.add('alta-fixo', 'no-print');
      if (info) { info.classList.add('alta-info'); [].forEach.call(info.querySelectorAll('h1 br'), function (b) { b.replaceWith(' '); }); fixo.parentNode.insertBefore(info, fixo.nextSibling); }
      // altura da faixa, para o que rolar até uma seção não parar escondido embaixo dela
      function alt() { document.documentElement.style.setProperty('--fixo', fixo.offsetHeight + 'px'); }
      alt(); if (window.ResizeObserver) new ResizeObserver(alt).observe(fixo);
    });
  }

  var LINHA_FILTROS = ':is(.topwrap .filters,.alta-fixo .filters,.filtros,.alta-filtros)';
  var CSS_QUADRO =
    'html{scroll-padding-top:calc(var(--fixo,90px) + 8px)}' +
    '.alta-fixo{position:sticky !important;top:0 !important;z-index:60 !important;background:#fff !important;margin:0 !important;padding:0 !important;border-bottom:1px solid ' + PA.borda + ' !important;box-shadow:0 4px 12px rgba(20,33,61,.06) !important}' +
    // abas: uma linha, encostadas à esquerda
    ':is(.alta-fixo .tabs-shell,.alta-fixo > .tabs,.alta-fixo > .vtabs,.alta-fixo > #tabs.alta-abas,.alta-fixo #businessNav #tabs){background:none !important;border:0 !important;border-radius:0 !important;box-shadow:none !important;margin:0 !important;padding:5px 14px !important;position:static !important}' +
    '.alta-fixo #businessNav{padding:0 !important;position:static !important}' +
    '.alta-fixo .tabs-shell .tab,.alta-fixo > .tabs .tab,.alta-fixo > .vtabs > button,.alta-fixo #businessNav #tabs .tab,.topwrap .tabmore-btn{font-size:13px !important;line-height:16px !important;padding:6px 11px !important;margin:0 !important;border-radius:9px !important}' +
    '.alta-fixo > #tabs.alta-abas > button{padding:3px 10px !important;border-radius:9px !important}' +
    // filtros: uma linha; cada campo encolhe até caber e não passa de 230px
    LINHA_FILTROS + '{background:none !important;border:0 !important;border-top:1px solid #edf1f7 !important;border-radius:0 !important;box-shadow:none !important;margin:0 !important;padding:5px 20px 7px !important;gap:0 8px !important;position:static !important;max-width:none !important;width:auto !important}' +
    ':is(.topwrap .filters,.filtros):not([style*="none"]){display:flex !important;flex-wrap:nowrap !important;align-items:flex-end !important}' +
    ':is(.topwrap .filters,.filtros) > :is(.fgroup,.fg){flex:1 1 0 !important;max-width:230px !important}' +
    ':is(.topwrap .filters,.filtros) > :is(.fclear,.alta-limpar){flex:none !important;height:28px !important;padding:0 13px !important;font-size:13px !important}' +
    '.alta-fixo ' + ROTULO_FILTRO.split(',').join(',.alta-fixo ') + '{font-size:11.5px !important;letter-spacing:0 !important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.alta-fixo :is(.fgroup,.fg){gap:1px !important}' +
    '.alta-fixo ' + CAMPO + '{height:28px !important;min-height:28px !important;padding:0 6px !important;font-size:13px !important;border-radius:8px !important;text-overflow:ellipsis}' +
    '.alta-fixo .seg button{min-height:26px !important;padding:2px 12px !important;font-size:13px !important;line-height:1.15 !important}' +
    '.alta-fixo .seg{padding:2px !important}' +
    // a linha que explica os dados
    'html body .alta-info.alta-info{position:static !important;display:flex !important;flex-wrap:wrap;align-items:baseline !important;justify-content:flex-start !important;gap:2px 16px !important;box-sizing:border-box;width:auto !important;max-width:none !important;min-height:0 !important;margin:9px 20px 0 !important;font-size:12px !important;line-height:1.45 !important;background:none !important;border:0 !important;border-radius:0 !important;box-shadow:none !important;padding:0 !important}' +
    'html body .alta-info.alta-info *{color:#5b6b82 !important;text-shadow:none !important}' +
    'html body .alta-info.alta-info :is(b,strong,h1){color:#14213d !important}' +
    '.alta-info :is(.demo-flag,.hdr-badge){all:unset;font-size:12px !important;line-height:1.45 !important}' +
    // página e cartões
    'body > main,.wrap{padding:10px 20px 32px !important;max-width:none !important}' +
    KPI_GRADE + '{gap:10px !important;margin-top:0 !important}' +
    KPI + '{padding:9px 14px !important;border-top-width:3px !important;border-radius:14px !important}' +
    KPI_ROTULO + '{font-size:12px !important;letter-spacing:.03em !important;line-height:1.25 !important;min-height:0 !important;margin:0 !important}' +
    KPI_NUMERO + '{font-size:clamp(18px,1.6vw,22px) !important;margin:2px 0 !important}' +
    KPI_APOIO + '{font-size:12.5px !important;line-height:1.3 !important;margin-top:0 !important}' +
    '.card:not(.kpi),.exec-card,.fold,.ach,.brief .bx,.panel:not(#filters){border-radius:14px !important}' +
    '.card:not(.kpi):not(.pad0){padding:12px 14px !important}' +
    'p.tab-intro{max-width:none !important;margin:0 0 8px !important}td > input.bd-in{padding:2px 8px !important;min-height:0 !important;height:26px !important}' +
    '.section-h{margin:4px 0 8px !important;gap:4px 12px !important;align-items:baseline !important}' +
    '.section-h h2,.exec-toolbar h1,.subhead h2{font-size:18px !important;line-height:1.3 !important}' +
    'details.sobre-dados{margin:8px 0 !important;padding:6px 14px !important;border-radius:12px !important;font-size:12.5px !important}' +
    'details.sobre-dados > summary{padding:0 !important;margin:0 !important;min-height:0 !important}' +
    'table:not(' + DENSA + ') :is(th,td){padding:6px 10px !important}' +
    '@media (max-width:1000px){.alta-fixo{position:static !important}:is(.topwrap .filters,.filtros):not([style*="none"]){display:grid !important;grid-template-columns:repeat(auto-fill,minmax(130px,1fr)) !important}}';

  // O que só um dash precisa para entrar no mesmo enquadramento.
  var CSS_QUADRO_DE = {
    cria: '.topwrap header.top{padding:0 !important;margin:0 !important;background:none !important;border-radius:0 !important;box-shadow:none !important}.topwrap .top-row{display:none !important}' +
      // Clientes cadastrados: situação, ordem e Excel numa linha só
      '#ciGridWrap:not([style*="none"]){display:flex !important;flex-wrap:wrap;align-items:center;gap:8px 18px}#ciGridWrap > *{margin:0 !important}#ciGridWrap > :is(.ci-count,.ci-grid){flex:1 0 100%}#ciGridWrap > .ci-bar-top{order:1}#ciGridWrap > :is(.ci-count,.ci-grid){order:2}#ciGrid ~ *{order:3}' +
      '#ciGridWrap > .ci-filt{display:flex !important;align-items:center;gap:14px;flex:1 1 300px;justify-content:flex-end;padding:0 !important}#ciFilt .ci-f{display:flex !important;flex-direction:row !important;align-items:center;gap:8px;white-space:nowrap;margin:0 !important}#ciFilt select{width:auto !important;height:30px !important;min-height:30px !important;padding:0 8px !important}#ciFilt .hint{font-size:11.5px !important;flex:0 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}@media (max-width:1000px){#ciGridWrap > .ci-filt{flex-wrap:wrap;justify-content:flex-start}#ciFilt .hint{white-space:normal !important;flex:1 0 100% !important}}',
    // o nome da área está no filtro "Ver"; fica só a linha de base e data
    painel: '.alta-info :is(.hbar,.htitle){display:block !important;position:static !important;margin:0 !important;padding:0 !important;text-align:left !important;width:auto !important;max-width:none !important}' +
      'html body .alta-info .htitle{font-size:0 !important;line-height:0 !important}html body .alta-info .htitle small{display:inline !important;font-size:12px !important;line-height:1.45 !important;margin-right:14px !important}' +
      'body > details.sobre-dados,#neoBaseSistema{margin-left:20px !important;margin-right:20px !important}body > main{padding-top:8px !important}.exec-shell{max-width:none !important}' +
      '.alta-filtros{display:flex !important;align-items:flex-end !important}.alta-filtros .business-picker{flex:0 0 260px !important;gap:1px !important}.alta-filtros .scope-bar{flex:1 1 auto !important;min-height:0 !important;display:grid !important;grid-template-columns:auto 1fr !important;gap:0 14px !important;font-size:12px !important;line-height:15px !important}' +
      '.alta-filtros .scope-bar > details{grid-row:1 / 3}.alta-filtros .scope-bar > details > summary{min-height:28px !important;height:28px !important;border-radius:8px !important}.alta-filtros .scope-bar :is(#scopeAmount,#scopeNotice){grid-column:2;margin:0 !important;width:auto !important;line-height:15px !important}' +
      '@media (max-width:1000px){.alta-filtros{flex-wrap:wrap}.alta-filtros .business-picker{flex:1 0 100% !important}.alta-filtros .scope-bar{grid-template-columns:1fr !important}.alta-filtros .scope-bar > *{grid-column:1 !important;grid-row:auto !important}}',
    colostro: '.alta-info .hdr-left{display:none !important}.alta-info .hdr-right{display:flex !important;flex-wrap:wrap;gap:2px 16px !important}' +
      '.alta-fixo > .tabs .tab{font-size:13px !important;padding:6px 6px !important;letter-spacing:-.01em}' +
      // mapa maior, para as siglas do Nordeste e do DF não se encostarem
      '@media (min-width:1001px){#mapa-brasil,#mapa-brasil svg{height:560px !important;max-height:none !important}}' +
      'body > details.sobre-dados{margin:8px 20px 0 !important}',
    // (na tabela de estados, título comprido quebra em duas linhas em vez de empurrar a tabela para fora)
    intel: '.tbl-wrap.tuf th{white-space:normal !important}@media (max-width:1000px){.t > .x{white-space:normal !important;min-width:0}}.alta-info .t{display:contents !important}.alta-info h1{display:none !important}.alta-info .selo{background:#eef3fb !important;border:0 !important;border-radius:99px !important;padding:1px 10px !important;margin:0 !important;font-size:11.5px !important}' +
      '.alta-info .ia{display:contents !important}.alta-info .lead{flex:1 1 560px !important;max-width:none !important;font-size:12.5px !important;line-height:1.5 !important;margin:0 !important}.alta-info .pulse{display:none !important}' +
      '.alta-info .cont{display:flex !important;gap:2px 16px !important;flex-wrap:wrap;margin:0 !important}.alta-info .cont > div{all:unset;font-size:12px !important}.alta-info .cont :is(b,span){display:inline !important;font-size:12px !important;margin:0 3px 0 0 !important}.alta-info .cont b{font-size:14px !important}' +
      '.alta-fixo > #tabs.alta-abas > button{flex:1 1 auto !important;min-width:0 !important;overflow:hidden;padding:3px 8px !important}.alta-fixo > #tabs.alta-abas .n{font-size:13px !important}.alta-fixo > #tabs.alta-abas .v{font-size:11.5px !important}.alta-fixo > #tabs.alta-abas > button *{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    neonatos: '.alta-info .eyebrow{display:none !important}.alta-info > div:first-child{flex:1 1 620px;max-width:none !important}' +
      'html body .alta-info h1{font-size:18px !important;line-height:1.3 !important;margin:0 !important;color:#14213d !important}html body .alta-info h1 span{color:#153D88 !important}.alta-info p{font-size:12.5px !important;margin:0 !important;max-width:none !important}' +
      '.alta-info .asof{all:unset;font-size:12px !important;text-align:right}.alta-info .asof small{display:none !important}.alta-info .asof strong{display:block;font-size:12px !important;font-weight:400 !important;margin:0 !important;color:#5b6b82 !important}' +
      '.wrap{padding-top:8px !important}',
    // Margem: só CSS. Áreas e menu na 1ª linha, filtros na 2ª, as duas presas no topo.
    margem: 'html body{padding-top:0 !important;position:relative}' +
      // o período das notas fiscais (texto do cabeçalho) vira a linha pequena no começo da página, como nos outros
      'html body > header{all:unset !important;position:absolute !important;top:102px !important;left:20px !important;right:20px !important;z-index:1 !important;font-size:12px !important;line-height:17px !important;color:#5b6b82 !important}html body > header .headwrap.headwrap.headwrap,html body > header .headwrap.headwrap *{all:unset !important}html body > header .headwrap.headwrap :is(img,small,h1,a,style,script){display:none !important}#sectionhead{padding-top:22px !important}@media (max-width:1000px){html body > header{position:static !important;display:block !important;margin:6px 20px !important}#sectionhead{padding-top:0 !important}}' +
      'body > main{display:flex !important;flex-flow:row wrap !important;align-content:flex-start;padding:0 20px 32px !important;margin:0 !important}' +
      'body > main > *{flex:1 0 100%;min-width:0;max-width:100%;order:3;box-sizing:border-box}' +
      'html body #areatiles,html body .navwrap{flex:0 0 auto !important;height:42px !important;margin:0 !important;padding:4px 0 !important;border:0 !important;border-radius:0 !important;box-shadow:none !important;background:#fff !important;position:sticky !important;top:0 !important;z-index:60 !important;display:flex !important;align-items:center !important;order:-3}' +
      'html body #areatiles{width:auto !important;margin-left:-20px !important;padding-left:14px !important}html body .navwrap{flex:1 1 0 !important;margin-right:-20px !important;padding:0 20px 0 14px !important;order:-2}html body .navwrap::before{content:"";width:1px;height:22px;background:' + PA.borda + ';margin-right:10px;flex:none}.navwrap nav{flex:1}' +
      ':is(#areatiles .areaTile,.navwrap #nav > button){padding:6px 11px !important;min-height:0 !important;height:28px !important;font-size:13px !important;line-height:16px !important;border-radius:9px !important}#areatiles .areaTile .tilelabel{font-size:13px !important;line-height:16px !important}' +
      'html body #filters.panel:not([style*="none"]){order:-1;display:flex !important;flex-wrap:wrap;align-items:flex-end;gap:0 14px;flex:1 0 calc(100% + 40px) !important;max-width:none !important;margin:0 -20px 8px !important;padding:5px 20px 7px !important;border:0 !important;border-top:1px solid #edf1f7 !important;border-bottom:1px solid ' + PA.borda + ' !important;border-radius:0 !important;box-shadow:0 4px 12px rgba(20,33,61,.06) !important;background:#fff !important;position:sticky !important;top:42px !important;z-index:55 !important}' +
      '#filters > .filters{flex:1 1 520px;margin:0 !important;gap:0 8px !important;align-items:flex-end !important}#filters .field label{font-size:11.5px !important;letter-spacing:0 !important;margin:0 0 1px !important;line-height:12px !important}#filters :is(select,input:not([type=checkbox])){height:28px !important;min-height:28px !important;padding:0 6px !important;font-size:13px !important;border-radius:8px !important}#filters #reset{height:28px !important;min-height:28px !important;padding:0 13px !important;font-size:13px !important}' +
      '#filters > details.advanced{flex:0 0 auto;margin:0 !important;padding:0 0 5px !important;border:0 !important}#filters > details.advanced[open]{flex:1 0 100%;padding-top:6px !important}#filters > details.advanced > summary{padding:0 !important;font-size:13px !important}' +
      '#sectionhead,#sectionhead .subhead{margin:0 !important;padding:0}#sectionhead{margin-bottom:8px !important}' +
      '@media (max-width:1000px){html body :is(#areatiles,.navwrap,#filters.panel){position:static !important;flex:1 0 100% !important;height:auto !important;flex-wrap:wrap}}'
  };
  CSS_QUADRO_DE.integra = CSS_QUADRO_DE.cashback = CSS_QUADRO_DE.cria;
  CSS_QUADRO_DE.altalyte = CSS_QUADRO_DE.colostro; CSS_QUADRO_DE.share = CSS_QUADRO_DE.neonatos + '.alta-fixo .filters{align-items:flex-end !important;gap:2px 14px !important}';

  // Cada programa com a sua cor também dentro do dash (mesma regra do Hub): aba aberta em azul-marinho com âmbar no
  // Alta CRIA e em azul vivo no Alta Integra.
  var CSS_PROGRAMA = {
    cria: '.topwrap .tabs-shell .tab.active,.topwrap .tabmore-btn.active,html body .tabmore-menu .tab.active{background:#0A1E47 !important;box-shadow:inset 0 -3px 0 #F9B000 !important}.topwrap{border-bottom:2px solid #F9B000 !important}',
    integra: '.topwrap .tabs-shell .tab.active,.topwrap .tabmore-btn.active,html body .tabmore-menu .tab.active{background:#016FD8 !important}.topwrap{border-bottom:2px solid #016FD8 !important}'
  };

  // ---------- GRÁFICOS IGUAIS (22/12/2026) ----------
  // Uma regra só para os gráficos de todos os dashs (Chart.js), aplicada quando cada gráfico é criado:
  //   ano atual = azul Alta · ano anterior = cinza · meta/budget = roxo · produto continua com a cor dele;
  //   legenda em cima (rosca: embaixo), com o mesmo quadradinho; linhas de grade claras; barras com o mesmo canto;
  //   eixo em R$ sempre curto ("R$ 500 mil", "R$ 2 mi") e porcentagem com vírgula.
  // Só muda aparência: os valores dos gráficos não são tocados.
  var GRAF = { atual: '#153D88', anterior: '#8A94A6', meta: '#7B1FA2', grade: '#E9EEF6', texto: '#5B6B82' };
  // Integra não tem laranja (Fael, 21/12/2026): nas séries dele, os laranjas viram azul-petróleo, lilás e cinza.
  var TROCA_COR = { integra: { '#E08A1E': '#0EA5B7', '#E0884E': '#7B5EA7', '#C7873A': '#0EA5B7' } };

  // As mesmas cores nos desenhos que não são Chart.js (barras do Metas e da Intel, painel da fazenda do Integra).
  var SVG_CORES = {
    metas: 'svg [fill="#9aa7ba"]{fill:' + GRAF.anterior + '}svg [stroke="#9aa7ba"]{stroke:' + GRAF.anterior + '}',
    intel: 'svg [fill="#b9c4d6"]{fill:' + GRAF.anterior + '}',
    integra: 'svg [fill="#f59e0b"]{fill:#0EA5B7}svg [stroke="#f59e0b"]{stroke:#0EA5B7}'
  };

  // Roda dentro do dash (vai como texto no <head>): não usar nada de fora além dos parâmetros.
  function graficos(FONTE, G, TROCA) {
    var C, P;
    function hex(c) { return typeof c === 'string' ? c.trim().toUpperCase() : ''; }
    function cadaCor(v, f) { return Array.isArray(v) ? v.map(function (c) { return typeof c === 'string' ? f(c) : c; }) : typeof v === 'string' ? f(v) : v; }
    var CAMPOS = ['backgroundColor', 'borderColor', 'pointBackgroundColor', 'pointBorderColor', 'hoverBackgroundColor'];
    var ANTERIOR = ['#8A94A6', '#8896B3', '#9AA7BA'], ATUAL = ['#006FB9', '#2B5FC4', '#143C89', '#E8740C'];
    // troca só a cor (6 dígitos), mantendo a transparência que vier depois
    function troca(c, de, para) { var h = hex(c); return de.indexOf(h.slice(0, 7)) >= 0 && (h.length === 7 || h.length === 9) ? para + h.slice(7) : c; }
    function cores(ds, anos) {
      var rot = String(ds.label || '');
      CAMPOS.forEach(function (k) {
        if (ds[k] == null) return;
        ds[k] = cadaCor(ds[k], function (c) {
          var h = hex(c);
          for (var t in TROCA) if (h.slice(0, 7) === t) return TROCA[t] + h.slice(7);
          c = troca(c, ANTERIOR, G.anterior);
          if (anos && !/^(meta|budget)/i.test(rot)) c = troca(c, ATUAL, G.atual);
          if (/^(meta|budget)\b/i.test(rot) && /^#[0-9A-F]{6}([0-9A-F]{2})?$/.test(h)) c = G.meta + h.slice(7);
          return c;
        });
      });
    }
    function num(v) { return v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }); }
    // "R$1.900", "R$ 500k", "R$ 1.000k", "R$ 2 mi" → "R$ 1,9 mil", "R$ 500 mil", "R$ 1 mi", "R$ 2 mi"
    function eixo(t) {
      if (typeof t !== 'string') return t;
      var m = /^\s*([-−]?)\s*R\$\s*([-−]?)\s*([\d.]+(?:,\d+)?)\s*(k|mil|mi|M)?\s*$/.exec(t);
      if (m) {
        var v = parseFloat(m[3].replace(/\./g, '').replace(',', '.')) * ({ k: 1e3, mil: 1e3, mi: 1e6, M: 1e6 }[m[4]] || 1);
        if (m[3].indexOf(',') < 0 && /^\d+\.\d{1,2}$/.test(m[3])) return t; // ponto decimal: não arrisca
        return (m[1] || m[2] ? '-' : '') + 'R$ ' + (v >= 1e6 ? num(v / 1e6) + ' mi' : v >= 1e3 ? num(v / 1e3) + ' mil' : num(v));
      }
      m = /^\s*([-−+]?)(\d+)\.(\d+)\s*%\s*$/.exec(t);
      return m ? m[1] + m[2] + ',' + m[3] + '%' : t;
    }
    // letra mínima também nos eixos, títulos e números escritos no gráfico
    function minimo(x) { if (x && x.font && x.font.size < 11.5) x.font = Object.assign({}, x.font, { size: 11.5 }); }
    function arrumar(cfg) {
      if (!cfg || !cfg.data || !Array.isArray(cfg.data.datasets)) return;
      var ds = cfg.data.datasets, redondo = /^(doughnut|pie|polarArea|radar)$/.test(cfg.type);
      // compara anos? (tem uma série ou uma barra na cor de "ano anterior", ou uma série chamada 20xx)
      var anos = ds.some(function (d) { return /^(20\d\d\b|ano (atual|anterior))/i.test(String(d.label || '')) || [].concat(d.backgroundColor).some(function (c) { return ANTERIOR.indexOf(hex(c)) >= 0; }); });
      ds.forEach(function (d) {
        cores(d, anos && !redondo);
        if ((d.type || cfg.type) === 'bar' && (d.borderRadius == null || typeof d.borderRadius === 'number')) d.borderRadius = 4;
      });
      var o = cfg.options = cfg.options || {}, pl = o.plugins = o.plugins || {};
      if (pl.legend !== false && !(pl.legend && pl.legend.display === false)) {
        var l = pl.legend = pl.legend || {}, lb = l.labels = l.labels || {};
        l.position = redondo ? 'bottom' : 'top';
        lb.usePointStyle = true; lb.pointStyle = 'rectRounded'; lb.boxWidth = 10; lb.boxHeight = 10; lb.padding = 14; lb.color = G.texto;
        lb.font = Object.assign({}, lb.font, { size: 12 });
      }
      minimo(pl.title); minimo(pl.subtitle); minimo(pl.datalabels);
      for (var k in o.scales || {}) {
        var e = o.scales[k]; if (!e) continue;
        e.grid = e.grid || {}; if (typeof e.grid.color !== 'function') e.grid.color = G.grade;
        var tk = e.ticks = e.ticks || {};
        if (typeof tk.color !== 'function') tk.color = G.texto;
        minimo(tk); minimo(e.title);
        if (typeof tk.callback === 'function' && !tk.callback.__alta) {
          (function (cb) { tk.callback = function () { return eixo(cb.apply(this, arguments)); }; tk.callback.__alta = 1; })(tk.callback);
        }
      }
    }
    function ligar(v) {
      try {
        var d = v.defaults; d.font.family = FONTE; d.color = G.texto; d.scale.grid.color = G.grade;
        // eixo sem formato próprio: a partir de 100 mil, também curto ("2 mi" em vez de "2.000.000")
        var orig = d.scales.linear.ticks.callback || v.Ticks.formatters.numeric;
        d.scales.linear.ticks.callback = function (n, i, ts) {
          var mx = Math.max.apply(null, (ts || []).map(function (t) { return Math.abs(t.value); }));
          if (!(mx >= 1e5)) return orig.apply(this, arguments);
          var x = Math.abs(n); return x >= 1e6 ? num(n / 1e6) + ' mi' : x >= 1e3 ? num(n / 1e3) + ' mil' : num(n);
        };
        d.plugins.tooltip.backgroundColor = '#0D1E3D'; d.plugins.tooltip.cornerRadius = 10; d.plugins.tooltip.padding = 10;
      } catch (e) {}
      try {
        return new Proxy(v, { construct: function (T, a) { try { arrumar(a[1]); } catch (e) { console.warn('Padrão Alta: gráfico', e); } return Reflect.construct(T, a); } });
      } catch (e) { return v; }
    }
    // textos desenhados à mão no gráfico (ctx.font = '700 10px Lato')
    try {
      var P2 = CanvasRenderingContext2D.prototype, F = Object.getOwnPropertyDescriptor(P2, 'font');
      Object.defineProperty(P2, 'font', { configurable: true, enumerable: true, get: F.get, set: function (v) {
        F.set.call(this, typeof v === 'string' ? v.replace(/(\d*\.?\d+)px/, function (m, n) { return +n < 11.5 ? '11.5px' : m; }) : v);
      } });
    } catch (e) {}
    try { Object.defineProperty(window, 'Chart', { configurable: true, get: function () { return P; }, set: function (v) { if (v === P) return; C = v; P = typeof v === 'function' ? ligar(v) : v; } }); } catch (e) {}
    // quando a Lato termina de carregar as alturas mudam: avisa o dash para recalcular cabeçalhos fixos e gráficos
    try { document.fonts && document.fonts.ready.then(function () { setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 60); }); } catch (e) {}
  }

  // ---------- LETRA MÍNIMA (Fael, 24/12/2026: "nada abaixo de 11,5") ----------
  // Os dashs escrevem letras de 9 a 11px em muitos lugares (estilos e textos montados pelo script). Em vez de uma
  // lista de classes, toda letra menor que 11,5 sobe para 11,5 na abertura; dash novo já entra na regra.
  // Impressão (@media print) fica como está. O texto de 0px (escondido de propósito) também.
  var MINIMA = 11.5;
  function letraMinima(html) {
    function sobe(t) {
      return t.replace(/((?:font-size|font|fontSize)["']?\s*[:=]\s*["']?(?:[\w-]+\s+){0,3}?)(\d*\.?\d+)px/g, function (m, antes, n) {
        return +n > 1 && +n < MINIMA ? antes + MINIMA + 'px' : m;
      });
    }
    var saida = '', i = 0, m, re = /@media\s+print\s*\{/g;
    while ((m = re.exec(html))) {
      var f = re.lastIndex, nivel = 1;
      while (nivel && f < html.length) { var c = html.charAt(f++); if (c === '{') nivel++; else if (c === '}') nivel--; }
      saida += sobe(html.slice(i, m.index)) + html.slice(m.index, f); i = re.lastIndex = f;
    }
    return saida + sobe(html.slice(i));
  }

  // textos em medida relativa (small, em), que a troca de px não alcança
  var CSS_MINIMA = ':is(.scope-client,.scope-parent,.pa-dn,.pa-up,td.prod) small,s.cc-lst{font-size:11.5px !important}';
  // Desenhos SVG encolhem junto com a caixa (mapa dos estados, barras da Intel): no computador, a letra compensa.
  // Roda dentro do dash (vai como texto no <head>).
  function letraSvg() {
    var espera;
    function ajustar() {
      var tela = matchMedia('(min-width:1001px)').matches;
      [].forEach.call(document.querySelectorAll('svg[viewBox] text,svg[viewBox] tspan[font-size]'), function (t) {
        if (t.__px === undefined) t.__px = parseFloat(getComputedStyle(t).fontSize) || 0;
        var m = tela && t.__px && t.getClientRects().length && t.getScreenCTM(), esc = m ? Math.hypot(m.a, m.b) : 1;
        t.style.fontSize = esc * t.__px < 11.45 && m ? (11.5 / esc).toFixed(2) + 'px' : '';
      });
    }
    function logo() { clearTimeout(espera); espera = setTimeout(ajustar, 60); }
    addEventListener('resize', logo); addEventListener('click', logo, true);
    document.addEventListener('DOMContentLoaded', function () { logo(); new MutationObserver(logo).observe(document.body, { childList: true, subtree: true }); });
  }

  function aplicar(html, id) {
    html = letraMinima(html);
    var aj = AJUSTES[id] || {};
    if (aj.html) html = aj.html(html);
    var head =
      '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
      '<link href="https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,400;0,700;0,900;1,400&display=swap" rel="stylesheet">' +
      '<script>(' + graficos.toString() + ')(' + JSON.stringify(FONTE) + ',' + JSON.stringify(GRAF) + ',' + JSON.stringify(TROCA_COR[id] || {}) + ')<\/script>';
    var mo = MOLDURA[id] || {};
    if (id !== 'margem') head += '<script>(' + letraSvg.toString() + ')()<\/script>';
    if (mo.js) head += '<script>' + mo.js + '<\/script>';
    if (QUADRO[id]) head += '<script>(' + enquadrar.toString() + ')(' + JSON.stringify(QUADRO[id]) + ')<\/script>';
    var cor = (g.LeiteDashs && LeiteDashs.CATALOGO && LeiteDashs.CATALOGO[id] && LeiteDashs.CATALOGO[id].cor) || '#153D88';
    var estilo = '<style id="padrao-alta">' + CSS_BASE + ':root{--alta-c:' + cor + '}' + (aj.css || '') + KIT + (mo.css || '') + CSS_MINIMA + CSS_QUADRO + (CSS_QUADRO_DE[id] || '') + (CSS_PROGRAMA[id] || '') + (SVG_CORES[id] || '') + '</style>';
    // fonte e script no começo do <head>; o estilo no fim, para vencer o CSS do dash
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, function (m) { return m + head; }) : head + html;
    html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, estilo + '</head>') : estilo + html;
    return html;
  }

  g.PadraoAlta = { aplicar: aplicar, FONTE: FONTE, CORES: CORES, MOLDURA: MOLDURA };
})(window);
