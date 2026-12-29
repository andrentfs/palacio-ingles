# 0027 — Sincronização opcional entre dispositivos com Cloudflare Workers e D1

**Status** — Escolha de arquitetura aceita em 12/12/2026 pelo mantenedor. Implementação adiada pela [ADR 0051](0051-custo-zero.md). Substitui parcialmente os itens 2, 3 e 7 da [ADR 0001](0001-restricoes-arquiteturais.md) apenas para a sincronização voluntária.

## Contexto

Um aluno pode começar uma aula no computador e continuar pelo celular. Instalar o aplicativo como PWA não transfere o IndexedDB entre dispositivos. A [ADR 0010](0010-persistencia-indexeddb-transacional.md) protege gravações concorrentes no mesmo navegador. Precisamos preservar essa proteção quando dois aparelhos estudarem offline.

## Decisão

Manter o site estático no GitHub Pages e o IndexedDB como fonte de trabalho de cada aparelho. Adicionar uma API HTTPS em **Cloudflare Workers** com um banco **D1** acessível pelo Worker por meio de um binding. A única exceção às restrições anteriores é hospedar essa API e processar e persistir os dados autorizados para sincronização. Continuam valendo o custo zero, o uso sem conta, a exportação manual e a ausência de integração direta com APIs de IA.

A sincronização começa desligada. Sem adesão, o aplicativo não consulta o Worker nem envia progresso. O mesmo fluxo atende navegador e PWA. O aluno pode estudar sem rede, sem instalar o aplicativo e sem depender do serviço para abrir o progresso local.

### Dados e consentimento

- Antes de ativar, mostrar a conta, os dados incluídos e o efeito da primeira sincronização. Se já existir progresso dos dois lados, oferecer comparação e preservar cópias antes de qualquer substituição.
- Incluir andamento das aulas e vídeos, respostas e frases salvas, eventos, cartões e histórico FSRS, rotina e tempos de estudo. Calcular agenda e indicadores localmente. Preservar a coerência entre evidências, cartões e histórico conforme as ADRs 0003, 0007 e 0010.
- Avaliações importadas podem conter texto pessoal. Exigir autorização separada para incluí-las. Sem autorização, preservar a coleção local ao aplicar uma versão remota. A [ADR 0008](0008-ia-externa-nao-altera-fsrs.md) continua valendo.
- Excluir gravações de voz, credenciais, área de transferência, rascunhos de prompts, quarentena e cópias locais de recuperação. Montar a carga por lista explícita de campos permitidos.
- Distinguir desconectar o aparelho, apagar apenas a cópia local e excluir dados remotos. A exclusão remota revoga sessões e invalida a geração da sincronização para impedir que uma fila antiga recrie os dados. Explicar que dispositivos offline ainda podem ter cópias locais.

### Protocolo inicial proposto

1. Gravar progresso e marca de alteração pendente na mesma transação local. Agrupar alterações frequentes. Tentar sincronizar ao abrir, ao voltar à aba, ao recuperar conexão e por comando manual. Exibir última confirmação, pendência, falha ou conflito.
2. O Worker autentica cada requisição e determina a conta pela sessão verificada. Manter a revisão remota separada da revisão local. Usar identificador de operação único por dispositivo e geração. Repetir uma operação confirmada devolve o mesmo resultado, inclusive após perda da resposta.
3. No D1, manter um registro por conta com geração e revisão corrente, versões de progresso em partes indexadas por conta e versão, e recibos de operações. Preparar as partes sem expô-las como versão atual. Conferir integridade e completude antes de publicar. Condicionar a troca da versão e o recibo à mesma revisão de base, de forma atômica. Remover partes abandonadas e versões expiradas conforme política de retenção.
4. Se só o outro dispositivo mudou, validar versão, formato e vínculos antes de aplicar a atualização em transação local com backup. Conferir novamente a revisão local dentro da transação. Uma resposta atrasada não pode apagar progresso novo ou limpar pendências posteriores.
5. Se ambos mudaram desde a base comum, interromper a substituição automática. Preservar as duas versões e permitir comparar, exportar e escolher qual continuar. Um conflito de revisão retorna HTTP 409. Descartar uma versão exige confirmação. Evitar a regra de última gravação por horário e a união cega de eventos com IDs locais ou de históricos FSRS divergentes.

### Segurança e operação

Validar a sessão no Worker, isolar consultas por conta, usar parâmetros vinculados e limitar tamanho, frequência e origem das requisições. Manter segredos fora do cliente e do repositório. Não registrar tokens, frases ou progresso em logs. Excluir a API do cache da PWA e responder com `Cache-Control: no-store`. Definir provedor de identidade, revogação, retenção, restauração e prazo de exclusão de backups antes de habilitar o serviço.

Operar apenas dentro da modalidade gratuita. A referência de 12/12/2026 é de [100 mil requisições diárias no Workers](https://developers.cloudflare.com/workers/platform/limits/), [5 milhões de linhas lidas e 100 mil escritas por dia no D1](https://developers.cloudflare.com/d1/platform/pricing/), [500 MB por banco gratuito e 2 MB por linha](https://developers.cloudflare.com/d1/platform/limits/). São limites da plataforma, compartilhados entre usuários. Medir uso, limitar versões e dimensionar as partes com margem. Revalidar as cotas antes da publicação. Se o serviço atingir um limite, manter o estudo local, indicar pendência e espaçar as tentativas, sem contratar um plano pago automaticamente.

## Alternativas descartadas

A transferência manual por JSON continua disponível, mas exige intervenção a cada troca de aparelho. Google Drive exigiria gerenciar arquivos e conflitos por usuário. Supabase também atenderia ao armazenamento remoto. O mantenedor escolheu concentrar API e banco na Cloudflare.

## Consequências e validação

A opção acrescenta responsabilidade sobre autenticação, privacidade, migrações e operação. Não há garantia de sincronização em segundo plano com o aplicativo fechado. A primeira versão prioriza evitar perda silenciosa e pode exigir resolução manual de conflitos.

Antes de liberar, testar com dois dispositivos e contas distintas. Cobrir retomada de aula e plano, isolamento entre contas, ausência de tráfego sem adesão, funcionamento offline, gravações simultâneas, repetição após timeout, versão incompleta, dados inválidos, exclusão com aparelho desconectado, esgotamento de cota e restauração por JSON. Verificar que nenhuma operação remota altera notas FSRS por inferência ou duplica eventos.
