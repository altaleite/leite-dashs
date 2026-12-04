/* ============================================================
   ORGANIZAÇÃO DO PAINEL (pedido do Fael, 04/12/2026)
   - Menu "Ver" em ordem: Departamento → Sêmen → áreas → Budget 2027 → Finanças.
   - Mesma sequência de abas em todas as áreas; sai a aba "Phasing mensal"
     repetida (vira "Budget 2026", que só existia dentro dela).
   - Dairy Brazil aprovado / real / diferença viram abas de uma tela só.
   - Departamento usa a mesma barra de abas das áreas.
   ============================================================ */
(function () {
    const ORDEM = ['exec', '2025', 'phas', '2026', 'comp', '2027', 'motor', 'estoque'];
    const NOME = { exec: 'Visão executiva', '2025': '2025', phas: 'Budget 2026', '2026': '2026 real + forecast', comp: 'Comparativo', '2027': 'Budget 2027', motor: 'Motor de crescimento', estoque: 'Estoque / DOH' };
    [ABAS, NEO_ABAS, RT_ABAS, PR_ABAS, TR_ABAS].forEach(arr => {
        const m = {}; arr.forEach(a => { m[a.id] = a; });
        const novo = ORDEM.filter(id => m[id]).map(id => ({ ...m[id], lab: NOME[id] || m[id].lab }))
            .concat(arr.filter(a => !ORDEM.includes(a.id)));
        arr.splice(0, arr.length, ...novo);
    });

    /* "Budget 2026": a antiga tela de phasing, fixa no Budget 2026 e sem o seletor */
    function budget26(conteudo) {
        const box = document.getElementById(conteudo); if (!box) return;
        box.querySelectorAll('.card > h2').forEach(h => {
            const t = h.firstChild && h.firstChild.nodeType === 3 ? h.firstChild : null;
            if (!t || !/^\s*Phasing mensal/.test(t.nodeValue)) return;
            t.nodeValue = /faturamento/.test(t.nodeValue) ? 'Budget 2026 mês a mês — faturamento ' : 'Budget 2026 mês a mês ';
            const sel = h.querySelector('select'); if (sel) sel.remove();
        });
        box.querySelectorAll('.legend span').forEach(s => { if (/Visão executiva/.test(s.textContent)) s.textContent = 'Budget 2026 oficial, mês a mês. O phasing do Budget 2027 fica no menu Ver › Phasing do Budget 2027.'; });
    }
    const AREAS = [
        ['irPara', () => { state.phasSerie = 'b2026'; }, () => abaAtual, 'p-phas', 'renderPhas'],
        ['neoIrPara', () => { neoState.phasSerie = 'b2026'; }, () => neoAba, 'neoContent', 'neoRenderPhas'],
        ['rtIrPara', () => { rtState.phasSerie = 'b2026'; }, () => rtAba, 'rtContent', 'rtRenderPhas'],
        ['prIrPara', () => { prState.phasSerie = 'b2026'; }, () => prAba, 'precisionContent', 'prRenderPhas'],
        ['trIrPara', () => { trState.phasSerie = 'b2026'; }, () => trAba, 'tropicalContent', 'trRenderPhas']
    ];
    AREAS.forEach(([fn, fixa, aba, box, rend]) => {
        fixa();
        const orig = window[fn];
        if (typeof orig === 'function') window[fn] = function (id) { if (id === 'phas') fixa(); const r = orig.apply(this, arguments); if (aba() === 'phas') budget26(box); return r; };
        const r0 = window[rend];
        if (typeof r0 === 'function') window[rend] = function () { fixa(); const r = r0.apply(this, arguments); budget26(box); return r; };
    });

    let pend = 0;
    new MutationObserver(() => {
        if (pend) return;
        pend = setTimeout(() => { pend = 0; AREAS.forEach(([fn, fixa, aba, box]) => { try { if (aba() === 'phas') budget26(box); } catch (e) {} }); }, 0);
    }).observe(document.body, { childList: true, subtree: true });

    /* motor de phasing usa o Budget corporativo: escopo fixo, como Conciliação e LATAM */
    const scopeOficial0 = window.scopeOficial;
    window.scopeOficial = function () { return negocioAtual === 'phasing_2027' || scopeOficial0.apply(this, arguments); };

    /* menu Ver */
    const sel = document.getElementById('navSelect');
    if (sel) sel.innerHTML =
        '<optgroup label="Visão geral"><option value="departamento">Departamento de leite</option></optgroup>' +
        '<optgroup label="Áreas"><option value="semen_consolidado">Sêmen de leite (Europeu + Tropical)</option><option value="europeu">Leite Europeu</option><option value="tropical">Leite Tropical</option><option value="neonatos">Neonatos</option><option value="repro_transicao">Reprodução &amp; Transição</option><option value="precisao">Precisão — VAS + ACW</option></optgroup>' +
        '<optgroup label="Budget 2027"><option value="phasing_2027">Phasing do Budget 2027 (motor)</option></optgroup>' +
        '<optgroup label="Finanças e conciliação"><option value="dairy_brazil_aprovado">Dairy Brazil (Finanças)</option><option value="recon">Conciliação aprovado × áreas</option><option value="latam">LATAM business plan</option></optgroup>';

    const DB = [['dairy_brazil_aprovado', 'Aprovado'], ['dairy_brazil_real', 'Real'], ['dairy_brazil_dif', 'Diferença']];
    const tabsEl = () => document.getElementById('tabs');
    function marcarNav() {
        const n = document.getElementById('businessNav'), t = tabsEl();
        if (n && t) n.classList.toggle('ph-sem-abas', t.querySelectorAll('.tab').length < 2);
    }

    /* Departamento: as 4 visões na barra de abas */
    window.deptMontarTabs = function () {
        const v = [['realizado', 'Visão geral'], ['forecast', 'Fechamento 2026'], ['metas', 'Metas 2027'], ['referencias', 'Referências']];
        tabsEl().innerHTML = v.map(([id, l]) => '<button class="tab' + (deptView === id ? ' on' : '') + '" onclick="deptView=\'' + id + '\';deptRender();window.scrollTo({top:0,behavior:\'smooth\'})">' + l + '</button>').join('');
    };
    const deptRender0 = window.deptRender;
    window.deptRender = function () { const r = deptRender0.apply(this, arguments); if (negocioAtual === 'departamento') { deptMontarTabs(); marcarNav(); } return r; };

    window.dairyBrazilMontarTabs = function () {
        tabsEl().innerHTML = DB.map(([id, l]) => '<button class="tab' + (negocioAtual === id ? ' on' : '') + '" onclick="trocarNegocio(\'' + id + '\')">' + l + '</button>').join('');
    };

    const troca0 = window.trocarNegocio;
    const SUB = {
        semen_consolidado: 'Leite Europeu + Leite Tropical + Outros Dairy · 2026 × Budget 2027 mês a mês',
        phasing_2027: 'Distribuição mensal do Budget 2027 por linha · total anual fixo'
    };
    window.trocarNegocio = function (id, silencioso) {
        const ph = document.getElementById('phasingApp');
        if (id === 'phasing_2027') {
            negocioAtual = id;
            document.querySelectorAll('main').forEach(m => { m.hidden = m.id !== 'phasingApp'; });
            const s = document.getElementById('navSelect'); if (s) s.value = id;
            document.getElementById('businessTitle').childNodes[0].nodeValue = 'Painel Executivo — Phasing do Budget 2027';
            document.getElementById('businessSubtitle').textContent = SUB.phasing_2027;
            const pc = document.getElementById('procCarimbo'); if (pc) pc.innerHTML = '';
            try { scopeAtualizarControles(); } catch (e) {}
            tabsEl().innerHTML = '';
            phRender();
            marcarNav(); try { atualizarTopoNav(); } catch (e) {}
            if (!silencioso) window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }
        if (ph) ph.hidden = true;
        const r = troca0.apply(this, arguments);
        const s = document.getElementById('navSelect');
        if (s && /^dairy_brazil_/.test(id)) s.value = 'dairy_brazil_aprovado';
        if (id === 'semen_consolidado') { tabsEl().innerHTML = ''; document.getElementById('businessSubtitle').textContent = SUB.semen_consolidado; }
        if (id === 'recon') document.getElementById('businessTitle').childNodes[0].nodeValue = 'Painel Executivo — Conciliação aprovado × áreas';
        marcarNav(); try { atualizarTopoNav(); } catch (e) {}
        return r;
    };
    window.addEventListener('resize', marcarNav);
    trocarNegocio(negocioAtual === 'departamento' ? 'departamento' : negocioAtual, true);
})();
