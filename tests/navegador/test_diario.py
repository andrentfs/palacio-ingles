from test_estudar import estudar, salvo  # noqa: F401


def test_diario_salvar_revisar_e_apagar(estudar):
    p = estudar('diario')
    p.fill('#di-texto', 'I work at home.')
    p.click('#di-salvar')
    p.wait_for_selector('#di-baixar')
    p.reload()
    p.wait_for_selector('#di-texto')
    assert p.input_value('#di-texto') == 'I work at home.'
    p.click('#di-ia')
    assert 'I work at home.' in p.input_value('#di-previa textarea')
    p.fill('#di-texto', 'I work at night.')
    assert p.is_hidden('#di-previa')
    p.once('dialog', lambda dialog: dialog.accept())
    p.click('#di-apagar')
    p.wait_for_selector('#di-baixar', state='hidden')
    assert not salvo(p)['diario']['itens']
