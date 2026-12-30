Rótulo sempre visível, erro abaixo do campo.

- Fonte de 16px (o iPhone amplia a tela em campos menores).
- `aria-invalid` e `aria-describedby` ligam o erro ao campo; no envio com erro, mova o foco para o primeiro campo inválido.
- Valores digitados permanecem após erro, menos a senha. O cartão nunca é salvo, registrado em log nem devolvido pelo servidor.
- Use `inputmode`, `autocomplete` e `type` corretos: eles escolhem o teclado do celular.
