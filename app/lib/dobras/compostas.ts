import { ErroDobra, dividir, lugar, numerar, trechoNaReta, type Face } from "./papel";
import {
  EPS,
  aplicar,
  centroide,
  compor,
  distancia,
  escalar,
  espelho,
  inversa,
  meio,
  menos,
  mesmaMatriz,
  perto,
  retaPor,
  sobrepoe,
  soma,
  tamanho,
  unitario,
  type Matriz,
  type P,
  type Reta,
  type Segmento,
} from "./plano";
import type { Movimento } from "./roteiro";

// Dobras em que várias partes se movem juntas.

type Composta = { faces: Face[]; movimentos: Movimento[]; vinco: Segmento[]; naFolha: Segmento[] };

const comecar = (f: Face): Face => ({ ...f, inicio: { m: f.m, camada: f.camada } });

// Camada mais alta entre as faces que ficam embaixo destas.
const teto = (novas: Face[], ficam: Face[]) =>
  Math.max(-1, ...ficam.filter((f) => novas.some((g) => sobrepoe(lugar(f), lugar(g)))).map((f) => f.camada));

// ---------- puxar ----------

// Desdobra uma aba presa. As abas de cima abrem, ela sai, e as abas fecham.
export function puxar(faces: Face[], aba: string, linha: Segmento, abrindo: { aba: string; linha: Segmento }[]): Composta {
  const presa = faces.filter((f) => f.abas.includes(aba));
  if (!presa.length) throw new ErroDobra(`não achei a aba "${aba}"`);
  const reta = retaPor(...linha);
  const n = (r: Reta, doLado: Face[]): P => {
    const s = doLado.reduce((t, f) => t + distancia(r, centroide(lugar(f))), 0);
    return s > 0 ? [-r.d[1], r.d[0]] : [r.d[1], -r.d[0]];
  };

  // Cada aba de cima abre até ficar em pé, uma de cada vez, e fecha na ordem inversa.
  const k = abrindo.length;
  const fatia = 0.32 / Math.max(1, k);
  const movimentos: Movimento[] = abrindo.map(({ aba: nome, linha: l }, i) => {
    const r = retaPor(...l);
    const doLado = faces.filter((f) => f.abas.includes(nome));
    if (!doLado.length) throw new ErroDobra(`não achei a aba "${nome}"`);
    return {
      tipo: "dobra",
      a: r.p,
      n: n(r, doLado),
      z: 1,
      curva: [[i * fatia, 0], [(i + 1) * fatia, 0.5], [1 - (i + 1) * fatia, 0.5], [1 - i * fatia, 0]],
    };
  });

  const vizinha = faces.find(
    (f) => !presa.includes(f) && trechoNaReta(f, reta) && presa.some((g) => mesmaMatriz(compor(espelho(reta), g.m), f.m))
  );
  if (!vizinha) throw new ErroDobra(`a aba "${aba}" não dá para puxar, porque já está aberta`);
  const naFrente = presa[0].camada > vizinha.camada;
  movimentos.push({
    tipo: "dobra",
    a: reta.p,
    n: n(reta, presa),
    z: naFrente ? 1 : -1,
    curva: k ? [[0.32, 0], [0.68, 1]] : [[0, 0], [1, 1]],
  });

  const camada = vizinha.camada;
  const novas = faces.map((f) => {
    if (presa.includes(f)) {
      return { ...comecar(f), m: compor(espelho(reta), f.m), camada, movimento: k, abas: f.abas.filter((a) => a !== aba) };
    }
    const i = abrindo.findIndex((x) => f.abas.includes(x.aba));
    return i < 0 ? f : { ...comecar(f), movimento: i };
  });
  return { faces: numerar(novas), movimentos, vinco: [linha], naFolha: [] };
}

// ---------- achatar ----------

export type CantoPrega = {
  nome: string;
  // Ponta da prega, a beirada em que ela está, e a ponta da montanha.
  canto: P;
  beirada: Segmento;
  ombro: P;
  // Quanto anda na beirada da prega e no lado do modelo.
  tamanho: [number, number];
};

