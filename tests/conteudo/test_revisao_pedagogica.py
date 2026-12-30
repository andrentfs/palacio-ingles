"""ADR 0062 — problemas objetivos de conteúdo e consistência da publicação."""
import json
import sys
import unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / 'scripts'))
import build_curso  # noqa: E402
import ids_questoes  # noqa: E402

CURSO = RAIZ / 'data/curso.json'
AULAS = json.loads(CURSO.read_text(encoding='utf-8'))['aulas']
EXERCICIOS = [e for aula in AULAS for e in aula['exercicios']]


def normalizar(texto):
    return ' '.join(unicodedata.normalize('NFKC', texto).casefold().replace('’', "'").split())


def test_dica_nao_entrega_nenhuma_resposta_aceita():
    expostas = [e['id'] for e in EXERCICIOS if e['tipo'] == 'lacuna'
                and normalizar(e['dica']) in {normalizar(r) for r in e['resposta']}]
    assert not expostas, f'Dica igual ao gabarito em {expostas}'


def test_sem_questoes_identicas():
    grupos = {}
    for e in EXERCICIOS:
        grupos.setdefault(ids_questoes.impressao(e), []).append(e['id'])
    repetidas = [ids for ids in grupos.values() if len(ids) > 1]
    assert not repetidas, f'Variar contexto das questões repetidas: {repetidas}'


def test_conteudo_publicado_confere_com_fontes_e_registro(monkeypatch):
    arquivos = {}
    monkeypatch.setattr(build_curso, 'gravar_arquivos', arquivos.update)
    build_curso.main([str(RAIZ / 'planilha/plano_estudos_ingles_264_aulas.csv')])
    geradas = json.loads(arquivos[CURSO])['aulas']
    assert [a['id'] for a in geradas] == [a['id'] for a in AULAS]
    for atual, nova in zip(AULAS, geradas):
        assert atual['exercicios'] == nova['exercicios'], f"Atualizar aula {atual['id']}"
    registro = RAIZ / 'conteudo/ids-questoes.tsv'
    assert arquivos[registro] == registro.read_text(encoding='utf-8')
