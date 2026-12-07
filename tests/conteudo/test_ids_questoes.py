"""IDs permanentes das questões: estáveis com edição e reordenação."""
import copy

import pytest
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "scripts"))
import ids_questoes as iq  # noqa: E402


def aula(exs, paradas=None, aid=7):
    a = {"id": aid, "exercicios": exs}
    if paradas is not None:
        a["paradas"] = paradas
    return a


def base():
    return [
        {"tipo": "lacuna", "frase": "It takes ___ hour to get there.", "dica": "um", "resposta": ["an"], "explica": "H mudo."},
        {"tipo": "escolha", "frase": "She lives in ___ United Kingdom.", "opcoes": ["a", "an", "the"], "resposta": "the", "explica": "País."},
        {"tipo": "traduzir", "pt": "Eu moro no Canadá.", "resposta": ["I live in Canada."], "explica": "Sem artigo."},
        {"tipo": "ditado", "en": "The fruit was bad.", "explica": "Exemplo."},
    ]


def ids_de(aulas):
    return [e["id"] for e in aulas[0]["exercicios"]]


def build(tmp_path, aulas):
    return iq.aplicar(aulas, tmp_path / "ids.tsv")


def test_primeiro_build_numera_e_guarda_o_legado(tmp_path):
    a = [aula(base(), [{"t": 10, "frase": "Qual?", "opcoes": ["x", "y"], "resposta": "x", "explica": ""}])]
    legado = build(tmp_path, a)
    assert ids_de(a) == ["a007-x1", "a007-x2", "a007-x3", "a007-x4"]
    assert a[0]["paradas"][0]["id"] == "a007-p1"
    assert legado["7:0"] == "a007-x1" and legado["P:7:0"] == "a007-p1"
    assert all(e["v"] == 1 and e["h"].startswith("h2:") and len(e["h"]) == 15 for e in a[0]["exercicios"])


def test_reordenar_nao_muda_ids(tmp_path):
    a = [aula(base())]
    build(tmp_path, a)
    antes = {e["frase"] if "frase" in e else e.get("pt", e.get("en")): e["id"] for e in a[0]["exercicios"]}
    b = [aula(list(reversed(base())))]
    build(tmp_path, b)
    depois = {e["frase"] if "frase" in e else e.get("pt", e.get("en")): e["id"] for e in b[0]["exercicios"]}
    assert antes == depois
    assert all(e["v"] == 1 for e in b[0]["exercicios"])


def test_correcao_de_digitacao_mantem_id_e_sobe_versao(tmp_path):
    a = [aula(base())]
    build(tmp_path, a)
    ex = base()
    ex[2]["pt"] = "Eu moro no Canada."   # acento corrigido ao contrário, só para mudar o texto
    ex[0]["frase"] = "It take ___ hour to get there."
    b = [aula(ex)]
    build(tmp_path, b)
    assert ids_de(b) == ids_de(a)
    assert b[0]["exercicios"][0]["v"] == 2
    assert b[0]["exercicios"][1]["v"] == 1


def test_mudar_a_resposta_sobe_versao_sem_trocar_id(tmp_path):
    a = [aula(base())]
    build(tmp_path, a)
    ex = base()
    ex[1]["resposta"] = "a"
    b = [aula(ex)]
    build(tmp_path, b)
    assert b[0]["exercicios"][1]["id"] == "a007-x2" and b[0]["exercicios"][1]["v"] == 2


def test_apresentacao_nao_sobe_versao(tmp_path):
    a = [aula(base())]
    build(tmp_path, a)
    ex = base()
    ex[0]["explica"] = "Outra explicação."
    ex[0]["trad"] = "Leva uma hora."
    ex[1]["opcoes"] = ["the", "an", "a"]        # mesma lista em outra ordem
    b = [aula(ex)]
    build(tmp_path, b)
    assert [e["v"] for e in b[0]["exercicios"]] == [1, 1, 1, 1]


def test_questao_nova_ganha_id_novo_e_removida_nao_e_reaproveitada(tmp_path):
    a = [aula(base())]
    build(tmp_path, a)
    ex = base()[:3]                                       # a x4 sai
    b = [aula(ex)]
    build(tmp_path, b)
    reg = {r["id"]: r for r in iq.ler(tmp_path / "ids.tsv")}
    assert reg["a007-x4"]["estado"] == "removida"
    ex.append({"tipo": "erro", "frase": "I want an cookie.", "resposta": ["I want a cookie."], "explica": ""})
    c = [aula(ex)]
    build(tmp_path, c)
    assert ids_de(c)[-1] == "a007-x5"                     # o x4 nunca volta
    reg = {r["id"]: r for r in iq.ler(tmp_path / "ids.tsv")}
    assert reg["a007-x5"]["legado"] == ""                 # questão nova não tem referência antiga


