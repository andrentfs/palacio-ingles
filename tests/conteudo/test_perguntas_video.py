"""Perguntas durante o vídeo (ADR 0042): existem em toda aula com legenda e nunca entregam a resposta."""
import collections
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
AULAS = json.loads((RAIZ / 'data/curso.json').read_text(encoding='utf-8'))['aulas']


def legenda(a):
    f = RAIZ / f"data/legendas/{a['video']['id']}.json"
    return json.loads(f.read_text(encoding='utf-8')) if f.exists() else []


def test_toda_aula_com_legenda_tem_de_duas_a_quatro_perguntas():
    fora = [a['id'] for a in AULAS if legenda(a) and not 2 <= len(a.get('paradas', [])) <= 4]
    assert fora == [] and sum(not legenda(a) for a in AULAS) == 10


def test_pausas_em_ordem_dentro_do_video_e_sem_atropelo():
    for a in AULAS:
        ps = a.get('paradas', [])
        for p in ps:
            assert 5 < p['t'] < p['fim'] <= legenda(a)[-1][2] + 1 and p['fim'] - p['t'] <= 70, p['id']
            assert p['resposta'] in p['opcoes'] and len(set(p['opcoes'])) == len(p['opcoes']) >= 2, p['id']
        assert all(y['t'] > x['fim'] for x, y in zip(ps, ps[1:])), a['id']


def test_a_legenda_da_resposta_nao_aparece_antes_da_pausa():
    vaza = [(p['id'], x[3]) for a in AULAS for p in a.get('paradas', []) for x in legenda(a) if x[1] >= p['t'] - .05 and x[0] < p['t'] + .3]
    assert vaza == []


def test_a_resposta_certa_nao_fica_sempre_no_mesmo_lugar():
    c = collections.Counter(p['opcoes'].index(p['resposta']) for a in AULAS for p in a.get('paradas', []) if len(p['opcoes']) == 3)
    assert min(c[i] for i in range(3)) > .25 * sum(c.values()), c
