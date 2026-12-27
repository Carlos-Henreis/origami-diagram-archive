import { dividir, ErroDobra, fronteira, lugar, numerar, trechoNaReta, type Face, type Plano } from "./papel";
import { aplicar, area, compor, distancia, EPS, espelho, inversa, mesmaMatriz, normal, perto, retaPor, sobrepoe, soma, translacao, type Matriz, type P, type Reta } from "./plano";
import { levar } from "./reversa";
import type { Movimento } from "./roteiro";

// Modelos com mais de uma peça: cortar, mover uma peça, juntar e encaixar.

type Mudanca = { faces: Face[]; movimentos: Movimento[] };

const comecar = (f: Face): Face => ({ ...f, inicio: { m: f.m, camada: f.camada } });

export function caixa(faces: Face[]): [P, P] {
  const p = faces.flatMap(lugar);
  const lado = (g: (...v: number[]) => number): P => [g(...p.map((q) => q[0])), g(...p.map((q) => q[1]))];
  return [lado(Math.min), lado(Math.max)];
}
export const centroDe = (faces: Face[]): P => {
  const [a, b] = caixa(faces);
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
};

// Gira e desloca no plano, com "arco" de altura no meio do caminho.
function passeio(centro: P, angulo: number, v: P, arco = 0): { m: Matriz; movimento: Movimento } {
  const momentos = Math.abs(angulo) > EPS || arco ? 24 : 1;
  const em = (t: number): Matriz => {
    const [c, s] = [Math.cos(angulo * t), Math.sin(angulo * t)];
    const volta: Matriz = [c, s, -s, c, 0, 0];
    return compor(translacao(soma(centro, v, t)), compor(volta, translacao([-centro[0], -centro[1]])));
  };
  const chaves = Array.from({ length: momentos + 1 }, (_, i) => {
    const m = em(i / momentos);
    return [m[0], m[2], 0, m[4], m[1], m[3], 0, m[5], 0, 0, 1, arco * Math.sin((Math.PI * i) / momentos)];
  });
  return { m: em(1), movimento: { tipo: "chaves", chaves } };
}

// ---------- cortar ----------

// Quanto cada peça se afasta do corte.
const FOLGA = 0.1;

// A primeira peça é a da esquerda, ou a de cima quando o corte é deitado.
export function cortar(faces: Face[], reta: Reta, nomes: [string, string]): Mudanca {
  const n = normal(reta.d);
  const primeira = Math.abs(n[0]) > EPS * 10 ? n[0] < 0 : n[1] > 0;
  const lados = [1, -1].map((s) => passeio([0, 0], 0, soma([0, 0], n, s * FOLGA)));
  const novas = faces.flatMap((f) =>
    dividir(f, reta).flatMap((parte, i) =>
      parte ? [{ ...comecar(parte), peca: nomes[(i === 0) === primeira ? 0 : 1], m: compor(lados[i].m, f.m), movimento: i }] : []
    )
  );
  if (new Set(novas.map((f) => f.peca)).size < 2) throw new ErroDobra("o corte não passa pelo papel");
  return { faces: novas, movimentos: lados.map((l) => l.movimento) };
}

// ---------- mover uma peça ----------

export function girarPeca(faces: Face[], peca: string, angulo: number): Mudanca {
  const minhas = faces.filter((f) => f.peca === peca);
  const { m, movimento } = passeio(centroDe(minhas), (-angulo * Math.PI) / 180, [0, 0]);
  return {
    faces: faces.map((f) => (f.peca === peca ? { ...comecar(f), m: compor(m, f.m), movimento: 0 } : f)),
    movimentos: [movimento],
  };
}

export function virarPeca(faces: Face[], peca: string, eixo: "horizontal" | "vertical"): Mudanca {
  const minhas = faces.filter((f) => f.peca === peca);
  const p = centroDe(minhas);
  const reta: Reta = { p, d: eixo === "horizontal" ? [0, 1] : [1, 0] };
  const r = espelho(reta);
  const soma_ = Math.max(...minhas.map((f) => f.camada)) + Math.min(...minhas.map((f) => f.camada));
  return {
    faces: numerar(
      faces.map((f) =>
        f.peca === peca ? { ...comecar(f), m: compor(r, f.m), camada: soma_ - f.camada, movimento: 0 } : f
      )
    ),
    movimentos: [{ tipo: "dobra", a: p, n: normal(reta.d), z: 1 }],
  };
}

