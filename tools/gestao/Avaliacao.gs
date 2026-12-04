/**
 * AVALIAÇÃO DOS ENCONTROS TÉCNICOS — alinhamentos, treinamentos e eventos da equipe Leite.
 *
 * Vai como um ARQUIVO NOVO ("Avaliacao") no mesmo Apps Script do login dos Dashs Leite,
 * ao lado do "Gestao". Usa as funções de lá (sessaoValida_, registrar_, kvGet_, kvPut_,
 * kvLista_, comTrava_, R_, limpa_, uuid_, agoraIso_, ehGestor_). O Gestao.gs só ganhou
 * uma linha que manda o módulo 'avaliacao' para cá.
 *
 * Quem pode o quê:
 *  - Qualquer pessoa com o link: lê o roteiro do evento (temas e apresentadores) e ENVIA a avaliação.
 *  - Gestor: cria e edita eventos, vê as respostas e apaga resposta de teste.
 *
 * Dados:
 *  - Fonte de verdade: aba "avaliacao" da planilha "Alta Leite · Gestão (dados)" (chave | valor | atualizado),
 *    chaves eventos/<id> e respostas/<id>/<uuid>.
 *  - Cópia para leitura: planilha "Avaliação dos encontros técnicos", UMA ABA POR EVENTO
 *    (nome da aba = data + evento), uma linha por resposta. Criada sozinha na 1ª resposta,
 *    ou rodando configurarAvaliacao() no editor (mostra o link no registro).
 */

var AV_MOD = 'avaliacao';

var AV_LOGISTICA_PADRAO = [
  'Organização geral do encontro',
  'Comunicação e programação enviadas antes',
  'Cumprimento dos horários',
  'Local do encontro (sala, estrutura, som e projeção)',
  'Hospedagem',
  'Alimentação (milk break e refeições)',
  'Deslocamento e logística da viagem',
  'Integração e confraternização da equipe'
];
var AV_ANTES_DEPOIS_PADRAO = [
  'Conhecimento sobre os temas apresentados',
  'Segurança para aplicar as ferramentas técnicas no campo',
  'Clareza sobre as prioridades e metas para 2027',
  'Motivação e engajamento com o trabalho',
  'Integração com a equipe'
];
var AV_PERFIS_PADRAO = ['Técnico(a)', 'Distrital', 'Regional', 'Gestão / liderança', 'Outro'];

// Primeiro evento já pronto (programação de 01 a 03/12/2026, sem a Reunião Q1).
var AV_SEMENTE = {
  id: 'alinhamento-tecnico-2026-12',
  nome: 'Alinhamento Técnico · Departamento de Leite',
  tipo: 'Alinhamento técnico',
  inicio: '2026-12-01', fim: '2026-12-03',
  local: 'Casinha da Alta · Parque da ABCZ',
  aberto: true,
  sessoes: [
    ['2026-12-01', 'Balanço 2026', 'Lideranças'],
    ['2026-12-01', 'Ferramentas técnicas – Leite Tropical', 'Guima e Rafa'],
    ['2026-12-01', 'Pecuária de precisão', 'Tiago Ferreira'],
    ['2026-12-01', 'Discussões e temas livres', ''],
    ['2026-12-01', 'Confraternização Leite – Estúdio', '', 'social'],
    ['2026-12-01', 'Leilão de embriões', '', 'social'],
    ['2026-12-02', 'Ferramentas técnicas – Leite Europeu', 'Gustavo e Rafa'],
    ['2026-12-02', 'Plataforma Azul na prática', 'Itamar'],
    ['2026-12-03', 'Atualizações Neonatos', 'Paula'],
    ['2026-12-03', 'Atualizações Reprodução', 'Tiago Ferreira'],
    ['2026-12-03', 'Perspectivas para 2027', 'Rafa e Paula']
  ]
};

