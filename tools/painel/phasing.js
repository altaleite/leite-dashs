/* ============================================================
   MOTOR DE PHASING DO BUDGET 2027 (pedido do Fael, 04/12/2026)
   - Uma linha por pasta/produto (sêmen primeiro).
   - Ponto de partida: phasing publicado (o que está no Painel) ou
     distribuição de 2026 (realizado jan–nov do Power BI + forecast de dez).
   - Mexeu num mês: os outros meses da linha se ajustam na mesma proporção
     para fechar 100%. Meses mexidos à mão ficam travados (cadeado).
   - O total anual de cada linha nunca muda. Doses e R$ seguem o mesmo %.
   - Realizado, forecast e Budget 2026 não são tocados.
   - Salvar alteração (04/12/2026): Gestor, Gerente e Coordenação clicam em
     "Salvar alteração" e os % vão para o servidor do login (Ajustes.gs). Todo
     mundo que abre o Painel já vê o phasing salvo. Quem não pode salvar só simula.
     PHASING_2027_OFICIAL continua valendo como base gravada no HTML (opcional).
   ============================================================ */
/* % oficiais por linha (12 frações somando 1). null = manter o phasing original de cada produto. */
const PHASING_2027_OFICIAL = null;
/* phasing salvo no servidor (window.AJUSTES vem do portal, ajustes.js). Vale mais que o gravado no HTML. */
const PH_AJ = (typeof window !== 'undefined' && window.AJUSTES) || null;
const PH_SALVO = PH_AJ && PH_AJ.valores && PH_AJ.valores.phasing_2027 && PH_AJ.valores.phasing_2027.pcts || null;
const PH_PODE = !!(PH_AJ && PH_AJ.pode && typeof PH_AJ.salvar === 'function');

const PH_MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const PH_GRUPOS = ['Sêmen', 'Neonatos', 'Reprodução & Transição', 'Precisão'];
function phLinhasDef() {
    const eu = t => PRODUTOS.filter(p => p.tipo === t).map(p => p.id);
    const tr = t => TR_PRODUCTS.filter(p => p.group === t).map(p => p.id);
    return [
        { id: 'eu_conv', grupo: 'Sêmen', lab: 'Leite Europeu · convencional', area: 'eu', ids: eu('Convencional') },
        { id: 'eu_sex', grupo: 'Sêmen', lab: 'Leite Europeu · sexado', area: 'eu', ids: eu('Sexado') },
        { id: 'tr_conv', grupo: 'Sêmen', lab: 'Leite Tropical · convencional', area: 'tr', ids: tr('Convencional') },
        { id: 'tr_sex', grupo: 'Sêmen', lab: 'Leite Tropical · sexado', area: 'tr', ids: tr('Sexado') },
        { id: 'outros', grupo: 'Sêmen', lab: 'Outros Dairy (consignados e búfalos)', area: 'od', ids: Object.keys(OTHER_DAIRY_SOURCE.b2027 || {}) },
        { id: 'colostro', grupo: 'Neonatos', lab: 'Colostro (470 g + 4,7 kg)', area: 'neo', ids: ['colostro_470g', 'colostro_47kg'] },
        { id: 'sos_beef', grupo: 'Neonatos', lab: 'SOS Beef', area: 'neo', ids: ['sos_beef'] },
        { id: 'alta_lyte', grupo: 'Neonatos', lab: 'Alta LYTE', area: 'neo', ids: ['alta_lyte'] },
        { id: 'estrotect', grupo: 'Reprodução & Transição', lab: 'Estrotect', area: 'rt', ids: ['estrotect'] },
        { id: 'scratche', grupo: 'Reprodução & Transição', lab: 'ScratchE', area: 'rt', ids: ['scratche'] },
        { id: 'rumilife', grupo: 'Reprodução & Transição', lab: 'Rumilife CAL24 (com aplicador)', area: 'rt', ids: ['rumilife_cal24', 'aplicador_cal24'] },
        { id: 'alta_id', grupo: 'Reprodução & Transição', lab: 'Alta ID e outros', area: 'rt', ids: ['alta_id_outros'] },
        { id: 'mydc', grupo: 'Precisão', lab: 'MyDC', area: 'pr', ids: ['mydc'] },
        { id: 'dairy_comp', grupo: 'Precisão', lab: 'Dairy Comp', area: 'pr', ids: ['dairy_comp'] },
        { id: 'acw', grupo: 'Precisão', lab: 'Alta Cow Watch', area: 'pr', ids: ['acw'] }
    ];
}
function phDados(area) {
    return area === 'eu' ? state.dados : area === 'tr' ? trState.dados : area === 'neo' ? neoState.dados :
        area === 'rt' ? rtState.dados : area === 'pr' ? prState.dados : OTHER_DAIRY_SOURCE;
}
function phObj(area, s, id) { const d = phDados(area); return d && d[s] ? d[s][id] : null; }
function phFat(area, s, id, i) {
    const o = phObj(area, s, id);
    if (!o) return 0;
    if (o.m) return +o.m[i] || 0;
    if (o.p) return +(typeof biDeptPriceFat === 'function' ? biDeptPriceFat(o, s, i) : o.d[i] * o.p[i]) || 0;
    return +((o.f || [])[i]) || 0;
}
function phSoma(a) { return a.reduce((x, y) => x + y, 0); }
function phLinhaMes(l, s) { return PH_MESES.map((_, i) => phSoma(l.ids.map(id => phFat(l.area, s, id, i)))); }
function phPct(v) { const t = phSoma(v); return t > 0 ? v.map(x => x / t) : v.map(() => 1 / 12); }

