#!/usr/bin/env python3
"""Símbolos das cenas (ADR 0032): conteudo/simbolos.txt -> data/simbolos.json.

Cada aula tem um símbolo por âncora, na mesma ordem. O script recusa aula faltando,
quantidade diferente da de âncoras e símbolo repetido dentro da mesma aula.
Uso: python3 scripts/build_simbolos.py [--conferir]   (--conferir só compara, para os testes)
"""
import json
import pathlib
import sys

RAIZ = pathlib.Path(__file__).resolve().parents[1]
ORIGEM, DESTINO = RAIZ / 'conteudo/simbolos.txt', RAIZ / 'data/simbolos.json'


def montar():
    aulas = {a['id']: a for a in json.loads((RAIZ / 'data/curso.json').read_text(encoding='utf-8'))['aulas']}
    s, erros = {}, []
    for n, linha in enumerate(ORIGEM.read_text(encoding='utf-8').splitlines(), 1):
        if not linha.strip() or linha.startswith('#'):
            continue
        k, _, resto = linha.partition(':')
        i, itens = int(k), resto.split()
        if i in s:
            erros.append(f'linha {n}: aula {i} repetida')
        if i not in aulas:
            erros.append(f'linha {n}: aula {i} não existe')
            continue
        if len(itens) != len(aulas[i]['ancoras']):
            erros.append(f'linha {n}: aula {i} tem {len(itens)} símbolos para {len(aulas[i]["ancoras"])} âncoras')
        if len(set(itens)) != len(itens):
            erros.append(f'linha {n}: aula {i} repete símbolo')
        s[i] = itens
    erros += [f'aula {i} sem símbolos' for i in aulas if i not in s]
    if erros:
        raise SystemExit('\n'.join(erros))
    return '{"v":1,"aulas":{' + ','.join(f'"{i}":{json.dumps(s[i], ensure_ascii=False)}' for i in sorted(s)) + '}}\n'


if __name__ == '__main__':
    texto = montar()
    if '--conferir' in sys.argv:
        sys.exit(0 if DESTINO.exists() and DESTINO.read_text(encoding='utf-8') == texto else 'data/simbolos.json está desatualizado: rode scripts/build_simbolos.py')
    DESTINO.write_text(texto, encoding='utf-8')
    print(f'{DESTINO.relative_to(RAIZ)}: {len(texto.encode())} bytes')
