# Catraca

Venda de ingressos para eventos pequenos: shows em bar, workshops e meetups. O organizador cria e publica eventos, o participante compra na vitrine e parceiros vendem os mesmos ingressos por uma API.

O produto está em construção. O andamento de cada feature está em [prd_progress.json](prd_progress.json).

## Mapa dos artefatos

| Artefato | Caminho |
| --- | --- |
| Enunciado do desafio e checklist de aprovação | [desafio.md](desafio.md) |
| PRD: features, dependências, waves e critérios de aceite | [docs/PRD.md](docs/PRD.md) |
| F01, plataforma, contas e acesso: spec, plano e contrato | [docs/F01-platform-accounts-and-access/](docs/F01-platform-accounts-and-access/) |
| Arquivo de estado das features | [prd_progress.json](prd_progress.json) |
| Instruções para agentes | [AGENTS.md](AGENTS.md) |
| Design system: tokens, componentes, textos e telas de referência | [design-system/](design-system/README.md) |

## Decisões

### Stack

- **Next.js com TypeScript:** um único aplicativo atende as páginas e a API de parceiros, com as mesmas regras de negócio nos dois canais de venda.
- **PostgreSQL:** banco relacional com transações, para manter juntos a lotação e o estado dos ingressos. Roda em container, sem instalação na máquina.
