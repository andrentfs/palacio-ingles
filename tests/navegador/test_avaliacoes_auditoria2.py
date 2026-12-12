"""ADR 0012 — troca de prévia e leituras de arquivo fora de ordem."""
import pytest

from test_avaliacoes import ID2, abrir_av, conferir, confirmar, retorno, sessoes, texto


def test_confirmacao_enfileirada_nao_importa_outra_previa(pagina):
    pg, p = abrir_av(pagina)
    conferir(p, texto())
    p.evaluate("() => { enfileirar(() => new Promise(r => window.liberarFila = r)) }")
    p.click('#ai-confirmar')
    conferir(p, texto(sessao={**retorno()['sessao'], 'id': ID2}))
    p.evaluate("() => { window.liberarFila(); return Palacio.ocioso() }")
    assert not sessoes(pg)
    assert 'importada' in confirmar(p)
    assert list(sessoes(pg)) == [ID2]


@pytest.mark.parametrize('acao', ['limpar', 'editar', 'outro-arquivo'])
def test_leitura_antiga_nao_substitui_entrada_atual(pagina, acao):
    pg, p = abrir_av(pagina)
    p.evaluate("""() => {
      const original = File.prototype.text;
      File.prototype.text = function () {
        if (this.name !== 'antigo.json') return original.call(this);
        const leitura = original.call(this);
        return new Promise(r => window.liberarArquivo = async () => { r(await leitura); });
      };
    }""")
    p.set_input_files('#ai-arquivo', {'name': 'antigo.json', 'mimeType': 'application/json', 'buffer': texto().encode()})
    novo = texto(sessao={**retorno()['sessao'], 'id': ID2})
    if acao == 'limpar':
        p.click('[data-act=ai-limpar]')
    elif acao == 'editar':
        p.fill('#ai-texto', novo)
    else:
        p.set_input_files('#ai-arquivo', {'name': 'novo.json', 'mimeType': 'application/json', 'buffer': novo.encode()})
        p.wait_for_selector('#ai-confirmar')
    p.evaluate("() => window.liberarArquivo()")
    assert p.input_value('#ai-texto') == ('' if acao == 'limpar' else novo)
    assert p.locator('#ai-confirmar').count() == int(acao == 'outro-arquivo')
    assert not sessoes(pg)
