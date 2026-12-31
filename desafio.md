# Catraca: do brief ao produto em modo agente

Desafio referente ao módulo **Desenvolvimento em modo agente**.

A Catraca vende ingressos para eventos pequenos: shows em bar, workshops, meetups. A fundadora descreveu o produto em uma página e o time decidiu construir o MVP em modo agente. A primeira tentativa foi rápida e enganosa. Cada feature saiu redonda na própria sessão: a compra funcionava, o check-in funcionava, o cancelamento funcionava. Juntas, não. Evento cancelado continuava deixando gente entrar, o painel somava estorno como receita e, num pico de vendas, um show de 100 lugares vendeu 112 ingressos. Cada agente jurava que a sua parte estava pronta, e estava, sozinha.

O código da primeira tentativa foi descartado. Você começa do zero, só com o brief, e entrega o MVP construído por agentes, com especificações que se conectam e com cada feature aprovada por um avaliador que não foi quem a implementou. A tensão do desafio está toda aí: features que funcionam sozinhas e quebram quando se encontram, e agentes que dão o próprio trabalho como pronto.

## Objetivo

Entregar, em um repositório público no GitHub:

- o produto Catraca funcionando conforme o brief e subindo com um único comando;
- o PRD, com features, dependências, waves e critérios de aceite, inclusive os que atravessam features;
- spec, plano e contrato de cada feature;
- os relatórios de avaliação de cada feature, produzidos por um agente separado do implementador;
- o arquivo de estado do projeto;
- o harness mínimo: comandos de subir, derrubar e rodar os gates, seed e AGENTS.md;
- pelo menos uma wave entregue em paralelo, integrada por PRs;
- um README que diz como rodar e onde está cada artefato.

Esforço de referência: de 8 a 12 horas, somando o tempo dos agentes e o seu.

## Comportamento esperado: o brief

Esta seção é o brief da fundadora. Tudo que o avaliador testa no produto está aqui; o resto (stack, telas fora do que as regras fixam, divisão em features e modelagem) é decisão sua. As regras têm identificador, de R01 a R13, para que o seu PRD e os seus contratos possam rastreá-las.

### Quem usa

- **Visitante**: sem login, vê a vitrine de eventos.
- **Participante**: cria a própria conta (nome, e-mail e senha), entra, sai, compra ingressos e vê os próprios ingressos.
- **Organizador**: não se cadastra pelo produto; as contas de organizador vêm da seed. Cria e opera os próprios eventos.
- **Parceiro**: sistema externo que vende ingressos pela API de parceiros, autenticado por uma chave.

### Status do ingresso

Na interface aparece o rótulo; na API, o valor. Para cada status, o rótulo, o valor na API e quando ele se aplica:

| Rótulo | Valor na API | Quando se aplica |
| --- | --- | --- |
| pendente | `pending` | compra criada, aguardando a resposta do gateway |
| confirmado | `confirmed` | o gateway aprovou |
| recusado | `declined` | o gateway recusou |
| cancelado | `cancelled` | estava pendente quando o evento foi cancelado |
| estornado | `refunded` | estava confirmado quando o evento foi cancelado |

Ter passado pelo check-in não é um status: é uma informação à parte (na API, o campo `checkedIn`).

### Regras

#### Eventos

- **R01.** Um evento tem nome, data e hora de início, local, lotação (inteiro, mínimo 1) e preço (em reais, maior que zero). A data de início precisa estar no futuro, ao criar e ao editar.
- **R02.** Todo evento nasce como rascunho. Só evento publicado e não cancelado aparece na vitrine e na listagem da API de parceiros e aceita compras.
- **R03.** A lotação nunca pode ficar menor que as vagas ocupadas (R05). Mudança de preço vale só para as compras feitas depois dela.
- **R04.** Cada evento tem uma página de gestão com endereço (URL) próprio, onde o organizador edita, publica, cancela, faz o check-in e vê o painel.

#### Vagas e compra

- **R05.** Vagas ocupadas são os ingressos pendentes mais os confirmados. Vagas disponíveis são a lotação menos as vagas ocupadas; em evento cancelado, são zero.
- **R06.** Cada compra é de um ingresso, feita pelo participante na vitrine ou pelo parceiro na API. A compra nasce pendente, já ocupa vaga e é respondida sem esperar o gateway.
- **R07.** Sem vaga disponível, a compra é recusada: a vitrine exibe `Ingressos esgotados` (no lugar da compra ou como resposta à tentativa) e a API responde `sold_out`. As vagas ocupadas nunca passam da lotação, nem com compras simultâneas.
- **R08.** Quando o gateway aprova, o ingresso fica confirmado. Quando recusa, fica recusado e a vaga é liberada.
- **R09.** Cada ingresso tem um código único, usado no check-in. Em "Meus ingressos", o participante vê o evento, o status e o código de cada ingresso que comprou.

#### Check-in

- **R10.** Na página de gestão do evento, o organizador informa o código de um ingresso. A primeira situação verdadeira da lista abaixo, seguindo a ordem, define a mensagem exibida. Em evento cancelado, a mensagem `Evento cancelado` pode aparecer no lugar do campo de check-in; se o campo continuar disponível, vale a lista.
  1. O código não existe ou é de outro evento: `Ingresso inválido para este evento`
  2. O evento está cancelado: `Evento cancelado`
  3. O ingresso não está confirmado: `Ingresso não confirmado`
  4. O ingresso já passou pelo check-in: `Ingresso já utilizado`
  5. Nenhuma das anteriores: `Entrada liberada`

#### Cancelamento

- **R11.** O organizador pode cancelar um evento publicado, e o cancelamento é irreversível: o evento sai da vitrine e da API, não vende mais e não pode ser editado nem republicado. Em até 10 segundos, os ingressos confirmados passam a estornados e os pendentes a cancelados. Resposta do gateway que chegue depois não muda o status de nenhum deles.

