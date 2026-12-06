#!/usr/bin/env python3
"""Põe a tela "Conferência dos números" (só leitura) no Painel Executivo, no menu Ver › Visão geral.
Uso: python3 painel_conferencia.py <Painel_entrada.html> <conferencia.json> <saida.html>
Rodar DEPOIS do painel_layout.py. Pode rodar de novo: troca o bloco anterior.
O conferencia.json sai de conferencia.py (Power BI bruto x Painel x deck x dashs)."""
import json, re, sys
src, cj, dst = sys.argv[1:4]
html = open(src, encoding='utf-8').read(); C = json.load(open(cj))
C.pop('deck_info', None) if False else None
html = re.sub(r'<!--PAINEL-CONF-->.*?<!--/PAINEL-CONF-->', '', html, flags=re.S)
html = re.sub(r'\s*<main id="conferenciaApp".*?</main>', '', html, flags=re.S)
j = html.find('<main id="phasingApp"'); assert j > 0, 'rode antes o painel_layout.py'
k = html.find('</main>', j) + len('</main>')
html = html[:k] + '\n    <main id="conferenciaApp" hidden=""><section id="conferenciaContent"></section></main>' + html[k:]
dados = json.dumps(C, ensure_ascii=False).replace('</', '<\\/')
JS = r"""
const CONFERENCIA = __DADOS__;
(function () {
  const M = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const mi = v => 'R$ ' + (v / 1e6).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' mi';
  const n0 = v => (Math.round(v) || 0).toLocaleString('pt-BR');
  const mil = v => (v / 1e3).toLocaleString('pt-BR', {maximumFractionDigits: 0});
  const selo = (ok, txt) => '<span class="cf-selo ' + (ok === 'a' ? 'cf-at' : ok ? 'cf-ok' : 'cf-er') + '">' + txt + '</span>';
  function render() {
    const C = CONFERENCIA, el = document.getElementById('conferenciaContent'); if (!el) return;
    const al = C.alertas || [], alSet = new Set(al.map(a => a.linha + '|' + a.mes.split('/')[0]));
    const tile = (t, ok, v, s) => '<div class="cf-tile"><span>' + t + '</span><b>' + selo(ok, v) + '</b><small>' + s + '</small></div>';
    const tiles = tile('Power BI bruto × Painel', C.ok_bi, C.ok_bi ? 'Confere' : C.divergencias.length + ' diferença(s)', C.linhas.length + ' linhas, mês a mês') +
      tile('Deck × Painel', C.ok_deck, C.ok_deck ? 'Confere' : 'Há divergências', C.deck_chk.length + ' checagens · ' + esc(C.deck)) +
      tile('Dashs × Painel', C.ok_dashs, C.ok_dashs ? 'Confere' : 'Há divergências', 'CRIA, Integra e Cashback') +
      tile('Meses a olhar', al.length ? 'a' : true, String(al.length), 'zerados ou com queda forte no BI');
    const linhas = C.linhas.map(x => '<tr><td>' + esc(x.linha) + '</td><td class="num">' + mi(x.bi) + '</td><td class="num">' + mi(x.painel) + '</td><td class="num ' + (Math.abs(x.dif) > 1 ? 'neg' : '') + '">' + n0(x.dif) + '</td><td class="num">' + (x.doses_bi == null ? '' : n0(x.doses_bi)) + '</td><td class="num">' + (x.doses_painel == null ? '' : n0(x.doses_painel)) + '</td></tr>').join('');
    const div = C.divergencias.length ? '<ul class="cf-lista">' + C.divergencias.map(x => '<li>' + selo(false, 'diferença') + ' ' + esc(x.linha) + ' ' + x.mes + '/' + String(x.ano).slice(2) + ': BI ' + mi(x.bi) + ' × Painel ' + mi(x.painel) + '</li>').join('') + '</ul>' : '';
    const exp = (C.explicadas || []).length ? '<p class="cf-obs">Diferenças já explicadas: ' + C.explicadas.map(x => esc(x.linha) + ' ' + x.mes + '/' + String(x.ano).slice(2) + ' (R$ ' + n0(x.dif) + '): ' + esc(x.motivo)).join(' · ') + '</p>' : '';
    const cab = '<tr><th>Linha (R$ mil)</th>' + C.mensal[C.linhas[0].linha].map((_, i) => '<th>' + M[i] + '/26</th>').join('') + '</tr>';
    const mens = C.linhas.map(x => '<tr><td>' + esc(x.linha) + '</td>' + C.mensal[x.linha].map((v, i) => '<td class="num' + (alSet.has(x.linha + '|' + M[i]) ? ' cf-zero' : '') + '" title="2025: R$ ' + mil(C.mensal25[x.linha][i]) + ' mil">' + mil(v) + '</td>').join('') + '</tr>').join('');
    const alh = al.length ? '<ul class="cf-lista">' + al.map(a => '<li>' + selo('a', a.tipo === 'zerado' ? 'sem venda' : a.tipo === 'corte' ? 'corte' : 'queda') + ' ' + esc(a.texto) + '</li>').join('') + '</ul>' : '<p>Nenhum mês zerado ou com queda forte.</p>';
    const dk = '<ul class="cf-lista cf-col">' + C.deck_chk.map(x => '<li>' + selo(x.ok, x.ok ? 'ok' : 'erro') + ' ' + esc(x.texto) + '</li>').join('') + '</ul>';
    const ds = '<ul class="cf-lista">' + C.dashs.map(x => '<li>' + selo(x.ok, x.ok ? 'ok' : 'erro') + ' <b>' + x.dash + '</b> ' + mi(x.dep) + ' · diferença R$ ' + n0(x.dif) + (x.motivo ? ' · ' + esc(x.motivo) : '') + ' <small>(' + esc(x.arquivo) + ', base ' + esc(x.stamp) + ')</small></li>').join('') + '</ul>';
    const ch = '<table class="exec-table cf-tab cf-chave"><thead><tr><th>#</th><th>Número</th><th>Valor</th><th>Quem confere</th><th>Como é calculado</th></tr></thead><tbody>' + C.chave.map((x, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(x.n) + '</td><td class="num"><b>' + esc(x.v) + '</b></td><td>' + esc(x.quem) + '</td><td>' + esc(x.como) + '</td></tr>').join('') + '</tbody></table>';
    const lt = C.latest.split('-').reverse().join('/');
    el.innerHTML = '<div class="exec-shell">' +
      '<div class="exec-toolbar"><div><h1>Conferência dos números</h1><p>Power BI × Painel × deck × dashs · gerada em ' + esc(C.gerado.slice(8, 10) + '/' + C.gerado.slice(5, 7) + '/' + C.gerado.slice(0, 4)) + ' · Power BI até ' + lt + '</p></div></div>' +
      '<div class="exec-note">Só leitura. O Power BI é recalculado direto do arquivo bruto com regras próprias (sem usar o código do Painel) e comparado com o que está gravado aqui, mês a mês. Depois o deck e os dashs são comparados com o Painel. Meses zerados ou com queda forte ficam em destaque: o número pode estar certo na conta e errado na fonte. Regras: realizado do Power BI; 2024 fora; da Genex só o sêmen; búfalos no Leite; Simental Leiteiro, Hércules Porangaba e Herói Bompasto como corte (segue o BI).</div>' +
      '<div class="cf-tiles">' + tiles + '</div>' +
      '<section class="exec-card"><div class="exec-cardhead"><h2>Power BI bruto × Painel</h2><span>jan–' + M[C.cut - 1] + '/26</span></div><div class="exec-table-wrap"><table class="exec-table cf-tab"><thead><tr><th>Linha</th><th>Power BI</th><th>Painel</th><th>Diferença (R$)</th><th>Doses BI</th><th>Doses Painel</th></tr></thead><tbody>' + linhas + '</tbody></table></div>' + div + exp + '</section>' +
      '<section class="exec-card"><div class="exec-cardhead"><h2>Meses a olhar com atenção</h2><span>mês sem venda ou abaixo de 25% da média dos 6 anteriores</span></div>' + alh +
      '<details><summary>Faturamento mês a mês no Power BI (R$ mil; passe o mouse para ver 2025)</summary><div class="exec-table-wrap"><table class="exec-table cf-tab cf-mes"><thead>' + cab + '</thead><tbody>' + mens + '</tbody></table></div></details></section>' +
      '<section class="exec-card"><div class="exec-cardhead"><h2>Antes de apresentar: números para alguém do negócio conferir</h2><span>a conta é da máquina; a leitura do negócio, de gente</span></div><div class="exec-table-wrap">' + ch + '</div></section>' +
      '<section class="exec-card"><div class="exec-cardhead"><h2>Dashs × Painel</h2><span>departamento Leite jan–' + M[C.cut - 1] + '/26</span></div>' + ds + '</section>' +
      '<details class="exec-card"><summary>Deck × Painel: ' + C.deck_chk.length + ' checagens (' + esc(C.deck) + ')</summary>' + dk + '</details>' +
      '</div>';
  }
  window.confRender = render;
  const sel = document.getElementById('navSelect');
  if (sel) { const g = sel.querySelector('optgroup'); const o = document.createElement('option'); o.value = 'conferencia'; o.textContent = 'Conferência dos números'; (g || sel).appendChild(o); }
  const troca0 = window.trocarNegocio;
  window.trocarNegocio = function (id, silencioso) {
    const app = document.getElementById('conferenciaApp');
    if (id === 'conferencia') {
      negocioAtual = id;
      document.querySelectorAll('main').forEach(m => { m.hidden = m.id !== 'conferenciaApp'; });
      const s = document.getElementById('navSelect'); if (s) s.value = id;
      document.getElementById('businessTitle').childNodes[0].nodeValue = 'Painel Executivo — Conferência dos números';
      document.getElementById('businessSubtitle').textContent = 'Power BI × Painel × deck × dashs · só leitura';
      const pc = document.getElementById('procCarimbo'); if (pc) pc.innerHTML = '';
      try { scopeAtualizarControles(); } catch (e) {}
      document.getElementById('tabs').innerHTML = '';
      render();
      try { atualizarTopoNav(); } catch (e) {}
      if (!silencioso) window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (app) app.hidden = true;
    return troca0.apply(this, arguments);
  };
  const so0 = window.scopeOficial;
  if (typeof so0 === 'function') window.scopeOficial = function () { return negocioAtual === 'conferencia' || so0.apply(this, arguments); };
})();
""".replace('__DADOS__', dados)
CSS = """.cf-selo{display:inline-block;padding:2px 8px;border-radius:10px;font-size:12px;font-weight:700}.cf-ok{background:#e6f4ea;color:#1e7b34}.cf-er{background:#fde8e8;color:#b42318}.cf-at{background:#fff3e0;color:#b45309}
.cf-lista{list-style:none;padding:0;margin:10px 0;display:grid;gap:6px;font-size:14px}.cf-col{grid-template-columns:repeat(auto-fill,minmax(420px,1fr))}.cf-obs{font-size:13px;color:#5b6470}
.cf-tab td.num,.cf-tab th{text-align:right}.cf-tab td:first-child,.cf-tab th:first-child{text-align:left}.cf-zero{background:#fff3e0;color:#b45309;font-weight:700}
.cf-chave td,.cf-chave th{text-align:left!important}.cf-chave td.num{text-align:right!important}
.cf-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:14px 0}.cf-tile{background:#fff;border:1px solid #e3e8ef;border-top:3px solid #153D88;border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:6px}.cf-tile span{font-size:13px;color:#5b6470}.cf-tile b .cf-selo{font-size:16px;padding:3px 10px}.cf-tile small{font-size:12px;color:#5b6470}
.cf-mes td,.cf-mes th{font-size:12px;padding:4px 6px}@media(max-width:700px){.cf-col{grid-template-columns:1fr}}"""
assert '</script' not in JS[:-10].lower().replace('<\\/', '')
bloco = '<!--PAINEL-CONF--><style id="painel-conf">' + CSS + '</style><script id="painel-conf-js">' + JS + '</script><!--/PAINEL-CONF-->'
b = html.lower().rfind('</body>'); html = html[:b] + bloco + html[b:]
open(dst, 'w', encoding='utf-8').write(html); print('ok:', dst)
