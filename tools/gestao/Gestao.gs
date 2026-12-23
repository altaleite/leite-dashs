/**
 * GESTÃO DO LEITE — servidor das 4 ferramentas que vieram do GPT
 * (Equipe Leite, Planejamento 2027, Balanço 2026 e Viagem México 2027).
 * O módulo 'avaliacao' (avaliação dos encontros técnicos) fica no arquivo Avaliacao.gs.
 *
 * O doPost daqui também atende o botão "Salvar alteração" dos dashs (acao 'ajustes',
 * arquivo Ajustes.gs no mesmo projeto).
 *
 * Vai como um ARQUIVO NOVO ("Gestao") no mesmo Apps Script do login dos Dashs Leite
 * (planilha "Acessos Dashs Leite" > Extensões > Apps Script). Usa as funções de lá:
 * sessaoValida_, registrar_ e json_. Não mexe no Codigo.
 *
 * Quem pode o quê:
 *  - Gestor (perfil começando com "Gestor", "Gerente" ou "Coordenador", ativo = SIM): lê e edita tudo.
 *    Gestor de pasta: tudo, menos Balanço 2026 e Avaliação dos encontros técnicos (04/12/2026).
 *  - Qualquer pessoa: só ENVIA resposta nos 2 formulários públicos
 *    (Balanço 2026 e convite México 2027). Não lê nada.
 *  - Distrital (Fael, 02/12/2026): só LÊ a Equipe Leite (lista de pessoas e organograma).
 *    Não edita, não exclui, não troca foto, não baixa backup e não vê as outras ferramentas.
 *  - Técnico e Regional: nada.
 *
 * Dados: planilha própria "Alta Leite · Gestão (dados)", criada por configurarGestao(),
 * uma aba por ferramenta, colunas chave | valor (JSON) | atualizado.
 * O id dessa planilha fica na propriedade GESTAO_PLANILHA_ID.
 *
 * As telas mandam POST (text/plain) com
 *   { acao:'gestao', modulo, rota, metodo, corpo, email, token, expires }
 * e recebem { status, body }, igual às rotas /api/... do GPT.
 */

var GESTAO_MODULOS = ['central', 'planejamento', 'balanco', 'viagem'];

function doPost(e) {
  var x;
  try { x = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json_({ status: 400, body: { error: 'Pedido inválido.' } }); }
  try {
    // Login, chaves dos dashs e cadastro do Hub (acaoLogin_, no Código.gs): sessão no corpo, nunca no endereço (23/12/2026).
    if (x.action) return json_(acaoLogin_(x));
    if (x.acao === 'gestao') return json_(gestaoRotear_(x));
    // Botão "Salvar alteração" dos dashs (arquivo Ajustes.gs, no mesmo projeto; 04/12/2026).
    if (x.acao === 'ajustes') return json_(ajustesRotear_(x));
    // Alta Prime: permissão central (arquivo Prime.gs, no mesmo projeto; 14/12/2026).
    if (x.acao === 'prime') return json_(primeRota_(x));
    // Margem de Produtos Leite: lista de preços, parâmetros e planos de ação (tools/margem/Margem.gs, mesmo projeto).
    if (x.acao === 'margem' && typeof margemV10Route_ === 'function') return json_(margemV10Route_(x));
    return json_({ status: 404, body: { error: 'ação desconhecida' } });
  } catch (err) {
    console.error(err && err.stack || err);
    return json_({ status: 500, body: { error: 'Não foi possível concluir a operação. Tente novamente.' } });
  }
}

/* ---------- rotas ---------- */
function gestaoRotear_(x) {
  var mod = String(x.modulo || ''), rota = String(x.rota || '').split('?')[0], met = String(x.metodo || 'GET').toUpperCase();
  var corpo = x.corpo && typeof x.corpo === 'object' ? x.corpo : {};
  // Avaliação dos encontros técnicos (arquivo Avaliacao.gs, no mesmo projeto).
  if (mod === 'avaliacao') return avaliacaoRota_(rota, met, corpo, x);
  // Painel de acessos (arquivo Acessos.gs, no mesmo projeto; só Gestor e Coordenador(a), 08/12/2026).
  if (mod === 'acessos') return acessosRota_(rota, met, corpo, x);
  // Ações técnicas 2027 (arquivo Tecnicas.gs; equipe técnica inteira, Fael 14/12/2026).
  if (mod === 'tecnicas') return tecRota_(rota, met, corpo, x);
  if (GESTAO_MODULOS.indexOf(mod) < 0) return R_({ error: 'Módulo desconhecido.' }, 404);

  // Rotas públicas (só envio de resposta).
  if (mod === 'balanco' && rota === '/api/response' && met === 'POST') return comTrava_(function () { return balancoEnviar_(corpo); });
  if (mod === 'viagem' && rota === '/api/interest' && met === 'POST') return comTrava_(function () { return viagemEnviar_(corpo); });

  var u = sessaoValida_(x.email, x.token, x.expires);
  // Distrital: só a leitura da Equipe Leite.
  if (u && ehDistrital_(u) && mod === 'central' && rota === '/api/team' && met === 'GET') return R_(centralEquipe_());
  // Daqui para baixo, só gestor.
  if (!u || !ehGestor_(u)) return R_({ error: 'Acesso restrito à gestão. Entre no portal com um e-mail de gestor.' }, 401);
  // Gestor de pasta (Fael, 04/12/2026): tudo da gestão, menos o Balanço 2026.
  if (mod === 'balanco' && ehGestorPasta_(u)) return R_({ error: 'O Balanço 2026 é só da gerência e coordenação.' }, 403);
  if (met !== 'GET') registrar_(u.email, 'gestão ' + mod + ': ' + met + ' ' + rota);

  if (rota === '/api/backup' && met === 'GET') return R_(gestaoBackup_(mod));
  if (mod === 'central') return centralRota_(rota, met, corpo);
  if (mod === 'planejamento') return planRota_(rota, met, corpo);
  if (mod === 'balanco' && rota === '/api/admin/responses' && met === 'GET') return R_(balancoLista_());
  if (mod === 'viagem' && rota === '/api/admin/records') return met === 'GET' ? R_(viagemLista_()) : comTrava_(function () { return viagemAcompanhar_(corpo); });
  return R_({ error: 'Não encontrado.' }, 404);
}

