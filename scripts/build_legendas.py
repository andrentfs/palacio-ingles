#!/usr/bin/env python3
"""Converte as legendas do YouTube (legendas/<videoId>.srt|.vtt) em frases de uma linha:
data/legendas/<videoId>.json = [[aparece, começa, termina, "frase", "tradução", [de, até]], ...]

- [de, até] só existe quando o começo ou o fim é palpite: a legenda deu um tempo só para um bloco com várias frases.
  A frase é dita em algum ponto entre `de` e `até`. Quem toca o áudio de um trecho precisa olhar isto (ADR 0030).

- Cada frase tem até ~12 palavras e corta no ponto, interrogação ou vírgula.
- A frase aparece quando a anterior termina de ser falada (ou até LEAD s antes, se houver silêncio)
  e sai quando o professor termina de falá-la.
- As frases são cortadas nos tempos das pausas (cuts), para nunca mostrar a resposta antes da hora.
Usado por scripts/build_curso.py, que passa os tempos das pausas de cada vídeo.
"""
import html, re

LEAD, MAXW = 5.0, 12
TS = r"(\d+):(\d{2}):(\d{2})[.,](\d{3})"

def secs(g): h, mi, s, ms = map(int, g); return h * 3600 + mi * 60 + s + ms / 1000

def cues(text):
    # linha a linha: as legendas automáticas têm linhas em branco DENTRO das falas
    out, lines = [], text.replace("\r", "").split("\n")
    for k, ln in enumerate(lines):
        m = re.match(TS + r"\s*-->\s*" + TS, ln.strip())
        if m:
            g = m.groups(); out.append([secs(g[:4]), secs(g[4:]), []])
        elif out and not (ln.strip().isdigit() and k + 1 < len(lines) and "-->" in lines[k + 1]):
            out[-1][2].append(ln)
    return out

def clean(s):
    s = html.unescape(re.sub(r"<[^>]+>", "", s)).replace("\xa0", " ")   # &nbsp; e outros códigos HTML
    s = re.sub(r"\[(Music|Música|Applause)\]", "", s, flags=re.I)
    return re.sub(r"\s+", " ", s).strip()

def spread(words, a, b):
    """Distribui palavras sem tempo próprio pelo intervalo, proporcional ao tamanho. É um palpite: o que se sabe
    de verdade é que elas são ditas entre a e b, e isso vai junto (últimos dois campos)."""
    if not words: return []
    tot = sum(len(w) + 1 for w in words); t, out = a, []
    for w in words:
        d = (b - a) * (len(w) + 1) / tot; out.append([t, t + d, w, False, a, b]); t += d
    return out

def words_of(text):
    """[[começa, termina, palavra, fecha a frase?, certeza de, certeza até], ...]"""
    cs = cues(text)
    rolling = sum(1 for a, b, _ in cs if b - a < 0.05) > len(cs) * 0.3
    W = []
    for a, b, body in cs:
        if rolling and b - a < 0.05: continue
        if rolling:
            raw = next((x for x in reversed(body) if x.strip()), "")
            if "<c>" in raw:                                   # vtt automático: tempo de cada palavra
                parts = re.split(r"<(\d+:\d{2}:\d{2}\.\d{3})>", raw)
                seq = [(a, parts[0])] + [(secs(re.match(TS, parts[i]).groups()), parts[i + 1]) for i in range(1, len(parts) - 1, 2)]
                for j, (t, w) in enumerate(seq):
                    w = clean(w)
                    f = seq[j + 1][0] if j + 1 < len(seq) else b
                    if w: W.append([t, f, w, False, t, f])
                continue
            ws = spread(clean(raw).split(), a, b)
            if ws: ws[-1][3] = True                          # sem tempo por palavra: cada linha é uma frase
            W += ws
        else:
            W += spread(clean(" ".join(body)).split(), a, b)
    W = [w for w in W if w[2]]
    for i in range(len(W) - 1): W[i][1] = min(W[i][1], W[i + 1][0])
    return W

def chunks(W, cuts=(), pausas=()):
    """`cuts` cortam a frase no tempo da pausa. `pausas` não cortam: só seguram a frase seguinte até depois delas."""
    cuts = sorted(cuts); out, cur = [], []
    def flush():
        if cur: out.append([cur[0][0], cur[-1][1], " ".join(w[2] for w in cur), cur[0][4], cur[-1][5]]); cur.clear()
    for w in W:
        if cur and (any(cur[-1][0] < c <= w[0] + 0.05 for c in cuts) or w[0] - cur[-1][1] > 1.2): flush()
        cur.append(w)
        n, txt = len(cur), w[2]
        if w[3] or (re.search(r"[.?!…]$", txt) and n >= 3) or n >= MAXW or (re.search(r"[,;:]$", txt) and n >= 7): flush()
    flush()
    res, prev_end, todas = [], -1, sorted([*cuts, *pausas])
    for a, b, t, de, ate in out:
        cut_before = max([c for c in todas if c <= a + 0.05] or [-1])
        show = max(a - LEAD, prev_end + 0.05, cut_before + 0.5 if cut_before >= 0 else 0, 0)   # nunca antes de uma pausa (com folga)
        certo = a - de < 0.06 and ate - b < 0.06                # começo e fim vêm da legenda, não do palpite
        b = min(b, a + 0.6 * len(t.split()) + 1.5)              # não fica parada na tela durante música ou silêncio
        linha = [round(show, 2), round(a, 2), round(max(b, a + 0.8), 2), t]; prev_end = b
        res.append(linha if certo else linha + [[round(de, 2), round(ate, 2)]])
    return res

def convert(path, cuts=(), pausas=()):
    return chunks(words_of(path.read_text(encoding="utf-8")), cuts, pausas)
