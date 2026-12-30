# Scaffold de projeto Next.js

Este repositório reúne os passos para criar um novo projeto Next.js com Node.js e configurar as ferramentas de apoio.

## Pré-requisitos

- Node.js e npm instalados
- Claude Code instalado, para usar os recursos de skills e worktrees

## Criar o projeto

Na raiz do repositório, gere o scaffold do Next.js:

```bash
npx create-next-app@latest . --yes
```

## Configurar o arquivo de instruções

Crie um link simbólico `AGENTS.MD` apontando para `CLAUDE.MD` (o arquivo de origem deve existir):

```bash
ln -s CLAUDE.md AGENTS.md
```

## Instalar a skill de melhores práticas do Next.js

```bash
npx skills add https://github.com/laguagu/claude-code-nextjs-skills --skill next-best-practices
```

## Instalar o Playwright CLI

Instale o CLI globalmente e confira os comandos disponíveis:

```bash
npm install -g @playwright/cli@latest
playwright-cli --help
```

Instale também as skills do Playwright:

```bash
playwright-cli install --skills
```

## Usar Git worktree com Claude Code

Para iniciar o Claude Code em um worktree isolado:

```bash
claude --worktree
```

## Mapa dos artefatos

| Artefato | Caminho |
| --- | --- |
| Enunciado do desafio e checklist de aprovação | [desafio.md](desafio.md) |
| PRD: features, dependências, waves e critérios de aceite | [docs/PRD.md](docs/PRD.md) |
| Arquivo de estado das features | [prd_progress.json](prd_progress.json) |
| Instruções para agentes | [AGENTS.md](AGENTS.md) |