function ehDistrital_(u) { return String(u.perfil || '').toLowerCase().indexOf('distrital') === 0; }
// Gestor, Gerente, Coordenador(a) e Gestor de pasta (papel_ fica no Código.gs).
function ehGestor_(u) { var p = papel_(u); return p === 'total' || p === 'pasta'; }
// Gestor de pasta não vê Balanço 2026 nem Avaliação dos encontros técnicos.
function ehGestorPasta_(u) { return papel_(u) === 'pasta'; }
function R_(body, status) { return { status: status || 200, body: body }; }
function comTrava_(fn) {
  var l = LockService.getScriptLock();
  l.waitLock(25000);
  try { return fn(); } finally { l.releaseLock(); }
}

/* ---------- armazenamento (uma aba por módulo: chave | valor | atualizado) ---------- */
var KV_CACHE_ = {};
function planilhaGestao_() {
  var id = PropertiesService.getScriptProperties().getProperty('GESTAO_PLANILHA_ID');
  if (!id) throw new Error('Rode configurarGestao() uma vez no editor.');
  return SpreadsheetApp.openById(id);
}
function abaKV_(mod) {
  var ss = planilhaGestao_(), sh = ss.getSheetByName(mod);
  if (!sh) { sh = ss.insertSheet(mod); sh.getRange(1, 1, 1, 3).setValues([['chave', 'valor', 'atualizado']]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function kvTodos_(mod) {
  if (KV_CACHE_[mod]) return KV_CACHE_[mod];
  var sh = abaKV_(mod), n = sh.getLastRow(), m = { linhas: {}, valores: {} };
  if (n > 1) sh.getRange(2, 1, n - 1, 2).getValues().forEach(function (r, i) {
    var k = String(r[0] || ''); if (!k) return;
    try { m.valores[k] = JSON.parse(r[1]); m.linhas[k] = i + 2; } catch (e) {}
  });
  KV_CACHE_[mod] = m;
  return m;
}
function kvGet_(mod, k) { var v = kvTodos_(mod).valores[k]; return v === undefined ? null : v; }
function kvLista_(mod, prefixo) {
  var v = kvTodos_(mod).valores;
  return Object.keys(v).filter(function (k) { return k.indexOf(prefixo) === 0; }).map(function (k) { return v[k]; });
}
function kvPut_(mod, k, valor) {
  var s = JSON.stringify(valor);
  if (s.length > 49000) throw new Error('registro grande demais: ' + k);
  var m = kvTodos_(mod), sh = abaKV_(mod), agora = new Date();
  if (m.linhas[k]) sh.getRange(m.linhas[k], 2, 1, 2).setValues([[s, agora]]);
  else { sh.appendRow([k, s, agora]); m.linhas[k] = sh.getLastRow(); }
  m.valores[k] = JSON.parse(s);
}

function gestaoBackup_(mod) {
  var v = kvTodos_(mod).valores, ks = Object.keys(v).sort();
  return { schemaVersion: 1, module: mod === 'viagem' ? 'eventos' : mod, exportedAt: new Date().toISOString(), initial: null,
    recordCount: ks.length, records: ks.map(function (k) { return { key: k, value: v[k] }; }) };
}

/* ---------- utilidades ---------- */
function limpa_(v, n) { return String(v === undefined || v === null ? '' : v).trim().slice(0, n); }
function porNome_(a, b) { return String(a.name).localeCompare(String(b.name), 'pt-BR'); }
function uuid_() { return Utilities.getUuid(); }
function agoraIso_() { return new Date().toISOString(); }
function sha256Hex_(t) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8)
    .map(function (b) { return ((b + 256) % 256).toString(16); }).map(function (h) { return h.length < 2 ? '0' + h : h; }).join('');
}

/* ================= Central / Equipe Leite ================= */
// Pessoas excluídas ficam guardadas (deletedAt) na planilha de dados, mas somem da tela.
function centralEquipe_() { return kvLista_('central', 'team/').filter(function (p) { return !p.deletedAt; }).sort(porNome_); }
function centralRota_(rota, met, x) {
  if (rota === '/api/team/delete' && met === 'POST') return comTrava_(function () {
    var members = centralEquipe_(), id = limpa_(x.id, 80);
    var p = members.filter(function (m) { return m.id === id; })[0];
    if (!p) return R_({ error: 'Profissional não encontrado.' }, 404);
    var lidera = members.filter(function (m) { return m.managerId === id; });
    if (lidera.length) return R_({ error: lidera.length + ' pessoa(s) respondem a ' + p.name + ' (' + lidera.map(function (m) { return m.name; }).join(', ') + '). Mude a liderança delas antes de excluir.' }, 400);
    var rec = {}; Object.keys(p).forEach(function (k) { rec[k] = p[k]; });
    rec.deletedAt = agoraIso_();
    kvPut_('central', 'team/' + id, rec);
    return R_({ ok: true });
  });
  // Foto: JPEG/PNG pequeno em base64, já reduzido pela tela (igual ao Hub). Vazio remove.
  if (rota === '/api/team/foto' && met === 'POST') return comTrava_(function () {
    var id = limpa_(x.id, 80), foto = String(x.foto || '');
    var p = centralEquipe_().filter(function (m) { return m.id === id; })[0];
    if (!p) return R_({ error: 'Profissional não encontrado.' }, 404);
    if (foto && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(foto) || foto.length > 45000)) return R_({ error: 'Foto inválida ou grande demais.' }, 400);
    var rec = {}; Object.keys(p).forEach(function (k) { rec[k] = p[k]; });
    if (foto) rec.foto = foto; else delete rec.foto;
    kvPut_('central', 'team/' + id, rec);
    return R_({ ok: true });
  });
  if (rota !== '/api/team') return R_({ error: 'Não encontrado.' }, 404);
  if (met === 'GET') return R_(centralEquipe_());
  return comTrava_(function () {
    var members = centralEquipe_(), id = limpa_(x.id, 80) || uuid_(), name = limpa_(x.name, 160), email = limpa_(x.email, 200),
      phone = limpa_(x.phone, 40), managerId = limpa_(x.managerId, 80);
    if (!name || (email && !/^\S+@\S+\.\S+$/.test(email)) || ['Ativo', 'Inativo'].indexOf(x.status) < 0) return R_({ error: 'Confira nome, e-mail e situação.' }, 400);
    if (x.id && !members.some(function (p) { return p.id === id; })) return R_({ error: 'Profissional não encontrado.' }, 404);
    if (email && members.some(function (p) { return p.id !== id && String(p.email || '').toLowerCase() === email.toLowerCase(); })) return R_({ error: 'Este e-mail já está cadastrado.' }, 400);
    if (managerId && !members.some(function (p) { return p.id === managerId; })) return R_({ error: 'Gestor não encontrado.' }, 400);
    var atual = managerId, vistos = {}; vistos[id] = 1;
    while (atual) {
      if (vistos[atual]) return R_({ error: 'A hierarquia não pode formar um ciclo.' }, 400);
      vistos[atual] = 1;
      var chefe = members.filter(function (p) { return p.id === atual; })[0];
      atual = chefe ? chefe.managerId || '' : '';
    }
    var rec = { id: id, name: name, email: email, phone: phone, role: limpa_(x.role, 160), area: limpa_(x.area, 160), city: limpa_(x.city, 160), managerId: managerId, status: x.status };
    var antes = members.filter(function (p) { return p.id === id; })[0];
    if (antes && antes.foto) rec.foto = antes.foto; // editar o cadastro não apaga a foto
    kvPut_('central', 'team/' + id, rec);
    return R_(rec);
  });
}

