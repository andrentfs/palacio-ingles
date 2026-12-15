#!/usr/bin/env python3
"""Escolhe os trechos do ditado com o áudio do professor (ADR 0030) e grava data/ditados.json.

    python3 scripts/build_ditados.py            # gera data/ditados.json
    python3 scripts/build_ditados.py --verifica # só confere se o arquivo está em dia (sai com 1 se não)

Determinístico: o mesmo curso e as mesmas legendas dão sempre o mesmo arquivo.

Regras:
- só entram legendas MANUAIS (as legendas automáticas do YouTube trazem marcas de tempo por palavra
  no .vtt) ou de vídeos listados em conteudo/ditados-revisados.txt, depois de revisão humana;
- trecho com 4 a 12 palavras e 2 a 8 s, começando em maiúscula e terminando em . ? ! (frase inteira);
- prefere trechos com palavras da regra ou dos exemplos da aula; até 5 por aula, afastados 15 s ou mais;
- aula sem legenda aprovada fica sem ditado de vídeo (o ditado por voz sintética continua valendo).
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
POR_AULA = 5
MIN_PAL, MAX_PAL = 4, 12
MIN_DUR, MAX_DUR = 2.0, 8.0
AFASTAMENTO = 15.0
MARGEM = 0.25    # segundos antes e depois do trecho, para não cortar a fala
POUCO_UTEIS = {"i", "you", "he", "she", "it", "we", "they", "a", "an", "the", "is", "am", "are", "my",
               "your", "his", "her", "to", "of", "and", "in", "on", "at", "do", "does", "not", "that", "this"}


def hash32(txt):
    """Igual a Palacio.frases.hash32 (FNV-1a sobre charCodeAt(0) de cada caractere): a versão muda se o texto muda."""
    h = 2166136261
    for c in txt:
        cp = ord(c)
        if cp > 0xFFFF:                       # JS usa só a primeira metade (surrogate) do caractere
            cp = 0xD800 + ((cp - 0x10000) >> 10)
        h ^= cp
        h = (h * 16777619) & 0xFFFFFFFF
    return h % 2147483646 + 1


def palavras(txt):
    return re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", txt.replace("’", "'"))


def legenda_manual(video_id, revisados):
    """True se há um .vtt do vídeo sem marcas de tempo por palavra (legenda feita por pessoa)."""
    arquivos = sorted((ROOT / "legendas").glob(f"{video_id}.*vtt"))
    if not arquivos:
        return False
    if video_id in revisados:
        return True
    return all(not re.search(r"<\d\d:\d\d:\d\d\.\d{3}>|<c[ >.]", a.read_text(encoding="utf-8", errors="ignore")) for a in arquivos)


def revisados():
    p = ROOT / "conteudo" / "ditados-revisados.txt"
    if not p.exists():
        return set()
    return {ln.split("#")[0].strip() for ln in p.read_text(encoding="utf-8").splitlines() if ln.split("#")[0].strip()}


def vocabulario(aula):
    regra = " ".join(x for par in aula.get("regra", []) for x in par)
    txt = (regra + " " + " ".join(aula.get("exemplos", []))).lower()
    return {w for w in palavras(txt) if w not in POUCO_UTEIS}


def candidato(c):
    _ap, ini, fim, en = c[0], c[1], c[2], c[3]
    pt = c[4] if len(c) > 4 else ""
    ws = palavras(en)
    dur = fim - ini
    if not (MIN_PAL <= len(ws) <= MAX_PAL and MIN_DUR <= dur <= MAX_DUR):
        return None
    if re.search(r"[\[\]♪#(){}]", en) or not re.match(r"^[A-Z\"“']", en) or not re.search(r"[.?!][\"”']?$", en.strip()):
        return None
    return {"ini": ini, "fim": fim, "en": en.strip(), "pt": pt.strip(), "ws": {w.lower() for w in ws}}


def escolher(aula, cues):
    vocab = vocabulario(aula)
    cands = [x for x in (candidato(c) for c in cues) if x]
    for x in cands:
        x["pontos"] = len(x["ws"] & vocab)
    cands = [x for x in cands if x["pontos"] >= 1]      # só trechos que usam a regra ou os exemplos da aula
    cands.sort(key=lambda x: (-x["pontos"], x["ini"]))
    escolhidos = []
    for x in cands:
        if len(escolhidos) >= POR_AULA:
            break
        if all(abs(x["ini"] - y["ini"]) >= AFASTAMENTO for y in escolhidos):
            escolhidos.append(x)
    return sorted(escolhidos, key=lambda x: x["ini"])


def montar():
    curso = json.loads((ROOT / "data" / "curso.json").read_text(encoding="utf-8"))
    ok = revisados()
    out, sem_legenda, so_auto = {}, [], []
    for aula in curso["aulas"]:
        vid = aula["video"]["id"]
        arq = ROOT / "data" / "legendas" / f"{vid}.json"
        if not arq.exists():
            sem_legenda.append(aula["id"])
            continue
        if not legenda_manual(vid, ok):
            so_auto.append(aula["id"])
            continue
        itens = []
        for x in escolher(aula, json.loads(arq.read_text(encoding="utf-8"))):
            ini = round(max(0.0, x["ini"] - MARGEM), 2)
            fim = round(x["fim"] + MARGEM, 2)
            itens.append({"id": f"D:{aula['id']}:{int(round(x['ini'] * 10))}", "vid": vid, "ini": ini, "fim": fim,
                          "en": x["en"], "pt": x["pt"], "v": hash32(x["en"])})
        if itens:
            out[str(aula["id"])] = itens
    return {"v": 1, "aulas": out}, sem_legenda, so_auto


def main(argv):
    dados, sem_legenda, so_auto = montar()
    texto = json.dumps(dados, ensure_ascii=False, separators=(",", ":")) + "\n"
    alvo = ROOT / "data" / "ditados.json"
    if "--verifica" in argv:
        if not alvo.exists() or alvo.read_text(encoding="utf-8") != texto:
            print("data/ditados.json está desatualizado: rode scripts/build_ditados.py")
            return 1
        return 0
    alvo.write_text(texto, encoding="utf-8")
    n = sum(len(v) for v in dados["aulas"].values())
    print(f"ok: {n} trechos em {len(dados['aulas'])} aulas; sem legenda: {len(sem_legenda)}; só legenda automática (aguardam revisão): {len(so_auto)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
