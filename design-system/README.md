Catraca vende ingressos para eventos pequenos. A interface existe para dar **confiança nos números** e resposta imediata na porta. Este documento é obrigatório para quem programa o produto, pessoa ou agente.

## Guarda-corpos (não negociáveis)

1. Valores vêm de `tokens.css`. Nenhuma cor, fonte, raio ou espaçamento solto no código.
2. Componentes vêm de `components/bundle.css`. Precisa de algo novo? Acrescente aqui primeiro.
3. Textos vêm de `Textos.md`. Mensagens marcadas como PRD são copiadas letra por letra.
4. Não desenhe o que o PRD não tem: foto de evento, QR code, carrinho, tempo real, apagar evento, recuperar senha.
5. Estado nunca é só cor: sempre ícone + palavra.
6. Todo alvo de toque tem pelo menos `alvo-toque` (48px). Campos com 16px.
7. Nada depende de hover, gesto de arrastar ou tecla de atalho.
8. A tela nunca decide regra de negócio: lotação, dono do evento, status e check-in são verificados no servidor.

## Voz

Português do Brasil, frases curtas, trate por "você". Diga o que aconteceu e o que fazer. Sem culpa, sem exclamação, sem emoji. Botões são verbos: Comprar, Publicar, Validar. Status de ingresso em minúsculas; estados de evento com inicial maiúscula.

## Fundamentos visuais

- **Ideia:** a porta de um show. Cabeçalho `noite`, o amarelo `destaque` do bilhete, picote tracejado nos ingressos.
- **Cor:** `primaria` (azul cobalto) é a única cor de ação. Verde, âmbar, vermelho e roxo pertencem aos estados. `destaque` é marca, nunca estado.
- **Temas:** claro e escuro. O escuro segue o sistema: no layout raiz, um script curto lê `matchMedia('(prefers-color-scheme: dark)')` e define `data-theme="dark"` em `<html>` e serve bem à porta de um bar.
- **Tipografia:** Bricolage Grotesque nos títulos e números; Atkinson Hyperlegible no texto; Atkinson Hyperlegible Mono no código. Sirva as fontes pelo próprio app (`next/font`), com as alternativas do sistema.
- **Forma:** `raio-m` em controles, `raio-g` em cartões, `raio-total` só em selos.
- **Profundidade:** `sombra-cartao` em cartões, `sombra-dialogo` no diálogo. Sem gradientes.
- **Movimento:** quase nenhum; respeite `prefers-reduced-motion`.
- **Ícones:** poucos e sempre com texto: ✓ ◷ ✕ — ↺. Em produção use SVG de traço 3px, como no resultado do check-in.
- **Logo:** não há. Use o nome "Catraca" em `font-titulo` com o bloco amarelo ao lado.

## Como usar no Next.js

Copie `tokens.css` e `components/bundle.css` para `app/` e importe os dois no layout raiz (tokens primeiro). Envolva a aplicação em um elemento com a classe `ct`, pois a adaptação usa consultas de contêiner. Coloque `<html lang="pt-BR">` e viewport `width=device-width, initial-scale=1, viewport-fit=cover`, sem bloquear o zoom.
