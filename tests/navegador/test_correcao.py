"""ADR 0022. Sem enviar texto a um serviço externo."""
import json
from urllib.parse import parse_qs, urlparse


def abrir(pagina, **kw):
    pg = pagina(estado={'aulas':{'1':{'viu':True,'pratica':True,'voz':{}}},'videos':{},'erros':{}}, **kw)
    p = pg.abrir('aula-1')
    p.wait_for_selector('#frase')
    return pg,p


def resposta(frase, **kw):
    return json.dumps(dict(dict(aula=1, frase=frase, cumpriu_tarefa=False, gramatica_correta=True,
        natural=True, veredito='incorreta', explicacao='<img src=x onerror=alert(1)>',
        versao_nativa="She doesn't run.", dica_palacio='Porta'), **kw))


def test_local_exige_tarefa_e_edicao_invalida(pagina):
    pg,p = abrir(pagina)
    p.fill('#frase','She runs.')
    p.click('[data-act=eval-local]')
    assert "doesn't" in p.inner_text('#evalout')
    assert p.locator('.steps [data-n="4"]').is_disabled()
    p.fill('#frase','She doesn’t run.')
    p.click('[data-act=eval-local]')
    assert p.locator('.steps [data-n="4"]').is_enabled()
    p.fill('#frase','She sings.')
    assert p.locator('.steps [data-n="4"]').is_disabled()
    assert not pg.estado()['aulas']['1']['veredito']


def test_json_e_reescrita_sem_afetar_fsrs(pagina):
    pg,p = abrir(pagina,mobile=True)
    frase='She runs.'
    p.fill('#frase',frase)
    p.click('#frase-importar summary')
    p.fill('#frase-json',resposta('He runs.'))
    p.click('[data-act=eval-import]')
    assert 'não corresponde' in p.inner_text('#frase-erro')
    antes=pg.estado()
    p.fill('#frase-json',resposta(frase))
    p.click('[data-act=eval-import]')
    p.wait_for_selector('[data-act=eval-retry]')
    assert 'Gramática correta · Sim' in p.inner_text('#evalout')
    assert 'Cumpriu a tarefa · Não' in p.inner_text('#evalout')
    assert not p.locator('#evalout img').count()
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.click('[data-act=eval-retry]')
    assert p.input_value('#frase') == ''
    assert p.inner_text('#evalout') == ''
    p.fill('#frase',"She doesn't run.")
    p.click('[data-act=eval-local]')
    p.click('[data-nav=progresso]:visible')
    p.wait_for_selector('text=Produção de frases')
    assert 'Acerto com ajuda' in p.inner_text('.ap')
    assert pg.estado()['fsrs']==antes['fsrs']
    assert pg.estado()['eventos']==antes['eventos']


def test_prompt_compartilhado_so_apos_confirmar(pagina):
    pg,p=abrir(pagina)
    p.evaluate("window.abertas=[]; window.open=(...args)=>window.abertas.push(args); void 0")
    p.fill('#frase',"She doesn't sing.")
    p.once('dialog',lambda d:d.dismiss())
    p.click('[data-servico=claude]')
    assert p.evaluate('abertas')==[]
    for servico, host in [('claude','claude.ai'),('chatgpt','chatgpt.com')]:
        p.once('dialog',lambda d:d.accept())
        p.click(f'[data-servico={servico}]')
        url,alvo,opts=p.evaluate('abertas.at(-1)')
        assert alvo=='_blank' and 'noreferrer' in opts
        assert urlparse(url).hostname==host
        assert "She doesn't sing." in parse_qs(urlparse(url).query)['q'][0]
    assert not p.locator('a[href*="?q="]').count()


