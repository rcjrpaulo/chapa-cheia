# Chapa Cheia

[![Publicar](https://github.com/rcjrpaulo/chapa-cheia/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/rcjrpaulo/chapa-cheia/actions/workflows/deploy.yml)

**Acesse o site: [rcjrpaulo.github.io/chapa-cheia](https://rcjrpaulo.github.io/chapa-cheia/)**

Plano de corte de chapas de MDF, MDP e compensado, para o marceneiro e para quem manda cortar na loja. A pessoa cola a lista de peças e recebe o desenho de cada chapa, quantas comprar, a fita de borda e o custo.

Funciona no navegador e como aplicativo Android, sem cadastro e sem internet. Não há servidor: os projetos ficam no aparelho.

[![Página inicial](docs/screenshots/home.png)](https://rcjrpaulo.github.io/chapa-cheia/)

| Resultado | Desenho da chapa | Lista de peças |
| :---: | :---: | :---: |
| <img src="docs/play-store/phone-1-plan.png" alt="Números do plano de corte" height="360"> | <img src="docs/play-store/phone-2-drawing.png" alt="Desenho de uma chapa com as peças" height="360"> | <img src="docs/play-store/phone-3-pieces.png" alt="Lista de peças do projeto" height="360"> |

## O que ele faz

- Projetos com medida da chapa, espessura do disco, refilo, veio, preço e retalhos que a pessoa já tem.
- Entrada rápida: cola `porta 700x400 x2`, ou colunas de planilha, e confere antes de adicionar.
- Plano só com cortes de ponta a ponta, como na esquadrejadeira e na seccionadora.
- Número de chapas, aproveitamento, metros de fita com folga e custo.
- PDF com uma chapa por página, resumo para o WhatsApp e lista em CSV.

O que ele **não** faz: não prova que o plano é o melhor possível, não desenha o móvel, não desconta a espessura da fita e não mantém o desenho da madeira contínuo entre peças.

## Destaques técnicos

- **Otimizador próprio em função pura**: 180 combinações de regras e duas buscas locais, com esforço limitado por trabalho contado e não por tempo. A mesma lista dá o mesmo plano em qualquer aparelho.
- **Juiz independente nos testes**: um verificador que não usa o código do otimizador confere, em 300 casos aleatórios, sobreposição, espaço da serra, veio, quantidades e se dá para separar tudo com cortes completos.
- **Qualidade medida e publicada**: em 800 casos aleatórios, 99% ficaram no máximo uma chapa acima do mínimo teórico por área. Os casos ruins também estão no [NOTES.md](NOTES.md).
- **Um desenho, duas pinturas**: as mesmas formas viram SVG na tela e vetor no PDF, que é escrito sem biblioteca.
- **Tela que não trava**: a busca é um gerador, executado em fatias curtas e interrompido quando a pessoa sai.
- **Privacidade verificada por teste**: o teste no Chrome falha se alguma requisição sair do site.
- **Zero dependência em produção** e cobertura mínima de 99%.

**Stack:** JavaScript (módulos ES), Node 22, `node:test`, c8, jsdom, puppeteer-core, ESLint, Prettier, Kotlin (Android), GitHub Actions e GitHub Pages.

## Como rodar

Precisa de Node 22 ou mais novo.

```bash
npm ci            # ferramentas de desenvolvimento e hooks
npm test          # testes
npm run coverage  # testes com cobertura mínima de 99%
npm run build     # gera o site em dist/
npm run check     # confere links, SEO e CSP
npm run serve     # abre em http://localhost:8201/chapa-cheia/
npm run e2e       # testa no Chrome de verdade (SHOTS=pasta guarda as telas)
```

## Como publicar

1. Crie o repositório `chapa-cheia` no GitHub e envie a branch `main`.
2. Em **Settings → Pages**, escolha **Source: GitHub Actions**. Cada envio para a `main` testa e publica.

Domínio próprio, VPS e Play Store estão em [docs/PUBLISHING.md](docs/PUBLISHING.md). Os textos da loja, em [docs/play-store/listing.md](docs/play-store/listing.md).

## Como ligar a venda

Hoje tudo é gratuito e o site diz isso. A venda liga sozinha quando o `site.config.json` tem e-mail de contato, dados do vendedor e uma forma de pagamento (Pix ou página de venda). A partir daí, a versão gratuita guarda 2 projetos ao mesmo tempo e a completa custa o valor de `price`. Quem já tem mais projetos não perde nenhum.

O passo a passo, com a criação da chave de cada comprador, está em [docs/PUBLISHING.md](docs/PUBLISHING.md).

## Manutenção

- **Medidas padrão de chapa**: `DEFAULT_BOARDS` em `src/domain/project.js`. Só valem para quem abre o app pela primeira vez.
- **Textos**: `content/` (página inicial, guias, perguntas frequentes). O desenho da página inicial é um SVG fixo do projeto de exemplo.
- **Otimizador**: leia [docs/agents/domain.md](docs/agents/domain.md) antes de mexer e meça de novo a qualidade do `NOTES.md`.
- **Fontes**: as medidas e recomendações citadas estão no `NOTES.md`, com link e data.

## Aviso

O plano depende das medidas informadas. Confira tudo com quem vai cortar, principalmente a espessura do disco e o refilo.
