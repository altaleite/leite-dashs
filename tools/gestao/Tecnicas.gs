/**
 * AÇÕES TÉCNICAS 2027 — servidor do quadro da equipe técnica (Fael, 14/12/2026).
 * Substitui o Trello "Programas e Serviços Leite". Mesmo layout e lógica do "Ações e eventos 2027"
 * (módulo planejamento, no Gestao.gs), mas cada ação é dividida entre várias pessoas.
 *
 * Vai como um ARQUIVO NOVO ("Tecnicas") no mesmo Apps Script do login dos Dashs Leite.
 * Usa as funções do Código.gs (sessaoValida_, papel_, registrar_) e do Gestao.gs
 * (kvGet_, kvPut_, kvLista_, comTrava_, R_, limpa_, uuid_, agoraIso_, planListas_,
 * planResolvedor_, chaveNome_, planTokens_). O Gestao.gs encaminha o módulo 'tecnicas' para cá.
 *
 * Quem pode o quê (Fael, 14/12/2026, card "Cada um as suas, gestor tudo"):
 *  - Vê o quadro inteiro: Gestor, Coordenador(a), Gestor de pasta, Administrativo e Técnico.
 *    Distrital e Regional não veem.
 *  - Cria ação: todos que veem (quem cria entra como responsável, se não for gestor).
 *  - Edita a ação inteira: gestores, quem criou e os responsáveis da ação.
 *  - Responsável só de um item do plano de ação: muda status e observação daquele item.
 *  - Atualizações (como os comentários do Trello): qualquer um que vê.
 *  - Exclui: gestores e quem criou. Excluída fica guardada e pode ser restaurada.
 *  - Importar do Trello: só gestores.
 *  - Histórico: toda troca de status (ação ou item) grava quem e quando ("Iniciada por X em 15/01").
 *
 * Dados: aba "tecnicas" da planilha da Gestão do Leite, chave "acoes/<id>".
 */

var TEC_STATUS = ['A fazer', 'Em andamento', 'Aguardando comunicação', 'Aguardando compras', 'Validar', 'Concluída', 'Cancelada'];
var TEC_PRIORIDADE = ['Normal', 'Prioridade', 'Urgente'];
var TEC_ITEM_STATUS = ['A fazer', 'Em andamento', 'Concluído', 'Cancelado'];

function tecGestor_(u) { var p = papel_(u); return p === 'total' || p === 'pasta'; }
function tecPodeVer_(u) { var p = papel_(u); return p === 'total' || p === 'pasta' || p === 'adm' || p === 'tecnico'; }

// Nome da pessoa logada nas listas (Equipe Leite / distritais / outros). Ex.: "Rafael Azevedo"
// do login = "Rafael Alves de Azevedo" da Equipe Leite (primeiro e último nome iguais).
function tecEu_(u, listas) {
  var nome = String(u.nome || '').trim(), resolve = planResolvedor_(listas), r = resolve(nome);
  if (r) return r;
  var tk = planTokens_(nome);
  if (tk.length > 1) {
    var c = listas.equipe.filter(function (p) { var t = planTokens_(p.name); return t[0] === tk[0] && t[t.length - 1] === tk[tk.length - 1]; });
    if (c.length === 1) return c[0].name;
  }
  return nome;
}

function tecRota_(rota, met, x, pedido) {
  var u = sessaoValida_(pedido.email, pedido.token, pedido.expires);
  if (!u || !tecPodeVer_(u)) return R_({ error: 'O quadro de Ações técnicas é da equipe técnica do Leite. Entre no portal com o seu e-mail da equipe.' }, 401);
  var gestor = tecGestor_(u), listas = planListas_(), eu = tecEu_(u, listas);
  var ctx = { u: u, gestor: gestor, eu: eu, email: String(u.email).toLowerCase(), listas: listas };
  if (met !== 'GET') registrar_(u.email, 'gestão tecnicas: ' + met + ' ' + rota);

  if (rota === '/api/eu' && met === 'GET') return R_({ nome: eu, email: ctx.email, gestor: gestor });
  if (rota === '/api/pessoas' && met === 'GET') return R_(listas);
  if (rota === '/api/acoes' && met === 'GET') return R_(tecLista_(false, ctx));
  if (rota === '/api/acoes/excluidas' && met === 'GET') return R_(tecLista_(true, ctx).filter(function (a) { return a.deletedAt; }));
  if (rota === '/api/backup' && met === 'GET') {
    if (!gestor) return R_({ error: 'Só gestores baixam o backup.' }, 403);
    return R_(gestaoBackup_('tecnicas'));
  }
  if (met !== 'POST') return R_({ error: 'Não encontrado.' }, 404);
  if (rota === '/api/acoes') return comTrava_(function () { return tecSalvar_(x, ctx); });
  if (rota === '/api/acoes/item') return comTrava_(function () { return tecItem_(x, ctx); });
  if (rota === '/api/acoes/status') return comTrava_(function () { return tecMover_(x, ctx); });
  if (rota === '/api/acoes/atualizacao') return comTrava_(function () { return tecAtualizacao_(x, ctx); });
  if (rota === '/api/acoes/excluir' || rota === '/api/acoes/restaurar') return comTrava_(function () {
    var rec = kvGet_('tecnicas', 'acoes/' + limpa_(x.id, 80));
    if (!rec) return R_({ error: 'Ação não encontrada.' }, 404);
    if (!gestor && String(rec.createdBy || '') !== ctx.email) return R_({ error: 'Só gestores e quem criou a ação podem excluir ou restaurar.' }, 403);
    if (rota === '/api/acoes/excluir') { rec.deletedAt = rec.deletedAt || agoraIso_(); rec.deletedBy = ctx.email; } else { delete rec.deletedAt; delete rec.deletedBy; }
    kvPut_('tecnicas', 'acoes/' + rec.id, rec);
    return R_({ ok: true });
  });
  if (rota === '/api/importar') {
    if (!gestor) return R_({ error: 'Só gestores importam.' }, 403);
    return comTrava_(function () { return tecImportar_(x, ctx); });
  }
  return R_({ error: 'Não encontrado.' }, 404);
}

