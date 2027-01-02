# Registros de decisão de arquitetura (ADR)

Um arquivo por decisão: `NNNN-titulo-curto.md`, em português, com Status, Contexto,
Decisão, Alternativas e Consequências. Uma decisão mudada ganha um ADR novo que
substitui o anterior; o antigo fica, com o status "Substituído por NNNN".

| Nº | Decisão | Status |
| --- | --- | --- |
| [0001](0001-restricoes-arquiteturais.md) | Restrições arquiteturais definitivas | Parcialmente substituído pelo 0027 |
| [0002](0002-dois-fluxos-independentes.md) | Fluxo principal sem IA; fluxo com IA opcional | Aceito |
| [0003](0003-evidencias-e-persistencia.md) | Evidências só acrescentadas; persistência isolada | Aceito |
| [0004](0004-ids-permanentes-das-questoes.md) | IDs permanentes, versão e hash das questões | Aceito |
| [0005](0005-fsrs-com-ts-fsrs-local.md) | FSRS pela ts-fsrs 6.0.1 copiada no repositório | Aceito |
| [0006](0006-migracao-v1-v2.md) | Migração do progresso v1 para v2 | Aceito |
| [0007](0007-nota-fsrs-a-partir-das-respostas.md) | Da resposta para a nota FSRS | Aceito, a avaliar com dados |
| [0008](0008-ia-externa-nao-altera-fsrs.md) | Avaliação de IA externa não altera o FSRS | Aceito (vale a partir da F3) |
| [0009](0009-persistencia-localstorage-com-revisao.md) | localStorage com revisão, autor e conflito entre abas | Substituído pelo 0010 |
| [0010](0010-persistencia-indexeddb-transacional.md) | Progresso no IndexedDB, transações e controle de concorrência | Aceito |
| [0011](0011-gerador-adaptativo-de-prompts.md) | Gerador adaptativo de prompts (F2) | Aceito |
| [0012](0012-avaliacoes-externas-de-ia.md) | Avaliações de sessões externas de IA (F3) | Aceito · [segunda auditoria local](../f3-auditoria-2-antes-e-depois.md) |
| [0013](0013-painel-de-aprendizagem.md) | Painel de aprendizagem (F4) | Aceito |
| [0014](0014-mapa-de-habilidades.md) | Mapa de habilidades e categorias de erro (F4) | Aceito |
| [0015](0015-duracoes-e-tempo-ativo.md) | Duração dos vídeos e tempo de estudo ativo | Publicado |
| [0016](0016-preferencias-de-estudo.md) | Preferências de estudo e disponibilidade semanal | Publicado |
| [0017](0017-planejamento-adaptativo.md) | Motor de planejamento adaptativo | Publicado |
| [0018](0018-agenda-diaria.md) | Agenda diária e calendário | Publicado |
| [0019](0019-replanejamento.md) | Replanejamento e previsão de conclusão | Publicado |
| [0020](0020-avaliacao-estruturada-v2.md) | Avaliações estruturadas de IA v2 | Implementado localmente |
| [0021](0021-treino-direcionado.md) | Treinamento direcionado por dificuldades | Proposto · parte coberta pelo 0033 |
| [0022](0022-correcao-contextual.md) | Correção contextual de frases | Publicado |
| [0023](0023-pwa-instalavel.md) | Instalação como aplicativo web | Proposto |
| [0024](0024-offline-e-atualizacoes.md) | Uso offline e atualização segura | Proposto |
| [0025](0025-experiencia-mobile.md) | Navegação no celular | Implementado localmente (barra inferior) |
| [0026](0026-lembretes-de-estudo.md) | Lembretes de estudo e revisão | Proposto |
| [0027](0027-sincronizacao-workers-d1.md) | Sincronização opcional entre dispositivos com Cloudflare Workers e D1 | Adiado pela ADR 0051 |
| [0028](0028-motor-local-correcao.md) | Motor local de correção de frases | Publicado |
| [0029](0029-passeio-pelo-palacio.md) | Passeio pelo Palácio: recuperação livre pelas âncoras | Implementado localmente |
| [0030](0030-ditado-com-trechos-do-video.md) | Ditado com trechos curtos dos vídeos das aulas | Implementado localmente |
| [0031](0031-frases-do-aluno-na-revisao.md) | Frases do aluno voltam na revisão | Implementado localmente (só lacuna) |
| [0032](0032-palacio-vivo.md) | Palácio vivo: o cômodo mostra a memória | Implementado localmente |
| [0033](0033-treino-dos-erros-e-sequencia.md) | Treino dos erros e sequência que conta revisão | Implementado localmente |
| [0034](0034-palavras-e-legenda-interativa.md) | Palavras da legenda e repetição de frase | Implementado localmente |
| [0035](0035-nivelamento.md) | Por onde começar | Implementado localmente |
| [0036](0036-horas-de-escuta.md) | Horas de inglês ouvido | Implementado localmente |
| [0037](0037-player-dentro-das-regras.md) | Player do YouTube sem nada por cima | Implementado localmente |
| [0038](0038-sombra.md) | Sombra: repetir com o professor | Implementado localmente |
| [0039](0039-area-falar.md) | Área Falar: conversas, frases de memória, sons e um minuto | Implementado localmente |
| [0040](0040-versao-dos-arquivos.md) | Versão no endereço dos arquivos | Implementado localmente |
| [0041](0041-estudar-agora.md) | Estudar agora: a sessão guiada | Implementado localmente |
| [0042](0042-perguntas-durante-o-video.md) | Perguntas durante o vídeo em todas as aulas | Implementado localmente |
| [0043](0043-o-comodo-como-pagina.md) | O cômodo como página: cor por ambiente e móvel a lápis | Implementado localmente |
| [0044](0044-plano-no-estudar-agora.md) | O plano dentro do Estudar agora | Implementado localmente |
| [0045](0045-conversa-com-ia-no-plano.md) | A conversa com IA dentro do plano | Implementado localmente |
| [0046](0046-fala-conectada.md) | Fala conectada no meio do curso | Implementado localmente |
| [0047](0047-videos-trocados-na-planilha.md) | Vídeos trocados na planilha | Implementado localmente |
| [0048](0048-prompt-de-fala-conectada.md) | Prompt de fala conectada, uma lição por vez | Implementado localmente |
| [0049](0049-legenda-na-fala-conectada.md) | Legenda clicável na Fala conectada | Implementado localmente |
| [0050](0050-legenda-pela-metade-no-video.md) | Legenda com metade dentro do vídeo | Proposto |
| [0051](0051-custo-zero.md) | Operação gratuita no GitHub Pages | Aceito |
| [0052](0052-evolucao-do-estudo.md) | Ordem das entregas de estudo | Aceito |
| [0053](0053-acervo.md) | Busca local, favoritos e recentes | Validado na CI em c9e733f |
| [0054](0054-voz-escuta.md) | Voz na aula e compreensão oral | Publicado |
| [0055](0055-recuperacao.md) | Recuperação em dias diferentes | Publicado |
| [0056](0056-retomar-avaliacao.md) | Treinar erros de uma avaliação externa | Publicado |
| [0057](0057-estilos-ia.md) | Estilos de conversa e palavras salvas | Publicado |
| [0058](0058-diagnostico-plano.md) | Recomendações explicáveis no plano | Publicado |
| [0059](0059-diario.md) | Diário e reescrita | Publicado |
| [0060](0060-evolucao-mensal.md) | Evolução mensal por atividade | Publicado |
| [0061](0061-desafio-mensal.md) | Desafio mensal personalizado | Publicado |
| [0062](0062-revisao-pedagogica.md) | Revisão pedagógica dos exercícios | Publicado |
| [0063](0063-temas.md) | Temas das 264 aulas | Publicado |
| [0064](0064-variacoes.md) | Recuperação nas 265 lacunas | Publicado |
| [0065](0065-escuta.md) | Compreensão oral nos 40 diálogos | Publicado |
| [0066](0066-desafio.md) | Desafio mensal até a aula 30 | Publicado |
| [0067](0067-pendencias.md) | Erros pendentes em aulas do mesmo tema | Publicado |
| [0068](0068-interacao.md) | Acessibilidade do desafio e do mapa | Publicado |
| [0069](0069-inicio.md) | Retomada e atalhos pessoais | Publicado |
| [0070](0070-pratica.md) | Prática por situação e intenção | Publicado |
| [0071](0071-caderno.md) | Caderno pessoal | Publicado |
| [0072](0072-semanal.md) | Professor semanal opcional | Publicado |
| [0073](0073-busca-global.md) | Busca global no cabeçalho | Implementado localmente |
| [0074](0074-minutos.md) | Duração comum para revisão | Implementado localmente |
| [0075](0075-professor-local.md) | Professor adaptativo local | Implementado localmente |
| [0076](0076-reserva-semanal.md) | Reserva opcional do Professor semanal | Implementado localmente |
| [0077](0077-motivos.md) | Justificativa e escolha do reforço | Implementado localmente |
| [0078](0078-desafio-curso.md) | Desafio mensal nas 264 aulas | Proposto · fase 2 |
| [0079](0079-simulados.md) | Simulados curtos de compreensão e produção | Proposto · fase 2 |
| [0080](0080-gravacoes.md) | Comparação da mesma fala | Proposto · fase 2 |
| [0081](0081-biblioteca.md) | Biblioteca de gramática e vocabulário | Proposto · fase 2 |
| [0082](0082-historias.md) | Histórias com decisões e personagens recorrentes | Proposto · fase 3 |
| [0083](0083-imersao.md) | Imersão progressiva | Proposto · fase 3 |
| [0084](0084-podcast.md) | Escuta avançada em episódios curtos | Proposto · fase 3 |

[Comparação com o Palácio do Espanhol](../comparacao-espanhol.md)

Os ADRs 0003, 0004, 0006 e 0007 foram revistos depois da primeira auditoria independente de F0/F1,
e os ADRs 0003, 0004 e 0007 de novo depois da segunda (que também levou ao 0010);
os ADRs 0003 e 0010 foram revistos outra vez depois da terceira;
cada trecho revisto diz qual achado o motivou.