// Abre o canto de uma prega e achata. Quatro vincos se encontram em "b", e o
// ângulo entre eles faz tudo terminar plano, sem esticar o papel.
export function achatar(faces: Face[], { nome, canto, beirada, ombro, tamanho: t }: CantoPrega): Composta {
  const parte = (f: Face) => f.pregas?.[nome]?.parte;
  const cobertas = faces.filter((f) => parte(f) === "coberta");
  const fora = unitario(menos(canto, meio(...beirada)));

  // O lado do modelo que sobe a partir do canto.
  const subidas = cobertas.flatMap((f) => {
    const p = lugar(f);
    const i = p.findIndex((q) => perto(q, canto));
    return i < 0 ? [] : [p[(i + 1) % p.length], p[(i + p.length - 1) % p.length]].map((q) => unitario(menos(q, canto)));
  });
  const subida = subidas.sort((a, b) => escalar(b, fora) - escalar(a, fora)).find((d) => Math.abs(escalar(d, fora)) < 1 - EPS);
  if (!subida) throw new ErroDobra("não achei o canto da prega");
  const cima = unitario(menos(subida, [fora[0] * escalar(subida, fora), fora[1] * escalar(subida, fora)]));

  const b = soma(canto, fora, -t[0]);
  const angulo = (v: P) => Math.atan2(escalar(v, cima), escalar(v, fora));
  const direcao = (a: number): P => soma([fora[0] * Math.cos(a), fora[1] * Math.cos(a)], cima, Math.sin(a));
  // Aponta para o canto a partir da reta que sai de "b" no ângulo dado.
  const normalDe = (a: number): P => soma([fora[0] * Math.sin(a), fora[1] * Math.sin(a)], cima, -Math.cos(a));
  const lateral = angulo(menos(soma(canto, subida, t[1]), b));
  const base = angulo(menos(ombro, b));
  const entre = lateral - base;
  if (!(base > EPS && entre > EPS && t[0] < tamanho(menos(canto, meio(...beirada))))) {
    throw new ErroDobra('o canto não achata com esse "tamanho". Aumente a segunda porcentagem ou diminua a primeira');
  }
  const alturaMaxima = escalar(menos(soma(canto, subida, t[1]), b), cima) + EPS * 100;

  // Separa as faces pelos raios que saem de "b".
  const cortes: { f: Face; reta: Reta }[] = [];
  const cortar = (f: Face, a: number): [Face | null, Face | null] => {
    const reta: Reta = { p: b, d: direcao(a) };
    const [esq, dir] = dividir(f, reta);
    const dentro = escalar(normalDe(a), [-reta.d[1], reta.d[0]]) > 0 ? esq : dir;
    const resto = dentro === esq ? dir : esq;
    if (dentro && resto) cortes.push({ f: dentro, reta });
    return [dentro, resto];
  };
  // Só vale o papel perto do canto, acima da beirada da prega.
  const perto_ = (f: Face) => {
    const h = lugar(f).map((p) => escalar(menos(p, b), cima));
    return Math.min(...h) > -EPS * 100 && Math.max(...h) < alturaMaxima;
  };

  const ficam: Face[] = [];
  const grupos: Record<"lateral" | "aba" | "tira", Face[]> = { lateral: [], aba: [], tira: [] };
  for (const f of faces) {
    const p = parte(f);
    const antes = cortes.length;
    if (p === "coberta") {
      const [dentro, resto] = cortar(f, lateral);
      if (!dentro || !perto_(dentro)) {
        cortes.length = antes;
        ficam.push(f);
        continue;
      }
      if (resto) ficam.push(resto);
      const [aba, meioLateral] = cortar(dentro, entre);
      if (aba) grupos.aba.push(aba);
      if (meioLateral) grupos.lateral.push(meioLateral);
    } else if (p === "tira") {
      const [dentro, resto] = cortar(f, base);
      if (!dentro || !perto_(dentro)) {
        cortes.length = antes;
        ficam.push(f);
        continue;
      }
      if (resto) ficam.push(resto);
      grupos.tira.push(dentro);
    } else ficam.push(f);
  }
  if (!grupos.lateral.length || !grupos.aba.length || !grupos.tira.length) throw new ErroDobra("não achei o canto da prega");
  if (Math.min(...grupos.aba.map((f) => f.camada)) < Math.max(...grupos.tira.map((f) => f.camada))) {
    throw new ErroDobra("este canto da prega está do outro lado. Vire o modelo antes");
  }

  const vinco: Segmento[] = [];
  const naFolha: Segmento[] = [];
  for (const { f, reta } of cortes) {
    const s = trechoNaReta(f, reta);
    if (!s) continue;
    const v: Segmento = [soma(reta.p, reta.d, s[0]), soma(reta.p, reta.d, s[1])];
    const volta = inversa(f.m);
    vinco.push(v);
    naFolha.push([aplicar(volta, v[0]), aplicar(volta, v[1])]);
  }

  const viraLateral = espelho({ p: b, d: direcao(lateral) });
  const viraTira = espelho({ p: b, d: direcao(base) });
  // A aba acompanha a tira, mas com a face para o mesmo lado de antes.
  const viraAba: Matriz = compor(viraTira, espelho({ p: b, d: fora }));

  const levar = (lista: Face[], m: Matriz, movimento: number) =>
    lista.map((f) => ({ ...comecar(f), m: compor(m, f.m), movimento }));
  const laterais = levar(grupos.lateral, viraLateral, 0);
  const abas = [...levar(grupos.aba, viraAba, 2), ...levar(grupos.tira, viraTira, 1)];

  // Primeiro o lado, depois a aba por cima dele. A aba junta papel da parte
  // coberta e da tira: a ordem entre as folhas é a de antes da prega.
  const chao = teto(laterais, ficam);
  const maior = Math.max(...laterais.map((f) => f.camada));
  for (const f of laterais) f.camada = chao + 1 + maior - f.camada;
  const chaoAba = teto(abas, [...ficam, ...laterais]);
  const ordem = [...new Set(abas.map((f) => f.pregas![nome].camada))].sort((x, y) => x - y);
  for (const f of abas) f.camada = chaoAba + 1 + ordem.indexOf(f.pregas![nome].camada);

  const movimentos: Movimento[] = [
    { tipo: "dobra", a: b, n: normalDe(lateral), z: 1 },
    { tipo: "dobra", a: b, n: normalDe(base), z: 1, curva: curvaDaTira(lateral, base) },
    { tipo: "entre", b, u: direcao(entre), k: fora, movimentos: [0, 1] },
  ];
  return { faces: numerar([...ficam, ...laterais, ...abas]), movimentos, vinco, naFolha };
}