/* ---------- leitura (nomes antigos viram o nome oficial; marca o que cada um pode editar) ---------- */
function tecNomes_(nomes, resolve) {
  var out = [];
  (nomes || []).forEach(function (n) { var v = resolve(n) || String(n || '').trim(); if (v && out.indexOf(v) < 0) out.push(v); });
  return out;
}
function tecPode_(rec, ctx) {
  return ctx.gestor || String(rec.createdBy || '') === ctx.email || (rec.owners || []).indexOf(ctx.eu) >= 0;
}
function tecLista_(comExcluidas, ctx) {
  var resolve = planResolvedor_(ctx.listas);
  return kvLista_('tecnicas', 'acoes/').filter(function (r) { return comExcluidas || !r.deletedAt; }).map(function (r) {
    var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; });
    o.owners = tecNomes_(r.owners, resolve); o.envolvidos = tecNomes_(r.envolvidos, resolve);
    o.itens = (r.itens || []).map(function (a) { var b = {}; Object.keys(a).forEach(function (k) { b[k] = a[k]; }); b.resp = tecNomes_(a.resp, resolve); return b; });
    o.podeEditar = tecPode_(o, ctx);
    o.podeExcluir = ctx.gestor || String(r.createdBy || '') === ctx.email;
    delete o.createdBy; delete o.updatedBy; delete o.deletedBy;   // e-mails não vão para a tela
    return o;
  });
}

