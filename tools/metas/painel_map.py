import pandas as pd
def classify(n):
    """Devolve (area, chave) para cada linha do Power BI, igual ao Painel."""
    g=n.GLCLASS; r=n.RACA.str[:2]; sr=n.SUBRACA; pc=n.PRODUTO.str[:5]
    sex=g.str.contains('SEXADO')
    imp=g.str.contains('AMERICA DO NORTE'); nac=g.isin(['LEITE NACIONAL','LEITE SEXADO NACIONAL'])
    key=pd.Series(None,index=n.index,dtype=object); area=pd.Series(None,index=n.index,dtype=object)
    pre=sex.map({True:'511',False:'011'})
    js=imp&pc.isin(['734HO','634HO'])
    eu_imp=imp&~js&r.isin(['HO','JE','BS'])
    key[eu_imp]=pre[eu_imp]+r[eu_imp]
    key[js]=pre[js]+'JS'
    hn=nac&(r=='HO'); key[hn]=pre[hn]+'HN'
    jn=nac&(r=='JE'); key[jn]=pre[jn]+'JN'
    area[key.notna()]='eu'
    cs=sex.map({True:'s',False:'c'})
    trk=pd.Series(None,index=n.index,dtype=object)
    trk[nac&(r=='GO')&sr.str.contains('3/4')]='g34'
    trk[nac&(r=='GO')&(sr.str.contains('5/8')|sr.str.contains('SINTETICO'))]='g58'
    trk[nac&(r=='GL')]='gl'; trk[nac&(r=='GT')]='guz'; trk[nac&(r=='SD')]='sdi'
    m=trk.notna(); key[m]=trk[m]+cs[m]; area[m]='tr'
    cod=n.PRODUTO.str.split(' - ').str[0]
    for c,k in [('X0092','colostro_470g'),('X0168','colostro_47kg'),('746834','sos_beef')]:
        mm=cod==c; key[mm]=k; area[mm]='neo'
    mm=n.GLCLASS=='MONITORAMENTO DE ANIMAIS'; key[mm]='acw'; area[mm]='pr'
    return area,key
