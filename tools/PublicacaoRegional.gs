/**
 * Versionamento regional no Apps Script dos Dashs Leite.
 * As funções API pertencem a uma implantação executável exclusiva do proprietário.
 * Não chamar estas funções do doGet/doPost do portal.
 */
var PAINEIS_PUBLICACAO_REGIONAL = ['cria', 'integra', 'cashback', 'colostro', 'altalyte'];
var BASE_PUBLICACAO_REGIONAL = 'https://altaleite.github.io/leite-dashs/';

function exigirOperadorRegional_() {
  var propriedades = PropertiesService.getScriptProperties();
  var operador = String(propriedades.getProperty('PUBLICACAO_REGIONAL_OPERADOR') || '').trim().toLowerCase();
  var ativo = Session.getActiveUser().getEmail().toLowerCase();
  var efetivo = Session.getEffectiveUser().getEmail().toLowerCase();
  if (!operador || ativo !== operador || efetivo !== operador) throw new Error('Operador regional não autorizado.');
}

function loteRegional_(lote) {
  if (typeof lote !== 'string' || !/^[a-f0-9]{32}$/.test(lote)) throw new Error('Lote inválido.');
  return 'PUBLICACAO_REGIONAL_' + lote;
}

function comBloqueioRegional_(operacao) {
  var bloqueio = LockService.getScriptLock();
  bloqueio.waitLock(15000);
  try {
    return operacao(PropertiesService.getScriptProperties());
  } finally {
    bloqueio.releaseLock();
  }
}

function configurarEntradaRegional_(entrada) {
  if (!entrada || !/^[a-f0-9]{16}$/.test(entrada.f) ||
      !/^[A-Za-z0-9+/]{43}=$/.test(entrada.k)) throw new Error('Registro de arquivo inválido.');
}

function igualEntradaRegional_(esquerda, direita) {
  return esquerda.f === direita.f && esquerda.k === direita.k;
}

function prepararRegionalAPI(regional, lote) {
  exigirOperadorRegional_();
  var normalizar = function(nome) {
    return nome.trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  };
  var nome = REGIONAIS_BASE.find(function(r) { return normalizar(r) === normalizar(regional); });
  if (!nome) throw new Error('Regional fora da lista da plataforma.');
  var registro = loteRegional_(lote);
  return comBloqueioRegional_(function(props) {
    var pendente = JSON.parse(props.getProperty(registro) || 'null') || {nome: nome, versoes: {}};
    if (pendente.nome !== nome) throw new Error('Lote vinculado a outra regional.');
    var fontes = {};
    PAINEIS_PUBLICACAO_REGIONAL.forEach(function(dash) {
      var atual = JSON.parse(props.getProperty('DASH_KEYS_' + dash) || '{}');
      configurarEntradaRegional_(atual.todos);
      var existia = atual[nome];
      var recorte = pendente.versoes[dash];
      if (recorte && existia && !igualEntradaRegional_(recorte, existia)) {
        throw new Error('Registro alterado durante a preparação: ' + dash);
      }
      if (!recorte) {
        var chave = Utilities.computeHmacSha256Signature(
          'dash-regional-v1|' + lote + '|' + nome + '|' + dash, atual.todos.k);
        recorte = existia || {
          f: Utilities.getUuid().replace(/-/g, '').slice(0, 16),
          k: Utilities.base64Encode(chave),
        };
      }
      configurarEntradaRegional_(recorte);
      if (recorte.f === atual.todos.f || recorte.k === atual.todos.k) {
        throw new Error('Chave regional e chave completa não são independentes: ' + dash);
      }
      pendente.versoes[dash] = recorte;
      fontes[dash] = {todos: atual.todos};
      fontes[dash][nome] = recorte;
    });
    props.setProperty(registro, JSON.stringify(pendente));
    return fontes;
  });
}

function ativarRegionalAPI(regional, lote, manifesto) {
  exigirOperadorRegional_();
  return ativarPublicacaoRegional_(regional, lote, manifesto);
}

function ativarPublicacaoRegional_(regional, lote, manifesto) {
  var registro = loteRegional_(lote);
  var props = PropertiesService.getScriptProperties();
  var original = props.getProperty(registro);
  var pendente = JSON.parse(original || 'null');
  if (!pendente || pendente.nome !== regional) throw new Error('Lote regional indisponível.');
  var caminhos = [];
  PAINEIS_PUBLICACAO_REGIONAL.forEach(function(dash) {
    var versao = pendente.versoes[dash];
    configurarEntradaRegional_(versao);
    caminhos.push('data/' + dash + '/' + versao.f + '.bin');
    caminhos.push('data/c360/' + dash + '/' + versao.f + '.bin');
  });
  if (!manifesto || Object.keys(manifesto).length !== caminhos.length) throw new Error('Manifesto incompleto.');
  caminhos.forEach(function(caminho) {
    var esperado = manifesto[caminho];
    if (typeof esperado !== 'string' || !/^[0-9a-f]{64}$/.test(esperado)) {
      throw new Error('SHA-256 inválido: ' + caminho);
    }
    var resposta = UrlFetchApp.fetch(BASE_PUBLICACAO_REGIONAL + caminho + '?sha256=' + esperado, {
      followRedirects: false, muteHttpExceptions: true,
    });
    if (resposta.getResponseCode() !== 200) throw new Error('Arquivo ainda indisponível: ' + caminho);
    var soma = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, resposta.getContent())
      .map(function(b) { return (b & 255).toString(16).padStart(2, '0'); }).join('');
    if (soma !== esperado) throw new Error('Arquivo publicado diverge do manifesto: ' + caminho);
  });

  comBloqueioRegional_(function(atuais) {
    if (atuais.getProperty(registro) !== original) throw new Error('O lote foi alterado durante a conferência.');
    var inserir = {};
    PAINEIS_PUBLICACAO_REGIONAL.forEach(function(dash) {
      var nome = 'DASH_KEYS_' + dash;
      var mapa = JSON.parse(atuais.getProperty(nome) || '{}');
      var entrada = pendente.versoes[dash];
      if (mapa[regional] && !igualEntradaRegional_(mapa[regional], entrada)) {
        throw new Error('O registro regional mudou: ' + dash);
      }
      if (!mapa[regional]) {
        mapa[regional] = entrada;
        inserir[nome] = JSON.stringify(mapa);
        if (Utilities.newBlob(inserir[nome]).getBytes().length > 9000) {
          throw new Error('A propriedade do painel atingiu seu limite: ' + dash);
        }
      }
    });
    if (Object.keys(inserir).length) atuais.setProperties(inserir);
  });

  var ativos = 0;
  var aba = abaAcessos_();
  var qtd = aba.getLastRow() - 1;
  if (qtd > 0) {
    var linhas = aba.getRange(2, 3, qtd, 4).getValues();
    linhas.forEach(function(linha, i) {
      if (papel_({perfil: linha[0]}) !== 'regional' || String(linha[3]).trim() !== regional) return;
      if (String(linha[2]).trim().toUpperCase() === 'SIM') ativos++;
      var carteira = aba.getRange(i + 2, 6);
      if (carteira.getNote().indexOf('Esta regional ainda não tem versão dos dashs.') === 0) {
        carteira.setNote('').setBackground(null);
      }
    });
  }
  return {regional: regional, paineis: PAINEIS_PUBLICACAO_REGIONAL.length, acessosAtivos: ativos};
}
