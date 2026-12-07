"""Identidade permanente das questões (exercícios e pausas do vídeo).

Cada questão recebe um ID que nunca muda e nunca é reutilizado, guardado em
conteudo/ids-questoes.tsv (versionado no git). Ao lado do ID ficam:

- versao: sobe 1 quando o conteúdo que define a questão muda (enunciado,
  resposta, opções, dica). O histórico do aluno continua ligado ao mesmo ID, e
  cada evento guarda a versão respondida.
- hash: impressão digital desse conteúdo ("h2:..."), sensível a maiúsculas e
  pontuação. Hashes antigos, sem prefixo, são reconhecidos e trocados pelo novo
  formato sem subir a versão.
- legado: a referência posicional antiga ("3:0", "P:3:0"), só para migrar
  progressos salvos antes da versão 2.

Como uma questão é reconhecida de um build para outro (mesma aula e mesmo tipo,
nunca pela posição), nesta ordem:
0. decisão editorial em conteudo/ids-decisoes.tsv (pelo hash da questão nova);
1. conteúdo completo igual -> mesmo ID, mesma versão;
2. mesmo enunciado normalizado -> mesmo ID, versão +1, SÓ se a correspondência é
   única nos dois sentidos (uma questão nova e uma antiga com esse enunciado);
3. enunciado parecido (correção de digitação) -> mesmo ID, versão +1, SÓ com um
   vencedor claro nos dois sentidos;
4. nada parecido -> ID novo.
Quando não dá para decidir com segurança (dois candidatos possíveis), o build para
sem alterar o registro e pede uma decisão editorial. Questão que sumiu fica no
registro como "removida"; se voltar com o mesmo conteúdo, recupera o ID.
Tradução, explicação, tempo da pausa e a ordem das opções não mudam o hash.
"""
import copy
import csv
import difflib
import hashlib
import json
import re
import unicodedata

COLUNAS = ["id", "aula", "tipo", "legado", "versao", "hash", "chave", "estado"]
SIMILARIDADE_MINIMA = 0.7
MARGEM = 0.05


def _norm(s):
    s = unicodedata.normalize("NFKC", str(s)).lower().replace("’", "'")
    return re.sub(r"\s+", " ", re.sub(r"[^\w' ]+", " ", s)).strip()


def _texto(s):
    """Normalização mínima para o hash: só espaços e forma Unicode. Maiúsculas e pontuação contam."""
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", str(s))).strip()


def _principal(item):
    t = item.get("tipo", "pausa")
    if t == "ordem":
        return " ".join(item["palavras"])
    if t == "traduzir":
        return item["pt"]
    if t == "ditado":
        return item["en"]
    return item["frase"]


def chave(item):
    """Enunciado normalizado (sem maiúsculas e pontuação): só para achar candidatos."""
    return _norm(_principal(item))


def _nucleo(item, f):
    nucleo = {"tipo": item.get("tipo", "pausa"), "texto": f(_principal(item))}
    if "resposta" in item:
        r = item["resposta"]
        nucleo["resposta"] = sorted(f(x) for x in r) if isinstance(r, list) else f(r)
    if "opcoes" in item:
        nucleo["opcoes"] = sorted(f(o) for o in item["opcoes"])
    if "dica" in item:
        nucleo["dica"] = f(item["dica"])
    return json.dumps(nucleo, ensure_ascii=False, sort_keys=True)


def impressao(item):
    """Hash do que define a questão, sensível a maiúsculas e pontuação."""
    return "h2:" + hashlib.sha256(_nucleo(item, _texto).encode("utf-8")).hexdigest()[:12]


