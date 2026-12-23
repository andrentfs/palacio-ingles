#!/usr/bin/env python3
"""Ajuda a escrever as perguntas durante o vídeo (linhas Q de conteudo/semana-XX.txt) com os tempos certos.

  python3 scripts/perguntas_video.py ver 36 37 38      mostra os melhores trechos da legenda de cada aula, com o número das linhas
  python3 scripts/perguntas_video.py linhas 36 40 60   mostra as linhas 40 a 60 da aula 36
  python3 scripts/perguntas_video.py por arquivo.txt   confere e grava no conteúdo

No arquivo, cada aula começa com "# <nº>" e cada pergunta diz as linhas da legenda, não os tempos:
  42 > 45 | pergunta {opção/opção certa*/opção} | explicação
O vídeo pausa logo antes da linha 42 e o resultado aparece no fim da linha 45. Quando a legenda não sabe o tempo exato da
linha (ADR 0030), vale o começo certo do bloco: a pausa nunca cai depois de a resposta começar.
"""
import json, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_curso as B

ROOT = B.ROOT
CURSO = {a["id"]: a for a in json.loads((ROOT / "data/curso.json").read_text(encoding="utf-8"))["aulas"]}
PISTA = re.compile(r"\b(means?|meaning|called|say|difference|different|past|present|future|because|instead|remember|careful|mistake|wrong|correct|incorrect|negative|question|formal|informal|use|used|verb|noun|adjective|opposite|same as|short for|stands? for|pronounce\w*|sounds?|never|always|not)\b", re.I)
VAZIAS = set("the a an to of and or in on at is are am was be i you he she it we they my your his her this that do does did have has for with not so but if there what how when where who can will would".split())


def linhas(n):
    f = ROOT / "data/legendas" / f"{CURSO[n]['video']['id']}.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else []


def palavras(s): return re.findall(r"[a-z']+", s.lower())
def incerto(x): return x[5] if len(x) > 5 else [x[1], x[2]]


