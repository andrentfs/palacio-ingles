"""Identidade permanente das questões (exercícios e pausas do vídeo).

Cada questão recebe um ID que nunca muda e nunca é reutilizado, guardado em
conteudo/ids-questoes.tsv (versionado no git). Ao lado do ID ficam:

- versao: sobe 1 quando o conteúdo que define a questão muda (enunciado,
  resposta, opções corretas). O histórico do aluno continua ligado ao mesmo ID.
- hash: impressão digital desse conteúdo, para detectar a mudança.
- legado: a referência posicional antiga ("3:0", "P:3:0"), usada só para
  migrar progressos salvos antes da versão 2.

Como uma questão é reconhecida de um build para outro, dentro da mesma aula e
do mesmo tipo, sem olhar a posição:
1. mesmo texto-chave normalizado -> mesmo ID;
2. texto parecido (correção de digitação) -> mesmo ID, versão +1 se o hash mudou;
3. nada parecido -> ID novo.
Reordenar, corrigir digitação, mudar tradução, explicação ou tempo da pausa
não troca o ID. Questão que sumiu do conteúdo fica no registro como "removida".
"""
import csv
import difflib
import hashlib
import json
import re
import unicodedata

COLUNAS = ["id", "aula", "tipo", "legado", "versao", "hash", "chave", "estado"]
SIMILARIDADE_MINIMA = 0.7


def _norm(s):
    s = unicodedata.normalize("NFKC", str(s)).lower().replace("’", "'")
    return re.sub(r"\s+", " ", re.sub(r"[^\w' ]+", " ", s)).strip()


def chave(item):
    """Texto que identifica a questão para quem a lê."""
    t = item.get("tipo", "pausa")
    if t == "ordem":
        return _norm(" ".join(item["palavras"]))
    if t == "traduzir":
        return _norm(item["pt"])
    if t == "ditado":
        return _norm(item["en"])
    return _norm(item["frase"])


def impressao(item):
    """Hash do que define a questão. Tradução, explicação e tempos ficam de fora:
    são apresentação e não devem mudar a versão."""
    nucleo = {"tipo": item.get("tipo", "pausa"), "chave": chave(item)}
    if "resposta" in item:
        r = item["resposta"]
        nucleo["resposta"] = sorted(_norm(x) for x in r) if isinstance(r, list) else _norm(r)
    if "opcoes" in item:
        nucleo["opcoes"] = sorted(_norm(o) for o in item["opcoes"])
    if "dica" in item:
        nucleo["dica"] = _norm(item["dica"])
    bruto = json.dumps(nucleo, ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(bruto.encode("utf-8")).hexdigest()[:12]


def ler(caminho):
    if not caminho.exists():
        return []
    with caminho.open(encoding="utf-8", newline="") as f:
        linhas = list(csv.DictReader(f, delimiter="\t"))
    for r in linhas:
        r["aula"] = int(r["aula"])
        r["versao"] = int(r["versao"])
    return linhas


def _ordem(r):
    return (r["aula"], r["id"][5], int(r["id"][6:]))


def gravar(caminho, registro):
    registro = sorted(registro, key=_ordem)
    with caminho.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLUNAS, delimiter="\t", lineterminator="\n")
        w.writeheader()
        for r in registro:
            w.writerow({k: r[k] for k in COLUNAS})


def _tipo_reg(item, tipo_item):
    return "pausa" if tipo_item == "p" else item.get("tipo", "pausa")


def atribuir(aula, itens, tipo_item, registro, posicao_legado):
    """Dá ID a cada item da aula (tipo_item: "x" exercício, "p" pausa) e atualiza o registro.

    Devolve a lista de IDs, na ordem de `itens`. Determinístico para a mesma entrada.
    """
    meus = [r for r in registro if r["aula"] == aula and r["id"][5] == tipo_item]
    livres = list(meus)  # removidas também: uma questão que volta recupera o ID
    ids = [None] * len(itens)
    chaves = [chave(it) for it in itens]

    # 1) texto-chave idêntico
    for i, it in enumerate(itens):
        tipo = _tipo_reg(it, tipo_item)
        for r in livres:
            if r["tipo"] == tipo and r["chave"] == chaves[i]:
                ids[i] = r
                livres.remove(r)
                break

    # 2) texto parecido: os pares mais parecidos primeiro
    pares = []
    for i, it in enumerate(itens):
        if ids[i] is not None:
            continue
        tipo = _tipo_reg(it, tipo_item)
        for r in livres:
            if r["tipo"] == tipo:
                q = difflib.SequenceMatcher(None, chaves[i], r["chave"]).ratio()
                if q >= SIMILARIDADE_MINIMA:
                    pares.append((-q, i, r["id"], r))
    for _, i, _, r in sorted(pares, key=lambda p: (p[0], p[1], p[2])):
        if ids[i] is None and r in livres:
            ids[i] = r
            livres.remove(r)

    # 3) novos IDs, sem nunca reaproveitar números
    proximo = max([int(r["id"][6:]) for r in meus] or [0]) + 1
    for i, it in enumerate(itens):
        h = impressao(it)
        if ids[i] is None:
            r = {"id": f"a{aula:03d}-{tipo_item}{proximo}", "aula": aula, "tipo": _tipo_reg(it, tipo_item),
                 "legado": posicao_legado(i) if not meus else "", "versao": 1, "hash": h,
                 "chave": chaves[i], "estado": "ativo"}
            proximo += 1
            registro.append(r)
            ids[i] = r
        else:
            r = ids[i]
            if r["hash"] != h:
                r["versao"] += 1
                r["hash"] = h
            r["chave"] = chaves[i]
            r["estado"] = "ativo"
    for r in livres:
        r["estado"] = "removida"
    return ids


def aplicar(aulas, caminho):
    """Coloca id, v (versão) e h (hash) em cada exercício e pausa; grava o registro.

    Devolve o mapa de referências legadas -> ID, para migrar progressos v1.
    """
    registro = ler(caminho)
    for a in aulas:
        aid = a["id"]
        for itens, t, leg in ((a["exercicios"], "x", lambda i, aid=aid: f"{aid}:{i}"),
                              (a.get("paradas", []), "p", lambda i, aid=aid: f"P:{aid}:{i}")):
            regs = atribuir(aid, itens, t, registro, leg)
            for it, r in zip(itens, regs):
                it["id"], it["v"], it["h"] = r["id"], r["versao"], r["hash"]
    gravar(caminho, registro)
    vistos = set()
    for r in registro:
        if r["id"] in vistos:
            raise SystemExit(f"ERRO: ID repetido no registro: {r['id']}")
        vistos.add(r["id"])
    return {r["legado"]: r["id"] for r in sorted(registro, key=_ordem) if r["legado"]}
