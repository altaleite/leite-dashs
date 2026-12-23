/**
 * DASHS LEITE ALTA — servidor de login e liberação (Google Apps Script)
 *
 * Fica "dentro" da planilha "Acessos Dashs Leite" (Extensões > Apps Script).
 * Aba "Acessos", linha 1 = cabeçalho, uma pessoa por linha:
 *   A: email | B: nome | C: perfil | D: dashs | E: ativo | F: carteira
 *   C: Gestor  -> vê tudo.
 *      Técnico -> sem Painel; CRIA, Integra e Cashback com TODOS os clientes (Fael, 21/12/2026).
 *                 Não vê Colostro, AltaLYTE, Mercado Neonatos nem Market Share.
 *      Distrital -> sem Painel; CRIA, Integra, Cashback, Colostro e AltaLYTE só os clientes
 *                 dele (F); Mercado Neonatos e Market Share completos (mercado por estado).
 *      Regional  -> sem Painel; CRIA, Integra, Cashback, Colostro e AltaLYTE só a carteira da
 *                 regional (F), ex.: RS TAPEJARA. Não vê Neonatos nem Market Share.
 *      (regra do Fael, 02/12/2026; Painel, Colostro, AltaLYTE, Neonatos e Share abrem só de leitura)
 *   Funções novas (Fael, 04/12/2026):
 *      Coordenador(a)  -> igual ao Gestor: tudo.
 *      Gestor de pasta -> dashs iguais ao Gestor; na Gestão do Leite não vê Balanço 2026 nem
 *                         Avaliação dos encontros técnicos (Gestao.gs e Avaliacao.gs barram).
 *      Administrativo  -> o mesmo do Técnico (CRIA e Integra só a carteira, se tiver; Cashback
 *                         completo) e mais Painel Executivo e Market Share.
 *                         Sem Colostro, AltaLYTE, Neonatos e Inteligência. Sem Gestão do Leite.
 *   Inteligência de Mercado (Fael, 06/12/2026): só Gestor, Gestor de pasta e Coordenador(a).
 *   D: "todos" ou a lista separada por vírgula: painel, cria, integra, cashback, colostro,
 *      altalyte, neonatos, share (restringe ainda mais; nunca libera além do perfil).
 *   E: SIM libera; qualquer outra coisa bloqueia na hora (mesmo quem já entrou).
 *   F: carteira: nome do técnico ou do distrital (lista suspensa). Gestor deixa vazio.
 *   As listas suspensas são criadas pela função configurarPlanilha (rodar uma vez).
 *
 * Alta CRIA Hub (cadastro dos clientes): o dash CRIA busca a lista ao vivo pela ação hub_cria,
 * que lê a aba Clientes da planilha do Hub (HUB_PLANILHA_ID) e entrega só a carteira da pessoa.
 * Depois de colar este arquivo, rode autorizarHub uma vez (botão Executar) para liberar a leitura.
 *
 * Propriedades do script (Configurações do projeto > Propriedades do script):
 *   DASH_KEYS_<dash> = chaves de cada dash (gravadas pela função configurarChaves, enviada à parte)
 *   SEGREDO   = gerado sozinho na primeira execução (não mexer)
 *
 * Implantar: Implantar > Nova implantação > App da Web
 *   Executar como: Eu  |  Quem pode acessar: Qualquer pessoa
 * A URL /exec gerada vai no auth.js (APPS_SCRIPT_URL).
 */

var DIAS_SESSAO = 7;          // depois disso, pede código de novo
var MIN_CODIGO = 10;          // validade do código enviado por e-mail
var MAX_TENTATIVAS = 5;       // erros de código antes de bloquear por 15 min

// Rode esta função uma vez no editor (botão Executar) para autorizar o e-mail e a planilha.
function autorizar() { abaAcessos_(); MailApp.getRemainingDailyQuota(); }

