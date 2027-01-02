from test_estudar import estado, com_plano, SEGUNDA
from test_prompts import ev


def inicio():
    return {'v': 1, 'avancado': False, 'atalhos': [], 'notas': ['<b>guardadíssima</b>']}


def test_busca_privada_e_atalho(pagina):
    p = pagina(estado=estado(inicio=inicio())).abrir('palacio')
    p.set_viewport_size({'width': 360, 'height': 740})
    p.click('#abrir-busca')
    p.fill('#busca-global input[type=search]', 'guardadissima')
    assert not p.locator('#busca-global a').count()
    p.check('#busca-global input[type=checkbox]')
    assert '<b>guardadíssima</b>' in p.inner_text('#busca-global section')
    # Fechar e reabrir na mesma tarefa, antes da entrega assíncrona de close.
    p.evaluate('''() => {
        const dialog = document.querySelector('#busca-global');
        dialog.close();
        document.querySelector('#abrir-busca').click();
        const campo = dialog.querySelector('input[type=search]');
        campo.value = 'present simple';
        campo.dispatchEvent(new Event('input'));
        return new Promise(resolve => dialog.addEventListener('close', () => resolve(true), {once:true}));
    }''')
    assert p.input_value('#busca-global input[type=search]') == 'present simple'
    p.keyboard.press('Escape')
    p.wait_for_selector('#busca-global', state='hidden')
    p.keyboard.press('Control+k')
    assert not p.is_checked('#busca-global input[type=checkbox]')
    p.fill('#busca-global input[type=search]', 'present simple')
    p.click('#busca-global a[href="#aula-1"]')
    p.wait_for_url('**/#aula-1')


def test_reserva_semanal_explicita(pagina):
    b = inicio()
    b['plano'] = {'schema': 'palacio/semana-1', 'dias': [
        {'atividade': 'diario', 'meta': 'Escrever no café', 'minutos': 15, 'feito': False}] * 7}
    pg = pagina(estado=estado(inicio=b, **com_plano()), relogio=SEGUNDA)
    p = pg.abrir('semanal')
    p.once('dialog', lambda d: d.accept())
    p.click('[data-reservar="0"]')
    p.wait_for_selector('#in-plano [role=status]:has-text("Reserva")')
    p.evaluate("location.hash='plano'")
    p.wait_for_selector('.pl-agenda a[href="#diario"]')
    assert '15 min reservados' in p.inner_text('.pl-hoje ~ .es-foco')
    p.click('a[href="#semanal"]:has-text("Alterar reserva")')
    p.click('[data-reservar="0"]')
    p.wait_for_selector('#in-plano [role=status]:has-text("retirada")')
    assert 'reserva' not in pg.estado()['inicio']['plano']


def test_professor_recomenda_e_permite_recusar(pagina):
    erros = [ev(1, 'a001-x8', 1, False), ev(2, 'a001-x9', 1, False)]
    pg = pagina(estado=estado(eventos=erros, seq=2, **com_plano()), relogio=SEGUNDA)
    p = pg.abrir('palacio')
    assert 'Do e does' in p.inner_text('#est .es-foco')
    p.wait_for_selector('#est .es-foco button')
    minutos = lambda: p.eval_on_selector_all('.est-plano i', 'xs => xs.reduce((n,x)=>n+parseInt(x.innerText),0)')
    antes = minutos()
    p.click('#est .es-foco button')
    assert 'Incluir reforço' in p.inner_text('#est .es-foco')
    assert minutos() == antes
