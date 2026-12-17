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
        '.btn-upload{font-size:12px !important;font-weight:700 !important;border-radius:8px !important}',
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
  // Peças comuns a todos os dashs: cartão de número (KPI) branco com faixa de 4px na cor do dash, campos de
  // filtro iguais e o quadro "Sobre estes dados" como cartão. Cada dash usa classes próprias; a lista abaixo
  // cobre as que existem hoje (CRIA/Integra/Cashback .card.kpi e .cash-kpis, Colostro/AltaLYTE .ukpi,
  // Painel .exec-metric, Neonatos .kpi).
  var KPI = '.card.kpi,.ukpi,article.exec-metric,.kpis3 > .kpi';
  var KIT =
    KPI + '{background:#fff !important;border:1px solid ' + PA.borda + ' !important;border-top:4px solid var(--alta-c,#153D88) !important;' +
      'border-radius:18px !important;box-shadow:' + PA.sombraCartao + ' !important}' +
    '.cash-kpis{border-radius:18px !important;border-color:' + PA.borda + ' !important;box-shadow:' + PA.sombraCartao + ' !important;border-top:4px solid var(--alta-c,#153D88) !important}' +
    '.card:not(.kpi){border-radius:18px !important;border-color:' + PA.borda + ' !important}' +
    'select,input[type=text],input[type=search],input[type=number],input[type=date]{border-radius:10px !important;border:1px solid ' + PA.borda + ' !important;background-color:#f7f9fc !important;color:#14213d !important}' +
    'select:focus,input:focus{outline:2px solid rgba(21,61,136,.3) !important;border-color:#153D88 !important;background-color:#fff !important}' +
    'details.sobre-dados{background:#fff !important;border:1px solid ' + PA.borda + ' !important;border-left:1px solid ' + PA.borda + ' !important;border-radius:16px !important;box-shadow:' + PA.sombraCartao + ' !important}' +
    'details.sobre-dados > summary{color:#153D88 !important;font-weight:700 !important}';
  function pilulas(sel, ativa) {
    return sel + '{color:#33445e !important;border-radius:100px !important;font-weight:700 !important;border:0 !important;box-shadow:none !important;background:transparent !important}' +
      sel + ':hover{background:#e8eefb !important;color:#153D88 !important}' +
      ativa + '{background:#153D88 !important;color:#fff !important}' +
      sel + '::after,' + sel + '::before{display:none !important}';
  }
  // Colostro/AltaLYTE: o cabeçalho deixa de ser fixo; filtros e abas continuam
  // fixos, um logo abaixo do outro (a altura dos filtros muda com a tela).
  var JS_PILHA_VENDAS =
    '(function(){function f(){var a=document.querySelector(".filtros"),t=document.querySelector(".tabs");' +
    'if(a)a.style.top="0px";if(a&&t)t.style.top=a.offsetHeight+"px";}' +
    'window.addEventListener("resize",f);document.addEventListener("DOMContentLoaded",f);window.addEventListener("load",f);setTimeout(f,800);})();';

  // Neonatos e Market Share: a faixa azul de cima sai (a barra branca já mostra
  // Alta e o nome) e a apresentação (.intro) vira o cartão azul.
  var MOLDURA_INTRO = {
    css:
      'html body{background:' + PA.fundo + ' !important}' +
      'header.top{display:none !important}' +
      '.wrap > .intro{' + HERO + 'padding:26px 30px !important;margin-bottom:18px !important;color:#fff !important}' +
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
        'body > main{padding-left:24px !important;padding-right:24px !important}'
    },
    // CRIA, Integra e Cashback (mesma base): faixa de cima vira o cartão azul,
    // abas e filtros em cartões brancos logo abaixo (o bloco continua fixo).
    cria: null, integra: null, cashback: null,
    colostro: {
      css:
        'html body{background:' + PA.fundo + ' !important}' +
        '.hdr{position:relative !important;top:auto !important;' + HERO + 'margin:16px 24px 10px !important}' +
        '.hdr-brand img,.hdr-brand i{display:none !important}' +
        '.filtros{' + CARTAO + 'margin:0 24px !important}' +
        '.tabs{' + CARTAO + 'margin:10px 24px 0 !important;padding:6px !important}' +
        pilulas('.tabs .tab', '.tabs .tab.active') +
        '.tabs .tab{margin-right:2px;padding:8px 14px !important}' +
        'details.sobre-dados{margin:10px 24px 0 !important;border-radius:16px !important}',
      js: JS_PILHA_VENDAS
    },
    altalyte: null,
    neonatos: MOLDURA_INTRO,
    share: MOLDURA_INTRO,
    // Inteligência: o cabeçalho escuro vira o cartão azul; as abas (com o
    // número embaixo) ficam num cartão branco dentro dele.
    intel: {
      css:
        'html body{background:' + PA.fundo + ' !important}' +
        'body > .hdr{' + HERO + 'margin:16px 24px 0 !important;padding:20px 22px 14px !important}' +
        'body > .hdr #tabs{' + CARTAO + 'padding:5px !important;margin-top:14px !important;gap:4px;box-shadow:none !important}' +
        pilulas('body > .hdr #tabs > *', 'body > .hdr #tabs > .on') +
        'body > .hdr #tabs > .on *{color:#fff !important}' +
        'body > .hdr #tabs > *{border-radius:14px !important}' +   // abas de duas linhas: pílula vira oval

        'body > .hdr #tabs > * small,body > .hdr #tabs > * span{opacity:.85}' +
        'body > main{padding-left:24px !important;padding-right:24px !important}'
    }
  };
  MOLDURA.altalyte = MOLDURA.colostro;
  MOLDURA.cria = MOLDURA.integra = MOLDURA.cashback = {
    css:
      'html body{background:' + PA.fundo + ' !important}' +
      '.topwrap{background:' + PA.fundo + ' !important;padding:12px 24px 6px !important;box-shadow:none !important}' +
      '.topwrap header.top{background:none !important;padding:0 !important;box-shadow:none !important;border:0 !important}' +
      '.topwrap .top-row{' + HERO + 'padding:12px 18px !important}' +
      '.topwrap .brand-mark img.logo{display:none !important}' +
      '.topwrap .tabs-shell{' + CARTAO + 'padding:5px 6px !important;margin-top:8px !important}' +
      pilulas('.topwrap .tabs-shell .tab', '.topwrap .tabs-shell .tab.active') +
      '.topwrap .filters{' + CARTAO + 'margin-top:8px !important}'
  };

  // Gráficos (Chart.js): a fonte padrão é definida no instante em que a
  // biblioteca carrega, antes de qualquer gráfico ser criado.
  var JS_GRAFICOS =
    '(function(){var F=' + JSON.stringify(FONTE) + ',C;function ap(c){try{c.defaults.font.family=F;}catch(e){}}' +
    'try{Object.defineProperty(window,"Chart",{configurable:true,get:function(){return C},set:function(v){C=v;ap(v)}});}catch(e){}' +
    // quando a Lato termina de carregar as alturas mudam: avisa o dash para
    // recalcular cabeçalhos fixos e gráficos
    'try{document.fonts&&document.fonts.ready.then(function(){setTimeout(function(){window.dispatchEvent(new Event("resize"))},60)})}catch(e){}})();';

  function aplicar(html, id) {
    var aj = AJUSTES[id] || {};
    if (aj.html) html = aj.html(html);
    var head =
      '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
      '<link href="https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,400;0,700;0,900;1,400&display=swap" rel="stylesheet">' +
      '<script>' + JS_GRAFICOS + '<\/script>';
    var mo = MOLDURA[id] || {};
    if (mo.js) head += '<script>' + mo.js + '<\/script>';
    var cor = (g.LeiteDashs && LeiteDashs.CATALOGO && LeiteDashs.CATALOGO[id] && LeiteDashs.CATALOGO[id].cor) || '#153D88';
    var estilo = '<style id="padrao-alta">' + CSS_BASE + ':root{--alta-c:' + cor + '}' + KIT + (aj.css || '') + (mo.css || '') + '</style>';
    // fonte e script no começo do <head>; o estilo no fim, para vencer o CSS do dash
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, function (m) { return m + head; }) : head + html;
    html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, estilo + '</head>') : estilo + html;
    return html;
  }

  g.PadraoAlta = { aplicar: aplicar, FONTE: FONTE, CORES: CORES, MOLDURA: MOLDURA };
})(window);
