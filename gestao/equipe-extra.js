/* Equipe Leite — extras do portal (não existiam no GPT):
 *  1) Excluir pessoa (no cadastro individual, com confirmação em 2 cliques).
 *  2) Organograma visual do Leite, de cima para baixo, e a lista de quem ainda
 *     está sem liderança, com um seletor para definir na hora.
 *  3) Foto de cada pessoa (no cadastro), nos cartões e no organograma, e o botão
 *     "Trazer fotos do Hub", que copia as fotos já salvas no Alta CRIA Hub.
 *     Ao escolher ou ajustar a foto, abre um recorte para arrastar e dar zoom.
 *  4) Local = Estado e depois Cidade (todas do Brasil, gestao/municipios.json, IBGE).
 * A tela original chama window.glAposRender(data, ctx) ao fim de cada render. */
(function (g) {
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var iniciais = function (n) { return String(n || '').split(' ').filter(Boolean).filter(function (p, i, a) { return i === 0 || i === a.length - 1; }).map(function (p) { return p[0]; }).join('').toUpperCase(); };
  var ctx = null, dados = [];

  var css = document.createElement('style');
  css.textContent =
    '.gl-excluir{background:#fff !important;color:#b0413e !important;border:1px solid #e7b9b7 !important;margin-left:auto}' +
    '.gl-excluir.gl-confirma{background:#b0413e !important;color:#fff !important;border-color:#b0413e !important}' +
    '.gl-og{overflow-x:auto;padding:8px 0 18px}.gl-og>ul{width:max-content;margin:0 auto}' +
    '.gl-og ul{display:flex;justify-content:center;margin:0;padding:22px 0 0;position:relative;list-style:none}' +
    '.gl-og>ul{padding-top:0}' +
    '.gl-og li{position:relative;padding:22px 7px 0;text-align:center;flex:0 0 auto}' +
    '.gl-og>ul>li{padding-top:0}' +
    '.gl-og li::before,.gl-og li::after{content:"";position:absolute;top:0;right:50%;width:50%;height:22px;border-top:2px solid #c9dceb}' +
    '.gl-og li::after{right:auto;left:50%;border-left:2px solid #c9dceb}' +
    '.gl-og li:only-child::before,.gl-og li:only-child::after{display:none}.gl-og li:only-child{padding-top:22px}' +
    '.gl-og>ul>li:only-child{padding-top:0}' +
    '.gl-og li:first-child::before,.gl-og li:last-child::after{border:0 none}' +
    '.gl-og li:last-child::before{border-right:2px solid #c9dceb;border-radius:0 8px 0 0}' +
    '.gl-og li:first-child::after{border-radius:8px 0 0 0}' +
    '.gl-og ul ul::before{content:"";position:absolute;top:0;left:50%;height:22px;border-left:2px solid #c9dceb}' +
    '.gl-card{display:inline-flex;flex-direction:column;align-items:center;gap:4px;width:150px;padding:12px 10px;background:#fff;border:1px solid #dce6ef;border-top:4px solid #0875b7;border-radius:12px;cursor:pointer;font:inherit;color:#17334f;box-shadow:0 2px 8px rgba(16,61,112,.06)}' +
    '.gl-card:hover{box-shadow:0 8px 20px rgba(16,61,112,.14)}' +
    '.gl-card .gl-av{width:38px;height:38px;border-radius:50%;background:#e5f0f9;color:#0869a8;display:grid;place-items:center;font-weight:700;font-size:14px}' +
    '.gl-card .gl-tx{display:flex;flex-direction:column;gap:2px;min-width:0}' +
    '.gl-card b{font-size:13px;line-height:1.25}.gl-card .gl-tx span{font-size:11.5px;color:#61778d;line-height:1.25}' +
    /* Quem não tem equipe abaixo fica empilhado (coluna), para o organograma caber na largura da tela. */
    /* Quem responde ao mesmo líder e não tem equipe fica numa caixa (irmãos), nunca em fila (não parece cadeia). */
    '.gl-og ul.gl-pilha{flex-direction:column;align-items:stretch;gap:6px;margin-top:22px;padding:8px;background:#f5f8fb;border:1px dashed #b9cfe2;border-radius:12px}' +
    '.gl-og ul.gl-pilha::before{top:-23px}' +
    '.gl-og ul.gl-pilha>li{padding:0}' +
    '.gl-og ul.gl-pilha>li::before,.gl-og ul.gl-pilha>li::after{display:none}' +
    '.gl-og ul.gl-pilha.gl-2col{display:grid;grid-template-columns:repeat(2,auto);gap:6px}' +
    '.gl-og li.gl-grupo>ul.gl-pilha{margin-top:0}.gl-og li.gl-grupo>ul.gl-pilha::before{display:none}' +
    '.gl-og .gl-pilha .gl-card{flex-direction:row;text-align:left;width:196px;padding:8px 10px;gap:9px;border-top-width:1px;border-left:4px solid #3aa6dd}' +
    '.gl-og .gl-pilha .gl-card .gl-av{width:32px;height:32px;font-size:12px;flex:0 0 auto}' +
    '.gl-og .gl-pilha .gl-card.gl-n0,.gl-og .gl-pilha .gl-card.gl-n1{border-left-color:#0875b7}' +
    /* Tela estreita (celular): o organograma vira uma lista em árvore, de cima para baixo. */
    '.gl-og.gl-vert>ul{width:auto;padding-left:0}' +
    '.gl-og.gl-vert ul,.gl-og.gl-vert ul.gl-pilha,.gl-og.gl-vert ul.gl-pilha.gl-2col{display:block;padding:0 0 0 24px;margin:0;background:none;border:0;border-radius:0}' +
    '.gl-og.gl-vert ul ul::before,.gl-og.gl-vert ul li::after{display:none}' +
    '.gl-og.gl-vert ul li{padding:8px 0 0;text-align:left}' +
    '.gl-og.gl-vert ul li::before{display:block;top:0;left:-14px;right:auto;width:12px;height:30px;border:0;border-left:2px solid #c9dceb;border-bottom:2px solid #c9dceb;border-radius:0 0 0 7px}' +
    '.gl-og.gl-vert ul li:not(:last-child)::after{display:block;content:"";position:absolute;top:0;bottom:0;left:-14px;right:auto;width:0;height:auto;border:0;border-left:2px solid #c9dceb;border-radius:0}' +
    '.gl-og.gl-vert>ul>li::before,.gl-og.gl-vert>ul>li::after{display:none}' +
    '.gl-og.gl-vert ul li.gl-grupo{padding:0}.gl-og.gl-vert ul li.gl-grupo::before{display:none}.gl-og.gl-vert li.gl-grupo>ul{padding-left:0}' +
    '.gl-og.gl-vert .gl-card{flex-direction:row;text-align:left;width:auto;min-width:0;max-width:100%;padding:8px 10px;gap:9px}' +
    '.gl-og.gl-vert .gl-card .gl-av{width:32px;height:32px;font-size:12px;flex:0 0 auto}' +
    /* Recorte da foto */
    '.gl-corte{position:fixed;inset:0;z-index:9999;background:#15354fcc;display:flex;align-items:center;justify-content:center;padding:16px}' +
    '.gl-corte>div{background:#fff;border-radius:16px;padding:20px;width:100%;max-width:340px;box-shadow:0 20px 50px rgba(0,0,0,.3);text-align:center}' +
    '.gl-corte h3{margin:0 0 4px;font-size:17px;color:#17334f}.gl-corte p{margin:0 0 12px;font-size:13px;color:#61778d}' +
    '.gl-corte .gl-vis{position:relative;width:260px;height:260px;margin:0 auto;touch-action:none;cursor:grab;border-radius:12px;overflow:hidden;background:#fff}' +
    '.gl-corte .gl-vis:active{cursor:grabbing}.gl-corte canvas{display:block}' +
    '.gl-corte .gl-mask{position:absolute;inset:0;pointer-events:none;border-radius:12px;box-shadow:inset 0 0 0 999px rgba(21,53,79,.45);-webkit-mask:radial-gradient(circle at center,transparent 129px,#000 130px);mask:radial-gradient(circle at center,transparent 129px,#000 130px)}' +
    '.gl-corte .gl-zoom{display:flex;align-items:center;gap:10px;margin:14px 4px 4px;color:#61778d;font-weight:700}.gl-corte input[type=range]{flex:1;accent-color:#0875b7}' +
    '.gl-corte .gl-bts{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}' +
    '.gl-card.gl-n0{border-top-color:#103d70}.gl-card.gl-n1{border-top-color:#0875b7}.gl-card.gl-n2{border-top-color:#3aa6dd}' +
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
    var filhos = function (id) { return ativos.filter(function (p) { return p.managerId === id; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'pt-BR'); }); };
    var raizes = ativos.filter(function (p) { return !p.managerId || !porId[p.managerId]; });
    var comEquipe = raizes.filter(function (p) { return filhos(p.id).length; });
    var soltos = raizes.filter(function (p) { return !filhos(p.id).length; });
    var temEquipe = function (p) { return filhos(p.id).length > 0; };
    function cartao(p, nivel) {
      return '<button type="button" class="gl-card gl-n' + Math.min(nivel, 2) + '" data-gl-abrir="' + esc(p.id) + '"><span class="gl-av">' + av(p) + '</span><span class="gl-tx"><b>' + esc(p.name) + '</b><span>' + esc(p.role || 'Cargo a definir') + '</span></span></button>';
    }
    function pilha(lista, nivel, vistos) {
      lista.forEach(function (c) { vistos[c.id] = 1; });
      return '<ul class="gl-pilha' + (lista.length > 5 ? ' gl-2col' : '') + '">' + lista.map(function (c) { return '<li>' + cartao(c, nivel) + '</li>'; }).join('') + '</ul>';
    }
    function no(p, nivel, vistos) {
      if (vistos[p.id]) return '';
      vistos[p.id] = 1;
      var f = filhos(p.id).filter(function (c) { return !vistos[c.id]; });
      if (!f.length) return '<li>' + cartao(p, nivel) + '</li>';
      var folhas = f.filter(function (c) { return !temEquipe(c); }), ramos = f.filter(temEquipe);
      if (!ramos.length) return '<li>' + cartao(p, nivel) + pilha(folhas, nivel + 1, vistos) + '</li>';
      var itens = (folhas.length ? '<li class="gl-grupo">' + pilha(folhas, nivel + 1, vistos) + '</li>' : '') +
        ramos.map(function (c) { return no(c, nivel + 1, vistos); }).join('');
      return '<li>' + cartao(p, nivel) + '<ul>' + itens + '</ul></li>';
    }
    var arvore = comEquipe.length
      ? '<div class="gl-og"><ul>' + comEquipe.map(function (p) { return no(p, 0, {}); }).join('') + '</ul></div>'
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
  function caber() {
    var og = document.querySelector('#orgChart .gl-og'); if (!og) return;
    var arv = og.firstChild; og.classList.remove('gl-vert'); arv.style.zoom = '';
    var cabe = og.clientWidth, usa = arv.offsetWidth;
    if (!cabe || usa <= cabe) return;
    var z = (cabe - 2) / usa;
    if (z >= 0.72) arv.style.zoom = z.toFixed(3); else og.classList.add('gl-vert'); // muito apertado: vira lista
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
