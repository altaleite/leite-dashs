/* Equipe Leite — extras do portal (não existiam no GPT):
 *  1) Excluir pessoa (no cadastro individual, com confirmação em 2 cliques).
 *  2) Organograma visual do Leite, de cima para baixo, e a lista de quem ainda
 *     está sem liderança, com um seletor para definir na hora.
 *  3) Foto de cada pessoa (no cadastro), nos cartões e no organograma, e o botão
 *     "Trazer fotos do Hub", que copia as fotos já salvas no Alta CRIA Hub.
 *     Ao escolher ou ajustar a foto, abre um recorte para arrastar e dar zoom.
 *  4) Local = Estado e depois Cidade (todas do Brasil, gestao/municipios.json, IBGE).
 *  5) Só leitura para quem não é gestor (Fael, 02/12/2026: Distrital vê a Equipe Leite,
 *     sem editar). A tela abre travada e só destrava quando o login confirma Gestor/Gerente.
 *     Quem decide de verdade é o servidor (Gestao.gs): Distrital só consegue LER a equipe.
 * A tela original chama window.glAposRender(data, ctx) ao fim de cada render. */
(function (g) {
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var iniciais = function (n) { return String(n || '').split(' ').filter(Boolean).filter(function (p, i, a) { return i === 0 || i === a.length - 1; }).map(function (p) { return p[0]; }).join('').toUpperCase(); };
  var ctx = null, dados = [];

  /* ---------- 5) só leitura ---------- */
  var raiz = document.documentElement;
  raiz.classList.add('gl-leitura');   // trava até confirmar que é gestor
  var cssL = document.createElement('style');
  cssL.textContent =
    '.gl-leitura #add,.gl-leitura #glHub,.gl-leitura a[href="/api/backup"],.gl-leitura #members [data-edit],' +
    '.gl-leitura .gl-pend,.gl-leitura #editor,.gl-leitura #glExcluir{display:none !important}' +
    '.gl-leitura .gl-card{cursor:default}.gl-leitura .gl-card:hover{box-shadow:0 2px 8px rgba(16,61,112,.06);border-color:#dce6ef}' +
    // na barra do topo, só o Início e a Equipe (as outras ferramentas são só da gestão)
    '.gl-leitura #gl-topo a:not(.gl-inicio):not(.gl-atual){display:none}';
  (document.head || raiz).appendChild(cssL);
  // nada de abrir o cadastro (cartões e organograma) enquanto estiver só leitura
  document.addEventListener('click', function (e) {
    if (!raiz.classList.contains('gl-leitura')) return;
    var alvo = e.target && e.target.closest && e.target.closest('[data-edit],[data-gl-abrir],#add,#glHub,a[href="/api/backup"]');
    if (alvo) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  function aplicarPerfil(perfil) {
    var gestor = /^(gestor|gerente|coorden)/i.test(perfil || '');
    raiz.classList.toggle('gl-leitura', !gestor);
    if (gestor) return;
    var textos = function () {
      var ac = document.querySelector('header .access'); if (ac) ac.textContent = 'Somente leitura';
      var tx = document.querySelector('#organization > p.muted'); if (tx) tx.textContent = 'Estrutura de reporte do departamento.';
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', textos); else textos();
  }
  (function perfil() {
    try {   // mesma liberação que o portal já buscou (dashs.js guarda por 30 min nesta aba)
      var c = JSON.parse(sessionStorage.getItem('leiteDashs.chaves.v2') || 'null');
      if (c && c.ate > Date.now() && c.data) return aplicarPerfil(c.data.perfil);
    } catch (e) {}
    var s = g.LeiteAuth && LeiteAuth.getSession();
    if (!s) return aplicarPerfil('');
    fetch(LeiteAuth.APPS_SCRIPT_URL + '?action=dash_keys&email=' + encodeURIComponent(s.email) + '&token=' + encodeURIComponent(s.token) +
      '&expires=' + encodeURIComponent(s.expires)).then(function (r) { return r.json(); })
      .then(function (d) { aplicarPerfil(d && d.ok ? d.perfil : ''); }, function () { aplicarPerfil(''); });
  })();

  var css = document.createElement('style');
  css.textContent =
    '.gl-excluir{background:#fff !important;color:#b0413e !important;border:1px solid #e7b9b7 !important;margin-left:auto}' +
    '.gl-excluir.gl-confirma{background:#b0413e !important;color:#fff !important;border-color:#b0413e !important}' +
    /* Organograma: todos os cartões do mesmo tamanho. Topo -> quem responde direto ao topo, lado a lado ->
       abaixo de cada um, a sua equipe em lista com trilho à esquerda. Em tela estreita, tudo vira lista. */
    '.gl-og{padding:8px 0 18px;overflow:hidden}.gl-og .gl-arv{width:max-content;margin:0 auto}.gl-og .gl-arv+.gl-arv{margin-top:34px}' +
    '.gl-card{display:flex;align-items:center;gap:10px;width:212px;height:84px;box-sizing:border-box;padding:10px 12px;background:#fff;border:1px solid #dce6ef;border-left:4px solid #3aa6dd;border-radius:12px;cursor:pointer;font:inherit;color:#17334f;text-align:left;box-shadow:0 2px 8px rgba(16,61,112,.06)}' +
    '.gl-card:hover{box-shadow:0 8px 20px rgba(16,61,112,.14);border-color:#b9cfe2}' +
    '.gl-card .gl-av{width:44px;height:44px;flex:0 0 auto;border-radius:50%;background:#e5f0f9;color:#0869a8;display:grid;place-items:center;font-weight:700;font-size:15px;overflow:hidden}' +
    '.gl-card .gl-tx{display:flex;flex-direction:column;gap:3px;min-width:0}' +
    '.gl-card b,.gl-card .gl-tx span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.gl-card b{font-size:13px;line-height:1.2}.gl-card .gl-tx span{font-size:11.5px;color:#61778d;line-height:1.2}' +
    '.gl-card.gl-n0{border-left-color:#103d70;background:#f3f7fc}.gl-card.gl-n1{border-left-color:#0875b7}' +
    '.gl-topo{position:relative;width:238px;margin:0 auto;padding-bottom:22px}' +
    '.gl-topo::after{content:"";position:absolute;bottom:0;left:106px;height:22px;border-left:2px solid #c9dceb}' +
    '.gl-cols{display:grid;grid-auto-flow:column;grid-auto-columns:254px;justify-content:center}' +
    '.gl-col{position:relative;padding:22px 8px 0}' +
    '.gl-col::before{content:"";position:absolute;top:0;left:0;right:0;border-top:2px solid #c9dceb}' +
    '.gl-col:first-child::before{left:114px}.gl-col:last-child::before{right:140px}.gl-col:only-child::before{display:none}' +
    '.gl-col::after{content:"";position:absolute;top:0;left:114px;height:22px;border-left:2px solid #c9dceb}' +
    '.gl-lst{list-style:none;margin:0;padding:0 0 0 26px}' +
    '.gl-lst li{position:relative;padding-top:10px}' +
    '.gl-lst li::before{content:"";position:absolute;left:-13px;top:0;width:11px;height:52px;border-left:2px solid #c9dceb;border-bottom:2px solid #c9dceb;border-radius:0 0 0 8px}' +
    '.gl-lst li:not(:last-child)::after{content:"";position:absolute;left:-13px;top:0;bottom:0;border-left:2px solid #c9dceb}' +
    '.gl-og.gl-vert .gl-arv{width:auto;max-width:100%}' +
    /* Equipe grande (mais de 4): bloco largo abaixo da linha, com a liderança (ex.: coordenação) separada. */
    '.gl-cols{align-items:stretch}.gl-col{padding-bottom:16px}.gl-desce{display:flex;flex-direction:column}.gl-desce .gl-fio{flex:1;min-height:22px;margin-left:105px;border-left:2px solid #c9dceb}' +
    '.gl-bloco{margin:0 auto;box-sizing:border-box;border:1px solid #dce6ef;border-radius:14px;background:#f7fafd;padding:14px 16px 18px}' +
    '.gl-bloco+.gl-bloco{margin-top:16px}' +
    '.gl-bh{display:flex;align-items:center;justify-content:center;gap:8px;font-size:13.5px;color:#17334f;margin-bottom:12px}' +
    '.gl-bh .gl-av{width:28px;height:28px;border-radius:50%;background:#e5f0f9;color:#0869a8;display:grid;place-items:center;font-weight:700;font-size:11px;overflow:hidden}' +
    '.gl-rot{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#61778d;text-align:center;margin:4px 0 8px}' +
    '.gl-gr+.gl-gr{margin-top:14px;padding-top:12px;border-top:1px dashed #c9dceb}' +
    '.gl-grid{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}.gl-grid>div{display:flex;flex-direction:column}' +
    /* Recorte da foto */
    '.gl-corte{position:fixed;inset:0;z-index:9999;background:#15354fcc;display:flex;align-items:center;justify-content:center;padding:16px}' +
    '.gl-corte>div{background:#fff;border-radius:16px;padding:20px;width:100%;max-width:340px;box-shadow:0 20px 50px rgba(0,0,0,.3);text-align:center}' +
    '.gl-corte h3{margin:0 0 4px;font-size:17px;color:#17334f}.gl-corte p{margin:0 0 12px;font-size:13px;color:#61778d}' +
    '.gl-corte .gl-vis{position:relative;width:260px;height:260px;margin:0 auto;touch-action:none;cursor:grab;border-radius:12px;overflow:hidden;background:#fff}' +
    '.gl-corte .gl-vis:active{cursor:grabbing}.gl-corte canvas{display:block}' +
    '.gl-corte .gl-mask{position:absolute;inset:0;pointer-events:none;border-radius:12px;box-shadow:inset 0 0 0 999px rgba(21,53,79,.45);-webkit-mask:radial-gradient(circle at center,transparent 129px,#000 130px);mask:radial-gradient(circle at center,transparent 129px,#000 130px)}' +
    '.gl-corte .gl-zoom{display:flex;align-items:center;gap:10px;margin:14px 4px 4px;color:#61778d;font-weight:700}.gl-corte input[type=range]{flex:1;accent-color:#0875b7}' +
    '.gl-corte .gl-bts{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}' +
    '.gl-pend{margin-top:22px;border-top:1px solid #dce6ef;padding-top:18px}' +
    '.gl-pend h3{margin:0 0 4px;font-size:16px}' +
    '.gl-linhas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}' +
    '.gl-linha{display:flex;align-items:center;gap:10px;background:#f5f8fb;border:1px solid #dce6ef;border-radius:10px;padding:8px 10px}' +
    '.gl-linha b{flex:1;font-size:13.5px}.gl-linha select{max-width:55%;padding:7px 8px;border:1px solid #c9d7e3;border-radius:8px;font:inherit;font-size:13px;background:#fff;color:#17334f}' +
    '.gl-vazio{color:#667e91;font-size:14px;background:#f5f8fb;border:1px dashed #c9d7e3;border-radius:10px;padding:16px;text-align:center}' +
    '.gl-av img,.avatar img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}.avatar{overflow:hidden}' +
    '.gl-foto{display:flex;align-items:center;gap:14px;margin:0 0 16px;padding:12px;background:#f5f8fb;border:1px solid #dce6ef;border-radius:12px}' +
    '.gl-foto .gl-fav{width:64px;height:64px;border-radius:50%;background:#e5f0f9;color:#0869a8;display:grid;place-items:center;font-weight:700;font-size:20px;overflow:hidden;flex:0 0 auto}' +
    '.gl-foto .gl-fav img{width:100%;height:100%;object-fit:cover}.gl-foto .gl-fbt{display:flex;gap:8px;flex-wrap:wrap}.gl-foto small{display:block;color:#61778d;margin-top:4px}' +
    '@media(max-width:700px){.gl-linhas{grid-template-columns:1fr}.gl-linha{flex-wrap:wrap}.gl-linha select{max-width:100%;width:100%}}';
  document.head.appendChild(css);

  function organograma(el) {
    var ativos = dados.filter(function (p) { return p.status === 'Ativo'; });
    var porId = {}; ativos.forEach(function (p) { porId[p.id] = p; });
    var lider = function (p) { return /coorden|gerente|supervis|l[ií]der|head/i.test(p.role || ''); };
    var filhos = function (id) { return ativos.filter(function (p) { return p.managerId === id; }).sort(function (a, b) { return (lider(b) - lider(a)) || a.name.localeCompare(b.name, 'pt-BR'); }); };
    var raizes = ativos.filter(function (p) { return !p.managerId || !porId[p.managerId]; });
    var comEquipe = raizes.filter(function (p) { return filhos(p.id).length; });
    var soltos = raizes.filter(function (p) { return !filhos(p.id).length; });
    function cartao(p, nivel) {
      return '<button type="button" class="gl-card gl-n' + Math.min(nivel, 2) + '" data-gl-abrir="' + esc(p.id) + '" title="' + esc(p.name + (p.role ? ' · ' + p.role : '')) + '"><span class="gl-av">' + av(p) + '</span><span class="gl-tx"><b>' + esc(p.name) + '</b><span>' + esc(p.role || 'Cargo a definir') + '</span></span></button>';
    }
    // Cartão e, embaixo, a equipe em lista (recursivo).
    function lista(p, nivel, vistos) {
      vistos[p.id] = 1;
      var f = filhos(p.id).filter(function (c) { return !vistos[c.id]; });
      f.forEach(function (c) { vistos[c.id] = 1; });
      return cartao(p, nivel) + (f.length ? '<ul class="gl-lst">' + f.map(function (c) { delete vistos[c.id]; return '<li>' + lista(c, nivel + 1, vistos) + '</li>'; }).join('') + '</ul>' : '');
    }
    var cols = 0;
    var GRANDE = 4;
    var grade = comEquipe.map(function (r) {
      var vistos = {}; vistos[r.id] = 1;
      var f = filhos(r.id); cols = Math.max(cols, f.length);
      f.forEach(function (c) { vistos[c.id] = 1; });
      var blocos = [], largura = f.length * 254 - 16;
      var colunas = f.map(function (c) {
        delete vistos[c.id];
        var eq = filhos(c.id).filter(function (x) { return !vistos[x.id]; });
        if (eq.length <= GRANDE) return '<div class="gl-col">' + lista(c, 1, vistos) + '</div>';
        // Equipe grande: vai para um bloco largo abaixo, ligado por um fio; liderança separada do resto.
        vistos[c.id] = 1; eq.forEach(function (x) { vistos[x.id] = 1; });
        var lid = eq.filter(lider), resto = eq.filter(function (x) { return !lider(x); });
        var grupo = function (rot, gente) {
          return gente.length ? '<div class="gl-gr"><div class="gl-rot">' + rot + '</div><div class="gl-grid">' +
            gente.map(function (x) { delete vistos[x.id]; return '<div>' + lista(x, 2, vistos) + '</div>'; }).join('') + '</div></div>' : '';
        };
        var rotLid = lid.every(function (x) { return /coorden/i.test(x.role); }) ? 'Coordenação' : 'Liderança';
        blocos.push('<div class="gl-bloco" style="width:' + largura + 'px"><div class="gl-bh"><span class="gl-av">' + av(c) + '</span><span>Equipe de <b>' + esc(c.name) + '</b></span></div>' +
          grupo(rotLid, lid) + grupo(lid.length ? 'Equipe' : '', resto) + '</div>');
        return '<div class="gl-col' + (blocos.length === 1 ? ' gl-desce' : '') + '">' + cartao(c, 1) + (blocos.length === 1 ? '<div class="gl-fio"></div>' : '') + '</div>';
      });
      return '<div class="gl-arv"><div class="gl-topo">' + cartao(r, 0) + '</div><div class="gl-cols">' + colunas.join('') + '</div>' + blocos.join('') + '</div>';
    }).join('');
    var emLista = comEquipe.map(function (r) { return '<div class="gl-arv">' + lista(r, 0, {}) + '</div>'; }).join('');
    formas = { grade: grade, lista: emLista, larg: cols * 254 };
    var arvore = comEquipe.length
      ? '<div class="gl-og"></div>'
      : '<p class="gl-vazio">O organograma aparece aqui assim que você definir quem responde a quem. Use a lista abaixo.</p>';
    var opcoes = function (p) {
      return '<option value="">Responde a… (a definir)</option>' + ativos.filter(function (x) { return x.id !== p.id; })
        .map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === p.managerId ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('');
    };
    var pend = soltos.length
      ? '<div class="gl-pend"><h3>Sem liderança definida (' + soltos.length + ')</h3><p class="muted">Escolha a quem cada pessoa responde. Quem está no topo (por exemplo, o gerente do Leite) pode ficar sem superior.</p><div class="gl-linhas">' +
        soltos.map(function (p) { return '<div class="gl-linha"><b>' + esc(p.name) + '</b><select data-gl-lider="' + esc(p.id) + '">' + opcoes(p) + '</select></div>'; }).join('') + '</div></div>'
      : '';
    el.innerHTML = arvore + pend;
    caber();
    Array.prototype.forEach.call(el.querySelectorAll('[data-gl-abrir]'), function (b) {
      b.onclick = function () { ctx.open(dados.filter(function (x) { return x.id === b.getAttribute('data-gl-abrir'); })[0]); };
    });
    Array.prototype.forEach.call(el.querySelectorAll('[data-gl-lider]'), function (s) {
      s.onchange = function () {
        var p = dados.filter(function (x) { return x.id === s.getAttribute('data-gl-lider'); })[0];
        var rec = {}; ['id', 'name', 'email', 'phone', 'role', 'area', 'city', 'status'].forEach(function (k) { rec[k] = p[k] || ''; });
        rec.managerId = s.value; s.disabled = true;
        ctx.api({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(rec) })
          .then(function () { return ctx.load(); })
          .then(function () { aviso('Liderança de ' + p.name + ' salva.'); }, function (e) { s.disabled = false; aviso(e.message); });
      };
    });
  }
  // Encolhe o organograma até caber na largura da tela (sem rolar para o lado).
  var formas = null;
  function caber() {
    var og = document.querySelector('#orgChart .gl-og'); if (!og || !formas) return;
    var cabe = og.clientWidth;
    if (!cabe) return; // aba escondida: desenha ao abrir
    var usar = cabe >= formas.larg * 0.7 ? 'grade' : 'lista';
    if (og.getAttribute('data-forma') !== usar) {
      og.innerHTML = formas[usar]; og.setAttribute('data-forma', usar); og.classList.toggle('gl-vert', usar === 'lista');
      Array.prototype.forEach.call(og.querySelectorAll('[data-gl-abrir]'), function (b) {
        b.onclick = function () { ctx.open(dados.filter(function (x) { return x.id === b.getAttribute('data-gl-abrir'); })[0]); };
      });
    }
    var arvs = og.querySelectorAll('.gl-arv');
    Array.prototype.forEach.call(arvs, function (a) {
      a.style.zoom = '';
      if (usar === 'grade' && a.offsetWidth > cabe) a.style.zoom = ((cabe - 2) / a.offsetWidth).toFixed(3);
    });
  }
  g.addEventListener('resize', caber);
  function av(p) { return p && p.foto ? '<img src="' + esc(p.foto) + '" alt="">' : esc(iniciais(p && p.name)); }

  // Recorte: a pessoa arrasta a foto e dá zoom; sai um JPEG quadrado de 200px.
  function lerImagem(src) {
    return new Promise(function (ok, no) {
      var img = new Image();
      img.onload = function () { ok(img); };
      img.onerror = function () { no(new Error('Não consegui ler esta imagem.')); };
      img.src = src;
    });
  }
  function recortar(img, nome) {
    return new Promise(function (ok) {
      var V = 260, N = 200, w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      var cobre = Math.max(V / w, V / h), cabe = Math.min(V / w, V / h);
      var min = Math.min(cabe, cobre), max = cobre * 5, s = cobre, x = (V - w * s) / 2, y = (V - h * s) / 2;
      var box = document.createElement('div'); box.className = 'gl-corte'; box.id = 'glCorte';
      box.innerHTML = '<div role="dialog" aria-label="Enquadrar foto"><h3>Enquadrar foto</h3><p>' + esc(nome ? 'Foto de ' + nome + '. ' : '') + 'Arraste para posicionar e use o zoom.</p>' +
        '<div class="gl-vis"><canvas width="' + V + '" height="' + V + '"></canvas><div class="gl-mask"></div></div>' +
        '<label class="gl-zoom"><span>−</span><input type="range" min="0" max="1000" step="1" aria-label="Zoom"><span>+</span></label>' +
        '<div class="gl-bts"><button type="button" class="btn secondary" data-a="nao">Cancelar</button><button type="button" class="btn" data-a="sim">Salvar foto</button></div></div>';
      document.body.appendChild(box);
      var cv = box.querySelector('canvas'), c2 = cv.getContext('2d'), rg = box.querySelector('input'), vis = box.querySelector('.gl-vis');
      var deS = function (v) { return min * Math.pow(max / min, v / 1000); }, paraS = function (z) { return Math.round(1000 * Math.log(z / min) / Math.log(max / min)); };
      function prende() {
        var lw = w * s, lh = h * s;
        x = lw >= V ? Math.min(0, Math.max(V - lw, x)) : (V - lw) / 2;
        y = lh >= V ? Math.min(0, Math.max(V - lh, y)) : (V - lh) / 2;
      }
      function desenha(ctx2, k) { ctx2.fillStyle = '#fff'; ctx2.fillRect(0, 0, V * k, V * k); ctx2.imageSmoothingQuality = 'high'; ctx2.drawImage(img, x * k, y * k, w * s * k, h * s * k); }
      function zoom(nova, cx, cy) {
        nova = Math.max(min, Math.min(max, nova)); cx = cx == null ? V / 2 : cx; cy = cy == null ? V / 2 : cy;
        x = cx - (cx - x) * nova / s; y = cy - (cy - y) * nova / s; s = nova; prende(); desenha(c2, 1); rg.value = paraS(s);
      }
      rg.value = paraS(s); prende(); desenha(c2, 1);
      rg.oninput = function () { zoom(deS(+rg.value)); };
      vis.addEventListener('wheel', function (e) { e.preventDefault(); var r = vis.getBoundingClientRect(); zoom(s * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
      var arr = null;
      vis.onpointerdown = function (e) { arr = { px: e.clientX, py: e.clientY, x: x, y: y }; vis.setPointerCapture(e.pointerId); };
      vis.onpointermove = function (e) { if (!arr) return; x = arr.x + e.clientX - arr.px; y = arr.y + e.clientY - arr.py; prende(); desenha(c2, 1); };
      vis.onpointerup = vis.onpointercancel = function () { arr = null; };
      var fecha = function (v) { box.remove(); document.removeEventListener('keydown', tecla, true); ok(v); };
      var tecla = function (e) { if (e.key === 'Escape') { e.stopPropagation(); fecha(null); } };
      document.addEventListener('keydown', tecla, true);
      box.querySelector('[data-a=nao]').onclick = function () { fecha(null); };
      box.querySelector('[data-a=sim]').onclick = function () {
        var out = document.createElement('canvas'); out.width = out.height = N; desenha(out.getContext('2d'), N / V);
        var q = 0.85, d = out.toDataURL('image/jpeg', q);
        while (d.length > 44000 && q > 0.4) { q -= 0.1; d = out.toDataURL('image/jpeg', q); }
        fecha(d);
      };
    });
  }
  function salvarFoto(id, foto) {
    return fetch('/api/team/foto', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: id, foto: foto }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Não foi possível salvar a foto.'); return j; }); });
  }

  // Bloco de foto no topo do cadastro individual (só ao editar uma pessoa que já existe).
  function blocoFoto() {
    var form = document.getElementById('form'), el = document.getElementById('glFoto');
    if (!el) { el = document.createElement('div'); el.id = 'glFoto'; el.className = 'gl-foto'; form.insertBefore(el, form.firstChild); }
    var p = g.glEditando;
    if (!p) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.innerHTML = '<div class="gl-fav">' + av(p) + '</div><div><div class="gl-fbt"><button type="button" class="btn secondary" id="glFotoTrocar">' + (p.foto ? 'Trocar foto' : 'Adicionar foto') + '</button>' +
      (p.foto ? '<button type="button" class="btn secondary" id="glFotoAjustar">Ajustar enquadramento</button><button type="button" class="btn secondary" id="glFotoTirar">Remover</button>' : '') + '</div><small>A foto aparece nos cartões e no organograma.</small></div>';
    var fim = function (msg) { return ctx.load().then(function () { g.glEditando = dados.filter(function (x) { return x.id === p.id; })[0] || p; blocoFoto(); aviso(msg); }); };
    var erro = function (e) { document.getElementById('error').textContent = e.message; };
    document.getElementById('glFotoTrocar').onclick = function () {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = function () {
        var f = inp.files[0]; if (!f) return;
        var u = URL.createObjectURL(f);
        lerImagem(u).then(function (img) { URL.revokeObjectURL(u); return recortar(img, p.name); }).then(enviar).catch(function (e) { blocoFoto(); erro(e); });
      };
      inp.click();
    };
    var enviar = function (d) {
      if (!d) return;
      document.getElementById('glFotoTrocar').textContent = 'Enviando…';
      return salvarFoto(p.id, d).then(function () { return fim('Foto de ' + p.name + ' salva.'); });
    };
    var aj = document.getElementById('glFotoAjustar');
    if (aj) aj.onclick = function () { lerImagem(p.foto).then(function (img) { return recortar(img, p.name); }).then(enviar).catch(function (e) { blocoFoto(); erro(e); }); };
    var t = document.getElementById('glFotoTirar');
    if (t) t.onclick = function () { salvarFoto(p.id, '').then(function () { return fim('Foto de ' + p.name + ' removida.'); }).catch(erro); };
  }

  // "Trazer fotos do Hub": usa a sessão do Alta CRIA Hub deste navegador (admin) e copia,
  // por e-mail ou nome, as fotos de quem ainda não tem foto aqui.
  var HUB_API = 'https://script.google.com/macros/s/AKfycbwRiEIMm6vdmcO4PW0G9Wke3DH4960vr8qWljWvK5EDuu81_TSBX_1figSTqlzRACZGDQ/exec';
  function sessaoHub() { try { var s = JSON.parse(localStorage.getItem('altaCriaHub.session') || 'null'); return s && s.token && (!s.expires || s.expires > Date.now()) ? s : null; } catch (e) { return null; } }
  var chave = function (v) { return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); };
  function botaoHub() {
    if (document.getElementById('glHub')) return;
    var add = document.getElementById('add'); if (!add) return;
    var b = document.createElement('button'); b.id = 'glHub'; b.type = 'button'; b.className = 'btn secondary'; b.textContent = 'Trazer fotos do Hub';
    b.title = 'Copia as fotos já salvas no Alta CRIA Hub para quem ainda não tem foto aqui';
    add.parentNode.insertBefore(b, add);
    b.onclick = function () {
      var s = sessaoHub();
      if (!s) { aviso('Entre no Alta CRIA Hub neste navegador (como admin) e volte aqui para trazer as fotos.'); return; }
      b.disabled = true; b.textContent = 'Buscando no Hub…';
      fetch(HUB_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'list_equipe', token: s.token }) })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!d.ok) throw new Error(d.error === 'sessao' ? 'Sua sessão do Hub venceu. Entre no Hub de novo.' : (d.error || 'O Hub não respondeu.'));
          var hub = (d.equipe || []).filter(function (h) { return /^data:image\//.test(h.foto || ''); });
          var fila = dados.filter(function (p) { return !p.foto; }).map(function (p) {
            var h = hub.filter(function (x) { return (p.email && chave(x.email) === chave(p.email)) || chave(x.nome) === chave(p.name); })[0];
            return h ? { p: p, foto: h.foto } : null;
          }).filter(Boolean);
          if (!fila.length) return aviso('Nenhuma foto nova no Hub para quem está sem foto aqui.');
          var feitos = 0;
          return fila.reduce(function (pr, it) { return pr.then(function () { b.textContent = 'Copiando ' + (++feitos) + ' de ' + fila.length + '…'; return salvarFoto(it.p.id, it.foto); }); }, Promise.resolve())
            .then(function () { return ctx.load(); }).then(function () { aviso(fila.length + ' foto(s) trazida(s) do Hub.'); });
        })
        .catch(function (e) { aviso(e.message); })
        .then(function () { b.disabled = false; b.textContent = 'Trazer fotos do Hub'; });
    };
  }

  // Local: Estado primeiro, depois a Cidade (todas do Brasil). Grava em "city" como "Cidade - UF".
  var MUN = null, munP = null;
  function municipios() {
    if (!munP) munP = fetch('municipios.json').then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (j) { MUN = j; return j; });
    return munP;
  }
  function opcao(v, t, sel) { return '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(t) + '</option>'; }
  function prepararLocal() {
    var uf = document.getElementById('glUF'), cid = document.getElementById('glCidade'), city = document.getElementById('city');
    if (!uf || !cid || !city) return;
    var atual = city.value || '', m = /^(.*\S)\s+[-\/]\s+([A-Z]{2})$/.exec(atual);
    var ufAt = m ? m[2] : '', cidAt = m ? m[1] : '';
    var cidades = function (sigla, escolhida, extra) {
      var lista = sigla && MUN && MUN[sigla] ? MUN[sigla].c : [];
      cid.disabled = !sigla;
      cid.innerHTML = (sigla ? opcao('', 'Escolha a cidade') : opcao('', 'Escolha o estado primeiro')) +
        (extra ? opcao(extra, extra + ' (atual)', true) : '') +
        lista.map(function (n) { return opcao(n, n, n === escolhida); }).join('');
    };
    municipios().then(function (M) {
      if (ufAt && !M[ufAt]) { ufAt = ''; }
      uf.innerHTML = opcao('', 'Escolha o estado') + Object.keys(M).map(function (k) { return opcao(k, M[k].nome + ' (' + k + ')', k === ufAt); }).join('');
      var conhecida = ufAt && M[ufAt].c.indexOf(cidAt) >= 0;
      cidades(ufAt, cidAt, atual && !conhecida ? atual : '');
    }, function () { uf.innerHTML = opcao('', 'Não consegui carregar os estados'); });
    uf.onchange = function () { city.value = ''; cidades(uf.value, ''); };
    cid.onchange = function () { city.value = cid.value ? (/ \(atual\)$/.test(cid.options[cid.selectedIndex].text) ? cid.value : cid.value + ' - ' + uf.value) : ''; };
  }

  function aviso(t) { var f = document.getElementById('feedback'); if (f) f.textContent = t; }

  // Botão Excluir no cadastro individual (2 cliques, sem caixa de diálogo do navegador).
  function prepararExcluir() {
    var b = document.getElementById('glExcluir'); if (!b) return;
    var normal = function () { b.classList.remove('gl-confirma'); b.textContent = 'Excluir pessoa'; b.disabled = false; };
    var obs = new MutationObserver(function () {
      var ed = document.getElementById('editor');
      if (!ed.classList.contains('hidden')) {
        if (!g.glEditando) { document.getElementById('city').value = ''; document.getElementById('area').value = ''; document.getElementById('status').value = 'Ativo'; }
        b.style.display = g.glEditando ? '' : 'none'; normal(); blocoFoto(); prepararLocal();
      }
    });
    obs.observe(document.getElementById('editor'), { attributes: true, attributeFilter: ['class'] });
    b.onclick = function () {
      var p = g.glEditando; if (!p) return;
      if (!b.classList.contains('gl-confirma')) { b.classList.add('gl-confirma'); b.textContent = 'Confirmar: excluir ' + p.name.split(' ')[0] + '?'; return; }
      b.disabled = true; b.textContent = 'Excluindo…';
      fetch('/api/team/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: p.id }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Não foi possível excluir.'); return j; }); })
        .then(function () { return ctx.load(); })
        .then(function () { document.getElementById('close').click(); aviso(p.name + ' foi excluído(a) da equipe.'); },
          function (e) { normal(); document.getElementById('error').textContent = e.message; });
    };
  }

  g.glAposRender = function (data, c) {
    dados = data; ctx = c;
    // Foto nos cartões do cadastro (a tela original desenha só as iniciais).
    Array.prototype.forEach.call(document.querySelectorAll('#members [data-edit]'), function (bt) {
      var p = data.filter(function (x) { return x.id === bt.getAttribute('data-edit'); })[0];
      var a = bt.closest('.person') && bt.closest('.person').querySelector('.avatar');
      if (p && p.foto && a) a.innerHTML = av(p);
    });
    botaoHub();
    var el = document.getElementById('orgChart'); if (el) organograma(el);
  };
  document.addEventListener('click', function (e) { if (e.target && e.target.id === 'orgTab') setTimeout(caber, 0); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', prepararExcluir); else prepararExcluir();
})(window);
