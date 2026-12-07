# ts-fsrs 6.0.1 (cópia fixa)

Algoritmo FSRS usado pela revisão espaçada do Palácio do Inglês. Roda só no
navegador; nenhuma parte depende de CDN ou de serviço externo (ADR 0001 e 0005).

| Item | Valor |
| --- | --- |
| Pacote | [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs) 6.0.1 (npm) |
| Arquivo | `dist/index.umd.js`, copiado sem alteração como `ts-fsrs.umd.js` |
| SHA-256 | `7dafe9005eba7361242f380c267ac82570a1db4dbc73a57102d9ff0a5ae8c32c` |
| Licença | MIT, em `LICENSE` |
| Dependência embutida no arquivo | `@open-spaced-repetition/srs-kit` 1.0.1, BSD-3-Clause, em `LICENSE-srs-kit` |
| Global criado | `FSRS` |

## Como atualizar

Só de propósito, com os testes rodando (a v6 já trocou a API uma vez):

```bash
npm pack ts-fsrs@<versão>
tar xzf ts-fsrs-<versão>.tgz
# copie package/dist/index.umd.js e package/LICENSE para uma pasta nova assets/vendor/ts-fsrs-<versão>/
# atualize o caminho em assets/core/fsrs.js e em tests/, e a soma acima (sha256sum)
node --test tests/unit && python3 -m pytest
```

O npm só roda na máquina de quem atualiza. O site publicado usa apenas o arquivo copiado.
