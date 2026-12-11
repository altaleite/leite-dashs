"""Atualiza a V10 com o export comum do BI e as extrações fiscais, em pasta privada."""

import argparse
from collections import Counter, defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
import json
import hashlib
import math
from pathlib import Path
import re

if __package__:
    from . import interface
else:
    import interface

from openpyxl import load_workbook
from openpyxl.utils.datetime import from_excel

MODELO = re.compile(r"(?m)^const (M|C5)=(\{[^\n]*\});$")
SEMENTE = re.compile(r"^(?:011|511)(HO|JE|BS|GL|GO|SD|GT|GU|GZ)\d+[A-Z]*$")
EUROPEU = {"HO", "JE", "BS"}
MARCA = "margem-fontes-v1"
ESCALA_COMERCIAL = 1_000_000


def texto(valor):
    return " ".join(str(valor or "").strip().split())


def codigo(valor):
    sku = texto(valor).upper().split(" - ", 1)[0]
    if re.fullmatch(r"11[A-Z]{2}\d+[A-Z]*", sku):
        return "0" + sku
    return sku


def numero(valor):
    if not isinstance(valor, (float, int)) or not math.isfinite(valor):
        raise ValueError("Encontrado valor numérico ausente ou inválido na fonte.")
    return valor


def data(valor, origem):
    if isinstance(valor, (int, float)):
        valor = from_excel(valor, origem)
    if isinstance(valor, datetime):
        return valor.date().isoformat()
    if isinstance(valor, date):
        return valor.isoformat()
    return date.fromisoformat(str(valor)[:10]).isoformat()


def centavos(valor):
    return int((Decimal(str(valor)) * 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))


def carregar(arquivo, campos):
    wb = load_workbook(arquivo, read_only=True, data_only=True)
    try:
        linhas = iter(wb.worksheets[0].values)
        cab = [texto(x).upper() for x in next(linhas)]
        colunas = [cab.index(c) for c in campos]
        for linha in linhas:
            if len(linha) > max(colunas) and linha[colunas[0]] not in (None, ""):
                yield [linha[i] for i in colunas], wb.epoch
    finally:
        wb.close()


def catalogo(modelo):
    historico = {r[3]: r[0] for r in modelo["d"] if r[0] >= 67}
    return {**historico, **{sku: int(i) for i, p in modelo["p"].items() for sku in p[2]}}


def classificar(sku, produtos):
    if sku in produtos:
        return produtos[sku]
    semen = SEMENTE.fullmatch(sku)
    if not semen or sku in {"511SD01045", "011SD01010"}:
        return None
    return (67 if semen[1] in EUROPEU else 69) + (sku.startswith("511"))


def ler_bi(arquivo, produtos, inicio):
    campos = ("DATA", "PRODUTO", "GLCLASS", "ESTADO", "PRECO", "QUANTIDADE",
              "COMISSAO", "CLIENTE", "REGIONAL", "DISTRITAL", "VENDEDOR", "MUNICIPIO", "PRAZOMEDIO", "RACA")
    quantidades = defaultdict(lambda: [0, 0, 0])
    grupos = defaultdict(list)
    total = escopo = 0
    ate = ""
    por_dia = Counter()
    for r, origem in carregar(arquivo, campos):
        total += 1
        dia = data(r[0], origem)
        por_dia[dia] += 1
        if dia < inicio:
            continue
        ate = max(ate, dia)
        sku = codigo(r[1])
        gl, uf = texto(r[2]).upper(), texto(r[3]).upper()[:2]
        raca = texto(r[13]).upper()[:2]
        genex = "GENEX" in texto(r[7]).upper()
        # Perímetro da conferência do Painel Executivo, com separação por raça.
        semen_leite = ((gl.startswith("LEITE") and raca != "SM") or
                       (sku == "001HO15834" and gl == "OUTROS"))
        if semen_leite and sku not in {"511SD01045", "011SD01010"}:
            sexado = "SEXADO" in gl
            if raca in EUROPEU and "CONSIGNADO" not in gl and not (sku == "001HO15834" and genex):
                pid = 67 + sexado
            elif raca in {"GL", "GO", "SD", "GT", "GU"}:
                pid = 69 + sexado
            else:
                continue
        else:
            pid = produtos.get(sku)
            if pid is None or pid >= 67 or genex:
                continue
        if gl.startswith(("EMBR", "EVOLUTION")) or gl in {"BOTIJOES", "NITROGENIO", "PRESTACAO DE SERVICOS"}:
            continue
        preco, qtd = numero(r[4]), numero(r[5])
        receita = centavos(preco * qtd)
        escopo += 1
        entrada = quantidades[pid, dia[:7], uf]
        entrada[0] += 1
        entrada[1] += qtd
        # Somar a precisão do export antes de arredondar o período para centavos.
        entrada[2] += round(preco * qtd * ESCALA_COMERCIAL)
        if preco > 0 and qtd > 0:
            perfil = tuple(texto(x).upper() for x in r[7:12])
            if r[12] in (None, ""):
                prazo = None
            else:
                prazo = numero(r[12])
            grupos[dia, uf, sku, centavos(preco)].append((perfil, qtd, numero(r[6]), receita, prazo))
    if not total or not escopo:
        raise ValueError("Exportação comercial vazia para o escopo do painel.")
    resumo = [[*k, *v] for k, v in sorted(quantidades.items())]
    return grupos, resumo, {"total": total, "scope": escopo, "asof": ate, "no_ultimo_dia": por_dia[ate]}


