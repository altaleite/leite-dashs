#!/usr/bin/env python3
"""Confere os servidores (Apps Script) antes de publicar. 22/12/2026, depois que a aba Novos clientes do Hub
Integra ficou fora por falta da propriedade BASE_ALTA_FONTE, sem ninguém saber.

Uso: python3 tools/conferir_servidores.py <chaves.json> [--rotacionar]

- Login dos Dashs (?action=saude): nenhuma propriedade obrigatória faltando, e todo arquivo de chaves.json
  (dash/escopo -> id do arquivo) conhecido pelo servidor. Senão aquela versão não abre para ninguém.
  Com --rotacionar a comparação dos arquivos é pulada (as chaves novas só entram depois de colar o .gs).
- Hub (doGet): nenhuma propriedade obrigatória faltando, e a base de vendas que ele usa é a de hub.clientes.
Só nomes e ids de arquivo trafegam (já são públicos no endereço do site); as chaves nunca saem do servidor.
Sai 1 se algo falta. Se o servidor não responde (rede), avisa e sai 0: não trava a publicação por isso.
Lista das propriedades: tools/CONFIGURACOES.md e, no repo do Hub, hub/CONFIGURACOES.md.
"""
import json, re, sys, urllib.request

def url_de(arquivo, var):
    m = re.search(var + r"\s*=\s*'(https://script\.google\.com/[^']+)'", open(arquivo, encoding='utf8').read())
    return m.group(1)

def pegar(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return json.loads(r.read().decode('utf8'))

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    rot = '--rotacionar' in sys.argv
    chaves = json.load(open(args[0], encoding='utf8'))
    raiz = __file__.rsplit('/tools/', 1)[0]
    erros, avisos = [], []

    try:
        s = pegar(url_de(raiz + '/auth.js', 'APPS_SCRIPT_URL') + '?action=saude')
        if not s.get('ok'):
            avisos.append('login: o servidor ainda não tem a conferência (cole o tools/Codigo.gs novo): %s' % s.get('error'))
        else:
            for c in s.get('faltaConfig', []):
                erros.append('login: falta a propriedade %s (%s)' % (c['nome'], c['para']))
            if not rot:
                srv = s.get('dashs', {})
                for d, esc in chaves.items():
                    if d in ('hub', 'metas_resumo'):
                        continue
                    conhecidos = set(srv.get(d) or [])
                    falta = sorted(e for e, v in esc.items() if v.get('f') not in conhecidos)
                    if falta:
                        erros.append('login: DASH_KEYS_%s sem %d versão(ões) (%s). Cole o trecho DASH_KEYS do gerar.py no Apps Script do login'
                                     % (d, len(falta), ', '.join(falta[:5]) + (' …' if len(falta) > 5 else '')))
    except Exception as e:
        avisos.append('login: não consegui conferir (%s)' % e)

    try:
        h = pegar(url_de(raiz + '/hub-cria.js', 'HUB_API'))
        if 'faltaConfig' not in h:
            avisos.append('Hub: o servidor ainda não tem a conferência (cole o Code.gs novo do Hub)')
        else:
            for c in h['faltaConfig']:
                erros.append('Hub: falta a propriedade %s (%s)' % (c['nome'], c['para']))
            f = ((chaves.get('hub') or {}).get('clientes') or {}).get('f')
            if f and h.get('baseAltaArquivo') and h['baseAltaArquivo'] != f:
                erros.append('Hub: BASE_ALTA_FONTE aponta para %s, mas a base publicada é %s' % (h['baseAltaArquivo'], f))
    except Exception as e:
        avisos.append('Hub: não consegui conferir (%s)' % e)

    for a in avisos:
        print('AVISO servidores:', a)
    for e in erros:
        print('FALTA servidores:', e)
    if not erros:
        print('servidores: ok' + (' (com avisos)' if avisos else ''))
    return 1 if erros else 0

if __name__ == '__main__':
    sys.exit(main())
