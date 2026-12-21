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

  // CRIA, Integra e Cashback (prioridade 4 da auditoria, Fael 17/12/2026): não são só leitura (têm "Salvar alteração",
  // calculadora, PDF), mas perdem os menus "Atualizar dados" (importar base/cadastro/touros no navegador) e
  // "Baixar arquivo" (HTML mestre/equipe com a base inteira). Dados novos só pela publicação (tools/atualizar.sh)
  // e cadastro só pelo Hub. Os avisos "gere o arquivo em Baixar arquivo" também somem.
  var PORTAS = { cria: 1, integra: 1, cashback: 1 };
  var IDS_PORTAS = ['importClientsBtn', 'importBtn', 'importGenBtn', 'downloadHtmlBtn', 'downloadTeamBtn', 'downloadLightHtmlBtn',
    'fileInput', 'fileClients', 'fileGen', 'clDirty', 'bdDirty'];
  function fecharPortasNoDash(ids) {
    function fechar() {
      ids.forEach(function (i) {
        var e = document.getElementById(i); if (!e) return;
        e.style.setProperty('display', 'none', 'important'); e.disabled = true;
        var m = e.closest && e.closest('details.hd-menu'); if (m) m.style.setProperty('display', 'none', 'important');
      });
      ['downloadLightDashboard', 'downloadUpdatedDashboard', 'downloadTeamDashboard'].forEach(function (f) {
        try { if (typeof window[f] === 'function') window[f] = function () {}; } catch (e) {}
      });
    }
    ['dragover', 'drop'].forEach(function (t) {
      window.addEventListener(t, function (ev) { if (ev.dataTransfer && ev.dataTransfer.types && [].indexOf.call(ev.dataTransfer.types, 'Files') >= 0) { ev.preventDefault(); ev.stopPropagation(); } }, true);
    });
    document.addEventListener('DOMContentLoaded', fechar);
    window.addEventListener('load', function () { fechar(); setTimeout(fechar, 500); setTimeout(fechar, 2500); });
  }

  // Alta Integra (Fael, 21/12/2026): o cadastro todo fica no Hub (Clientes, Prospectos e Novos clientes, com ficha,
  // logo e stakeholding). O dash só recebe do Hub quem está ativo e mostra os resultados comerciais: saem as abas
  // Clientes cadastrados, Prospectos e Novos clientes, e entra o atalho "Cadastro no Hub".
  var INTEGRA_FORA = ['cliint', 'clientes', 'analise'];
  var HUB_INTEGRA = 'https://altaleite.github.io/cadastro-alta-cria/hub/#integra';
  function integraSoComercial(fora, hub) {
    function ajustar() {
      var t = document.querySelector('.tab[data-tab="geral"]'); if (!t) return;
      var ativa = document.querySelector('.tab.active');
      if (ativa && fora.indexOf(ativa.dataset.tab) >= 0) t.click();
      if (!document.getElementById('hubIntegraLink')) {
        var bar = t.parentNode, a = document.createElement('a');
        a.id = 'hubIntegraLink'; a.className = 'tab'; a.href = hub; a.target = '_blank'; a.rel = 'noopener';
        a.title = 'Clientes, prospectos e novos clientes do Alta Integra (ficha, logo e stakeholding) ficam no Hub';
        a.textContent = 'Cadastro no Hub \u2197'; a.style.textDecoration = 'none';
        var mais = bar.querySelector('.tabmore'); if (mais) bar.insertBefore(a, mais); else bar.appendChild(a);
      }
    }
    window.addEventListener('load', function () { ajustar(); setTimeout(ajustar, 800); setTimeout(ajustar, 2500); });
  }

  function aplicar(html, id) {
    if (id === 'integra' && html.indexOf('id="integra-comercial"') < 0) {
      var cssI = '<style id="integra-comercial">' + INTEGRA_FORA.map(function (t) { return '.tab[data-tab="' + t + '"]'; }).join(',') + '{display:none !important}</style>';
      var jsI = '<script>(' + integraSoComercial.toString() + ')(' + JSON.stringify(INTEGRA_FORA) + ',' + JSON.stringify(HUB_INTEGRA) + ');<\/script>';
      html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, function () { return cssI + jsI + '</head>'; }) : cssI + jsI + html;
    }
    if (PORTAS[id] && html.indexOf('id="fechar-portas"') < 0) {
      var css = '<style id="fechar-portas">' + IDS_PORTAS.map(function (i) { return '#' + i; }).join(',') +
        ',details.hd-menu:has(#importBtn),details.hd-menu:has(#downloadHtmlBtn){display:none !important}</style>';
      var js = '<script>(' + fecharPortasNoDash.toString() + ')(' + JSON.stringify(IDS_PORTAS) + ');<\/script>';
      html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, function () { return css + js + '</head>'; }) : css + js + html;
      return html;
    }
    if (!DASHS[id]) return html;
    var head = '<script>(' + dentroDoDash.toString() + ')();<\/script>';
    var estilo = '<style id="somente-leitura">' + (CSS[id] || '') + '</style>';
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, function (m) { return m + head; }) : head + html;
    html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, function () { return estilo + '</head>'; }) : estilo + html;
    return html;
  }

  g.SomenteLeitura = { aplicar: aplicar, DASHS: DASHS };
})(window);