def impressao_v1(item):
    """Formato antigo (sem maiúsculas e pontuação), só para reconhecer registros antigos."""
    n = json.loads(_nucleo(item, _norm))
    n["chave"] = n.pop("texto")
    return hashlib.sha256(json.dumps(n, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:12]


def _mesmo_hash(r, item):
    return r["hash"] == (impressao(item) if r["hash"].startswith("h2:") else impressao_v1(item))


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


def texto(registro):
    """O conteúdo do arquivo de registro (TSV), em ordem estável."""
    import io
    f = io.StringIO()
    w = csv.DictWriter(f, fieldnames=COLUNAS, delimiter="\t", lineterminator="\n")
    w.writeheader()
    for r in sorted(registro, key=_ordem):
        w.writerow({k: r[k] for k in COLUNAS})
    return f.getvalue()


def gravar(caminho, registro):
    """Grava num arquivo temporário e troca de uma vez (nunca deixa o registro pela metade)."""
    import os
    tmp = caminho.with_name(caminho.name + ".tmp")
    tmp.write_text(texto(registro), encoding="utf-8")
    os.replace(tmp, caminho)


def _tipo_reg(item, tipo_item):
    return "pausa" if tipo_item == "p" else item.get("tipo", "pausa")


RE_ID = re.compile(r"^a(\d{3})-([xp])\d+$")
RE_HASH = re.compile(r"^(h2:)?[0-9a-f]{12}$")


def ler_decisoes(caminho):
    """conteudo/ids-decisoes.tsv: aula, tipo (x|p), hash da questão nova, decisao (ID ou 'novo').

    Valida o arquivo inteiro antes de devolver: linha repetida, campos inválidos, ID de outra
    aula ou tipo e dois hashes apontando para o mesmo ID param o build (nada é gravado).
    """
    if not caminho.exists():
        return {}
    with caminho.open(encoding="utf-8", newline="") as f:
        linhas = [r for r in csv.DictReader((l for l in f if not l.startswith("#")), delimiter="\t")]
    erros, decisoes, alvo = [], {}, {}
    for n, r in enumerate(linhas, 2):
        onde = f"linha {n}"
        aula, tipo, h, dec = (r.get("aula") or "").strip(), (r.get("tipo") or "").strip(), (r.get("hash") or "").strip(), (r.get("decisao") or "").strip()
        if not aula.isdigit():
            erros.append(f"{onde}: aula '{aula}' inválida"); continue
        if tipo not in ("x", "p"):
            erros.append(f"{onde}: tipo '{tipo}' inválido (use x ou p)"); continue
        if not RE_HASH.match(h):
            erros.append(f"{onde}: hash '{h}' inválido"); continue
        m = RE_ID.match(dec)
        if dec != "novo" and not m:
            erros.append(f"{onde}: decisão '{dec}' inválida (um ID como a007-x2 ou 'novo')"); continue
        if m and (int(m.group(1)) != int(aula) or m.group(2) != tipo):
            erros.append(f"{onde}: {dec} não é da aula {aula}, tipo {tipo}"); continue
        chave = (int(aula), tipo, h)
        if chave in decisoes:
            erros.append(f"{onde}: decisão repetida para o hash {h} da aula {aula}"); continue
        if m and dec in alvo:
            erros.append(f"{onde}: {dec} já é a decisão da {alvo[dec]}"); continue
        decisoes[chave] = dec
        if m:
            alvo[dec] = onde
    if erros:
        raise SystemExit("ERRO: conteudo/ids-decisoes.tsv inválido. Nada foi gravado.\n  " + "\n  ".join(erros))
    return decisoes


def atribuir(aula, itens, tipo_item, registro, posicao_legado, decisoes=None):
    """Dá ID a cada item da aula (tipo_item: "x" exercício, "p" pausa) e atualiza o registro.

    Devolve (lista de registros na ordem de `itens`, lista de ambiguidades). Com ambiguidade,
    o chamador não deve gravar nada. Determinístico para a mesma entrada.
    """
    decisoes = decisoes or {}
    meus = sorted([r for r in registro if r["aula"] == aula and r["id"][5] == tipo_item], key=_ordem)
    livres = list(meus)  # removidas também: uma questão que volta recupera o ID
    n = len(itens)
    ids, novo, ambiguos = [None] * n, [False] * n, []
    chaves = [chave(it) for it in itens]
    tipos = [_tipo_reg(it, tipo_item) for it in itens]
    hs = [impressao(it) for it in itens]

    # 0) decisão editorial que aponta um ID
    for i in range(n):
        d = decisoes.get((aula, tipo_item, hs[i]))
        if d == "novo":
            novo[i] = True
        elif d:
            r = next((x for x in meus if x["id"] == d), None)
            if r is None:
                raise SystemExit(f"ERRO: ids-decisoes.tsv aponta {d}, que não existe na aula {aula}. Nada foi gravado.")
            if r not in livres:
                raise SystemExit(f"ERRO: ids-decisoes.tsv aponta {d} para duas questões da aula {aula}. Nada foi gravado.")
            ids[i] = r
            livres.remove(r)

    pendentes = lambda: [i for i in range(n) if ids[i] is None and not novo[i]]

    # 1) conteúdo completo igual. Vale também para as decididas como 'novo': no build seguinte a
    #    questão nova já tem registro com esse mesmo conteúdo e precisa receber o MESMO ID.
    for i in [i for i in range(n) if ids[i] is None]:
        cand = [r for r in livres if r["tipo"] == tipos[i] and _mesmo_hash(r, itens[i])]
        if cand:
            ids[i] = cand[0]
            novo[i] = False
            livres.remove(cand[0])

    # 2) mesmo enunciado: só correspondência única nos dois sentidos
    duvida = set()
    for i in pendentes():
        cand = [r for r in livres if r["tipo"] == tipos[i] and r["chave"] == chaves[i]]
        irmas = [j for j in pendentes() if j != i and tipos[j] == tipos[i] and chaves[j] == chaves[i]]
        if len(cand) == 1 and not irmas:
            ids[i] = cand[0]
            livres.remove(cand[0])
        elif cand:
            duvida.add(i)
            ambiguos.append((aula, tipo_item, itens[i], hs[i], [r["id"] for r in cand]))

    # 3) enunciado parecido: só com vencedor claro nos dois sentidos
    sim = lambda a, b: difflib.SequenceMatcher(None, a, b).ratio()
    resto = [i for i in pendentes() if i not in duvida]
    for i in resto:
        if ids[i] is not None:
            continue
        cand = sorted(((sim(chaves[i], r["chave"]), r["id"], r) for r in livres if r["tipo"] == tipos[i]), key=lambda x: (-x[0], x[1]))
        if not cand or cand[0][0] < SIMILARIDADE_MINIMA:
            continue
        q, _, r = cand[0]
        segundo = cand[1][0] if len(cand) > 1 else 0
        rivais = [sim(chaves[j], r["chave"]) for j in resto if j != i and ids[j] is None and tipos[j] == tipos[i]]
        if q - segundo >= MARGEM and all(q - x >= MARGEM for x in rivais):
            ids[i] = r
            livres.remove(r)
        else:
            ambiguos.append((aula, tipo_item, itens[i], hs[i], [c[1] for c in cand if c[0] >= SIMILARIDADE_MINIMA]))
            duvida.add(i)

    if ambiguos:
        return None, ambiguos

    # 4) novos IDs, sem nunca reaproveitar números; versão e hash dos reconhecidos
    proximo = max([int(r["id"][6:]) for r in meus] or [0]) + 1
    for i, it in enumerate(itens):
        if ids[i] is None:
            r = {"id": f"a{aula:03d}-{tipo_item}{proximo}", "aula": aula, "tipo": tipos[i],
                 "legado": posicao_legado(i) if not meus else "", "versao": 1, "hash": hs[i],
                 "chave": chaves[i], "estado": "ativo"}
            proximo += 1
            registro.append(r)
            ids[i] = r
        else:
            r = ids[i]
            if not _mesmo_hash(r, it):
                r["versao"] += 1
            r["hash"] = hs[i]
            r["chave"] = chaves[i]
            r["estado"] = "ativo"
    for r in livres:
        r["estado"] = "removida"
    return ids, []


def aplicar(aulas, caminho, gravar_registro=True):
    """Coloca id, v (versão) e h (hash) em cada exercício e pausa; grava o registro.

    Lê decisões editoriais de ids-decisoes.tsv, na mesma pasta do registro. Se alguma
    questão ficar ambígua, para sem gravar nada. Devolve o mapa de referências legadas -> ID.
    """
    registro = copy.deepcopy(ler(caminho))
    decisoes = ler_decisoes(caminho.with_name("ids-decisoes.tsv"))
    ambiguos, planos = [], []
    for a in aulas:
        aid = a["id"]
        for itens, t, leg in ((a["exercicios"], "x", lambda i, aid=aid: f"{aid}:{i}"),
                              (a.get("paradas", []), "p", lambda i, aid=aid: f"P:{aid}:{i}")):
            regs, amb = atribuir(aid, itens, t, registro, leg, decisoes)
            ambiguos += amb
            planos.append((itens, regs))
    if ambiguos:
        linhas = [f"  aula {aula} ({'exercício' if t == 'x' else 'pausa'}): {_principal(it)[:60]!r}\n"
                  f"    hash {h}; pode ser {', '.join(c) or 'nenhuma'}"
                  for aula, t, it, h, c in ambiguos]
        raise SystemExit("ERRO: identidade ambígua de questões. Nada foi gravado.\n" + "\n".join(linhas) +
                         "\nDecida em conteudo/ids-decisoes.tsv (aula<TAB>tipo x|p<TAB>hash<TAB>ID existente ou 'novo').")
    vistos = set()
    for r in registro:
        if r["id"] in vistos:
            raise SystemExit(f"ERRO: ID repetido no registro: {r['id']}. Nada foi gravado.")
        vistos.add(r["id"])
    for itens, regs in planos:
        for it, r in zip(itens, regs):
            it["id"], it["v"], it["h"] = r["id"], r["versao"], r["hash"]
    legado = {r["legado"]: r["id"] for r in sorted(registro, key=_ordem) if r["legado"]}
    if not gravar_registro:
        return legado, registro       # quem chamou grava junto com o resto do build
    gravar(caminho, registro)
    return legado
