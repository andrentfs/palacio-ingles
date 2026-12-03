# Palácio do Inglês

Site estático e interativo para aprender inglês com vídeos do YouTube e o **Método de Loci** (Palácio da Memória).
São 5 aulas por dia (264 aulas em 53 dias), e cada uma fica ancorada em um ponto fixo do cômodo:

| Ponto | Móvel | O que ancora |
|---|---|---|
| 1 | Porta de entrada | regra base / tema principal |
| 2 | Sofá ou cadeira | personagens, pronomes, sujeitos |
| 3 | Mesa ou balcão | itens concretos, distinções, listas |
| 4 | Estante, parede ou TV | preposições espaciais, descrições |
| 5 | Janela, saída ou relógio | marcadores de tempo, fechamento do dia |

Cada aula tem 4 etapas: **Assistir** (vídeo + cena do palácio) → **Praticar** (3 exercícios) → **Sua frase** (veredito: correta, pouco natural ou incorreta) → **Falar** (ouvir, repetir no microfone e comparar).

## Rodar localmente (Docker)

```bash
docker compose up --build
# abra http://localhost:8083
```

O `docker-compose.yml` monta os arquivos como volume, então é só editar e recarregar o navegador.
Não abra o `index.html` direto do disco: o navegador bloqueia a leitura do JSON fora de um servidor.

## Estrutura

```
index.html            casca da página
assets/style.css      visual (claro e escuro)
assets/app.js         app: palácio, aulas, exercícios, voz, revisão
data/semana-01.json   conteúdo da semana (uma aula por objeto)
scripts/baixar-legendas.sh   baixa as legendas dos vídeos com yt-dlp
```

## Adicionar aulas

Cada aula em `data/semana-XX.json` segue este formato:

```json
{
  "id": 6, "ponto": 1, "movel": "Porta de entrada",
  "titulo": "…",
  "video": { "id": "ID_DO_YOUTUBE", "canal": "…", "nome": "…" },
  "cena": "Cena visual do palácio (Coluna J)",
  "ancoras": ["…"],
  "regra": [["chave", "valor"]],
  "pronuncia": [{ "en": "word", "pt": "pronúncia escrita" }],
  "exemplos": ["Exemplos reais do vídeo (Coluna K)"],
  "exercicios": [
    { "tipo": "lacuna", "frase": "She ___ …", "dica": "…", "resposta": ["…"], "explica": "…" },
    { "tipo": "escolha", "frase": "…", "opcoes": ["a", "b", "c"], "resposta": "a", "explica": "…" },
    { "tipo": "ordem", "palavras": ["Does", "he", "work?"], "explica": "…" }
  ],
  "tarefa": "Pedido da frase própria"
}
```

Para os exercícios serem fiéis ao vídeo, rode `./scripts/baixar-legendas.sh data/semana-01.json` (precisa de `yt-dlp` e `jq`) e use as legendas como base para os `exemplos` e os `exercicios`.

## Como a correção funciona

- **No GitHub Pages:** o vídeo toca embutido e o progresso (80% assistido) libera os exercícios. A frase é corrigida pelo prompt copiado para o Claude ou para o ChatGPT. Voz pelo próprio navegador (Chrome recomendado).
- **Como artefato do Claude:** o vídeo abre no YouTube, e a correção da frase, as dúvidas, o ditado e a leitura em voz alta usam o Claude direto na página.

O progresso fica no `localStorage` do navegador e pode ser copiado e importado na tela **Revisão**.

## Publicar no GitHub Pages

Settings → Pages → Deploy from branch → `main` / raiz. Não há build nem backend.

## Licença

Código MIT. Conteúdo didático CC BY 4.0. Os vídeos pertencem aos seus canais e são apenas incorporados.
Feito por [André Luiz](https://www.linkedin.com/in/andrentfs).