def chave_fiscal(r):
    # A identidade fica limitada às colunas da nota disponíveis nas extrações.
    return tuple(r[i] for i in (0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12))


def ler_fiscal(arquivos, produtos, linhas_anteriores, inicio):
    campos = ("NF", "SERIE", "DT. EMISSAO", "ORDERTYPE", "GLCLASS", "UF", "COD. ITEM",
              "DESC. ITEM", "QUANTIDADE", "CUSTO", "COMISSÃO", "IMPOSTO", "VALOR", "MARGEM")
    anteriores = {chave_fiscal(r): r for r in linhas_anteriores}
    linhas, fontes, chaves = [], {}, Counter()
    grupos = defaultdict(set)
    fim = ""
    pendencias = {}
    for arquivo in arquivos:
        stats = fontes[arquivo.name] = Counter()
        ocorrencias = Counter()
        aceitas = Counter()
        grupos_fonte = defaultdict(set)
        for r, origem in carregar(arquivo, campos):
            sku, gl = codigo(r[6]), texto(r[4]).upper()
            if not sku or not r[2]:
                continue
            pid = classificar(sku, produtos)
            if pid is None or (pid in (67, 68) and gl not in {"DR01", "DR10", "SD01", "SD10"}) or (
                pid in (69, 70) and gl not in {"DR02", "DR10", "SD10"}
            ):
                continue
            tipo = texto(r[3]).upper()
            if tipo not in {"FI", "VR", "FX"}:
                stats["operações fora do escopo"] += 1
                continue
            dia = data(r[2], origem)
            if dia < inicio:
                continue
            q, custo, com, imp, receita, margem = (numero(x) for x in r[8:14])
            if sku == "CMS2014-24BRZ" and re.search(r"\bCAIXA\s+12\b", texto(r[7]).upper()):
                # O código e a descrição de embalagem divergem nas extrações.
                chave_pendente = (dia, texto(r[0]), texto(r[1]), sku, q, receita)
                pendencias.setdefault(chave_pendente, [dia, sku, q, receita, arquivo.name])
                stats["embalagem a validar"] += 1
                continue
            linha = [pid, dia, texto(r[5]).upper(), sku, texto(r[7]) if pid >= 67 else "", tipo,
                     texto(r[0]), texto(r[1]), q, round(custo, 6), round(com, 6), round(imp, 6),
                     round(receita, 6), 0, "", arquivo.name, ""]
            identidade = (pid, dia, linha[2], sku, tipo, linha[6], linha[7])
            chave = chave_fiscal(linha)
            ocorrencias[chave] += 1
            if ocorrencias[chave] <= chaves[chave] or ocorrencias[chave] > 1:
                stats["sobreposição ou repetição exata"] += 1
                continue
            if grupos[identidade] and chave not in grupos[identidade]:
                # Os arquivos anteriores na ordem fornecida prevalecem nessa nota.
                stats["conflito entre fontes"] += 1
                continue
            anterior = anteriores.get(chave)
            if anterior:
                linha[13:15] = anterior[13:15]
                linha[16] = anterior[16]
            elif tipo == "FX" or (tipo == "FI" and q > 0 and receita > 0 and custo <= 0) or abs(receita - custo - com - imp - margem) > max(.05, abs(receita) * .0001):
                linha[13], linha[16] = 1, "Operação, custo ou margem fiscal a conferir"
            linhas.append(linha)
            grupos_fonte[identidade].add(chave)
            aceitas[chave] += 1
            stats["adicionados"] += 1
            fim = max(fim, dia)
        chaves.update(aceitas)
        for identidade, valores in grupos_fonte.items():
            grupos[identidade].update(valores)
    if not linhas:
        raise ValueError("Extrações fiscais vazias para o escopo do painel.")
    return linhas, fontes, fim, list(pendencias.values())


