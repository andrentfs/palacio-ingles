"""Gera tests/fixtures/progresso-v1.json com o app ANTIGO (antes da v2).

Uso: git worktree add /tmp/app-v1 97e5162 && python3 tests/fixtures/gerar_progresso_v1.py tests/fixtures/progresso-v1.json
Semeia 3 aulas concluídas (com pausas respondidas, frase e voz) e faz prática real na aula 4,
errando as 4 primeiras questões; depois exporta pelo botão "Copiar progresso" do próprio app.
"""
import json, functools, http.server, socketserver, threading, sys
from playwright.sync_api import sync_playwright
RAIZ='/tmp/app-v1'
h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=RAIZ); h.log_message=lambda *a: None
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{srv.server_address[1]}'
def aula(**k):
    b={'viu':False,'pct':0,'seen':'','fila':None,'pos':0,'primeira':0,'pratica':False,'frase':'','veredito':'','ai':None,'voz':{},'status':'pendente','data':''}; b.update(k); return b
semente={'aulas':{
 '1':aula(viu=True,pct=86,pratica=True,veredito='correta',frase='She works every day.',status='concluido',data='2026-11-28',apostas={'0':'ganha um S','1':'','2':'has'},reveladas=[0,1,2],voz={'0':92}),
 '2':aula(viu=True,pct=100,pratica=True,veredito='pouco_natural',frase='I am a engineer.',status='concluido',data='2026-11-29'),
 '3':aula(viu=True,pratica=True,veredito='correta',status='concluido',data='2026-11-30',primeira=7),
 '4':aula(viu=True)},'videos':{},'erros':{}}
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(); ctx.grant_permissions(['clipboard-read','clipboard-write'],origin=base)
    ctx.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort())
    ctx.add_init_script("if(!sessionStorage.getItem('s')){localStorage.setItem('palacio-ingles-v1',%s);sessionStorage.setItem('s','1')}" % json.dumps(json.dumps(semente)))
    pg=ctx.new_page(); pg.goto(base+'/#aula-4'); pg.wait_for_selector('.pbar')
    # responde errado as 4 primeiras questões da rodada (aula 4 e revisões das aulas 1 a 3)
    for i in range(4):
        if pg.locator('.opts button').count(): pg.locator('.opts button').first.click()
        elif pg.locator('[data-act=pick]').count():
            while pg.locator('[data-act=pick]').count(): pg.locator('[data-act=pick]').last.click()
            pg.click('[data-act=check]')
        else:
            pg.fill('#ans','xyz'); pg.click('[data-act=check]')
        pg.wait_for_selector('.fb'); pg.click('#nextbtn'); pg.wait_for_timeout(50)
    pg.goto(base+'/#revisao'); pg.wait_for_selector('[data-act=export]'); pg.click('[data-act=export]')
    txt=pg.evaluate('navigator.clipboard.readText()'); b.close()
st=json.loads(txt); json.dump(st, open(sys.argv[1],'w'), ensure_ascii=False, indent=1)
print('erros:', st['erros']); print('fila aula 4:', st['aulas']['4']['fila'][:12])
