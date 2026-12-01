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
    var estilo = '<style id="padrao-alta">' + CSS_BASE + (aj.css || '') + '</style>';
    // fonte e script no começo do <head>; o estilo no fim, para vencer o CSS do dash
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, function (m) { return m + head; }) : head + html;
    html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, estilo + '</head>') : estilo + html;
    return html;
  }

  g.PadraoAlta = { aplicar: aplicar, FONTE: FONTE, CORES: CORES };
})(window);
