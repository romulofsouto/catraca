# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository state

This repository is the delivery of the Catraca challenge described in `desafio.md`. The Next.js scaffold (App Router in `app/`, TypeScript, Tailwind, ESLint) is generated, but no product code, tests, Docker setup or seed exists yet. Available scripts: `npm run dev`, `npm run build`, `npm run start`, `npm run lint`. Update this section as real commands and architecture appear.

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

### Pontos do PRD a ajustar

- O §3 deve considerar navegadores de celular além dos navegadores de computador; aplicativo nativo continua fora do escopo.
- O §7 deixa qualidade visual fora do escopo. Ao aplicar este design system, registre essa mudança.
- O §3 exige que o visitante veja disponibilidade, mas a vitrine (F02) não lista esse dado; o design mostra apenas o selo `Ingressos esgotados` no cartão, portanto essa lacuna deve ser confirmada ao ajustar o PRD.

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

## Setup steps (from README)

Run these from the repository root:

```bash
# Generate the Next.js app in place
npx create-next-app@latest . --yes

# Make AGENTS.MD point at this instructions file so other agents share it
ln -s CLAUDE.md AGENTS.md

# Next.js best-practices skill
npx skills add https://github.com/laguagu/claude-code-nextjs-skills --skill next-best-practices

# Playwright CLI plus its skills (used for browser and E2E checks)
npm install -g @playwright/cli@latest
playwright-cli --help
playwright-cli install --skills
```

To work in an isolated git worktree, start Claude Code with `claude --worktree`.

## Notes

- The README writes the symlink target as `CLAUDE.MD` (uppercase). Linux file names are case-sensitive and this file is `CLAUDE.md`, so link to `CLAUDE.md`.
- Keep user-facing documentation in Portuguese, matching the README.
