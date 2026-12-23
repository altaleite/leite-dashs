/* Dashs Leite Alta — acesso aos dados criptografados.
 * Usa o mesmo login da Plataforma Azul (LeiteAuth, auth.js).
 * O Apps Script devolve só as chaves dos dashs liberados para o e-mail. */
(function (g) {
  var CATALOGO = {
    painel:   { nome: 'Painel Executivo', desc: 'Faturamento, budget e forecast do Leite por produto e regional.', cor: '#153D88' },
    cria:     { nome: 'Alta CRIA',        desc: 'Clientes, produtos e penetração do programa CRIA.',            cor: '#E8892B', logo: 'logos/alta-cria.png', logoAlt: 38 },
    integra:  { nome: 'Alta Integra',     desc: 'Clientes, produtos e municípios do programa Integra.',         cor: '#016FD8', logo: 'logos/alta-integra.png' },
    cashback: { nome: 'Cashback 2026',    desc: 'Saldo de cash por cliente e quem ligar hoje.',                 cor: '#C9A227' },
    colostro: { nome: 'Colostro',         desc: 'Vendas de Colostro (pacote, balde e SOS Beef) por cliente, distrital e região.', cor: '#2E7D32' },
    altalyte: { nome: 'AltaLYTE',         desc: 'Vendas de AltaLYTE por cliente, distrital e região.',          cor: '#E8740C' },
    neonatos: { nome: 'Mercado Neonatos', desc: 'Potencial de Colostro e AltaLYTE por estado, a partir da ASBIA.', cor: '#7B4FA0' },
    intel:    { nome: 'Inteligência de Mercado', desc: 'Toda a inteligência num lugar só: Visão geral cruzando mercado ASBIA × carteira × Neonatos, uma aba por pasta, Programas e Mercado ASBIA (leite e corte), com «Onde agir» por microrregião e a lista de quem visitar. Para gestores e coordenadores.', cor: '#3B5BDB' },
    // metas: oculto a pedido do Fael (23/12/2026). Arquivos, chaves e scripts continuam; para voltar, descomente:
    // metas:    { nome: 'Metas 2027 por carteira', desc: 'Meta 2027 de cada cliente, técnico e distrital (Budget por produto dividido com o mesmo percentual), acompanhamento mês a mês, ranking e clientes sem compra.', cor: '#E8892B' },
    // Margem de Produtos Leite V10 (Fael, 21/12/2026): Gestor, Gestor de pasta e Coordenador(a) com MARGEM_ATIVA=SIM no servidor
    // (tools/margem/Margem.gs). Fica na Gestão do Leite, fora da grade de ações comerciais.
    margem:   { nome: 'Margem de Produtos Leite', desc: 'Rentabilidade, simulação de preço, oportunidades e planos de ação por área (sêmen europeu e tropical, Neonatos, Transição e Reprodução).', cor: '#153D88' },
    share:    { nome: 'Market Share ASBIA', desc: 'Leite, corte ou o total dos dois: share da Alta em doses, faturamento e preço médio, por estado e microrregião (clique na microrregião para ver os municípios). Os achados ASBIA ficam na Inteligência de Mercado.', cor: '#0F7C8C' }
  };
  var CACHE_KEY = 'leiteDashs.chaves.v2';

  function b64ToBytes(b64) {
    var s = atob(b64), a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }

  // Pede ao Apps Script as chaves liberadas para esta sessão.
  // Guarda só em sessionStorage (some ao fechar o navegador).
  // fresh = true ignora o cache. A chave da Margem nunca fica no cache (só a marca de que a pessoa tem acesso):
  // o dash da Margem sempre pede a chave de novo ao servidor.
  function getKeys(cb, fresh) {
    try {
      var c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (!fresh && c && c.ate > Date.now()) return cb(null, c.data);
    } catch (e) {}
    var s = LeiteAuth.getSession();
    if (!s) return cb('sem sessão');
    LeiteAuth.pedirComSessao('dash_keys').then(function (d) {
      if (!d.ok) return cb(d.error || 'acesso negado');
      try {
        var guarda = JSON.parse(JSON.stringify(d));
        if (guarda.dashs && guarda.dashs.margem) guarda.dashs.margem = { semChave: true };
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ate: Date.now() + 30 * 60e3, data: guarda }));
      } catch (e) {}
      cb(null, d);
    }).catch(function () { cb('falha de rede ao buscar a liberação'); });
  }

  // ent = { k: chave base64, f: id do arquivo } entregue pelo Apps Script
  // Se o arquivo saiu do ar, as chaves foram trocadas depois que esta aba pegou as dela (tools/trocar_chaves.py):
  // pede as chaves de agora ao servidor e tenta mais uma vez.
  function decrypt(id, ent, onProgress) {
    return abrir(id, ent, onProgress).catch(function (x) {
      if (!x || !x.sumiu) throw x;
      return new Promise(function (ok, falha) {
        getKeys(function (e, d) {
          var novo = !e && d.dashs && d.dashs[id.split('/').pop()];
          if (!novo || !novo.k || novo.f === ent.f) return falha(x);
          abrir(id, novo, onProgress).then(ok, falha);
        }, true);
      });
    });
  }
  function abrir(id, ent, onProgress) {
    var keyB64 = ent.k;
    return fetch('data/' + id + '/' + ent.f + '.bin', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) { var erro = new Error('arquivo não encontrado'); erro.sumiu = r.status === 404; throw erro; }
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

  // Distritais que também são técnicos do Alta CRIA (têm clientes no Hub) e por isso veem o Hub
  // (Fael, 15/12/2026). A regra geral segue: Distrital/Regional não usam o Hub.
  // Guarda só um resumo (FNV-1a) do e-mail, para o e-mail não ficar escrito no repositório público.
  // O Hub confere de novo a própria lista da equipe no login.
  var HUB_DISTRITAIS = ['b173ea02'];
  function resumoEmail(s) {
    s = String(s || '').trim().toLowerCase(); var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  function semHub(perfil, email) {
    if (!/^(distrital|regional)/i.test(perfil || '')) return false;
    return HUB_DISTRITAIS.indexOf(resumoEmail(email)) < 0;
  }

  // ---------- CASHBACK OCULTO (Fael, 23/12/2026) ----------
  // "A partir do dia 25 de dez, pode ocultar TUDO de cashback": o resgate vale até 25/12, então some sozinho na
  // virada para 26/12 (00h de Brasília), sem precisar publicar nada no dia. É ocultar, não apagar: os arquivos
  // data/cashback, as chaves e as regras salvas no servidor continuam.
  // PARA VOLTAR A MOSTRAR: troque a data por null (ou por outra data) na linha abaixo e publique. É só isso.
  // Quem usa: portal (index.html), dash.html + sem-cashback.js (aba do CRIA e do Integra, textos), ficha.html,
  // celular.html/celular.js e gestao/acessos.html.
  var CASHBACK_ATE = '2026-12-26T00:00:00-03:00';
  // Prévia: abrir qualquer página com ?semcash=1 mostra só para aquela aba como fica depois da virada.
  var previa = false;
  try {
    if (/[?&]semcash=1\b/.test(location.search)) sessionStorage.setItem('leiteSemCash', '1');
    previa = sessionStorage.getItem('leiteSemCash') === '1';
  } catch (e) {}
  function cashOculto() { return previa || (!!CASHBACK_ATE && Date.now() >= Date.parse(CASHBACK_ATE)); }
  if (cashOculto()) delete CATALOGO.cashback;
  // Tira o Cashback da liberação entregue às telas. A chave fica em d.baseCompras: a versão celular ainda lê dali
  // as compras de cada cliente (sem mostrar nada de cashback).
  function semCash(d) {
    if (!d || !d.dashs || !d.dashs.cashback || !cashOculto()) return d;
    var n = {}, k;
    for (k in d) n[k] = d[k];
    n.dashs = {};
    for (k in d.dashs) if (k !== 'cashback') n.dashs[k] = d.dashs[k];
    n.baseCompras = d.dashs.cashback;
    return n;
  }

  g.LeiteDashs = { CATALOGO: CATALOGO, cashOculto: cashOculto,
    getKeys: function (cb, fresh) { getKeys(function (e, d) { cb(e, semCash(d)); }, fresh); }, decrypt: decrypt, semHub: semHub,
    limpar: function () { try { sessionStorage.removeItem(CACHE_KEY); } catch (e) {} } };
})(window);
