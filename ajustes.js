/* Dashs Leite Alta — "Salvar alteração" que vale para todos (pedido do Fael, 04/12/2026).
 *
 * Antes, o que se mudava à mão num dash ficava só no navegador de quem mudou (localStorage).
 * Agora: quem pode editar (Gestor, Gerente, Coordenação) clica em "Salvar alteração" no topo;
 * o servidor de login grava (tools/Ajustes.gs) e todo mundo que abrir o dash já vê a versão
 * salva. Quem não pode editar só vê.
 *
 * O que é salvo em cada dash:
 *   painel   -> phasing do Budget 2027 (motor de phasing, tools/painel/phasing.js)
 *   cria     -> % de budget, regras e tabelas do cashback, quantidade de VIPs
 *   integra  -> % de budget, regras e tabelas do cashback, cadastro de clientes (salva sozinho)
 *   cashback -> % de budget, regras e tabelas do cashback, junção de clientes
 * CRIA: cadastro de cliente NÃO é salvo aqui (o dono é o Alta CRIA Hub; hub-cria.js).
 * Integra (Fael, 08/12/2026): o Integra não tem Hub nem formulário; o cadastro dele (ficha,
 * tirar do projeto, prospectos, saídas) é salvo aqui, sozinho, a cada alteração de quem pode editar.
 *
 * Fluxo: dash.html chama Ajustes.buscar(id) junto com o download, Ajustes.aplicar(html, id, d)
 * antes de abrir e Ajustes.montarBotao(id, iframe, d) depois. */