/* ================= Planejamento 2027 ================= */
var PLAN_STATUS = ['Proposto', 'Em avaliação', 'Aprovado', 'Adiado', 'Cancelado'];
var PLAN_CATEGORIAS = ['Evento / ação técnica', 'Interno', 'DMS', 'Viagem internacional', 'Online', 'Marketing e materiais', 'Outro'];
// Plano de ação de cada evento (Fael, 07/12/2026).
var PLAN_ACAO_STATUS = ['A fazer', 'Em andamento', 'Concluído', 'Cancelado'];
var PLAN_DMS_PADRAO = { cost: 40000, specialCount: 10, specialPrice: 1900, normalCount: 15, normalPrice: 2300, eventCount: 5 };

function chaveNome_(n) { return String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
function mesmoNome_(p, n) { var k = chaveNome_(n); return [p.name].concat(p.aliases || []).some(function (a) { return chaveNome_(a) === k; }); }
function separaDonos_(x) { return x.owners || String(x.owner || '').split('/'); }

function planPessoas_() {
  var salvo = kvGet_('planejamento', 'people');
  var roster = salvo && salvo.version === 2 ? salvo.rows.map(function (p) { return { name: p.name, aliases: (p.aliases || []).slice() }; }) : [];
  kvLista_('planejamento', 'events/').forEach(function (x) {
    separaDonos_(x).concat(x.convocados || []).forEach(function (n) {
      var nome = String(n).trim();
      if (nome && !roster.some(function (p) { return mesmoNome_(p, nome); })) roster.push({ name: nome, aliases: [] });
    });
  });
  return roster;
}
function canonico_(nomes, roster) {
  var out = [];
  (nomes || []).forEach(function (n) {
    var achou = roster.filter(function (p) { return mesmoNome_(p, n); })[0];
    var v = achou ? achou.name : String(n).trim();
    if (v && out.indexOf(v) < 0) out.push(v);
  });
  return out;
}
/* Quem pode ser responsável/convocado (Fael, 07/12/2026): só quem está na Equipe Leite,
 * os distritais (carteiras do login, Carteiras.gs) e a lista "Outros" (nome + departamento).
 * Nomes antigos do GPT ("Peixoto", "Hermano"...) são trocados pelo nome completo quando batem
 * com uma só pessoa; os que não batem com ninguém saem da tela. A planilha só muda quando
 * o evento é salvo de novo. */
function tituloNome_(n) {
  var minus = { de: 1, da: 1, do: 1, dos: 1, das: 1, e: 1 };
  return String(n || '').toLowerCase().split(/\s+/).filter(Boolean).map(function (w, i) {
    return i && minus[w] ? w : w.charAt(0).toUpperCase() + w.slice(1);
  }).join(' ');
}
function planListas_() {
  var equipe = centralEquipe_().filter(function (p) { return p.status !== 'Inativo'; }).map(function (p) { return { name: p.name, role: p.role || '' }; });
  var dist = [];
  try {
    if (typeof listasCarteira_ === 'function') dist = listasCarteira_().distrital
      .filter(function (k) { return k === k.toUpperCase() && /^[A-ZÀ-Ü'´ ]+$/.test(k) && k.trim().split(/\s+/).length >= 2; })
      .map(tituloNome_)
      .filter(function (n) { return !equipe.some(function (p) { return chaveNome_(p.name) === chaveNome_(n); }); });
  } catch (e) { dist = []; }
  // Distritais que não entram nas listas (Fael, 07/12/2026). Os nomes ficam só na planilha de dados
  // (chave "distritaisOcultos" da aba planejamento), nunca aqui no código.
  var ocultos = (kvGet_('planejamento', 'distritaisOcultos') || []).map(chaveNome_);
  dist = dist.filter(function (n) { return ocultos.indexOf(chaveNome_(n)) < 0; });
  var outros = (kvGet_('planejamento', 'outros') || []).filter(function (o) { return o && o.name; });
  return { equipe: equipe.sort(porNome_), distritais: dist.sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); }), outros: outros.sort(porNome_) };
}
function planTokens_(n) {
  var fora = { de: 1, da: 1, do: 1, dos: 1, das: 1, e: 1 };
  return chaveNome_(n).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(function (t) { return t && !fora[t]; });
}
// Devolve o nome oficial (Equipe, Distrital ou Outros) para um nome antigo, ou '' se não bater com ninguém.
function planResolvedor_(listas) {
  var roster = planPessoas_();
  var todos = listas.equipe.map(function (p) { return p.name; }).concat(listas.distritais, listas.outros.map(function (o) { return o.name; }));
  var cache = {};
  function tenta(n) {
    var k = chaveNome_(n); if (!k) return '';
    var exato = todos.filter(function (t) { return chaveNome_(t) === k; })[0];
    if (exato) return exato;
    var tk = planTokens_(n);
    if (tk.length > 1) {   // "Rayce Ferreira" = "Rayce Aparecida Ferreira"
      var c = todos.filter(function (t) { var tt = planTokens_(t); return tt[0] === tk[0] && tk.every(function (x) { return tt.indexOf(x) >= 0; }); });
      return c.length === 1 ? c[0] : '';
    }
    if (tk.length === 1 && tk[0].length >= 4) {   // apelido: "Peixoto", "Hermano", "Susi"
      var w = tk[0], c1 = todos.filter(function (t) { return planTokens_(t).some(function (x) { return x === w || x.indexOf(w) === 0; }); });
      return c1.length === 1 ? c1[0] : '';
    }
    return '';
  }
  return function (n) {
    n = String(n || '').trim(); if (!n) return '';
    if (cache[n] !== undefined) return cache[n];
    var r = tenta(n);
    if (!r) {   // tenta pelo nome padronizado do cadastro antigo (aliases do GPT)
      var p = roster.filter(function (q) { return mesmoNome_(q, n); })[0];
      if (p && p.name !== n) r = tenta(p.name);
    }
    return (cache[n] = r);
  };
}
function planNomes_(nomes, resolve) {
  var out = [];
  (nomes || []).forEach(function (n) { var v = resolve(n); if (v && out.indexOf(v) < 0) out.push(v); });
  return out;
}
function planEventos_(comExcluidos) {
  var resolve = planResolvedor_(planListas_());
  return kvLista_('planejamento', 'events/').filter(function (x) { return comExcluidos || !x.deletedAt; }).map(function (x) {
    var owners = planNomes_(separaDonos_(x), resolve), conv = planNomes_(x.convocados || [], resolve);
    var o = {}; Object.keys(x).forEach(function (k) { o[k] = x[k]; });
    o.owners = owners; o.convocados = conv; o.owner = owners.join(' / ');
    o.acoes = (x.acoes || []).map(function (a) {
      var b = {}; Object.keys(a).forEach(function (k) { b[k] = a[k]; }); b.resp = planNomes_(a.resp || [], resolve); return b;
    });
    return o;
  });
}
function numOpc_(v, inteiro) {
  if (v === '' || v === null || v === undefined) return null;
  var x = Number(v);
  return isFinite(x) && x >= 0 && (!inteiro || Math.floor(x) === x) ? x : NaN;
}
function planRota_(rota, met, x) {
  if (rota === '/api/events/deleted' && met === 'GET') return R_(planEventos_(true).filter(function (e) { return e.deletedAt; }));
  if ((rota === '/api/events/delete' || rota === '/api/events/restore') && met === 'POST') return comTrava_(function () {
    var id = limpa_(x.id, 80), rec = kvGet_('planejamento', 'events/' + id);
    if (!rec) return R_({ error: 'Evento não encontrado.' }, 404);
    var r = planEventos_(true).filter(function (e) { return e.id === id; })[0];
    if (rota === '/api/events/delete') r.deletedAt = r.deletedAt || agoraIso_(); else delete r.deletedAt;
    kvPut_('planejamento', 'events/' + id, r);
    return R_({ ok: true });
  });
  if (rota === '/api/events') {
    if (met === 'GET') return R_(planEventos_(false));
    return comTrava_(function () { return planSalvar_(x); });
  }
  if (rota === '/api/pessoas' && met === 'GET') return R_(planListas_());
  if (rota === '/api/pessoas/outros' && met === 'POST') return comTrava_(function () {
    var name = limpa_(x.name, 160), dept = limpa_(x.dept, 120), lista = kvGet_('planejamento', 'outros') || [];
    if (!name) return R_({ error: 'Informe o nome.' }, 400);
    var i = -1; lista.forEach(function (o, j) { if (chaveNome_(o.name) === chaveNome_(name)) i = j; });
    if (x.remover) { if (i >= 0) lista.splice(i, 1); }
    else {
      var l = planListas_();
      if (i < 0 && l.equipe.concat(l.distritais.map(function (d) { return { name: d }; })).some(function (p) { return chaveNome_(p.name) === chaveNome_(name); }))
        return R_({ error: name + ' já está na lista da Equipe Leite ou dos distritais.' }, 400);
      if (i >= 0) lista[i] = { name: name, dept: dept }; else lista.push({ name: name, dept: dept });
    }
    kvPut_('planejamento', 'outros', lista);
    return R_(planListas_());
  });
  // Lista de distritais escondidos do Planejamento: GET lê, POST { nomes: [...] } troca a lista inteira.
  if (rota === '/api/pessoas/distritais-ocultos') {
    if (met === 'GET') return R_(kvGet_('planejamento', 'distritaisOcultos') || []);
    return comTrava_(function () {
      var nomes = (Array.isArray(x.nomes) ? x.nomes : []).map(function (n) { return limpa_(n, 160); }).filter(Boolean);
      kvPut_('planejamento', 'distritaisOcultos', nomes);
      return R_(planListas_());
    });
  }
  if (rota === '/api/people') {
    if (met === 'GET') return R_(planPessoas_().sort(porNome_));
    return comTrava_(function () {
      var roster = planPessoas_(), name = limpa_(x.name, 160), oldName = limpa_(x.oldName, 160);
      if (!name) return R_({ error: 'Informe o nome.' }, 400);
      var existe = oldName ? roster.filter(function (p) { return p.name === oldName; })[0] : null;
      if (oldName && !existe) return R_({ error: 'Nome não encontrado.' }, 404);
      if (roster.some(function (p) { return p !== existe && mesmoNome_(p, name); })) return R_({ error: 'Este nome já está cadastrado.' }, 400);
      if (existe) {
        var al = (existe.aliases || []).concat([existe.name]);
        existe.aliases = al.filter(function (a, i) { return al.indexOf(a) === i; });
        existe.name = name;
      } else roster.push({ name: name, aliases: [] });
      kvPut_('planejamento', 'people', { version: 2, rows: roster });
      return R_({ ok: true });
    });
  }
  if (rota === '/api/dms') {
    if (met === 'GET') return R_(kvGet_('planejamento', 'dms') || PLAN_DMS_PADRAO);
    return comTrava_(function () {
      var v = {};
      for (var k in PLAN_DMS_PADRAO) {
        v[k] = numOpc_(x[k], /Count$/.test(k));
        if (v[k] === null || isNaN(v[k])) return R_({ error: 'Valor inválido.' }, 400);
      }
      kvPut_('planejamento', 'dms', v);
      return R_(v);
    });
  }
  return R_({ error: 'Não encontrado.' }, 404);
}
function planSalvar_(x) {
  var name = limpa_(x.name, 200), month = numOpc_(x.month, true), team = numOpc_(x.team, true), budget = numOpc_(x.budget), actualDate = limpa_(x.actualDate, 10),
    endDate = limpa_(x.endDate, 10), category = limpa_(x.category, 80) || 'Outro', dataOk = function (d) { return !d || /^20\d{2}-\d{2}-\d{2}$/.test(d); };
  if (!name || PLAN_STATUS.indexOf(x.status) < 0 || ['A definir', 'Alta', 'Média', 'Baixa'].indexOf(x.priority) < 0 ||
    [month, team, budget].some(function (n) { return typeof n === 'number' && isNaN(n); }) || (month !== null && (month < 1 || month > 12)) || !dataOk(actualDate) || !dataOk(endDate))
    return R_({ error: 'Confira os campos preenchidos.' }, 400);
  if (endDate && !actualDate) { actualDate = endDate; }
  if (endDate && endDate < actualDate) return R_({ error: 'A data de fim não pode ser antes da data de início.' }, 400);
  if (endDate === actualDate) endDate = '';
  var id = limpa_(x.id, 80) || uuid_();
  if (x.id && !planEventos_(false).some(function (e) { return e.id === id; })) return R_({ error: 'Proposta não encontrada.' }, 404);
  var listas = planListas_(), validos = {};
  listas.equipe.forEach(function (p) { validos[p.name] = 1; }); listas.distritais.forEach(function (d) { validos[d] = 1; }); listas.outros.forEach(function (o) { validos[o.name] = 1; });
  var nomes = function (v) { var out = []; (Array.isArray(v) ? v : []).forEach(function (n) { n = limpa_(n, 160); if (n && out.indexOf(n) < 0) out.push(n); }); return out; };
  var owners = nomes(x.owners), conv = nomes(x.convocados);
  var acoes = (Array.isArray(x.acoes) ? x.acoes : []).slice(0, 80).map(function (a) {
    a = a || {};
    return { item: limpa_(a.item, 300), resp: nomes(a.resp), prazo: limpa_(a.prazo, 10), status: PLAN_ACAO_STATUS.indexOf(a.status) >= 0 ? a.status : 'A fazer', obs: limpa_(a.obs, 600) };
  }).filter(function (a) { return a.item || a.resp.length || a.prazo || a.obs; });
  if (acoes.some(function (a) { return !a.item || !dataOk(a.prazo); })) return R_({ error: 'No plano de ação, todo item precisa de descrição (e a data no formato certo).' }, 400);
  var fora = owners.concat(conv).concat([].concat.apply([], acoes.map(function (a) { return a.resp; }))).filter(function (n) { return !validos[n]; });
  if (fora.length) return R_({ error: 'Escolha os nomes nas listas (Equipe Leite, Distritais ou Outros): ' + fora.join(', ') + '.' }, 400);
  var ev = { id: id, name: name, month: actualDate && actualDate.slice(0, 4) === '2027' ? Number(actualDate.slice(5, 7)) : month, team: team, budget: budget, actualDate: actualDate, endDate: endDate,
    place: limpa_(x.place, 180), category: category, audience: limpa_(x.audience, 200), bu: limpa_(x.bu, 120), owner: owners.join(' / '), owners: owners,
    convocados: conv, acoes: acoes, status: x.status, priority: x.priority, notes: limpa_(x.notes, 3000), updatedAt: agoraIso_() };
  kvPut_('planejamento', 'events/' + id, ev);
  return R_(ev);
}

/* ================= Balanço 2026 ================= */
var BAL_CAMPOS = [['strengths', 'Forças'], ['weaknesses', 'Fraquezas'], ['opportunities', 'Oportunidades'], ['threats', 'Ameaças'],
  ['stop', 'Parar de fazer'], ['continue', 'Continuar fazendo'], ['words', 'Duas palavras'], ['ideas', 'Novas sugestões']];
function balancoLista_() { return kvLista_('balanco', 'responses/').sort(porNome_); }
function balancoEnviar_(x) {
  var name = limpa_(x.name, 160), priority = limpa_(x.priority, 240), score = Number(x.score);
  if (!name || !priority || x.score === '' || x.score === null || x.score === undefined || Math.floor(score) !== score || score < 0 || score > 10)
    return R_({ error: 'Preencha todos os campos e selecione uma nota.' }, 400);
  var valores = {};
  for (var i = 0; i < BAL_CAMPOS.length; i++) {
    var f = BAL_CAMPOS[i][0], n = f === 'words' ? 45 : 240, par = [limpa_(x[f + '1'], n), limpa_(x[f + '2'], n)];
    if (!par[0] || !par[1]) return R_({ error: 'Preencha os dois pontos de ' + BAL_CAMPOS[i][1] + '.' }, 400);
    valores[f] = par;
  }
  var id = sha256Hex_(name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim());
  var antigo = kvGet_('balanco', 'responses/' + id), agora = agoraIso_();
  var rec = { id: id, name: name };
  BAL_CAMPOS.forEach(function (c) { rec[c[0]] = valores[c[0]]; });
  rec.priority = priority; rec.score = score; rec.createdAt = antigo && antigo.createdAt || agora; rec.updatedAt = agora;
  kvPut_('balanco', 'responses/' + id, rec);
  return R_({ ok: true });
}

/* ================= Viagem México 2027 ================= */
var VG_EVENTO = 'mexico-2027', VG_PREFIXO = 'records/mexico-2027/';
var VG_PERFIS = ['Produtor de leite', 'Consultor', 'Parceiro', 'Outro'];
var VG_INTENCAO = ['Muito interessado', 'Tenho interesse, dependendo das condições', 'Quero receber mais informações', 'Não tenho disponibilidade no momento'];
var VG_STATUS = ['Novo', 'Em contato', 'Aguardando definição', 'Confirmado', 'Não participará', 'Desistiu'];
var VG_TEMAS = ['Genética e reprodução', 'Nutrição e alimentação', 'Cria e recria', 'Instalações e bem-estar', 'Tecnologia e gestão', 'Eficiência e escala produtiva'];
var VG_DECISAO = ['Investimento total', 'Datas e duração da viagem', 'Programação técnica', 'Logística e deslocamento', 'Disponibilidade pessoal ou profissional', 'Nenhum fator específico'];
// Data da viagem mudou para a semana de 19/04/2027 (Fael, 07/12/2026). Quem respondeu "em março" conta como disponível.
var VG_DISPONIB = ['Tenho disponibilidade na semana de 19/04', 'Depende das datas exatas', 'Ainda não sei', 'Não tenho disponibilidade'];
var VG_DISPONIB_ANTIGA = { 'Tenho disponibilidade em março': 'Tenho disponibilidade na semana de 19/04' };
var VG_UF = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO', 'Exterior'];
var VG_GRUPO = ['Somente eu', 'Eu e mais 1 pessoa', 'Eu e mais 2 pessoas', 'Eu e mais 3 ou mais pessoas', 'Ainda não sei'];
var VG_VINCULO = ['Familiar', 'Sócio(a)', 'Colaborador(a)', 'Consultor(a)', 'Parceiro(a)', 'Outro'];

function digitos_(v) { return limpa_(v, 30).replace(/\D/g, ''); }
function vgEhResposta_(r) { return r.source === 'form' || (r.history || []).some(function (h) { return String(h.note || '').indexOf('Manifestação pelo convite.') === 0; }); }
function vgNormaliza_(r) {
  var legado = { 'Interessado': 'Novo', 'Recusado': 'Não participará', 'Convidado': 'Em contato', 'Prospectado': 'Novo' };
  var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; });
  o.status = legado[r.status] || r.status || 'Novo';
  if (VG_DISPONIB_ANTIGA[o.availability]) o.availability = VG_DISPONIB_ANTIGA[o.availability];
  return o;
}
function vgInteiro_(v, max, obrig) {
  if (v === undefined || v === null || v === '') return obrig ? null : undefined;
  var n = Number(v); return Math.floor(n) === n && n >= 0 && n <= max ? n : null;
}
function vgData_(r) { return String(r.submittedAt || (r.history && r.history[0] && r.history[0].date) || ''); }
function viagemLista_() {
  return kvLista_('viagem', VG_PREFIXO).filter(vgEhResposta_).map(vgNormaliza_).sort(function (a, b) { return vgData_(b).localeCompare(vgData_(a)); });
}
function viagemEnviar_(x) {
  var name = limpa_(x.name, 160), company = limpa_(x.company, 160), phone = limpa_(x.phone, 30), email = limpa_(x.email, 200).toLowerCase(), city = limpa_(x.city, 120),
    state = limpa_(x.state, 20), inviter = limpa_(x.inviter, 120), profile = limpa_(x.profile, 200), intent = limpa_(x.intent, 200), availability = limpa_(x.availability, 200);
  var nd = digitos_(phone).length;
  if (!x.consent || x.eventId !== VG_EVENTO || !name || !company || nd < 10 || nd > 15 || !/^\S+@\S+\.\S+$/.test(email) || !city || VG_UF.indexOf(state) < 0 || !inviter ||
    VG_PERFIS.indexOf(profile) < 0 || VG_INTENCAO.indexOf(intent) < 0 || VG_DISPONIB.indexOf(VG_DISPONIB_ANTIGA[availability] || availability) < 0)
    return R_({ error: 'Confira os campos obrigatórios e seus dados de contato.' }, 400);
  if (VG_DECISAO.indexOf(x.decision) < 0) return R_({ error: 'Informe o principal fator que influencia sua decisão.' }, 400);
  if (VG_GRUPO.indexOf(x.travelParty) < 0) return R_({ error: 'Informe se pretende viajar com acompanhantes.' }, 400);
  var esperado = x.travelParty === 'Eu e mais 1 pessoa' ? 1 : x.travelParty === 'Eu e mais 2 pessoas' ? 2 : x.travelParty === 'Eu e mais 3 ou mais pessoas' ? 3 : 0;
  var comp = Array.isArray(x.companions) ? x.companions.map(function (c) { c = c || {}; return { name: limpa_(c.name, 160), relationship: limpa_(c.relationship, 60), company: limpa_(c.company, 160) }; }) : [];
  var flex = x.travelParty === 'Eu e mais 3 ou mais pessoas';
  if ((flex ? (comp.length < 3 || comp.length > 20) : comp.length !== esperado) || comp.some(function (c) { return !c.name || VG_VINCULO.indexOf(c.relationship) < 0; }))
    return R_({ error: 'Preencha o nome e o vínculo de cada acompanhante.' }, 400);
  var topics = [];
  (Array.isArray(x.topics) ? x.topics : []).forEach(function (t) { if (VG_TEMAS.indexOf(t) >= 0 && topics.indexOf(t) < 0) topics.push(t); });
  if (topics.length > 3) return R_({ error: 'Selecione até três temas.' }, 400);
  var lactating, farmsAssisted, cowsAssisted, role;
  if (profile === 'Produtor de leite') { lactating = vgInteiro_(x.lactating, 1000000, true); if (lactating === null) return R_({ error: 'Informe a quantidade aproximada de vacas em lactação.' }, 400); }
  else if (profile === 'Consultor') {
    farmsAssisted = vgInteiro_(x.farmsAssisted, 100000, true); cowsAssisted = vgInteiro_(x.cowsAssisted, 10000000, false);
    if (farmsAssisted === null || cowsAssisted === null) return R_({ error: 'Informe a quantidade de fazendas assistidas.' }, 400);
  } else { role = limpa_(x.role, 120); if (!role) return R_({ error: 'Informe seu cargo ou área de atuação.' }, 400); }
  var existente = kvLista_('viagem', VG_PREFIXO).filter(function (r) { return String(r.email || '').toLowerCase() === email || digitos_(r.phone) === digitos_(phone); })[0];
  var ts = agoraIso_(), id = existente && existente.id || uuid_();
  var status = existente && vgEhResposta_(existente) ? vgNormaliza_(existente).status : 'Novo';
  var rec = {}; if (existente) Object.keys(existente).forEach(function (k) { rec[k] = existente[k]; });
  var novo = { id: id, eventId: VG_EVENTO, source: 'form', name: name, company: company, phone: phone, email: email, city: city, state: state, inviter: inviter, profile: profile,
    lactating: lactating, farmsAssisted: farmsAssisted, cowsAssisted: cowsAssisted, role: role, intent: intent, availability: VG_DISPONIB_ANTIGA[availability] || availability, topics: topics, decision: x.decision,
    travelParty: x.travelParty, companions: comp, passport: limpa_(x.passport, 120), notes: limpa_(x.notes, 700), consent: true,
    submittedAt: existente && existente.submittedAt || ts, updatedAt: ts, status: status, followup: existente && existente.followup || '' };
  Object.keys(novo).forEach(function (k) { if (novo[k] === undefined) delete rec[k]; else rec[k] = novo[k]; });
  rec.history = ((existente && existente.history) || []).concat([{ date: ts, status: status, note: 'Manifestação pelo convite. ' + (existente ? 'Resposta atualizada.' : 'Resposta recebida.') }]);
  kvPut_('viagem', VG_PREFIXO + id, rec);
  return R_({ ok: true });
}
function viagemAcompanhar_(x) {
  if (VG_STATUS.indexOf(x.status) < 0 || !x.id) return R_({ error: 'Dados de acompanhamento inválidos.' }, 400);
  var antes = kvGet_('viagem', VG_PREFIXO + limpa_(x.id, 60));
  if (!antes || !vgEhResposta_(antes)) return R_({ error: 'Resposta não encontrada.' }, 404);
  var owner = limpa_(x.owner, 120), followup = limpa_(x.followup, 10), canal = limpa_(x.contactChannel, 40), nota = limpa_(x.note, 1000);
  if (followup && !/^\d{4}-\d{2}-\d{2}$/.test(followup)) return R_({ error: 'Data inválida.' }, 400);
  var rec = {}; Object.keys(antes).forEach(function (k) { rec[k] = antes[k]; });
  rec.status = x.status; rec.owner = owner; rec.followup = followup; rec.contactChannel = canal; rec.updatedAt = agoraIso_(); rec.history = (antes.history || []).slice();
  var velho = vgNormaliza_(antes);
  if (nota || velho.status !== x.status || velho.owner !== owner || velho.followup !== followup || velho.contactChannel !== canal)
    rec.history.push({ date: rec.updatedAt, status: rec.status, owner: owner, note: nota || 'Acompanhamento atualizado.' });
  kvPut_('viagem', VG_PREFIXO + rec.id, rec);
  return R_(rec);
}

