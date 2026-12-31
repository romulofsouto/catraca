# AGENTS.md

Porta de entrada para agentes de código neste repositório. O `CLAUDE.md` só aponta para este arquivo; mude as regras aqui.

O Catraca é a entrega do desafio descrito em `desafio.md`: venda de ingressos para eventos pequenos, em um aplicativo Next.js com PostgreSQL. O andamento de cada feature está em `prd_progress.json`.

## Comandos

A máquina precisa só de Docker, Git e Node.js 24 LTS. Não é preciso `.env` nem chave de pagamento.

| Comando | O que faz |
| --- | --- |
| `npm run up` | Sobe aplicação e banco, com migrações e seed, e mostra o endereço. Funciona sem `npm install` |
| `npm run down` | Encerra os contêineres e libera a porta; mantém os dados |
| `npm run seed` | Aplica a seed de novo no produto no ar |
| `npm run gates` | Roda lint, typecheck, build e testes, nesta ordem, e para na primeira falha |
| `npm run lint` / `npm run typecheck` / `npm run build` / `npm test` | Cada gate separado |
| `npx vitest run --project unit` | Só os testes de unidade, sem Docker |
| `npm run db:generate -- --name <nome>` | Gera a migração em `drizzle/` a partir do esquema |

- `CATRACA_PORT` muda a porta do produto (padrão `3000`). `PARTNER_API_KEY` troca a chave de parceiro.
- Para apagar também os dados do banco: `docker compose down --volumes`.

### Worktrees em paralelo

Cada worktree tem projeto do Compose e porta próprios. Na primeira vez que `up`, `down`, `seed` ou `test` roda nela, o script grava `COMPOSE_PROJECT_NAME` e `CATRACA_PORT` em um `.env` ignorado pelo Git. O clone principal continua com o projeto `catraca`, a porta `3000` e sem `.env`.

- **Endereço:** em uma worktree, use a porta e o projeto do `.env` dela no lugar de `http://localhost:3000` e `catraca`, inclusive ao exercitar um contrato que cite esses valores. O `npm run up` mostra o endereço.
- **Só a própria cópia:** não pare, reinicie nem apague contêineres de outro projeto do Compose, e não copie o `.env` de outra worktree.
- **Testes:** rode sempre por `npm test` ou `npm run gates`, que usam o projeto com o final `-gates`. Chamar `compose.gates.yml` direto usaria o projeto do produto e poderia apagar os dados dele.
- **Avaliação:** durante uma wave paralela, avalie na própria worktree. Um clone separado usaria a porta `3000` e o projeto `catraca`; se precisar de um, defina as duas variáveis antes.
- **Ao terminar:** rode `docker compose down --volumes` na worktree antes de removê-la.

## Mapa dos artefatos

| Artefato | Caminho |
| --- | --- |
| Enunciado do desafio e checklist de aprovação | `desafio.md` |
| PRD: features, dependências, waves e critérios | `docs/PRD.md` |
| Spec, plano, contrato e relatórios da F01 | `docs/F01-platform-accounts-and-access/` |
| Spec, plano, contrato e relatório da F02 | `docs/F02-event-management-and-showcase/` |
| Spec, plano, contrato e relatórios da F03 | `docs/F03-ticket-purchase-and-payment-gateway/` |
| Spec, plano, contrato e relatórios da F04 | `docs/F04-my-tickets/` |
| Spec, plano, contrato e relatório da F05 | `docs/F05-partner-api/` |
| Spec, plano, contrato e relatório da F06 | `docs/F06-event-cancellation/` |
| Spec, plano, contrato e relatório da F07 | `docs/F07-check-in/` |
| Spec, plano, contrato e relatório da F08 | `docs/F08-event-dashboard/` |
| Arquivo de estado das features | `prd_progress.json` |
| Design system: tokens, componentes, textos e telas | `design-system/` |
| Páginas, server actions e route handlers | `app/` |
| Domínio, casos de uso e infraestrutura | `src/` |
| Migrações do banco | `drizzle/` |
| Testes de integração, de navegador e dados de apoio | `tests/` |
| Comandos do projeto | `scripts/` |
| Contêineres do produto e dos testes | `compose.yml`, `compose.gates.yml`, `Dockerfile` |
| Skills dos agentes | `.claude/skills/` |

