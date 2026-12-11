/* Dashs Leite Alta — acesso aos dados criptografados.
 * Usa o mesmo login da Plataforma Azul (LeiteAuth, auth.js).
 * O Apps Script devolve só as chaves dos dashs liberados para o e-mail. */
(function (g) {
  var CATALOGO = {
    margem:   { nome: 'Margem de Produtos Leite', desc: 'Rentabilidade, precificação e planos de ação por área.', cor: '#153D88' },
    painel:   { nome: 'Painel Executivo', desc: 'Faturamento, budget e forecast do Leite por produto e regional.', cor: '#153D88' },
    cria:     { nome: 'Alta CRIA',        desc: 'Clientes, produtos e penetração do programa CRIA.',            cor: '#E8892B', logo: 'logos/alta-cria.png', logoAlt: 38 },
    integra:  { nome: 'Alta Integra',     desc: 'Clientes, produtos e municípios do programa Integra.',         cor: '#3AA6DD', logo: 'logos/alta-integra.png' },
    cashback: { nome: 'Cashback 2026',    desc: 'Saldo de cash por cliente e quem ligar hoje.',                 cor: '#C9A227' },
    colostro: { nome: 'Colostro',         desc: 'Vendas de Colostro (pacote, balde e SOS Beef) por cliente, distrital e região.', cor: '#2E7D32' },
    altalyte: { nome: 'AltaLYTE',         desc: 'Vendas de AltaLYTE por cliente, distrital e região.',          cor: '#E8740C' },
    neonatos: { nome: 'Mercado Neonatos', desc: 'Potencial de Colostro e AltaLYTE por estado, a partir da ASBIA.', cor: '#7B4FA0' },
    intel:    { nome: 'Inteligência de Mercado', desc: 'Toda a inteligência num lugar só: Visão geral cruzando mercado ASBIA × carteira × Neonatos, uma aba por pasta, Programas e Mercado ASBIA (leite e corte), com «Onde agir» por microrregião e a lista de quem visitar. Para gestores e coordenadores.', cor: '#3B5BDB' },
    share:    { nome: 'Market Share ASBIA', desc: 'Leite e corte: share da Alta em doses, faturamento e preço médio, por estado e microrregião (clique na microrregião para ver os municípios). Os achados ASBIA ficam na Inteligência de Mercado.', cor: '#0F7C8C' }
  };
  var CACHE_KEY = 'leiteDashs.chaves.v2';

  function b64ToBytes(b64) {
    var s = atob(b64), a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }

  // Pede ao Apps Script as chaves liberadas para esta sessão.
  // Guarda só em sessionStorage (some ao fechar o navegador).
  function getKeys(cb, fresh) {
    try {
      var c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (!fresh && c && c.ate > Date.now()) return cb(null, c.data);
    } catch (e) {}
    var s = LeiteAuth.getSession();
    if (!s) return cb('sem sessão');
    var url = LeiteAuth.APPS_SCRIPT_URL + '?action=dash_keys' +
      '&email=' + encodeURIComponent(s.email) + '&token=' + encodeURIComponent(s.token) +
      '&expires=' + encodeURIComponent(s.expires);
    fetch(url).then(function (r) { return r.json(); }).then(function (d) {
      if (!d.ok) return cb(d.error || 'acesso negado');
      var cache = Object.assign({}, d, { dashs: Object.assign({}, d.dashs) });
      delete cache.dashs.margem;
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ate: Date.now() + 30 * 60e3, data: cache })); } catch (e) {}
      cb(null, d);
    }).catch(function () { cb('falha de rede ao buscar a liberação'); });
  }

  // ent = { k: chave base64, f: id do arquivo } entregue pelo Apps Script
  function decrypt(id, ent, onProgress) {
    var keyB64 = ent.k;
    return fetch('data/' + id + '/' + ent.f + '.bin', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('arquivo não encontrado');
      var total = +r.headers.get('content-length') || 0, got = 0, chunks = [], rd = r.body.getReader();
      function pump() {
        return rd.read().then(function (x) {
          if (x.done) return;
          chunks.push(x.value); got += x.value.length;
          if (onProgress) onProgress(got, total);
          return pump();
        });
      }
      return pump().then(function () { return new Blob(chunks).arrayBuffer(); });
    }).then(function (buf) {
      var iv = buf.slice(0, 12), ct = buf.slice(12);
      return crypto.subtle.importKey('raw', b64ToBytes(keyB64), 'AES-GCM', false, ['decrypt'])
        .then(function (k) {
          return crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv, additionalData: new TextEncoder().encode(id) }, k, ct);
        });
    }).then(function (gz) {
      var ds = new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(ds).text();
    });
  }

  g.LeiteDashs = { CATALOGO: CATALOGO, getKeys: getKeys, decrypt: decrypt,
    limpar: function () { try { sessionStorage.removeItem(CACHE_KEY); } catch (e) {} } };
})(window);
