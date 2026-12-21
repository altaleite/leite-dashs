/* Aviso quando uma camada do portal falha ao abrir um dash (auditoria do bioma, 21/12/2026).
 *
 * O dash.html passa cada dash por camadas (Hub, Ajustes, Notas sobre dados, Clientes extra,
 * Filtro único, Padrão Alta, Só leitura). Cada uma procura trechos do HTML e troca. Antes, se
 * uma falhasse, o dash abria do mesmo jeito e o erro ficava só no console. Agora:
 *  - erro na camada, ou aviso "trecho não encontrado" (console.warn) durante ela → falha;
 *  - camada que SEMPRE muda aquele dash (ESPERADO) e desta vez não mudou nada → falha;
 *  - erro de JavaScript dentro do dash depois de aberto (sonda no <head>) → falha;
 * e aparece uma faixa amarela discreta embaixo da barra do topo dizendo o que não carregou.
 *
 * O mesmo runner é usado antes de publicar: tools/testar_camadas.js (roda no tools/atualizar.sh).
 * ESPERADO saiu dos HTMLs publicados em 21/12/2026 (todas as camadas aplicaram sem aviso).
 * Se um dash mudar de propósito e uma camada deixar de valer para ele, tire-a daqui.
 */
(function (g) {
  var ESPERADO = {
    cria:     ['Notas sobre dados', 'Filtro único', 'Padrão Alta', 'Só leitura'],
    integra:  ['Notas sobre dados', 'Clientes extra', 'Filtro único', 'Padrão Alta', 'Só leitura'],
    cashback: ['Notas sobre dados', 'Padrão Alta', 'Só leitura'],
    colostro: ['Notas sobre dados', 'Clientes extra', 'Padrão Alta', 'Só leitura'],
    altalyte: ['Notas sobre dados', 'Clientes extra', 'Padrão Alta', 'Só leitura'],
    painel:   ['Padrão Alta', 'Só leitura'],
    neonatos: ['Padrão Alta', 'Só leitura'],
    metas:    ['Padrão Alta'],
    share:    ['Padrão Alta', 'Só leitura'],
    intel:    ['Padrão Alta'],
    margem:   ['Padrão Alta']
  };

  function texto(a) {
    return Array.prototype.map.call(a, function (x) {
      if (x && x.message) return x.message;
      if (typeof x === 'string') return x;
      try { return JSON.stringify(x); } catch (e) { return String(x); }
    }).join(' ').slice(0, 300);
  }

  // Roda uma camada. fn(html) devolve o html novo. Anota em falhas o que deu errado e devolve
  // sempre um html (o de antes, se a camada quebrou), para o dash abrir de qualquer jeito.
  function aplicar(nome, id, html, fn, falhas) {
    var avisos = [], cw = console.warn, antes = html, out = html;
    console.warn = function () { avisos.push(texto(arguments)); return cw.apply(console, arguments); };
    try {
      out = fn(html);
      if (typeof out !== 'string') { falhas.push({ camada: nome, motivo: 'não devolveu o dash' }); out = antes; }
    } catch (e) {
      falhas.push({ camada: nome, motivo: 'erro: ' + texto([e]) });
      out = antes;
    } finally { console.warn = cw; }
    avisos.forEach(function (a) { falhas.push({ camada: nome, motivo: a }); });
    if (out === antes && (ESPERADO[id] || []).indexOf(nome) >= 0 && !avisos.length)
      falhas.push({ camada: nome, motivo: 'não encontrou onde aplicar nesta versão do dash' });
    return out;
  }

  // Sonda: guarda os erros de JavaScript do próprio dash depois de aberto.
  var SONDA = '<script>window.__altaFalhas=[];addEventListener("error",function(e){try{var m=e.message||"";if(!m||/^Script error\.?$|ResizeObserver loop/.test(m))return;__altaFalhas.push(m+(e.lineno?" (linha "+e.lineno+")":""))}catch(x){}});</script>';
  function sonda(html) {
    return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, function (h) { return h + SONDA; }) : SONDA + html;
  }
  function lerSonda(fr, falhas) {
    try {
      ((fr.contentWindow && fr.contentWindow.__altaFalhas) || []).forEach(function (m) {
        falhas.push({ camada: 'Dash', motivo: m });
      });
    } catch (e) {}
  }

  // Faixa amarela embaixo da barra do topo (só aparece se houver falha).
  function avisar(falhas, info) {
    if (!falhas.length || typeof document === 'undefined') return;
    try { console.warn('Camadas com falha (' + (info && info.nome || '') + '):', falhas); } catch (e) {}
    var nomes = [];
    falhas.forEach(function (f) { if (nomes.indexOf(f.camada) < 0) nomes.push(f.camada); });
    var el = document.getElementById('aviso-camadas');
    if (!el) {
      el = document.createElement('div');
      el.id = 'aviso-camadas';
      el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;top:60px;left:0;right:0;z-index:9;display:flex;gap:10px;align-items:flex-start;' +
        'padding:8px 16px;background:#fff6db;border-bottom:1px solid #f0d58a;color:#5c4400;font:500 13px/1.4 Lato,system-ui,sans-serif';
      document.body.appendChild(el);
    }
    var det = falhas.map(function (f) { return '<li><b>' + esc(f.camada) + ':</b> ' + esc(f.motivo) + '</li>'; }).join('');
    el.innerHTML = '<span aria-hidden="true">⚠</span><div style="flex:1;min-width:0"><b>Parte deste dash não carregou direito</b> (' + esc(nomes.join(', ')) +
      '). Os números podem estar sem o ajuste mais recente. Avise o Rafael.' +
      '<details style="margin-top:2px"><summary style="cursor:pointer">Detalhes</summary><ul style="margin:4px 0 0 18px;padding:0">' + det + '</ul></details></div>' +
      '<button type="button" title="Fechar aviso" style="border:0;background:none;color:#5c4400;font-size:16px;cursor:pointer;padding:0 4px">✕</button>';
    el.querySelector('button').onclick = function () { el.remove(); };
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  g.Camadas = { ESPERADO: ESPERADO, aplicar: aplicar, sonda: sonda, lerSonda: lerSonda, avisar: avisar };
})(typeof window !== 'undefined' ? window : globalThis);
