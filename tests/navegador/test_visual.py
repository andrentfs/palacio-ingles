"""O cômodo como página (ADR 0043): cor do ambiente, móvel a lápis, contraste e largura."""
import pytest

DIAS = [3, 10, 17, 24, 31, 38, 45, 52]      # um dia de cada ambiente
RAZAO = """sel => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = s => { c.clearRect(0, 0, 1, 1); c.fillStyle = s; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const lum = v => { const [r, g, b] = v.map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const el = document.querySelector(sel); if (!el) return 99;
  let f = el, bg; for (; f; f = f.parentElement) { bg = rgb(getComputedStyle(f).backgroundColor); if (bg[3] > 250) break; }
  const chao = el.closest('.casa-pe') && !el.closest('.btn'); if (chao) bg = rgb(getComputedStyle(document.querySelector('.casa-sala .folhas'), '::before').backgroundColor);
  const a = lum(rgb(getComputedStyle(el).color)), b = lum(bg); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }"""


@pytest.mark.parametrize('tema', ['light', 'dark'])
def test_texto_legivel_na_parede_e_no_chao_dos_oito_ambientes(pagina, tema):
    p = pagina().abrir('dia-3')
    p.evaluate("t => { document.documentElement.dataset.theme = t; }", tema)
    p.wait_for_timeout(400)                                             # o menu troca de cor aos poucos
    paredes = set()
    for d in DIAS:
        p.evaluate(f"location.hash = '#dia-{d}'")
        p.wait_for_function(f"document.querySelector('.casa .kicker')?.textContent.endsWith('Dia {d}')")
        paredes.add(p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--amb')"))
        for sel in ('.casa .kicker', '.casa h1', '.casa .lead', '.casa .daynums', '.casa-pe .lg', '.casa-pe .dias-nav a', '.est-ir', '.nav a.on'):
            assert p.evaluate(RAZAO, sel) >= 4.5, (tema, d, sel, p.evaluate(RAZAO, sel))
    assert len(paredes) == 8


def test_aula_veste_a_cor_do_seu_ambiente_e_a_miniatura_mostra_o_que_falta_pintar(pagina):
    p = pagina(estado={'v': 2, 'aulas': {'1': {'viu': True, 'pratica': True, 'status': 'concluido', 'data': '2026-12-01', 'voz': {}}}, 'videos': {}, 'erros': {}}).abrir('dia-1')
    cor = "getComputedStyle(document.documentElement).getPropertyValue('--amb').trim()"
    casa = p.evaluate(cor)
    assert p.locator('.lcard .mini').count() == 5 and p.locator('.env .mini').count() == 8
    assert p.locator('.lcard .mini .comcor').count() == 1, 'só a aula concluída aparece pintada'
    assert p.evaluate("getComputedStyle(document.querySelector('.casa-sala .semcor > rect')).fill !== getComputedStyle(document.querySelector('.casa-sala .comcor > rect')).fill")
    p.evaluate("location.hash = '#aula-120'")
    p.wait_for_selector('.lhead')
    assert p.evaluate(cor) != casa


@pytest.mark.parametrize('largura', [340, 390, 820, 1000, 1280])
def test_nada_passa_da_largura(pagina, largura):
    p = pagina().abrir('dia-10')
    p.set_viewport_size({'width': largura, 'height': 800})
    for h in ('dia-10', 'aula-120', 'revisao', 'progresso', 'falar'):
        p.evaluate(f"location.hash = '#{h}'")
        p.wait_for_timeout(250)
        assert p.evaluate('document.documentElement.scrollWidth') <= largura, h