#### Painel

- **R12.** A página de gestão mostra o painel do evento, contando as vendas da vitrine e da API com as definições abaixo.
  - **Confirmados**: ingressos confirmados, inclusive os que já passaram pelo check-in
  - **Pendentes**: ingressos pendentes
  - **Check-ins**: ingressos confirmados que já passaram pelo check-in
  - **Vagas disponíveis**: conforme R05
  - **Receita**: soma do valor pago pelos ingressos confirmados, com o preço vigente no momento de cada compra
  - **Estornados**: ingressos estornados

#### Acesso

- **R13.** Na área de organizador, cada organizador só vê e opera os próprios eventos, inclusive quando acessa diretamente o endereço da página de gestão de um evento de outro organizador. Participante e visitante não acessam a área de organizador.

> Uma observação sobre R07: garantir a lotação sob compras simultâneas não é abordado no módulo. Pesquisar como garantir essa regra, e como provar que ela vale, faz parte do desafio.

### Gateway de pagamento simulado

O pagamento passa por um gateway externo. No modo padrão do produto, que é o que o avaliador usa, o gateway é simulado e responde conforme o final do número do cartão:

| Final do cartão | Resultado | Tempo de resposta |
| --- | --- | --- |
| `0001` | aprovado | entre 2 e 5 segundos |
| `0002` | recusado | entre 2 e 5 segundos |
| `0003` | aprovado | entre 30 e 40 segundos |
| `0004` | recusado | entre 30 e 40 segundos |
| Qualquer outro final | recusado | entre 2 e 5 segundos |

O número do cartão tem 16 dígitos (ex.: `4000000000000001`); fora disso, a compra é rejeitada antes de criar o ingresso.

### API de parceiros (contrato fixo)

A API de parceiros tem contrato fixo porque o avaliador conversa com ela pela linha de comando. Toda rota exige o cabeçalho `X-Api-Key` com a chave de parceiro documentada no README; sem ele, ou com chave inválida, a resposta é `401` com `{"error":"unauthorized"}`. Os IDs são strings, no formato que você escolher.

#### Eventos à venda

Eventos à venda (publicados e não cancelados), com `availableSeats` igual às vagas disponíveis de R05:

```http
GET /api/partner/events
```

`200`

```json
[
  {
    "id": "evt_8f2k",
    "name": "Jazz no Porão",
    "startsAt": "2026-12-05T21:00:00-03:00",
    "priceCents": 10000,
    "availableSeats": 2
  }
]
```

#### Compra de um ingresso

```http
POST /api/partner/events/{eventId}/purchases
Content-Type: application/json

{ "buyerEmail": "ana@example.com", "cardNumber": "4000000000000001" }
```

`202`

```json
{ "ticketId": "tkt_51xq", "code": "K7Q2M9XA", "status": "pending" }
```

Depois da chave, os erros da compra são verificados nesta ordem:

1. corpo inválido (campo faltando, e-mail mal formado ou cartão sem 16 dígitos) responde `422` com `{"error":"invalid_request"}`;
2. evento inexistente, em rascunho ou cancelado responde `404` com `{"error":"event_not_available"}`;
3. falta de vaga responde `409` com `{"error":"sold_out"}`.

#### Consulta de um ingresso

Consulta de um ingresso, de qualquer canal de venda:

```http
GET /api/partner/tickets/{ticketId}
```

`200`

```json
{ "ticketId": "tkt_51xq", "code": "K7Q2M9XA", "eventId": "evt_8f2k", "status": "confirmed", "checkedIn": false }
```

Ingresso inexistente responde `404` com `{"error":"ticket_not_found"}`. Compras pela API não ficam vinculadas a contas de participante, mas valem para lotação, painel, check-in e cancelamento exatamente como as da vitrine.

## Requisitos

O brief diz o que o produto faz. Os requisitos dizem como ele precisa chegar lá.

### 1. Um PRD que conecta as features

*Conceitos do curso: SDD - Fundamentos (PRD Writer, Consumes/Provides, grafo de dependências e waves) e Desenvolvimento paralelo com SDD (integração entre features e a regra de ouro do handoff).*

O brief vira um PRD. A divisão em features é sua; ao final, o PRD precisa:

- ter pelo menos 5 features, cada uma com um ID;
- declarar o que cada feature provê e o que consome das outras;
- trazer o grafo de dependências e as waves, com pelo menos uma wave de duas ou mais features;
- ter critérios de aceite por feature e, para cada dependência do grafo, pelo menos um critério cross-feature que comprove que o que uma feature provê chega e funciona na que consome;
- citar cada regra, de R01 a R13, em pelo menos um critério;
- ter uma seção de fora de escopo.

### 2. Spec, plano e contrato por feature

*Conceitos do curso: SDD - Fundamentos (Spec Writer) e Desenvolvendo projeto prático (o contrato como acordo entre implementador e avaliador).*

Cada feature tem uma spec com as decisões técnicas, um plano em etapas e um contrato. O contrato é o que o avaliador vai exercitar: os pré-requisitos de ambiente, itens verificáveis por comando ou efeito observável e um mapeamento que liga cada critério da feature no PRD a pelo menos um item. Cada critério cross-feature fica coberto no contrato de pelo menos uma das features envolvidas. O formato é livre; o do curso serve.

### 3. Harness mínimo

*Conceitos do curso: Introdução a Harness Engineering, Projeto prático (AGENTS.md, gates e scripts de ambiente) e Pós implementação (seed e subida do ambiente).*

Agentes, avaliador e corretor precisam de um ambiente que não dependa de ninguém. Ao final:

- um comando sobe tudo a partir de um clone limpo, com a seed carregada, sem nenhum outro passo;
- um comando derruba tudo que a subida iniciou;
- um comando roda os gates do projeto, testes automatizados incluídos, e passa na `main`;
- a seed cria dois organizadores e um participante e pode rodar de novo sem erro; credenciais e chave de parceiro ficam no README;
- o modo padrão usa o gateway simulado, sem nenhuma chave real;
- um `AGENTS.md` na raiz é a porta de entrada dos agentes, com esses comandos, as regras do projeto e o mapa dos artefatos; se a sua ferramenta lê outro arquivo (ex.: `CLAUDE.md`), ele aponta para o `AGENTS.md`.

### 4. Entrega em waves, com uma em paralelo

*Conceitos do curso: Desenvolvimento paralelo com SDD (worktrees e conflitos) e Paralelização e tmux.*

As features são implementadas por agentes, na ordem das waves do PRD. Pelo menos uma wave de duas ou mais features é implementada em paralelo: cada feature na sua branch (em worktree ou equivalente), ao mesmo tempo, integradas à `main` por PRs. A prova é a lista de commits dos PRs no GitHub, que continua lá mesmo com squash e com a branch apagada: o primeiro commit de cada PR da wave é anterior ao último commit dos outros. Conflito de merge faz parte do jogo.

### 5. Avaliação independente

*Conceitos do curso: Introdução a Harness Engineering (self-evaluation bias), Desenvolvendo projeto prático (evaluator) e Pós implementação (o ciclo de implementar, avaliar e corrigir).*

