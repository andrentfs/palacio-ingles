#!/usr/bin/env python3
"""Dicionário das legendas (ADR 0034): conteudo/dicionario.tsv -> data/dicionario.json.

Recusa palavra repetida, sem tradução ou com caractere que a legenda não teria.
Uso: python3 scripts/build_dicionario.py [--conferir]   (--conferir só compara, para os testes)
"""
import json
import pathlib
import re
import sys

RAIZ = pathlib.Path(__file__).resolve().parents[1]
ORIGEM, DESTINO = RAIZ / 'conteudo/dicionario.tsv', RAIZ / 'data/dicionario.json'


def montar():
    d, erros = {}, []
    for n, linha in enumerate(ORIGEM.read_text(encoding='utf-8').splitlines(), 1):
        if not linha.strip() or linha.startswith('#'):
            continue
        k, sep, v = linha.partition('\t')
        if not sep or not v.strip():
            erros.append(f'linha {n}: "{k}" sem tradução')
        if not re.fullmatch(r"[a-z]+(?:'[a-z]+)*", k):
            erros.append(f'linha {n}: "{k}" não é uma palavra em minúsculas')
        if k in d:
            erros.append(f'linha {n}: "{k}" repetida')
        d[k] = v.strip()
    if erros:
        raise SystemExit('\n'.join(erros))
    return json.dumps(dict(sorted(d.items())), ensure_ascii=False, separators=(',', ':')) + '\n'


if __name__ == '__main__':
    texto = montar()
    if '--conferir' in sys.argv:
        sys.exit(0 if DESTINO.exists() and DESTINO.read_text(encoding='utf-8') == texto else 'data/dicionario.json está desatualizado: rode scripts/build_dicionario.py')
    DESTINO.write_text(texto, encoding='utf-8')
    print(f'{DESTINO.relative_to(RAIZ)}: {len(json.loads(texto))} palavras, {len(texto.encode())} bytes')
