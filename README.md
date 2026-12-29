This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Animações de dobras

Cada modelo pode ter um arquivo de passos. No Keystatic, envie o `.yaml` no campo "Animation" do diagrama. Ele fica em `src/content/animations/<slug>/animation.yaml`, e a animação aparece na página do modelo quando está completa.

```bash
npm run animacoes   # confere todos os arquivos e mostra o passo e a linha de cada erro
npm test            # testes do leitor e da geometria
```

Para escrever e testar, abra `/origami-cad`: o texto fica de um lado e a animação do outro. O autocompletar sai de `operacoes.ts`, a mesma lista que o leitor usa. O motor lê o arquivo (`leitor.ts`), calcula as dobras (`roteiro.ts`) no servidor, ou no navegador no caso do `/origami-cad`, e a tela só desenha (`app/components/Animacao`). Ele anima `vincar`, `dobrar`, `prega`, `puxar`, `achatar` (no canto de uma prega, ou numa aba de duas camadas), `colapsar`, `reversa`, `afundar` (num canto com uma beirada aberta), `cortar`, `juntar`, `posicionar`, `encaixar`, `inflar`, `marcar`, `desdobrar`, `abrir`, `armar_barco`, `armar_caixa`, `levantar`, `arredondar`, `enrolar`, `afinar`, `alargar`, `tubo`, `virar`, `girar`, `ampliar`, `repetir` e `desenhar`, e para antes do primeiro passo com outra operação.

`camadas` conta a partir da frente. Para dobrar só o papel de trás, escreva `camadas: 3 de tras`: ele vem para a frente por baixo das abas, que levantam para dar passagem. O papel solto que está guardado entre as camadas que se movem vai junto com elas, sem precisar contar.

`vincar` dobra até o fim e abre. Com `quanto: 35%`, o papel só dobra um pouco e volta, para marcar um vinco numa parte presa que não chega a achatar.

`desdobrar: [aba_1, aba_2]` volta dobras pelo nome, da última para a primeira, e deixa os vincos marcados (`desdobrar: todas` volta tudo). Só vale para o que foi feito com `dobrar`.

`desdobrar: { linhas: [deitado, pe] }` abre as dobras que estão em cima dessas linhas da folha, não importa a operação que fechou, e deixa o resto dobrado. As linhas precisam deixar o papel plano: se faltar alguma, o motor avisa.

`abrir: { eixo: meio, atras: costas, quanto: 55% }` empurra as duas pontas de um modelo achatado, que abre em pé como um chapéu (`abrir.ts`). `eixo` é a linha do meio, e `atras` é uma aba das costas. Com menos de 100% o modelo termina em pé, e não dá para dobrar mais nada. Com 100% ele fecha achatado no outro sentido, vira de frente para quem olha e a dobradura continua.

`armar_barco: { quanto: 80% }` é o último passo do barco de papel quadrado (`barco.ts`): puxa as pontas do losango, os lados sobem e viram o casco, e o centro da folha fica de vela. O papel não estica. Só funciona nesse losango (o centro da folha e os quatro cantos num bico, o meio das bordas no outro). Com 100% o barco termina achatado; com menos, aberto e um pouco inclinado para mostrar a vela.

`achatar: { aba: f1, nome: asa_1 }` abre uma aba de duas camadas e achata em cima da própria dobra (`aba.ts`). O movimento é exato, e os dois vincos novos caem sozinhos na metade do ângulo. `nome` batiza a parte que virou para o outro lado: `asa_1.ponta` é a ponta dela.

`armar_caixa: { pontas: 90% }` é o último passo da caixa estrela (`caixa.ts`): abre a boca, achata o fundo e abre as quatro pontas. Em `pontas`, 0% deixa as pontas encostadas nas paredes e 100% deixa na horizontal. Papel rígido não chega até essa caixa, então no meio do caminho ele cede um pouco (menos de 6%), e a tela avisa que é aproximado. O começo e o fim são exatos.

