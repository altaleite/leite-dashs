function v10PlanPanel() {
  const area = $('ar').value;
  const acoes = area ? (v10Plans[area] || []).map(x => [area, x])
    : v10Areas.flatMap(a => (v10Plans[a] || []).map(x => [a, x]));
  const registros = acoes.sort((a, b) => a[1].due.localeCompare(b[1].due));
  const status = '<p class="muted">' + E(v10Status) + '</p>';
  let conteudo = status + table(['Área', 'Ação gerencial', 'Responsável', 'Prazo', 'Status',
    'Produto', 'Oportunidade', 'Ganho esperado', 'Observações', 'Resultado', 'Ação'],
    registros.map(([a, x]) => [E(a), E(x.title), E(x.owner), E(x.due), E(x.status),
      E(x.sku || '—'), E(x.opportunity || '—'), R(x.impact), E(x.notes || '—'), E(x.result || '—'),
      area ? `<button class="smallbtn" type="button" data-v10-edit="${E(x.id)}">Editar</button>` : '']));
  if (!area || !v10Connected) return panel('Plano de ação', conteudo);
  const edit = (v10Plans[area] || []).find(x => x.id === v10Editing) || {};
  const input = (name, label, settings) => `<div class="field"><label for="acao-${name}">${label}</label>
    <input id="acao-${name}" name="${name}" ${settings} value="${E(edit[name] ?? '')}"></div>`;
  const notes = (name, label) => `<div class="field"><label for="acao-${name}">${label}</label>
    <textarea id="acao-${name}" name="${name}" maxlength="1200">${E(edit[name] || '')}</textarea></div>`;
  return panel('Plano de ação', conteudo + `<details ${edit.id ? 'open' : ''}><summary>${edit.id ? 'Editar ação' : 'Nova ação'}</summary>
    <form id="v10actionform" data-id="${E(edit.id || '')}"><div class="param-grid">
    ${input('title', 'Ação', 'maxlength="180" required')}${input('sku', 'Produto ou código', 'maxlength="80"')}
    ${input('opportunity', 'Oportunidade', 'maxlength="240"')}${input('owner', 'Responsável', 'maxlength="100" required')}
    ${input('due', 'Prazo', 'type="date" required')}${input('impact', 'Ganho esperado (R$)', 'type="number" min="0" step="0.01"')}
    <div class="field"><label for="acao-status">Status</label><select name="status" id="acao-status">
    ${['Aberta', 'Em andamento', 'Concluída', 'Cancelada'].map(x => `<option ${x === edit.status ? 'selected' : ''}>${x}</option>`).join('')}
    </select></div>${notes('notes', 'Observações')}${notes('result', 'Resultado alcançado')}
    </div><div class="actionrow"><button type="submit" class="primary">Salvar ação</button>
    ${edit.id ? '<button type="button" data-v10-edit="">Nova ação</button>' : ''}</div></form></details>`);
}

let v10Editing = '';
document.addEventListener('click', e => {
  const edit = e.target.closest('button[data-v10-edit]');
  if (!edit || v10Busy) return;
  v10Editing = edit.dataset.v10Edit;
  render();
});

document.addEventListener('submit', async e => {
  if (e.target.id !== 'v10actionform') return;
  e.preventDefault();
  const area = $('ar').value;
  if (!area || !v10Connected || v10Busy) return;
  const dados = Object.fromEntries(new FormData(e.target));
  for (const k of Object.keys(dados)) dados[k] = dados[k].trim();
  dados.impact = dados.impact === '' ? null : Number(dados.impact);
  dados.id = e.target.dataset.id || crypto.randomUUID();
  const acoes = (v10Plans[area] || []).filter(x => x.id !== dados.id);
  if (await v10Save(area, 'actions', [...acoes, dados])) v10Editing = '';
  render();
});