/* rephase de um produto: total anual igual, mês = total × % (doses e R$ pelo mesmo %) */
function phRephase(o, pct) {
    if (!o) return;
    if (o.m) { const M = phSoma(o.m); o.m = pct.map(x => M * x); return; }
    if (o.p) {
        const D = phSoma(o.d), F = phSoma(o.d.map((d, i) => d * o.p[i]));
        if (!(D > 0)) { if (F === 0) return; }
        const preco = D > 0 ? F / D : 0;
        o.d = pct.map(x => D * x); o.p = pct.map(() => preco); return;
    }
    if (o.f) { const D = phSoma(o.d || []), F = phSoma(o.f); if (o.d) o.d = pct.map(x => D * x); o.f = pct.map(x => F * x); }
}
function phAplicarPcts(pcts) {
    phLinhas().forEach(l => {
        const p = pcts[l.id]; if (!p || p.length !== 12) return;
        const t = phSoma(p); if (!(t > 0)) return;
        const pn = p.map(x => x / t);
        l.ids.forEach(id => phRephase(phObj(l.area, 'b2027', id), pn));
    });
    if (typeof scopeCache !== 'undefined') try { scopeCache = new WeakMap(); } catch (e) {}
}

let PH = null;
function phLinhas() { return PH ? PH.linhas : phLinhasDef(); }
function phIniciar() {
    if (PH) return;
    const linhas = phLinhasDef().filter(l => l.ids.length);
    const copia = {};
    linhas.forEach(l => l.ids.forEach(id => { const o = phObj(l.area, 'b2027', id); if (o) copia[l.area + '|' + id] = JSON.parse(JSON.stringify(o)); }));
    PH = { linhas: [], copia, painelTodo: false, base: 'pub' };
    linhas.forEach(l => {
        const pubV = phLinhaMes(l, 'b2027'), total = phSoma(pubV);
        if (!(Math.abs(total) > 0.005)) return;
        const v26 = phLinhaMes(l, 'a2026');
        PH.linhas.push({ ...l, total, pubV, pub: phPct(pubV), v26, d26: phPct(v26), pct: phPct(pubV), base: 'pub', trava: new Set() });
    });
}
function phRestaurarPublicado() {
    if (!PH) return;
    Object.entries(PH.copia).forEach(([k, o]) => {
        const [area, id] = k.split('|'); const d = phDados(area);
        if (d && d.b2027 && d.b2027[id]) Object.assign(d.b2027[id], JSON.parse(JSON.stringify(o)));
    });
    if (typeof scopeCache !== 'undefined') try { scopeCache = new WeakMap(); } catch (e) {}
}
function phMudou(l) { return l.pct.some((x, i) => Math.abs(x - l.pub[i]) > 1e-9); }
function phAlgumaMudanca() { return PH && PH.linhas.some(phMudou); }
function phSincronizarPainel() {
    if (!PH) return;
    phRestaurarPublicado();
    if (PH.painelTodo) { const o = {}; PH.linhas.forEach(l => { if (phMudou(l)) o[l.id] = l.pct; }); phAplicarPcts(o); }
    phBanner();
}
function phBanner() {
    let b = document.getElementById('phBanner');
    const on = PH && PH.painelTodo && phAlgumaMudanca();
    if (!on) { if (b) b.remove(); document.body.classList.remove('ph-sim'); return; }
    if (!b) {
        b = document.createElement('div'); b.id = 'phBanner'; b.className = 'ph-banner no-print';
        const h = document.querySelector('header'); h.parentNode.insertBefore(b, h.nextSibling);
    }
    document.body.classList.add('ph-sim');
    b.innerHTML = '<b>Simulação de phasing ativa.</b> O Budget 2027 mês a mês que aparece no Painel é o da simulação (só nesta tela até alguém com permissão clicar em Salvar alteração). Totais anuais não mudam. <button type="button" onclick="phPainelTodo(false)">Voltar ao publicado</button> <button type="button" onclick="trocarNegocio(\'phasing_2027\')">Abrir o motor</button>';
}