Uma cesta com fundo de saco de papel sobe em etapas (`cesta.ts`). Antes, as duas pontas ficam dobradas para dentro:

- `levantar: { linha: f1, barra: v15 }` sobe a parede daquele lado do fundo, e as pontas fecham em volta dela com a dobra diagonal. `barra` é o vinco da beirada das pontas, e vale para as duas: ela dobra junto, para dentro do lado dessa parede e para fora do outro. Assim, no fim, as barras ficam escondidas entre as abas. Só a barra cede um pouco no caminho; o resto é exato. Depois use `levantar: { linha: f2 }`, sem `barra`, para a parede do outro lado.
- `arredondar: { quanto: 100% }` transforma a boca num oval do mesmo tamanho. O fundo continua retangular.
- `enrolar: { linha: c1 }` dobra a borda para dentro em volta da boca toda, na altura daquele vinco. Repita com o vinco de baixo para dar outra volta. É aproximado: no meio do giro a faixa encolhe nas curvas, onde o papel de verdade enruga.

As paredes curvas usam a mesma malha do `inflar`, e o fundo continua em faces planas no mesmo quadro.

`camadas: ponta`, em `reversa` e `dobrar`, move só o papel preso ao canto de `mover`, mesmo que essa ponta esteja guardada dentro de outra: `reversa: { linha: { por: h4 x metade, angulo: -45 }, mover: canto.inf_esq, camadas: ponta, nome: luneta }`. `mover` precisa ser um ponto com nome.

`lado: fora`, na `reversa`, vira a ponta por cima do corpo, para o lado da lombada. Sem ele, a ponta entra no meio das camadas e sai pelo lado aberto. Se a linha não combina com o lado, o motor avisa. Com o corpo preso, a ponta estica no meio do salto, mas termina exata.

`tubo: { aba: luneta, quanto: 100% }` abre num tubo uma ponta que foi feita com `reversa` e `camadas: ponta` (`tubo.ts`). As duas metades arqueiam em facetas planas, então o papel não estica. Com 100% o tubo fecha redondo. Depois dele o modelo está aberto, e não dá para dobrar mais nada.

`afinar: { linha: { por: h5.dir, angulo: 0 }, mover: canto.inf_dir, cantos: 30% }` dobra em três a ponta que passa da linha, um terço em vale e o outro em montanha. A ponta continua larga, num quadrado, e `cantos` dobra os cantos dela para trás. Só o papel da passagem entre a parte larga e a fina estica.

`alargar: { linha: { por: h2.esq, angulo: 0 }, mover: canto.sup_esq, quanto: 100% }` refaz a lombada na diagonal, da linha até a ponta. Com 100%, a ponta abre até o dobro da largura. As duas ficam em `moldar.ts` e dão a forma final: depois delas só entram `virar`, `girar`, `ampliar`, `tubo` e `desenhar`.

`app/lib/dobras/exemplos/rifle.yaml` usa todas elas. Ele é um modelo de teste, e não aparece no site.

`colapsar` fecha cada vinco em todas as camadas por onde ele passou. Com muitos vincos, o movimento é exato até onde o papel rígido deixa, e no resto o papel cede um pouco e a tela avisa que é aproximado.

Um item de `vales` ou `montanhas` pode ser um vinco pelo nome, um pedaço dele (`{ linha: pe, trecho: [qt, qb] }`) ou uma linha descrita (`{ por: qe x qt, angulo: 45 }`), que atravessa o modelo de ponta a ponta.

Com `camadas: 2`, `colapsar` fecha só as duas camadas da frente, como numa dobra pétala. Onde elas se prendem ao resto, a dobra antiga abre sozinha se for preciso.

Um item também aceita `camada: 1`, que faz o vinco só naquela camada, contando da frente, e pode ser escrito como em `dobrar`: `{ levar: pe.cima, ate: centro, camada: 1 }`. Em `abrir` vão as dobras prontas que se abrem enquanto as outras fecham, como no passo 10 da cruz.