// Enquanto o lado gira, a tira precisa girar junto, numa medida que mantém o
// ângulo da aba entre os dois. Resolve isso ponto a ponto.
function curvaDaTira(lateral: number, base: number): P[] {
  const meio = lateral - base;
  const d = (a: number) => [Math.cos(a), Math.sin(a)];
  const n = (a: number) => [Math.sin(a), -Math.cos(a)];
  const prod = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1];
  const [seno, cosseno] = [Math.sin(base), Math.cos(base)];
  const passos = 60;
  const curva: P[] = [[0, 0]];
  let anterior = 0;
  for (let i = 1; i < passos; i++) {
    const giro = (Math.PI * i) / passos;
    const u = d(lateral).map((v, k) => cosseno * v + seno * Math.cos(giro) * n(lateral)[k]);
    const uz = seno * Math.sin(giro);
    const [x, z] = [seno * prod(u, n(base)), seno * uz];
    const alvo = Math.cos(meio) - cosseno * prod(u, d(base));
    const abertura = Math.acos(Math.max(-1, Math.min(1, alvo / (Math.hypot(x, z) || 1))));
    const centro = Math.atan2(z, x);
    const opcoes = [centro - abertura, centro + abertura].map((v) => (v < -EPS ? v + 2 * Math.PI : v));
    anterior = opcoes.reduce((a, b) => (Math.abs(b - anterior) < Math.abs(a - anterior) ? b : a));
    curva.push([i / passos, anterior / Math.PI]);
  }
  curva.push([1, 1]);
  return curva;
}

