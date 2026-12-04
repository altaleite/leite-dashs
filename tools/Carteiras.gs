/**
 * LISTA DA COLUNA "carteira" CONFORME O PERFIL (planilha de acessos dos Dashs Leite)
 *
 *   Técnico   -> lista só com os técnicos
 *   Distrital -> lista só com os distritais
 *   Regional  -> lista só com as regionais (ex.: RS TAPEJARA)
 *   Gestor    -> carteira fica vazia, sem lista
 * Também deixa a coluna "perfil" com as 7 opções (Gestor, Coordenador(a), Gestor de pasta,
 * Administrativo, Técnico, Distrital, Regional).
 *
 * Técnicos e distritais saem das chaves já gravadas (DASH_KEYS_cria, _integra, _cashback).
 * Regionais: a lista traz TODAS as regionais da base de vendas (REGIONAIS_BASE, abaixo).
 * Se a regional escolhida ainda não tem versão gerada, a célula fica AMARELA com um
 * aviso: peça ao Claude "gerar a regional X". Ele gera e manda um arquivo pequeno
 * (adicionar_chaves_regionais.gs) para colar e executar aqui. Aí o amarelo some.
 *
 * Como instalar: crie um arquivo novo no Apps Script (+ > Script), cole isto, salve
 * e execute aplicarListasCarteira uma vez. Depois disso, a troca do perfil já muda a
 * lista da carteira na hora (função onEdit, não precisa de gatilho nem implantação).
 */
var ABA_ACESSOS = 'Acessos', COL_PERFIL = 3, COL_CARTEIRA = 6;
var AMARELO = '#FFF4C2';

// Todas as regionais da base de vendas (02/12/2026).
var REGIONAIS_BASE = [
  'AC ACRE',
  'AL MACEIO',
  'AM MANAUS',
  'BA BARREIRAS',
  'BA EUNAPOLIS',
  'BA FEIRA DE SANTANA',
  'BA GUANAMBI',
  'BA ITABUNA',
  'BA Itapetinga',
  'BA OESTE BAHIA',
  'BA SANTA MARIA DA VITORIA',
  'BA TEIXEIRA DE FREITAS',
  'BA VITORIA CONQUISTA',
  'CE CEARA',
  'DF BRASILIA',
  'ES ESPIRITO SANTO',
  'ES LINHARES',
  'GO GOIANIA',
  'GO GOIAS NORTE',
  'GO GOIAS SUL',
  'GO IPORA',
  'GO MINEIROS',
  'GO MORRINHOS',
  'GO OESTE GOIANO',
  'GO PLANALTO CENTRAL',
  'GO PORANGATU',
  'GO RIO VERDE',
  'GO VALE DO ARAGUAIA',
  'GO VALE DOURADO',
  'MA ACAILANDIA',
  'MA IMPERATRIZ',
  'MA PRESIDENTE DUTRA',
  'MA SANTA INES',
  'MG ARACUAI',
  'MG ARAGUARI',
  'MG BELO HORIZONTE NORTE',
  'MG BELO HORIZONTE SUL',
  'MG BOM SUCESSO',
  'MG CAJURI',
  'MG CARMO DO RIO CLARO',
  'MG CENTRAL DE MINAS',
  'MG CENTRO OESTE DE MINAS',
  'MG CONSELHEIRO LAFAIETE',
  'MG GOVERNADOR VALADARES',
  'MG GUIMARANIA',
  'MG ITABIRA',
  'MG ITANHANDU',
  'MG ITUIUTABA',
  'MG JOAO PINHEIRO',
  'MG JUIZ DE FORA',
  'MG LAGOA FORMOSA',
  'MG LAVRAS',
  'MG LEOPOLDINA',
  'MG MATIPO',
  'MG MONTES CLAROS',
  'MG MUCURI',
  'MG NANUQUE',
  'MG PARACATU',
  'MG PATOS DE MINAS',
  'MG PATOS NORTE',
  'MG PERDIZES',
  'MG POMPEU',
  'MG PONTAL',
  'MG POUSO ALEGRE',
  'MG RIO CASCA',
  'MG SANTA VITORIA',
  'MG SAO GONCALO DO SAPUCAI',
  'MG SAO JOAO DEL REI',
  'MG TEOFILO OTONI',
  'MG TIROS',
  'MG TRIANGULO',
  'MG UBERABA',
  'MG UBERLANDIA',
  'MS CAMPO GRANDE',
  'MT AGUA BOA',
  'MT ALTA FLORESTA',
  'MT BARRA DO GARCAS',
  'MT COCALINHO',
  'MT CONFRESA',
  'MT CUIABA',
  'MT CUIABA SUL',
  'MT JUINA',
  'MT MATUPA',
  'MT NOVA XAVANTINA',
  'MT OESTE MT',
  'MT PONTES E LACERDA',
  'MT RONDONOPOLIS',
  'MT SINOP',
  'PA ALTAMIRA',
  'PA BELEM',
  'PA JACUNDA',
  'PA MARABA',
  'PA NOVO PROGRESSO',
  'PA ORIXIMINA',
  'PA PARAGOMINAS',
  'PA XINGU',
  'PA XINGUARA',
  'PE RECIFE',
  'PR BARRACAO',
  'PR CAMPO MOURAO',
  'PR CANDIDO RONDON',
  'PR CARAMBEI',
  'PR CASTRO',
  'PR CORNELIO PROCOPIO',
  'PR FRANCISCO BELTRAO',
  'PR GUARAPUAVA',
  'PR LONDRINA',
  'PR MANGUEIRINHA',
  'PR MARINGA',
  'PR NOVA LARANJEIRAS',
  'PR SAO JOAO',
  'RJ CAMPOS',
  'RJ RIO DE JANEIRO',
  'RO RONDONIA',
  'RR RORAIMA',
  'RS CACHOEIRA DO SUL',
  'RS DOM PEDRITO',
  'RS FREDERICO WESTPHALEN',
  'RS IJUI',
  'RS PELOTAS',
  'RS PORTO ALEGRE',
  'RS SANTA MARIA',
  'RS SANTA ROSA',
  'RS SANTIAGO',
  'RS TAPEJARA',
  'RS TEUTONIA',
  'SC BRACO DO NORTE',
  'SC CAPINZAL',
  'SC CONCORDIA',
  'SC MARAVILHA',
  'SC SANTA CATARINA',
  'SC SANTA CATARINA CORTE',
  'SC TIMBO',
  'SC TREZE TILIAS',
  'SE SERGIPE',
  'SP ARACATUBA',
  'SP BATATAIS',
  'SP BAURU',
  'SP BOTUCATU',
  'SP BRAGANCA PAULISTA',
  'SP GUARATINGUETA',
  'SP ITAPETININGA',
  'SP MARILIA',
  'SP PIRACICABA',
  'SP RIBEIRAO PRETO',
  'SP RIO CLARO',
  'SP SAO JOAO DA BOA VISTA',
  'SP SAO JOSE DO RIO PRETO',
  'SP VARGEM GRANDE DO SUL',
  'TO ARAGUAINA',
  'TO DIANOPOLIS',
  'TO GURUPI',
  'TO TOCANTINS NORTE',
  'TO TOCANTINS SUL'
];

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
    var comVersao = {};
  Object.keys(reg).forEach(function (k) { comVersao[k] = 1; });
  REGIONAIS_BASE.forEach(function (r) { reg[r] = 1; });
  return { tecnico: ord(tec), distrital: ord(dist), regional: ord(reg), regionalComVersao: comVersao };
}

