/* Gestão do Leite — aviso de "salvar antes de sair" (Fael, 07/12/2026).
 * Só avisa quando a pessoa ALTEROU alguma coisa num formulário de edição e ainda não salvou:
 *  - ao clicar em Fechar/Cancelar: aparece uma faixa "Salvar agora / Sair sem salvar / Continuar editando";
 *  - ao sair da página (outra ferramenta, Início, fechar a aba): o navegador pergunta antes de sair.
 * A página define antes deste script:
 *   window.GL_AVISO = [{ form: 'id do form', painel: 'id do painel/janela', fechar: ['ids dos botões de fechar'],
 *                        limparAoEnviar: true|false }]
 * Campos com data-sem-aviso (buscas, filtros) não contam como alteração.
 * As telas também podem chamar glMarcarAlterado(formId) e glLimparAlterado(formId). */
(function (g) {
  var cfg = g.GL_AVISO || [];
  var sujo = {}, porForm = {};
  cfg.forEach(function (c) { porForm[c.form] = c; });

  var css = document.createElement('style');
  css.textContent =
    '.gl-aviso{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:#fff5dc;border:1px solid #f0daa7;color:#775110;' +
    'border-radius:10px;padding:10px 12px;margin:0 0 14px;font:600 14px/1.3 Lato,Aptos,Calibri,"Segoe UI",system-ui,sans-serif}' +
    '.gl-aviso span{flex:1;min-width:180px}.gl-aviso button{border:0;border-radius:8px;padding:8px 12px;font:inherit;font-size:13px;cursor:pointer}' +
    '.gl-aviso .s{background:#0875b7;color:#fff}.gl-aviso .d{background:#fae9e7;color:#a33c39;border:1px solid #e5b9b5}.gl-aviso .c{background:#e9f1f8;color:#103d70}';
  (document.head || document.documentElement).appendChild(css);

  function algum() { return Object.keys(sujo).some(function (k) { return sujo[k]; }); }
  function tiraFaixa(formId) { var f = document.getElementById('gl-aviso-' + formId); if (f) f.remove(); }
  g.glMarcarAlterado = function (formId) { sujo[formId || (cfg[0] && cfg[0].form)] = true; };
  g.glLimparAlterado = function (formId) { sujo[formId || (cfg[0] && cfg[0].form)] = false; tiraFaixa(formId || (cfg[0] && cfg[0].form)); };

  function marcar(e) {
    var t = e.target; if (!t || !t.closest) return;
    var f = t.closest('form'); if (!f || !porForm[f.id]) return;
    if (t.closest('[data-sem-aviso]')) return;
    sujo[f.id] = true;
  }
  document.addEventListener('input', marcar, true);
  document.addEventListener('change', marcar, true);
  document.addEventListener('submit', function (e) {
    var c = e.target && porForm[e.target.id];
    if (c && c.limparAoEnviar) { sujo[c.form] = false; tiraFaixa(c.form); }
  }, true);

  // Painel/janela abriu ou fechou: começa limpo (o que fecha já foi salvo ou descartado).
  function observar() {
    cfg.forEach(function (c) {
      var p = document.getElementById(c.painel); if (!p) return;
      new MutationObserver(function () { sujo[c.form] = false; tiraFaixa(c.form); })
        .observe(p, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    });
  }

  // Fechar/Cancelar com alteração pendente: segura o clique e mostra a faixa.
  var liberado = null;
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('button,a');
    if (!b || b === liberado) return;
    var c = cfg.filter(function (x) { return (x.fechar || []).indexOf(b.id) >= 0 || (x.trocar && b.matches(x.trocar)); })[0];
    if (!c || !sujo[c.form]) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var form = document.getElementById(c.form); if (!form) return;
    tiraFaixa(c.form);
    var faixa = document.createElement('div');
    faixa.className = 'gl-aviso'; faixa.id = 'gl-aviso-' + c.form; faixa.setAttribute('role', 'alert');
    faixa.innerHTML = '<span>Você alterou e ainda não salvou. Se sair agora, perde as alterações.</span>' +
      '<button type="button" class="s">Salvar agora</button><button type="button" class="d">Sair sem salvar</button><button type="button" class="c">Continuar editando</button>';
    form.insertBefore(faixa, form.firstChild);
    faixa.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    faixa.querySelector('.s').onclick = function () { tiraFaixa(c.form); if (form.requestSubmit) form.requestSubmit(); else form.querySelector('[type=submit],button:not([type=button])').click(); };
    faixa.querySelector('.d').onclick = function () { sujo[c.form] = false; tiraFaixa(c.form); liberado = b; try { b.click(); } finally { liberado = null; } };
    faixa.querySelector('.c').onclick = function () { tiraFaixa(c.form); };
  }, true);

  g.addEventListener('beforeunload', function (e) {
    if (!algum()) return;
    e.preventDefault(); e.returnValue = '';
    return '';
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observar); else observar();
})(window);
