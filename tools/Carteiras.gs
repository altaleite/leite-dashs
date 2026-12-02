/**
 * LISTA DA COLUNA "carteira" CONFORME O PERFIL (planilha de acessos dos Dashs Leite)
 *
 *   Técnico   -> lista só com os técnicos
 *   Distrital -> lista só com os distritais
 *   Regional  -> lista só com as regionais (ex.: RS TAPEJARA)
 *   Gestor    -> carteira fica vazia, sem lista
 * Também deixa a coluna "perfil" com as 4 opções (Gestor, Técnico, Distrital, Regional).
 *
 * Os nomes saem sozinhos das chaves já gravadas (DASH_KEYS_cria, _integra, _cashback):
 * só aparece quem tem versão de dash gerada. Quando o Claude gerar uma carteira nova
 * e você rodar a função de chaves, o nome entra na lista sem mexer aqui.
 *
 * Como instalar: crie um arquivo novo no Apps Script (+ > Script), cole isto, salve
 * e execute aplicarListasCarteira uma vez. Depois disso, a troca do perfil já muda a
 * lista da carteira na hora (função onEdit, não precisa de gatilho nem implantação).
 */
var ABA_ACESSOS = 'Acessos', COL_PERFIL = 3, COL_CARTEIRA = 6;

function listasCarteira_() {
  var props = PropertiesService.getScriptProperties();
  var tec = {}, dist = {}, reg = {};
  var UF = /^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO) /;
  ['cria', 'integra', 'cashback'].forEach(function (d) {
    var v = {};
    try { v = JSON.parse(props.getProperty('DASH_KEYS_' + d) || '{}'); } catch (e) {}
    Object.keys(v).forEach(function (k) {
      if (k === 'todos') return;
      if (k.indexOf('T:') === 0) tec[k.slice(2)] = 1;
      else if (UF.test(k)) reg[k] = 1;         // regional começa com a UF: "RS TAPEJARA"
      else dist[k] = 1;
    });
  });
  var ord = function (o) { return Object.keys(o).sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); }); };
  return { tecnico: ord(tec), distrital: ord(dist), regional: ord(reg) };
}

function tipoPerfil_(perfil) {
  var p = String(perfil || '').trim().toLowerCase();
  if (p.indexOf('gestor') === 0 || p.indexOf('gerente') === 0) return 'gestor';
  if (p.indexOf('t') === 0) return 'tecnico';
  if (p.indexOf('distrital') === 0) return 'distrital';
  if (p.indexOf('regional') === 0) return 'regional';
  return '';
}

function ajustarCarteira_(aba, linha, perfil, listas, naoApagar) {
  var cel = aba.getRange(linha, COL_CARTEIRA), tipo = tipoPerfil_(perfil);
  var atual = String(cel.getValue() || '').trim();
  if (tipo === 'gestor' || !tipo) {
    cel.clearDataValidations();
    if (tipo === 'gestor' && atual && !naoApagar) cel.clearContent();
    return atual && tipo === 'gestor' ? 'Gestor com carteira preenchida: ' + atual : '';
  }
  var lista = listas[tipo];
  if (!lista.length) { cel.clearDataValidations(); return ''; }
  cel.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(lista, true)
    .setAllowInvalid(false)
    .setHelpText({ tecnico: 'Escolha o nome do técnico.', distrital: 'Escolha o distrital.', regional: 'Escolha a regional.' }[tipo])
    .build());
  if (atual && lista.indexOf(atual) < 0) {
    if (!naoApagar) cel.clearContent();
    return 'carteira fora da lista: ' + atual;
  }
  return '';
}

// Roda sozinho quando alguém edita a planilha.
function onEdit(e) {
  if (!e || !e.range) return;
  var aba = e.range.getSheet();
  if (aba.getName() !== ABA_ACESSOS) return;
  var c1 = e.range.getColumn(), c2 = c1 + e.range.getNumColumns() - 1;
  if (COL_PERFIL < c1 || COL_PERFIL > c2) return;
  var r1 = Math.max(2, e.range.getRow()), r2 = e.range.getRow() + e.range.getNumRows() - 1;
  if (r2 < r1) return;
  var listas = listasCarteira_();
  var perfis = aba.getRange(r1, COL_PERFIL, r2 - r1 + 1, 1).getValues();
  for (var i = 0; i < perfis.length; i++) ajustarCarteira_(aba, r1 + i, perfis[i][0], listas);
}

// Rode uma vez (e de novo se quiser reaplicar em todas as linhas).
function aplicarListasCarteira() {
  var aba = SpreadsheetApp.getActive().getSheetByName(ABA_ACESSOS);
  var n = aba.getLastRow();
  if (n < 2) return;
  var listas = listasCarteira_();
  aba.getRange(2, COL_PERFIL, Math.max(aba.getMaxRows() - 1, 1), 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['Gestor', 'Técnico', 'Distrital', 'Regional'], true)
      .setAllowInvalid(false).setHelpText('Gestor vê tudo. Técnico, Distrital e Regional: sem Painel e só a própria carteira.').build());
  var v = aba.getRange(2, 1, n - 1, COL_CARTEIRA).getValues();
  for (var i = 0; i < v.length; i++) {
    if (!String(v[i][0]).trim()) continue;            // linha sem e-mail
    var aviso = ajustarCarteira_(aba, i + 2, v[i][COL_PERFIL - 1], listas, true);   // não apaga nada
    if (aviso) Logger.log('Linha ' + (i + 2) + ' (' + v[i][0] + '): ' + aviso);
  }
  Logger.log('Técnicos: ' + listas.tecnico.join(', '));
  Logger.log('Distritais: ' + listas.distrital.join(', '));
  Logger.log('Regionais: ' + listas.regional.join(', '));
}
