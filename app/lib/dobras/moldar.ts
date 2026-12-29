import { levarTriangulo, type V } from "./movimento";
import { ErroDobra, dividir, fronteira, lugar, type Face, type Plano } from "./papel";
import { EPS, aoLongo, aplicar, area, compor, distancia, normal, retaPor, soma, type Matriz, type P, type Reta } from "./plano";
import type { Movimento } from "./roteiro";

// Dobras que não atravessam o papel de beirada a beirada.
//
// A folha é cortada em triângulos, e cada um vai para o seu lugar. As dobras são
// exatas. Só o papel em volta das pontas da dobra estica um pouco.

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
          const [a, b]: (Face | null)[] = dividir(dentro, retaPor(cantos[i], cantos[(i + 1) % cantos.length]), 1e-10);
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

// Uma dobra comum que não vai de beirada a beirada: ela para em dois pontos, e
// nas pontas o papel se ajeita num triângulo.
export function dobrarEntre(faces: Face[], reta: Reta, sentido: 1 | -1, [a, b]: P, tipo: "vale" | "montanha") {
  const n = soma([0, 0], normal(reta.d), sentido);
  const em = (t: number, h: number): P => soma(soma(reta.p, reta.d, t), n, h);
  const pega = (f: Face) => {
    const p = lugar(f).map((x) => [aoLongo(reta, x), distancia(reta, x) * sentido]);
    return Math.max(...p.map((x) => x[1])) > EPS * 10 && Math.max(...p.map((x) => x[0])) > a + EPS && Math.min(...p.map((x) => x[0])) < b - EPS;
  };
  const movem = faces.filter(pega);
  if (!movem.length) throw new ErroDobra("a dobra não passa por nenhum papel");
  const altura = Math.max(
    ...movem.flatMap((f) => {
      const meio = dividir(f, { p: em(a, 0), d: n }).flatMap((x) => (x ? dividir(x, { p: em(b, 0), d: n }) : []));
      return meio.flatMap((x) => (x && lugar(x).every((p) => aoLongo(reta, p) > a - EPS * 10 && aoLongo(reta, p) < b + EPS * 10) ? lugar(x).map((p) => distancia(reta, p) * sentido) : []));
    })
  );
  if (b - a < 2 * altura + EPS) throw new ErroDobra('"entre" é curto demais para a largura do papel que dobra');
  const camadas = faces.map((f) => f.camada);
  const [baixo, alto] = [Math.min(...camadas), Math.max(...camadas)];
  const z = tipo === "vale" ? 1 : -1;
  const camada = (c: number) => (z === 1 ? alto + 1 + (alto - c) / (alto - baixo + 1) : baixo - 1 - (c - baixo) / (alto - baixo + 1));
  const gira = (t: number) => (k: number): V => {
    const [x, y] = em(t, altura * Math.cos(k * Math.PI));
    return [x, y, z * altura * Math.sin(k * Math.PI)];
  };
  const [c, d] = [a + altura, b - altura];
  const [gc, gd] = [gira(c), gira(d)];
  const pedacos: Pedaco[] = [
    { de: [em(c, 0), em(d, 0), em(d, altura)], resto: [em(c, altura)], camada, em: (k) => [chato(em(c, 0)), chato(em(d, 0)), gd(k)] },
    { de: [em(a, altura), em(c, 0), em(c, altura)], camada, em: (k) => [chato(em(a, altura)), chato(em(c, 0)), gc(k)] },
    { de: [em(b, altura), em(d, 0), em(d, altura)], camada, em: (k) => [chato(em(b, altura)), chato(em(d, 0)), gd(k)] },
  ];
  return deformar(movem, faces.filter((f) => !movem.includes(f)), () => pedacos);
}

// Abre a dobra da lombada numa ponta e dobra de novo na diagonal. A metade da
// frente fica, e a de trás aparece por baixo dela, cada vez mais, até a ponta.
export function refazer(plano: Plano) {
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
  if (!lombadas.length) throw new ErroDobra("esta ponta não tem lombada, e não dá para refazer a dobra");
  const maior = lombadas.reduce((x, y) => (y.a.camada - y.b.camada > x.a.camada - x.b.camada ? y : x));
  const base = maior.h;
  const cima = Math.abs(base - h0) < EPS * 10 ? 1 : -1;
  const pares = lombadas.filter((x) => Math.abs(x.h - base) < EPS * 10);
  const meio = (Math.min(...pares.map((x) => x.a.camada)) + Math.max(...pares.map((x) => x.b.camada))) / 2;
  // A parte que aparece embaixo segue a camada da frente em que ela está presa.
  const ordenados = pares.map((x): P => [x.b.camada, x.a.camada]).sort((x, y) => x[0] - y[0]);
  const irma = (c: number) => ordenados.reduce((x, y) => (Math.abs(y[0] - c) < Math.abs(x[0] - c) ? y : x))[1];

  const ponto = (s: number, h: number) => em(s, base + cima * h);
  const desce = L;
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
  return { ...deformar(movem, plano.ficam, (f) => (f.camada < meio ? pedacos : [])), linha: [p, ponto(C, desce)] as [P, P] };
}