/* ---------- edição ---------- */
function phSetBase(id, base) {
    const l = PH.linhas.find(x => x.id === id); if (!l) return;
    l.base = base; l.trava = new Set();
    l.pct = (base === '2026' ? l.d26 : l.pub).slice();
    phAtualizar();
}
function phTodasBase(base) {
    PH.base = base;
    PH.linhas.forEach(l => { l.base = base; l.trava = new Set(); l.pct = (base === '2026' ? l.d26 : l.pub).slice(); });
    phAtualizar();
}
function phEditar(id, i, valor) {
    const l = PH.linhas.find(x => x.id === id); if (!l) return;
    let v = parseFloat(String(valor).replace(',', '.'));
    if (!Number.isFinite(v)) { phRender(); return; }
    v = Math.max(0, Math.min(100, v)) / 100;
    l.trava.add(i);
    let livres = PH_MESES.map((_, j) => j).filter(j => !l.trava.has(j));
    let fixo = phSoma([...l.trava].map(j => j === i ? v : l.pct[j]));
    if (!livres.length || fixo > 1) { /* sem meses livres: ajusta todos os outros */
        l.trava = new Set([i]); livres = PH_MESES.map((_, j) => j).filter(j => j !== i); fixo = v;
    }
    const resto = Math.max(0, 1 - fixo), base = phSoma(livres.map(j => l.pct[j]));
    const novo = l.pct.slice(); novo[i] = v;
    livres.forEach(j => { novo[j] = base > 0 ? l.pct[j] / base * resto : resto / livres.length; });
    l.pct = novo; l.base = 'aj';
    phAtualizar();
}
function phDestravar(id) {
    const l = PH.linhas.find(x => x.id === id); if (!l) return;
    l.trava = new Set(); phRender();
}
function phPainelTodo(on) {
    phIniciar(); PH.painelTodo = !!on; phSincronizarPainel();
    if (negocioAtual === 'phasing_2027') phRender(); else trocarNegocio(negocioAtual, true);
}
function phAtualizar() { phSincronizarPainel(); phRender(); }