def test_questao_removida_que_volta_recupera_o_id(tmp_path):
    a = [aula(base())]
    build(tmp_path, a)
    build(tmp_path, [aula(base()[:3])])
    c = [aula(base())]
    build(tmp_path, c)
    assert ids_de(c) == ["a007-x1", "a007-x2", "a007-x3", "a007-x4"]


def test_build_repetido_e_identico(tmp_path):
    a = [aula(base())]
    build(tmp_path, a)
    t1 = (tmp_path / "ids.tsv").read_text()
    b = [aula(copy.deepcopy(base()))]
    build(tmp_path, b)
    assert (tmp_path / "ids.tsv").read_text() == t1
    assert a == b


# ---------------------------------------------------------------- auditoria A7

def gemeas():
    return [
        {"tipo": "escolha", "frase": "Choose the article: ___ apple", "opcoes": ["a", "an", "the"], "resposta": "an", "explica": ""},
        {"tipo": "escolha", "frase": "Choose the article: ___ apple", "opcoes": ["a", "an", "the"], "resposta": "the", "explica": ""},
    ]


def test_A7_mesmo_enunciado_respostas_diferentes_nao_trocam_de_id_ao_reordenar(tmp_path):
    a = [aula(gemeas())]
    build(tmp_path, a)
    ids = {e["resposta"]: e["id"] for e in a[0]["exercicios"]}
    b = [aula(list(reversed(gemeas())))]
    build(tmp_path, b)
    assert {e["resposta"]: e["id"] for e in b[0]["exercicios"]} == ids
    assert all(e["v"] == 1 for e in b[0]["exercicios"])


def test_A7_identidade_ambigua_exige_decisao_editorial(tmp_path):
    import pytest
    a = [aula(gemeas())]
    build(tmp_path, a)
    reg_antes = (tmp_path / "ids.tsv").read_text()
    ex = gemeas()
    ex[0]["resposta"] = "a"                                   # as duas mudam ao mesmo tempo:
    ex[1]["resposta"], ex[1]["opcoes"] = "a", ["a", "an", "some"]   # não dá para saber quem é quem
    with pytest.raises(SystemExit) as erro:
        build(tmp_path, [aula(ex)])
    assert "ids-decisoes.tsv" in str(erro.value)
    assert (tmp_path / "ids.tsv").read_text() == reg_antes, "o registro não muda enquanto houver ambiguidade"
    h = [iq.impressao(e) for e in ex]
    dec = tmp_path / "ids-decisoes.tsv"
    dec.write_text(f"aula\ttipo\thash\tdecisao\n7\tx\t{h[0]}\ta007-x2\n")
    b1 = [aula(ex)]
    build(tmp_path, b1)                                      # a outra se resolve por eliminação
    assert [e["id"] for e in b1[0]["exercicios"]] == ["a007-x2", "a007-x1"]
    (tmp_path / "ids.tsv").write_text(reg_antes)             # volta ao registro anterior e decide diferente
    dec.write_text(f"aula\ttipo\thash\tdecisao\n7\tx\t{h[0]}\ta007-x2\n7\tx\t{h[1]}\tnovo\n")
    b = [aula(ex)]
    build(tmp_path, b)
    assert [e["id"] for e in b[0]["exercicios"]] == ["a007-x2", "a007-x3"]
    assert b[0]["exercicios"][0]["v"] == 2
    reg = {r["id"]: r for r in iq.ler(tmp_path / "ids.tsv")}
    assert reg["a007-x1"]["estado"] == "removida"


def test_A7_hash_distingue_maiuscula_e_pontuacao(tmp_path):
    a = [aula([{"tipo": "erro", "frase": "i live in brazil", "resposta": ["I live in Brazil."], "explica": ""}])]
    build(tmp_path, a)
    b = [aula([{"tipo": "erro", "frase": "i live in brazil", "resposta": ["I live in Brazil"], "explica": ""}])]
    build(tmp_path, b)
    assert b[0]["exercicios"][0]["id"] == "a007-x1"
    assert b[0]["exercicios"][0]["v"] == 2, "trocar a pontuação da resposta muda a questão e precisa subir a versão"


# ---------------------------------------------------------------- segunda auditoria (B7)

