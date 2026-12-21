"""Extração Colostro/AltaLYTE (layout VendasPorCartegoriaAnalitico) = extração anterior até 30/11 + dezembro do CSV dos distritais.
Uso: python3 -I conv_colyte.py <csv_distritais> <extracao_anterior.xlsx> <colostro|altalyte> <saida.xlsx>"""
import sys, pandas as pd
csv, ant, tipo, out = sys.argv[1:5]
def br(x):
    s=str(x).strip().replace('.','').replace(',','.')
    try: return float(s)
    except: return 0.0
c=pd.read_csv(csv,dtype=str,encoding='utf-8-sig').apply(lambda s:s.str.strip())
desc=c.ITEMDESC.fillna('').str.upper()
if tipo=='colostro': c=c[c.GLCLASS.eq('COLOSTRO')]; cat='COLOSTRO'
else: c=c[desc.str.contains('LYTE')]; cat='ALTA LYTE'
a=pd.read_excel(ant); a['DT. FATURAMENTO']=pd.to_datetime(a['DT. FATURAMENTO'])
a=a[a['DT. FATURAMENTO']<'2026-12-01']
cid=c.CITY.fillna('')
n=pd.DataFrame({'REGIONAL':c.REVENUEBU1,'CLIENTE':c.CMNAME,'PERFIL':c.Textbox6,'PRAZO MEDIO':pd.to_numeric(c.AVGTERM,errors='coerce'),
 'CIDADE':cid.str.rsplit('-',n=1).str[0].str.strip(),'UF':cid.str.rsplit('-',n=1).str[-1].str.strip(),
 'DT. FATURAMENTO':pd.to_datetime(c.DATEISSUE,format='%d/%m/%Y'),'NOTA FISCAL':pd.to_numeric(c.NFNO,errors='coerce'),
 'OPERAÇÃO':c.CFOP,'CATEGORIA':cat,'RAÇA':'NAO APLICAVEL','CÓDIGO PRODUTO':c.ITEMCODE,'NOME USUAL':c.ITEMDESC,'PARTIDA':c.BATCHNO,
 'QUANTIDADE':c.QUANTITYORDERED.map(br),'PREÇO UNIT':c.PRICEPERUNIT.map(br),'VALOR VENDA':c.VALUEORDERED.map(br),'COND. PGTO':c.PNPTD,
 'MÊS':c.MONTH,'ANO':pd.to_numeric(c.YEAR),'DISTRITAL':c.DMNAME,'REGIONAL.1':c.RMNAME,'VENDEDOR':c.SRNAME,'SEX/CONV':None,'DESTINO':c.CFOP})
m=pd.concat([a,n[a.columns]],ignore_index=True)
m.to_excel(out,index=False,sheet_name='VendasPorCartegoriaAnalitico')
print(tipo,'até nov',len(a),'dez',len(n),'dez R$',round(n['VALOR VENDA'].sum(),2),'ult',n['DT. FATURAMENTO'].max())
