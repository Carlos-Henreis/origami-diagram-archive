import { ErroDobra, dividir, lugar, numerar, type Face, type Plano } from "./papel";
import {
  EPS,
  compor,
  distancia,
  espelho,
  normal,
  sobrepoe,
  soma,
  translacao,
  type Matriz,
  type P,
  type Reta,
} from "./plano";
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

// ---------- encaixar ----------

const MOMENTOS = 48;
const TIRAS = 5;

// Dobra a ponta e a enfia num bolso. A ponta vai em tiras finas, que curvam
// como papel de verdade: cada uma é rígida, então nada estica.
export function encaixar({ movem, ficam, reta, sentido }: Plano, bolso: string): Mudanca & { faces: Face[]; tiras: Face[] } {
  const n = soma([0, 0], normal(reta.d), sentido);
  const longe = (p: P) => distancia(reta, p) * sentido;
  const r = espelho(reta);
  const pouso = movem.map((f) => ({ ...f, m: compor(r, f.m) }));
  const tocam = (f: Face, quem: Face[]) => quem.some((g) => sobrepoe(lugar(f), lugar(g)));

  const chamadas = ficam.filter((f) => f.abas.includes(bolso) && tocam(f, pouso));
  const outras = ficam.filter((f) => !f.abas.includes(bolso) && tocam(f, pouso));
  const donas = new Set(chamadas.map((f) => f.peca));
  // A parte da aba que ficou atrás da própria peça não faz bolso.
  const tampa = chamadas.filter((f) => outras.every((g) => !donas.has(g.peca) || !sobrepoe(lugar(f), lugar(g)) || g.camada < f.camada));
  if (!tampa.length) throw new ErroDobra(`a ponta não chega ao bolso "${bolso}"`);

  // A boca do bolso: a beirada dele mais perto do vinco.
  const alturas = tampa.flatMap(lugar).map((p) => -longe(p));
  const boca = Math.min(...alturas);
  const fundo = Math.max(...movem.flatMap(lugar).map(longe));
  if (boca > fundo - EPS * 100) throw new ErroDobra(`a ponta não chega ao bolso "${bolso}"`);
  if (alturas.filter((h) => h < boca + EPS * 100).length < 2 || boca < EPS) {
    throw new ErroDobra(`por enquanto, a boca do bolso "${bolso}" precisa ser paralela à dobra da ponta`);
  }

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
  const camada = (f: Face, noBolso: boolean) => {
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
  const poses = Array.from({ length: MOMENTOS + 1 }, (_, i) => {
    const t = i / MOMENTOS;
    if (t < 0.5) return chegada.map((d) => Math.PI + (d - Math.PI) * 2 * t);
    if (i === MOMENTOS) return chegada.map(() => 0);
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
    lista.map((f): Face => ({ ...comecar(f), m: compor(r, f.m), camada: camada(f, noBolso), movimento }));
  const tiras = meio.flatMap((s, i) => mover(faixa(cortes[i], cortes[i + 1]), s > boca, i));
  const inteiras = [...mover(faixa(0, boca), false), ...mover(faixa(boca, fundo), true)];
  // As duas listas têm as mesmas camadas, então a numeração sai igual.
  return { tiras: numerar([...ficam, ...tiras]), faces: numerar([...ficam, ...inteiras]), movimentos };
}

export const espelhada = (faces: Face[], peca: string): string | undefined => {
  const [a, b] = caixa(faces.filter((f) => f.peca === peca));
  const nomes = [...new Set(faces.map((f) => f.peca))];
  return nomes.find((x) => {
    const [c, d] = caixa(faces.filter((f) => f.peca === x));
    return [c[0] + b[0], d[0] + a[0], c[1] - a[1], d[1] - b[1]].every((v) => Math.abs(v) < EPS * 100);
  });
};