/* ---------- copiar os % ---------- */
function phTextoPcts() {
    const f = x => (x * 100).toFixed(2).replace('.', ',') + '%';
    return ['Linha\t' + PH_MESES.join('\t') + '\tPonto de partida']
        .concat(PH.linhas.map(l => l.lab + '\t' + l.pct.map(f).join('\t') + '\t' + ({ pub: 'publicado', '2026': 'distribuição 2026', aj: 'ajustado' }[l.base])))
        .join('\n');
}
/* ---------- salvar no servidor (vale para todos) ---------- */
function phColetar() {
    phIniciar();
    if (!phAlgumaMudanca()) return null;
    const pcts = {}; PH.linhas.forEach(l => { pcts[l.id] = l.pct.map(x => Math.round(x * 1e8) / 1e8); });
    return { phasing_2027: { pcts, linhas: PH.linhas.map(l => ({ id: l.id, lab: l.lab, base: l.base })) } };
}
/* depois de salvar: o salvo vira o "publicado" desta tela */
function phSalvou(v) {
    const pcts = v && v.phasing_2027 && v.phasing_2027.pcts; if (!pcts || !PH) return;
    const todo = PH.painelTodo;
    phRestaurarPublicado(); phAplicarPcts(pcts);
    PH = null; phIniciar(); PH.painelTodo = todo;
    phBanner();
    if (negocioAtual === 'phasing_2027') phRender(); else trocarNegocio(negocioAtual, true);
    toast('Phasing salvo. Já vale para todos que abrem o Painel.');
}
function phSalvar() {
    /* o botão do topo do portal confirma, grava e chama phSalvou */
    try { const pb = parent.document.getElementById('ajSalvar'); if (pb) { pb.click(); return; } } catch (e) {}
    const v = phColetar(); if (!v) { toast('Nada mudou em relação ao publicado.'); return; }
    PH_AJ.salvar(v).then(() => phSalvou(v), e => alert('Não foi possível salvar: ' + (e && e.message || e)));
}
async function phVoltarOriginal() {
    if (!PH_PODE || !PH_SALVO) return;
    if (!confirm('Apagar o phasing salvo e voltar ao phasing original do Budget 2027 para todos?')) return;
    try { await PH_AJ.salvar({ phasing_2027: null }); toast('Phasing salvo apagado. Abra o Painel de novo para ver o original.'); }
    catch (e) { alert('Não foi possível apagar: ' + (e && e.message || e)); }
}
function phCopiar() {
    const t = phTextoPcts(), box = document.getElementById('phTexto');
    if (box) { box.value = t; box.closest('details').open = true; box.select(); }
    try { navigator.clipboard.writeText(t).then(() => toast('Os % foram copiados. Cole no chat para o Claude publicar.'), () => {}); } catch (e) {}
}

/* ---------- tela ---------- */
const phMi = v => 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' mi';
const phMil = v => (Math.abs(v) < 0.5 ? '0' : (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 }));
const phP = (x, d = 1) => (x * 100).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%';
const phSinal = (x, d = 1) => (x > 0.00005 ? '+' : x < -0.00005 ? '−' : '') + (Math.abs(x) * 100).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' p.p.';
function phMesTotal(campo) { return PH_MESES.map((_, i) => phSoma(PH.linhas.map(l => campo === 'sim' ? l.total * l.pct[i] : campo === 'pub' ? l.pubV[i] : l.v26[i]))); }

