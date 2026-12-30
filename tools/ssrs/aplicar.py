"""Troca o bloco de vendas (SN..SALES) e as séries EMP_* pelo resultado de importar.js.
Uso: python3 -I aplicar.py <src.html> <bi.json> <saida.html> <stamp> <ult dd/mm/aaaa>"""
import sys, json, gzip, base64, re
src, bj, dst, stamp, ult = sys.argv[1:6]
t = open(src, encoding='utf8').read(); B = json.load(open(bj))
d = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
i = t.index('const SN=['); j = t.index('const EMP_TOTAL=', i)
z = base64.b64encode(gzip.compress(d(B['sales']).encode('utf8'), 9)).decode()
blk = (f"const SN={d(B['SN'])};\nconst SC={d(B['SC'])};\nconst SP={d(B['SP'])};\nconst SM={d(B['SM'])};\nconst SR={d(B['SR'])};\n"
       "function _b64bytes_(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}\n"
       f'const SALES=JSON.parse(pako.ungzip(_b64bytes_("{z}"),{{to:"string"}}));\n')
t = t[:i] + blk + t[j:]
for n, v in B['EMP'].items():
    m = re.search(r'const ' + n + r'\s*=\s*', t)
    s0 = m.end(); _, e = json.JSONDecoder().raw_decode(t, s0)
    t = t[:s0] + d(v) + t[e:]
t, nn = re.subn(r"jan/2025 a \d\d/\d\d/2026 \(Power BI até 30/11 \+ relatório de vendas dos distritais de 01 a \d\d/\d\d\)",
                f"jan/2025 a {ult} (Power BI até 30/11 + relatório de vendas dos distritais de 01 a {ult[:5]})", t)
# dezembro/2026 em diante é a base única do BI, não mais o relatório dos distritais (27/12/2026)
t = t.replace('(Power BI até 30/11/2026 + distritais em dezembro', '(base única do Power BI')
t, nst = re.subn(r"const EMBED_STAMP='\d{8}[^']*'", f"const EMBED_STAMP='{stamp}'", t, count=1); assert nst == 1
open(dst, 'w', encoding='utf8').write(t)
print(dst.split('/')[-1], len(B['sales']), 'linhas', B['after'])
