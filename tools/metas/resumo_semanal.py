"""Resumo semanal por e-mail (pedido do Fael, 09/12/2026).

montar(D) recebe os dados do dash Metas (METAS_DATA, versão completa) e devolve um resumo curto por
escopo, no mesmo formato de escopo do login: 'todos' (gestores), 'T:<técnico>' e '<DISTRITAL>'.
Cada pessoa recebe só o da própria carteira (regra: nunca cliente de outra carteira).

cifrar(obj, chave) gera o arquivo publicado em data/metas/resumo.bin, que o Apps Script do login
(tools/ResumoSemanal.gs) baixa e abre com a chave guardada nas propriedades do script.
Formato: nonce(16) + tag(32) + ct, ct = gzip(json) XOR fluxo HMAC-SHA256(chave, nonce || contador),
tag = HMAC-SHA256(chave, nonce || ct). (O Apps Script não tem AES; HMAC-SHA256 ele tem.)
"""
import json, gzip, hmac, hashlib, os, datetime

N_ALERTAS = 8


def _soma(a, n=None):
    return sum((a or [])[:n] if n is not None else (a or []))


def _carteira(D, c, ano, n):
    ids = [l['id'] for l in D['linhas']]
    ph = D['phasing2027']
    real = lambda a, l: c['real'].get(str(a), {}).get(l, {'f': [0] * 12})['f']
    o = {'tipo': c['tipo'], 'nome': c['nome'], 'linhas': []}
    tr = ta = tm = tmm = 0
    for L in D['linhas']:
        l = L['id']
        r, a = _soma(real(ano, l), n), _soma(real(ano - 1, l), n)
        mano = c['meta'].get(l, {}).get('f', 0)
        mac = mano * sum(ph[l][:n]) if ano == D['ano_meta'] else None
        # mês do corte
        rm = real(ano, l)[n - 1] if n else 0
        am = real(ano - 1, l)[n - 1] if n else 0
        mm = mano * ph[l][n - 1] if (ano == D['ano_meta'] and n) else None
        o['linhas'].append({'nome': L['nome'], 'real': round(r), 'ant': round(a), 'meta_ac': round(mac) if mac is not None else None,
                            'meta_ano': round(mano), 'mes_real': round(rm), 'mes_ant': round(am), 'mes_meta': round(mm) if mm is not None else None})
        tr += r; ta += a; tm += mano; tmm += mac or 0
    o['total'] = {'real': round(tr), 'ant': round(ta), 'meta_ano': round(tm), 'meta_ac': round(tmm) if ano == D['ano_meta'] else None}
    # alertas: clientes com meta (ou que compravam) e sem compra há mais de N dias, maiores primeiro
    corte = datetime.date.fromisoformat(D['corte'])
    lim = corte - datetime.timedelta(days=D['dias_alerta'])
    al = []
    for k in c['clientes']:
        ult = datetime.date.fromisoformat(k['u'])
        peso = sum((k.get('m') or {}).values()) or _soma(k.get(str(ano - 1)))
        if ult < lim and peso > 0:
            al.append({'cliente': k['c'], 'ultima': ult.strftime('%d/%m/%Y'), 'dias': (corte - ult).days, 'meta': round(sum((k.get('m') or {}).values()))})
    al.sort(key=lambda x: -x['meta'])
    o['alertas'] = al[:N_ALERTAS]; o['n_alertas'] = len(al); o['meta_alerta'] = sum(x['meta'] for x in al)
    return o


def montar(D):
    from gerar_metas import ranking
    corte = datetime.date.fromisoformat(D['corte'])
    ano, n = corte.year, corte.month
    rk = ranking(D)
    out = {'corte': corte.strftime('%d/%m/%Y'), 'ano': ano, 'mes': n, 'ano_meta': D['ano_meta'],
           'gerado': D['gerado'], 'escopos': {}}
    tot = {}
    for c in D['carteiras']:
        r = _carteira(D, c, ano, n)
        lst = rk.get(c['tipo'], [])
        for i, x in enumerate(lst):
            if x['nome'] == c['nome']:
                r['posicao'] = {'pos': i + 1, 'de': len(lst), 'valor': x['valor'], 'tipo_valor': x['tipo_valor']}
        esc = ('T:' + c['nome']) if c['tipo'] == 'Técnico' else c['nome']
        out['escopos'][esc] = r
        tot[c['tipo'] + '|' + c['nome']] = r
    # gestores: ranking completo (só nomes e %), sem lista de clientes
    out['escopos']['todos'] = {'ranking': {t: [{'nome': x['nome'], 'valor': x['valor'], 'tipo_valor': x['tipo_valor']} for x in v] for t, v in rk.items()},
                               'alerta': {k: {'n': v['n_alertas'], 'meta': v['meta_alerta'], 'meta_ano': v['total']['meta_ano']} for k, v in tot.items()}}
    return out


def _fluxo(chave, nonce, n):
    out = bytearray(); i = 0
    while len(out) < n:
        out += hmac.new(chave, nonce + i.to_bytes(4, 'big'), hashlib.sha256).digest(); i += 1
    return bytes(out[:n])


def cifrar(obj, chave):
    pt = gzip.compress(json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf8'), 9)
    nonce = os.urandom(16)
    ct = bytes(a ^ b for a, b in zip(pt, _fluxo(chave, nonce, len(pt))))
    tag = hmac.new(chave, nonce + ct, hashlib.sha256).digest()
    return nonce + tag + ct


def decifrar(blob, chave):
    nonce, tag, ct = blob[:16], blob[16:48], blob[48:]
    assert hmac.compare_digest(tag, hmac.new(chave, nonce + ct, hashlib.sha256).digest())
    pt = bytes(a ^ b for a, b in zip(ct, _fluxo(chave, nonce, len(ct))))
    return json.loads(gzip.decompress(pt))