/* ---------- salvar ---------- */
function tecData_(d) { return !d || /^20\d{2}-\d{2}-\d{2}$/.test(d); }
function tecValidos_(listas) {
  var v = {};
  listas.equipe.forEach(function (p) { v[p.name] = 1; }); listas.distritais.forEach(function (d) { v[d] = 1; }); listas.outros.forEach(function (o) { v[o.name] = 1; });
  return v;
}
function tecLimpaNomes_(arr) {
  var out = []; (Array.isArray(arr) ? arr : []).forEach(function (n) { n = limpa_(n, 160); if (n && out.indexOf(n) < 0) out.push(n); }); return out;
}
function tecLimpaItens_(arr) {
  return (Array.isArray(arr) ? arr : []).slice(0, 120).map(function (a) {
    a = a || {};
    return { item: limpa_(a.item, 300), resp: tecLimpaNomes_(a.resp), prazo: limpa_(a.prazo, 10),
      status: TEC_ITEM_STATUS.indexOf(a.status) >= 0 ? a.status : 'A fazer', obs: limpa_(a.obs, 600) };
  }).filter(function (a) { return a.item || a.resp.length || a.prazo || a.obs; });
}
function tecLimpaLinks_(arr) {
  return (Array.isArray(arr) ? arr : []).slice(0, 30).map(function (l) {
    l = l || {}; var url = limpa_(l.url, 600);
    return { t: limpa_(l.t, 160) || url, url: url };
  }).filter(function (l) { return /^https?:\/\/\S+$/i.test(l.url); });
}
function tecSalvar_(x, ctx) {
  var id = limpa_(x.id, 80), antes = id ? kvGet_('tecnicas', 'acoes/' + id) : null;
  if (id && (!antes || antes.deletedAt)) return R_({ error: 'Ação não encontrada.' }, 404);
  if (antes && !tecPode_(antes, ctx)) return R_({ error: 'Você pode editar só as ações em que é responsável. Para mudar o seu item, use o plano de ação.' }, 403);
  var name = limpa_(x.name, 200), ini = limpa_(x.actualDate, 10), fim = limpa_(x.endDate, 10);
  if (!name) return R_({ error: 'Informe o nome da ação.' }, 400);
  if (TEC_STATUS.indexOf(x.status) < 0 || TEC_PRIORIDADE.indexOf(x.priority) < 0 || !tecData_(ini) || !tecData_(fim)) return R_({ error: 'Confira os campos preenchidos.' }, 400);
  if (fim && ini && fim < ini) return R_({ error: 'O prazo não pode ser antes da data de início.' }, 400);
  var owners = tecLimpaNomes_(x.owners), env = tecLimpaNomes_(x.envolvidos), itens = tecLimpaItens_(x.itens);
  if (!ctx.gestor && owners.indexOf(ctx.eu) < 0 && !(antes && String(antes.createdBy || '') === ctx.email)) owners.unshift(ctx.eu);
  if (!owners.length) return R_({ error: 'Escolha ao menos um responsável.' }, 400);
  if (itens.some(function (a) { return !a.item || !tecData_(a.prazo); })) return R_({ error: 'No plano de ação, todo item precisa de descrição (e a data no formato certo).' }, 400);
  var validos = tecValidos_(ctx.listas); validos[ctx.eu] = 1;
  var fora = owners.concat(env).concat([].concat.apply([], itens.map(function (a) { return a.resp; }))).filter(function (n) { return !validos[n]; });
  // nomes que já estavam salvos (ex.: vindos do Trello) continuam valendo
  if (antes) {
    var velhos = (antes.owners || []).concat(antes.envolvidos || []).concat([].concat.apply([], (antes.itens || []).map(function (a) { return a.resp || []; })));
    fora = fora.filter(function (n) { return velhos.indexOf(n) < 0; });
  }
  if (fora.length) return R_({ error: 'Escolha os nomes nas listas (Equipe Leite, Distritais ou Outros): ' + fora.join(', ') + '.' }, 400);
  var rec = antes || { id: uuid_(), createdBy: ctx.email, createdAt: agoraIso_(), updates: [], historico: [{ em: agoraIso_(), por: ctx.eu, para: 'Criada' }] };
  if (antes ? antes.status !== x.status : x.status !== 'A fazer') tecHist_(rec, ctx, x.status);
  tecHistItens_(rec, antes ? antes.itens || [] : [], itens, ctx);
  rec.name = name; rec.tipo = limpa_(x.tipo, 80) || 'Outro'; rec.produto = limpa_(x.produto, 80);
  rec.status = x.status; rec.priority = x.priority; rec.actualDate = ini; rec.endDate = fim;
  rec.owners = owners; rec.envolvidos = env; rec.itens = itens;
  rec.desc = limpa_(x.desc, 5000); rec.links = tecLimpaLinks_(x.links);
  rec.updatedAt = agoraIso_(); rec.updatedBy = ctx.email;
  kvPut_('tecnicas', 'acoes/' + rec.id, rec);
  return R_({ ok: true, id: rec.id });
}
// Quem é responsável só por um item: muda status e observação desse item.
function tecItem_(x, ctx) {
  var rec = kvGet_('tecnicas', 'acoes/' + limpa_(x.id, 80)), i = Number(x.i);
  if (!rec || rec.deletedAt) return R_({ error: 'Ação não encontrada.' }, 404);
  var it = (rec.itens || [])[i];
  if (!it || limpa_(x.item, 300) !== it.item) return R_({ error: 'O plano de ação mudou. Recarregue a tela e tente de novo.' }, 409);
  var resolve = planResolvedor_(ctx.listas);
  if (!tecPode_(rec, ctx) && tecNomes_(it.resp, resolve).indexOf(ctx.eu) < 0) return R_({ error: 'Este item não está no seu nome.' }, 403);
  if (TEC_ITEM_STATUS.indexOf(x.status) >= 0 && x.status !== it.status) { it.status = x.status; tecHist_(rec, ctx, x.status, it.item); }
  if (x.obs !== undefined) it.obs = limpa_(x.obs, 600);
  rec.updatedAt = agoraIso_(); rec.updatedBy = ctx.email;
  kvPut_('tecnicas', 'acoes/' + rec.id, rec);
  return R_({ ok: true });
}
/* Histórico de andamento (Fael, 14/12/2026: "saber se a pessoa iniciou ou não"):
 * cada troca de status da ação ou de um item fica gravada com quem e quando. */
