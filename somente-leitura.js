/* Dashs só de leitura (pedido do Fael, 02/12/2026).
 * Painel Executivo, Colostro, AltaLYTE, Mercado Neonatos e Market Share abrem no portal
 * sem nenhum botão de editar, carregar, exportar, baixar, imprimir ou restaurar, para
 * qualquer perfil (gestor incluído). Dados novos: o Fael manda pelo chat e o Claude publica.
 *
 * Como funciona: o dash.html passa o HTML decifrado por SomenteLeitura.aplicar(html, id)
 * antes de abrir. Vale para todas as versões (completa e de carteira) e continua valendo
 * nas atualizações mensais, sem mexer nos HTMLs de origem.
 *  1. CSS esconde os botões conhecidos de cada dash (no Painel, o menu "Dados e exportações"
 *     inteiro: Fael 07/12/2026, se não funciona no portal, tira).
 *  2. Um script dentro do dash esconde qualquer botão de carregar/exportar que apareça
 *     depois (tabelas desenhadas na hora), trava os campos que mudam números (motor do
 *     budget do Painel), bloqueia arrastar arquivo e anula as funções de exportar/carregar.
 *  3. O dash não lê nem grava nada salvo no navegador (localStorage): todo mundo vê sempre
 *     a versão publicada, mesmo quem tinha carregado uma base antiga no próprio computador. */
(function (g) {
  var DASHS = { painel: 1, colostro: 1, altalyte: 1, neonatos: 1, share: 1 };

  var CSS = {
    painel:
      '.exec-actions,.hbtns,#fjson,#biDeptInput,#editLogBox,.btn-mini[onclick^="exportarGraficoPNG"],' +
      'button[onclick^="semenExportar"],button[onclick^="semenCopiar"],button[onclick^="baixarHTML"],' +
      'button[onclick^="neoRestaurarEstoqueAtual"],button[onclick*="biDeptInput"],.motor-ctl .step{display:none !important}' +
      '.motor-ctl input.drv{pointer-events:none;background:transparent !important;border-color:transparent !important}',
    colostro:
      '.btn-upload,.export-btns,.btn-exp,#modal-upload,.modal-overlay,button[onclick^="ccExportar"]{display:none !important}',
    altalyte:
      '.btn-upload,.export-btns,.btn-png,.btn-xlsx,.btn-exp,#modal-upload,.modal-overlay,button[onclick^="ccExportar"]{display:none !important}',
    neonatos:
      '#btnPng,#btnSales,#btnAsbia,#btnReset,#fSales,#fAsbia,#asbForm,.databar{display:none !important}',
    share:
      '#btnPng,#btnXlsx,#btnSaveHtml,#btnReset,#fXlsx,.databar{display:none !important}'
  };

  // Roda DENTRO do dash (vai como texto no começo do <head>).
  function dentroDoDash() {
    // 1) nada salvo no navegador: memória só desta aba
    try {
      var mem = {};
      var falso = {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
        setItem: function (k, v) { mem[k] = String(v); },
        removeItem: function (k) { delete mem[k]; },
        clear: function () { mem = {}; },
        key: function (i) { return Object.keys(mem)[i] || null; }
      };
      Object.defineProperty(falso, 'length', { get: function () { return Object.keys(mem).length; } });
      Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return falso; } });
    } catch (e) {}

    // 2) sem arrastar arquivo, sem imprimir pelo botão
    ['dragover', 'drop'].forEach(function (t) {
      window.addEventListener(t, function (ev) { ev.preventDefault(); ev.stopPropagation(); }, true);
    });

    var FUNCOES = ['exportXLSX', 'baixarHTML', 'salvarJSON', 'carregarDados', 'resetar', 'importDepartmentBI',
      'semenExportar', 'semenCopiar', 'exportarGraficoPNG', 'neoRestaurarEstoqueAtual',
      'exportarExcel', 'exportarHTMLComDados', 'baixarDashboardComDados', 'baixarHTMLComBaseAtual',
      'confirmarSalvarBaseLocal', 'abrirModal', 'processarUpload', 'ccExportar', 'expXLSX', 'expTopCli',
      'expInativos', 'expPerdidos', 'expCard', 'exportarExcelTabela'];
    function anular() {
      FUNCOES.forEach(function (f) { try { if (typeof window[f] === 'function') window[f] = function () {}; } catch (e) {} });
      try { window.print = function () {}; } catch (e) {}
    }

    // 3) qualquer botão de carregar/exportar/baixar/imprimir/restaurar que apareça
    var TEXTO = /^\s*(⬇|⬆|📊|🎯)|exportar|baixar|carregar|imprimir|restaurar (original|dados|plano)|salvar (mapa|html|como base)|atualizar (vendas|metas|base)|copiar tabela|\bexcel\b|\bpng\b|\bcsv\b/i;
    function limpar(raiz) {
      var bs = (raiz || document).querySelectorAll('button, a.btn, label.btn, input[type=file]');
      for (var i = 0; i < bs.length; i++) {
        var b = bs[i];
        if (b.dataset && b.dataset.slOk) continue;
        if (b.tagName === 'INPUT' || TEXTO.test(b.textContent || '') || TEXTO.test(b.title || '')) {
          b.style.setProperty('display', 'none', 'important');
          b.disabled = true;
        } else if (b.dataset) b.dataset.slOk = '1';
      }
      // motor do budget (Painel): mostra o número, mas não deixa mudar
      var ins = (raiz || document).querySelectorAll('input.drv');
      for (var j = 0; j < ins.length; j++) { ins[j].readOnly = true; ins[j].tabIndex = -1; }
      // Neonatos e Market Share: some o bloco "Atualizar dados" (as validações continuam)
      var hs = document.querySelectorAll('#dataPanel h3');
      for (var k = 0; k < hs.length; k++) if (/atualizar dados/i.test(hs[k].textContent)) hs[k].style.display = 'none';
      var sm = document.querySelector('#dataPanel > summary');
      if (sm && /atualizar dados/i.test(sm.firstChild && sm.firstChild.nodeValue || '')) {
        sm.firstChild.nodeValue = sm.firstChild.nodeValue.replace(/Atualizar dados,?\s*(e\s*)?/i, '').replace(/^(\W*)(\w)/, function (m, a, c) { return a + c.toUpperCase(); });
      }
    }
    var agendado = false;
    function depois() {
      if (agendado) return; agendado = true;
      setTimeout(function () { agendado = false; limpar(); anular(); }, 30);
    }
    document.addEventListener('DOMContentLoaded', function () {
      limpar(); anular();
      try { new MutationObserver(depois).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
    });
    window.addEventListener('load', function () { limpar(); anular(); });
  }

  function aplicar(html, id) {
    if (!DASHS[id]) return html;
    var head = '<script>(' + dentroDoDash.toString() + ')();<\/script>';
    var estilo = '<style id="somente-leitura">' + (CSS[id] || '') + '</style>';
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, function (m) { return m + head; }) : head + html;
    html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, function () { return estilo + '</head>'; }) : estilo + html;
    return html;
  }

  g.SomenteLeitura = { aplicar: aplicar, DASHS: DASHS };
})(window);