def test_colar_correcao_positiva_e_persistir_sem_duplicar(pagina):
    pg,p=abrir(pagina)
    frase="He doesn't cook on Mondays."
    p.fill('#frase',frase)
    p.click('#frase-importar summary')
    texto=resposta(frase,cumpriu_tarefa=True,veredito='correta',explicacao='Certo.',versao_nativa=frase)
    p.evaluate("""texto=>Object.defineProperty(navigator, 'clipboard', {
        value:{readText:async()=>texto}, configurable:true
    })""",texto)
    p.click('[data-act=eval-paste]')
    p.wait_for_function("document.querySelector('#frase-json').value.length > 0")
    p.click('[data-act=eval-import]')
    p.wait_for_selector('#evalout .tag')
    assert p.locator('.steps [data-n="4"]').is_enabled()
    assert len(pg.estado()['aulas']['1']['correcoes'])==1
    pg.abrir('aula-1')
    p.click('.steps [data-n="3"]')
    assert 'Certo.' in p.inner_text('#evalout')
    p.fill('#frase','He cooks.')
    assert not p.locator('#evalout .tag').count()
    assert pg.estado()['aulas']['1']['ai'] is None


def test_correcao_atrasada_nao_libera_outra_frase(pagina):
    pg,p=abrir(pagina,init="""window.claude={use:async n=>n==='sample'?
        {json:()=>new Promise(resolve=>{window.responder=resolve})}:null}""")
    frase="She doesn't run."
    p.fill('#frase',frase)
    p.click('[data-act=eval]')
    p.wait_for_function("typeof responder==='function'")
    p.fill('#frase','She runs.')
    p.evaluate('r=>window.responder(r)',json.loads(resposta(frase,cumpriu_tarefa=True,veredito='correta')))
    p.wait_for_selector('[data-act=eval]:enabled')
    assert not pg.estado()['aulas']['1']['veredito']
    assert p.locator('.steps [data-n="4"]').is_disabled()


def test_duas_falhas_ajuda_e_recuperacao(pagina):
    pg,p=abrir(pagina)
    assert not p.locator('[data-act=verdict]').count()
    p.fill('#frase',"Doesn't he works at night every day")
    p.click('[data-act=eval-local]')
    aviso=p.inner_text('#evalout')
    assert 'pergunta' in aviso and '“works” por “work”' in aviso
    assert not p.locator('[data-act=eval-skip]').count()
    assert p.locator('.steps [data-n="4"]').is_disabled()
    p.click('[data-act=eval-example]')
    assert p.is_visible('#frase-modelo')
    pg.estado()
    p.reload()
    p.fill('#frase',"He doesn't work at night.")
    p.click('[data-act=eval-local]')
    assert 'Acerto com ajuda' in p.inner_text('#frase-proximo')
    p.click('[data-act=eval-retry]')
    p.fill('#frase',"She doesn't read every day.")
    p.click('[data-act=eval-local]')
    assert p.locator('.steps [data-n="4"]').is_enabled()
    p.click('[data-nav=progresso]:visible')
    p.wait_for_selector('text=Recuperação sem ajuda')
    assert '1 sem ajuda · 1 com ajuda' in p.inner_text('.ap')


def test_frase_desconhecida_nao_conta_acerto(pagina):
    pg,p=abrir(pagina)
    p.fill('#frase',"He doesn't usually go jogging before breakfast.")
    p.click('[data-act=eval-local]')
    assert p.locator('.steps [data-n="4"]').is_disabled()
    p.click('[data-act=eval-skip]')
    p.wait_for_selector('.steps [data-n="4"].on')
    estado=pg.estado()['aulas']['1']
    assert estado['veredito']=='nao_avaliada'
    assert estado['correcoes'][0]['motivo']=='sem_avaliacao'
    p.click('[data-nav=progresso]:visible')
    p.wait_for_selector('text=Não avaliada')
    assert '0 sem ajuda · 0 com ajuda' in p.inner_text('.ap')


def test_repetir_modelo_nao_prova_recuperacao(pagina):
    pg,p=abrir(pagina)
    p.fill('#frase','She works.')
    p.click('[data-act=eval-local]')
    p.click('[data-act=eval-example]')
    modelo=p.inner_text('#frase-modelo')
    for _ in range(2):
        p.click('[data-act=eval-retry]')
        p.fill('#frase',modelo.lower())
        p.click('[data-act=eval-local]')
        assert 'Acerto com ajuda' in p.inner_text('#frase-proximo')
    assert pg.estado()['aulas']['1']['correcoes'][-1]['assistida']
