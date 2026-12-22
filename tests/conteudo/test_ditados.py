"""Ditado com trechos do vídeo (ADR 0030): o gerador é determinístico, só usa legenda aprovada e escolhe trechos úteis."""
import json
import pathlib
import subprocess
import sys

import pytest

RAIZ = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts"))
import build_ditados as bd  # noqa: E402


def cue(ini, fim, en, pt=""):
    return [ini - 0.05, ini, fim, en, pt]


AULA = {"id": 1, "regra": [["he, she, it", "works, studies"], ["negativa", "doesn't + verbo base"]], "exemplos": ["He works at a bank."]}


def test_hash32_igual_ao_do_javascript():
    for txt in ["He works at a bank.", "Olá, não é?", "It's “quoted” — and 🙂 here."]:
        js = subprocess.run(["node", "-e", f"console.log(require('./assets/core/frases.js').hash32({json.dumps(txt)}))"],
                            cwd=RAIZ, capture_output=True, text=True, check=True).stdout.strip()
        assert bd.hash32(txt) == int(js), txt


def test_candidato_exige_frase_inteira_do_tamanho_certo():
    assert bd.candidato(cue(10, 13, "He works at a bank every day."))
    assert bd.candidato(cue(10, 13, "He works at a bank")) is None            # sem pontuação final
    assert bd.candidato(cue(10, 13, "he works at a bank.")) is None          # começa minúscula (meio de frase)
    assert bd.candidato(cue(10, 13, "Works well.")) is None                  # curta
    assert bd.candidato(cue(10, 11, "He works at a bank.")) is None          # rápida demais
    assert bd.candidato(cue(10, 30, "He works at a bank.")) is None          # longa demais
    assert bd.candidato(cue(10, 13, "(music) He works at a bank.")) is None
    assert bd.candidato(cue(10, 13, "One two three four five six seven eight nine ten eleven twelve thirteen.")) is None


def test_escolher_usa_so_trechos_com_palavras_da_aula_e_afasta_no_tempo():
    cues = [
        cue(10, 13, "He works at a big bank."),
        cue(18, 21, "He studies at night, too."),       # afastado só 8 s do primeiro: fica de fora
        cue(40, 43, "She works with her friends."),
        cue(60, 63, "Nothing here has the topic words."),  # sem palavra da aula: nunca entra
        cue(80, 83, "The weather is nice today now."),
        cue(100, 103, "My brother studies English now."),
    ]
    r = bd.escolher(AULA, cues)
    assert [x["en"] for x in r] == ["He works at a big bank.", "She works with her friends.", "My brother studies English now."]
    assert r == bd.escolher(AULA, cues)                        # determinístico


def test_tempo_de_palpite_vira_bloco_inteiro_ou_folga():
    certo, meio = cue(10, 13, "He works at a big bank."), lambda a, b, en, de, ate: cue(a, b, en) + [[de, ate]]
    a, b = meio(20, 22, "He works here.", 20, 26), meio(22, 26, "She studies a lot now.", 20, 26)
    assert [x[1:4] for x in bd.exatos([certo, a, b])] == [[10, 13, "He works at a big bank."], [20, 26, "He works here. She studies a lot now."]]
    sozinha = meio(43, 46, "She works with her friends.", 41, 48)
    assert bd.exatos([sozinha]) == []
    r = bd.escolher(AULA, [sozinha])
    assert [(x["ini"], x["fim"], x["folga"]) for x in r] == [(41, 48, True)], "toca tudo o que pode conter a frase"
    assert bd.escolher(AULA, [meio(43, 46, "She works with her friends.", 30, 60)]) == [], "sobra demais"


def test_nenhum_trecho_do_curso_corta_a_fala():
    dados = json.loads((RAIZ / "data" / "ditados.json").read_text(encoding="utf-8"))
    for aula, lista in dados["aulas"].items():
        for t in lista:
            ls = json.loads((RAIZ / "data" / "legendas" / f"{t['vid']}.json").read_text(encoding="utf-8"))
            dentro = [l for l in ls if l[3] in t["en"] and l[1] >= t["ini"] - .01 and l[2] <= t["fim"] + .01]
            assert dentro, (aula, t["id"])
            for l in dentro:
                de, ate = l[5] if len(l) > 5 else (l[1], l[2])
                assert t["ini"] <= max(0, de) + .01 and t["fim"] >= ate - .01, (aula, t["id"], l)


def test_no_maximo_cinco_por_aula():
    cues = [cue(10 + 30 * k, 13 + 30 * k, f"He works at bank number {k}.") for k in range(9)]
    assert len(bd.escolher(AULA, cues)) == bd.POR_AULA


@pytest.fixture
def vtts(tmp_path, monkeypatch):
    (tmp_path / "legendas").mkdir()
    monkeypatch.setattr(bd, "ROOT", tmp_path)
    return tmp_path / "legendas"


def test_legenda_automatica_nao_entra_sem_revisao(vtts, tmp_path):
    (vtts / "manual.en.vtt").write_text("WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello there.\n", encoding="utf-8")
    (vtts / "auto.en.vtt").write_text("WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello<00:00:01.500><c> there.</c>\n", encoding="utf-8")
    assert bd.legenda_manual("manual", set()) is True
    assert bd.legenda_manual("auto", set()) is False
    assert bd.legenda_manual("auto", {"auto"}) is True          # revisada por uma pessoa (conteudo/ditados-revisados.txt)
    assert bd.legenda_manual("inexistente", {"inexistente"}) is False


def test_arquivo_gerado_esta_em_dia():
    r = subprocess.run([sys.executable, "scripts/build_ditados.py", "--verifica"], cwd=RAIZ, capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + "\nrode: python3 scripts/build_ditados.py"


def test_nenhum_trecho_vem_de_legenda_automatica_nao_revisada():
    dados = json.loads((RAIZ / "data" / "ditados.json").read_text(encoding="utf-8"))
    ok = bd.revisados()
    for aula, lista in dados["aulas"].items():
        for t in lista:
            assert bd.legenda_manual(t["vid"], ok), f"aula {aula}: {t['vid']} sem legenda manual aprovada"
