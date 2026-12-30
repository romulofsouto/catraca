# Trecho para o AGENTS.md

Cole no `AGENTS.md` do projeto, junto do mapa de artefatos (F01-AC10), depois de copiar esta pasta para `design-system/` no repositório:

```
## Interface
- Antes de criar ou alterar qualquer tela, leia design-system/README.md, Usabilidade.md e Textos.md.
- Use somente os tokens de tokens.css e as classes de components/bundle.css.
- Consulte a tela correspondente em design-system/telas/.
- O PRD manda nas regras de negócio; o design system manda na aparência. Em conflito, pare e pergunte.
```

## Lista de conferência por tela

- [ ] Sem cor, medida ou fonte fora dos tokens
- [ ] Funciona em 320px e 1280px, sem rolagem horizontal
- [ ] Usável só com teclado; foco visível
- [ ] Temas claro e escuro legíveis
- [ ] Textos iguais aos de Textos.md
- [ ] Estados de vazio, erro, envio e bloqueio implementados
- [ ] Nenhum dado de outro organizador ou participante na resposta

## Pontos do PRD a ajustar

- §3 diz que pessoas usam navegador de computador; este design também cobre navegadores de celular (aplicativo nativo segue fora do escopo).
- §7 deixa qualidade visual fora do escopo; se este design system passar a valer, registre isso.
- §3 diz que o visitante precisa ver disponibilidade, mas a vitrine (F02) não lista esse dado. O design mostra apenas o selo "Ingressos esgotados" no cartão: confirme.
