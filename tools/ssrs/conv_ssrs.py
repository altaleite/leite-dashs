"""Converte o CSV do SSRS VendasPorPeriodoAnalitico (distritais) para o layout do Power BI (18 colunas).
Uso: python3 -I conv_ssrs.py <csv> <base_pb.pkl> <saida.pkl>"""
import sys, pandas as pd, unicodedata
csv, basepk, out = sys.argv[1:4]
def br(x):
    if pd.isna(x): return 0.0
    s=str(x).strip().replace('.','').replace(',','.')
    try: return float(s)
    except: return 0.0
c=pd.read_csv(csv,dtype=str,encoding='utf-8-sig')
c=c.apply(lambda s:s.str.strip() if s.dtype==object else s)
# Nota sem distrital (24/12/2026: sêmen de corte a R$ 7, 20 linhas): vale o distrital da mesma regional no próprio CSV,
# que é também o distrito cujo relatório trouxe a linha.
sem=c.DMNAME.isna()
if sem.any():
    dm=c[~sem].groupby('REVENUEBU1').DMNAME.agg(lambda s:s.mode()[0])
    c.loc[sem,'DMNAME']=c.REVENUEBU1[sem].map(dm)
    assert c.DMNAME.notna().all(), 'nota sem distrital e com regional desconhecida'
    print('notas sem distrital, preenchidas pela regional:', int(sem.sum()))
b=pd.read_pickle(basepk)
b['COD']=b.PRODUTO.str.split(' - ').str[0].str.strip()
ref=b.sort_values('DATA').groupby('COD').last()
uf_estado=b.assign(UF=b.ESTADO.str[:2]).groupby('UF').ESTADO.agg(lambda s:s.mode()[0]).to_dict()
GL={}
# GLCLASS do SSRS -> do PB pelos códigos que aparecem nos dois
o=pd.DataFrame()
o['DISTRITAL']=c.DMNAME
o['REGIONAL']=c.REVENUEBU1.str.upper()
o['VENDEDOR']=c.SRNAME.fillna(c.DMNAME)
cid=c.CITY.fillna('')
uf=cid.str.rsplit('-',n=1).str[-1].str.strip()
o['ESTADO']=uf.map(uf_estado).fillna(uf)
o['CLIENTE']=c.CMNAME
o['MUNICIPIO']=uf+' '+cid.str.rsplit('-',n=1).str[0].str.strip()
cod=c.ITEMCODE.str.strip()
o['RACA']=cod.map(ref.RACA)
o['SUBRACA']=cod.map(ref.SUBRACA)
o['PRODUTO']=cod+' - '+c.ITEMDESC.fillna('').str.strip()
o['PASTA']=cod.map(ref.PASTA)
o['GLCLASS']=cod.map(ref.GLCLASS)
o['DATA']=pd.to_datetime(c.DATEISSUE,format='%d/%m/%Y')
o['PRECO']=c.PRICEPERUNIT.map(br)
o['CUSTO']=0.0
o['QUANTIDADE']=c.QUANTITYORDERED.map(br).astype(int)
o['COMISSAO']=0.0; o['PARTICIPACAO']=0.0; o['PRAZOMEDIO']=0
# códigos novos (fora do Power BI): GLCLASS/PASTA pela classe do SSRS (+raça) e RACA pelo código da raça,
# aprendidos dos pares já conhecidos neste mesmo CSV
k=o.RACA.notna()
par=pd.DataFrame({'gl':c.GLCLASS,'rc':c.RACA.fillna(''),'G':o.GLCLASS,'P':o.PASTA,'R':o.RACA})[k]
m2=par.groupby(['gl','rc'])[['G','P']].agg(lambda x:x.mode()[0])
m1=par.groupby('gl')[['G','P']].agg(lambda x:x.mode()[0])
mr=par.groupby('rc').R.agg(lambda x:x.mode()[0])
for i in o.index[~k]:
    gl,rc=c.at[i,'GLCLASS'],(c.at[i,'RACA'] if pd.notna(c.at[i,'RACA']) else '')
    g=m2.loc[(gl,rc)] if (gl,rc) in m2.index else (m1.loc[gl] if gl in m1.index else None)
    if g is not None: o.at[i,'GLCLASS'],o.at[i,'PASTA']=g.G,g.P
    o.at[i,'RACA']=mr.get(rc,rc)
o['_NOVO']=~k
o['_VALOR']=c.VALUEORDERED.map(br); o['_CSVGL']=c.GLCLASS; o['_CSVRACA']=c.RACA; o['_CFOP']=c.CFOP; o['_NF']=c.NFNO
o.to_pickle(out)
print(len(o), 'códigos novos (mapeados pela classe):', int((~k).sum()), 'sem classe:', int(o.GLCLASS.isna().sum()))
