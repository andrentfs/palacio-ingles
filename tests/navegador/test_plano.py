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


# Player local com os eventos assíncronos da interface do YouTube.
PLAYER = """
window.YT = {Player: class {
    constructor(id, op) {
        window.videoTeste = this;
        this.taxa = 1;
        this.eventos = op.events;
        setTimeout(() => this.eventos.onReady({target:this}), 10);
    }
    getPlayerState() {return 2;}
    getAvailablePlaybackRates() {return [1,1.25,1.5,2];}
    getPlaybackRate() {return this.taxa;}
    setPlaybackRate(taxa) {
        if (this.recusar) return;
        this.taxa = taxa;
        setTimeout(() => this.eventos.onPlaybackRateChange({target:this,data:taxa}), 10);
    }
}};
"""


def test_velocidade_do_plano_aviso_cancelar_trocar_e_voltar(pagina):
    pg = pagina(init=PLAYER, mobile=True)
    p = configurar(pg)
    p.click('.pl-hoje a')
    p.wait_for_function('window.videoTeste?.taxa === 1.25')
    assert p.input_value('#vtaxa') == '1.25'
    assert '1,25×' in p.inner_text('#vtaxa-info')
    avisos = []

    def cancelar(d):
        avisos.append(d.message)
        d.dismiss()

    p.once('dialog', cancelar)
    p.select_option('#vtaxa','1.5')
    assert '1,25×' in avisos[0] and 'cronograma' in avisos[0]
    assert p.input_value('#vtaxa') == '1.25'
    assert p.evaluate('videoTeste.taxa') == 1.25
    p.once('dialog', lambda d: d.accept())
    p.select_option('#vtaxa','1.5')
    p.wait_for_selector('#vtaxa-voltar')
    assert p.evaluate('videoTeste.taxa') == 1.5
    assert pg.estado()['plano']['config']['velocidade'] == 1.25
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.click('#vtaxa-voltar')
    p.wait_for_selector('#vtaxa-voltar',state='hidden')
    assert p.input_value('#vtaxa') == '1.25'
    assert p.evaluate('videoTeste.taxa') == 1.25


def test_velocidade_sem_plano_e_recusa_do_player(pagina):
    pg = pagina(init=PLAYER)
    p = pg.abrir('aula-1')
    p.wait_for_selector('#vtaxa:enabled')
    assert p.input_value('#vtaxa') == '1'
    assert p.locator('#vtaxa option[value="1.75"]').is_disabled()
    p.select_option('#vtaxa','2')
    assert p.evaluate('videoTeste.taxa') == 2
    p.evaluate('videoTeste.recusar = true')
    p.select_option('#vtaxa','1.5')
    p.wait_for_selector('#vtaxa-info:has-text("indisponível")')
    assert p.input_value('#vtaxa') == '2'


def test_horarios_do_palacio_seguem_edicao_e_folga(pagina):
    pg = pagina(relogio='2026-12-14T12:00:00Z', fuso='America/Sao_Paulo')
    p = configurar(pg)
    p.click('#pl-editar')
    p.fill('[name=inicio]', '16:35')
    p.click('#pl-form button[type=submit]')
    p.wait_for_selector('.pl-agenda')
    agenda = p.locator('.pl-agenda time').all_text_contents()
    assert agenda[0] == '16:35'
    p.click('[data-nav=palacio]')
    p.wait_for_selector('.checkins')
    assert p.locator('.checkins b').all_text_contents() == agenda[:5]
    p.click('.checkins a')
    p.fill('#pl-hoje input','0')
    p.click('#pl-hoje button')
    p.wait_for_selector('.pl-hoje:has-text("Dia de descanso")')
    p.click('[data-nav=palacio]')
    assert 'Dia de descanso' in p.inner_text('.checkins')
    assert not p.locator('.checkins b').count()


def test_traducao_centralizada(pagina):
    pg = pagina(init=PLAYER)
    p = pg.abrir('aula-1')
    p.click('[data-act=pt]')
    p.wait_for_selector('#vpt')
    p.eval_on_selector('#vpt-t', "(el) => el.textContent = 'Uma frase de exemplo.'")
    for largura in (1280,390):
        p.set_viewport_size({'width':largura, 'height':900})
        p.wait_for_function("""() => {
          const centro = s => {const r=document.querySelector(s).getBoundingClientRect();return r.x+r.width/2};
          return Math.abs(centro('.video')-centro('#vpt-t'))<1 &&
            getComputedStyle(document.querySelector('#vpt-t')).textAlign==='center';
        }""")