/* ---------- rotas (chamado pelo gestaoRotear_ do Gestao.gs) ---------- */
function avaliacaoRota_(rota, met, x, pedido) {
  avGarantirSemente_();
  // Públicas
  if (rota === '/api/evento' && met === 'POST') return avEventoPublico_(x);
  if (rota === '/api/resposta' && met === 'POST') return comTrava_(function () { return avEnviar_(x); });

  // Só gestor
  var u = sessaoValida_(pedido.email, pedido.token, pedido.expires);
  if (!u || !ehGestor_(u)) return R_({ error: 'Acesso restrito à gestão. Entre no portal com um e-mail de gestor.' }, 401);
  if (rota === '/api/admin/eventos' && met === 'GET') return R_(avEventosResumo_());
  if (rota === '/api/admin/respostas' && met === 'POST') return R_(avRespostas_(limpa_(x.id, 80)));
  if (rota === '/api/admin/evento' && met === 'POST') {
    registrar_(u.email, 'avaliação: salvar evento ' + limpa_(x.id || x.nome, 80));
    return comTrava_(function () { return avSalvarEvento_(x); });
  }
  if (rota === '/api/admin/resposta/excluir' && met === 'POST') {
    registrar_(u.email, 'avaliação: excluir resposta ' + limpa_(x.rid, 80));
    return comTrava_(function () { return avExcluirResposta_(x); });
  }
  if (rota === '/api/backup' && met === 'GET') return R_(gestaoBackup_(AV_MOD));
  return R_({ error: 'Não encontrado.' }, 404);
}