function tipoPerfil_(perfil) {
  var p = String(perfil || '').trim().toLowerCase();
  if (p.indexOf('gestor') === 0 || p.indexOf('gerente') === 0 || p.indexOf('coorden') === 0) return 'gestor';
  if (p.indexOf('administra') === 0 || p.indexOf('supervis') === 0) return 'tecnico';   // Administrativo: carteira de técnico, se tiver
  if (p.indexOf('t') === 0) return 'tecnico';
  if (p.indexOf('distrital') === 0) return 'distrital';
  if (p.indexOf('regional') === 0) return 'regional';
  return '';
}

function regraTodos_(listas) {
  return SpreadsheetApp.newDataValidation()
    .requireValueInList(listas.tecnico.concat(listas.distrital, listas.regional), true)
    .setAllowInvalid(false).setHelpText('Escolha primeiro o perfil; a lista se ajusta sozinha.').build();
}

function marcarSemVersao_(cel, sem) {
  if (sem) {
    cel.setBackground(AMARELO).setNote('Esta regional ainda não tem versão dos dashs. Peça ao Claude: "gerar a regional ' + cel.getValue() + '".');
  } else if (cel.getNote()) {
    cel.setBackground(null).setNote('');
  }
}

function ajustarCarteira_(aba, linha, perfil, listas, naoApagar) {
  var cel = aba.getRange(linha, COL_CARTEIRA), tipo = tipoPerfil_(perfil);
  var atual = String(cel.getValue() || '').trim();
  if (tipo !== 'regional') marcarSemVersao_(cel, false);
  if (!tipo) {   // perfil ainda vazio: lista com todos (técnicos, distritais e regionais)
    validacao_(cel, regraTodos_(listas));
    return '';
  }
  if (tipo === 'gestor') {
    validacao_(cel, null);
    if (tipo === 'gestor' && atual && !naoApagar) cel.clearContent();
    return atual && tipo === 'gestor' ? 'Gestor com carteira preenchida: ' + atual : '';
  }
  var lista = listas[tipo];
  if (!lista.length) { validacao_(cel, null); return ''; }
  validacao_(cel, SpreadsheetApp.newDataValidation().requireValueInList(lista, true)
    .setAllowInvalid(false)
    .setHelpText({ tecnico: 'Escolha o nome do técnico.', distrital: 'Escolha o distrital.', regional: 'Escolha a regional.' }[tipo])
    .build());
  var aviso = '';
  if (atual && lista.indexOf(atual) < 0) {
    aviso = 'carteira fora da lista: ' + atual;
    if (!naoApagar) { cel.clearContent(); atual = ''; }
  }
  marcarSemVersao_(cel, tipo === 'regional' && atual && lista.indexOf(atual) >= 0 && !listas.regionalComVersao[atual]);
  if (!aviso && tipo === 'regional' && atual && !listas.regionalComVersao[atual]) aviso = 'regional sem versão gerada: ' + atual;
  return aviso;
}

