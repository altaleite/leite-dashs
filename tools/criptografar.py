"""Gera os pacotes criptografados dos dashs para publicar no GitHub Pages.

Uso: python3 criptografar.py <pasta_com_htmls> <pasta_site> <arquivo_chaves.json>

Cada dash vira site/data/<id>.bin = IV(12 bytes) + AES-256-GCM(gzip(html)).
As chaves ficam SÓ no arquivo de chaves (nunca no repositório): o conteúdo
dele vai para as Propriedades do Apps Script (DASH_KEYS).
A chave de cada dash é mantida entre atualizações mensais (reaproveitada
do arquivo de chaves), para não precisar mexer no Apps Script todo mês.
"""
import gzip, json, os, sys, base64, glob, datetime
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

DASHS = {
    "painel":   "Leite_Alta_Painel_*.html",
    "cria":     "Leite_Alta_CRIA_*.html",
    "integra":  "Leite_Alta_Integra_*.html",
    "cashback": "Leite_Alta_Cashback_*.html",
}

def main(src, site, keyfile):
    keys = json.load(open(keyfile)) if os.path.exists(keyfile) else {}
    manifest = {"gerado_em": datetime.datetime.now().isoformat(timespec="minutes"), "dashs": {}}
    os.makedirs(os.path.join(site, "data"), exist_ok=True)
    for did, pat in DASHS.items():
        files = sorted(glob.glob(os.path.join(src, pat)))
        if not files:
            print("AVISO: nada para", did); continue
        f = files[-1]  # versão mais recente pelo sufixo AAAAMMDD
        raw = open(f, "rb").read()
        if did not in keys:
            keys[did] = base64.b64encode(AESGCM.generate_key(256)).decode()
        key = base64.b64decode(keys[did])
        iv = os.urandom(12)
        ct = AESGCM(key).encrypt(iv, gzip.compress(raw, 9), did.encode())
        open(os.path.join(site, "data", did + ".bin"), "wb").write(iv + ct)
        manifest["dashs"][did] = {"arquivo": os.path.basename(f), "bytes": len(iv + ct)}
        print(f"{did}: {os.path.basename(f)} {len(raw)/1e6:.1f} MB -> {len(iv+ct)/1e6:.1f} MB")
    json.dump(keys, open(keyfile, "w"), indent=1)
    json.dump(manifest, open(os.path.join(site, "data", "versao.json"), "w"), ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main(*sys.argv[1:4])
