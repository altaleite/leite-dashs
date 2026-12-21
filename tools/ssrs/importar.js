// Importa a base (JSON aoa no layout do Power BI) no dash, pelo parseSales/setSales do próprio dash.
// Uso: node importar.js <src.html> <base.json> <saida.json>
const { chromium } = require('/opt/node-tools/node_modules/playwright'); const fs=require('fs');
const L='/home/user/work/libs/';
const [src, base, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({args:['--js-flags=--max-old-space-size=6144']}); const p = await b.newPage(); const errs=[];
  p.on('pageerror',e=>errs.push(e.message));p.on('crash',()=>console.log('CRASH'));p.on('console',m=>{if(/IMP/.test(m.text()))console.log(m.text())}); p.on('dialog',d=>d.dismiss());
  await p.route(/xlsx/, r=>r.fulfill({path:L+'xlsx-0.18.5/dist/xlsx.full.min.js',contentType:'application/javascript'}));
  await p.route(/[Cc]hart/, r=>r.fulfill({path:L+'chart.js-4.4.1/dist/chart.umd.js',contentType:'application/javascript'}));
    await p.route(/^https?:\/\/(?!127\.0\.0\.1).*/, r=>r.request().url().match(/xlsx|[Cc]hart/)?r.fallback():r.abort());
  await p.goto('file://'+src,{waitUntil:'load',timeout:300000}); await p.waitForTimeout(8000);
  const res = await p.evaluate(async(BASEURL)=>{
    const before={n:state.salesAllRaw.length, max:state.salesAllRaw.reduce((a,r)=>r.date>a?r.date:a,'')};
    console.log('IMP fetch');const aoa=await (await fetch(BASEURL)).json();console.log('IMP aoa '+aoa.length);
    const wb={SheetNames:['P'],Sheets:{P:{}}}; const _s2j=XLSX.utils.sheet_to_json; XLSX.utils.sheet_to_json=()=>aoa;
    const rows=parseSales(wb); XLSX.utils.sheet_to_json=_s2j;console.log('IMP parsed '+rows.length); setSales(rows,false);
    const exportRows=state.salesAllRaw||state.salesRaw;
    const u=k=>[...new Set(exportRows.map(s=>s[k]))];
    const SN=u('cliente'),SC=u('categoria'),SP=u('produto'),SM=u('municipio'),SR=u('regional');
    const ix=a=>new Map(a.map((v,i)=>[v,i])); const sn=ix(SN),sc=ix(SC),sp=ix(SP),sm=ix(SM),sr=ix(SR);
    const sales=exportRows.map(s=>[sn.get(s.cliente),s.codigo,sc.get(s.categoria),sp.get(s.produto),s.raca,s.qtd,s.valor,s.mes,s.ano,s.operacao==='DEVOLUCAO'?1:0,sm.get(s.municipio),sr.get(s.regional),s.dist,s.date,s.vendedor,s.uf,s.glclass,s.pasta,s.subraca]);
    refreshEmpSeries();
    const after={n:exportRows.length, nSem:state.salesRaw.length, max:exportRows.reduce((a,r)=>r.date>a?r.date:a,''),
      emp2026:EMP_TOTAL['2026'].reduce((a,b)=>a+b,0), dep2026:EMP_LEITE_DEP['2026'].reduce((a,b)=>a+b,0), depDez:EMP_LEITE_DEP['2026'][11]};
    return {before,after,SN,SC,SP,SM,SR,sales,EMP:{EMP_TOTAL,EMP_LEITE_DEP,EMP_SEM_LEITE,EMP_SEM_LEITE_DOSES}};
  },'http://127.0.0.1:8765/'+require('path').basename(base));
  fs.writeFileSync(out, JSON.stringify(res));
  console.log(src.split('/').pop(), JSON.stringify(res.before), JSON.stringify(res.after), 'ERROS:', errs.slice(0,3));
  await b.close();
})();
