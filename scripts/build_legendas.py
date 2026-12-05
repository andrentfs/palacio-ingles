#!/usr/bin/env python3
"""Converte as legendas do YouTube (legendas/<videoId>.srt|.vtt) em data/legendas/<videoId>.json: [[início, fim, "texto"], ...].

As legendas automáticas do YouTube "rolam" (cada linha nova repete a anterior, com blocos de 10 ms).
Nesse caso guardamos só a linha nova e mostramos as duas últimas juntas, como no YouTube.
Rode antes de scripts/build_curso.py.
"""
import json, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
TS = r"(\d+):(\d{2}):(\d{2})[.,](\d{3})"

def secs(m): h, mi, s, ms = map(int, m); return h * 3600 + mi * 60 + s + ms / 1000

def cues(text):
    # lê linha a linha: as legendas automáticas têm linhas em branco DENTRO das falas
    out, lines = [], text.replace("\r", "").split("\n")
    for k, ln in enumerate(lines):
        m = re.match(TS + r"\s*-->\s*" + TS, ln.strip())
        if m:
            g = m.groups(); out.append([secs(g[:4]), secs(g[4:]), []])
        elif out and not (ln.strip().isdigit() and k + 1 < len(lines) and "-->" in lines[k + 1]):
            out[-1][2].append(re.sub(r"<[^>]+>", "", ln))
    return out

def clean(s): return re.sub(r"\s+", " ", re.sub(r"\[(Music|Música)\]", "", s)).strip()

def convert(path):
    cs = cues(path.read_text(encoding="utf-8"))
    rolling = sum(1 for a, b, _ in cs if b - a < 0.05) > len(cs) * 0.3
    res = []
    if rolling:
        prev = ""
        for a, b, body in cs:
            if b - a < 0.05: continue
            new = clean(next((x for x in reversed(body) if x.strip()), ""))
            if not new: continue
            txt = f"{prev}\n{new}" if prev and res and a - res[-1][1] < 1.5 else new
            res.append([round(a, 2), round(b, 2), txt]); prev = new
    else:
        for a, b, body in cs:
            txt = clean(" ".join(body))
            if txt: res.append([round(a, 2), round(b, 2), txt])
    for i in range(len(res) - 1): res[i][1] = min(res[i][1], res[i + 1][0])
    return res

def main():
    dst = ROOT / "data" / "legendas"; dst.mkdir(parents=True, exist_ok=True)
    for f in sorted((ROOT / "legendas").glob("*.*")):
        if f.suffix not in (".srt", ".vtt"): continue
        r = convert(f)
        (dst / f"{f.stem}.json").write_text(json.dumps(r, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"{f.stem}: {len(r)} falas")

if __name__ == "__main__":
    main()