function phRender() {
    phIniciar();
    const el = document.getElementById('phasingContent'); if (!el) return;
    const sim = phMesTotal('sim'), pub = phMesTotal('pub'), v26 = phMesTotal('26');
    const T = phSoma(sim), T26 = phSoma(v26);
    const q = (v, k) => phSoma(v.slice(k * 3, k * 3 + 3));
    const tiles = [0, 1, 2, 3].map(k => {
        const s = q(sim, k) / T, p = q(pub, k) / T, d = s - p;
        return '<article class="exec-metric"><div class="exec-label">Q' + (k + 1) + ' 2027</div><strong>' + phP(s) + '</strong><div class="exec-desc">' + phMi(q(sim, k)) +
            ' · publicado ' + phP(p) + (Math.abs(d) > 0.00005 ? ' <b class="' + (d > 0 ? 'pos' : 'neg') + '">(' + phSinal(d) + ')</b>' : '') + ' · 2026 ' + phP(q(v26, k) / T26) + '</div></article>';
    }).join('');
    const seg = '<div class="ph-seg" role="group" aria-label="Ponto de partida"><button type="button" class="' + (PH.base === 'pub' ? 'on' : '') + '" onclick="phTodasBase(\'pub\')">Publicado (atual)</button><button type="button" class="' + (PH.base === '2026' ? 'on' : '') + '" onclick="phTodasBase(\'2026\')">Distribuição de 2026</button></div>';
    const cab = '<tr><th class="ph-lab">Linha</th><th>Partida</th>' + PH_MESES.map(m => '<th>' + m + '</th>').join('') + '<th>Soma</th><th>Budget 2027</th></tr>';
    const corpo = PH_GRUPOS.map(g => {
        const ls = PH.linhas.filter(l => l.grupo === g); if (!ls.length) return '';
        return '<tr class="ph-grupo"><td colspan="16">' + g + '</td></tr>' + ls.map(l => {
            const soma = phSoma(l.pct);
            const sel = '<select onchange="phSetBase(\'' + l.id + '\',this.value)" aria-label="Ponto de partida de ' + l.lab + '"><option value="pub" ' + (l.base === 'pub' ? 'selected' : '') + '>Publicado</option><option value="2026" ' + (l.base === '2026' ? 'selected' : '') + '>2026</option>' + (l.base === 'aj' ? '<option value="aj" selected>Ajustado</option>' : '') + '</select>';
            const cel = l.pct.map((x, i) => {
                const dif = x - l.pub[i], tr = l.trava.has(i);
                return '<td class="ph-cel' + (tr ? ' trava' : '') + (Math.abs(dif) > 0.00005 ? ' mud' : '') + '"><input class="ph-in" inputmode="decimal" value="' + (x * 100).toFixed(1).replace('.', ',') + '" onfocus="this.select()" onchange="phEditar(\'' + l.id + '\',' + i + ',this.value)" onkeydown="if(event.key===\'Enter\')this.blur()" aria-label="' + l.lab + ' ' + PH_MESES[i] + ' %"><small title="publicado · 2026">' + phP(l.pub[i]) + ' · ' + phP(l.d26[i]) + '</small></td>';
            }).join('');
            return '<tr><td class="ph-lab">' + l.lab + (l.trava.size ? ' <button type="button" class="ph-link" title="Destravar os meses mexidos à mão" onclick="phDestravar(\'' + l.id + '\')">destravar</button>' : '') + '</td><td>' + sel + '</td>' + cel +
                '<td class="' + (Math.abs(soma - 1) < 0.0005 ? 'ok' : 'neg') + '">' + phP(soma) + '</td><td class="num">' + phMi(l.total) + '</td></tr>';
        }).join('');
    }).join('');
    const max = Math.max(1, ...sim, ...pub, ...v26);
    const graf = '<div class="exec-chart-legend"><span><i class="prior"></i> 2026 (real + forecast)</span><span><i class="budget"></i> Budget 2027 publicado</span><span><i class="actual"></i> Budget 2027 simulado</span></div><div class="exec-chart" style="--groups:12">' +
        PH_MESES.map((m, i) => '<div class="exec-group"><div class="exec-bars">' +
            [['prior', v26[i], '2026'], ['budget', pub[i], 'Publicado'], ['actual', sim[i], 'Simulado']].map(([c, v, t]) => '<div class="exec-bar ' + c + '" style="height:' + Math.max(0, v / max * 100) + '%" title="' + m + ' · ' + t + ' · ' + phMi(v) + '"></div>').join('') +
            '</div><div class="exec-month">' + m.toUpperCase() + '</div><div class="exec-monthval">' + (sim[i] / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '</div></div>').join('') + '</div>';
    const res = '<tr><th class="ph-lab">Linha (R$ mil)</th>' + PH_MESES.map(m => '<th>' + m + '</th>').join('') + '<th>Ano</th></tr>';
    const resCorpo = PH.linhas.map(l => '<tr><td class="ph-lab">' + l.lab + '</td>' + l.pct.map((x, i) => {
        const v = l.total * x, d = v - l.pubV[i];
        return '<td class="num' + (Math.abs(d) >= 500 ? ' mud' : '') + '" title="publicado ' + phMil(l.pubV[i]) + ' mil">' + phMil(v) + '</td>';
    }).join('') + '<td class="num"><b>' + phMil(l.total) + '</b></td></tr>').join('') +
        '<tr class="ph-tot"><td class="ph-lab">Total simulado</td>' + sim.map(v => '<td class="num">' + phMil(v) + '</td>').join('') + '<td class="num">' + phMil(T) + '</td></tr>' +
        '<tr class="ph-ref"><td class="ph-lab">Total publicado</td>' + pub.map(v => '<td class="num">' + phMil(v) + '</td>').join('') + '<td class="num">' + phMil(phSoma(pub)) + '</td></tr>' +
        '<tr class="ph-ref"><td class="ph-lab">Diferença</td>' + sim.map((v, i) => '<td class="num ' + (v - pub[i] > 499 ? 'pos' : v - pub[i] < -499 ? 'neg' : '') + '">' + phMil(v - pub[i]) + '</td>').join('') + '<td class="num">' + phMil(T - phSoma(pub)) + '</td></tr>' +
        '<tr class="ph-ref"><td class="ph-lab">2026 real + forecast</td>' + v26.map(v => '<td class="num">' + phMil(v) + '</td>').join('') + '<td class="num">' + phMil(T26) + '</td></tr>';
    const mudou = phAlgumaMudanca();
    el.innerHTML = '<div class="exec-shell">' +
        '<div class="exec-toolbar"><div><h1>Phasing do Budget 2027</h1><p>Como o Budget 2027 de cada linha se divide entre os meses · total anual ' + phMi(T) + ' (não muda)</p></div></div>' +
        '<div class="exec-note">Escolha o ponto de partida: <b>Publicado</b> = phasing que está hoje no Painel; <b>Distribuição de 2026</b> = peso de cada mês no faturamento de 2026 da própria linha (realizado jan–nov do Power BI + forecast de dezembro). Ao mudar o % de um mês, os outros meses da linha se ajustam na mesma proporção para fechar 100%; o mês mexido fica travado (fundo amarelo) até você destravar. Embaixo de cada % aparecem o publicado e o de 2026. Doses e faturamento seguem o mesmo %. Realizado, forecast e Budget 2026 não mudam.</div>' +
        '<div class="exec-metrics">' + tiles + '</div>' +
        '<section class="exec-card"><div class="exec-cardhead"><h2>% de cada mês por linha</h2>' + seg + '</div>' +
        '<div class="ph-acoes"><label class="ph-check"><input type="checkbox" ' + (PH.painelTodo ? 'checked' : '') + ' onchange="phPainelTodo(this.checked)"> Mostrar a simulação no Painel todo (Budget 2027, Metas 2027, Sêmen de leite...) só nesta tela</label>' +
        '<span class="hspace"></span>' + (mudou ? '<button type="button" class="ph-btn sec" onclick="phTodasBase(\'pub\')">Desfazer tudo</button>' : '') +
        (PH_PODE ? '<button type="button" class="ph-btn" onclick="phSalvar()"' + (mudou ? '' : ' disabled title="Mude algum % para salvar"') + '>Salvar alteração (vale para todos)</button>' +
            (PH_SALVO ? '<button type="button" class="ph-btn sec" onclick="phVoltarOriginal()">Voltar ao phasing original</button>' : '')
            : '<button type="button" class="ph-btn sec" onclick="phCopiar()">Copiar os %</button>') + '</div>' +
        '<p class="ph-salvo">' + (PH_SALVO ? 'Publicado = phasing salvo' + (PH_AJ.ultimo && PH_AJ.ultimo.em ? ' em ' + new Date(PH_AJ.ultimo.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + (PH_AJ.ultimo.por ? ' por ' + PH_AJ.ultimo.por : '') : '') + '. ' : '') +
            (PH_PODE ? 'Ao salvar, o phasing passa a valer para todos que abrem o Painel (Budget 2027, Metas 2027 e demais telas).' : 'Só gestor, gerente ou coordenação salvam o phasing. Aqui você pode simular à vontade: nada muda para os outros.') + '</p>' +
        '<div class="exec-table-wrap"><table class="ph-tab">' + '<thead>' + cab + '</thead><tbody>' + corpo + '</tbody></table></div>' +
        '<details class="ph-texto"><summary>Ver os % em texto</summary><textarea id="phTexto" rows="8" readonly></textarea><p>Os % da tela em texto, para colar numa planilha ou mensagem.</p></details></section>' +
        '<section class="exec-card"><div class="exec-cardhead"><h2>Resultado mês a mês</h2><span>R$ milhões · Budget 2027 de todas as linhas</span></div>' + graf + '</section>' +
        '<details class="exec-card" open><summary>Detalhe por linha (R$ mil)</summary><div class="exec-table-wrap"><table class="ph-tab ph-res"><thead>' + res + '</thead><tbody>' + resCorpo + '</tbody></table></div></details>' +
        '</div>';
}

/* phasing salvo (servidor) ou oficial gravado no HTML entra antes de qualquer tela */
if (PH_SALVO || PHASING_2027_OFICIAL) {
    try { phAplicarPcts(PH_SALVO || PHASING_2027_OFICIAL); trocarNegocio(negocioAtual, true); } catch (e) { console.warn('phasing salvo', e); }
}