// Roda sozinho quando alguém edita a planilha.
function onEdit(e) {
  if (!e || !e.range) return;
  var aba = e.range.getSheet();
  if (aba.getName() !== ABA_ACESSOS) return;
  var c1 = e.range.getColumn(), c2 = c1 + e.range.getNumColumns() - 1;
  var mexeuPerfil = COL_PERFIL >= c1 && COL_PERFIL <= c2, mexeuCarteira = COL_CARTEIRA >= c1 && COL_CARTEIRA <= c2;
  if (!mexeuPerfil && !mexeuCarteira) return;
  var r1 = Math.max(2, e.range.getRow()), r2 = e.range.getRow() + e.range.getNumRows() - 1;
  if (r2 < r1) return;
  var listas = listasCarteira_();
  var perfis = aba.getRange(r1, COL_PERFIL, r2 - r1 + 1, 1).getValues();
  for (var i = 0; i < perfis.length; i++) {
    if (mexeuPerfil) ajustarCarteira_(aba, r1 + i, perfis[i][0], listas);
    else {   // só a carteira mudou: confere se a regional já tem versão
      var cel = aba.getRange(r1 + i, COL_CARTEIRA), val = String(cel.getValue() || '').trim();
      marcarSemVersao_(cel, tipoPerfil_(perfis[i][0]) === 'regional' && val && !listas.regionalComVersao[val]);
    }
  }
}

// Rode uma vez (e de novo se quiser reaplicar em todas as linhas).
function aplicarListasCarteira() {
  var aba = SpreadsheetApp.getActive().getSheetByName(ABA_ACESSOS);
  var n = aba.getLastRow();
  if (n < 2) return;
  var listas = listasCarteira_();
  validacao_(aba.getRange(2, COL_PERFIL, Math.max(aba.getMaxRows() - 1, 1), 1),
    SpreadsheetApp.newDataValidation().requireValueInList(['Gestor', 'Coordenador(a)', 'Gestor de pasta', 'Administrativo', 'Técnico', 'Distrital', 'Regional'], true)
      .setAllowInvalid(false).setHelpText('Gestor e Coordenador(a): tudo. Gestor de pasta: tudo menos Balanço 2026 e Avaliação. Administrativo: como Técnico + Painel, Inteligência e Market Share. Técnico, Distrital e Regional: sem Painel e só a própria carteira.').build());
  // linhas novas (abaixo da última pessoa): lista com todos, mesmo sem o onEdit
  if (aba.getMaxRows() > n) validacao_(aba.getRange(n + 1, COL_CARTEIRA, aba.getMaxRows() - n, 1), regraTodos_(listas));
  var v = aba.getRange(2, 1, n - 1, COL_CARTEIRA).getValues();
  for (var i = 0; i < v.length; i++) {
    if (!String(v[i][0]).trim()) continue;            // linha sem e-mail
    var aviso = ajustarCarteira_(aba, i + 2, v[i][COL_PERFIL - 1], listas, true);   // não apaga nada
    if (aviso) Logger.log('Linha ' + (i + 2) + ' (' + v[i][0] + '): ' + aviso);
  }
  Logger.log('Técnicos: ' + listas.tecnico.join(', '));
  Logger.log('Distritais: ' + listas.distrital.join(', '));
  Logger.log('Regionais com versão gerada: ' + Object.keys(listas.regionalComVersao).join(', '));
  Logger.log('Regionais na lista: ' + listas.regional.length);
}

// Lista suspensa numa célula ou faixa. Se a aba Acessos virou tabela do Sheets (coluna com
// tipo, ex.: "Menu suspenso"), o Google não deixa o script mudar a validação dessas colunas:
// aí a lista da própria tabela vale e o script só registra o aviso, sem parar.
// regra = null limpa a validação.
function validacao_(rng, regra) {
  try {
    if (regra) rng.setDataValidation(regra); else rng.clearDataValidations();
    SpreadsheetApp.flush(); // o erro de coluna com tipo só aparece no flush
  } catch (e) {
    Logger.log('Lista suspensa não aplicada em ' + rng.getA1Notation() + ' (coluna com tipo na tabela): ' + (e.message || e));
  }
}