Quem implementou não avalia. Cada feature é avaliada contra o seu contrato por um agente com contexto separado do implementador (outra sessão ou um subagente novo, de contexto vazio), e cada avaliação gera um relatório novo, que não é alterado depois de commitado. O relatório registra a data, o commit avaliado, a ferramenta e o modelo usados e o veredito de cada item do contrato, com evidência (saída de comando, resposta HTTP, screenshot). Item reprovado volta para correção e para uma nova avaliação, até o relatório mais recente da feature aprovar tudo. O relatório atesta a feature no commit avaliado, na branch ou na `main`; se uma feature posterior mudar o comportamento de outra, quem pega a regressão é o [Fluxo do avaliador](#fluxo-do-avaliador), rodado na `main` ao final.

### 6. Estado do projeto

*Conceitos do curso: Desenvolvendo projeto prático (o arquivo de tracking) e Princípios de Harness Engineering (artefatos e estado).*

Um arquivo de estado (formato livre, ex.: JSON) diz, para cada feature, o status e o caminho do relatório de avaliação mais recente. Ele é a memória do projeto entre sessões e precisa bater com a realidade na entrega.

## Tecnologias e restrições

- **Agente de código**: Claude Code, Codex, Gemini CLI ou Cursor (pode combinar).
- **Git e GitHub**, com PRs.
- **Docker**.
- A stack do produto é livre, com uma restrição: a máquina do avaliador tem só Linux ou macOS, Docker, Git e Node.js LTS, então qualquer runtime além do Node roda em container. No Windows, desenvolva no WSL.

## Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual: nenhum critério avalia design.
- Cadastro de organizador pelo produto.
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso pelo participante.
- Atualização em tempo real: recarregar a página para ver o status novo basta.
- Fuso horário: use o que preferir; o fluxo só usa datas com pelo menos um dia de folga.

## Critérios de aceite

Todos são obrigatórios. O [Fluxo do avaliador](#fluxo-do-avaliador), logo depois, mostra como cada um é verificado.

### Ambiente e harness

- Em um clone limpo, o comando de subida do README deixa o produto acessível, com a seed carregada, sem nenhum outro passo.
- Depois de derrubar, subir de novo funciona sem erro, inclusive na seed.
- O comando de derrubar encerra tudo que a subida iniciou: nenhuma porta do produto responde e nenhum container do projeto continua rodando.
- O comando de gates passa na `main` e roda testes automatizados.
- O produto sobe e vende no modo simulado sem nenhuma chave de pagamento.
- O `AGENTS.md` da raiz tem os comandos de subir, derrubar e gates e o mapa dos artefatos; o arquivo específico da ferramenta, se houver, aponta para ele.

### Produto

- Rascunho fica fora da vitrine e da listagem da API; publicado aparece (R02).
- Data de início no passado é rejeitada (R01).
- Reduzir a lotação abaixo das vagas ocupadas é rejeitado, e aumentar é aceito (R03).
- A compra pela vitrine nasce pendente, fica confirmada em até 5 segundos com o cartão final 0001 e aparece em "Meus ingressos" com evento, status e código (R06, R08, R09).
- Compra pendente ocupa vaga até a resposta do gateway, e a recusa libera a vaga (R05, R06, R08).
- Sem vaga, a vitrine exibe `Ingressos esgotados` e a API responde `409` com `sold_out` (R07).
- Em duas rodadas, cada uma em um evento novo com lotação 5, 30 compras simultâneas pela API resultam em exatamente 5 respostas `202` e 25 respostas `409` (R07).
- A receita usa o preço vigente em cada compra (R03, R12).
- O check-in exibe a mensagem exata de cada situação da lista de R10.
- O evento cancelado sai da vitrine e da API, recusa compras pela API (`404` com `event_not_available`) e não pode ser editado (R11).
- Após o cancelamento, confirmados ficam estornados e pendentes ficam cancelados em até 10 segundos, e continuam assim depois que o gateway responde (R11).
- Cada número do painel conferido no Fluxo do avaliador bate com o estado dos ingressos (R12).
- Na área de organizador, um organizador não vê dados de evento de outro, nem pela lista nem pelo endereço direto, e participante e visitante não acessam essa área (R13).

### API de parceiros

- As três rotas seguem o contrato fixo: campos, status HTTP e códigos de erro.
- Sem chave ou com chave inválida, as três rotas respondem `401` com `unauthorized`.
- Compras pela API contam na lotação, no painel, no check-in e no cancelamento como as da vitrine.

### Especificação

- O PRD tem pelo menos 5 features com ID, o que cada uma provê e consome, grafo de dependências, waves (uma delas com duas ou mais features) e seção de fora de escopo.
- Cada dependência do grafo tem pelo menos um critério cross-feature no PRD.
- Cada regra, de R01 a R13, é citada em pelo menos um critério do PRD.
- Cada feature tem spec, plano e contrato, e o contrato mapeia cada critério da feature a pelo menos um item verificável.
- Cada critério cross-feature do PRD aparece no mapeamento de pelo menos um contrato.

### Avaliação e estado

- Cada feature tem pelo menos um relatório de avaliação com data, commit avaliado, ferramenta e modelo e veredito por item com evidência.
- O relatório mais recente de cada feature aprova todos os itens do contrato.
- Nenhum relatório foi alterado depois do commit que o criou.
- O arquivo de estado lista todas as features como concluídas, com o caminho do relatório mais recente, e todos os caminhos existem.

### Paralelismo e entrega

- Uma wave de duas ou mais features foi implementada em branches separadas ao mesmo tempo: os PRs estão mergeados e listados no README, e o primeiro commit de cada PR é anterior ao último commit dos outros.
- O README tem todas as seções descritas em [Entregável](#entregável).

## Fluxo do avaliador

O fluxo é público. Nele, `$WEB` e `$API` são os endereços do produto e da API de parceiros informados no README, e `$KEY` é a chave de parceiro. As contas do organizador A, do organizador B e do participante vêm da seed.

**1.** Clone o repositório em uma pasta vazia e rode o comando de subida do README. O produto fica acessível em `$WEB`, com a seed carregada, sem nenhum outro passo.

**2.** Como organizador A, crie o evento E1 (lotação 2, R$ 100,00, data no mês seguinte) sem publicar. Deslogado, a vitrine não mostra E1, e a listagem da API também não:

```bash
curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events"
```

**3.** Ainda como A, tente criar um evento com a data de ontem: a criação é rejeitada.

**4.** Publique E1. Ele aparece na vitrine e na listagem da API com `availableSeats` 2 e `priceCents` 10000. Guarde o `id` em `$E1`.

**5.** Crie uma conta de participante nova pela interface e, com ela, compre E1 na vitrine com o cartão `4000000000000001`. Em "Meus ingressos" o ingresso aparece pendente e, em até 5 segundos (recarregando a página), confirmado. Anote o código como C1.

**6.** Compre E1 pela API com o cartão `4000000000000004`:

```bash
curl -s -X POST "$API/api/partner/events/$E1/purchases" \
  -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
  -d '{"buyerEmail":"t2@example.com","cardNumber":"4000000000000004"}'
```

A resposta é `202` com `pending`; guarde o `ticketId` em `$T2` e anote o `code` como C2. A listagem passa a mostrar E1 com `availableSeats` 0.

**7.** Antes de completar 30 segundos do passo 6, uma compra de E1 pela API com o cartão `4000000000000001` responde `409` com `sold_out`, e a vitrine exibe `Ingressos esgotados` para o participante do passo 5.

**8.** Passados 45 segundos do passo 6, `$T2` está `declined` e E1 volta a ter `availableSeats` 1:

```bash
curl -s -H "X-Api-Key: $KEY" "$API/api/partner/tickets/$T2"
```

Compre E1 pela API com o cartão `4000000000000001` (T3). Em até 5 segundos, T3 está `confirmed`.

**9.** Como A, tente reduzir a lotação de E1 para 1: é rejeitado. Mude o preço para R$ 150,00 e a lotação para 3: é aceito. Compre E1 pela API com o cartão `4000000000000001` (T4) e espere a confirmação. O painel de E1 mostra Confirmados 3, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 350,00 e Estornados 0.

**10.** No check-in de E1: C1 resulta em `Entrada liberada`; C1 de novo, em `Ingresso já utilizado`; C2, em `Ingresso não confirmado`; `ZZZZZZZZ`, em `Ingresso inválido para este evento`. O painel passa a mostrar Check-ins 1. Copie o endereço da página de gestão de E1.

**11.** Como organizador B, a lista de eventos da área de organizador não mostra E1, e abrir o endereço copiado não exibe nenhum dado de E1 (nome, números ou ingressos; o id no próprio endereço não conta). Ainda como B, crie e publique o evento E2 (lotação 1, R$ 20,00), pegue o `id` dele na listagem da API e compre-o pela API com o cartão `4000000000000001`, anotando o código como C3. Como o participante da seed, e depois deslogado, o endereço copiado também não exibe dados de E1. De volta como A, C3 no check-in de E1 resulta em `Ingresso inválido para este evento`.

**12.** Como A, crie e publique o evento E3 (lotação 5, R$ 50,00), guarde o `id` em `$E3`, deixe a página de gestão de E3 aberta e compre-o pela API com o cartão `4000000000000003` (`$T5`) e, logo depois, com o cartão `4000000000000001` (`$T6`, código C6). Espere T6 ficar `confirmed` e, antes de completar 30 segundos da compra de T5, cancele E3.

**13.** E3 sai da vitrine e da listagem da API, e uma compra de E3 pela API responde `404` com `event_not_available`. Em até 10 segundos, T6 está `refunded` e T5 está `cancelled`. A página de gestão de E3 não permite editar o evento.

**14.** Passados 45 segundos da compra de T5, T5 continua `cancelled`. No check-in de E3, C6 resulta em `Evento cancelado` (ou a mensagem aparece no lugar do campo). O painel de E3 mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00 e Estornados 1.

**15.** Como A, crie e publique o evento E4 (lotação 5, R$ 10,00), guarde o `id` em `$E4` e dispare 30 compras simultâneas:

```bash
seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
  -X POST "$API/api/partner/events/$E4/purchases" \
  -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
  -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c
```

A saída mostra exatamente 5 respostas `202` e 25 `409`. Em até 10 segundos, o painel de E4 mostra Confirmados 5 e Vagas disponíveis 0. Repita com um evento novo, E5, com o mesmo resultado.

**16.** Nas três rotas da API, sem o cabeçalho e com uma chave errada, a resposta é `401` com `unauthorized`. Uma compra com `"cardNumber":"123"` responde `422` com `invalid_request`, e a consulta de um `ticketId` inexistente responde `404` com `ticket_not_found`.

**17.** Rode o comando de gates: passa. Rode o de derrubar: nenhuma porta que a subida abriu responde, e nenhum container do projeto continua rodando (`docker ps`). Suba de novo: sobe sem erro, e as credenciais da seed continuam funcionando.

**18.** Pelo mapa do README, confira o PRD, a spec, o plano e o contrato de cada feature, os relatórios, o arquivo de estado, o `AGENTS.md` e os PRs da wave paralela contra os critérios de Especificação, Avaliação e estado e Paralelismo e entrega. Um relatório que nunca foi alterado aparece em um único commit:

```bash
git log --format="%h %ad" --date=iso -- caminho/do/relatorio.md
```

As regras do brief só valem se valerem quando as features se encontram. Se qualquer verificação dos passos 1 a 17 falhar, a entrega está incompleta, não importa o que digam os relatórios.

## Entregável

Um repositório público no GitHub, com tudo na branch `main`, cujo README tenha:

- **Como rodar**: pré-requisitos e os comandos de subir, derrubar e gates.
- **Endereços**: onde ficam o produto (`$WEB`) e a API de parceiros (`$API`).
- **Credenciais**: organizador A, organizador B, participante da seed e chave de parceiro.
- **Mapa dos artefatos**: onde estão o PRD, a pasta de cada feature (spec, plano, contrato e relatórios), o arquivo de estado e o `AGENTS.md`, mais os links dos PRs da wave paralela.
- **Decisões**: a stack e por quê, como R07 foi garantida sob concorrência, como a resposta assíncrona do gateway foi implementada e como a avaliação foi isolada do implementador.

Regras de entrega: um projeto por repositório; os PRs da wave paralela continuam visíveis no GitHub (as branches podem ser apagadas depois do merge).

## Dicas finais

- Os cartões lentos levam mais de meio minuto para responder, e esperar isso a cada teste local cansa. Nada impede que o atraso seja configurável no seu ambiente de testes, desde que o modo padrão, o do avaliador, siga a lista do gateway.
- Teste de concorrência que passa uma vez não prova nada. Rode a rajada do passo 15 várias vezes, em eventos novos, antes de confiar nela. Pelo mesmo motivo, depois do último merge rode o fluxo inteiro contra a `main`, a partir de um clone limpo: é quando as features se encontram que as falhas aparecem.
- Relatório verde é promessa; o fluxo do avaliador é a cobrança.

---

## Checklist de aprovação

> Esta seção não faz parte do enunciado: é o nosso controle de progresso. Tudo aqui é obrigatório para a aprovação.
>
> - `[ ]` pendente ou ainda não verificado; `[x]` verificado, com evidência.
> - Só marque depois de ver funcionando (saída de comando, resposta HTTP, tela ou arquivo conferido). "O agente disse que está pronto" não conta.
> - Se uma mudança quebrar um item já marcado, desmarque.
> - Os itens `FLX` são marcados na rodada final, contra a `main`, a partir de um clone limpo.

### 1. Ambiente e harness

- [x] **AMB-01** Em um clone limpo, um único comando sobe o produto, com a seed carregada, sem nenhum outro passo. _(2026-12-30: clone limpo, `npm run up` com código 0 e porta 3000 respondendo 200, CLI-LIFECYCLE-01)_
- [x] **AMB-02** Depois de derrubar, subir de novo funciona sem erro, inclusive na seed. _(2026-12-30: `npm run up` após `npm run down`, contas da seed entram, CLI-LIFECYCLE-04)_
- [x] **AMB-03** O comando de derrubar encerra tudo: nenhuma porta do produto responde e nenhum container do projeto continua rodando. _(2026-12-30: porta 3000 recusa conexão e nenhum container do projeto roda, CLI-LIFECYCLE-03)_
- [x] **AMB-04** O comando de gates passa na `main` e roda testes automatizados. _(2026-12-30: `npm run gates` na `main`, commit `154eefd`: 215 testes de unidade, 65 de integração e 75 de navegador)_
- [x] **AMB-05** O produto sobe e vende no modo simulado, sem nenhuma chave de pagamento. _(2026-12-30: clone limpo, sem `.env` nem chave de pagamento, com compras confirmadas, WRK-SETTLEMENT-01 da F03)_
- [x] **AMB-06** O `AGENTS.md` da raiz tem os comandos de subir, derrubar e gates, as regras do projeto e o mapa dos artefatos; o `CLAUDE.md` aponta para ele. _(2026-12-30: comandos, regras e mapa conferidos, `CLAUDE.md` aponta para `AGENTS.md`, CLI-INSTRUCTIONS-01)_
- [x] **AMB-07** A seed cria dois organizadores e um participante e pode rodar de novo sem erro. _(2026-12-30: seed rodada duas vezes, 2 organizadores e 1 participante no banco, CLI-SEED-01)_
- [x] **AMB-08** A máquina só precisa de Docker, Git e Node.js LTS; qualquer outro runtime roda em container. _(2026-12-31: clone limpo com só Docker, Git, Node.js 24 e o shell no `PATH`: subir, seed, derrubar e gates com código 0)_

### 2. Produto

- [x] **PRO-01** Rascunho fica fora da vitrine e da listagem da API; publicado aparece (R02). _(2026-12-30: rascunho ausente da vitrine e da API, e presente nas duas depois de publicado, API-SHOWCASE-01 da F02 e E2E-PUBLISH-01 da F02 e da F05)_
- [x] **PRO-02** Data de início no passado é rejeitada, ao criar e ao editar (R01). _(2026-12-30: criação e edição com a data de ontem recusadas, sem gravar, UI-CREATE-02 e UI-EDIT-03)_
- [x] **PRO-03** Reduzir a lotação abaixo das vagas ocupadas é rejeitado, e aumentar é aceito (R03). _(2026-12-30: com 3 vagas ocupadas, lotação 2 recusada, 3 e 10 aceitas, UI-CAPACITY-01 a 03)_
- [x] **PRO-04** A compra pela vitrine nasce pendente, fica confirmada em até 5 segundos com o cartão final 0001 e aparece em "Meus ingressos" com evento, status e código (R06, R08, R09). ,_(2026-12-30: cartão 0001 pendente em "Meus ingressos" com evento e código, e confirmado ao recarregar em 5 s, E2E-PURCHASE-01 e 02 da F04)_
- [x] **PRO-05** Compra pendente ocupa vaga até a resposta do gateway, e a recusa libera a vaga (R05, R06, R08). _(2026-12-30: com lotação 1, evento esgotado aos 29 s com o cartão 0004 pendente e à venda de novo após a recusa, E2E-RELEASE-01 e 02)_
- [x] **PRO-06** Sem vaga, a vitrine exibe `Ingressos esgotados` e a API responde `409` com `sold_out` (R07). _(2026-12-30: última vaga vendida pela API: selo na vitrine e `409` com `sold_out`, E2E-INVENTORY-01 da F05)_
- [x] **PRO-07** Em duas rodadas, cada uma em evento novo com lotação 5, 30 compras simultâneas resultam em exatamente 5 respostas `202` e 25 `409` (R07). _(2026-12-30: 2 rodadas de 30 compras pela API, cada uma com 5 `202` e 25 `409`, API-CAPACITY-01 da F05)_
- [x] **PRO-08** A receita usa o preço vigente em cada compra (R03, R12). _(2026-12-30: 2 ingressos a R$ 100,00 e 1 a R$ 150,00, após mudar o preço, somam `R$ 350,00`, E2E-SALES-01 da F08)_
- [x] **PRO-09** O check-in exibe a mensagem exata de cada situação, na ordem da lista (R10). _(2026-12-30: as cinco mensagens exatas, UI-ANSWER-01 a 06 da F07; em evento cancelado, código inexistente continua inválido e os demais resultam em `Evento cancelado`, UI-CANCELLED-01 a 04 da F07)_
- [x] **PRO-10** O evento cancelado sai da vitrine e da API, recusa compras pela API (`404` com `event_not_available`) e não pode ser editado (R11). _(2026-12-30: evento cancelado fora da vitrine e da lista da API, compra pela API com `404` e `event_not_available`, edição recusada; E2E-CANCELLATION-02, API-SALES-03, API-SALES-04 e API-STATE-03 da F06)_
- [x] **PRO-11** Após o cancelamento, confirmados ficam estornados e pendentes ficam cancelados em até 10 segundos, e continuam assim depois que o gateway responde (R11). _(2026-12-30: confirmados estornados e pendentes cancelados dentro de 10 segundos, WRK-STATUS-01; cartões 0003 e 0004 ainda cancelados 45 segundos após a compra, WRK-LATE-01 da F06)_
- [x] **PRO-12** Cada número do painel bate com o estado dos ingressos (R12). _(2026-12-30: os 6 números conferidos com compras dos dois canais, recusas, mudança de lotação, check-in e cancelamento, os 27 itens da F08 aprovados)_
- [x] **PRO-13** Um organizador não vê dados de evento de outro, nem pela lista nem pelo endereço direto; participante e visitante não acessam a área de organizador (R13). _(2026-12-30: organizador B recebe 404 sem dados e não vê o evento na lista, participante recebe 403 e visitante vai ao login, API-ISOLATION-01 a 07 e API-ACCESS-01 a 05)_
- [x] **PRO-14** Nome, local, lotação (inteiro, mínimo 1) e preço (maior que zero) são validados (R01). _(2026-12-30: campos vazios, lotação 0 e 1,5 e preço 0 e negativo recusados, sem gravar, UI-CREATE-03, UI-CREATE-04 e UI-EDIT-04)_
- [x] **PRO-15** Cada evento tem página de gestão com URL própria, com edição, publicação, cancelamento, check-in e painel (R04). _(2026-12-30: URL própria com edição e publicação (F02), cancelamento (F06), check-in (F07) e painel (UI-FIGURES-01 da F08))_
- [x] **PRO-16** O participante cria conta com nome, e-mail e senha, entra e sai. _(2026-12-30: cadastro, saída e nova entrada pelo navegador, UI-SIGNUP-01 e E2E-ACCOUNT-01)_
- [x] **PRO-17** O gateway simulado, no modo padrão, segue a tabela: 0001, 0002 e outros finais em 2 a 5 segundos; 0003 e 0004 em 30 a 40 segundos. _(2026-12-30: 0001, 0002 e 9999 respondidos entre 3,38 e 3,49 s; 0003 e 0004 em 33,12 s, WRK-SETTLEMENT-01 a 05)_
- [x] **PRO-18** Cartão sem 16 dígitos é rejeitado antes de criar o ingresso, na vitrine e na API. _(2026-12-30: recusado sem criar ingresso na vitrine, UI-PURCHASE-04 da F03, e na API, API-PURCHASE-03 da F05)_
- [x] **PRO-19** Evento cancelado não pode ser republicado (R11). _(2026-12-30: publicação recusada por requisição direta e por página antiga, API-STATE-05 e UI-OUTDATED-02 da F06)_

### 3. API de parceiros

- [x] **API-01** As três rotas seguem o contrato fixo: campos, status HTTP e códigos de erro. _(2026-12-30: campos, status e códigos conferidos nas três rotas, API-EVENTS, API-PURCHASE e API-TICKET da F05)_
- [x] **API-02** Sem chave ou com chave inválida, as três rotas respondem `401` com `unauthorized`. _(2026-12-30: sem chave, com chave vazia e com chave errada, API-ACCESS-01 e 02 da F05)_
- [x] **API-03** Compras pela API contam na lotação, no painel, no check-in e no cancelamento como as da vitrine. _(2026-12-30: compras da API contam na lotação e no painel, E2E-SALES-04 da F08; no check-in, E2E-CHECKIN-01 da F08; no cancelamento, X16 verificado na F06)_
- [x] **API-04** Os erros da compra são verificados na ordem fixa: `401`, `422`, `404`, `409`. _(2026-12-30: API-ACCESS-03 e API-PURCHASE-06 a 10 da F05)_
- [x] **API-05** A consulta de ingresso funciona para ingressos dos dois canais de venda. _(2026-12-30: ingresso da API e da vitrine consultados, API-TICKET-01 e E2E-TICKET-01 da F05)_

### 4. Especificação

- [x] **ESP-01** O PRD tem pelo menos 5 features, cada uma com ID, o que provê e o que consome. _(2026-12-30: 8 features, F01 a F08, com Provides/Consumes em docs/PRD.md, seção 6)_
- [x] **ESP-02** O PRD tem o grafo de dependências e as waves, uma delas com duas ou mais features. _(2026-12-30: seção 8, com 21 dependências e 7 waves; a wave 4 tem F04 e F05)_
- [x] **ESP-03** O PRD tem critérios de aceite por feature e seção de fora de escopo. _(2026-12-30: 56 critérios por feature na seção 9 e fora de escopo na seção 7)_
- [x] **ESP-04** Cada dependência do grafo tem pelo menos um critério cross-feature no PRD. _(2026-12-30: script conferiu as 21 dependências contra os critérios X01 a X26, nenhuma sem critério)_
- [x] **ESP-05** Cada regra, de R01 a R13, é citada em pelo menos um critério do PRD. _(2026-12-30: script contou citações de R01 a R13 nos critérios, mínimo de 3 por regra)_
- [x] **ESP-06** Cada feature tem spec, plano e contrato. _(2026-12-30: as 8 pastas `docs/F0*` têm `spec.md`, `plan.md` e `contract.md`)_
- [x] **ESP-07** Cada contrato lista os pré-requisitos de ambiente e mapeia cada critério da feature a pelo menos um item verificável. _(2026-12-30: script nos 8 contratos: todos com pré-requisitos e os 56 critérios de feature ligados a itens que existem)_
- [x] **ESP-08** Cada critério cross-feature do PRD aparece no mapeamento de pelo menos um contrato. _(2026-12-30: script nos 8 contratos: X01 a X26 presentes no mapeamento de ao menos um)_

### 5. Avaliação e estado

- [x] **AVA-01** Cada feature foi avaliada por um agente com contexto separado de quem a implementou. _(2026-12-30: os 11 relatórios das 8 features registram avaliação em subagente separado de quem implementou)_
- [x] **AVA-02** Cada feature tem pelo menos um relatório com data, commit avaliado, ferramenta, modelo e veredito por item com evidência. _(2026-12-30: script nos 11 relatórios: todos com data, commit, ferramenta e modelo; veredito para cada item do contrato no mais recente de cada feature)_
- [x] **AVA-03** O relatório mais recente de cada feature aprova todos os itens do contrato. _(2026-12-30: script comparou o relatório mais recente das 8 features com o contrato: 280 de 280 itens PASS)_
- [x] **AVA-04** Nenhum relatório foi alterado depois do commit que o criou (cada um aparece em um único commit). _(2026-12-30: `git log` de cada um dos 11 relatórios mostra um único commit)_
- [x] **AVA-05** O arquivo de estado lista todas as features como concluídas, com o caminho do relatório mais recente, e todos os caminhos existem. _(2026-12-30: script no `prd_progress.json`: 8 features `done`, cada uma com o caminho do relatório mais recente, todos existentes)_

### 6. Paralelismo e entrega

- [x] **ENT-01** Uma wave de duas ou mais features foi implementada em branches separadas, ao mesmo tempo, e integrada à `main` por PRs mergeados. _(2026-12-30: wave 4, com F04 e F05 em branches próprias, integradas pelos PRs #6 e #5)_
- [x] **ENT-02** O primeiro commit de cada PR da wave paralela é anterior ao último commit dos outros. _(2026-12-30: primeiros commits às 18:18 (F04) e 18:19 (F05); últimos às 19:55 (F04) e 19:59 (F05), no histórico da `main`)_
- [x] **ENT-03** O repositório é público no GitHub, com tudo na `main`. _(2026-12-31: visibilidade `PUBLIC`, clone sem credencial na `main` (`97f1f7f`) e nenhum commit de outra branch fora dela)_
- [x] **ENT-04** README, "Como rodar": pré-requisitos e comandos de subir, derrubar e gates. _(2026-12-30: pré-requisitos e comandos no README, os mesmos exercitados na avaliação da F01)_
- [x] **ENT-05** README, "Endereços": `$WEB` e `$API`. _(2026-12-30: `$WEB` e `$API` no README; produto no ar na `main` respondeu 200 nos dois, com o comando do README)_
- [x] **ENT-06** README, "Credenciais": organizador A, organizador B, participante da seed e chave de parceiro. _(2026-12-30: contas e chave no README, iguais às da seed verificada em CLI-SEED-01 e CLI-LIFECYCLE-04)_
- [x] **ENT-07** README, "Mapa dos artefatos": PRD, pasta de cada feature, arquivo de estado, `AGENTS.md` e links dos PRs da wave paralela. _(2026-12-30: PRD, as 8 pastas de feature, arquivo de estado, `AGENTS.md` e PRs #5 e #6 no README; todos os caminhos existem)_
- [x] **ENT-08** README, "Decisões": stack e por quê, R07 sob concorrência, resposta assíncrona do gateway e isolamento da avaliação. _(2026-12-30: stack, R07, gateway e isolamento da avaliação descritos no README e conferidos com o código)_

### 7. Rodada final: fluxo do avaliador

O detalhe de cada passo está em [Fluxo do avaliador](#fluxo-do-avaliador). Se qualquer passo de 1 a 17 falhar, a entrega está incompleta.

- [x] **FLX-01** Clone limpo e subida com um comando; produto acessível com a seed. _(2026-12-31: clone de `97f1f7f`, `npm run up` com código 0, sem `.env` nem `npm install`; porta 3000 com 200 e contas da seed entram)_
- [x] **FLX-02** E1 em rascunho não aparece na vitrine nem na API. _(2026-12-31: rascunho ausente da vitrine deslogada e da listagem da API)_
- [x] **FLX-03** Evento com data de ontem é rejeitado. _(2026-12-31: data de ontem recusada com `A data de início precisa estar no futuro`, e o evento não aparece na lista)_
- [x] **FLX-04** E1 publicado aparece na vitrine e na API com `availableSeats` 2 e `priceCents` 10000. _(2026-12-31: na vitrine e na API, com `availableSeats` 2 e `priceCents` 10000)_
- [x] **FLX-05** Conta nova compra E1 na vitrine: pendente e, em até 5 segundos, confirmado (C1). _(2026-12-31: pendente em "Meus ingressos" e confirmado em 3,6 s, com evento e código)_
- [x] **FLX-06** Compra pela API com cartão 0004: `202` `pending`, e E1 fica com `availableSeats` 0 (T2, C2). _(2026-12-31: `202` com `pending`, e `availableSeats` 0)_
- [x] **FLX-07** Antes de 30 segundos: API responde `409` `sold_out` e a vitrine exibe `Ingressos esgotados`. _(2026-12-31: 0,2 s após o passo 6: `409` com `sold_out`, e `Ingressos esgotados` na vitrine e na página do evento)_
- [x] **FLX-08** Após 45 segundos: T2 `declined`, `availableSeats` 1; T3 confirma em até 5 segundos. _(2026-12-31: T2 `declined` e `availableSeats` 1 após 45 s; T3 `confirmed` em 3,1 s)_
- [x] **FLX-09** Lotação 1 rejeitada; preço R$ 150,00 e lotação 3 aceitos; painel com Confirmados 3, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 350,00 e Estornados 0. _(2026-12-31: lotação 1 recusada, lotação 3 e R$ 150,00 aceitos; painel com 3, 0, 0, 0, `R$ 350,00` e 0)_
- [x] **FLX-10** Check-in de C1, C1 de novo, C2 e `ZZZZZZZZ` com as quatro mensagens exatas; painel com Check-ins 1. _(2026-12-31: as quatro mensagens exatas, e painel com Check-ins 1)_
- [x] **FLX-11** Organizador B, participante e visitante não veem dados de E1; C3 (de E2) no check-in de E1 resulta em `Ingresso inválido para este evento`. _(2026-12-31: organizador B recebe 404, participante 403 e visitante vai ao login, sem dados de E1; C3 inválido em E1)_
- [x] **FLX-12** E3 com T5 (0003) pendente e T6 (0001) confirmado é cancelado antes de 30 segundos. _(2026-12-31: T6 `confirmed` e T5 `pending`; E3 cancelado 3,6 s após a compra de T5)_
- [x] **FLX-13** E3 fora da vitrine e da API, compra responde `404`; em até 10 segundos T6 `refunded` e T5 `cancelled`; edição bloqueada. _(2026-12-31: E3 fora da vitrine e da API, compra com `404` e `event_not_available`; T6 `refunded` e T5 `cancelled` na primeira consulta; página sem edição)_
- [x] **FLX-14** Após 45 segundos: T5 continua `cancelled`; C6 resulta em `Evento cancelado`; painel com Receita R$ 0,00, Estornados 1 e o resto 0. _(2026-12-31: após 45 s, T5 `cancelled`; C6 resulta em `Evento cancelado`; painel com Receita `R$ 0,00`, Estornados 1 e o resto 0)_
- [x] **FLX-15** Rajada de 30 compras em E4 e em E5: 5 `202` e 25 `409` em cada; painel com Confirmados 5 e Vagas disponíveis 0 em até 10 segundos. _(2026-12-31: 5 `202` e 25 `409` em E4, E5 e mais 3 eventos novos; painel com Confirmados 5 e Vagas disponíveis 0 em até 3,6 s)_
- [x] **FLX-16** Erros da API: `401` nas três rotas (sem chave e com chave errada), `422` com cartão `123` e `404` com `ticket_not_found`. _(2026-12-31: `401` nas três rotas, sem chave e com chave errada; `422` com cartão `123`; `404` com `ticket_not_found`)_
- [x] **FLX-17** Gates passam; derrubar limpa portas e containers; subir de novo funciona e as credenciais da seed continuam valendo. _(2026-12-31: gates com 252 testes de unidade, 150 de integração e 116 de navegador; após derrubar, porta 3000 recusa conexão e nenhum container do projeto; nova subida com código 0 e as três contas entram)_
- [x] **FLX-18** Artefatos, relatórios, arquivo de estado e PRs conferidos pelo mapa do README. _(2026-12-31: script e `gh`: 8 features com os três documentos e `done`, 11 relatórios em um único commit cada, caminhos existentes, PRs #5 e #6 mergeados e simultâneos)_