function tecHist_(rec, ctx, para, item) {
  var h = { em: agoraIso_(), por: ctx.eu, para: para }; if (item) h.item = item;
  rec.historico = (rec.historico || []).concat([h]).slice(-80);
}
function tecHistItens_(rec, velhos, novos, ctx) {
  var st = {}; velhos.forEach(function (a) { st[a.item] = a.status; });
  novos.forEach(function (a) { if (st[a.item] !== undefined ? st[a.item] !== a.status : a.status !== 'A fazer') tecHist_(rec, ctx, a.status, a.item); });
}
// Mover no quadro (coluna = status).
function tecMover_(x, ctx) {
  var rec = kvGet_('tecnicas', 'acoes/' + limpa_(x.id, 80));
  if (!rec || rec.deletedAt) return R_({ error: 'Ação não encontrada.' }, 404);
  if (!tecPode_(rec, ctx)) return R_({ error: 'Só os responsáveis da ação (ou um gestor) mudam o status dela.' }, 403);
  if (TEC_STATUS.indexOf(x.status) < 0) return R_({ error: 'Status inválido.' }, 400);
  if (rec.status !== x.status) { rec.status = x.status; tecHist_(rec, ctx, x.status); rec.updatedAt = agoraIso_(); rec.updatedBy = ctx.email; kvPut_('tecnicas', 'acoes/' + rec.id, rec); }
  return R_({ ok: true });
}
function tecAtualizacao_(x, ctx) {
  var rec = kvGet_('tecnicas', 'acoes/' + limpa_(x.id, 80)), txt = limpa_(x.txt, 1500);
  if (!rec || rec.deletedAt) return R_({ error: 'Ação não encontrada.' }, 404);
  if (!txt) return R_({ error: 'Escreva a atualização.' }, 400);
  rec.updates = (rec.updates || []).concat([{ em: agoraIso_(), por: ctx.eu, txt: txt }]);
  while (rec.updates.length > 1 && JSON.stringify(rec).length > 45000) rec.updates.shift();   // limite da célula
  kvPut_('tecnicas', 'acoes/' + rec.id, rec);
  return R_({ ok: true, updates: rec.updates });
}

/* ---------- importação do Trello (só gestores; não duplica: usa o id do card) ---------- */
function tecImportar_(x, ctx) {
  var lista = Array.isArray(x.acoes) ? x.acoes : [], resolve = planResolvedor_(ctx.listas);
  var ja = {}; kvLista_('tecnicas', 'acoes/').forEach(function (r) { if (r.trello) ja[r.trello] = 1; });
  var novos = 0, pulados = 0, semNome = {};
  var mapa = function (arr) {
    var out = []; (arr || []).forEach(function (n) { var v = resolve(n); if (v) { if (out.indexOf(v) < 0) out.push(v); } else if (n) semNome[n] = 1; }); return out;
  };
  lista.slice(0, 400).forEach(function (a) {
    var tid = limpa_(a.trello, 40);
    if (!tid || ja[tid]) { pulados++; return; }
    var ini = limpa_(a.actualDate, 10), fim = limpa_(a.endDate, 10);
    if (!tecData_(ini)) ini = ''; if (!tecData_(fim)) fim = '';
    if (ini && fim && fim < ini) ini = '';
    var itens = tecLimpaItens_(a.itens).map(function (it) { it.resp = mapa(it.resp); if (!tecData_(it.prazo)) it.prazo = ''; if (!it.item) it.item = '(sem descrição)'; return it; });
    var rec = { id: uuid_(), trello: tid, name: limpa_(a.name, 200) || '(sem nome)', tipo: limpa_(a.tipo, 80) || 'Outro', produto: limpa_(a.produto, 80),
      status: TEC_STATUS.indexOf(a.status) >= 0 ? a.status : 'A fazer', priority: TEC_PRIORIDADE.indexOf(a.priority) >= 0 ? a.priority : 'Normal',
      actualDate: ini, endDate: fim, owners: mapa(a.owners), envolvidos: mapa(a.envolvidos), itens: itens,
      desc: limpa_(a.desc, 5000), links: tecLimpaLinks_(a.links), updates: (Array.isArray(a.updates) ? a.updates : []).slice(-40).map(function (c) {
        return { em: limpa_(c.em, 30), por: resolve(c.por) || limpa_(c.por, 160), txt: limpa_(c.txt, 1500) };
      }).filter(function (c) { return c.txt; }),
      createdBy: ctx.email, createdAt: agoraIso_(), updatedAt: agoraIso_(), updatedBy: ctx.email };
    rec.historico = [{ em: agoraIso_(), por: ctx.eu, para: 'Importada do Trello (' + rec.status + ')' }];
    while (rec.updates.length > 1 && JSON.stringify(rec).length > 45000) rec.updates.shift();
    kvPut_('tecnicas', 'acoes/' + rec.id, rec);
    ja[tid] = 1; novos++;
  });
  return R_({ ok: true, importadas: novos, puladas: pulados, nomesSemCadastro: Object.keys(semNome).sort() });
}
