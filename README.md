# Palácio do Inglês

Site estático e interativo para aprender inglês com vídeos do YouTube e o **Método de Loci** (Palácio da Memória).
O percurso original organiza 264 aulas em 53 dias de até cinco aulas. Com **Meu plano**, você define o ritmo. Cada aula fica ancorada em um ponto fixo do cômodo.

| Ponto | Móvel | O que ancora |
|---|---|---|
| 1 | Porta de entrada | regra base / tema principal |
| 2 | Sofá ou cadeira | personagens, pronomes, sujeitos |
| 3 | Mesa ou balcão | itens concretos, distinções, listas |
| 4 | Estante, parede ou TV | preposições espaciais, descrições |
| 5 | Janela, saída ou relógio | marcadores de tempo, fechamento do dia |

Cada aula tem 4 etapas: **Assistir** (vídeo + cena do palácio) → **Praticar** (10 exercícios) → **Sua frase** (veredito: correta, pouco natural ou incorreta) → **Falar** (ouvir, repetir no microfone e comparar).

Depois de concluída, a aula entra na **revisão espaçada** a partir do dia seguinte. Na tela Revisão, a seção **Revisar hoje** mostra as aulas que venceram: para cada uma, até 3 perguntas sem ver a regra antes, e a nota vai para o algoritmo [FSRS](https://github.com/open-spaced-repetition/ts-fsrs), que marca a próxima data. Tudo roda no navegador, sem IA e sem servidor.

Na seção **Prompts** (`#prompts`) o app gera, a partir do que você já estudou, um prompt em seis modalidades. A geração é local. Depois de conferir o texto, escolha **Enviar para ChatGPT**, **Enviar para Claude**, **Copiar prompt** ou **Baixar como .txt**. O envio abre uma nova aba e pode incluir dados do estudo na URL. Se o serviço não preencher o campo, copie e cole o prompt. Ver o [ADR 0011](docs/adr/0011-gerador-adaptativo-de-prompts.md).

## Como encontrar e priorizar atividades

Abra a lupa ou use **Ctrl + K** (no Mac, **⌘ + K**). A busca consulta o curso e as áreas de prática. Para buscar também nas suas palavras, no diário e no caderno, marque a opção no diálogo. Ela volta a ficar desmarcada quando você fecha a busca.

Em **Estudar agora**, o professor local destaca um tema quando há pelo menos duas questões diferentes com erros ainda pendentes nos últimos 30 dias e disponíveis para treino. Quando cabe, o app usa até três minutos da última aula para reforçar esse tema. Use **Manter a aula inteira** para recusar a troca. A agenda e a sessão estimam três minutos por aula a revisar.

Em **Professor semanal**, confira o JSON da IA e guarde a semana. Se já tiver um plano, escolha **Reservar para hoje** em uma atividade. Em **Meu plano**, confira quantos minutos couberam depois das revisões. A reserva vale só hoje e pode ser retirada. A revisão espaçada segue a própria fila. O plano semanal é opcional e as sugestões externas não geram notas.

## O palácio mostra a sua memória

O cômodo começa desenhado a lápis. Cada aula concluída **pinta o seu móvel** e deixa nele os símbolos da cena. A cor desbota quando a revisão vence e volta quando você revisa. Na tela Revisão, o **mapa da memória** mostra as 264 aulas na mesma escala ([ADR 0032](docs/adr/0032-palacio-vivo.md)).

- **Minha cena:** na aula, troque a cena e os símbolos pelos seus. Eles aparecem no móvel e no Passeio.
- **Passeio** (`#passeio`): a câmera anda pelo cômodo e você lembra o que guardou em cada móvel. Dá para ver só os símbolos antes da resposta.
- **Palavras** (`#palavras`): toque em uma palavra da legenda ou dos exemplos para traduzir. Guarde, e ela volta na data certa dentro da frase em que o professor a disse ([ADR 0034](docs/adr/0034-palavras-e-legenda-interativa.md)).
- **Perguntas no vídeo:** o vídeo pausa 2 ou 3 vezes para você apostar no que o professor vai dizer, em todas as 254 aulas com legenda. Dá para desligar ([ADR 0042](docs/adr/0042-perguntas-durante-o-video.md)).
- **Repetir a frase:** repita uma linha do vídeo, com a legenda à vista ou escondida.
- **Treino dos erros** (`#treino`): só o que você errou, até acertar ([ADR 0033](docs/adr/0033-treino-dos-erros-e-sequencia.md)).
- **Por onde começar** (`#nivelamento`): poucas perguntas para achar o cômodo certo ([ADR 0035](docs/adr/0035-nivelamento.md)).
- **Estudar agora:** escolha 10, 20 ou 40 minutos (ou um bloco do seu plano) e o site conduz a sessão: rever o que está desbotando, a próxima aula, falar e um passeio. No fim, mostra o que volta e quando, e oferece a cópia do progresso e um lembrete para o calendário ([ADR 0041](docs/adr/0041-estudar-agora.md)).
- **Fala conectada** (`#conectada`): 37 lições de connected speech espalhadas pelo curso, com vídeo, regra e frases para ouvir, escrever e dizer ([ADR 0046](docs/adr/0046-fala-conectada.md)).
- **Conversar com a IA** (`#conversar-ia`): marque a opção no Meu plano e a sessão termina com uma conversa no ChatGPT ou no Claude, com o pedido pronto e o tempo estimado somado no dia ([ADR 0045](docs/adr/0045-conversa-com-ia-no-plano.md)).
- **Falar:** 30 conversas de situações reais e 10 de inglês para TI, frases de memória, 14 sons difíceis para brasileiros e um minuto falando, com o microfone do navegador ([ADR 0039](docs/adr/0039-area-falar.md)).
- **Sombra:** ouça uma frase do professor, repita e veja quais palavras saíram, com o seu ritmo ao lado do dele ([ADR 0038](docs/adr/0038-sombra.md)).
- **Inglês ouvido:** horas de escuta em Progresso ([ADR 0036](docs/adr/0036-horas-de-escuta.md)).

- **Desafio mensal** (`#desafio`) combina leitura e escrita em três aulas concluídas. Há atividades para as 264 aulas.
- **Simulado** (`#simulado`) oferece seis questões com tempo opcional. Confira em Progresso os resultados da última tentativa, separados por modalidade e uso da transcrição.
- **Comparar duas gravações** fica em Repetir com o professor. Grave a mesma frase duas vezes e ouça em sequência. Ao fechar a comparação, as gravações são descartadas.
- **Acervo** (`#acervo`) reúne regras, exemplos bilíngues e vocabulário. Busque pelo cabeçalho ou com Ctrl/⌘ + K.

O progresso pode ser exportado sem criar conta. O arquivo não inclui as gravações.

## Histórias e escuta em Falar

Em **Histórias com escolhas**, siga Emma, Jake e Ryan em três situações do dia a dia. Você pode voltar uma cena, explorar outro final ou continuar depois. Cada história tem uma pergunta de compreensão. Suas escolhas na narrativa não recebem nota.

Use **Imersão** para escolher inglês com tradução, inglês com tradução opcional ou áudio primeiro. A preferência também vale nas conversas. Ao terminar uma conversa, veja quantos turnos fez sem apoio em relação à tentativa anterior.

Em **Escuta avançada**, ouça três [fábulas do LibriVox](assets/audio/README.md) com voz humana. Cada MP3 só é solicitado ao tocar em Ouvir episódio. Você pode pausar, abrir a transcrição e responder às perguntas de compreensão.

## Corrigir uma frase

Em **Sua frase**, escolha **Verificar resposta**. O app confere padrões conhecidos no próprio navegador. Nas aulas 1 a 6 há regras específicas da tarefa. Na aula 1, por exemplo, a verificação procura uma declaração negativa com *he* ou *she*, *doesn’t* e verbo na forma base. Se houver erro, revise a orientação e tente outra vez. O app registra quando você usou ajuda.

Para frases fora dos padrões conhecidos, escolha a análise externa ou **Continuar sem avaliação**. Você pode seguir para a fala sem registrar acerto. Veja a [ADR 0028](docs/adr/0028-motor-local-correcao.md).

Para pedir uma correção opcional, use **Copiar prompt de correção** ou escolha **Enviar para Claude** ou **Enviar para ChatGPT**. Ao confirmar a abertura, a frase e o enunciado seguem no endereço e podem ficar no histórico. Dependendo do serviço e da sessão, a mensagem pode ser enviada automaticamente. Se o preenchimento falhar ou se a frase for sensível, prefira copiar e colar manualmente.

Em **Colar correção da IA**, confira o JSON e escolha **Aplicar correção**. Use o retorno gerado para aquela frase, separado da importação de sessões. Editar a frase invalida o resultado. Em **Progresso**, as dificuldades de produção aparecem separadas das taxas de exercícios. Veja a [ADR 0022](docs/adr/0022-correcao-contextual.md).

## Montar uma rotina de estudo

Abra **Meu plano** (`#plano`). Para estudar três horas de segunda a sábado, reserve 180 minutos nesses dias e deixe o domingo em zero. Escolha horário, velocidade, objetivo e pausas. Confira a previsão antes de salvar. A adesão é opcional. Com o plano ativo, a agenda abre por padrão e o Palácio continua disponível pela navegação.

**Continuar meus estudos** leva à próxima atividade. Se hoje só houver meia hora, preencha **Só hoje** com 30 e escolha **Replanejar**. A semana continua igual. A agenda leva em conta as revisões disponíveis, o reforço sugerido, as aulas pendentes e as etapas já feitas. Confira os próximos seis dias e use **Simular outros ritmos** para comparar datas sem salvar mudanças.

As durações e o tempo ativo são estimativas. O plano usa a reprodução em aba visível e a interação recente. Aulas fora do navegador não são cronometradas. A rotina e as medições ficam no backup do progresso. **Editar rotina → Desativar plano** remove esses dados e preserva as aulas e revisões. As [ADRs 0015 a 0019](docs/adr/README.md) detalham as regras.

## Acompanhar a aprendizagem

Abra **Progresso** (`#progresso`) e escolha 7 dias, 30 dias ou todo o histórico. Alterne entre **No aplicativo** e **Avaliações de IA** para ver os resultados por dia, aula e habilidade. A porcentagem indica acertos sem ajuda entre respostas avaliadas. Os cartões e as aulas concluídas no topo mostram o estado atual.

Em **Avaliações de IA**, escolha duas sessões para comparar. O mapa destaca temas recorrentes e recuperações relatadas. Os temas sugeridos por palavras-chave podem estar errados. Confira a evidência em **Ver detalhes**. O painel funciona sem avaliações importadas e não muda a agenda de revisões.

Veja a [regra dos indicadores](docs/adr/0013-painel-de-aprendizagem.md) e os [limites das classificações](docs/adr/0014-mapa-de-habilidades.md).

### Testar uma avaliação de IA

Em **Prompts**, deixe marcada a opção de pedir um resumo e um JSON. Ao terminar a sessão com a IA, copie o JSON e cole em **Avaliações de IA** (`#avaliacoes`). Para testar sem usar uma IA, use o [exemplo fictício da aula 1](tests/fixtures/avaliacao-ia.json).

Os novos prompts pedem a avaliação v2. Em cada erro, a IA deve identificar a habilidade, a categoria e a explicação. Ela pode incluir uma resposta sugerida e destacar o que você acertou. O resultado continua contado como erro. As avaliações v1 continuam disponíveis. Veja a [ADR 0020](docs/adr/0020-avaliacao-estruturada-v2.md) e o [exemplo v2](tests/fixtures/avaliacao-ia-v2.json).

Para experimentar a classificação e comparar duas sessões, importe também o [exemplo com oito exercícios](tests/fixtures/avaliacao-habilidades.json). Faça isso em uma janela privativa se quiser manter os exemplos separados do seu histórico.

1. Clique em **Conferir** e revise a prévia. Até aqui nada foi gravado.
2. Clique em **Importar esta avaliação**. Recarregue a página e abra o histórico para conferir.
3. Exclua o exemplo depois do teste. As avaliações entram no arquivo de progresso exportado e podem influenciar os próximos prompts. A agenda de revisão e as notas FSRS permanecem iguais.

O app trata o relato externo como não verificado. Consulte a [ADR 0012](docs/adr/0012-avaliacoes-externas-de-ia.md) para ver o formato aceito, os limites e as regras de privacidade.

## Rodar localmente (Docker)

```bash
docker compose up --build
# abra http://localhost:8083
```

O `docker-compose.yml` monta os arquivos como volume, então é só editar e recarregar o navegador.
Não abra o `index.html` direto do disco: o navegador bloqueia a leitura do JSON fora de um servidor.

## Estrutura

```
index.html                    casca da página
assets/style.css              visual (claro e escuro)
assets/app.js                 app: telas e eventos (palácio, aulas, exercícios, voz, revisão)
assets/core/*.js              núcleo sem DOM: estado e migração, armazém, classificação, revisão, adaptador FSRS, gerador de prompts (F2) e avaliações externas (F3)
assets/vendor/ts-fsrs-6.0.1/  biblioteca FSRS copiada (MIT), com licenças e origem
conteudo/ids-questoes.tsv     IDs permanentes de exercícios e pausas (gerado e mantido pelo build)
docs/adr/                     decisões de arquitetura
tests/                        testes: unit (Node), conteudo (Python), navegador (Playwright)
data/curso.json               curso completo gerado (264 aulas) — não edite à mão
data/simbolos.json            símbolos das cenas, gerado de conteudo/simbolos.txt (scripts/build_simbolos.py)
data/dicionario.json          dicionário das legendas, gerado de conteudo/dicionario.tsv (scripts/build_dicionario.py)
assets/fontes/                Fredoka e Nunito Sans (OFL), com licenças
conteudo/semana-01..08.txt    conteúdo das aulas, uma semana por arquivo
planilha/                     planilha original das 264 aulas (links, ambientes, transcrições)
scripts/versionar.js          põe a versão dos arquivos no index.html; rode por último, depois de mudar assets/ ou data/ (ADR 0040)
scripts/build_curso.py        junta planilha + conteúdo e valida tudo → data/curso.json
scripts/perguntas_video.py    mostra os trechos da legenda e grava as perguntas do vídeo com os tempos certos (ADR 0042)
scripts/baixar-legendas.sh    baixa as legendas dos vídeos com yt-dlp
```

## O curso

- **53 dias, 8 ambientes**, 5 aulas por dia (o Dia 53 tem 4). Cada semana é um ambiente do palácio, com seus 5 pontos: Sua Casa, Comércio da Rua, Escritório, Restaurante, Aeroporto, Clínica, Centro da Cidade e Auditório.
- **10 exercícios por aula**: 6 da própria aula (lacuna, múltipla escolha, montar a frase, achar o erro, traduzir e ditado) e 4 de revisão (uma pergunta sobre a cena do palácio e 3 exercícios de aulas anteriores, priorizando os que você errou). O que você erra volta no fim da rodada.
- **Aulas 1 a 10** usam os exemplos da transcrição do vídeo (Coluna K da planilha). **Aulas 11 a 264** foram escritas a partir do tema da aula, porque a planilha não tem transcrição para elas.

## Editar ou adicionar conteúdo

Cada aula em `conteudo/semana-XX.txt` segue este formato (o próprio script explica no topo):

```
# 11
C: cena do Palácio da Memória
A: âncora ; âncora ; âncora
R: chave = valor ; chave = valor ; chave = valor
P: palavra = pronúncia ; palavra = pronúncia ; palavra = pronúncia
X: exemplo 1 | exemplo 2 (vira "montar a frase") | exemplo 3 | exemplo 4 (vira "ditado")
L: frase com ___ [dica] = resposta / alternativa | explicação
M: frase com ___ {opção/opção certa*/opção} | explicação
E: frase errada => correção / alternativa | explicação
T: frase em português => tradução / alternativa | explicação
F: tarefa da frase própria
```

Depois de editar, gere o curso de novo (o script para com uma mensagem clara se algo estiver mal formado):

```bash
python3 scripts/build_curso.py planilha/plano_estudos_ingles_264_aulas.csv
```

Para deixar os exercícios fiéis aos vídeos, rode `./scripts/baixar-legendas.sh` (precisa de `yt-dlp` e `jq`) e use as legendas para reescrever os exemplos das aulas.

## Como a correção funciona

- **No GitHub Pages:** o vídeo toca embutido e o progresso (80% assistido) libera os exercícios. A frase é corrigida pelo prompt copiado para o Claude ou para o ChatGPT. Voz pelo próprio navegador (Chrome recomendado).
- **Como artefato do Claude:** o vídeo abre no YouTube, e a correção da frase, as dúvidas, o ditado e a leitura em voz alta usam o Claude direto na página.

O progresso fica no IndexedDB do navegador, gravado em transações (duas abas nunca gravam uma por cima da outra; ver [ADR 0010](docs/adr/0010-persistencia-indexeddb-transacional.md)), e pode ser copiado, baixado e importado na tela **Revisão** (aceita exportações antigas e novas e as cópias que o próprio app guarda). Antes de importar, restaurar ou apagar, o progresso atual vira uma cópia que dá para restaurar. O progresso das versões anteriores (no `localStorage`) é migrado na primeira abertura e o original fica intacto. O IndexedDB não protege contra limpar os dados do navegador ou perder o aparelho: baixe uma cópia de vez em quando. Não há login nem servidor: veja as restrições em [docs/adr/0001](docs/adr/0001-restricoes-arquiteturais.md).

## Testes

```bash
./scripts/testar.sh
```

Roda os testes unitários do núcleo (`node --test`), os do build e os de navegador (Playwright, Chromium, sem rede). Precisa de Node 18+ e de Python 3 com `pytest` e `playwright` instalados; nenhuma dessas ferramentas vai para o site.

## Publicar no GitHub Pages

Settings → Pages → Deploy from branch → `main` / raiz. Não há build nem backend.

## Licença

Código MIT. Conteúdo didático CC BY 4.0. Os vídeos pertencem aos seus canais e são apenas incorporados.
Feito por [André Luiz](https://www.linkedin.com/in/andrentfs).