// Sessão e código de acesso só por POST (Fael, 23/12/2026): no endereço (GET) eles podem ficar em registro de
// rede e em histórico. O doPost fica no Gestao.gs e chama acaoLogin_ quando o corpo traz "action".
// Por GET sobra só a saude. Até GET_SESSAO_ATE o GET antigo ainda responde, para quem está com página aberta.
var GET_SESSAO_ATE = new Date('2026-12-26T00:00:00-03:00').getTime();

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.conferencia) return conferenciaResposta_();   // Conferencia.gs: o código daqui é o do GitHub?
  // Texto puro de propósito: a página antiga não entende a resposta e usa a validade local, sem derrubar a sessão.
  if (p.action && p.action !== 'saude' && Date.now() > GET_SESSAO_ATE) return ContentService.createTextOutput('Atualize a página.');
  return json_(acaoLogin_(p));
}

// Todas as ações do login, com os dados já lidos (do corpo do POST). Devolve o objeto da resposta.
function acaoLogin_(p) {
  try {
    switch (p.action) {
      case 'request_code': return pedirCodigo_(p.email);
      case 'verify_code':  return conferirCodigo_(p.email, p.code);
      case 'verify':       return { ok: !!sessaoValida_(p.email, p.token, p.expires) };
      case 'dash_keys':    return chavesDashs_(p.email, p.token, p.expires);
      case 'hub_cria':     return hubCriaDash_(p.email, p.token, p.expires);
      case 'hub_integra':  return hubIntegraDash_(p.email, p.token, p.expires);   // 17/12/2026
      case 'uso':          return registrarUso_(p.email, p.token, p.expires, p.d);   // Acessos.gs (08/12/2026)
      case 'saude':        return saude_();   // 22/12/2026: conferência das configurações (sem valores)
      case 'trocar_chaves': return trocaChaves_(p.pedido, p.prova);   // TrocaChaves.gs (23/12/2026)
      case 'hub_tecnicos': return hubTecnicos_(p.ts, p.prova);   // HubTecnicos.gs (23/12/2026)
      default:             return { ok: false, error: 'ação desconhecida' };
    }
  } catch (err) {
    console.error(err && err.stack || err);
    return { ok: false, error: 'erro no servidor' };
  }
}

/* ---------- planilha ---------- */
function pessoa_(email) {
  email = norm_(email);
  if (!email) return null;
  var linhas = abaAcessos_().getDataRange().getValues();
  for (var i = 1; i < linhas.length; i++) {
    var r = linhas[i];
    if (norm_(r[0]) === email) {
      return {
        email: email,
        nome: String(r[1] || ''),
        perfil: String(r[2] || ''),
        dashs: String(r[3] || '').toLowerCase().replace(/\s/g, ''),
        ativo: String(r[4] || '').trim().toUpperCase() === 'SIM',
        carteira: String(r[5] || '').trim()
      };
    }
  }
  return null;
}

/* ---------- login por código ---------- */
function pedirCodigo_(email) {
  var u = pessoa_(email);
  // Mesma resposta para e-mail não cadastrado: não revela quem está na lista.
  if (!u || !u.ativo) return { ok: false, error: 'E-mail sem acesso. Fale com o Rafael.' };
  var cache = CacheService.getScriptCache();
  if (cache.get('bloq:' + u.email)) return { ok: false, error: 'Muitas tentativas. Aguarde 15 minutos.' };
  var codigo = String(Math.floor(100000 + Math.random() * 900000));
  cache.put('cod:' + u.email, codigo, MIN_CODIGO * 60);
  cache.remove('tent:' + u.email);
  enviarEmailAlta_({ // EmailAlta.gs: moldura com a logo
    to: u.email,
    titulo: 'Seu código de acesso',
    corpo: '<p style="margin:0 0 6px">Seu código para entrar nos Dashs Leite:</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px;margin:0 0 12px">' + codigo + '</p><p style="margin:0">Vale por ' + MIN_CODIGO + ' minutos. Se não foi você, ignore este e-mail.</p>',
    subject: 'Código de acesso · Dashs Leite Alta',
    body: 'Seu código: ' + codigo + '\n\nVale por ' + MIN_CODIGO + ' minutos. Se não foi você, ignore este e-mail.'
  });
  return { ok: true };
}

