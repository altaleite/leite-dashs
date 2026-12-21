"""Base = Power BI jan/25-nov/26 (intocado) + dezembro do SSRS distritais convertido.
Uso: python3 -I montar_base.py <base_pb.pkl> <dez_conv.pkl> <saida.json> [<saida.pkl>]"""
import sys, json, pandas as pd
b=pd.read_pickle(sys.argv[1]); d=pd.read_pickle(sys.argv[2])
pb=b[b.DATA<'2026-12-01']
cols=list(pb.columns)
d=d[cols]
assert d.DATA.min()>=pd.Timestamp('2026-12-01'), d.DATA.min()
m=pd.concat([pb,d],ignore_index=True)
if len(sys.argv)>4: m.to_pickle(sys.argv[4])
m=m.copy(); m['DATA']=m.DATA.dt.strftime('%Y-%m-%d')
m=m.astype(object).where(m.notna(),'')
json.dump([cols]+m.values.tolist(),open(sys.argv[3],'w'),ensure_ascii=False,default=str)
print('PB',len(pb),'dez',len(d),'total',len(m),'dez R$',round((d.PRECO*d.QUANTIDADE).sum(),2),'ult',d.DATA.max())