(function (g) {
  var DASHS = { painel: 1, cria: 1, integra: 1, cashback: 1, altalyte: 1, colostro: 1 };
  var NOMES = {
    phasing_2027: 'phasing do Budget 2027', budget: '% de budget', cash_params: 'regras do cashback',
    cash_tabelas: 'tabelas de preço e estoque do cashback', vip: 'quantidade de VIPs', cash_merge: 'junção de clientes do cashback'
  };

  function pedir(corpo) {
    var s = (g.LeiteAuth && LeiteAuth.getSession()) || {};
    corpo.acao = 'ajustes'; corpo.email = s.email || ''; corpo.token = s.token || ''; corpo.expires = s.expires || '';
    return fetch(LeiteAuth.APPS_SCRIPT_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corpo)
    }).then(function (r) { return r.json(); });
  }

  // Nunca falha: sem servidor, o dash abre com a versão publicada.
  function buscarComum(id) {
    if (!DASHS[id]) return Promise.resolve(null);
    var t = new Promise(function (ok) { setTimeout(function () { ok({ ok: false, error: 'tempo' }); }, 20000); });
    return Promise.race([pedir({ op: 'ler', dash: id }), t]).then(function (d) {
      if (d && d.ok) return d;
      // Apps Script ainda sem o Ajustes.gs: segue como antes (só no navegador).
      return { ok: false, valores: {}, pode: false, erro: (d && (d.error || (d.body && d.body.error))) || 'sem resposta' };
    }, function () { return { ok: false, valores: {}, pode: false, erro: 'sem conexão' }; });
  }


  // Produtos só recebem o próprio recorte das metas, sem linhas de outras pastas.
  var META_IDS = { altalyte: ['alta_lyte'], colostro: ['colostro','sos_beef'] };
  function projetarMetas(id, d) {
    if (!d || !d.ok) return {ok:false, pode:false, valores:{}, erro:(d && (d.error || d.erro)) || 'sem conexão'};
    var p = d.valores && d.valores.phasing_2027 || {};
    var v = {pcts:{}};
    META_IDS[id].forEach(function(k){if(p.pcts && Array.isArray(p.pcts[k])) v.pcts[k]=p.pcts[k].slice();});
    if(id==='altalyte' && p.annual && p.annual.alta_lyte) {
      v.annual={alta_lyte:{units:p.annual.alta_lyte.units,price:p.annual.alta_lyte.price}};
    }
    var ref=p.ref2026;
    if(ref&&ref.products&&ref.products[id]&&typeof ref.source==='string'){
      v.ref2026={source:ref.source.slice(0,180),products:{}};
      v.ref2026.products[id]=ref.products[id];
    }
    return {ok:true,dash:id,pode:false,valores:{phasing_2027:v},ultimo:d.ultimo||null,metas:true};
  }
  function buscarMetas(id, temPainel) {
    // Compatibilidade durante a transição: só usuários já autorizados ao Painel podem usar o caminho antigo.
    return buscarComum(id).then(function(d){
      var own=projetarMetas(id,d);
      var cfg=own.valores&&own.valores.phasing_2027;
      if(d.ok&&cfg&&cfg.ref2026)return own;
      // Durante a transição, a referência só pode vir do Painel para quem já tem acesso a ele.
      if(temPainel)return buscarComum('painel').then(function(a){
        var backup=projetarMetas(id,a);
        if(!own.ok)return backup;
        var ref=backup.valores&&backup.valores.phasing_2027&&backup.valores.phasing_2027.ref2026;
        if(ref&&cfg)cfg.ref2026=ref;
        return own;
      });
      return own;
    });
  }
  // Alta Integra (prioridade 4 da auditoria, Fael 17/12/2026): o cadastro (ficha, logo, stakeholding, prospectos,
  // saídas) vem do Alta CRIA Hub, chave Alta Integra, pelo servidor de login (ação hub_integra, já cortado pela
  // carteira). Com o Hub respondendo, ele vale no lugar do cadastro salvo aqui e o dash fica só leitura no cadastro.
  // Hub vazio (antes da carga) ou fora do ar: segue o cadastro salvo aqui, como antes.
  function buscarHubIntegra() {
    var s = (g.LeiteAuth && LeiteAuth.getSession && LeiteAuth.getSession()) || null;
    if (!s) return Promise.resolve(null);
    var url = LeiteAuth.APPS_SCRIPT_URL + '?action=hub_integra&email=' + encodeURIComponent(s.email) +
      '&token=' + encodeURIComponent(s.token) + '&expires=' + encodeURIComponent(s.expires);
    var t = new Promise(function (ok) { setTimeout(function () { ok(null); }, 20000); });
    return Promise.race([fetch(url).then(function (r) { return r.json(); }), t]).catch(function () { return null; });
  }
  function nkCli(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase(); }
  function buscar(id, temPainel) {
    if (id === 'integra') return Promise.all([buscarComum(id), buscarHubIntegra()]).then(function (x) {
      var d = x[0], h = x[1];
      if (d && h && h.ok && h.clientes && h.clientes.length) {
        var c = {};
        h.clientes.forEach(function (e) { if (e && e.r && e.r.cliente) c[nkCli(e.r.cliente)] = { onde: e.onde, r: e.r }; });
        d.valores = d.valores || {}; d.valores.cadastro = { v: 1, c: c }; d.hubIntegra = true;
      }
      if (d && h && h.ok && h.vazio) d.hubVazio = true;   // Hub ainda sem o Integra: a gestão leva o cadastro (carga única)
      return d;
    });
    return META_IDS[id] ? buscarMetas(id,temPainel) : buscarComum(id);
  }

  // Extrai apenas o objeto de metas do DB JSON, sem carregar ou tocar nas vendas.
  function campoMetas(html, nome) {
    var start=html.indexOf('var DB = {');
    if(start<0) throw new Error('DB não encontrado');
    var root=start+'var DB = '.length, depth=0, a=-1, match=null;
    // Só propriedades de primeiro nível do DB; nunca dados aninhados ou código posterior.
    for(var i=root;i<html.length;i++){
      var c=html[i];
      if(c==='"'){
        var j=i+1;
        for(;j<html.length;j++){if(html[j]==='\\'){j++;continue;}if(html[j]==='"')break;}
        if(j>=html.length)throw new Error('String incompleta no DB');
        if(depth===1){
          var k=j+1;while(/\s/.test(html[k]||''))k++;
          if(html[k]===':'&&JSON.parse(html.slice(i,j+1))===nome){
            k++;while(/\s/.test(html[k]||''))k++;
            if(html[k]!=='{')throw new Error('Formato inválido de '+nome);
            if(a>=0||match)throw new Error('Campo de metas duplicado');
            a=k;
          }
        }
        i=j;continue;
      }
      if(c==='{'||c==='[')depth++;
      else if(c==='}'||c===']'){
        depth--;
        if(depth===1&&a>=0){match={a:a,b:i+1,obj:JSON.parse(html.slice(a,i+1))};a=-1;}
        if(depth===0)return match;
      }
    }
    throw new Error('DB incompleto');
  }
  function distribuirMetas(id, base, cfg, exatos) {
    var p=cfg.pcts||{}, r=JSON.parse(JSON.stringify(base)), meses=Array.from({length:12},function(_,i){return String(i+1);});
    var sum=function(a){return a.reduce(function(s,v){return s+v;},0);};
    var valid=function(a){return Array.isArray(a)&&a.length===12&&a.every(function(x){return Number.isFinite(x)&&x>=0;})&&Math.abs(sum(a)-1)<1e-6;};
    var round=function(x){return Math.round((x+Number.EPSILON)*100)/100;};
    if(!meses.every(function(m){return r[m]&&typeof r[m]==='object';})) throw new Error('Metas publicadas sem 12 meses');
    function annual(campo) {
      if(exatos&&Number.isFinite(exatos[campo]))return exatos[campo];
      var vals=meses.map(function(m){return r[m][campo];});
      if(!vals.every(function(x){return Number.isFinite(x)&&x>=0;}))throw new Error('Meta anual indisponível: '+campo);
      return sum(vals);
    }
    // Mesma proporção do Painel; fechamento em centavos preserva o total anual arredondado.
    function split(campo, total, pct) {
      var cents=Math.round(total*100), n=sum(pct), raw=pct.map(function(x){return cents*x/n;});
      var arr=raw.map(Math.floor), resto=cents-sum(arr);
      var order=raw.map(function(x,i){return {i:i,frac:x-arr[i]};}).sort(function(a,b){return b.frac-a.frac||a.i-b.i;});
      for(var j=0;j<resto;j++)arr[order[j].i]++;
      meses.forEach(function(m,i){r[m][campo]=arr[i]/100;});
    }
    if(id==='altalyte'){
      var a=cfg.annual&&cfg.annual.alta_lyte;
      if(a&&(!Number.isSafeInteger(a.units)||a.units<=0||!Number.isFinite(a.price)||a.price<=0))throw new Error('Meta anual Alta LYTE inválida');
      if(!p.alta_lyte){if(a)throw new Error('Phasing Alta LYTE ausente');return r;}
      if(!valid(p.alta_lyte))throw new Error('Phasing Alta LYTE inválido');
      var u=a?a.units:annual('uni_total'), fat=a?u*a.price:annual('fat_total');
      split('uni_total',u,p.alta_lyte);split('fat_total',fat,p.alta_lyte);
      meses.forEach(function(m){r[m].pm_meta=r[m].uni_total?r[m].fat_total/r[m].uni_total:0;});
    } else {
      [['colostro','pacote'],['colostro','balde'],['sos_beef','sos']].forEach(function(pair){
        var pct=p[pair[0]];if(!pct)return;
        if(!valid(pct))throw new Error('Phasing inválido: '+pair[0]);
        ['fat_','kg_'].forEach(function(prefix){var campo=prefix+pair[1];split(campo,annual(campo),pct);});
      });
      meses.forEach(function(m){
        ['fat_','kg_'].forEach(function(prefix){
          var vals=['pacote','balde','sos'].map(function(k){return r[m][prefix+k];});
          if(!vals.every(Number.isFinite))throw new Error('Composição do colostro incompleta');
          r[m][prefix+'total']=round(sum(vals));
        });
      });
    }
    return r;
  }

  // Renderiza somente dados já autorizados no próprio HTML. Sem nova chamada de rede.
  function budgetProdutoDentro(id, status, carteira) {
    var meses=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    var lyte=id==='altalyte', unit=lyte?'un.':'kg';
    var defs=lyte?[['total','Alta LYTE']]:[['total','Consolidado'],['pacote','Colostro 470 g'],['balde','Colostro 4,7 kg'],['sos','SOS Beef']];
    var money=function(n){return n==null?'—':n.toLocaleString('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:2,maximumFractionDigits:2});};
    var number=function(n){return n==null?'—':n.toLocaleString('pt-BR',{minimumFractionDigits:0,maximumFractionDigits:2});};
    var percent=function(n){return n==null?'—':(n*100).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:2})+'%';};
    var diff=function(a,b){return a!=null&&b>0?a/b-1:null;};
    var esc=function(v){return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');};
    function parseMeta(base,kind){
      if(!base||typeof base!=='object')return null;
      var series=meses.map(function(_,i){
        var r=base[String(i+1)]||{}, v=r[lyte?'uni_total':'kg_'+kind], f=r['fat_'+kind];
        return Number.isFinite(f)&&Number.isFinite(v)?{fat:f,vol:v}:null;
      });
      return series.every(Boolean)?series:null;
    }
    function total(s,idx){
      if(!s)return null;
      var a=idx.map(function(i){return s[i];});
      if(a.some(function(v){return !v;}))return null;
      return a.reduce(function(t,r){return {fat:t.fat+r.fat,vol:t.vol+r.vol};},{fat:0,vol:0});
    }
    function pm(r){return r&&r.vol>0?r.fat/r.vol:null;}
    function atual(ano,kind){
      // A carteira não é uma meta regional. Não comparar seus realizados com a meta corporativa.
      if(carteira||!Array.isArray(DB.rows))return null;
      var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(DB.ultima_data||''));
      if(!m||+m[1]<ano)return null;
      var ate=+m[1]===ano?+m[2]:12;
      var nomes={pacote:'Pacote 470g',balde:'Balde 4,7kg',sos:'SOS Beef'};
      var a=meses.map(function(_,i){return i<ate?{fat:0,vol:0}:null;});
      DB.rows.forEach(function(r){
        if(+r.ano!==ano||!(r.op==='V'||r.op==='D')||(!lyte&&kind!=='total'&&r.prod!==nomes[kind]))return;
        var x=a[+r.mes-1], v=lyte?r.qtd:r.kg;
        if(x&&r.fat!=null&&v!=null&&Number.isFinite(+r.fat)&&Number.isFinite(+v)){x.fat+=+r.fat;x.vol+=+v;}
      });
      return a;
    }
    function sumAvailable(s){if(!s)return null;var ix=s.map(function(x,i){return x?i:-1;}).filter(function(i){return i>=0;});return ix.length?total(s,ix):null;}
    var activeKind='total', section, tab;
    function render(){
      if(!section)return;
      try{
        if(typeof DB==='undefined'||!DB){section.innerHTML='<div class="bp27-card">Base indisponível nesta versão.</div>';return;}
        var b27=parseMeta(DB.metas_2027,activeKind), b26=parseMeta(DB.metas,activeKind), rf26=parseMeta(DB.real_forecast_2026,activeKind);
        var rfOrigem=rf26?'Série incorporada à base pelo Painel Executivo':null;
        if(!rf26&&status&&status.ref2026&&status.ref2026.products){
          rf26=parseMeta(status.ref2026.products[id],activeKind);
          if(rf26)rfOrigem=status.ref2026.source;
        }
        var a26=atual(2026,activeKind), a27=atual(2027,activeKind), ix=meses.map(function(_,i){return i;});
        var y27=total(b27,ix),y26=total(b26,ix),yrf=total(rf26,ix),ya26=sumAvailable(a26),ya27=sumAvailable(a27);
        var stamp=status&&status.em?new Date(status.em):null;
        var stampText=stamp&&!isNaN(stamp.getTime())?stamp.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'data não informada';
        var stateText=status&&status.notice?status.notice:'Metas da base publicada; sincronização não confirmada.';
        var h='<div class="bp27-head"><div><div class="bp27-kicker">PLANEJAMENTO COMERCIAL • METAS CORPORATIVAS</div><h2>Budget 2027 — '+(lyte?'Alta LYTE':'Colostro e SOS Beef')+'</h2><p>Fonte: Painel Executivo · janeiro a dezembro · somente leitura</p></div><div class="bp27-date">Último ajuste consultado<br><b>'+esc(stampText)+'</b></div></div>';
        h+='<div class="bp27-notice '+(status&&status.warning?'bp27-warn':'')+'">'+esc(stateText)+'</div>';
        h+='<div class="bp27-tools"><span>Visão Brasil • metas nacionais, não são metas de carteira.</span>';
        if(!lyte)h+='<label>Produto <select id="bp27-prod">'+defs.map(function(d){return '<option value="'+d[0]+'"'+(activeKind===d[0]?' selected':'')+'>'+d[1]+'</option>';}).join('')+'</select></label>';
        h+='</div><p class="bp27-note">Nesta aba, os filtros de ano, período, estado, distrital e regional do topo não alteram as metas nacionais. '+(carteira?'Realizado nacional não exibido nesta versão de carteira.':'Realizado líquido conforme a base comercial incorporada; data de corte: '+esc(DB.ultima_data||'não informada')+'.')+'</p>';
        if(!y27){section.innerHTML=h+'<div class="bp27-card bp27-warn">Metas de 2027 incompletas ou ausentes nesta versão. Nenhum valor estimado foi criado.</div>';bind();return;}
        var comp=yrf||y26, label=yrf?'vs. real + forecast 2026':'vs. budget 2026';
        function kpi(l,v,g){return '<div class="bp27-kpi"><span>'+l+'</span><strong>'+v+'</strong><small>'+g+'</small></div>';}
        h+='<div class="bp27-kpis">'+kpi('Faturamento 2027',money(y27.fat),percent(comp?diff(y27.fat,comp.fat):null)+' '+label)+kpi('Volume 2027 ('+unit+')',number(y27.vol),percent(comp?diff(y27.vol,comp.vol):null)+' '+label)+kpi('Preço médio / '+unit,money(pm(y27)),percent(diff(pm(y27),pm(comp)))+' '+label)+kpi('Budget 2026',money(y26&&y26.fat),'Base de comparação oficial')+'</div>';
        if(rf26)h+='<p class="bp27-note">Referência do realizado + forecast 2026: '+esc(rfOrigem)+'. Esta série não é o realizado comercial atualizado do dashboard.</p>';
        else h+='<p class="bp27-note">Realizado + forecast 2026 do Painel não está incorporado nesta versão; o comparativo anual utiliza Budget 2026. O realizado de 2026 abaixo é somente até o corte da base, sem projeção.</p>';
        h+='<div class="bp27-card"><h3>Phasing de faturamento mensal</h3><div class="bp27-legend"><span><i class="bp27-l26"></i>Budget 2026</span><span><i class="bp27-l27"></i>Budget 2027</span>'+(rf26?'<span><i class="bp27-lrf"></i>Real + forecast 2026</span>':'')+'</div>';
        var max=Math.max(1,...b27.map(function(r){return r.fat;}),...(b26||[]).map(function(r){return r.fat;}),...(rf26||[]).map(function(r){return r.fat;}));
        h+='<div class="bp27-chart-scroll"><div class="bp27-chart">'+meses.map(function(m,i){
          function bar(x,cl){return x?'<div class="bp27-bar '+cl+'" style="height:'+Math.max(0,100*x.fat/max)+'%" title="'+m+' · '+money(x.fat)+'"></div>':'';}
          return '<div class="bp27-month"><div class="bp27-bars">'+bar(b26&&b26[i],'bp27-l26')+bar(b27[i],'bp27-l27')+bar(rf26&&rf26[i],'bp27-lrf')+'</div><span>'+m+'</span></div>';
        }).join('')+'</div></div></div>';
        h+='<div class="bp27-card"><h3>Comparativo anual</h3><div class="bp27-scroll"><table class="bp27-table"><thead><tr><th>Cenário</th><th>Faturamento</th><th>Volume ('+unit+')</th><th>Preço médio / '+unit+'</th></tr></thead><tbody>';
        function compareRow(l,r,cls){return '<tr'+(cls?' class="'+cls+'"':'')+'><td>'+l+'</td><td>'+money(r&&r.fat)+'</td><td>'+number(r&&r.vol)+'</td><td>'+money(pm(r))+'</td></tr>';}
        h+=compareRow('Budget 2026',y26)+compareRow('Real + forecast 2026 (Painel)',yrf)+compareRow('Realizado 2026 · até o corte',ya26)+compareRow('Budget 2027',y27,'bp27-total')+compareRow('Realizado 2027 · até o corte',ya27)+'</tbody></table></div></div>';
        h+='<div class="bp27-card"><h3>Metas mensais e trimestrais</h3><div class="bp27-scroll"><table class="bp27-table"><thead><tr><th rowspan="2">Período</th><th colspan="3">Budget 2026</th>'+(rf26?'<th colspan="3">Real + forecast 2026</th>':'')+'<th colspan="4" class="bp27-2027">Budget 2027</th><th colspan="2">Realizado 2027</th></tr><tr>';
        function headers(){return '<th>R$</th><th>'+unit+'</th><th>R$ / '+unit+'</th>';}
        h+=headers()+(rf26?headers():'')+headers()+'<th>Phasing %</th><th>R$</th><th>Ating. R$</th></tr></thead><tbody>';
        function cells(r){return '<td>'+money(r&&r.fat)+'</td><td>'+number(r&&r.vol)+'</td><td>'+money(pm(r))+'</td>';}
        function row(name,ids,cl){
          var x=total(b26,ids),r=total(rf26,ids),z=total(b27,ids),a=total(a27,ids);
          // Para trimestre/ano incompleto, não misturar realização parcial com meta integral no atingimento.
          var covered=a27?ids.filter(function(i){return a27[i];}):[], ar=covered.length?total(a27,covered):null, bz=covered.length?total(b27,covered):null;
          return '<tr class="'+(cl||'')+'"><td>'+name+'</td>'+cells(x)+(rf26?cells(r):'')+cells(z)+'<td>'+percent(z&&y27.fat>0?z.fat/y27.fat:null)+'</td><td>'+money(ar&&ar.fat)+'</td><td>'+percent(ar&&bz&&bz.fat>0?ar.fat/bz.fat:null)+'</td></tr>';
        }
        meses.forEach(function(m,i){h+=row(m,[i],'');if(i%3===2)h+=row('Q'+(Math.floor(i/3)+1),[i-2,i-1,i],'bp27-q');});
        h+=row('ANO',ix,'bp27-total')+'</tbody></table></div><p class="bp27-note">Phasing = participação no faturamento anual de 2027. Preço médio = faturamento ÷ volume, inclusive nos totais. Realizado 2027 inclui apenas meses disponíveis e pode conter mês parcial; atingimento usa a meta dos meses disponíveis, inclusive a meta integral do mês parcial. Traço indica dado indisponível, não zero.</p></div>';
        section.innerHTML=h;bind();
      }catch(e){console.warn('Budget 2027',e);section.innerHTML='<div class="bp27-card bp27-warn">Não foi possível montar o Budget 2027 nesta versão. Os demais dados foram preservados.</div>';}
    }
    function bind(){var sel=document.getElementById('bp27-prod');if(sel)sel.addEventListener('change',function(){activeKind=sel.value;render();});}
    function montar(){
      if(document.getElementById('tab-budget2027'))return;
      var nav=document.querySelector('.tabs'),content=document.querySelector('.content');
      if(!nav||!content||typeof rfns==='undefined'||typeof tabAtiva==='undefined'){
        var aviso=document.createElement('div');aviso.setAttribute('role','alert');
        aviso.style.cssText='padding:12px;margin:10px 16px;background:#fff3cd;color:#684700;border-radius:8px';
        aviso.textContent='Não foi possível montar a aba Budget 2027 nesta versão do dashboard. As demais abas foram preservadas.';
        document.body.insertBefore(aviso,document.body.firstChild);return;
      }
      tab=document.createElement('div');tab.className='tab';tab.dataset.tab='budget2027';tab.setAttribute('role','button');tab.tabIndex=0;tab.textContent='Budget 2027';
      var painel=nav.querySelector('[data-tab="painel"]');if(painel)painel.after(tab);else nav.appendChild(tab);
      section=document.createElement('section');section.id='tab-budget2027';section.className='sec bp27';content.appendChild(section);
      rfns.budget2027=render;
      function open(){
        document.querySelectorAll('.tab').forEach(function(t){t.classList.remove('active');});
        document.querySelectorAll('.sec').forEach(function(s){s.classList.remove('active');});
        tab.classList.add('active');section.classList.add('active');tabAtiva='budget2027';render();
        if(typeof atualizarToposFixos==='function')atualizarToposFixos();window.scrollTo(0,0);
      }
      tab.addEventListener('click',open);tab.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',montar);else montar();
  }
  function injetarBudgetProduto(html,id,status,carteira){
    if(html.indexOf('function budgetProdutoDentro(')>=0)return html;
    var css='<style id="bp27-style">#tab-budget2027{color:#18263a;font:inherit}#tab-budget2027 .bp27-head{display:flex;justify-content:space-between;gap:16px;align-items:center;background:linear-gradient(110deg,#142b51,#3e73be);border-radius:12px;color:white;padding:20px 22px;margin:0 0 12px}#tab-budget2027 .bp27-head h2{font-size:24px;margin:4px 0;color:white}#tab-budget2027 .bp27-head p{margin:3px 0;color:#e5edf9;font-size:13px}.bp27-kicker{font-size:11px;letter-spacing:.08em;color:#d8e7fa;font-weight:800}.bp27-date{font-size:12px;line-height:1.6;text-align:right;white-space:nowrap}.bp27-notice,.bp27-tools{padding:10px 14px;margin:9px 0;border-radius:8px;background:#eef4ff;color:#153d88;font-size:13px}.bp27-warn{background:#fff3cd!important;color:#684700!important}.bp27-tools{display:flex;justify-content:space-between;align-items:center;gap:12px;background:white;border:1px solid #dfe5ee}.bp27-tools label{display:flex;align-items:center;gap:8px;font-weight:700}.bp27-tools select{border:1px solid #cbd5e1;border-radius:7px;padding:8px;background:white;color:#153d88}.bp27-note{color:#65758b;font-size:12px;line-height:1.5;margin:8px 0 12px}.bp27-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:14px 0}.bp27-kpi,.bp27-card{background:white;border:1px solid #e1e7ef;border-radius:12px;padding:16px;box-shadow:0 3px 14px #142b510a}.bp27-kpi{border-top:3px solid #153d88;display:flex;flex-direction:column;gap:6px}.bp27-kpi span{font-size:12px;color:#66758a;text-transform:uppercase;font-weight:700}.bp27-kpi strong{font-size:clamp(18px,2vw,26px);color:#142b51;font-variant-numeric:tabular-nums}.bp27-kpi small{font-size:12px;color:#66758a}.bp27-card{margin:14px 0}.bp27-card h3{font-size:16px;color:#153d88;margin:0 0 12px}.bp27-legend{display:flex;gap:18px;flex-wrap:wrap;color:#66758a;font-size:12px}.bp27-legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}.bp27-l26{background:#aebed3}.bp27-l27{background:#153d88}.bp27-lrf{background:#e8740c}.bp27-chart-scroll,.bp27-scroll{overflow:auto}.bp27-chart{display:grid;grid-template-columns:repeat(12,minmax(42px,1fr));gap:10px;min-width:650px;margin-top:16px}.bp27-month{display:flex;flex-direction:column;align-items:center;gap:7px;color:#63748a;font-size:12px}.bp27-bars{display:flex;align-items:flex-end;justify-content:center;gap:3px;height:174px;width:100%;border-bottom:1px solid #d4dce8}.bp27-bar{width:25%;max-width:28px;border-radius:4px 4px 0 0}.bp27-table{width:100%;border-collapse:collapse;font-size:12px;white-space:nowrap;font-variant-numeric:tabular-nums}.bp27-table th,.bp27-table td{padding:10px 9px;text-align:center;border-bottom:1px solid #e5eaf1}.bp27-table th{background:#edf2f8;color:#153d88;font-weight:800}.bp27-table th.bp27-2027{background:#153d88;color:white}.bp27-table td:first-child,.bp27-table th:first-child{text-align:left;font-weight:700}.bp27-table .bp27-q{background:#f0f4f9;font-weight:700}.bp27-table .bp27-total{background:#e2edf9;font-weight:800;color:#153d88}@media(max-width:900px){.bp27-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.bp27-head{flex-wrap:wrap}.bp27-date{text-align:left}.bp27-tools{flex-wrap:wrap}}@media(max-width:480px){.bp27-kpis{grid-template-columns:1fr}.bp27-card{padding:10px}}</style>';
    var params=JSON.stringify([id,status,!!carteira]).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
    var script='<script>('+budgetProdutoDentro.toString()+').apply(null,'+params+');<\/script>';
    var at=html.toLowerCase().lastIndexOf('</body>');
    return at<0?html+css+script:html.slice(0,at)+css+script+html.slice(at);
  }


  function integrarMetasAno(html, carteira){
    var start=html.indexOf('function getFiltros()');
    if(start<0||html.indexOf('function bp27MetaBase(')>=0)return html;
    var stop=html.indexOf('</script>',start);
    if(stop<0)return html;
    var src=html.slice(start,stop);
    if(src.indexOf('function metaAcum(campo,de,ate)')<0)return html;
    if(!/\bf\.ano\s*===\s*2026\b/.test(src))return html;
    var helpers='function bp27MetaDisponivel(f){return !!(f&&f.ano===2027&&!'+(carteira?'true':'false')+'&&f.dist==="todos"&&f.reg==="todos"&&f.uf==="todos"&&DB.metas_2027&&typeof DB.metas_2027==="object"&&Array.from({length:12},function(_,i){return String(i+1);}).every(function(m){return DB.metas_2027[m]&&Number.isFinite(DB.metas_2027[m].fat_total); }));}\n'+
      'function bp27MetaBase(f){return f&&f.ano===2027?(bp27MetaDisponivel(f)?DB.metas_2027:{}):(DB.metas||{});}\n';
    src=src.replace(/\bf\.ano\s*===\s*2026\b/g,'(f.ano===2026||bp27MetaDisponivel(f))')
      .replace(/\bf\.ano\s*!==\s*2026\b/g,'(f.ano!==2026&&!bp27MetaDisponivel(f))')
      .replace(/\bDB\.metas(?=\[m\])/g,'bp27MetaBase(getFiltros())')
      .replace(/\bvar mKg\s*=\s*DB\.metas\s*;/g,'var mKg=bp27MetaBase(getFiltros());')
      .replace('Metas disponíveis apenas para 2026','Metas disponíveis para 2026 e 2027 na visão nacional, quando cadastradas');
    return html.slice(0,start)+helpers+src+html.slice(stop);
  }

  function aplicarMetasProduto(html,id,d,carteira) {
    var notice='', c=d.valores&&d.valores.phasing_2027||{}, p=c.pcts||{};
    if(!d.ok) notice='Não foi possível consultar as metas gerenciais vigentes. Exibindo a última base publicada; confira antes de usar.';
    else if(!Object.keys(p).length&&!(c.annual&&c.annual.alta_lyte)) notice='Metas do Painel Executivo: base publicada, sem revisão de phasing vigente para este produto.';
    else try {
      var b=campoMetas(html,'metas_2027'), ex=campoMetas(html,'metas_2027_anuais');
      if(!b){
        if(id!=='altalyte'||!c.annual||!c.annual.alta_lyte)throw new Error('A versão deste dash não contém DB.metas_2027');
        var vazio={};for(var m=1;m<=12;m++)vazio[m]={};
        var novo=distribuirMetas(id,vazio,c,null);
        html=html.replace('var DB = {',function(){return 'var DB = {"metas_2027":'+JSON.stringify(novo)+',';});
      }else{
        var novo=distribuirMetas(id,b.obj,c,ex&&ex.obj);
        html=html.slice(0,b.a)+JSON.stringify(novo)+html.slice(b.b);
      }
      notice='Metas 2027 sincronizadas com o phasing gerencial do Painel Executivo.'+
        (id==='colostro'&&!ex?' Totais anuais da base publicada; conferir na próxima atualização.':'');
    } catch(e) {
      notice='Metas 2027 NÃO sincronizadas: '+e.message+'. Exibindo a base publicada.';
      console.warn('Metas produto',id,e);
    }
    var safe=notice.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    var warning=!d.ok||notice.indexOf('NÃO sincronizadas')>=0||notice.indexOf('conferir na próxima')>=0;
    var banner='<div role="status" style="margin:8px 16px;padding:9px 12px;border-radius:6px;background:'+(warning?'#fff3cd;color:#633f00':'#edf5ff;color:#153D88')+';font:600 13px system-ui">'+safe+'</div>';
    html = html.replace(/<body\b[^>]*>/i,function(m){return m+banner;});
    html=integrarMetasAno(html,carteira);
    return injetarBudgetProduto(html,id,{notice:notice,warning:warning,em:d.ultimo&&d.ultimo.em,ref2026:carteira?null:(c.ref2026||null)},carteira);
  }

  function salvar(id, valores) {
    return pedir({ op: 'salvar', dash: id, valores: valores }).then(function (d) {
      if (!d || !d.ok) throw new Error((d && (d.error || (d.body && d.body.error))) || 'o servidor não confirmou');
      return d;
    });
  }

  /* ---------- roda DENTRO do dash (CRIA, Integra e Cashback) ---------- */
  function dentroCria(A) {
    var real = null; try { real = window.localStorage; } catch (e) {}
    var V = A.valores || {};
    // chave do navegador -> chave salva no servidor
    var MAPA = [[/^alta_cashback_params_v3_/, 'cash_params'], [/^alta_cashback_tabelas_v2_/, 'cash_tabelas'],
      [/_vipcfg_v1$/, 'vip'], [/^alta_cash26_merge$/, 'cash_merge']];
    var SO_MARCA = /_budget_v1$/;
    var CAD_LS = /^alta_integra_2026_(clients|cand|saidas)_v1$/;   // % de budget: só marca que mudou (o valor vem do BASE_BUDGET)
    A.mexeu = {}; A.local = {};
    function logica(k) { for (var i = 0; i < MAPA.length; i++) if (MAPA[i][0].test(k)) return MAPA[i][1]; return null; }
    function lerReal(k) { try { return real ? real.getItem(k) : null; } catch (e) { return null; } }
    var mem = {};
    function inicial(ch, k) {
      if (Object.prototype.hasOwnProperty.call(V, ch)) {
        if (V[ch] == null) return null;
        var v = V[ch];
        if (ch === 'cash_params') {   // "responsável" da proposta é de cada pessoa
          try { var p = JSON.parse(lerReal(k) || 'null'); v = Object.assign({}, v, { resp: p && p.resp || '' }); } catch (e) {}
        }
        return JSON.stringify(v);
      }
      if (A.pode) { var r = lerReal(k); if (r != null) A.local[ch] = 1; return r; }   // quem edita começa do que já tinha no navegador
      if (ch === 'cash_params') { try { var q = JSON.parse(lerReal(k) || 'null'); return q && q.resp ? JSON.stringify({ resp: q.resp }) : null; } catch (e) { return null; } }
      return null;                     // os demais: versão publicada
    }
    if (A.ok && real) try {
      var falso = {
        getItem: function (k) {
          if (A.dash === 'integra' && CAD_LS.test(String(k))) return null;   // cadastro do Integra vem do servidor
          var ch = logica(String(k));
          if (!ch) return real.getItem(k);
          return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : inicial(ch, k);
        },
        setItem: function (k, v) {
          var ch = logica(String(k));
          if (ch) { mem[k] = String(v); A.mexeu[ch] = 1; }
          else if (SO_MARCA.test(String(k))) A.mexeu.budget = 1;
          return real.setItem(k, v);
        },
        removeItem: function (k) { var ch = logica(String(k)); if (ch) { mem[k] = null; A.mexeu[ch] = 1; } return real.removeItem(k); },
        clear: function () { return real.clear(); },
        key: function (i) { return real.key(i); }
      };
      Object.defineProperty(falso, 'length', { get: function () { return real.length; } });
      Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return falso; } });
    } catch (e) {}
    // % de budget: o salvo no servidor entra no lugar do publicado (BASE_BUDGET)
    window.AJUSTES_BUDGET = V.budget || null;
    window.AJUSTES_BUDGET_TRAVA = !!(A.ok && (V.budget || !A.pode));   // não deixa o navegador sobrepor
    window.AJUSTES = A;

    // O que vai para o servidor ao clicar em "Salvar alteração": só o que mudou nesta tela
    // (ou o que a pessoa já tinha mudado no navegador e ainda não está no servidor).
    // Assim um ajuste não salvo não "congela" o que vem nas atualizações mensais.
    window.AJUSTES_COLETAR = function () {
      var o = window.AJUSTES_TUDO(), quer = {};
      Object.keys(A.mexeu).forEach(function (k) { quer[k] = 1; });
      Object.keys(A.local).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(V, k)) quer[k] = 1; });
      try {   // % de budget mexido antes (guardado no navegador) e ainda não salvo
        if (!V.budget && o.budget && typeof BASE_BUDGET !== 'undefined' &&
          JSON.stringify(o.budget.years || {}) !== JSON.stringify((BASE_BUDGET && BASE_BUDGET.years) || {})) quer.budget = 1;
      } catch (e) {}
      Object.keys(o).forEach(function (k) { if (!quer[k] || (A.semCash && /^cash_/.test(k))) delete o[k]; });   // cashback oculto: nada dele é salvo
      return o;
    };
    // depois de "Salvar alteração": o que foi salvo passa a ser a versão do servidor
    window.AJUSTES_SALVOU = function (v) {
      try { if (v && v.cadastro && window.ajCadSalvou) window.ajCadSalvou(); } catch (e) {}
      Object.keys(v || {}).forEach(function (k) { V[k] = v[k]; });
      A.mexeu = {}; A.local = {};
    };
    window.AJUSTES_TUDO = function () {
      var o = {};
      try { if (typeof state !== 'undefined' && state.budget) o.budget = JSON.parse(JSON.stringify(state.budget)); } catch (e) {}
      try {
        if (typeof cashSt !== 'undefined') {
          o.cash_params = { pct: cashSt.pct, cap: cashSt.cap, minCash: cashSt.minCash, mi: cashSt.mi, mf: cashSt.mf,
            refMode: cashSt.refMode, excl: Array.from(cashSt.excl || []) };
          if ((cashSt.pl && Object.keys(cashSt.pl).length) || (cashSt.stk && Object.keys(cashSt.stk).length))
            o.cash_tabelas = { pl: cashSt.pl || {}, stk: cashSt.stk || {}, info: cashSt.tbInfo || { pl: null, stk: null } };
        }
      } catch (e) {}
      try { if (A.dash === 'cria' && typeof vipCfg !== 'undefined') o.vip = { limit: vipCfg.limit }; } catch (e) {}
      try { if (A.dash === 'cashback' && typeof cashMerge !== 'undefined') o.cash_merge = cashMerge.groups; } catch (e) {}
      try { if (A.dash === 'integra' && A.mexeu.cadastro && window.ajCadColetar) { var cx = window.ajCadColetar(); if (cx) o.cadastro = cx.cad; } } catch (e) {}
      return o;
    };

    function travar() {
      if (A.pode) return;
      // quem não edita: % de budget só para ver
      try { if (typeof bdSave === 'function') window.bdSave = function () {}; } catch (e) {}
      var ins = document.querySelectorAll('#bdRoot input, #bdRoot select:not(#bdYear)');
      for (var i = 0; i < ins.length; i++) if (!ins[i].dataset.ajRo) { ins[i].readOnly = true; ins[i].dataset.ajRo = '1'; if (ins[i].classList.contains('bd-in')) ins[i].tabIndex = -1; }
      document.body.classList.add('bd-ro');
    }
    if (!A.pode) {
      var st = document.createElement('style');
      st.textContent = '#bdRoot .bd-in{pointer-events:none;background:transparent !important;border-color:transparent !important}#bdRoot .bd-tools{display:none !important}';
      document.head.appendChild(st);
      document.addEventListener('DOMContentLoaded', function () {
        travar();
        try { var t = null; new MutationObserver(function () { clearTimeout(t); t = setTimeout(travar, 40); }).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
      });
    }

    // Aviso no topo das abas (Clientes cadastrados, VIP, Budget): o dash ainda dizia "Salvamento no
    // navegador ativo" / "Salvo no navegador às…", do tempo em que tudo ficava só no navegador.
    // Com o servidor respondendo, o aviso passa a dizer como a alteração vale para todos (08/12/2026).
    if (A.ok) document.addEventListener('DOMContentLoaded', function () {
      var txt = (!A.pode && A.podeCad && A.dash === 'integra') ? 'Seus clientes: ficha, logo e stakeholding salvam sozinhos no servidor · % de budget e cashback: só consulta'
        : !A.pode ? 'Só consulta: vale a versão salva pela gestão'
        : A.dash === 'integra' ? 'Cadastro salva sozinho no servidor (vale para todos) · % de budget e cashback: «Salvar alteração» no topo'
        : A.dash === 'cria' ? 'Cadastro: só no Alta CRIA Hub · % de budget, cashback e VIPs: «Salvar alteração» no topo'
        : 'Para valer para todos: «Salvar alteração» no topo';
      if (A.semCash) txt = txt.replace(' e cashback:', ':').replace(', cashback e VIPs', ' e VIPs');
      var html = '<span style="color:#64748b">' + txt + '</span>';
      window.idbStatus = function () {
        var es = document.querySelectorAll('.cl-save-stat,#clSaveStat');
        for (var i = 0; i < es.length; i++) es[i].innerHTML = html;
      };
      try { window.idbStatus(); } catch (e) {}
    });
  }

  /* Integra: cadastro de clientes salvo no servidor (Fael, 08/12/2026).
   * O Integra não tem Hub nem formulário: o cadastro é do próprio dash. Quem pode editar
   * (Gestor, Gerente, Coordenação) muda a ficha, tira do projeto, inclui de volta ou mexe nos
   * prospectos, e a alteração é gravada sozinha no servidor (chave "cadastro"), valendo para todos.
   * O que fica gravado é só o que mudou, por cliente: {c: {NOME: {onde, r, antes}}}, onde
   * onde = 'int' (no programa), 'out' (saiu), 'cand' (prospecto) ou '' (apagado).
   * Roda no <head> do dash: ajCadAplicar entra logo depois de BASE_CLIENTS/BASE_CAND/BASE_SAIDAS. */
  function integraCadastro() {
    var W = window, A = W.AJUSTES || { valores: {}, mexeu: {} }, V = A.valores || (A.valores = {});
    W.AJ_CAD_SERV = !!A.ok;          // não usa o cadastro antigo guardado no navegador
    function nk(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase(); }
    function aviso(t) { try { if (typeof lyToast === 'function') { lyToast(t); return; } } catch (e) {} }

    W.ajCadAplicar = function (BC, BCand, BS) {
      var c = V.cadastro && V.cadastro.c;
      if (!c) return;
      var alvo = { int: BC, cand: BCand, out: BS };
      [BC, BCand, BS].forEach(function (arr) {
        for (var i = arr.length - 1; i >= 0; i--) if (Object.prototype.hasOwnProperty.call(c, nk(arr[i].cliente))) arr.splice(i, 1);
      });
      Object.keys(c).forEach(function (k) { var e = c[k]; if (e && e.onde && e.r && alvo[e.onde]) alvo[e.onde].push(e.r); });
    };

    function mapa() {
      var o = {};
      [['int', state.clients], ['out', state.saidas], ['cand', state.cand]].forEach(function (l) {
        (l[1] || []).forEach(function (c) { var k = nk(c.cliente); if (k) o[k] = { onde: l[0], c: c }; });
      });
      return o;
    }
    function resumo(m) {
      var o = {};
      Object.keys(m).forEach(function (k) { var c = m[k].c; o[k] = { onde: m[k].onde, tecnico: c.tecnico || '', distrital: c.distrital || '', regional: c.regional || '' }; });
      return o;
    }
    var BASE = null, mexidos = {};
    W.ajCadColetar = function () {
      if (!BASE) return null;
      var agora = mapa(), ant = (V.cadastro && V.cadastro.c) || {}, c = {}, ks = {};
      Object.keys(ant).forEach(function (k) { c[k] = ant[k]; });
      Object.keys(mexidos).forEach(function (k) { ks[k] = 1; });
      Object.keys(BASE).forEach(function (k) { if (!agora[k] || agora[k].onde !== BASE[k].onde) ks[k] = 1; });
      Object.keys(agora).forEach(function (k) { if (!BASE[k]) ks[k] = 1; });
      Object.keys(ks).forEach(function (k) {
        var b = agora[k], x = BASE[k] || (b && { tecnico: b.c.tecnico || '', distrital: b.c.distrital || '', regional: b.c.regional || '' }) || {};
        var e = { onde: b ? b.onde : '', antes: (c[k] && c[k].antes) || { tecnico: x.tecnico || '', distrital: x.distrital || '', regional: x.regional || '' } };
        if (b) e.r = JSON.parse(JSON.stringify(b.c));
        c[k] = e;
      });
      return { cad: { v: 1, c: c }, base: resumo(agora), ks: ks };
    };
    var ultimo = null;
    W.ajCadSalvou = function () {
      if (!ultimo) return;
      BASE = ultimo.base; Object.keys(ultimo.ks).forEach(function (k) { delete mexidos[k]; });
      try { state.dirtyCad = false; if (typeof idbMeta === 'function') idbMeta(false); var el = document.getElementById('clDirty'); if (el) el.style.display = 'none'; } catch (e) {}
    };

    var tmr = null, salvando = false, denovo = false;
    function agendar() { clearTimeout(tmr); tmr = setTimeout(salvarAgora, 700); }
    function salvarAgora() {
      if (salvando) { denovo = true; return; }
      var x = W.ajCadColetar();
      if (!x) return;
      salvando = true; ultimo = x;
      parent.Ajustes.salvar('integra', { cadastro: x.cad }).then(function (r) {
        V.cadastro = x.cad; delete A.mexeu.cadastro; W.ajCadSalvou();
        if (r && r.ignorados && r.ignorados.length) alert('Salvo, menos estes clientes, que não são da sua carteira (ou mudaram de lugar): ' + r.ignorados.slice(0, 5).join(', ') + '.');
        aviso('<b>Cadastro salvo.</b> Já vale para todos que abrem o Alta Integra.');
        try { if (parent.Ajustes.mostrarInfo) parent.Ajustes.mostrarInfo({ em: r.em, por: r.por }); } catch (e) {}
      }).catch(function (e) {
        alert('Não foi possível salvar o cadastro no servidor: ' + (e && e.message || e) +
          (A.pode ? '\n\nA alteração ficou só neste navegador. Tente de novo pelo botão "Salvar alteração" no topo.'
            : '\n\nA alteração não foi gravada. Recarregue a página e tente de novo.'));
      }).then(function () { salvando = false; if (denovo) { denovo = false; agendar(); } });
    }

    // Carga única para o Hub (17/12/2026): a gestão abre o Integra com o Hub ainda vazio e o dash manda
    // a lista que mostra (ativos, prospectos e saídas, com ficha, logo e stakeholding). Depois disso, Hub.
    if (A.ok && A.pode && A.hubVazio) window.addEventListener('load', function () {
      setTimeout(function () {
        try {
          var m = mapa(), lista = Object.keys(m).map(function (k) { return { onde: m[k].onde, r: JSON.parse(JSON.stringify(m[k].c)) }; });
          if (!lista.length || !parent.Ajustes || !parent.Ajustes.cargaHub) return;
          parent.Ajustes.cargaHub(lista).then(function (r) {
            if (r && r.ok) aviso('<b>Cadastro do Alta Integra levado para o Hub</b> (' + r.clientes + ' clientes). Daqui em diante, edite no Hub.');
            else console.warn('Carga do Integra para o Hub:', r && r.error);
          }).catch(function (e) { console.warn('Carga do Integra para o Hub:', e); });
        } catch (e) { console.warn('Carga do Integra para o Hub:', e); }
      }, 4000);
    });

    document.addEventListener('DOMContentLoaded', function () {
      if (A.ok && !A.hubIntegra && (A.pode || A.podeCad)) {
        try { BASE = resumo(mapa()); } catch (e) { BASE = {}; }
        var md = W.clMarkDirty;
        if (typeof md === 'function') W.clMarkDirty = function () {
          var r = md.apply(this, arguments);
          try { var ed = typeof clState !== 'undefined' && clState.ed; if (ed && ed.orig) mexidos[nk(ed.orig.cliente)] = 1; } catch (e) {}
          A.mexeu.cadastro = 1; agendar();
          return r;
        };
        // stakeholding aberto pelo Painel clientes (fora da ficha)
        if (typeof W.skOpen === 'function') { var sk0 = W.skOpen; W.skOpen = function (obj, editable, onChange) {
          return sk0(obj, editable, function () { try { if (obj && obj.cliente) mexidos[nk(obj.cliente)] = 1; } catch (e) {} return onChange && onChange.apply(this, arguments); });
        }; }
        // Técnico (15/12/2026): muda ficha, logo e stakeholding dos clientes da carteira dele.
        // Tirar do projeto, saídas, prospectos e cliente novo seguem com a gestão.
        if (!A.pode) {
          var msgT = 'No Alta Integra o técnico muda a ficha, a logo e o stakeholding dos clientes da carteira dele. Para ';
          var fim = ', peça a Gestor, Gerente ou Coordenação.';
          function bloqT(oque, volta) { return function () { alert(msgT + oque + fim); return volta; }; }
          var cc = W.clCommit;
          var tt = {
            clSaveOut: bloqT('registrar ou mudar a saída do cliente'), clDelOut: bloqT('mudar a saída do cliente'),
            clToOut: bloqT('registrar a saída do cliente'), clAddProspect: bloqT('incluir um prospecto', false),
            clRemoveProspect: bloqT('mudar a lista de prospectos', false), clRemoveInt: bloqT('tirar um cliente do projeto'),
            clReinclude: bloqT('incluir um cliente de volta'), clBlankClient: bloqT('incluir um cliente novo', null),
            clCommit: function (include) {
              var ed = typeof clState !== 'undefined' && clState.ed;
              if (!ed || ed.where !== 'int') { alert(msgT + 'mudar prospectos ou incluir cliente' + fim); return; }
              return cc.apply(this, arguments);
            }
          };
          Object.keys(tt).forEach(function (k) { if (typeof W[k] === 'function') W[k] = tt[k]; });
        }
        return;
      }
      // Sem permissão (ou servidor fora do ar): cadastro só para consulta.
      var msg = A.hubIntegra ? 'O cadastro do Alta Integra agora fica no Alta CRIA Hub (altaleite.github.io/cadastro-alta-cria/hub, chave «Alta Integra» no topo). Abra o Hub para ' :
        A.ok ? 'Só Gestor, Gerente ou Coordenação pode mudar o cadastro do Alta Integra. Peça a um deles para ' :
        'O servidor não respondeu agora, então o cadastro do Alta Integra está só para consulta. Recarregue a página para ';
      function bloq(oque, volta) { return function () { alert(msg + oque + '.'); return volta; }; }
      var trocas = {
        clCommit: bloq('mudar a ficha do cliente'), clSaveCurrent: bloq('mudar a ficha do cliente'),
        clSaveOut: bloq('registrar a saída do cliente'), clDelOut: bloq('mudar a saída do cliente'),
        clToOut: bloq('registrar a saída do cliente'), clAddProspect: bloq('incluir um prospecto', false),
        clRemoveProspect: bloq('mudar a lista de prospectos', false), clRemoveInt: bloq('tirar um cliente do projeto'),
        clReinclude: bloq('incluir um cliente de volta'), clBlankClient: bloq('incluir um cliente novo', null),
        clFichaDirty: function () { return false; }
      };
      Object.keys(trocas).forEach(function (k) { if (typeof W[k] === 'function') W[k] = trocas[k]; });
      if (typeof W.skOpen === 'function') { var sk = W.skOpen; W.skOpen = function (obj, editable, onChange) { return sk(obj, false, onChange); }; }
    });
  }

  // Compatibilidade do Painel criptografado com ajustes anuais privados.
  // Os valores comerciais vêm exclusivamente do servidor autenticado.
  function adaptarPhasing(html) {
    var init = 'if (PH_SALVO || PHASING_2027_OFICIAL) {';
    var boot = 'try { phAplicarPcts(PH_SALVO || PHASING_2027_OFICIAL); trocarNegocio(negocioAtual, true); }';
    var collect = 'const pcts = {}; PH.linhas.forEach(l => { pcts[l.id] = l.pct.map(x => Math.round(x * 1e8) / 1e8); });';
    var ret = 'return { phasing_2027: { pcts, linhas: PH.linhas.map(l => ({ id: l.id, lab: l.lab, base: l.base })) } };';
    var save = 'phRestaurarPublicado(); phAplicarPcts(pcts);';
    var keys = [init, boot, collect, ret, save, 'const PH_SALVO = PH_AJ'];
    if (!keys.every(function(k){return html.indexOf(k)>=0;})) {
      console.warn('Painel: motor de phasing não reconhecido; conferir versão.');
      return html;
    }
    var meta = [
      'function phAplicarMetaAnual() {',
      '  const cfg = PH_AJ && PH_AJ.valores && PH_AJ.valores.phasing_2027;',
      '  const m = cfg && cfg.annual && cfg.annual.alta_lyte;',
      '  if (!m) return;',
      '  const o = phObj("neo","b2027","alta_lyte"), pct = cfg.pcts && cfg.pcts.alta_lyte;',
      '  const ok = o && Array.isArray(o.d) && o.d.length === 12 && !o.m && (Array.isArray(o.p) || Array.isArray(o.f)) && Number.isSafeInteger(m.units) && m.units > 0 && Number.isFinite(m.price) && m.price > 0 && Array.isArray(pct) && pct.length === 12 && pct.every(x => Number.isFinite(x) && x >= 0) && Math.abs(phSoma(pct)-1) < 1e-6;',
      '  if (!ok) throw new Error("Meta anual Alta LYTE inválida ou formato de dados incompatível.");',
      '  const total = m.units, preco = m.price, t = phSoma(pct);',
      '  o.d = pct.map(x => total*x/t);',
      '  if (Array.isArray(o.p)) o.p = pct.map(() => preco);',
      '  if (Array.isArray(o.f)) o.f = o.d.map(x => x*preco);',
      '  if (typeof scopeCache !== "undefined") try { scopeCache = new WeakMap(); } catch(e) {}',
      '}'
    ].join('\n');
    var auditoria = "\nfunction phAuditoria2027Html() {\n    try {\n        if(typeof deptMes!=='function'||typeof deptAreaRows!=='function'||typeof DEPT_AREAS==='undefined') throw new Error('Funções do Departamento indisponíveis.');\n        const defs=phLinhasDef(), cfg=PH_AJ&&PH_AJ.valores&&PH_AJ.valores.phasing_2027||{}, money=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});\n        const planned=cfg.pcts||{}, months=PH_MESES.map((m,i)=>{\n            const motor=phSoma(defs.map(l=>phLinhaMes(l,'b2027')[i]));\n            const dept=deptMes('b2027',i), meta=phSoma(deptAreaRows([i],'b2027').map(x=>x.budget));\n            const areas=DEPT_AREAS.map(a=>Math.abs(a.mes('b2027',i)-phSoma(defs.filter(l=>l.area===(a.id==='outros'?'od':a.id)).map(l=>phLinhaMes(l,'b2027')[i]))));\n            return {m,motor,dept,meta,delta:Math.max(Math.abs(motor-dept),Math.abs(meta-dept),...areas)};\n        });\n        const max=Math.max(...months.map(x=>x.delta));\n        const total=k=>phSoma(months.map(x=>x[k]));\n        const ly=phObj('neo','b2027','alta_lyte'), annual=cfg.annual&&cfg.annual.alta_lyte;\n        const simulando=!!(PH&&PH.painelTodo&&phAlgumaMudanca());\n        const metaOk=!annual||(ly&&Math.abs(phSoma(ly.d)-annual.units)<.005&&Math.abs(phSoma(ly.d.map((_,i)=>phFat('neo','b2027','alta_lyte',i)))-annual.units*annual.price)<.005);\n        const invalid=Object.keys(planned).filter(k=>{\n            const v=planned[k], l=defs.find(x=>x.id===k);\n            if(!l||!Array.isArray(v)||v.length!==12||v.some(x=>!Number.isFinite(x)||x<0)||Math.abs(phSoma(v)-1)>1e-6)return true;\n            if(simulando)return false;\n            const values=phLinhaMes(l,'b2027'), sum=phSoma(values);\n            if(sum<=.005)return false;\n            return v.some((x,i)=>Math.abs(x-values[i]/sum)>1e-6);\n        });\n        const ok=!!(PH_AJ&&PH_AJ.ok)&&max<.01&&metaOk&&invalid.length===0;\n        const title=simulando?'Simulação local — não publicada':ok?'Conferência interna: OK':'Conferência interna: verificar';\n        const body=months.map(x=>'<tr><td>'+x.m+'</td><td>'+money(x.motor)+'</td><td>'+money(x.dept)+'</td><td>'+money(x.meta)+'</td><td>'+money(x.delta)+'</td></tr>').join('');\n        return '<section class=\"exec-card\"><h2>Auditoria dinâmica · metas gerenciais 2027</h2><p><b>'+title+'</b> · Motor de phasing × Departamento × Metas por produto, na base carregada nesta sessão. O oficial de Finanças permanece independente.</p>'+\n          '<p>'+(PH_AJ&&PH_AJ.ok?'Servidor de ajustes consultado.':'Servidor de ajustes indisponível; valores da última publicação.')+' '+(metaOk?'Meta anual do Alta LYTE consistente com o ajuste vigente.':'A meta anual do Alta LYTE diverge do ajuste vigente.')+' '+(invalid.length?'Linhas com divergência de phasing: '+invalid.join(', ').replace(/[^a-z_, ]/gi,'')+'.':'Phasing salvo consistente nas linhas com faturamento.')+'</p>'+\n          '<div class=\"exec-table-wrap\"><table class=\"exec-table\"><thead><tr><th>Mês</th><th>Motor</th><th>Departamento</th><th>Metas por produto</th><th>Maior diferença por área/mês</th></tr></thead><tbody>'+body+\n          '<tr class=\"exec-total\"><td>ANO</td><td>'+money(total('motor'))+'</td><td>'+money(total('dept'))+'</td><td>'+money(total('meta'))+'</td><td>'+money(max)+'</td></tr></tbody></table></div><p>Escopo: metas corporativas, não vendas realizadas. Esta auditoria não certifica dashboards externos nem contratos.</p></section>';\n    } catch(e) { console.warn('Auditoria metas 2027',e);return '<section class=\"exec-card\"><h2>Auditoria dinâmica · metas 2027</h2><p>Não foi possível conferir esta versão do Painel. Verifique a versão publicada.</p></section>'; }\n}\nif(typeof deptReferenceHtml==='function'){\n    const phRefOriginal2027=deptReferenceHtml;\n    deptReferenceHtml=function(){return phRefOriginal2027()+phAuditoria2027Html();};\n}\n";
    return html.replace('const PH_SALVO = PH_AJ','let PH_SALVO = PH_AJ')
      .replace(init,meta+'\n'+auditoria+'\n'+init)
      .replace(boot,'try { phAplicarMetaAnual(); phAplicarPcts(PH_SALVO || PHASING_2027_OFICIAL); trocarNegocio(negocioAtual, true); }')
      .replace(collect,'const anterior = (PH_AJ && PH_AJ.valores && PH_AJ.valores.phasing_2027) || {}; const pcts = Object.assign({}, anterior.pcts || {}); PH.linhas.filter(phMudou).forEach(l => { pcts[l.id] = l.pct.map(x => Math.round(x * 1e8) / 1e8); });')
      .replace(ret,'return { phasing_2027: Object.assign({}, anterior, { pcts, linhas: PH.linhas.filter(l => Object.prototype.hasOwnProperty.call(pcts,l.id)).map(l => ({ id: l.id, lab: l.lab, base: l.base })) }) };')
      .replace(save,'const delta = {}; PH.linhas.filter(phMudou).forEach(l => { delta[l.id] = pcts[l.id]; }); phRestaurarPublicado(); phAplicarPcts(delta); if (PH_AJ && PH_AJ.valores) PH_AJ.valores.phasing_2027 = v.phasing_2027; PH_SALVO = pcts;')
      .replace('Apagar o phasing salvo e voltar ao phasing original do Budget 2027 para todos?', 'Apagar os ajustes salvos e voltar ao phasing e às metas anuais originais do Budget 2027 para todos?')
      .replace("(x * 100).toFixed(1).replace('.', ',')","(x * 100).toFixed(2).replace('.', ',')");
  }

  function aplicar(html, id, d, carteira) {
    if (!DASHS[id] || !d) return html;
    if (META_IDS[id]) return aplicarMetasProduto(html,id,d,carteira);
    var A = { dash: id, ok: !!d.ok, valores: d.valores || {}, pode: !!(d.ok && d.pode), podeCad: !!(d.ok && (d.pode || d.podeCadastro)), ultimo: d.ultimo || null, hubIntegra: !!d.hubIntegra, hubVazio: !!d.hubVazio,
      semCash: !!(g.LeiteDashs && LeiteDashs.cashOculto && LeiteDashs.cashOculto()) };
    var dados = JSON.stringify(A).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    var bloco;
    if (id === 'painel') {
      html = adaptarPhasing(html);
      // o phasing.js do Painel lê window.AJUSTES e tem o próprio botão de salvar
      bloco = '<script>window.AJUSTES=' + dados + ';window.AJUSTES.salvar=function(v){return parent.Ajustes.salvar("painel",v);};<\/script>';
    } else {
      bloco = '<script>(' + dentroCria.toString() + ')(' + dados + ');' +
        (id === 'integra' ? '(' + integraCadastro.toString() + ')();' : '') + '<\/script>';
      if (id === 'integra') {
        // cadastro salvo no servidor entra logo depois das listas publicadas (ativos, prospectos, saídas)
        var ib = html.indexOf(';\nconst BASE_DESC=');
        if (ib >= 0) html = html.slice(0, ib) + ';\ntry{window.ajCadAplicar&&ajCadAplicar(BASE_CLIENTS,BASE_CAND,BASE_SAIDAS);}catch(e){console.warn("ajCadAplicar",e);}' + html.slice(ib + 1);
        else console.warn('Ajustes: gancho do cadastro do Integra não encontrado');
        html = html.replace('if(!m||!res[LS.clients]){idbStatus();return;}', 'if(window.AJ_CAD_SERV||!m||!res[LS.clients]){idbStatus();return;}');
      }
      // % de budget salvo entra no lugar do publicado; o navegador não sobrepõe
      html = html.replace(/const BASE_BUDGET=\{/, 'const BASE_BUDGET=window.AJUSTES_BUDGET||{');
      html = html.replace('if(res[LS.budget]&&(res[LS.budget].pct||res[LS.budget].years))', 'if(!window.AJUSTES_BUDGET_TRAVA&&res[LS.budget]&&(res[LS.budget].pct||res[LS.budget].years))');
    }
    var i = html.search(/<head[^>]*>/i);
    if (i < 0) return bloco + html;
    var j = html.indexOf('>', i) + 1;
    return html.slice(0, j) + bloco + html.slice(j);
  }

  function quando(ms) {
    var d = new Date(ms), p = function (n) { return String(n).padStart(2, '0'); };
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' às ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  // Botão no topo do portal (só para quem pode editar) e o aviso de "última alteração salva".
  function montarBotao(id, fr, d) {
    var topo = document.getElementById('topo');
    if (!topo || !DASHS[id] || !d || META_IDS[id]) return;
    var info = document.createElement('span');
    info.id = 'ajInfo';
    function mostrarInfo(u) { info.textContent = u && u.em ? 'Alteração salva em ' + quando(u.em) + (u.por ? ' por ' + u.por : '') : ''; info.title = 'Vale para todos que abrem este dash'; }
    mostrarInfo(d.ultimo);
    g.Ajustes.mostrarInfo = mostrarInfo;
    var voltar = document.getElementById('voltar');
    function porNoTopo(el) { if (voltar && voltar.parentNode === topo) topo.insertBefore(el, voltar); else topo.appendChild(el); }
    porNoTopo(info);
    if (!d.ok || !d.pode) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'ajSalvar'; b.textContent = 'Salvar alteração';
    b.title = 'Grava no servidor o que você mudou neste dash. Passa a valer para todos que abrem o dash.';
    porNoTopo(b);
    // "Alteração não salva": compara com o estado ao abrir (o que o dash grava sozinho ao abrir não conta)
    var referencia = null;
    function estado() {
      var w = fr.contentWindow;
      if (id === 'painel') return w.phAlgumaMudanca && w.phAlgumaMudanca() ? JSON.stringify(w.phColetar()) : '';
      var o = w.AJUSTES_COLETAR ? w.AJUSTES_COLETAR() : null;
      return o && Object.keys(o).length ? JSON.stringify(o) : '';
    }
    setTimeout(function () { try { referencia = estado(); } catch (e) { referencia = ''; } }, 2500);
    pendenteFn = function () {
      if (referencia === null) return false;
      try { var e = estado(); return !!e && e !== referencia; } catch (x) { return false; }
    };
    setInterval(function () {
      var p = pendenteFn();
      if (b.disabled) return;
      b.textContent = p ? '● Salvar alteração' : 'Salvar alteração';
      b.classList.toggle('pendente', !!p); // aparência no dash.html
      b.title = p ? 'Há alteração não salva neste dash. Clique para gravar (vale para todos). Se sair sem salvar, ela se perde.'
        : 'Grava no servidor o que você mudou neste dash. Passa a valer para todos que abrem o dash.';
    }, 1000);
    b.onclick = function () {
      var w = fr.contentWindow, valores = null;
      try { valores = id === 'painel' ? (w.phColetar && w.phColetar()) : (w.AJUSTES_COLETAR && w.AJUSTES_COLETAR()); } catch (e) {}
      if (!valores || !Object.keys(valores).length) { alert('Não há alteração para salvar neste dash.'); return; }
      var lista = Object.keys(valores).map(function (k) { return '• ' + (NOMES[k] || k); }).join('\n');
      if (!confirm('Salvar e publicar para todos que abrem ' + (LeiteDashs.CATALOGO[id] || {}).nome + '?\n\n' + lista)) return;
      b.disabled = true; b.classList.remove('pendente'); b.textContent = 'Salvando…';
      salvar(id, valores).then(function (r) {
        b.textContent = '✓ Salvo'; mostrarInfo({ em: r.em, por: r.por });
        try { if (id === 'painel' && w.phSalvou) w.phSalvou(valores); else if (w.AJUSTES_SALVOU) w.AJUSTES_SALVOU(valores); } catch (e) {}
        try { referencia = estado(); } catch (e) {}
        setTimeout(function () { b.disabled = false; b.textContent = 'Salvar alteração'; }, 2500);
      }).catch(function (e) {
        b.disabled = false; b.textContent = 'Salvar alteração';
        alert('Não foi possível salvar: ' + (e && e.message || e));
      });
    };
  }

  // Aviso ao sair (fechar a aba, voltar ao Início, recarregar) só quando há alteração não salva.
  var pendenteFn = function () { return false; };
  function pendente() { try { return pendenteFn(); } catch (e) { return false; } }
  g.addEventListener('beforeunload', function (ev) {
    if (!pendente()) return;
    ev.preventDefault(); ev.returnValue = 'Há alteração não salva neste dash. Se sair agora, ela se perde.';
    return ev.returnValue;
  });

  function cargaHub(lista) { return pedir({ op: 'hub_carga', dash: 'integra', clientes: lista }); }
  g.Ajustes = { DASHS: DASHS, buscar: buscar, salvar: salvar, cargaHub: cargaHub, aplicar: aplicar, montarBotao: montarBotao, pendente: pendente };
})(window);