function conferirCodigo_(email, codigo) {
  var u = pessoa_(email);
  if (!u || !u.ativo) return { ok: false, error: 'E-mail sem acesso.' };
  var cache = CacheService.getScriptCache();
  if (cache.get('bloq:' + u.email)) return { ok: false, error: 'Muitas tentativas. Aguarde 15 minutos.' };
  var certo = cache.get('cod:' + u.email);
  if (!certo || String(codigo).trim() !== certo) {
    var t = Number(cache.get('tent:' + u.email) || 0) + 1;
    cache.put('tent:' + u.email, String(t), 900);
    if (t >= MAX_TENTATIVAS) { cache.put('bloq:' + u.email, '1', 900); cache.remove('cod:' + u.email); }
    return { ok: false, error: 'Código incorreto ou vencido.' };
  }
  cache.remove('cod:' + u.email);
  var expires = Date.now() + DIAS_SESSAO * 864e5;
  registrar_(u.email, 'login');
  return { ok: true, email: u.email, token: assinar_(u.email, expires), expires: expires };
}

/* ---------- sessão ---------- */
function sessaoValida_(email, token, expires) {
  var u = pessoa_(email);
  if (!u || !u.ativo) return null;
  if (!(Number(expires) > Date.now())) return null;
  if (String(token) !== assinar_(u.email, Number(expires))) return null;
  return u;
}

// Função de cada pessoa a partir da coluna perfil (C). A ordem importa:
// "Gestor de pasta" começa com "gestor", então é conferido antes.
function papel_(u) {
  var p = String(u.perfil || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/^gestor(a)?\s+de\s+pasta/.test(p)) return 'pasta';
  if (p.indexOf('gestor') === 0 || p.indexOf('gerente') === 0 || p.indexOf('coorden') === 0) return 'total';
  if (p.indexOf('administra') === 0 || p.indexOf('supervis') === 0) return 'adm';
  if (p.indexOf('distrital') === 0) return 'distrital';
  if (p.indexOf('regional') === 0) return 'regional';
  if (p.indexOf('t') === 0) return 'tecnico';
  return '';
}

// Qual versão de cada dash a pessoa recebe (null = não recebe).
var SO_MERCADO = { neonatos: 1, share: 1 };          // mercado por estado, sem nome de cliente
var EXTRA_ADM = { painel: 1, share: 1 };   // Administrativo (Fael, 04/12/2026; sem Inteligência desde 06/12)
function escopo_(u, dash) {
  // Margem de Produtos Leite (tools/margem/Margem.gs): Gestor, Gestor de pasta e Coordenador(a), com MARGEM_ATIVA=SIM.
  if (dash == 'margem') return typeof margemV10Pode_ === 'function' && margemV10Pode_(u) ? 'todos' : null;
  var papel = papel_(u);
  if (papel === 'total' || papel === 'pasta') return 'todos';
  if (papel === 'tecnico' || papel === 'adm') {
    if (papel === 'adm' && EXTRA_ADM[dash]) return 'todos';
    if (dash === 'metas') return u.carteira ? 'T:' + u.carteira : null;   // Metas 2027: só a carteira (09/12/2026)
    if (dash !== 'cria' && dash !== 'integra' && dash !== 'cashback') return null;
    // Fael, 21/12/2026: técnico (e Administrativo) vê TODOS os clientes no CRIA, Integra e Cashback,
    // como no Hub ("um pode ver coisas do outro"). Distrital e Regional seguem só a carteira.
    return 'todos';
  }
  if (!u.carteira) return null;
  if (dash === 'painel') return null;
  if (papel === 'distrital') {
    if (SO_MERCADO[dash]) return 'todos';     // Neonatos e Market Share: completos
    return u.carteira;                        // os demais: só a carteira dele
  }
  if (papel === 'regional') {                 // Regional = carteira da regional
    if (SO_MERCADO[dash]) return null;
    return u.carteira;
  }
  return null;
}

function chavesDashs_(email, token, expires) {
  var u = sessaoValida_(email, token, expires);
  if (!u) return { ok: false, error: 'Sessão inválida. Entre novamente.' };
  var todas = chaves_();
  var ids = u.dashs === 'todos' ? Object.keys(todas) : u.dashs.split(',');
  var dashs = {}, recorte = false;
  ids.forEach(function (id) {
    var esc = escopo_(u, id);
    var e = esc && todas[id] && todas[id][esc];
    if (e) { dashs[id] = { k: e.k, f: e.f, carteira: esc !== 'todos' }; if (esc !== 'todos') recorte = true; }
  });
  registrar_(u.email, 'abriu: ' + Object.keys(dashs).join(',') + (recorte ? ' [' + u.carteira + ']' : ''));
  // minhaCarteira: o técnico vê todos (21/12/2026), mas o celular ainda abre em "Minha carteira".
  return { ok: true, perfil: u.perfil, carteira: recorte ? u.carteira : '', minhaCarteira: u.carteira || '', nome: u.nome, dashs: dashs };
}