## Arquitetura e convenções

Siga as skills `clean-arch` e `next-best-practices`, com as adaptações da seção 2 da spec da F01.

- **Camadas:** `src/domain` não importa nada de fora; `src/usecase` importa só o domínio; `src/infra` implementa os contratos. O lint recusa o contrário.
- **Entrega em `app/`:** página, server action ou route handler lê a entrada, chama um caso de uso e traduz o resultado. `src/main.ts` é o único lugar que monta as dependências.
- **Ambiente:** em `src/` e `app/`, só `src/config/env.ts` lê `process.env`.
- **Sessão:** use `getCurrentAccount`, `requireAccount` e `requireOrganizer`, de `app/_lib/session.ts`. Toda página e toda server action da área do organizador chama `requireOrganizer` ela mesma.
- **Status HTTP:** rota que verifica acesso não usa `loading.tsx` nem faz a verificação dentro de `Suspense`; senão a resposta sai com status 200. Cache Components fica desligado pelo mesmo motivo.
- **Erros:** cada feature tem o seu `errors.ts`. A mensagem do erro não repete senha, token, cartão nem outro valor recebido, porque pode ir para o log.
- **Banco:** um arquivo por tabela em `src/infra/persistence/schema/`. Não edite uma migração já commitada; gere outra.
- **Testes:** unidade ao lado do código (`*.spec.ts`), integração em `tests/integration/` com um banco novo por arquivo (`createTestDatabase`), navegador em `tests/e2e/`. A versão de `@playwright/test` fica fixa, pois define a imagem do contêiner.
- **Next.js:** a versão instalada difere de exemplos antigos. Leia `node_modules/next/dist/docs/` antes de usar uma API do framework.
- **Idioma:** documentação e textos para o usuário em português.

## Interface

- Antes de criar ou alterar qualquer tela, leia `design-system/README.md`, `Usabilidade.md` e `Textos.md`.
- Use somente os tokens de `tokens.css` e as classes de `components/bundle.css`.
- Consulte a tela correspondente em `design-system/telas/`.
- O PRD manda nas regras de negócio; o design system manda na aparência. Em conflito, pare e pergunte.

### Lista de conferência por tela

- [ ] Sem cor, medida ou fonte fora dos tokens
- [ ] Funciona em 320px e 1280px, sem rolagem horizontal
- [ ] Usável só com teclado; foco visível
- [ ] Temas claro e escuro legíveis
- [ ] Textos iguais aos de `Textos.md`
- [ ] Estados de vazio, erro, envio e bloqueio implementados
- [ ] Nenhum dado de outro organizador ou participante na resposta

## Processo do desafio (obrigatório em toda execução)

O `desafio.md` é a fonte da verdade: o enunciado define o que é exigido, e a seção "Checklist de aprovação", no final, registra o que já foi atendido. O objetivo é ser aprovado, e o usuário espera ser orientado passo a passo.

### Antes de executar

1. Leia o "Checklist de aprovação" e o trecho do enunciado ligado ao pedido.
2. Compare o pedido com o enunciado e com a ordem de trabalho abaixo.
3. Se o pedido contrariar o desafio, pular uma etapa ou deixar um item impossível de cumprir, **alerte antes de executar**: diga o que diverge, qual item ou regra é afetado (ex.: `AVA-01`, R07) e qual caminho recomenda. Espere a decisão do usuário e siga o que ele decidir. Se não houver divergência, siga direto, sem pedir confirmação.

### Depois de executar

