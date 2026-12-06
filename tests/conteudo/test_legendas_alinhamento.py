"""A tradução PT de cada legenda fica na mesma linha da fala em inglês.

Sinal objetivo de desalinhamento: a tradução cita entre aspas uma frase em inglês que não
está na fala da própria linha, mas está na fala vizinha (a tradução "escorregou" uma linha).
"""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]


def _norm(s):
    return " ".join(re.sub(r"[^a-z' ]", " ", s.lower().replace("’", "'")).split())


def desalinhadas(texto):
    linhas = [l.split("\t", 1) for l in texto.split("\n") if "\t" in l]
    ruins = []
    for i, (en, pt) in enumerate(linhas):
        for q in re.findall(r'"([^"]+)"', pt):
            w = _norm(q)
            if len(w.split()) < 2 or w in _norm(en):
                continue
            if any(0 <= j < len(linhas) and w in _norm(linhas[j][0]) for j in (i - 1, i + 1)):
                ruins.append((i + 1, q))
    return ruins


def test_detector_acha_traducao_escorregada():
    texto = 'Do you play tennis?\tVocê joga?\nYes, I do.\t"Do you play tennis?" Sim.\n'
    assert desalinhadas(texto) == [(2, "Do you play tennis?")]


def test_nenhuma_traducao_cita_a_fala_da_linha_vizinha():
    problemas = {}
    for f in sorted((RAIZ / "legendas" / "pt").glob("*.tsv")):
        r = desalinhadas(f.read_text(encoding="utf-8"))
        if r:
            problemas[f.stem] = r[:3]
    assert not problemas, problemas
