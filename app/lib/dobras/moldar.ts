import { levarTriangulo, type V } from "./movimento";
import { ErroDobra, dividir, fronteira, lugar, type Face, type Plano } from "./papel";
import { EPS, aoLongo, aplicar, area, compor, distancia, menos, normal, retaPor, soma, tamanho, type Matriz, type P } from "./plano";
import type { Movimento } from "./roteiro";

// Dá a forma final a uma ponta que é uma tira: "afinar" dobra o meio dela em
// três, e "alargar" refaz a dobra da lombada na diagonal.
//
// A folha é cortada em triângulos, e cada um vai para o seu lugar. As dobras são
// exatas. Só o papel da passagem, entre a parte larga e a fina, estica um pouco.

const MOMENTOS = 16;

// "resto" são os outros cantos, quando o pedaço não é um triângulo.
type Pedaco = { de: [P, P, P]; resto?: P[]; em: (t: number) => [V, V, V]; camada?: (c: number) => number };

const chato = ([x, y]: P): V => [x, y, 0];

function deformar(faces: Face[], ficam: Face[], pedacos: (f: Face) => Pedaco[]) {
  const movimentos: Movimento[] = [];
  const feitos = new Map<string, number>();
  const novas = faces.flatMap((f): Face[] => {
    let resto = [f];
    const prontas: Face[] = [];
    for (const { de, resto: outros = [], em, camada } of pedacos(f)) {
      const cantos = [...de, ...outros];
      const s = area(cantos) > 0 ? 1 : -1;
      const fora: Face[] = [];
      for (const r of resto) {
        let dentro: Face | null = r;
        for (let i = 0; i < cantos.length && dentro; i++) {
          const [a, b]: (Face | null)[] = dividir(dentro, retaPor(cantos[i], cantos[(i + 1) % cantos.length]));
          const [meu, outro] = s === 1 ? [a, b] : [b, a];
          if (outro) fora.push(outro);
          dentro = meu;
        }
        if (!dentro) continue;
        const chaves = Array.from({ length: MOMENTOS + 1 }, (_, i) => levarTriangulo(de, em(i / MOMENTOS)));
        const nome = JSON.stringify(chaves);
        if (!feitos.has(nome)) feitos.set(nome, movimentos.push({ tipo: "chaves", chaves }) - 1);
        const c = chaves[MOMENTOS];
        const fim: Matriz = [c[0], c[4], c[1], c[5], c[3], c[7]];
        prontas.push({
          ...dentro,
          m: compor(fim, dentro.m),
          camada: camada ? camada(dentro.camada) : dentro.camada,
          inicio: { m: dentro.m, camada: dentro.camada },
          movimento: feitos.get(nome),
          moldada: true,
        });
      }
      resto = fora;
    }
    return [...prontas, ...resto.map((r) => ({ ...r, moldada: true }))];
  });
  return { faces: [...ficam, ...novas], movimentos };
}

// A tira, medida a partir da reta que a atravessa: "s" vai até a ponta.
function medir({ movem, reta, sentido }: Plano) {
  const pontos = movem.flatMap(lugar);
  const h = pontos.map((p) => aoLongo(reta, p));
  const [h0, h1] = [Math.min(...h), Math.max(...h)];
  const n = soma([0, 0], normal(reta.d), sentido);
  const comprimento = Math.max(...pontos.map((p) => distancia(reta, p) * sentido));
  if (comprimento < h1 - h0) throw new ErroDobra("esta ponta é curta demais. A linha precisa atravessar uma tira comprida");
  return { h0, h1, largura: h1 - h0, comprimento, em: (s: number, x: number): P => soma(soma(reta.p, reta.d, x), n, s) };
}

