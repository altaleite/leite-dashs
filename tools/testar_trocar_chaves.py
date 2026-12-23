#!/usr/bin/env python3
"""Confere, com chaves inventadas, que o servidor (TrocaChaves.gs + Codigo.gs + Gestao.gs, rodados no Node) e o
tools/trocar_chaves.py chegam às mesmas chaves, que pedido falso é recusado, que dá para desfazer e que sessão só
passa por POST. Uso: python3 tools/testar_trocar_chaves.py"""
import base64, hashlib, json, os, subprocess, sys, tempfile, time
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import trocar_chaves as T

JS = r"""
const fs=require('fs'),vm=require('vm'),crypto=require('crypto'),[,,dir,arq]=process.argv,E=JSON.parse(fs.readFileSync(arq));
const props={SEGREDO:'s'},kv={},assina=b=>[...b].map(x=>x<<24>>24);
const sp={getProperty:k=>k in props?props[k]:null,setProperty:(k,v)=>{props[k]=v},getProperties:()=>({...props}),setProperties:o=>Object.assign(props,o)};
const linhas=[['email','nome','perfil','dashs','ativo','carteira'],['a@x.test','A','Gestor','todos','SIM','']];
const c=vm.createContext({console:{error(){}},Date,PropertiesService:{getScriptProperties:()=>sp},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
 SpreadsheetApp:{flush(){},getActive:()=>({getSheetByName:n=>n==='Acessos'?{getDataRange:()=>({getValues:()=>linhas})}:{appendRow(){}}})},
 ContentService:{MimeType:{},createTextOutput:t=>({t,setMimeType(){return this}})},
 Utilities:{Charset:{UTF_8:'utf8'},DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(a,v)=>assina(crypto.createHash(a).update(v,'utf8').digest()),
  computeHmacSha256Signature:(v,k)=>assina(crypto.createHmac('sha256',k).update(v,'utf8').digest()),base64Encode:b=>Buffer.from(b).toString('base64'),
  base64EncodeWebSafe:b=>Buffer.from(b).toString('base64url')}});
for(const f of ['Codigo.gs','gestao/Gestao.gs','TrocaChaves.gs'])vm.runInContext(fs.readFileSync(dir+'/'+f,'utf8'),c);
c.kvGet_=(m,k)=>kv[k]===undefined?null:kv[k];c.kvPut_=(m,k,v)=>{kv[k]=JSON.parse(JSON.stringify(v))};
for(const d in E.velhas)if(!['hub','metas_resumo'].includes(d))props['DASH_KEYS_'+d]=JSON.stringify(E.velhas[d]);
const post=o=>JSON.parse(c.doPost({postData:{contents:JSON.stringify(o)}}).t),tira=()=>{const o={};for(const k in props)if(k.startsWith('DASH_KEYS_'))o[k.slice(10)]=JSON.parse(props[k]);return o};
const R={falso:post({action:'trocar_chaves',pedido:E.ativar.pedido,prova:'00'}),velho:post(E.vencido),antes:tira()};
R.ativou=post(E.ativar);R.depois=tira();R.hub=kv.base_alta;R.repetido=post(E.ativar);
const exp=Date.now()+1e6,s={email:'a@x.test',token:c.assinar_('a@x.test',exp),expires:exp};
R.verify=post({action:'verify',...s});R.verifyRuim=post({action:'verify',...s,token:'x'});R.keys=post({action:'dash_keys',...s});
c.GET_SESSAO_ATE=0;R.get=c.doGet({parameter:{action:'verify',...s}}).t;R.saude=JSON.parse(c.doGet({parameter:{action:'saude'}}).t).ok;
R.desfez=post(E.desfazer);R.volta=tira();
console.log(JSON.stringify(R));
"""


def ent(s):
    return {'k': base64.b64encode(hashlib.sha256(s.encode()).digest()).decode(), 'f': hashlib.sha256(b'f' + s.encode()).hexdigest()[:16]}


def main():
    v = {d: {e: ent(d + e) for e in ['todos'] + [f'PESSOA Ç {i}' for i in range(12)] + ['T:Quem Saiu']} for d in ('cria', 'integra')}
    v['share'] = {'todos': ent('share')}
    v['share']['T:Quem Saiu'] = v['share']['PESSOA Ç 1'] = v['share']['todos']
    v['hub'] = {'clientes': ent('hub')}
    v['metas_resumo'] = {'todos': ent('resumo')}
    lote, seg, tirar = 'ab' * 16, T.segredo(v), ['T:Quem Saiu']
    n = T.derivar(v, lote, tirar)

    def ped(op, em=None):
        t = json.dumps({'op': op, 'lote': lote, 'tirar': tirar, 'hub': v['hub']['clientes']['f'], 'em': em or int(time.time() * 1000)}, ensure_ascii=False)
        return {'action': 'trocar_chaves', 'pedido': t, 'prova': T._hmac(t, seg).hexdigest()}
    with tempfile.TemporaryDirectory() as tmp:
        a, j = os.path.join(tmp, 'e.json'), os.path.join(tmp, 't.js')
        json.dump({'velhas': v, 'ativar': ped('ativar'), 'desfazer': ped('desfazer'), 'vencido': ped('ativar', 1)}, open(a, 'w'))
        open(j, 'w').write(JS)
        r = json.loads(subprocess.run(['node', j, AQUI, a], check=True, capture_output=True, text=True).stdout)
    so = lambda m: {d: e for d, e in m.items() if d not in T.SO_LOCAL}
    assert not r['falso']['ok'] and not r['velho']['ok'] and r['antes'] == so(v), 'pedido falso ou vencido mexeu nas chaves'
    assert r['ativou']['ok'] and r['depois'] == so(n), 'servidor e Python chegaram a chaves diferentes'
    assert 'T:Quem Saiu' not in json.dumps(r['depois'], ensure_ascii=False)
    assert r['depois']['share']['PESSOA Ç 1'] == r['depois']['share']['todos'], 'versão única deixou de ser única'
    assert r['hub'] == {'url': T.SITE + 'data/hub/' + n['hub']['clientes']['f'] + '.bin', 'k': n['hub']['clientes']['k']}
    assert not r['repetido']['ok'], 'o mesmo pedido valeu duas vezes'
    assert r['verify'] == {'ok': True} and r['verifyRuim'] == {'ok': False} and r['keys']['dashs']['cria']['k'] == n['cria']['todos']['k']
    assert r['get'] == 'Atualize a página.' and r['saude'] is True
    assert r['desfez']['ok'] and r['volta'] == so(v), 'desfazer não voltou às chaves de antes'
    print('troca de chaves: ok')


if __name__ == '__main__':
    main()