def _decidido(tmp_path):
    """Registro com as gêmeas, depois uma edição ambígua resolvida com 'novo' para uma delas."""
    build(tmp_path, [aula(gemeas())])
    ex = gemeas()
    ex[0]["resposta"] = "a"
    ex[1]["resposta"], ex[1]["opcoes"] = "a", ["a", "an", "some"]
    h = [iq.impressao(e) for e in ex]
    (tmp_path / "ids-decisoes.tsv").write_text(f"aula\ttipo\thash\tdecisao\n7\tx\t{h[0]}\ta007-x2\n7\tx\t{h[1]}\tnovo\n")
    return ex


def test_B7_decisao_novo_da_o_mesmo_id_em_tres_builds_seguidos(tmp_path):
    ex = _decidido(tmp_path)
    vistos = []
    for _ in range(3):
        b = [aula(copy.deepcopy(ex))]
        build(tmp_path, b)
        vistos.append([(e["id"], e["v"]) for e in b[0]["exercicios"]])
    assert vistos[0] == vistos[1] == vistos[2] == [("a007-x2", 2), ("a007-x3", 1)], vistos
    assert len(iq.ler(tmp_path / "ids.tsv")) == 3, "cada build com 'novo' criava mais um ID"


def test_B7_remover_e_reinserir_a_questao_decidida_como_nova(tmp_path):
    ex = _decidido(tmp_path)
    build(tmp_path, [aula(copy.deepcopy(ex))])
    build(tmp_path, [aula([copy.deepcopy(ex[0])])])          # a questão nova sai
    b = [aula(copy.deepcopy(ex))]
    build(tmp_path, b)                                       # e volta
    assert [e["id"] for e in b[0]["exercicios"]] == ["a007-x2", "a007-x3"]


@pytest.mark.parametrize("defeito", ["linha_repetida", "dois_hashes_um_id", "id_de_outra_aula", "tipo_invalido", "decisao_invalida"])
def test_B7_decisoes_invalidas_param_o_build_sem_gravar_nada(tmp_path, defeito):
    build(tmp_path, [aula(gemeas())])
    reg_antes = (tmp_path / "ids.tsv").read_text()
    ex = gemeas()
    ex[0]["resposta"] = "a"
    ex[1]["resposta"], ex[1]["opcoes"] = "a", ["a", "an", "some"]
    h = [iq.impressao(e) for e in ex]
    linhas = {
        "linha_repetida": [f"7\tx\t{h[0]}\ta007-x2", f"7\tx\t{h[0]}\ta007-x1", f"7\tx\t{h[1]}\tnovo"],
        "dois_hashes_um_id": [f"7\tx\t{h[0]}\ta007-x2", f"7\tx\t{h[1]}\ta007-x2"],
        "id_de_outra_aula": [f"7\tx\t{h[0]}\ta008-x1", f"7\tx\t{h[1]}\tnovo"],
        "tipo_invalido": [f"7\tq\t{h[0]}\ta007-x2", f"7\tx\t{h[1]}\tnovo"],
        "decisao_invalida": [f"7\tx\t{h[0]}\tqualquer", f"7\tx\t{h[1]}\tnovo"],
    }[defeito]
    (tmp_path / "ids-decisoes.tsv").write_text("aula\ttipo\thash\tdecisao\n" + "\n".join(linhas) + "\n")
    b = [aula(ex)]
    with pytest.raises(SystemExit) as erro:
        build(tmp_path, b)
    assert "ids-decisoes.tsv" in str(erro.value)
    assert (tmp_path / "ids.tsv").read_text() == reg_antes, "o registro mudou mesmo com decisões inválidas"
    assert all("id" not in e for e in b[0]["exercicios"]), "o conteúdo recebeu IDs de um build inválido"


def test_B7_build_invalido_nao_publica_parcialmente(tmp_path, monkeypatch):
    """O build completo (scripts/build_curso.py) só grava arquivos depois de validar tudo."""
    import build_curso
    saida = tmp_path / "saida"
    gravados = []
    monkeypatch.setattr(build_curso, "gravar_arquivos", lambda arquivos: gravados.extend(arquivos))
    monkeypatch.setattr(iq, "aplicar", lambda *a, **k: (_ for _ in ()).throw(SystemExit("ERRO: identidade ambígua (simulada)")))
    with pytest.raises(SystemExit):
        build_curso.main(["planilha/plano_estudos_ingles_264_aulas.csv"])
    assert gravados == [], f"o build gravou {len(gravados)} arquivos antes de falhar"
