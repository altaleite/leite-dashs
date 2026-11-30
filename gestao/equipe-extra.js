/* Equipe Leite — extras do portal (não existiam no GPT):
 *  1) Excluir pessoa (no cadastro individual, com confirmação em 2 cliques).
 *  2) Organograma visual do Leite, de cima para baixo, e a lista de quem ainda
 *     está sem liderança, com um seletor para definir na hora.
 *  3) Foto de cada pessoa (no cadastro), nos cartões e no organograma, e o botão
 *     "Trazer fotos do Hub", que copia as fotos já salvas no Alta CRIA Hub.
 * A tela original chama window.glAposRender(data, ctx) ao fim de cada render. */
(function (g) {
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var iniciais = function (n) { return String(n || '').split(' ').filter(Boolean).filter(function (p, i, a) { return i === 0 || i === a.length - 1; }).map(function (p) { return p[0]; }).join('').toUpperCase(); };
  var ctx = null, dados = [];

  var css = document.createElement('style');
  css.textContent =
    '.gl-excluir{background:#fff !important;color:#b0413e !important;border:1px solid #e7b9b7 !important;margin-left:auto}' +
    '.gl-excluir.gl-confirma{background:#b0413e !important;color:#fff !important;border-color:#b0413e !important}' +
    '.gl-og{overflow-x:auto;padding:8px 0 18px}' +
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
    '.gl-card b{font-size:13px;line-height:1.25}.gl-card span{font-size:11.5px;color:#61778d;line-height:1.25}' +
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
    function no(p, nivel, vistos) {
      if (vistos[p.id]) return '';
      vistos[p.id] = 1;
      var f = filhos(p.id);
      return '<li><button type="button" class="gl-card gl-n' + Math.min(nivel, 2) + '" data-gl-abrir="' + esc(p.id) + '"><span class="gl-av">' + av(p) + '</span><b>' + esc(p.name) + '</b><span>' + esc(p.role || p.area || 'Cargo a definir') + '</span></button>' +
        (f.length ? '<ul>' + f.map(function (c) { return no(c, nivel + 1, vistos); }).join('') + '</ul>' : '') + '</li>';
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
  function av(p) { return p && p.foto ? '<img src="' + esc(p.foto) + '" alt="">' : esc(iniciais(p && p.name)); }

  // Mesmo tratamento do Hub: recorte quadrado no centro, 160px, JPEG.
  function reduzFoto(file) {
    return new Promise(function (ok, no) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var n = 160, c = document.createElement('canvas'), m = Math.min(img.width, img.height);
        c.width = c.height = n;
        c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, n, n);
        URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { no(new Error('Não consegui ler esta imagem.')); };
      img.src = u;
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
      (p.foto ? '<button type="button" class="btn secondary" id="glFotoTirar">Remover</button>' : '') + '</div><small>A foto aparece nos cartões e no organograma.</small></div>';
    var fim = function (msg) { return ctx.load().then(function () { g.glEditando = dados.filter(function (x) { return x.id === p.id; })[0] || p; blocoFoto(); aviso(msg); }); };
    var erro = function (e) { document.getElementById('error').textContent = e.message; };
    document.getElementById('glFotoTrocar').onclick = function () {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = function () {
        var f = inp.files[0]; if (!f) return;
        document.getElementById('glFotoTrocar').textContent = 'Enviando…';
        reduzFoto(f).then(function (d) { return salvarFoto(p.id, d); }).then(function () { return fim('Foto de ' + p.name + ' salva.'); }).catch(function (e) { blocoFoto(); erro(e); });
      };
      inp.click();
    };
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

  function aviso(t) { var f = document.getElementById('feedback'); if (f) f.textContent = t; }

  // Botão Excluir no cadastro individual (2 cliques, sem caixa de diálogo do navegador).
  function prepararExcluir() {
    var b = document.getElementById('glExcluir'); if (!b) return;
    var normal = function () { b.classList.remove('gl-confirma'); b.textContent = 'Excluir pessoa'; b.disabled = false; };
    var obs = new MutationObserver(function () {
      var ed = document.getElementById('editor');
      if (!ed.classList.contains('hidden')) { b.style.display = g.glEditando ? '' : 'none'; normal(); blocoFoto(); }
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
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', prepararExcluir); else prepararExcluir();
})(window);