def trechos(n, partes=6, larg=6):
    """O melhor trecho de cada parte do vídeo: perguntas, definições e palavras da aula."""
    L, a = linhas(n), CURSO[n]
    if not L: return []
    chave = {w for t in a["exemplos"] + [x for r in a["regra"] for x in r] for w in palavras(t)} - VAZIAS
    nota = [2.2 * x[3].count("?") + 1.2 * len(PISTA.findall(x[3])) + len(chave & set(palavras(x[3]))) for x in L]
    ini = next((i for i, x in enumerate(L) if x[1] > 25), 0); fim = len(L) - max(3, len(L) // 25)
    out, passo = [], (fim - ini) / partes
    for p in range(partes):
        a0, b0 = int(ini + p * passo), int(ini + (p + 1) * passo)
        k = max(range(a0, max(a0 + 1, b0 - larg + 1)), key=lambda i: sum(nota[i:i + larg]))
        if out and k <= out[-1][1]: k = out[-1][1] + 1
        out.append((k, min(k + larg, len(L)) - 1))
    return out


def mostrar(n, faixas):
    a, L = CURSO[n], linhas(n)
    print(f"\n# {n} {a['titulo']} | " + " ; ".join(" = ".join(r) for r in a["regra"]) + (f" | já tem {len(a['paradas'])}" if a.get("paradas") else ""))
    if not L: print("  sem legenda")
    for i, j in faixas: print("  " + " ".join(f"[{k}]{L[k][3]}" for k in range(i, j + 1)))


def tempos(L, i, j):
    """Pausa antes de a linha i começar com certeza; resultado depois de a linha j terminar com certeza."""
    de, ate = incerto(L[i])[0], incerto(L[j])[1]
    antes = max([L[k][2] for k in range(max(0, i - 3), i) if L[k][1] < de - .01] or [0])
    t = max(antes, de - .4) if antes < de else de
    return round(int(t * 10 + .999) / 10 if int(t * 10 + .999) / 10 <= de + .04 else int(t * 10) / 10, 1), round(max(L[j][2], min(ate, L[j][2] + 6)), 1)


mmss = lambda t: f"{int(t // 60)}:{t % 60:04.1f}"


def conferir(n, texto):
    m = re.match(r"^(\d+) > (\d+) \| (.+)$", texto)
    if not m: return None, [f"aula {n}: formato: {texto[:70]}"], []
    i, j, L, er, av = int(m[1]), int(m[2]), linhas(n), [], []
    if not (0 < i <= j < len(L)): return None, [f"aula {n}: linhas {i} > {j} não existem"], []
    t, f = tempos(L, i, j); q = f"~{mmss(t)} > {mmss(f)} | {m[3]}"; p = B.build_parada(q, f"aula {n}")
    if len(p["opcoes"]) < 2 or len(set(p["opcoes"])) != len(p["opcoes"]): er.append(f"aula {n} [{i}]: opções repetidas")
    if f - t > 60: er.append(f"aula {n} [{i}]: a resposta demora {f - t:.0f} s")
    if t < 8: er.append(f"aula {n} [{i}]: cedo demais ({t})")
    # a resposta em inglês precisa ser dita depois da pausa, e não logo antes dela
    dita = palavras(" ".join(x[3] for x in L[i:j + 1])); antes = " ".join(palavras(" ".join(x[3] for x in L[:i] if x[1] > t - 25)))
    r = " ".join(palavras(p["resposta"]))
    if r and r in antes and len(r) > 3 and all(ord(c) < 128 for c in p["resposta"]): av.append(f"aula {n} [{i}]: “{p['resposta']}” já aparece nos 25 s antes")
    todas = palavras(" ".join(x[3] for x in L))
    if r and set(palavras(p["resposta"])) <= set(todas) and not set(palavras(p["resposta"])) & set(dita): av.append(f"aula {n} [{i}]: “{p['resposta']}” não é dita nas linhas {i} a {j}")
    return (t, q), er, av


def por(arq):
    novas, n = {}, None
    for ln in pathlib.Path(arq).read_text(encoding="utf-8").splitlines():
        if ln.startswith("# "): n = int(ln.split()[1]); novas.setdefault(n, [])
        elif ln.strip(): novas[n].append(ln.strip())
    er, av, pronto = [], [], {}
    for n, qs in novas.items():
        if CURSO[n].get("paradas"): er.append(f"aula {n}: já tem perguntas"); continue
        ok = []
        for q in qs: r, e, a = conferir(n, q); er += e; av += a; ok += [r] if r else []
        ok.sort()
        k = 1
        while k < len(ok):                                       # duas pausas coladas atrapalham a aula: fica a primeira
            fim = B.secs(ok[k - 1][1].split(" > ")[1].split(" | ")[0], "")
            if ok[k][0] >= fim + 5: k += 1; continue
            print(f"tirei da aula {n}, colada na anterior: {ok.pop(k)[1][:90]}")
            if len(ok) < 2: er.append(f"aula {n}: ficou com menos de 2 perguntas")
        pronto[n] = [q for _, q in ok]
    for x in av: print("aviso:", x)
    if er: print("\n".join("ERRO " + x for x in er)); return 1
    for arq_s in sorted((ROOT / "conteudo").glob("semana-*.txt")):
        blocos = re.split(r"(?m)^(?=# \d+)", arq_s.read_text(encoding="utf-8")); mudou = False
        for k, b in enumerate(blocos):
            m = re.match(r"# (\d+)", b)
            if m and pronto.get(int(m[1])):
                blocos[k] = b.rstrip("\n") + "\n" + "".join(f"Q: {q}\n" for q in pronto[int(m[1])]) + b[len(b.rstrip("\n")) + 1:]; mudou = True
        if mudou: arq_s.write_text("".join(blocos), encoding="utf-8")
    print(f"ok: {sum(map(len, pronto.values()))} perguntas em {len(pronto)} aulas")
    return 0


if __name__ == "__main__":
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == "por": sys.exit(por(args[0]))
    if cmd == "linhas": mostrar(int(args[0]), [(int(args[1]), min(int(args[2]), len(linhas(int(args[0]))) - 1))])
    else:
        for x in args: mostrar(int(x), trechos(int(x)))
