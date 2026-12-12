"""Planejamento opcional, com progresso isolado em cada teste."""
def configurar(pg):
    p = pg.abrir('plano')
    assert pg.estado() is None
    p.fill('[name=dia0]', '180')
    p.select_option('[name=velocidade]', '1.25')
    p.click('#pl-form button[type=submit]')
    p.wait_for_selector('#pl-editar')
    return p


def test_plano_simulacao_hoje_e_navegacao(pagina):
    pg = pagina()
    p = configurar(pg)
    antes = pg.estado()
    assert antes['plano']['config']['velocidade'] == 1.25
    assert 'Present Simple' in p.inner_text('.pl-hoje')
    assert p.locator('.pl-pausa').count() == 2
    p.click('[data-pl-dia="1"]')
    assert p.locator('#pl-hoje').count() == 0
    p.click('[data-pl-dia="0"]')
    p.click('.pl summary')
    assert pg.estado() == antes
    p.fill('#pl-hoje input', '20')
    p.click('#pl-hoje button')
    p.wait_for_selector('.pl-hoje:has-text("20 min disponíveis")')
    assert pg.estado()['plano']['hoje']['meta'] == 20
    assert not p.locator('.pl-pausa').count()
    p.click('.pl-hoje a')
    p.wait_for_selector('#vcover')
    p.click('[data-act=viu]')
    p.click('[data-nav=plano]')
    p.wait_for_selector('.pl-hoje:has-text("Praticar")')
    p.click('.pl-hoje a')
    p.wait_for_selector('[data-act=step][data-n="2"].on')
    assert pg.estado()['fsrs'] == antes['fsrs']


def test_plano_inicio_opcional_e_desativacao(pagina):
    pg = pagina()
    p = configurar(pg)
    pg.abrir()
    assert p.get_attribute('[data-nav=plano]', 'aria-current') == 'page'
    p.click('#pl-editar')
    for i in range(7):
        p.fill(f'[name=dia{i}]','0')
    p.click('#pl-form button[type=submit]')
    assert 'pelo menos' in p.inner_text('#pl-previa')
    p.once('dialog', lambda d: d.accept())
    p.click('#pl-desativar')
    p.wait_for_selector('#pl-form:not(:has(#pl-desativar))')
    assert 'plano' not in pg.estado()
    pg.abrir()
    assert p.get_attribute('[data-nav=palacio]', 'aria-current') == 'page'


def test_plano_celular(pagina):
    pg = pagina(mobile=True)
    p = pg.abrir('plano')
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    configurar(pg)
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.click('[data-pl-dia="6"]')
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')



def test_plano_metrica_de_tempo_e_inatividade(pagina):
    pg = pagina(relogio='2026-12-14T14:00:00Z')
    p = configurar(pg)
    p.click('.pl-hoje a')
    p.click('[data-act=viu]')
    p.click('[data-act=step][data-n="2"]')
    p.wait_for_selector('[data-act=step][data-n="2"].on')
    pg.ctx.clock.run_for(62000)
    salvo = pg.estado()['plano']
    assert 60 <= salvo['hoje']['ativo'] < 70
    assert salvo['tempos']['1'][1] >= 60
    pg.ctx.clock.fast_forward(3600000)
    p.click('[data-nav=plano]')
    assert '1 min de estudo' in p.inner_text('.pl-hoje')
    assert "2h 59 min disponíveis" in p.inner_text('.pl-hoje')


def test_avaliacao_externa_sugere_reforco_sem_mudar_fsrs(pagina):
    from test_avaliacoes import importar_ok, texto
    pg = pagina()
    p = configurar(pg)
    antes = pg.estado()
    p.click('[data-nav=avaliacoes]')
    importar_ok(p, texto(resumo='TEXTO_EXTERNO'))
    p.click('[data-nav=plano]')
    p.wait_for_selector('[data-pl-final=reforco]')
    assert 'Reforçar a aula' in p.inner_text('.pl-hoje')
    assert 'sugestão da IA externa' in p.inner_text('.pl')
    assert 'TEXTO_EXTERNO' not in p.inner_text('.pl')
    p.click('[data-pl-final=reforco]')
    p.wait_for_selector('.pl-hoje:has-text("10 min de estudo")')
    assert pg.estado()['fsrs'] == antes['fsrs']
    assert pg.estado()['eventos'] == antes['eventos']
