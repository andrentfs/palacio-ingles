"""F4 — dados fictícios. O painel não grava, não mistura fontes e não altera a agenda."""
from datetime import datetime, timedelta, timezone

from test_avaliacoes import abrir_av, importar_ok, texto, retorno, ID2
from test_prompts import estado_v2, ev


def test_painel_vazio_nao_grava_nem_exige_ia(pagina):
    pg = pagina()
    p = pg.abrir('progresso')
    assert 'Nenhuma resposta' in p.inner_text('.ap-vazio')
    assert p.get_attribute('[data-nav=progresso]', 'aria-current') == 'page'
    p.click('[data-fonte-ap=ia]')
    assert 'Nenhuma avaliação' in p.inner_text('.ap-vazio')
    assert pg.estado() is None
    p.click('[data-foco-ap]')
    p.wait_for_selector('#pr-form')
    assert p.input_value('#pr-foco') == 'aula'
    assert p.input_value('#pr-aula') == '1'
    assert pg.estado() is None


def test_periodo_atividade_ajuda_mapa_e_atalho(pagina):
    hoje = datetime.now(timezone.utc)
    def item(i, dias, ok, assist=False):
        return ev(i, 'a001-x8', 1, ok, assist=assist, t=(hoje - timedelta(days=dias)).isoformat(timespec='milliseconds').replace('+00:00', 'Z'))
    base = estado_v2(eventos=[item(1, 12, False), item(2, 3, True, True), item(3, 1, True)], seq=3)
    pg = pagina(estado=base)
    p = pg.abrir('progresso')
    antes = pg.estado()
    assert p.inner_text('.ap-num strong') == '33,3%'
    assert 'Novo acerto sem ajuda' in p.inner_text('.ap-base')
    p.select_option('#ap-periodo', '7')
    assert p.inner_text('.ap-num strong') == '50%'
    assert p.locator('[data-dia-ap]').count() == 2
    p.locator('[data-dia-ap]').first.click()
    assert '1 com ajuda' in p.inner_text('#ap-dia')
    p.click('[data-fonte-ap=ia]')
    assert 'Nenhuma avaliação' in p.inner_text('.ap-vazio')
    assert pg.estado() == antes


def test_comparar_detalhar_e_excluir_sem_alterar_fsrs(pagina):
    pg, p = abrir_av(pagina)
    importar_ok(p, texto(dificuldades=[{'aula': 2, 'descricao': 'Rever singular e plural.'}]))
    importar_ok(p, texto(sessao={**retorno()['sessao'], 'id': ID2},
                         exercicios=[{'aula': 2, 'ordem': 1, 'resultado': 'independente'}],
                         dificuldades=[{'aula': 2, 'descricao': 'Distinguir singular e plural.'}]))
    antes = pg.estado()
    p.click('#av-progresso')
    p.wait_for_selector('.ap')
    assert p.inner_text('.ap-num strong') == '50%'
    assert 'Recorrente' in p.inner_text('.ap-base')
    assert '66,7' in p.inner_text('.ap')
    p.locator('[data-comparar]').first.select_option('0')
    assert 'Selecione duas sessões' in p.inner_text('.ap')
    assert pg.estado() == antes
    p.locator('[data-ver-av]').first.click()
    p.wait_for_selector('#ai-detalhe')
    assert ID2 in p.inner_text('#ai-detalhe')
    assert '100%' in p.inner_text('#ai-detalhe')
    p.locator('[data-act=ai-excluir]').first.click()
    p.click('[data-act=ai-excluir-ok]')
    p.wait_for_function("document.querySelectorAll('.av-hist li').length === 1")
    p.click('#av-progresso')
    p.wait_for_selector('.ap')
    assert p.inner_text('.ap-num strong') == '33,3%'
    assert 'Recorrente' not in p.inner_text('.ap-base')
    assert pg.estado()['fsrs'] == antes['fsrs']


def test_mobile_e_texto_externo_fica_fora_do_painel(pagina):
    pg, p = abrir_av(pagina, mobile=True)
    importar_ok(p, texto(resumo='NUNCA_COPIAR', dificuldades=[{'aula': 2, 'descricao': 'Ortografia. NUNCA_COPIAR.'}]))
    p.click('#av-progresso')
    p.wait_for_selector('.ap')
    assert 'NUNCA_COPIAR' not in p.inner_text('.ap')
    assert 'Ortografia' in p.inner_text('.ap')
    assert p.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1')
    p.click('[data-foco-ap]')
    p.click('#pr-gerar')
    assert 'NUNCA_COPIAR' not in p.input_value('#pr-texto')


def test_relatorio_demonstracao_e_acesso_ao_painel(pagina):
    from pathlib import Path

    pg, p = abrir_av(pagina, estado=None)
    arquivo = Path(__file__).resolve().parents[1] / 'fixtures' / 'avaliacao-habilidades.json'
    importar_ok(p, arquivo.read_text(encoding='utf-8'))
    p.click('[data-act=ai-ver]')
    assert p.inner_text('#ai-detalhe .ap-num strong') == '12,5%'
    for grupo in ['Gramática', 'Ortografia', 'Vocabulário', 'Interpretação']:
        assert grupo in p.inner_text('#ai-detalhe .av-tab')
    p.click('#av-progresso')
    p.wait_for_selector('.ap')
    assert 'Recorrente' not in p.inner_text('.ap-base')
    assert 'Recuperação relatada em 1 sessão' in p.inner_text('.ap-base')
    assert p.locator('[data-fonte-ap=ia]').get_attribute('aria-pressed') == 'true'
    p.click('[data-fonte-ap=app]')
    assert 'Nenhuma resposta' in p.inner_text('.ap-vazio')
    assert not pg.estado()['fsrs']['cartoes']


def test_mensal_nao_compartilha_diario(pagina):
    e = estado_v2()
    e['diario'] = {'v': 1, 'itens': {'2026-12-01': {'aula': 1, 'original': 'SEGREDO'}}}
    pg = pagina(estado=e)
    p = pg.abrir('progresso')
    p.click('#ap-mensal summary')
    assert 'SEGREDO' not in p.input_value('#ap-mensal textarea')
    assert 'Aula · — | —' in p.input_value('#ap-mensal textarea')
    assert p.locator('#ap-mensal [data-servico]').count() == 2


def test_pendencias_do_mesmo_tema_em_aulas_distintas(pagina):
    agora = datetime.now(timezone.utc)
    def tentativa(i, q, aula, dias):
        t = (agora - timedelta(days=dias)).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
        return ev(i, q, aula, False, t=t)
    eventos = [tentativa(1, 'a019-x1', 19, 12), tentativa(2, 'a058-x1', 58, 1)]
    p = pagina(estado=estado_v2(eventos=eventos, seq=2)).abrir('progresso')
    p.set_viewport_size({'width': 360, 'height': 740})
    assert 'Erros pendentes em 2 aulas' in p.inner_text('.ap-retomar')
    assert p.locator('.ap-retomar a').evaluate_all('links => links.map(a => a.hash)') == ['#aula-19', '#aula-58']
    p.select_option('#ap-periodo', '7')
    p.wait_for_selector('.ap-retomar', state='detached')
