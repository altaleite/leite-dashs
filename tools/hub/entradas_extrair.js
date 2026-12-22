// injetado no fim do HTML do Integra: usa as funções do próprio dash (anYears/anBase/anSemenLeiteSet/GEO)
window.addEventListener('load',function(){setTimeout(function(){
 try{
  var anos=anYears(),cli={},maxM={};
  anos.forEach(function(y){var b=anBase(y);maxM[y]=b.maxM;b.map.forEach(function(e){
    var o=cli[e.k];if(!o){o=cli[e.k]={n:e.nome,v:{}};}
    var arr=[],tem=false;for(var i=0;i<AN_NL;i++){var x=Math.round(e.v[i]);arr.push(x);if(x)tem=true;}
    if(tem)o.v[y]=arr;});});
  var sl=anSemenLeiteSet(),out=[];
  Object.keys(cli).forEach(function(k){var o=cli[k];if(!Object.keys(o.v).length)return;var g=anGeo(k),G=GEO.N[k];
    out.push([o.n,g[0],g[1],g[2],G?G[3]:-1,G?G[4]:1,sl.has(k)?1:0,o.v]);});
  // última venda da base inteira do dash (a mesma data do "Dados até" no topo do dash Integra)
  var ate=(state.salesRaw||[]).reduce(function(a,r){return r.date&&r.date>a?r.date:a;},'');
  var r={ate:ate,linhas:AN_LIN,nomes:AN_LIN.map(anLabel),anos:anos,maxM:maxM,meses:MESES,c:out};
  var p=document.createElement('pre');p.id='ENTRADAS_OUT';p.textContent=JSON.stringify(r);document.body.appendChild(p);
 }catch(e){var p2=document.createElement('pre');p2.id='ENTRADAS_OUT';p2.textContent='ERRO '+e.message;document.body.appendChild(p2);}
},3000);});
