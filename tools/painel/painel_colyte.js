/* Painel x base do sistema de Colostro e AltaLYTE (painel_colyte.py injeta NEO_BASE_SISTEMA antes deste código).
   Mostra, nas áreas Neonatos e Departamento, se os meses fechados conferem com o realizado do Painel
   e quanto o mês em andamento já vendeu (parcial), sem mexer em nenhum número do Painel. */
(function () {
    const LINHAS = [
        { id: 'colostro', lab: 'Colostro', ids: ['colostro_470g', 'colostro_47kg'] },
        { id: 'sos_beef', lab: 'SOS Beef', ids: ['sos_beef'] },
        { id: 'alta_lyte', lab: 'AltaLYTE', ids: ['alta_lyte'] }
    ];
    const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    const brl = v => 'R$ ' + (Math.abs(v) >= 1e6 ? (v / 1e6).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' mi'
        : Math.abs(v) >= 1e3 ? (v / 1e3).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mil'
        : v.toLocaleString('pt-BR', { maximumFractionDigits: 0 }));
    const dataBR = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';
    function fat(s, id, i) {
        try {
            const o = neoState.dados[s][id]; if (!o) return 0;
            if (o.m) return +o.m[i] || 0;
            if (o.p) return +(typeof biDeptPriceFat === 'function' ? biDeptPriceFat(o, s, i) : o.d[i] * o.p[i]) || 0;
            return +((o.f || [])[i]) || 0;
        } catch (e) { return 0; }
    }
    function corte(l) { try { return Math.min.apply(null, l.ids.map(id => neoState.cortes[id] || 0)); } catch (e) { return 0; } }
    function montar() {
        const B = NEO_BASE_SISTEMA, difs = [], parc = [];
        LINHAS.forEach(l => {
            const M = B.meses[l.id] || {}, c = corte(l);
            [2025, 2026].forEach(ano => {
                for (let i = 0; i < 12; i++) {
                    const k = ano + '-' + String(i + 1).padStart(2, '0'), base = (M[k] || [0])[0];
                    if (ano === 2026 && i + 1 > c) { if (M[k]) parc.push({ l, i, base, fc: l.ids.reduce((x, id) => x + fat('a2026', id, i), 0) }); continue; }
                    const painel = l.ids.reduce((x, id) => x + fat(ano === 2025 ? 'a2025' : 'a2026', id, i), 0);
                    if (Math.abs(painel - base) > 1) difs.push({ l, ano, i, d: base - painel });
                }
            });
        });
        // corte de cada base: Colostro (com SOS Beef) e AltaLYTE podem ter datas diferentes
        const A = B.ates || {}, aCol = A.colostro || B.ate, aLyte = A.alta_lyte || B.ate;
        const ateTxt = aCol === aLyte ? 'até <b>' + dataBR(aCol) + '</b>' : 'Colostro até <b>' + dataBR(aCol) + '</b> e AltaLYTE até <b>' + dataBR(aLyte) + '</b>';
        const ateLin = l => l.id === 'alta_lyte' ? aLyte : aCol;
        let h = '<b>Colostro e AltaLYTE · base única do Power BI</b> (a mesma dos dashs Colostro, AltaLYTE, Alta CRIA e Integra), ' + ateTxt + '. ';
        if (!difs.length) h += 'Meses fechados de 2025 e 2026: <b style="color:#1E7B3A">conferem com o realizado do Painel (Power BI) ✓</b>. ';
        else h += 'Meses fechados: <b style="color:#B3261E">diferença com o Power BI</b> em ' + difs.slice(0, 4).map(x => x.l.lab + ' ' + MES[x.i] + '/' + String(x.ano).slice(2) + ' (' + (x.d > 0 ? '+' : '') + brl(x.d) + ')').join(', ') + (difs.length > 4 ? ' e mais ' + (difs.length - 4) : '') + '. O Painel segue o Power BI. ';
        if (parc.length) {
            const meses = [...new Set(parc.map(x => x.i))];
            meses.forEach(i => {
                const ps = parc.filter(x => x.i === i);
                const datas = [...new Set(ps.map(x => ateLin(x.l)))];
                // Colostro com o SOS Beef dentro, como na tabela do Painel e no dash Colostro (Fael, 27/12/2026)
                const txt = (lab, x, extra) => lab + (datas.length > 1 ? ' até ' + dataBR(ateLin(x.l)).slice(0, 5) : '') + ' ' + brl(x.base) + (x.fc > 0 ? ' (' + Math.round(100 * x.base / x.fc) + '% do forecast de ' + brl(x.fc) + ')' : '') + (extra || '');
                const c = ps.find(x => x.l.id === 'colostro'), s = ps.find(x => x.l.id === 'sos_beef'), itens = [];
                if (c && s) itens.push(txt('Colostro', { l: c.l, base: c.base + s.base, fc: c.fc + s.fc }, ', sendo ' + brl(c.base) + ' de pacote e balde e ' + brl(s.base) + ' de SOS Beef'));
                ps.forEach(x => { if (!(c && s && (x === c || x === s))) itens.push(txt(x.l.lab, x)); });
                h += '<br><b>' + MES[i].charAt(0).toUpperCase() + MES[i].slice(1) + ' em andamento</b> (parcial' + (datas.length === 1 ? ' até ' + dataBR(datas[0]).slice(0, 5) : '') + '): ' + itens.join(' · ') +
                    '. O Painel continua com o forecast do mês até o Power BI fechar o mês.';
            });
        }
        return h;
    }
    function mostrar() {
        const el = document.getElementById('neoBaseSistema'); if (!el) return;
        let id = ''; try { id = negocioAtual; } catch (e) {}
        const on = id === 'neonatos' || id === 'departamento';
        if (on && el.dataset.area !== id) {
            el.style.cssText = 'margin:10px 16px 0;padding:9px 14px;border:1px solid #C9D6EA;border-left:4px solid #2E7D32;border-radius:8px;background:#F3F8F3;font:13px/1.5 Lato,system-ui,sans-serif;color:#24324A';
            try { el.innerHTML = montar(); el.dataset.area = id; } catch (e) { el.innerHTML = ''; }
        }
        if (!on) el.dataset.area = '';
        el.style.display = on && el.innerHTML ? 'block' : 'none';
    }
    window.addEventListener('load', function () { setTimeout(mostrar, 600); setInterval(mostrar, 700); });
})();
