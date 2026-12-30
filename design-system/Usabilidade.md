# Usabilidade no computador e no celular

## Larguras

| Faixa | Largura | Comportamento |
|---|---|---|
| Celular | até 639px | Uma coluna, margem `espaco-4`, painel 2×3, diálogo na base |
| Tablet | 640 a 959px | Vitrine e ingressos em 2 colunas, painel 3×2 |
| Computador | a partir de 960px | Vitrine em 3 colunas; evento e gestão lado a lado |

Teste em 320, 375, 768 e 1280px, sem rolagem horizontal, com zoom de 200%.

## Navegadores

Chrome, Edge, Firefox e Safari no computador; Safari no iPhone e Chrome no Android (duas últimas versões). Use `100dvh`, nunca `100vh`, para altura de tela, e `env(safe-area-inset-*)` nas bordas.

## Facilidade

- Teclados certos: cartão e lotação `inputmode="numeric"`; preço `decimal`; e-mail `type="email"`; código `autocapitalize="characters"`, sem correção automática.
- Cartão pode aparecer em blocos de 4; envie só os 16 dígitos. Não bloqueie colar.
- Enter envia todo formulário.
- Após erro, foco no primeiro campo inválido. Após check-in, campo limpo e focado.
- Durante o envio, botão desabilitado com rótulo no gerúndio. Depois, a pessoa pode comprar de novo.
- Sem atualização em tempo real: diga "Recarregue a página para atualizar" onde o status pode mudar.
- Visitante que tenta comprar volta ao mesmo evento depois de entrar.

## Acessibilidade (meta: WCAG 2.2 AA)

HTML semântico, um `h1` por página, ordem de foco igual à visual, anel de foco sempre visível, erros e resultados anunciados (`role="alert"` / `role="status"`), contraste conferido nos dois temas.

## Datas e dinheiro

Sempre America/Sao_Paulo, mesmo que o aparelho esteja em outro fuso. O valor de `datetime-local` não traz fuso: converta no servidor como horário de São Paulo. Exiba `sáb., 16 jan. 2027, 21:00` e `R$ 1.000,00`. Guarde dinheiro em centavos inteiros.
