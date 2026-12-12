"""A leitura de diagnóstico diferencia uma instalação limpa de uma falha do IndexedDB."""


def test_sem_banco_nao_parece_instalacao_limpa(pagina):
    pg = pagina(init="Object.defineProperty(window, 'indexedDB', {value: undefined});")
    p = pg.abrir('revisao')
    leitura = p.evaluate('Palacio.depuracao.lerPrincipal()')
    assert leitura['situacao'] == 'sem-banco'
    assert leitura['bloqueio'] == 'indisponivel'
    assert pg.estado() is None


def test_instalacao_limpa_nao_cria_progresso(pagina):
    pg = pagina()
    p = pg.abrir('revisao')
    assert p.evaluate('Palacio.depuracao.lerPrincipal()') == {
        'situacao': 'sem-registro', 'revisao': 0, 'pendente': False, 'bloqueio': None,
    }
    assert pg.estado() is None


def test_falha_na_leitura_preserva_o_registro(pagina):
    pg = pagina(estado={'aulas': {}, 'videos': {}, 'erros': {}})
    p = pg.abrir('revisao')
    antes = p.evaluate('Palacio.depuracao.lerPrincipal()')
    assert antes['situacao'] == 'salvo'
    assert antes['revisaoSalva'] == antes['revisao'] > 0
    falha = p.evaluate("""async () => {
      const original = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = () => { throw new DOMException('teste', 'InvalidStateError'); };
      try { return await Palacio.depuracao.lerPrincipal(); }
      finally { IDBDatabase.prototype.transaction = original; }
    }""")
    assert falha['situacao'] == 'falha-leitura'
    assert falha['motivo'] == 'indisponivel'
    assert 'estado' not in falha
    assert p.evaluate('Palacio.depuracao.lerPrincipal()') == antes
    assert pg.estado() == antes['estado']
