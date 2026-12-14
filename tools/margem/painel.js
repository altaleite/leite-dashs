function candidatosPreco(base) {
  const candidatos = new Map([...by(base,r=>r[3])].map(([k,d]) => {
    const produto = P[d[0][0]][0];
    return [k,{k,d,name:d[0][0]>=67?produto+' · '+(B[k]?.[0]||d[0][4]):produto}];
  }));
  if (!$('pr').value) {
    const area = $('ar').value;
    for (const [k,b] of Object.entries(B)) {
      if (b[11]===area && !candidatos.has(k)) candidatos.set(k,{k,d:[],name:b[0]});
    }
    for (const [k,t] of Object.entries(L)) {
      if (t[0]?.[13]===area && !candidatos.has(k)) candidatos.set(k,{k,d:[],name:t[0][12]});
    }
  }
  return [...candidatos.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}

// Complementos corporativos da V10. Os dados entram somente no HTML privado.
function biResumo() {
  const soma = new Map();
  for (const [id, mes, uf, linhas, quantidade, receita] of M.bi) {
    if ($('yr').value && !mes.startsWith($('yr').value)) continue;
    if (Number(mes.slice(5)) > Number($('mo').value)) continue;
    if ($('ar').value && P[id][1] !== $('ar').value) continue;
    if ($('pr').value && String(id) !== $('pr').value) continue;
    if ($('uf').value && uf !== $('uf').value) continue;
    const chave = JSON.stringify([mes, P[id][1], P[id][0]]);
    const item = soma.get(chave) || [mes, P[id][1], P[id][0], 0, 0, 0];
    item[3] += linhas;
    item[4] += quantidade;
    item[5] += receita;
    soma.set(chave, item);
  }
  const linhas = [...soma.values()].sort((a, b) => b[0].localeCompare(a[0]) || a[2].localeCompare(b[2]));
  const total = linhas.reduce((a, r) => a + r[5], 0);
  return panel('Realizado comercial · Power BI',
    `<div class="cards">${kpi('Faturamento no escopo', linhas.length ? R(total / M.meta.escalaComercial) : '—', 'Fonte comercial')}</div>`
    + table(['Mês', 'Área', 'Produto', 'Quantidade', 'Faturamento', 'Preço médio/un.'],
      linhas.map(([mes, area, produto, , q, receita]) =>
        [E(mes), E(area), E(produto), n(q), R(receita / M.meta.escalaComercial), R(q > 0 ? receita / (M.meta.escalaComercial * q) : null, 2)]))
    + '<p class="muted">Preço médio ponderado pela quantidade de cada produto. Custos, impostos, comissões e contribuição são exibidos na amostra fiscal abaixo. As receitas das fontes têm coberturas distintas e são apresentadas separadamente.</p>');
}

function precoCampanha(x, q) {
  if (x.b) return x.b[7] === 'DISPONIVEL' && x.b[3] > 0 ? x.b[3] : null;
  const hoje = v10Today();
  const opcoes = x.tiers.filter(t => t[2] > 0 && (!t[8] || t[8] >= hoje) && q >= t[10] && (!t[11] || q <= t[11]));
  // Perfil comercial ambíguo fica para seleção manual no simulador.
  return new Set(opcoes.map(t => t[2])).size === 1 ? opcoes[0][2] : null;
}
