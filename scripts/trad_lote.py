#!/usr/bin/env python3
"""Tradução das legendas feita no próprio chat, lote a lote (sem API).

  python3 scripts/trad_lote.py status              # quanto falta
  python3 scripts/trad_lote.py proximo [--n 60]    # mostra o próximo lote numerado
  python3 scripts/trad_lote.py grava <video> <arquivo.json>   # grava um array JSON de traduções

O lote mostrado por "proximo" são as primeiras N frases ainda sem tradução daquele vídeo;
"grava" casa o array, na ordem, com essas mesmas frases e confere a quantidade.
Regras de tradução: ver SISTEMA em scripts/traduzir_legendas.py e TRADUCAO.md.
"""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from traduzir_legendas import ROOT, PT_DIR, pendentes, carregar_feito

CURSO = json.loads((ROOT / "data" / "curso.json").read_text(encoding="utf-8"))


def frases(v):
    return [x for x in json.loads((ROOT / "data" / "legendas" / f"{v}.json").read_text(encoding="utf-8"))]


def falta(v):
    feito = carregar_feito(v)
    return [i for i, x in enumerate(frases(v)) if x[3] not in feito]


def fila():
    return [(v, a) for v, a in pendentes(CURSO) if (ROOT / "data" / "legendas" / f"{v}.json").exists() and falta(v)]


def mmss(t): return f"{int(t // 60)}:{t % 60:04.1f}"


def proximo(n):
    f = fila()
    if not f: print("Nada a traduzir."); return
    v, aula = f[0]
    fr, idx = frases(v), falta(v)[:n]
    print(f"VÍDEO {v} — aula {aula} — {len(falta(v))} frases faltando neste vídeo, {len(f)} vídeos na fila")
    paradas = [p for a in CURSO["aulas"] if a["video"]["id"] == v for p in a.get("paradas", [])]
    if paradas:
        print("\nPAUSAS deste vídeo (a tradução da frase ANTES do tempo não pode entregar a resposta):")
        for p in paradas: print(f"  {mmss(p['t'])}  {p['frase']}  → {p['resposta']}")
    feito = carregar_feito(v)
    print("\nCONTEXTO (não traduzir):")
    for x in fr[max(0, idx[0] - 4):idx[0]]: print(f"  - {x[3]}  ⇒ {feito.get(x[3], '')}")
    print(f"\nTRADUZA estas {len(idx)} linhas (responda com um array JSON de {len(idx)} strings):")
    for k, i in enumerate(idx, 1): print(f"{k}. [{mmss(fr[i][1])}] {fr[i][3]}")


def grava(v, arq):
    out = json.loads(pathlib.Path(arq).read_text(encoding="utf-8"))
    fr, idx = frases(v), falta(v)
    assert isinstance(out, list) and all(isinstance(s, str) and s.strip() for s in out), "precisa ser um array de textos não vazios"
    assert len(out) <= len(idx), f"{len(out)} traduções, mas só faltam {len(idx)}"
    feito = carregar_feito(v)
    for i, s in zip(idx, out): feito[fr[i][3]] = s.replace("\t", " ").replace("\n", " ").strip()
    PT_DIR.mkdir(parents=True, exist_ok=True)
    (PT_DIR / f"{v}.tsv").write_text("".join(f"{x[3]}\t{feito[x[3]]}\n" for x in fr if x[3] in feito), encoding="utf-8")
    print(f"✓ {v}: +{len(out)} (faltam {len(idx) - len(out)} neste vídeo)")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    if cmd == "proximo": proximo(int(sys.argv[3]) if "--n" in sys.argv else 60)
    elif cmd == "grava": grava(sys.argv[2], sys.argv[3])
    else:
        f = fila(); print(f"{len(f)} vídeos, {sum(len(falta(v)) for v, _ in f)} frases faltando")