Para afundar o centro de uma base inteira, abra a base com `desdobrar: { linhas: [...] }` e feche de novo com os vincos do anel, trocando vale por montanha do anel para dentro. O lado de fora fecha exato, e o papel do meio embarriga para entrar, então é aproximado.

Num `trecho`, uma porcentagem conta do comprimento da dobra, da esquerda para a direita (ou de cima para baixo): `trecho: [42%, 58%]` marca só o meio.

`inflar` sopra a bolsa de ar do modelo (`soprar.ts`). O motor acha a bolsa pelas dobras: em `parados` vão as abas que ficam presas, e `quanto` diz até onde encher. Depois do sopro o papel é curvo, e só dá para `marcar` (afundar os vales e levantar as montanhas), `virar` e `girar`.

Quando a boca fica aberta e o modelo abre em duas metades, como o pintinho, use `inflar: { sopro: f1.ponta, abrindo: [costas, pes] }`. `sopro` é um canto da abertura, e `abrindo` são as abas que separam as metades. O motor segue os vãos entre as camadas para achar por onde o ar passa e quais camadas formam cada parede (`paredes.ts`), por isso não usa `parados`. As beiradas dessas abas são puxadas para os lados, como a mão faz no papel: é uma aproximação.

`vincar` e `dobrar` aceitam `por`: `{ levar: A, ate: linha, por: B }` leva o ponto A até a linha, com a dobra passando por B.

`encaixar` sem `bolso` guarda a ponta no vão logo acima dela, por baixo de todo o papel que está na frente, como depois de uma reversa. Se a boca termina num canto solto, é esse canto que levanta. Com `bolso`, ela entra na aba com esse nome.

Quando o modelo usa folhas iguais, a dobra é escrita uma vez só:

```yaml
pecas:
  unidade:
    papel: { proporcao: "2:1", em_cima: lado, frente: "#ffffff", verso: "#de8886" }
    passos: [ ... ]
montagem:
  usar: { a: unidade, b: unidade }
  passos: [ ... ]
```

A segunda peça aparece pronta ao lado da primeira, no começo do primeiro passo da montagem. `juntar: { peca: b, em: a, camadas: 4 }` trava duas peças cruzadas: as 4 camadas da frente de cada uma levantam, a barra da outra desce por baixo delas, e elas baixam por cima.

Quando as peças são diferentes, como no tangram, cada uma vira uma parte da animação, com o nome de `titulo` e as cores do papel dela, e os passos recomeçam do 1. `tamanho` é o lado menor do papel comparado com a folha inteira. Uma cópia pode ser de outro tamanho: `b1: { peca: a, tamanho: 50% }`. Na montagem, as peças aparecem prontas em volta, e `posicionar` leva cada uma ao lugar dela:

```yaml
- posicionar: { peca: d, em: [62.5%, 87.5%], angulo: 315, virar: sim }
```

`em` é o meio da peça no modelo pronto, contando da esquerda e de cima. `angulo` gira no sentido horário, e `virar: sim` vira a peça no caminho.

Em `colapsar`, `parado: canto.sup_dir` escolhe a parte do papel que não se mexe. Sem ele, fica parada a parte maior.

O botão "Exportar Short" do `/origami-cad` grava a animação aberta num MP4 vertical (1080×1920, 30 quadros por segundo), com uma música sorteada de `app/lib/musicas.ts`, a mesma lista da página `/music`. O vídeo é feito no navegador (`app/components/Animacao/short.ts`), quadro a quadro, sem passar pelo servidor. Funciona no Chrome e no Edge do computador.

A conferência também roda antes do `npm run build`, e um erro barra a publicação. A pasta `src/` está no `.gitignore`, então um arquivo novo precisa de `git add -f`.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