/* ---------- conferência das configurações (22/12/2026) ----------
 * Devolve só NOMES: as propriedades obrigatórias que faltam e, por dash, os ids dos arquivos publicados que o
 * servidor sabe abrir (os ids já são públicos no endereço do site; as chaves nunca saem daqui). A atualização mensal
 * (tools/conferir_servidores.py) compara com o que vai ser publicado e não publica se faltar algo.
 * Lista completa e para que serve cada uma: tools/CONFIGURACOES.md. [nome, para que serve, obrigatória] */
var CONFIG_LOGIN_ = [
  ['GESTAO_PLANILHA_ID', 'planilha de dados da Gestão do Leite (Equipe Leite, Balanço, ações técnicas)', true],
  ['MARGEM_ATIVA', 'liga a Margem de Produtos Leite (SIM)', true],
  ['SEGREDO', 'assinatura das sessões (criada sozinha)', false],
  ['AVALIACAO_PLANILHA_ID', 'planilha de leitura das avaliações dos encontros (criada sozinha)', false],
  ['RESUMO_KEY', 'chave do resumo semanal por e-mail do Metas (só quando ligar o envio)', false],
  ['PUBLICACAO_REGIONAL_OPERADOR', 'quem pode publicar regional pela automação (ainda não ativada)', false]
];
function saude_() {
  var props = PropertiesService.getScriptProperties().getProperties(), dashs = {};
  var falta = CONFIG_LOGIN_.filter(function (c) { return c[2] && !props[c[0]]; }).map(function (c) { return { nome: c[0], para: c[1] }; });
  Object.keys(props).forEach(function (k) {
    if (k.indexOf('DASH_KEYS_') !== 0) return;
    var ids = [];
    try { var v = JSON.parse(props[k]); Object.keys(v).forEach(function (e) { if (v[e] && v[e].f) ids.push(v[e].f); }); } catch (e) { ids = null; }
    dashs[k.slice(10)] = ids;
  });
  return { ok: true, faltaConfig: falta, dashs: dashs };
}

// Chaves guardadas uma propriedade por dash (DASH_KEYS_painel, DASH_KEYS_cria...).
function chaves_() {
  var props = PropertiesService.getScriptProperties().getProperties(), out = {};
  Object.keys(props).forEach(function (k) {
    if (k.indexOf('DASH_KEYS_') === 0) out[k.slice(10)] = JSON.parse(props[k]);
  });
  return out;
}

/* ---------- planilha padronizada (rodar uma vez, e de novo se a lista mudar) ---------- */
var PERFIS = ['Gestor', 'Coordenador(a)', 'Gestor de pasta', 'Administrativo', 'Técnico', 'Distrital', 'Regional'];
var TECNICOS = ['Alexandre Scarpa', 'Ana Luiza Resende', 'Bianca Ribeiro de Souza', 'Fábio Nogueira Fogaça', 'Gustavo Sousa Gonçalves', 'Itamar Aguiar', 'Paula Marques Tiveron', 'Rafael Azevedo', 'Rayce Aparecida Ferreira', 'Ricardo Bertola Barra', 'Timótheo Silveira'];
var OPCOES_DASHS = ['todos', 'cria,integra,cashback', 'cria,integra', 'cria', 'integra', 'cashback',
  'painel', 'cria,integra,cashback,colostro,altalyte', 'colostro,altalyte'];
