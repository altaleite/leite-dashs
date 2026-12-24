// Gera as telas estáticas da Gestão do Leite a partir dos Workers do pacote do GPT.
// ATENÇÃO (07/12/2026): equipe.html, planejamento.html e viagem.html foram alteradas direto no site
// (Planejamento novo com plano de ação, nomes clicáveis na Equipe, México na semana de 19/04/2027).
// NÃO rode este gerador de novo sem levar essas mudanças junto, ou elas se perdem.
// Uso: node tools/gestao/gerar_paginas.mjs <pasta modulos do zip> <pasta do site>
// Só o HTML/JS das telas vem para o site. Dados (equipe, propostas, respostas) NÃO:
// ficam na planilha privada do Apps Script (tools/gestao/Gestao.gs).
import { writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { carregar } from './extrair.mjs';

const [M, SITE] = process.argv.slice(2);
if (!M || !SITE) { console.error('uso: node gerar_paginas.mjs <modulos> <site>'); process.exit(1); }

const txt = r => r.text();
// "?v=" com o hash do arquivo: quando o JS muda, o navegador baixa o novo junto com o HTML novo
// (o GitHub Pages guarda cache de 10 min). Rode este gerador de novo depois de mexer nos .js.
const v = async arq => createHash('sha1').update(await readFile(SITE + '/gestao/' + arq)).digest('hex').slice(0, 8);
const V = { auth: await v('../auth.js'), ponte: await v('ponte.js'), nav: await v('navegacao.js'), extra: await v('equipe-extra.js') };
const c = await carregar(M + '/central/worker/index.js', ['teamPage']);
const p = await carregar(M + '/planejamento/worker/index.js', ['CSS']);
const b = await carregar(M + '/balanco/worker/index.js', ['publicPage', 'adminPage']);
const e = await carregar(M + '/eventos/worker/index.js', ['publicPage', 'adminPage']);

const protegida = (mod, titulo) =>
  `<script src="../auth.js?v=${V.auth}"></script><script>LeiteAuth.guard({ hubUrl: '../' });</script>` +
  `<script>window.PONTE_MODULO='${mod}';</script><script src="ponte.js?v=${V.ponte}"></script><script src="navegacao.js?v=${V.nav}"></script>` +
  (mod === 'central' ? '<script src="equipe-extra.js?v=' + V.extra + '"></script>' : '');
const publica = mod =>
  `<script src="../auth.js?v=${V.auth}"></script><script>window.PONTE_MODULO='${mod}';</script><script src="../gestao/ponte.js?v=${V.ponte}"></script>`;

function injeta(html, scripts) {
  const i = html.indexOf('<meta charset="utf-8">');
  if (i < 0) throw new Error('sem <meta charset>');
  const j = i + '<meta charset="utf-8">'.length;
  html = html.slice(0, j) + '<link rel="icon" type="image/png" href="../icons/icon-32.png"><link rel="stylesheet" href="../padrao-alta.css">' + scripts + html.slice(j);
  if (!/noindex/.test(html)) html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="robots" content="noindex,nofollow">');
  return html;
}
function troca(html, de, para, nome) {
  if (!html.includes(de)) throw new Error(`${nome}: não achei ${de}`);
  return html.split(de).join(para);
}
const SAIR = '<a class="btn secondary" href="/signout-with-chatgpt?return_to=%2F" target="_top">Sair</a>';
const FORM_MEXICO = 'formularios/mexico-2027.html', FORM_BALANCO = 'formularios/balanco-2026.html';

const paginas = {};
let h = injeta(await txt(c.teamPage()), protegida('central'));
h = troca(h, '<a class="btn secondary" href="/">← Voltar à central</a>', '<span></span>', 'equipe'); // a barra do topo (navegacao.js) já tem o "Voltar ao início"
// Extras do portal (gestao/equipe-extra.js): excluir pessoa e organograma visual.
h = troca(h, 'function open(p){editing=p||null;', 'function open(p){editing=p||null;window.glEditando=editing;', 'equipe');
h = troca(h, `'<p class="muted">Nenhum vínculo cadastrado.</p>'}`, `'<p class="muted">Nenhum vínculo cadastrado.</p>';window.glAposRender&&glAposRender(data,{open:open,load:load,api:api})}`, 'equipe');
h = troca(h, '<button class="btn secondary" type="button" id="cancel">Cancelar</button>', '<button class="btn secondary" type="button" id="cancel">Cancelar</button><button class="btn gl-excluir" type="button" id="glExcluir" style="display:none">Excluir pessoa</button>', 'equipe');
h = troca(h, '<h2>Hierarquia de reporte</h2><p class="muted">Defina a liderança direta no cadastro de cada profissional. Os vínculos ainda não informados permanecem pendentes.</p>', '<h2>Organograma do Leite</h2><p class="muted">Clique numa pessoa para abrir o cadastro. Para montar a estrutura, defina a quem cada um responde.</p>', 'equipe');
// Pedido do Fael (01/12): sem "Área de atuação"; local = Estado e depois Cidade (listas em equipe-extra.js).
h = troca(h, '<div><label for="area">Área de atuação</label><input id="area" name="area" maxlength="160"></div><div><label for="city">Cidade / região</label><input id="city" name="city" maxlength="160"></div>',
  '<input type="hidden" id="area" name="area"><input type="hidden" id="city" name="city"><div><label for="glUF">Estado</label><select id="glUF"><option value="">Carregando…</option></select></div><div><label for="glCidade">Cidade</label><select id="glCidade" disabled><option value="">Escolha o estado primeiro</option></select></div>', 'equipe');
h = troca(h, `<p>'+esc(p.area||'Área a definir')+'</p>`, `<p>'+esc(p.city||'Cidade a definir')+'</p>`, 'equipe');
h = troca(h, 'placeholder="Buscar nome, cargo ou área"', 'placeholder="Buscar nome, cargo ou cidade"', 'equipe');
h = troca(h, 'norm([p.name,p.role,p.area,p.city,p.email]', 'norm([p.name,p.role,p.city,p.email]', 'equipe');
// Pedido do Fael (01/12): sem "Situação" (ativo/inativo). O valor continua gravado (novo = Ativo).
h = troca(h, '<div><label for="status">Situação</label><select id="status" name="status"><option>Ativo</option><option>Inativo</option></select></div>', '<input type="hidden" id="status" name="status" value="Ativo">', 'equipe');
h = troca(h, `<p>'+esc(p.role||'Cargo a definir')+' · '+esc(p.status)+'</p>`, `<p>'+esc(p.role||'Cargo a definir')+'</p>`, 'equipe');
h = troca(h, "['Ativos',active.length],", '', 'equipe');
h = troca(h, '<div><label for="role">Cargo</label>', '<div class="full"><label for="role">Cargo</label>', 'equipe');
paginas['gestao/equipe.html'] = h;

h = injeta(await txt(await p.default.fetch(new Request('https://x/'), {})), protegida('planejamento'));
paginas['gestao/planejamento.html'] = h;

h = injeta(await txt(b.adminPage()), protegida('balanco'));
h = troca(h, SAIR, '', 'balanco');
h = troca(h, '<a class="btn secondary" href="/" target="_blank">Abrir formulário</a>', `<a class="btn secondary" href="../${FORM_BALANCO}" target="_blank">Abrir formulário</a>`, 'balanco');
paginas['gestao/balanco.html'] = h;

h = injeta(await txt(e.adminPage()), protegida('viagem'));
h = troca(h, SAIR, '', 'viagem');
h = troca(h, 'href="/convite/mexico-2027"', `href="../${FORM_MEXICO}"`, 'viagem');
h = troca(h, "location.origin+'/convite/mexico-2027'", `new URL('../${FORM_MEXICO}',location.href).href`, 'viagem');
paginas['gestao/viagem.html'] = h;

paginas[FORM_BALANCO] = injeta(await txt(b.publicPage()), publica('balanco'));
paginas[FORM_MEXICO] = injeta(await txt(e.publicPage()), publica('viagem'));

// Conferência: nenhuma tela pode levar dado interno (e-mails, telefones) para o site público.
for (let [f, html] of Object.entries(paginas)) {
  // Letra mínima de 11,5px nas telas da Gestão (Fael, 24/12/2026); a origem ainda traz 10,5 e 11.
  if (f.startsWith('gestao/')) html = html.replace(/((?:font-size|font): ?(?:\d{3} )?)(\d*\.?\d+)px/g, (m, a, n) => (+n > 1 && +n < 11.5 ? a + '11.5px' : m));
  const emails = (html.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).filter(x => !/exemplo\.com$/.test(x));
  const fones = html.match(/\(\d\d\) ?9? ?\d{4}-\d{4}/g) || [];
  if (emails.length || fones.length) throw new Error(`${f}: dado interno no HTML: ${[...emails, ...fones].slice(0, 5)}`);
  await writeFile(SITE + '/' + f, html);
  console.log(f, html.length);
}