def test_topo_em_uma_linha_e_titulo_sem_empurrar_os_botoes(pagina):
    pg = pagina()
    p = pg.abrir('aula-1')
    aulas = p.evaluate("async () => (await (await fetch('data/curso.json')).json()).aulas")
    maior = max(aulas, key=lambda a: len(a['titulo']))
    pg.abrir(f'aula-{maior["id"]}')
    for largura in (1440, 1280, 1100, 900):
        p.set_viewport_size({'width': largura, 'height': 800})
        m = p.evaluate("""() => {
          const r = s => document.querySelector(s).getBoundingClientRect(), h = document.querySelector('.lhead h1');
          return {topo: r('.top').height, livre: r('.top-end').left - r('.nav').right, linhas: h.offsetHeight / parseFloat(getComputedStyle(h).lineHeight),
            sobra: h.scrollWidth - h.clientWidth, botoes: r('.lnav .row').bottom - r('.lhead h1').top, larg: document.documentElement.scrollWidth - innerWidth};
        }""")
        assert m['topo'] < 70 and m['livre'] >= 0, (largura, m)
        # a fonte do site não carrega nos testes; a reserva pode ser mais larga: até 2 linhas, nunca além da largura
        assert m['linhas'] < 2.5 and m['sobra'] <= 0 and m['botoes'] <= 0 and m['larg'] <= 0, (largura, m)


def test_esconder_o_painel_aumenta_o_video_sem_reiniciar(pagina):
    """Esconder a coluna da direita: vídeo e textos crescem, o player é o mesmo, a dúvida digitada fica e a escolha vale nas outras aulas."""
    pg = pagina(init=PLAYER)
    p = pg.abrir('aula-3')
    p.set_viewport_size({'width': 1440, 'height': 900})
    p.wait_for_function('window.videoTeste')
    p.evaluate('window.mesmoPlayer = videoTeste')
    if not p.locator('#vpt').is_visible():
        p.click('[data-act=pt]')
    medir = """() => { const r = s => document.querySelector(s).getBoundingClientRect(), f = s => parseFloat(getComputedStyle(document.querySelector(s)).fontSize);
      return {video: r('.video').width, traducao: f('#vpt-t'), exemplo: f('.extext'), cabe: r('#vpt').bottom - r('.video').top, sobra: document.documentElement.scrollWidth - innerWidth}; }"""
    antes = p.evaluate(medir)
    p.fill('#ask', 'minha dúvida')
    p.click('.scene [data-act=painel]')
    assert p.locator('#painel').is_hidden() and p.locator('#ask').is_hidden()
    depois = p.evaluate(medir)
    assert depois['video'] > antes['video'] * 1.5 and depois['traducao'] > antes['traducao'] * 1.4 and depois['exemplo'] > antes['exemplo']
    assert depois['cabe'] <= 900 - 76 and depois['sobra'] <= 0, depois
    assert p.evaluate('videoTeste === mesmoPlayer')
    assert p.evaluate("document.activeElement.closest('.vctl') && document.activeElement.dataset.act") == 'painel'
    # vale nas outras aulas e depois de recarregar
    pg.abrir('aula-4')
    p.reload()
    p.wait_for_selector('.vctl [data-act=painel]')
    assert p.locator('#painel').is_hidden()
    pg.abrir('aula-3')
    p.click('.vctl [data-act=painel]')
    assert p.locator('#painel').is_visible() and p.locator('.vctl [data-act=painel]').is_hidden()


def test_painel_escondido_nas_outras_etapas_e_no_celular(pagina):
    estado = {'aulas': {'3': {'viu': True, 'status': 'pendente', 'voz': {}}}, 'videos': {}, 'erros': {}}
    pg = pagina(estado=estado)
    p = pg.abrir('aula-3')
    p.set_viewport_size({'width': 1280, 'height': 800})
    p.wait_for_selector('#ans, .opts, .build')            # etapa Praticar
    p.click('.scene [data-act=painel]')
    assert p.locator('#painel').is_hidden() and p.locator('.mostrar-linha [data-act=painel]').is_visible()
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.set_viewport_size({'width': 390, 'height': 800})    # uma coluna só: nada para esconder
    assert p.locator('#painel').is_visible() and not p.locator('[data-act=painel]:visible').count()
    p.set_viewport_size({'width': 1280, 'height': 800})
    p.click('.mostrar-linha [data-act=painel]')
    assert p.locator('#painel').is_visible() and p.locator('.mostrar-linha').is_hidden()