1. **Verifique** os itens do checklist afetados, observando o resultado real: saída de comando, resposta HTTP, tela ou arquivo conferido.
2. **Marque** em `desafio.md` só o que foi verificado por inteiro, com a evidência em uma linha: `- [x] **PRO-02** ... _(2027-01-10: POST com data de ontem rejeitado)_`. Item parcial continua `[ ]`. Se uma mudança quebrar um item marcado, desmarque e avise.
3. **Atualize o `README.md`** se o passo produziu algo que ele precisa ter (tabela abaixo).
4. **Dê a devolutiva** no chat, curta: o que foi feito, itens marcados ou desmarcados, o que mudou no README, desvios encontrados e o próximo passo recomendado.

Limites:

- Não altere o enunciado em `desafio.md`; só o "Checklist de aprovação" muda.
- Os itens `FLX` só são marcados na rodada final, contra a `main`, a partir de um clone limpo.
- Só a sessão principal edita o checklist e o README. Subagentes e sessões em worktree (implementador, avaliador, corretor) informam no resultado o que deve mudar, para não gerar conflito entre branches paralelas.

### O que vai para o README

O desafio exige cinco seções no README. Ele explica como rodar e onde está cada coisa; não é um diário do que foi feito. Escreva só o que já existe e foi testado, sem prometer o que ainda não funciona.

| Seção | Atualizar quando | Item |
| --- | --- | --- |
| Como rodar | os comandos de subir, derrubar ou gates forem criados ou mudarem | `ENT-04` |
| Endereços | as portas do produto e da API forem definidas ou mudarem | `ENT-05` |
| Credenciais | a seed ou a chave de parceiro forem criadas ou mudarem | `ENT-06` |
| Mapa dos artefatos | surgir PRD, pasta de feature, arquivo de estado ou PR da wave paralela | `ENT-07` |
| Decisões | for decidida a stack, a garantia de R07, o gateway assíncrono ou o isolamento da avaliação | `ENT-08` |

### Ordem de trabalho

| Etapa | Resultado | Skill | Itens |
| --- | --- | --- | --- |
| 1. PRD | features, Provides/Consumes, grafo, waves, critérios, fora de escopo | `prd-writer` | `ESP-01` a `ESP-05` |
| 2. Spec, plano e contrato de cada feature | três documentos por feature | `spec-writer` | `ESP-06` a `ESP-08` |
| 3. Harness | subir, derrubar, gates, seed, `AGENTS.md`, arquivo de estado | | `AMB` |
| 4. Implementação por wave | código por feature, com uma wave em paralelo integrada por PRs | `implement-feature`, `implement-and-evaluate-tmux` | `PRO`, `API`, `ENT-01`, `ENT-02` |
| 5. Avaliação de cada feature | relatório novo a cada avaliação, até aprovar tudo | `evaluator`, `fix-runner` | `AVA` |
| 6. Fechamento | README completo e fluxo do avaliador na `main` | | `ENT`, `FLX` |

As etapas 4 e 5 se repetem a cada wave. O harness pode ser uma feature do PRD, desde que fique pronto antes das features que dependem dele.

### Desvios que exigem alerta

- Escrever código de produto sem PRD, ou de uma feature sem spec, plano e contrato.
- O mesmo contexto implementar e avaliar uma feature.
- Alterar um relatório de avaliação já commitado, em vez de gerar um novo.
- Implementar em sequência, ou direto na `main`, a wave que deveria ser paralela com PRs. Essa prova depende do histórico de commits e não se recupera depois.
- Iniciar uma feature antes de concluir as dependências dela no grafo.
- Mudar campos, status HTTP ou códigos de erro da API de parceiros, ou as mensagens exatas do brief.
- Exigir do avaliador passo manual, chave real ou runtime além de Docker, Git e Node.js LTS.
- Incluir algo que está em "Fora de escopo".
- Arquivo de estado ou checklist divergente da realidade.
