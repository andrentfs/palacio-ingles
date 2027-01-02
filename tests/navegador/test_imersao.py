import pytest

from test_falar import falar  # noqa: F401
from test_estudar import salvo


@pytest.mark.parametrize('n', [1, 2, 3])
def test_caminhos(falar, n):
    p = falar(f'falar-historia-{n}')
    finais = set()
    for a, b in [(0, 0), (0, 1), (1, 0), (1, 1)]:
        p.locator('#im-opcoes button').nth(a).click()
        assert salvo(p)['imersao']['caminhos'][n-1] == str(a)
        p.reload()
        p.locator('#im-opcoes button').nth(b).click()
        finais.add(p.inner_text('.im-cena .lead'))
        assert not salvo(p)['imersao']['resultados']
        p.locator('#im-quiz button').first.click()
        assert salvo(p)['imersao']['resultados']['h'+str(n-1)]['apoio']
        p.click('#im-voltar')
    assert len(finais) == 4


def test_so_audio_e_conversa(falar):
    p = falar('falar-historia-1')
    p.select_option('#im-modo', 'audio')
    p.click('#im-voltar')
    for i in range(3):
        assert not p.locator('.im-cena .lead').count()
        p.click('#im-ouvir')
        p.locator('#im-opcoes button' if i < 2 else '#im-quiz button').first.click()
    assert salvo(p)['imersao']['resultados']['h0'] == {'respostas': [True], 'apoio': False}
    p.evaluate("location.hash='falar-conversa-1'")
    p.wait_for_selector('#im-modo')
    assert p.is_checked('[data-act=fl-cv-ouvido]')
    p.select_option('#im-modo', 'traducao')
    p.click('[data-act=fl-cv-comecar]')
    assert p.is_visible('.npc.atual .muted')
    p.focus('[data-act=fl-cv-trad]')
    p.keyboard.press('Enter')
    assert not p.is_visible('.npc.atual .muted')


@pytest.mark.parametrize('n', [1, 2, 3])
def test_audio_sob_demanda(falar, n):
    p = falar(f'falar-episodio-{n}')
    p.set_viewport_size({'width': 360, 'height': 720})
    p.wait_for_selector('#im-tocar')
    assert not p.evaluate('performance.getEntriesByType("resource").some(r=>r.name.includes(".mp3"))')
    p.click('#im-tocar')
    p.wait_for_function('document.querySelector(".im-cena audio").currentTime > 0', timeout=8000)
    assert p.eval_on_selector('.im-cena audio', 'a=>{a.pause();return a.paused && a.duration < 180}')
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.click('#im-ler summary')
    p.locator('#im-quiz button').first.click()
    assert salvo(p)['imersao']['resultados']['e'+str(n-1)]['apoio']
    p.reload()
    p.locator('#im-quiz button').last.click()
    assert 'Com apoio' in p.inner_text('#im-quiz')


def test_sem_midia(falar):
    p = falar('falar-episodio-1')
    p.route('**/*.mp3', lambda r: r.abort())
    p.click('#im-tocar')
    p.wait_for_selector('.im-cena [role=status]:has-text("indisponível")')
    p.click('#im-ler summary')
    p.locator('#im-quiz button').first.click()
    p.locator('#im-quiz button').last.click()
    assert '2 de 2' in p.inner_text('#im-quiz')


def test_escuta_sem_texto_e_reinicio(falar):
    p = falar('falar-episodio-1')
    p.click('#im-tocar')
    p.wait_for_function('document.querySelector(".im-cena audio").currentTime > 0', timeout=8000)
    p.eval_on_selector('.im-cena audio', 'a => {a.playbackRate = 8}')
    p.locator('#im-quiz button').first.click(timeout=18000)
    p.locator('#im-quiz button').last.click()
    assert salvo(p)['imersao']['resultados']['e0'] == {'respostas': [True, True], 'apoio': False}
    p.click('#im-quiz button')
    assert not salvo(p)['imersao']['resultados']
    assert p.locator('#im-quiz button').first.is_disabled()


def test_volta_e_altera_a_escolha(falar):
    p = falar('falar-historia-2')
    p.locator('#im-opcoes button').first.click()
    p.click('#im-anterior')
    p.locator('#im-opcoes button').last.click()
    assert salvo(p)['imersao']['caminhos'][1] == '1'