var DISTRITAIS = ['ANDRE NAVARRO LOBATO', 'CLEONIR PROVENCI', "DARCI ANTONIO D'ANUNCIO", 'FRANCISCO HERMANO QUEIROZ CAVALCANTI', 'GLAUCO BARREIROS FREIRE', 'JORGE CARLOS DA SILVA DUARTE', 'JUSSARA FERNANDA MARTINS', 'LUIZ HENRIQUE LOPES COUTO', 'MARCO ANTONIO LOPES DE OLIVEIRA', 'MARCOS FLORIANO LONGAS', 'RODRIGO DA CUNHA RODRIGUES', 'RODRIGO DE PAULA LONGO DA CUNHA', 'RODRIGO GIRARDI FRIGONI', 'RODRIGO TAVEIRA PEIXOTO', 'SUSIANDRA KLOSTER MUNHOZ', 'TIAGO MOREIRA CARRARA', 'TIMOTHEO SOUZA SILVEIRA', 'WESLEY BEZERRA BANDEIRA'];

function configurarPlanilha() {
  var aba = abaAcessos_();
  aba.setName('Acessos');
  var cab = ['email', 'nome', 'perfil', 'dashs', 'ativo', 'carteira'];
  aba.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold')
    .setBackground('#153D88').setFontColor('#ffffff');
  aba.setFrozenRows(1);
  var n = Math.max(aba.getMaxRows() - 1, 300);
  if (aba.getMaxRows() < n + 1) aba.insertRowsAfter(aba.getMaxRows(), n + 1 - aba.getMaxRows());
  function lista(col, valores, ajuda) {
    var regra = SpreadsheetApp.newDataValidation().requireValueInList(valores, true)
      .setAllowInvalid(false).setHelpText(ajuda).build();
    aba.getRange(2, col, n, 1).setDataValidation(regra);
  }
  lista(3, PERFIS, 'Gestor e Coordenador(a): tudo. Gestor de pasta: tudo menos Balanço 2026 e Avaliação. Administrativo: como Técnico + Painel e Market Share. Inteligência: só Gestor, Gestor de pasta e Coordenador(a). Técnico: sem Painel, CRIA/Integra/Cashback com todos os clientes. Distrital e Regional: sem Painel e só a própria carteira.');
  lista(4, OPCOES_DASHS, 'Quais dashs a pessoa vê.');
  lista(5, ['SIM', 'NÃO'], 'SIM libera o acesso; NÃO bloqueia na hora.');
  lista(6, TECNICOS.concat(DISTRITAIS), 'Técnico: escolha o nome do técnico. Distrital: o nome do distrital. Gestor: deixe vazio.');
  // destaca linha de Distrital sem carteira
  var faixa = aba.getRange(2, 1, n, 6);
  var regras = [];
  regras.push(SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND(OR($C2="Distrital",$C2="Técnico"),$F2="")').setBackground('#FDE2E1').setRanges([faixa]).build());
  regras.push(SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=$E2="NÃO"').setFontColor('#9AA3B2').setRanges([faixa]).build());
  aba.setConditionalFormatRules(regras);
  aba.autoResizeColumns(1, 6);
}

/* ---------- utilidades ---------- */
function assinar_(email, expires) {
  var props = PropertiesService.getScriptProperties();
  var segredo = props.getProperty('SEGREDO');
  if (!segredo) { segredo = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('SEGREDO', segredo); }
  var sig = Utilities.computeHmacSha256Signature(email + '|' + expires, segredo);
  return Utilities.base64EncodeWebSafe(sig).replace(/=+$/, '');
}

// Aba "Registro" (criada sozinha): quem entrou e quando.
function registrar_(email, oque) {
  try {
    var ss = SpreadsheetApp.getActive();
    var aba = ss.getSheetByName('Registro') || ss.insertSheet('Registro');
    aba.appendRow([new Date(), email, oque]);
  } catch (e) {}
}

// Aba "Acessos" ou, se não existir, a primeira aba da planilha.
function abaAcessos_() {
  var ss = SpreadsheetApp.getActive();
  return ss.getSheetByName('Acessos') || ss.getSheets()[0];
}

function norm_(s) { return String(s || '').trim().toLowerCase(); }

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}


/* ---------- conferência: rode e veja o registro (Ver > Registros) ---------- */
function conferir() {
  var ch = chaves_();
  Logger.log('Chaves: ' + Object.keys(ch).map(function (d) { return d + ' (' + Object.keys(ch[d]).length + ' versões)'; }).join(', '));
  var linhas = abaAcessos_().getDataRange().getValues().slice(1);
  linhas.forEach(function (r) {
    if (!r[0]) return;
    var u = pessoa_(r[0]);
    var ids = u.dashs === 'todos' ? Object.keys(ch) : u.dashs.split(',');
    var vê = ids.map(function (id) { var e = escopo_(u, id); return e && ch[id] && ch[id][e] ? id + (e === 'todos' ? '' : '*') : null; })
      .filter(Boolean);
    Logger.log((u.ativo ? 'ATIVO   ' : 'BLOQUEADO') + ' ' + u.email + ' | ' + u.perfil + ' (' + (papel_(u) || 'PERFIL DESCONHECIDO') + ') | ' + (u.carteira || '-') + ' -> ' + (vê.join(', ') || 'NADA'));
  });
  Logger.log('* = só a carteira');
}


/* ---------- Alta CRIA Hub: cadastro ao vivo no dash CRIA (só leitura) ----------
 * O Hub é o único lugar onde o cadastro muda. O dash CRIA pede a lista aqui ao abrir,
 * com a mesma sessão do login dos dashs: vale para Gestor, Técnico, Distrital e Regional,
 * sem ninguém precisar entrar no Hub. Cada um recebe só os clientes da própria carteira.
 * "ids" leva o código e a situação de TODOS os clientes do Hub (sem dados), para o dash
 * tirar quem foi excluído do Hub mesmo quando o cliente não é da carteira. */
var HUB_PLANILHA_ID = '1h8Uj7U7e-c062svqeWEsiViFXKTD-lV1lcbYeLmremA';   // "Alta CRIA Hub — Base (não editar à mão)"

// Rode uma vez depois de colar (botão Executar): autoriza a leitura da planilha do Hub.
function autorizarHub() {
  var l = hubLer_();
  Logger.log(l.length + ' clientes lidos do Alta CRIA Hub.');
  var porSit = {};
  l.forEach(function (c) { porSit[c.status || '(vazio)'] = (porSit[c.status || '(vazio)'] || 0) + 1; });
  Logger.log(JSON.stringify(porSit));
}

function hubLer_() {
  var sh = SpreadsheetApp.openById(HUB_PLANILHA_ID).getSheetByName('Clientes');
  if (!sh) throw new Error('aba Clientes não encontrada na planilha do Hub');
  var v = sh.getDataRange().getDisplayValues(), h = v[0], out = [];
  for (var i = 1; i < v.length; i++) {
    var c = {};
    h.forEach(function (k, j) { c[k] = v[i][j]; });
    c.id = String(c.id || '').trim();
    if (!c.id) continue;
    delete c.notas;   // anotações internas do Hub não vão para o dash
    out.push(c);
  }
  return out;
}

function hubNorm_(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// Mesmo nome com grafias diferentes: "Rayce Ferreira" = "Rayce Aparecida Ferreira",
// "TIMOTHEO SILVEIRA" = "TIMOTHEO SOUZA SILVEIRA". Primeiro nome igual e o nome mais curto contido no mais longo.
function hubNomeBate_(a, b) {
  var fora = { DE: 1, DA: 1, DO: 1, DOS: 1, DAS: 1, E: 1 };
  var ta = hubNorm_(a).split(' ').filter(function (x) { return x && !fora[x]; });
  var tb = hubNorm_(b).split(' ').filter(function (x) { return x && !fora[x]; });
  if (!ta.length || !tb.length || ta[0] !== tb[0]) return false;
  var curto = ta.length <= tb.length ? ta : tb, longo = curto === ta ? tb : ta;
  return curto.every(function (x) { return longo.indexOf(x) >= 0; });
}

/* ---------- Alta Integra: cadastro vem do Hub (prioridade 4 da auditoria, Fael 17/12/2026) ----------
 * O dash Alta Integra lê a aba Integra (e IntegraFotos) da planilha do Hub, já cortada pela carteira,
 * com a mesma regra do cadastro do Integra no Ajustes.gs (ajNaCarteira_: técnico, distrital ou regional).
 * Volta no formato do dash: um registro por cliente, com onde = int (ativo) | cand (prospecto) | out (saída). */
function hubIntegraDash_(email, token, expires) {
  var u = sessaoValida_(email, token, expires);
  if (!u) return { ok: false, error: 'Sessão inválida. Entre novamente.' };
  var esc = escopo_(u, 'integra');
  var pode = u.dashs === 'todos' || u.dashs.split(',').indexOf('integra') >= 0;
  if (!esc || !pode) return { ok: false, error: 'Sem acesso ao Alta Integra.' };
  var ss = SpreadsheetApp.openById(HUB_PLANILHA_ID), sh = ss.getSheetByName('Integra');
  if (!sh || sh.getLastRow() < 2) return { ok: true, clientes: [], vazio: true };
  var fotos = {}, shf = ss.getSheetByName('IntegraFotos');
  if (shf && shf.getLastRow() > 1) {
    var vf = shf.getDataRange().getDisplayValues(), hf = vf[0];
    for (var j = 1; j < vf.length; j++) {
      var f = {}; hf.forEach(function (k, i) { f[k] = vf[j][i]; });
      if (f.foto) (fotos[f.clienteId] = fotos[f.clienteId] || {})[f.pessoaId] = f.foto;
    }
  }
  var daCarteira = esc === 'todos' ? null : ajNaCarteira_(esc);
  var ONDE = { ativo: 'int', prospecto: 'cand', saida: 'out' };
  var NUM = { vacasLact: 1, vacasProj: 1 };
  var v = sh.getDataRange().getDisplayValues(), h = v[0], out = [];
  for (var i = 1; i < v.length; i++) {
    var c = {}; h.forEach(function (k, j) { c[k] = v[i][j]; });
    if (!c.id || !c.cliente || !ONDE[c.status]) continue;            // excluído não vai
    if (daCarteira && !daCarteira(c)) continue;
    var r = {}, d = {};
    try { d = JSON.parse(c.dados || '{}') || {}; } catch (e) {}
    Object.keys(d).forEach(function (k) { r[k] = d[k]; });
    ['cliente', 'categoria', 'regional', 'municipio', 'estado', 'tecnico', 'distrital', 'vacasLact', 'vacasProj', 'contato1', 'tel1', 'cargo1',
      'contato2', 'tel2', 'cargo2', 'compraContato', 'compraTel', 'refAlta', 'refTel', 'altaCria', 'advGenetica', 'software', 'monitoramento', 'obs', 'logo']
      .forEach(function (k) { r[k] = NUM[k] ? (c[k] === '' ? '' : Number(String(c[k]).replace(/\D/g, ''))) : c[k]; });
    var st = []; try { st = JSON.parse(c.stake || '[]') || []; } catch (e) {}
    var fs = fotos[c.id] || {};
    r.stake = st.map(function (p) { p.foto = fs[p.id] || ''; return p; });
    r.hubId = c.id;
    out.push({ onde: ONDE[c.status], r: r });
  }
  return { ok: true, clientes: out, em: new Date().toISOString(), completo: esc === 'todos' };
}

function hubDaCarteira_(c, u, esc) {
  if (esc === 'todos') return true;
  var papel = papel_(u);
  if (papel === 'tecnico' || papel === 'adm') {   // Técnico: pelo e-mail do técnico no Hub ou pelo nome
    return norm_(c.tecnicoEmail) === u.email || hubNomeBate_(c.tecnico, u.carteira);
  }
  if (papel === 'regional') return hubNorm_(c.regional) === hubNorm_(u.carteira);
  var d = {};
  try { d = JSON.parse(c.dados || '{}') || {}; } catch (e) {}
  return hubNomeBate_(d.distrital, u.carteira);   // Distrital
}

function hubCriaDash_(email, token, expires) {
  var u = sessaoValida_(email, token, expires);
  if (!u) return { ok: false, error: 'Sessão inválida. Entre novamente.' };
  var esc = escopo_(u, 'cria');
  var pode = u.dashs === 'todos' || u.dashs.split(',').indexOf('cria') >= 0;
  if (!esc || !pode) return { ok: false, error: 'Sem acesso ao Alta CRIA.' };
  var todos = hubLer_();
  var meus = todos.filter(function (c) { return hubDaCarteira_(c, u, esc); });
  return {
    ok: true, status: 'ok', completo: esc === 'todos', em: new Date().toISOString(),
    clientes: meus,
    ids: todos.map(function (c) { return [c.id, c.status]; })
  };
}