/* ================= rodar no editor ================= */
// 1) Rode UMA vez: cria a planilha de dados (só no seu Drive) e autoriza.
function configurarGestao() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('GESTAO_PLANILHA_ID');
  if (!id) {
    var ss = SpreadsheetApp.create('Alta Leite · Gestão (dados) — não compartilhar');
    id = ss.getId(); p.setProperty('GESTAO_PLANILHA_ID', id);
  }
  GESTAO_MODULOS.forEach(abaKV_);
  var s1 = planilhaGestao_().getSheetByName('Sheet1') || planilhaGestao_().getSheetByName('Página1');
  if (s1 && planilhaGestao_().getSheets().length > 1) planilhaGestao_().deleteSheet(s1);
  Logger.log('Planilha de dados: ' + planilhaGestao_().getUrl());
  conferirGestao();
}
// 2) Mostra os totais (para conferir depois da importação).
function conferirGestao() {
  KV_CACHE_ = {};
  var ev = kvLista_('planejamento', 'events/'), del = ev.filter(function (e) { return e.deletedAt; }).length;
  var eq = kvLista_('central', 'team/');
  Logger.log('Equipe: ' + eq.filter(function (p) { return !p.deletedAt; }).length + ' profissionais (' + eq.filter(function (p) { return p.deletedAt; }).length + ' excluídos)');
  Logger.log('Planejamento: ' + ev.length + ' propostas (' + (ev.length - del) + ' ativas, ' + del + ' excluídas)');
  Logger.log('Balanço 2026: ' + kvLista_('balanco', 'responses/').length + ' respostas');
  Logger.log('Viagem México: ' + kvLista_('viagem', VG_PREFIXO).length + ' respostas');
}
// Usada pelo arquivo de importação (enviado à parte, fora do GitHub).
function gestaoImportar_(dados) {
  return comTrava_(function () {
    KV_CACHE_ = {};
    Object.keys(dados).forEach(function (mod) {
      if (GESTAO_MODULOS.indexOf(mod) < 0) throw new Error('módulo ' + mod);
      var sh = abaKV_(mod), m = kvTodos_(mod), novas = [];
      dados[mod].forEach(function (par) {
        var s = JSON.stringify(par[1]);
        if (m.linhas[par[0]]) sh.getRange(m.linhas[par[0]], 2, 1, 2).setValues([[s, new Date()]]);
        else novas.push([par[0], s, new Date()]);
      });
      if (novas.length) sh.getRange(sh.getLastRow() + 1, 1, novas.length, 3).setValues(novas);
    });
    KV_CACHE_ = {};
    conferirGestao();
  });
}