def conciliar(fiscal, comerciais, info):
    filas = defaultdict(list)
    for i, r in enumerate(fiscal):
        if r[5] == "FI" and r[8] > 0 and r[12] > 0:
            filas[r[1], r[2], r[3], centavos(r[12] / r[8])].append((i, r))
    resultado = dict(info, match={}, dims=[], amb=[], mism=[], eligible=sum(map(len, filas.values())))
    ids = {}
    for k, linhas in filas.items():
        grupo = comerciais.get(k)
        if not grupo:
            continue
        perfis = {g[0] for g in grupo}
        indices = [i for i, _ in linhas]
        if len(perfis) != 1:
            resultado["amb"].extend(indices)
            continue
        perfil = next(iter(perfis))
        if not perfil[0]:
            continue
        q = sum(g[1] for g in grupo)
        com = centavos(sum(g[2] for g in grupo))
        dinheiro = sum(g[3] for g in grupo)
        if (abs(q - sum(r[8] for _, r in linhas)) > .0001
                or abs(com - centavos(sum(r[10] for _, r in linhas))) > 2
                or abs(dinheiro - centavos(sum(r[12] for _, r in linhas))) > 2):
            resultado["mism"].extend(indices)
            continue
        if perfil not in ids:
            ids[perfil] = len(ids)
            resultado["dims"].append(perfil)
        # Prazo só entra quando disponível para todo o grupo.
        prazo = (round(sum(g[1] * g[4] for g in grupo) / q, 2)
                 if all(g[4] is not None for g in grupo) else None)
        resultado["match"].update({i: [ids[perfil], prazo] for i in indices})
    return resultado


def literal(objeto):
    return json.dumps(objeto, ensure_ascii=True, separators=(",", ":"), allow_nan=False).replace("<", "\\u003c")


def verificar(html, aprovacao):
    m, c = [json.loads(z.group(2)) for z in MODELO.finditer(html)]
    if m.get("meta", {}).get("motor") != MARCA or not m.get("bi") or not m.get("d") or c["eligible"] < len(c["match"]):
        raise ValueError("Margem precisa ser gerada com as duas fontes pelo montar.py.")
    if (not aprovacao or aprovacao.get("sha256") != hashlib.sha256(html.encode("utf-8")).hexdigest()
            or not aprovacao.get("responsavel") or not aprovacao.get("aprovado_em")):
        raise ValueError("Sem homologação financeira para o conteúdo exato deste lote de Margem.")


def gerar(modelo, bi, fiscais):
    ds = list(MODELO.finditer(modelo))
    if [x.group(1) for x in ds] != ["M", "C5"]:
        raise ValueError("A estrutura dos dados da V10 não foi encontrada.")
    m, c_original = [json.loads(x.group(2)) for x in ds]
    produtos = catalogo(m)
    inicio = min(r[1][:4] for r in m["d"]) + "-01-01"
    comerciais, m["bi"], info = ler_bi(bi, produtos, inicio)
    d, stats, fiscal_ate, pendencias = ler_fiscal(fiscais, produtos, m["d"], inicio)
    c = conciliar(d, comerciais, info)
    original = Counter(chave_fiscal(r) for r in m["d"])
    novo = Counter(chave_fiscal(r) for r in d)
    antigas = {chave_fiscal(m["d"][int(i)]): tuple(texto(x).upper() for x in c_original["dims"][w[0]]) for i, w in c_original["match"].items()}
    novas = {chave_fiscal(d[int(i)]): tuple(c["dims"][w[0]]) for i, w in c["match"].items()}
    comparacao = {
        "fiscal_original": len(m["d"]), "fiscal_novo": len(d),
        "fiscal_ausente": sum((original - novo).values()), "fiscal_novo_vs_original": sum((novo - original).values()),
        "conciliado_original": len(c_original["match"]), "conciliado_novo": len(c["match"]),
        "identidades_divergentes": sum(antigas[k] != novas[k] for k in antigas.keys() & novas.keys()),
        "identidades_ausentes": len(antigas.keys() - novas.keys()), "identidades_novas": len(novas.keys() - antigas.keys()),
    }
    m["meta"].update({"precoOriginal": m["meta"]["asof"], "asof": fiscal_ate, "biAte": c["asof"], "escalaComercial": ESCALA_COMERCIAL, "fiscalAte": fiscal_ate,
                      "motor": MARCA, "geradoEm": datetime.now(timezone.utc).isoformat(),
                      "stats": stats, "scope": len(d), "base": len(d), "excluded": 0, "quarantine": 0})
    m["pendencias"] = pendencias
    m["meta"]["quarantine"] = len(pendencias)
    m["d"] = d
    for z, obj in reversed(list(zip(ds, (m, c)))):
        modelo = modelo[:z.start(2)] + literal(obj) + modelo[z.end(2):]
    return interface.aplicar(modelo), comparacao


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--modelo", type=Path, required=True)
    p.add_argument("--bi", type=Path, required=True)
    p.add_argument("--fiscal", type=Path, nargs="+", required=True, help="Ordem de precedência das extrações")
    p.add_argument("--saida", type=Path, required=True, help="Diretório privado de homologação")
    a = p.parse_args()
    html, comparacao = gerar(a.modelo.read_text(encoding="utf8"), a.bi, a.fiscal)
    a.saida.mkdir(parents=True, exist_ok=True, mode=0o700)
    destino = a.saida / "Leite_Alta_Margem_Homologacao.html"
    if destino.resolve() == a.modelo.resolve():
        p.error("A saída deve ser diferente do modelo existente.")
    with destino.open("w", encoding="utf8") as f:
        f.write(html)
    destino.chmod(0o600)
    comparacao["sha256"] = hashlib.sha256(html.encode("utf-8")).hexdigest()
    print(json.dumps(comparacao, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