/* ---------- eventos ---------- */
function avNormSessoes_(lista) {
  return lista.map(function (s, i) {
    if (Array.isArray(s)) s = { dia: s[0], tema: s[1], quem: s[2], tipo: s[3] };
    return { id: s.id || ('s' + (i + 1)), dia: limpa_(s.dia, 10), tema: limpa_(s.tema, 160), quem: limpa_(s.quem, 160), tipo: s.tipo === 'social' ? 'social' : 'tema' };
  });
}
function avGarantirSemente_() {
  if (kvGet_(AV_MOD, 'eventos/' + AV_SEMENTE.id)) return;
  comTrava_(function () {
    KV_CACHE_ = {};
    if (kvGet_(AV_MOD, 'eventos/' + AV_SEMENTE.id)) return;
    var ev = {
      id: AV_SEMENTE.id, nome: AV_SEMENTE.nome, tipo: AV_SEMENTE.tipo, inicio: AV_SEMENTE.inicio, fim: AV_SEMENTE.fim, local: AV_SEMENTE.local,
      aberto: true, sessoes: avNormSessoes_(AV_SEMENTE.sessoes), logistica: AV_LOGISTICA_PADRAO.slice(), antesDepois: AV_ANTES_DEPOIS_PADRAO.slice(),
      perfis: AV_PERFIS_PADRAO.slice(), criadoEm: agoraIso_(), atualizadoEm: agoraIso_()
    };
    kvPut_(AV_MOD, 'eventos/' + ev.id, ev);
  });
}
function avEventos_() {
  return kvLista_(AV_MOD, 'eventos/').filter(function (e) { return !e.deletedAt; })
    .sort(function (a, b) { return String(b.inicio).localeCompare(String(a.inicio)); });
}
function avEventoPublico_(x) {
  var id = limpa_(x.id, 80), evs = avEventos_();
  var ev = id ? evs.filter(function (e) { return e.id === id; })[0] : evs.filter(function (e) { return e.aberto; })[0];
  if (!ev) return R_({ error: 'Avaliação não encontrada. Confira o link recebido.' }, 404);
  return R_({ id: ev.id, nome: ev.nome, tipo: ev.tipo, inicio: ev.inicio, fim: ev.fim, local: ev.local, aberto: !!ev.aberto,
    sessoes: ev.sessoes, logistica: ev.logistica, antesDepois: ev.antesDepois, perfis: ev.perfis });
}
function avEventosResumo_() {
  var cont = {};
  kvLista_(AV_MOD, 'respostas/').forEach(function (r) { if (!r.deletedAt) cont[r.evento] = (cont[r.evento] || 0) + 1; });
  var url = '';
  try { var id = PropertiesService.getScriptProperties().getProperty('AVALIACAO_PLANILHA_ID'); if (id) url = 'https://docs.google.com/spreadsheets/d/' + id + '/edit'; } catch (e) {}
  return { planilha: url, eventos: avEventos_().map(function (e) { var o = {}; Object.keys(e).forEach(function (k) { o[k] = e[k]; }); o.respostas = cont[e.id] || 0; return o; }) };
}
function avListaTexto_(v, max, n) {
  var a = Array.isArray(v) ? v : String(v || '').split('\n');
  var out = [];
  a.forEach(function (t) { t = limpa_(t, n); if (t && out.indexOf(t) < 0) out.push(t); });
  return out.slice(0, max);
}
function avSlug_(t) {
  return String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
}
function avSalvarEvento_(x) {
  var nome = limpa_(x.nome, 160), inicio = limpa_(x.inicio, 10), fim = limpa_(x.fim, 10) || inicio;
  if (!nome || !/^\d{4}-\d{2}-\d{2}$/.test(inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(fim) || fim < inicio) return R_({ error: 'Informe o nome e as datas (fim igual ou depois do início).' }, 400);
  var sessoes = avNormSessoes_((Array.isArray(x.sessoes) ? x.sessoes : []).slice(0, 60)).filter(function (s) { return s.tema; });
  if (!sessoes.length) return R_({ error: 'Inclua pelo menos um tema na programação.' }, 400);
  if (sessoes.some(function (s) { return !/^\d{4}-\d{2}-\d{2}$/.test(s.dia) || s.dia < inicio || s.dia > fim; }))
    return R_({ error: 'Cada tema precisa de uma data dentro do período do evento.' }, 400);
  var id = limpa_(x.id, 80), antes = id ? kvGet_(AV_MOD, 'eventos/' + id) : null;
  if (id && !antes) return R_({ error: 'Evento não encontrado.' }, 404);
  if (!id) {
    id = avSlug_(nome + '-' + inicio.slice(0, 7)) || uuid_();
    var base = id, n = 2;
    while (kvGet_(AV_MOD, 'eventos/' + id)) id = base + '-' + (n++);
  }
  // Tema que já existia mantém o mesmo id (as respostas antigas continuam ligadas a ele).
  var usados = {};
  sessoes.forEach(function (s, i) {
    var velho = antes && (antes.sessoes || []).filter(function (o) { return o.dia === s.dia && o.tema === s.tema && !usados[o.id]; })[0];
    s.id = velho ? velho.id : null;
    if (s.id) usados[s.id] = 1;
  });
  var prox = 1;
  sessoes.forEach(function (s) {
    if (s.id) return;
    while (usados['s' + prox] || (antes && (antes.sessoes || []).some(function (o) { return o.id === 's' + prox; }))) prox++;
    s.id = 's' + prox; usados[s.id] = 1;
  });
  var ev = {
    id: id, nome: nome, tipo: limpa_(x.tipo, 80) || 'Alinhamento técnico', inicio: inicio, fim: fim, local: limpa_(x.local, 200),
    aberto: x.aberto !== false, sessoes: sessoes,
    logistica: avListaTexto_(x.logistica, 20, 120), antesDepois: avListaTexto_(x.antesDepois, 10, 120), perfis: avListaTexto_(x.perfis, 12, 60),
    criadoEm: antes && antes.criadoEm || agoraIso_(), atualizadoEm: agoraIso_()
  };
  if (!ev.perfis.length) ev.perfis = AV_PERFIS_PADRAO.slice();
  kvPut_(AV_MOD, 'eventos/' + id, ev);
  return R_(ev);
}

/* ---------- respostas ---------- */
function avNota_(v, min, max) {
  if (v === '' || v === null || v === undefined || v === 'na') return null;
  var n = Number(v);
  return Math.floor(n) === n && n >= min && n <= max ? n : undefined;
}
var AV_TEMPO = ['Curto', 'Adequado', 'Longo'];
function avEnviar_(x) {
  var ev = kvGet_(AV_MOD, 'eventos/' + limpa_(x.evento, 80));
  if (!ev || ev.deletedAt) return R_({ error: 'Avaliação não encontrada.' }, 404);
  if (!ev.aberto) return R_({ error: 'Esta avaliação já foi encerrada. Obrigado!' }, 400);
  var erro = function (t) { return R_({ error: t }, 400); };
  if (limpa_(x.nome, 120).length < 3) return erro('Informe o seu nome.');
  var perfil = limpa_(x.perfil, 60);
  if (ev.perfis.indexOf(perfil) < 0) return erro('Escolha a sua função.');
  var dias = (Array.isArray(x.dias) ? x.dias : []).filter(function (d, i, a) { return a.indexOf(d) === i && ev.sessoes.some(function (s) { return s.dia === d; }); });
  if (!dias.length) return erro('Marque os dias em que você participou.');
  var nps = avNota_(x.nps, 0, 10), sat = avNota_(x.satisfacao, 1, 5), obj = avNota_(x.objetivos, 1, 5);
  if (nps === null || nps === undefined) return erro('Dê a nota de 0 a 10 de recomendação.');
  if (sat === null || sat === undefined || obj === null || obj === undefined) return erro('Responda a satisfação geral e a clareza dos objetivos.');

  var ad = {};
  for (var i = 0; i < ev.antesDepois.length; i++) {
    var it = ev.antesDepois[i], par = (x.antesDepois || {})[it] || {};
    var a = avNota_(par.antes, 1, 5), d = avNota_(par.depois, 1, 5);
    if (!a || !d) return erro('Responda o antes e o depois de: ' + it + '.');
    ad[it] = { antes: a, depois: d };
  }
  var ses = {};
  for (var j = 0; j < ev.sessoes.length; j++) {
    var s = ev.sessoes[j], r = (x.sessoes || {})[s.id] || {};
    if (dias.indexOf(s.dia) < 0 || r.naoParticipei) { ses[s.id] = { naoParticipei: true }; continue; }
    var o = { conteudo: avNota_(r.conteudo, 1, 5), comentario: limpa_(r.comentario, 600) };
    if (!o.conteudo) return erro('Dê a nota de "' + s.tema + '" ou marque "Não participei".');
    if (s.tipo !== 'social') {
      o.aplicabilidade = avNota_(r.aplicabilidade, 1, 5);
      o.tempo = AV_TEMPO.indexOf(r.tempo) >= 0 ? r.tempo : '';
      if (s.quem) o.apresentador = avNota_(r.apresentador, 1, 5);
      if (o.aplicabilidade === undefined || (s.quem && o.apresentador === undefined)) return erro('Confira as notas de "' + s.tema + '".');
    }
    ses[s.id] = o;
  }
  var log = {};
  ev.logistica.forEach(function (it) { var n = avNota_((x.logistica || {})[it], 1, 5); log[it] = n === undefined ? null : n; });

  var maisUtil = ev.sessoes.some(function (s) { return s.id === x.maisUtil; }) ? x.maisUtil : '';
  var rec = {
    id: uuid_(), evento: ev.id, recebidoEm: agoraIso_(),
    nome: limpa_(x.nome, 120), perfil: perfil, dias: dias,
    nps: nps, satisfacao: sat, objetivos: obj,
    duracao: ['Curta demais', 'Adequada', 'Longa demais'].indexOf(x.duracao) >= 0 ? x.duracao : '',
    formato: ['Mais conteúdo técnico', 'Está equilibrado', 'Mais prática e dinâmicas'].indexOf(x.formato) >= 0 ? x.formato : '',
    antesDepois: ad, sessoes: ses, logistica: log, logisticaComentario: limpa_(x.logisticaComentario, 800),
    maisUtil: maisUtil,
    aplicar: limpa_(x.aplicar, 800), apoio: limpa_(x.apoio, 800), gostou: limpa_(x.gostou, 800),
    melhorar: limpa_(x.melhorar, 800), temas: limpa_(x.temas, 800), comentario: limpa_(x.comentario, 1200)
  };
  if (!rec.aplicar) return erro('Conte o que você vai aplicar no campo nos próximos 30 dias.');
  kvPut_(AV_MOD, 'respostas/' + ev.id + '/' + rec.id, rec);
  try { avEspelhar_(ev, rec); } catch (e) { console.error('espelho da avaliação: ' + (e && e.stack || e)); }
  return R_({ ok: true });
}
function avRespostas_(id) {
  return kvLista_(AV_MOD, 'respostas/' + id + '/').filter(function (r) { return !r.deletedAt; })
    .sort(function (a, b) { return String(a.recebidoEm).localeCompare(String(b.recebidoEm)); });
}
function avExcluirResposta_(x) {
  var k = 'respostas/' + limpa_(x.id, 80) + '/' + limpa_(x.rid, 80), r = kvGet_(AV_MOD, k);
  if (!r) return R_({ error: 'Resposta não encontrada.' }, 404);
  r.deletedAt = agoraIso_();
  kvPut_(AV_MOD, k, r);
  try { avMarcarExcluida_(r); } catch (e) {}
  return R_({ ok: true });
}

/* ---------- planilha de leitura: uma aba por evento ---------- */
function avPlanilha_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('AVALIACAO_PLANILHA_ID');
  if (id) return SpreadsheetApp.openById(id);
  var ss = SpreadsheetApp.create('Avaliação dos encontros técnicos — Alta Leite');
  p.setProperty('AVALIACAO_PLANILHA_ID', ss.getId());
  return ss;
}
function avDataBR_(iso) { var p = String(iso).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function avNomeAba_(ev) {
  var i = ev.inicio.split('-'), f = ev.fim.split('-');
  var data = ev.inicio === ev.fim ? i[2] + '.' + i[1] + '.' + i[0] : (i[1] === f[1] ? i[2] + '-' + f[2] + '.' + f[1] + '.' + f[0] : i[2] + '.' + i[1] + '-' + f[2] + '.' + f[1] + '.' + f[0]);
  return (data + ' ' + ev.nome.replace(/[\[\]\*\?\/\\:']/g, ' ')).replace(/\s+/g, ' ').slice(0, 90);
}
function avColunas_(ev, rec) {
  var c = [], v = function (nome, valor) { c.push([nome, valor === null || valor === undefined ? '' : valor]); };
  var nps = rec.nps;
  v('Recebido em', new Date(rec.recebidoEm)); v('ID', rec.id); v('Situação', rec.deletedAt ? 'excluída' : 'válida');
  v('Nome', rec.nome || 'Anônimo'); v('Função', rec.perfil); v('Dias', rec.dias.map(avDataBR_).join(', '));
  v('Recomendação (0-10)', nps); v('Grupo NPS', nps >= 9 ? 'Promotor' : nps >= 7 ? 'Neutro' : 'Detrator');
  v('Satisfação geral (1-5)', rec.satisfacao); v('Objetivos claros (1-5)', rec.objetivos);
  v('Duração do evento', rec.duracao); v('Para o próximo', rec.formato);
  ev.antesDepois.forEach(function (it) {
    var p = rec.antesDepois[it] || {};
    v('ANTES · ' + it, p.antes); v('DEPOIS · ' + it, p.depois);
  });
  ev.sessoes.forEach(function (s) {
    var r = rec.sessoes[s.id] || {}, rot = avDataBR_(s.dia).slice(0, 5) + ' · ' + s.tema;
    if (r.naoParticipei) { v(rot + ' · Conteúdo', 'não participou'); return; }
    v(rot + ' · Conteúdo', r.conteudo);
    if (s.tipo !== 'social') {
      if (s.quem) v(rot + ' · Apresentador (' + s.quem + ')', r.apresentador);
      v(rot + ' · Aplicabilidade no campo', r.aplicabilidade);
      v(rot + ' · Tempo', r.tempo);
    }
    v(rot + ' · Comentário', r.comentario);
  });
  ev.logistica.forEach(function (it) { var n = rec.logistica[it]; v('Logística · ' + it, n === null ? 'não se aplica' : n); });
  v('Logística · Comentário', rec.logisticaComentario);
  var mu = ev.sessoes.filter(function (s) { return s.id === rec.maisUtil; })[0];
  v('Tema mais útil', mu ? mu.tema : '');
  v('Vai aplicar em 30 dias', rec.aplicar); v('Apoio que precisa', rec.apoio); v('O que mais gostou', rec.gostou);
  v('O que melhorar', rec.melhorar); v('Sugestões de temas', rec.temas); v('Comentário livre', rec.comentario);
  return c;
}
function avEspelhar_(ev, rec) {
  var ss = avPlanilha_(), nome = avNomeAba_(ev), sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    var s1 = ss.getSheetByName('Sheet1') || ss.getSheetByName('Página1') || ss.getSheetByName('Planilha1');
    if (s1 && ss.getSheets().length > 1) ss.deleteSheet(s1);
  }
  var col = avColunas_(ev, rec);
  // Grava pelo NOME da coluna: se o evento ganhar um tema novo, a coluna nova vai para o fim.
  var cab = sh.getLastRow() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0] : [];
  col.forEach(function (p) { if (cab.indexOf(p[0]) < 0) cab.push(p[0]); });
  sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#153D88').setFontColor('#ffffff').setWrap(true);
  sh.setFrozenRows(1); sh.setFrozenColumns(1);
  var m = {}; col.forEach(function (p) { m[p[0]] = p[1]; });
  sh.appendRow(cab.map(function (n) { return m.hasOwnProperty(n) ? m[n] : ''; }));
}
function avMarcarExcluida_(rec) {
  var ev = kvGet_(AV_MOD, 'eventos/' + rec.evento), sh = avPlanilha_().getSheetByName(avNomeAba_(ev));
  if (!sh || sh.getLastRow() < 2) return;
  var cab = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0], ci = cab.indexOf('ID'), cs = cab.indexOf('Situação');
  var ids = sh.getRange(2, ci + 1, sh.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (ids[i][0] === rec.id) sh.getRange(i + 2, cs + 1).setValue('excluída');
}

/* ---------- rodar no editor ---------- */
// Rode UMA vez: cria o evento de 01 a 03/12/2026 e a planilha "Avaliação dos encontros técnicos". Mostra os links.
function configurarAvaliacao() {
  avGarantirSemente_();
  var ss = avPlanilha_();
  avEventos_().forEach(function (ev) { if (!ss.getSheetByName(avNomeAba_(ev))) ss.insertSheet(avNomeAba_(ev)); });
  var s1 = ss.getSheetByName('Sheet1') || ss.getSheetByName('Página1') || ss.getSheetByName('Planilha1');
  if (s1 && ss.getSheets().length > 1) ss.deleteSheet(s1);
  Logger.log('Planilha de resultados: ' + ss.getUrl());
  Logger.log('Eventos: ' + avEventos_().map(function (e) { return e.id; }).join(', '));
  Logger.log('Formulário: https://altaleite.github.io/leite-dashs/formularios/avaliacao.html?e=' + AV_SEMENTE.id);
}
