# Catraca

Venda de ingressos para eventos pequenos: shows em bar, workshops e meetups. O organizador cria e publica eventos, o participante compra na vitrine e parceiros vendem os mesmos ingressos por uma API.

As 8 features do PRD estão concluídas. O estado de cada uma está em [prd_progress.json](prd_progress.json).

## Como rodar

A máquina precisa de Docker com Compose, Git e Node.js 24 LTS. Não é preciso instalar pacotes, criar `.env` nem ter chave de pagamento.

```bash
npm run up      # sobe o produto, com banco, migrações e seed
npm run down    # encerra tudo e libera a porta; os dados ficam para a próxima subida
npm run gates   # lint, tipos, build e testes automatizados
npm run seed    # aplica a seed de novo no produto no ar
```

A primeira subida e a primeira execução dos gates demoram mais, porque baixam imagens e pacotes.

Se a porta 3000 estiver em uso, escolha outra: `CATRACA_PORT=3100 npm run up`.

## Endereços

| O quê | Endereço |
| --- | --- |
| Produto (`$WEB`) | http://localhost:3000 |
| API de parceiros (`$API`) | http://localhost:3000 |

A API usa o mesmo endereço do produto. Toda rota exige o cabeçalho `X-Api-Key`, com a chave de parceiro da próxima seção:

| Rota | O que faz |
| --- | --- |
| `GET /api/partner/events` | Lista os eventos à venda |
| `POST /api/partner/events/{eventId}/purchases` | Compra um ingresso |
| `GET /api/partner/tickets/{ticketId}` | Consulta um ingresso |

```bash
curl -s -H "X-Api-Key: catraca-parceiro-local" http://localhost:3000/api/partner/events
```

## Credenciais

Contas criadas pela seed, somente para uso local:

| Papel | Nome | E-mail | Senha |
| --- | --- | --- | --- |
| Organizador A | Carla Lima | `organizador.a@catraca.test` | `catraca123` |
| Organizador B | Diego Rocha | `organizador.b@catraca.test` | `catraca123` |
| Participante | Ana Souza | `participante@catraca.test` | `catraca123` |

Chave de parceiro: `catraca-parceiro-local`.

## Mapa dos artefatos

| Artefato | Caminho |
| --- | --- |
| Enunciado do desafio e checklist de aprovação | [desafio.md](desafio.md) |
| PRD: features, dependências, waves e critérios de aceite | [docs/PRD.md](docs/PRD.md) |
| F01, plataforma, contas e acesso: spec, plano, contrato e relatórios | [docs/F01-platform-accounts-and-access/](docs/F01-platform-accounts-and-access/) |
| F02, gestão de eventos e vitrine: spec, plano, contrato e relatório | [docs/F02-event-management-and-showcase/](docs/F02-event-management-and-showcase/) |
| F03, compra de ingressos e gateway de pagamento: spec, plano, contrato e relatórios | [docs/F03-ticket-purchase-and-payment-gateway/](docs/F03-ticket-purchase-and-payment-gateway/) |
| F04, meus ingressos: spec, plano, contrato e relatórios | [docs/F04-my-tickets/](docs/F04-my-tickets/) |
| F05, API de parceiros: spec, plano, contrato e relatório | [docs/F05-partner-api/](docs/F05-partner-api/) |
| F06, cancelamento de evento: spec, plano, contrato e relatório | [docs/F06-event-cancellation/](docs/F06-event-cancellation/) |
| F07, check-in: spec, plano, contrato e relatório | [docs/F07-check-in/](docs/F07-check-in/) |
| F08, painel do evento: spec, plano, contrato e relatório | [docs/F08-event-dashboard/](docs/F08-event-dashboard/) |
| PRs da wave paralela (F04 e F05) | [#6, meus ingressos](https://github.com/romulofsouto/catraca/pull/6) e [#5, API de parceiros](https://github.com/romulofsouto/catraca/pull/5) |
| Arquivo de estado das features | [prd_progress.json](prd_progress.json) |
| Instruções para agentes | [AGENTS.md](AGENTS.md) |
| Design system: tokens, componentes, textos e telas de referência | [design-system/](design-system/README.md) |

## Decisões

### Stack

- **Next.js com TypeScript:** um único aplicativo atende as páginas e a API de parceiros, com as mesmas regras de negócio nos dois canais de venda.
- **PostgreSQL:** banco relacional com transações, para manter juntos a lotação e o estado dos ingressos. Roda em container, sem instalação na máquina.

### Contas e sessões

- **Sessão no banco:** o navegador recebe um código aleatório em um cookie `HttpOnly`, e o banco guarda só o hash dele. Sair apaga a sessão, então uma cópia do cookie deixa de valer.
- **Senhas:** guardadas com `scrypt` e um salt por conta.

### Lotação sob compras simultâneas (R07)

- **Uma operação por vez em cada evento:** a compra trava a linha do evento no banco (`SELECT ... FOR UPDATE`), conta as vagas ocupadas e só então cria o ingresso, tudo na mesma transação. Compras do mesmo evento esperam a vez; as de eventos diferentes não se atrapalham.
- **Mesma trava na edição:** a mudança de lotação e a resposta do gateway seguem a mesma ordem, então a lotação nunca fica abaixo das vagas ocupadas.

### Resposta assíncrona do gateway

- **Resposta agendada no banco:** a compra grava, na mesma transação do ingresso, o resultado e a hora da resposta, e responde sem esperar. São 3 segundos para os cartões rápidos e 33 para os lentos.
- **Rotina no próprio servidor:** a cada meio segundo, ela entrega as respostas vencidas. Como tudo está no banco, um reinício não perde ingressos pendentes, e não é preciso outro container.
- **Resposta repetida:** só um ingresso pendente muda de estado; as outras respostas são ignoradas.
- **Cartão:** o número completo não é gravado no banco nem nos logs.

### Isolamento da avaliação

Um agente com contexto separado do implementador avalia cada feature contra o contrato e grava um relatório novo a cada avaliação.