// Põe uma peça em cima da outra, e o conjunto no meio da tela.
export function juntar(faces: Face[], peca: string, em: string, alvo?: P): Mudanca {
  const [minhas, base] = [peca, em].map((x) => faces.filter((f) => f.peca === x));
  const destino = centroDe(base);
  const meu = centroDe(minhas);
  const para = alvo ?? destino;
  const sobe = passeio([0, 0], 0, [para[0] - meu[0] - destino[0], para[1] - meu[1] - destino[1]], 0.2);
  const vai = passeio([0, 0], 0, [-destino[0], -destino[1]]);
  const teto = Math.max(...faces.map((f) => f.camada)) + 1;
  return {
    faces: numerar(
      faces.map((f) =>
        f.peca === peca
          ? { ...comecar(f), m: compor(sobe.m, f.m), camada: f.camada + teto, movimento: 0 }
          : { ...comecar(f), m: compor(vai.m, f.m), movimento: 1 }
      )
    ),
    movimentos: [sobe.movimento, vai.movimento],
  };
}

// Cruza duas peças que se travam: a barra de uma passa por baixo das pontas
// soltas da outra. "camadas" diz quantas, contando da frente, são das pontas.
// Elas levantam, a peça desce no vão, e elas baixam por cima.
export function travar(faces: Face[], peca: string, em: string, camadas: number): Mudanca & { inteiras: Face[] } {
  const quais = [em, peca];
  const partes = quais.map((x) => {
    const minhas = faces.filter((f) => f.peca === x);
    const meio = centroDe(minhas);
    const e = 0.01;
    const quadradinho: P[] = [[-e, -e], [e, -e], [e, e], [-e, e]].map((v) => soma(meio, v as P));
    const noMeio = minhas.filter((f) => sobrepoe(lugar(f), quadradinho));
    const alturas = [...new Set(noMeio.map((f) => f.camada))].sort((a, b) => b - a);
    if (alturas.length <= camadas) throw new ErroDobra(`no meio da peça "${x}" só há ${alturas.length} camadas. Em "camadas" vão só as das pontas soltas`);
    const limite = alturas[camadas - 1];
    const barra = caixa(noMeio.filter((f) => f.camada === alturas[camadas])).map((q) => [q[0] - meio[0], q[1] - meio[1]] as P);
    const [larga, alta] = [0, 1].map((k) => Math.max(-barra[0][k], barra[1][k]));
    return { minhas, meio, limite, deitada: larga > alta, largura: Math.min(larga, alta) };
  });
  const [a, b] = partes;
  if (a.deitada === b.deitada) throw new ErroDobra('as duas peças estão no mesmo sentido. Gire uma delas 90° antes de "juntar"');

  // As pontas de uma levantam rente à barra da outra.
  const suave = (t: number, de: number, ate: number) => {
    const x = Math.min(1, Math.max(0, (t - de) / (ate - de)));
    return x * x * (3 - 2 * x);
  };
  const movimentos: Movimento[] = [];
  const soltas: Face[] = [];
  const inteiras: Face[] = [];
  const total = Math.max(...faces.map((f) => f.camada)) + 1;
  partes.forEach((parte, i) => {
    const { minhas, meio, limite, deitada } = parte;
    const vao = partes[1 - i].largura;
    const d: P = deitada ? [0, 1] : [1, 0];
    const n: P = deitada ? [1, 0] : [0, 1];
    // A peça de baixo só vai para o centro. A outra vem por cima e desce.
    const caminho = (t: number) => {
      const anda = i === 0 ? suave(t, 0, 0.5) : suave(t, 0.12, 0.5);
      const alto = i === 0 ? 0 : 0.35 * (suave(t, 0, 0.25) - suave(t, 0.5, 0.7));
      return [-meio[0] * anda, -meio[1] * anda, alto];
    };
    const primeiro = movimentos.length;
    const momentos = Array.from({ length: 49 }, (_, k) => k / 48);
    movimentos.push({ tipo: "chaves", chaves: momentos.map((t) => {
      const [x, y, z] = caminho(t);
      return [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
    }) });
    for (const s of [1, -1]) {
      const base = soma(meio, n, s * vao);
      movimentos.push({ tipo: "chaves", chaves: momentos.map((t) => {
        const giro = (Math.PI / 2) * (suave(t, 0, 0.25) - suave(t, 0.72, 1));
        const [c, sen] = [Math.cos(giro), Math.sin(giro)];
        const m = levar(base, d, soma([0, 0], n, -s), [d[0], d[1], 0], [-s * n[0] * c, -s * n[1] * c, sen]);
        const v = caminho(t);
        [3, 7, 11].forEach((k, j) => (m[k] += v[j]));
        return m;
      }) });
    }
    const m = translacao([-meio[0], -meio[1]]);
    for (const f of minhas) {
      const ponta = f.camada >= limite;
      const camada = f.camada + (ponta ? 2 * total : 0) + i * total;
      const nova = (g: Face, movimento: number): Face => ({ ...g, m: compor(m, g.m), camada, inicio: { m: g.m, camada }, movimento });
      inteiras.push(nova(f, primeiro));
      if (!ponta) {
        soltas.push(nova(f, primeiro));
        continue;
      }
      // Corta a face nas duas linhas em que as pontas levantam.
      const [perto, longe] = dividir(f, { p: soma(meio, n, vao), d });
      const [cima, resto] = distancia({ p: soma(meio, n, vao), d }, soma(meio, n, 9)) > 0 ? [perto, longe] : [longe, perto];
      const corte = { p: soma(meio, n, -vao), d };
      const doisLados = resto ? dividir(resto, corte) : [null, null];
      const [centro, baixo] = distancia(corte, meio) > 0 ? doisLados : [doisLados[1], doisLados[0]];
      for (const g of [cima, baixo]) if (g) soltas.push(nova(g, primeiro));
      if (!centro) continue;
      // De qual ponta é cada pedaço: as duas se encontram no meio.
      const eixo = { p: meio, d };
      const lados = dividir(centro, eixo);
      const positivo = distancia(eixo, soma(meio, n)) > 0 ? 0 : 1;
      lados.forEach((g, k) => g && soltas.push(nova(g, primeiro + (k === positivo ? 1 : 2))));
    }
  });
  return { faces: numerar(soltas), inteiras: numerar(inteiras), movimentos };
}

// Peças iguais são dobradas uma vez só. As cópias saem de trás da primeira, e
// todas ficam lado a lado.
export function copiar(faces: Face[], nomes: string[]): Mudanca {
  const [min, max] = caixa(faces);
  const passo = Math.max(max[0] - min[0], max[1] - min[1]) * 1.15;
  const meio = centroDe(faces);
  const total = Math.max(...faces.map((f) => f.camada)) + 1;
  const vai = nomes.map((_, i) => passeio([0, 0], 0, [(i - (nomes.length - 1) / 2) * passo - meio[0], -meio[1]]));
  return {
    faces: numerar(nomes.flatMap((peca, i) => faces.map((f): Face => {
      const camada = f.camada + (nomes.length - 1 - i) * total;
      return { ...f, peca, m: compor(vai[i].m, f.m), camada, inicio: { m: f.m, camada }, movimento: i };
    }))),
    movimentos: vai.map((v) => v.movimento),
  };
}

// ---------- posicionar ----------

export type Lugar = { em: P; angulo: number; virar: boolean };

// A peça girada e virada em volta do próprio meio, com o meio da caixa em (0, 0).
function pousada(minhas: Face[], { angulo, virar }: Lugar) {
  const c = centroDe(minhas);
  const t = (-angulo * Math.PI) / 180;
  const giro: Matriz = [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0];
  const m = compor(giro, compor(virar ? [-1, 0, 0, 1, 0, 0] : [1, 0, 0, 1, 0, 0], translacao([-c[0], -c[1]])));
  const [a, b] = caixa(minhas.map((f) => ({ ...f, m: compor(m, f.m) })));
  return { desvio: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as P, meia: [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2] as P };
}

// Onde cada peça fica no modelo pronto. "em" conta em partes do modelo inteiro,
// que por sua vez depende das peças: ele é o menor que cabe todas.
export function planta(faces: Face[], lugares: Map<string, Lugar>): Map<string, P> {
  const pousos = [...lugares].map(([peca, l]) => ({ peca, l, ...pousada(faces.filter((f) => f.peca === peca), l) }));
  const lado = [0, 1].map((k) =>
    Math.max(...pousos.map(({ l, meia }) => Math.max(meia[k] / Math.max(EPS, l.em[k]), meia[k] / Math.max(EPS, 1 - l.em[k]))))
  );
  return new Map(pousos.map(({ peca, l }) => [peca, [(l.em[0] - 0.5) * lado[0], (0.5 - l.em[1]) * lado[1]] as P]));
}

// As peças prontas saem do meio e se espalham em volta do lugar da montagem,
// cada uma para o lado em que ela vai ficar.
export function reunir(faces: Face[], alvos: Map<string, P>, lugares: Map<string, Lugar>): Mudanca {
  const nomes = [...new Set(faces.map((f) => f.peca!))];
  const peca = (x: string) => faces.filter((f) => f.peca === x);
  const folga = 0.05;
  const ocupados: { c: P; meia: P }[] = [];
  const pronto = nomes.flatMap((x) => {
    const [alvo, l] = [alvos.get(x), lugares.get(x)];
    return alvo && l ? [{ c: alvo, meia: pousada(peca(x), l).meia }] : [];
  });
  const bate = (c: P, meia: P) => [...pronto, ...ocupados].some((o) => [0, 1].every((k) => Math.abs(c[k] - o.c[k]) < meia[k] + o.meia[k] + folga));
  const movimentos: Movimento[] = [];
  const total = Math.max(...faces.map((f) => f.camada)) + 1;
  const novas = nomes.flatMap((x, i) => {
    const minhas = peca(x);
    const [a, b] = caixa(minhas);
    const meia: P = [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2];
    const alvo = alvos.get(x) ?? [0, 0];
    const longe = Math.hypot(...alvo);
    const d: P = longe > EPS ? [alvo[0] / longe, alvo[1] / longe] : [0, 1];
    let c: P = alvo;
    for (let r = longe; bate(c, meia); r += 0.02) c = [d[0] * r, d[1] * r];
    ocupados.push({ c, meia });
    const centro = centroDe(minhas);
    // Antes, todas no meio. O caminho é reto, e as camadas não se misturam.
    const comeco = translacao([-centro[0], -centro[1]]);
    const { m, movimento } = passeio([0, 0], 0, c);
    movimentos.push(movimento);
    return minhas.map((f): Face => {
      const [antes, camada] = [compor(comeco, f.m), f.camada + (nomes.length - 1 - i) * total];
      return { ...f, m: compor(m, antes), camada, inicio: { m: antes, camada }, movimento: i };
    });
  });
  return { faces: numerar(novas), movimentos };
}

// Leva a peça pelo ar até o lugar dela, girando e virando no caminho.
export function posicionar(faces: Face[], peca: string, lugar_: Lugar, alvo: P): Mudanca {
  const minhas = faces.filter((f) => f.peca === peca);
  const c = centroDe(minhas);
  const { desvio } = pousada(minhas, lugar_);
  const fim: P = [alvo[0] - desvio[0], alvo[1] - desvio[1]];
  const [a, b] = caixa(minhas);
  const alto = (lugar_.virar ? (b[0] - a[0]) / 2 : 0) + 0.12;
  const giro = (-lugar_.angulo * Math.PI) / 180;
  const em = (t: number) => {
    const [cz, sz] = [Math.cos(giro * t), Math.sin(giro * t)];
    const v = lugar_.virar ? Math.PI * t : 0;
    const [cv, sv] = [Math.cos(v), Math.sin(v)];
    const [x, y] = [c[0] + (fim[0] - c[0]) * t, c[1] + (fim[1] - c[1]) * t];
    const l = [
      [cz * cv, -sz, cz * sv],
      [sz * cv, cz, sz * sv],
      [-sv, 0, cv],
    ];
    return l.flatMap((r, k) => [...r, [x, y, alto * Math.sin(Math.PI * t)][k] - r[0] * c[0] - r[1] * c[1]]);
  };
  const m = em(1);
  const plana: Matriz = [m[0], m[4], m[1], m[5], m[3], m[7]];
  const [baixo, cima] = [Math.min, Math.max].map((g) => g(...minhas.map((f) => f.camada)));
  return {
    faces: numerar(
      faces.map((f) =>
        f.peca === peca ? { ...comecar(f), m: compor(plana, f.m), camada: lugar_.virar ? baixo + cima - f.camada : f.camada, movimento: 0 } : f
      )
    ),
    movimentos: [{ tipo: "chaves", chaves: Array.from({ length: 49 }, (_, i) => em(i / 48)) }],
  };
}

// ---------- encaixar ----------

const MOMENTOS = 48;
const TIRAS = 5;

// Dobra a ponta e a enfia num bolso. A ponta vai em tiras finas, que curvam
// como papel de verdade: cada uma é rígida, então nada estica.
export function encaixar({ movem, ficam, reta, sentido }: Plano, bolso: string | undefined, nome?: string): Mudanca & { faces: Face[]; tiras: Face[]; aproximado?: boolean } {
  const n = soma([0, 0], normal(reta.d), sentido);
  const longe = (p: P) => distancia(reta, p) * sentido;
  const r = espelho(reta);
  const pouso = movem.map((f) => ({ ...f, m: compor(r, f.m) }));
  const tocam = (f: Face, quem: Face[]) => quem.some((g) => sobrepoe(lugar(f), lugar(g)));

  // Sem "bolso", a ponta entra no vão logo acima dela: a tampa é o papel da
  // frente que termina na própria dobra. Só contam as camadas que atravessam a
  // dobra, e não os cantos que já estavam dobrados em cima da ponta.
  const atravessa = (f: Face) =>
    ficam.some((g) => {
      const s = mesmaMatriz(f.m, g.m) && fronteira(f, g);
      return s && s.every((p) => Math.abs(distancia(reta, aplicar(f.m, p))) < EPS * 100);
    });
  const saida = Math.max(...movem.filter(atravessa).map((f) => f.camada));
  const chamada = (f: Face) => (bolso === undefined ? f.camada > saida : f.abas.includes(bolso));
  const chamadas = ficam.filter((f) => chamada(f) && tocam(f, pouso));
  const outras = ficam.filter((f) => !chamada(f) && tocam(f, pouso));
  const donas = new Set(chamadas.map((f) => f.peca));
  // A parte da aba que ficou atrás da própria peça não faz bolso.
  let tampa = chamadas.filter((f) => outras.every((g) => !donas.has(g.peca) || !sobrepoe(lugar(f), lugar(g)) || g.camada < f.camada));
  if (!tampa.length) throw new ErroDobra(bolso === undefined ? 'a ponta não sai de um bolso. Diga em qual ela entra, em "bolso"' : `a ponta não chega ao bolso "${bolso}"`);

  // A boca do bolso: a beirada dele mais perto do vinco.
  if (bolso === undefined && !tampa.some((f) => trechoNaReta(f, reta))) throw new ErroDobra('a ponta não sai de um bolso. Diga em qual ela entra, em "bolso"');
  const alturas = tampa.flatMap(lugar).map((p) => -longe(p));
  const beirada = Math.min(...alturas);
  // A própria dobra pode ser a boca. Aí a ponta entra entre as camadas da aba.
  const naDobra = Math.abs(beirada) < EPS * 100;
  const fundo = Math.max(...movem.flatMap(lugar).map(longe));
  // Sem folga até a boca, a ponta faz uma curva bem fechada para entrar.
  const boca = naDobra ? fundo * 0.12 : beirada;
  if (boca > fundo - EPS * 100) throw new ErroDobra(`a ponta não chega ao bolso "${bolso}"`);
  if (alturas.filter((h) => h < beirada + EPS * 100).length < 2 || beirada < -EPS * 100) {
    throw new ErroDobra(`por enquanto, a boca do bolso "${bolso}" precisa ser paralela à dobra da ponta`);
  }

  if (naDobra && bolso !== undefined) tampa = metadeDeCima(tampa, reta);
  if (!tampa.length) throw new ErroDobra(`a aba "${bolso}" não tem boca aberta na dobra. Ela precisa ter duas camadas soltas ali`);

  const cortes = [
    ...Array.from({ length: TIRAS }, (_, i) => (boca * i) / TIRAS),
    ...Array.from({ length: TIRAS + 1 }, (_, i) => boca + ((fundo - boca) * i) / TIRAS),
  ];
  // As faces entre duas distâncias do vinco, ainda no lugar de antes.
  const faixa = (de: number, ate: number) =>
    movem.flatMap((f) => {
      const corta = (g: Face | null, d: number, depois: boolean) =>
        g && dividir(g, { p: soma(reta.p, n, d), d: reta.d })[(sentido === 1) === depois ? 0 : 1];
      const g = corta(corta(f, de, true), ate, false);
      return g ? [g] : [];
    });

  // Por fora, a ponta fica em cima de tudo. No bolso, logo abaixo da tampa.
  const teto = Math.min(...tampa.map((f) => f.camada));
  const chao = (lista: Face[]) =>
    Math.max(-1, ...ficam.filter((f) => !tampa.includes(f) && tocam(f, lista)).map((f) => f.camada));
  const vira = (lista: Face[]) => lista.map((f) => ({ ...f, m: compor(r, f.m) }));
  const [fora, dentro] = [chao(vira(faixa(0, boca))), chao(vira(faixa(boca, fundo)))];
  if (dentro >= teto) throw new ErroDobra(`o bolso "${bolso}" já está ocupado, ou não está na frente`);
  const ordem = [...new Set(movem.map((f) => f.camada))].sort((a, b) => b - a);
  const camada = (f: Face, longeDaBoca: boolean) => {
    const noBolso = naDobra || longeDaBoca;
    const k = (ordem.indexOf(f.camada) + 1) / (ordem.length + 1);
    return noBolso ? dentro + (teto - dentro) * k : fora + k;
  };

  // Direção de cada tira: meia volta no começo, zero quando pousa.
  const meio = cortes.slice(0, -1).map((c, i) => (c + cortes[i + 1]) / 2);
  const largura = cortes.slice(0, -1).map((c, i) => cortes[i + 1] - c);
  const arco = (dentroDoBolso: number) => {
    const solto = fundo - dentroDoBolso;
    // Arco de comprimento "solto" entre o vinco e a boca.
    let [a, b] = [0, Math.PI];
    for (let i = 0; i < 40; i++) {
      const x = (a + b) / 2;
      if ((x < 1e-9 ? 1 : Math.sin(x) / x) > boca / solto) a = x;
      else b = x;
    }
    const direcoes = meio.map((s) => (s < solto ? a * (1 - (2 * s) / solto) : 0));
    // Inclina o arco até a ponta tocar o papel de baixo.
    let [x, y] = [-1, 1];
    const altura = (k: number) => direcoes.reduce((s, d, i) => s + largura[i] * Math.sin(meio[i] < solto ? d + k : 0), 0);
    for (let i = 0; i < 40; i++) {
      const k = (x + y) / 2;
      if (altura(k) > 0) y = k;
      else x = k;
    }
    return direcoes.map((d, i) => (meio[i] < solto ? d + (x + y) / 2 : 0));
  };
  const chegada = arco((fundo - boca) * 0.02);
  const momentos = naDobra ? MOMENTOS / 2 : MOMENTOS;
  const poses = Array.from({ length: momentos + 1 }, (_, i) => {
    const t = i / momentos;
    if (naDobra) {
      // Espera a boca abrir, entra, e pousa antes de ela fechar.
      const [a, b] = [Math.min(1, Math.max(0, (t - 0.12) / 0.38)), Math.min(1, Math.max(0, (t - 0.5) / 0.38))];
      if (b >= 1) return chegada.map(() => 0);
      return b > 0 ? arco((fundo - boca) * (0.02 + 0.98 * b)) : chegada.map((d) => Math.PI + (d - Math.PI) * a);
    }
    if (t < 0.5) return chegada.map((d) => Math.PI + (d - Math.PI) * 2 * t);
    if (i === momentos) return chegada.map(() => 0);
    return arco((fundo - boca) * (0.02 + 0.98 * (2 * t - 1)));
  });

  const movimentos = meio.map((_, i): Movimento => ({
    tipo: "chaves",
    chaves: poses.map((direcoes) => {
      let [x, z] = [0, 0];
      for (let k = 0; k < i; k++) {
        x += largura[k] * Math.cos(direcoes[k]);
        z += largura[k] * Math.sin(direcoes[k]);
      }
      const b = soma(reta.p, n, cortes[i]);
      const [c, s] = [Math.cos(direcoes[i]), Math.sin(direcoes[i])];
      const m = levar(b, reta.d, n, [reta.d[0], reta.d[1], 0], [-n[0] * c, -n[1] * c, s]);
      const onde = soma(reta.p, n, -x);
      m[3] += onde[0] - b[0];
      m[7] += onde[1] - b[1];
      m[11] += z;
      return m;
    }),
  }));

  const mover = (lista: Face[], noBolso: boolean, movimento?: number) =>
    lista.map((f): Face => ({ ...comecar(f), m: compor(r, f.m), camada: camada(f, noBolso), movimento, abas: nome ? [...f.abas, nome] : f.abas }));
  const tiras = meio.flatMap((s, i) => mover(faixa(cortes[i], cortes[i + 1]), s > boca, i));
  const inteiras = naDobra ? mover(movem, true) : [...mover(faixa(0, boca), false), ...mover(faixa(boca, fundo), true)];
  // As duas listas têm as mesmas camadas, então a numeração sai igual.
  const faces = numerar([...ficam, ...inteiras]);
  if (!naDobra) return { tiras: numerar([...ficam, ...tiras]), faces, movimentos };
  const aberta = abrirBoca(tampa, reta, n, movimentos);
  return { tiras: numerar([...ficam.filter((f) => !tampa.includes(f)), ...aberta, ...tiras]), faces, movimentos, aproximado: true };
}

// As camadas da aba que ficam por cima da boca: a primeira separação, de baixo
// para cima, em que as duas partes não estão emendadas na linha da dobra.
function metadeDeCima(aba: Face[], reta: Reta): Face[] {
  const camadas = [...new Set(aba.map((f) => f.camada))].sort((a, b) => a - b);
  const naReta = (a: Face, b: Face) => {
    const s = fronteira(a, b);
    return s !== null && s.every((p) => Math.abs(distancia(reta, aplicar(a.m, p))) < EPS * 100);
  };
  for (const c of camadas.slice(0, -1)) {
    const [baixo, cima] = [aba.filter((f) => f.camada <= c), aba.filter((f) => f.camada > c)];
    if (!baixo.some((a) => cima.some((b) => naReta(a, b)))) return cima;
  }
  return [];
}

// Levanta o meio da boca. As outras beiradas não saem do lugar, então cada
// face abre em leque a partir desse ponto e estica um pouco enquanto isso.
function abrirBoca(cima: Face[], reta: Reta, n: P, movimentos: Movimento[]): Face[] {
  const trechos = cima.flatMap((f) => trechoNaReta(f, reta) ?? []);
  const [a, b] = [Math.min(...trechos), Math.max(...trechos)];
  // Quando a tampa tem papel que não chega à boca, ele termina num canto dela.
  // Esse canto é o que está solto, e é ele que levanta.
  const pontas = [a, b].map((t) => soma(reta.p, reta.d, t));
  const solto = pontas.find((p) => cima.some((f) => !trechoNaReta(f, reta) && lugar(f).some((q) => perto(p, q))));
  const meio = solto ?? soma(reta.p, reta.d, (a + b) / 2);
  const [alto, recua] = [(b - a) * 0.26, (b - a) * 0.14];
  return cima.flatMap((f) => {
    if (solto ? !lugar(f).some((q) => perto(solto, q)) : !trechoNaReta(f, reta)) return [f];
    const naFolha = aplicar(inversa(f.m), meio);
    return f.o.flatMap((p, i): Face[] => {
      const q = f.o[(i + 1) % f.o.length];
      if (Math.abs(area([naFolha, p, q])) < EPS) return [];
      const lado = retaPor(aplicar(f.m, p), aplicar(f.m, q));
      const h = distancia(lado, meio);
      const [d0, d1] = normal(lado.d);
      movimentos.push({
        tipo: "chaves",
        chaves: Array.from({ length: MOMENTOS / 2 + 1 }, (_, k) => {
          const t = (k * 2) / MOMENTOS;
          const x = Math.min(1, t / 0.2, (1 - t) / 0.14);
          const g = x * x * (3 - 2 * x);
          // Quanto cada ponto acompanha o meio: 1 nele e 0 na beirada oposta.
          const [px, py, k0] = [d0 / h, d1 / h, -(d0 * lado.p[0] + d1 * lado.p[1]) / h];
          const s = [-n[0] * recua * g, -n[1] * recua * g, alto * g];
          return [0, 1, 2].flatMap((l) => [(l === 0 ? 1 : 0) + s[l] * px, (l === 1 ? 1 : 0) + s[l] * py, 0, s[l] * k0]);
        }),
      });
      return [{ ...f, o: [naFolha, p, q], movimento: movimentos.length - 1 }];
    });
  });
}

export const espelhada = (faces: Face[], peca: string): string | undefined => {
  const [a, b] = caixa(faces.filter((f) => f.peca === peca));
  const nomes = [...new Set(faces.map((f) => f.peca))];
  return nomes.find((x) => {
    const [c, d] = caixa(faces.filter((f) => f.peca === x));
    return [c[0] + b[0], d[0] + a[0], c[1] - a[1], d[1] - b[1]].every((v) => Math.abs(v) < EPS * 100);
  });
};