// Dobra a tira em três: um terço vem para a frente e o outro vai para trás. A
// ponta continua larga, num quadrado, e os cantos dela dobram para trás.
export function afinar(plano: Plano, cantos: number) {
  const { h0, largura: L, comprimento, em } = medir(plano);
  const t = L / 3;
  const fim = comprimento - L;
  if (fim - 2 * t < EPS) throw new ErroDobra("não sobra papel para afinar entre a linha e a ponta");
  const camadas = plano.movem.map((f) => f.camada);
  const [baixo, alto] = [Math.min(...camadas), Math.max(...camadas)];
  const frente = (c: number) => alto + 1 + (alto - c) / (alto - baixo + 1);
  const tras = (c: number) => baixo - 1 - (c - baixo) / (alto - baixo + 1);

  const pedacos: Pedaco[] = [];
  for (const lado of [1, -1] as const) {
    // De fora para dentro: a beirada, e a linha do terço, em que ela gira.
    const beira = lado === 1 ? h0 + L : h0;
    const eixo = beira - lado * t;
    const gira = (s: number) => (k: number): V => {
      const a = k * Math.PI;
      const [x, y] = em(s, eixo + lado * t * Math.cos(a));
      return [x, y, lado * t * Math.sin(a)];
    };
    const camada = lado === 1 ? frente : tras;
    const por = (de: [P, P, P], movel: boolean[], s: number[], resto?: P[]) =>
      pedacos.push({ de, resto, camada, em: (k) => de.map((p, i) => (movel[i] ? gira(s[i])(k) : chato(p))) as [V, V, V] });
    const [a, b] = [t, fim - t];
    por([em(a, eixo), em(b, eixo), em(b, beira)], [false, false, true], [a, b, b], [em(a, beira)]);
    // A passagem: a beirada desce da parte larga até a parte fina.
    por([em(0, beira), em(a, eixo), em(a, beira)], [false, false, true], [0, a, a]);
    por([em(fim, beira), em(b, eixo), em(b, beira)], [false, false, true], [fim, b, b]);
    const c = L * cantos;
    if (!c) continue;
    const [q, v, w] = [em(comprimento, beira), em(comprimento - c, beira), em(comprimento, beira - lado * c)];
    const m = soma(v, menos(w, v), 0.5);
    pedacos.push({
      de: [v, w, q],
      camada: tras,
      em: (k) => {
        const [x, y] = soma(m, menos(q, m), Math.cos(k * Math.PI));
        return [chato(v), chato(w), [x, y, -tamanho(menos(q, m)) * Math.sin(k * Math.PI)]];
      },
    });
  }
  return deformar(plano.movem, plano.ficam, () => pedacos);
}

// Refaz a dobra da lombada na diagonal. A metade da frente fica, e a de trás
// aparece por baixo dela, cada vez mais, até a ponta.
export function alargar(plano: Plano, quanto: number) {
  const { h0, h1, largura: L, comprimento: C, em } = medir(plano);
  const { movem, reta } = plano;
  // Na lombada se encontram a primeira e a última camada. Na outra beirada, só
  // as pregas, que prendem camadas vizinhas.
  const lombadas = movem.flatMap((a) =>
    movem.flatMap((b): { a: Face; b: Face; h: number }[] => {
      const s = a.camada > b.camada && fronteira(a, b);
      if (!s) return [];
      const [x, y] = s.map((p) => aoLongo(reta, aplicar(a.m, p)));
      return Math.abs(x - y) < EPS * 10 && (Math.abs(x - h0) < EPS * 10 || Math.abs(x - h1) < EPS * 10) ? [{ a, b, h: x }] : [];
    })
  );
  if (!lombadas.length) throw new ErroDobra("esta ponta não tem lombada, e não dá para alargar");
  const maior = lombadas.reduce((x, y) => (y.a.camada - y.b.camada > x.a.camada - x.b.camada ? y : x));
  const base = maior.h;
  const cima = Math.abs(base - h0) < EPS * 10 ? 1 : -1;
  const pares = lombadas.filter((x) => Math.abs(x.h - base) < EPS * 10);
  const meio = (Math.min(...pares.map((x) => x.a.camada)) + Math.max(...pares.map((x) => x.b.camada))) / 2;
  // A parte que aparece embaixo segue a camada da frente em que ela está presa.
  const ordenados = pares.map((x): P => [x.b.camada, x.a.camada]).sort((x, y) => x[0] - y[0]);
  const irma = (c: number) => ordenados.reduce((x, y) => (Math.abs(y[0] - c) < Math.abs(x[0] - c) ? y : x))[1];

  const ponto = (s: number, h: number) => em(s, base + cima * h);
  const desce = L * quanto;
  const angulo = 2 * Math.atan2(desce, C);
  const girado = (s: number, h: number) => (t: number): V => {
    const a = -angulo * t;
    return chato(ponto(s * Math.cos(a) - h * Math.sin(a), s * Math.sin(a) + h * Math.cos(a)));
  };
  // Perto da linha o papel de trás se ajeita, para continuar preso ao corpo.
  const folga = Math.min(L, C / 3);
  const p = ponto(0, 0);
  const preso = chato(p);
  const girar = (a: P, b: P): Pedaco => {
    const [x, y] = [girado(...a), girado(...b)];
    return { de: [p, ponto(...a), ponto(...b)], em: (t) => [preso, x(t), y(t)] };
  };
  const topo = girado(folga, L);
  const pedacos: Pedaco[] = [
    { de: [p, ponto(C, 0), ponto(C, desce)], camada: irma, em: (t) => [preso, chato(ponto(C, 0)), girado(C, desce)(t)] },
    girar([C, L], [folga, L]),
    { de: [p, ponto(folga, L), ponto(0, L)], em: (t) => [preso, topo(t), chato(ponto(0, L))] },
  ];
  if (L - desce > EPS) pedacos.push(girar([C, desce], [C, L]));
  return deformar(movem, plano.ficam, (f) => (f.camada < meio ? pedacos : []));
}

