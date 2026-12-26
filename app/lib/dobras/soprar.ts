import { ErroDobra, dividir, lugar, type Face } from "./papel";
import { SEM_SOPRO, acharParedes, type Parede } from "./paredes";
import {
  EPS,
  aplicar,
  area,
  centroide,
  contem,
  distancia,
  menos,
  mesmaMatriz,
  mesmaReta,
  perto,
  recortar,
  retaPor,
  soma,
  tamanho,
  type P,
  type Reta,
  type Segmento,
} from "./plano";

// O sopro. O modelo dobrado vira uma malha de triângulos que não esticam, e o
// ar empurra por dentro só a bolsa fechada. Tudo sai das dobras: a malha não
// sabe em que forma vai chegar.

// Um pedaço da folha aberta: três nós, de que face saiu e quantas camadas fica para fora.
export type Pedaco = { nos: [number, number, number]; o: [P, P, P]; frente: 1 | -1; sobra: number; face: number };
type Aresta = { a: number; b: number; comprimento: number; vinco: boolean; tipo: 0 | 1 | -1; lados: { face: number; ponta: number }[] };

export type Bolsa = {
  // Três números por nó: x, y e z.
  lugares: Float64Array;
  pedacos: Pedaco[];
  // Faces sem repetição. As da bolsa vêm viradas para fora.
  faces: [number, number, number][];
  daBolsa: boolean[];
  arestas: Aresta[];
  // Aresta da folha -> aresta da malha, para achar um vinco pelo nome.
  naFolha: { s: Segmento; aresta: number }[];
  // Cada lado de cada pedaço (3 por pedaço) está num vinco?
  porLado: Map<number, boolean>;
  // Só quando a boca é aberta: a parede de cada face, e as abas que abrem.
  aberta?: { paredes: Parede[]; abrindo: Abrindo[] };
};

// Uma aba que abre, e a dobra em volta da qual ela gira.
export type Abrindo = { nome: string; linha: Segmento };

// Lado dos triângulos da malha, em partes da folha.
const TRIANGULO = 0.07;
const chave = (...n: number[]) => n.map((v) => Math.round(v * 1e5)).join();
const par = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);

// Corta todas as camadas pelas mesmas retas, para os cantos delas coincidirem.
function recortarIgual(faces: Face[], vincos: Segmento[], menor?: number): Face[] {
  const retas: Reta[] = [];
  const guardar = (a: P, b: P) => {
    if (tamanho(menos(a, b)) < EPS * 10) return;
    const r = retaPor(a, b);
    if (!retas.some((x) => mesmaReta(x, r))) retas.push(r);
  };
  for (const f of faces) {
    const p = lugar(f);
    p.forEach((a, i) => guardar(a, p[(i + 1) % p.length]));
    for (const v of vincos) {
      const s = recortar(f.o, v);
      if (s) guardar(aplicar(f.m, s[0]), aplicar(f.m, s[1]));
    }
  }
  return retas.reduce((lista, r) => lista.flatMap((f) => dividir(f, r, menor).filter((x) => x !== null)), faces);
}

// Tira os cantos repetidos e os que estão no meio de um lado.
const limpar = (o: P[]) => {
  const p = o.filter((q, i) => !perto(q, o[(i + 1) % o.length]));
  return p.filter((q, i) => Math.abs(distancia(retaPor(p[(i + p.length - 1) % p.length], p[(i + 1) % p.length]), q)) > EPS * 10);
};

export function encherDeAr(faces: Face[], vincos: Segmento[], parados: string[], sopro?: P, abrindo: Abrindo[] = []): Bolsa {
  // ---------- malha da folha ----------
  const aberto = abrindo.length > 0;
  // Com a boca aberta, até uma lasca de papel que sumisse deixaria um furo.
  const cortadas = recortarIgual(faces, vincos, aberto ? 1e-10 : undefined);
  const paredes = aberto ? acharParedes(cortadas.map((f) => ({ ...f, o: limpar(f.o) })), sopro!, abrindo.map((a) => a.nome)) : null;
  const grossos = cortadas.flatMap((f, peca) => {
    const o = limpar(f.o);
    const parado = f.abas.some((a) => parados.includes(a));
    const c = centroide(o);
    const tris: [P, P, P][] = o.length === 3 ? [o as [P, P, P]] : o.map((p, i) => [p, o[(i + 1) % o.length], c]);
    return tris.map((t) => ({ t: area(t) > 0 ? t : ([t[0], t[2], t[1]] as [P, P, P]), f, parado, peca }));
  });
  const maior = Math.max(...grossos.flatMap(({ t }) => t.map((p, i) => tamanho(menos(p, t[(i + 1) % 3])))));
  const K = Math.max(1, Math.min(6, Math.ceil(maior / TRIANGULO)));

  const idNaFolha = new Map<string, number>();
  const naFolha: P[] = [];
  const plano: P[] = [];
  const no = (o: P, f: Face) => {
    const k = chave(...o);
    let i = idNaFolha.get(k);
    if (i === undefined) {
      i = naFolha.length;
      idNaFolha.set(k, i);
      naFolha.push(o);
      plano.push(aplicar(f.m, o));
    }
    return i;
  };
  const finos: { t: [number, number, number]; o: [P, P, P]; f: Face; parado: boolean; face: number; peca: number }[] = [];
  for (const { t: [a, b, c], f, parado, peca } of grossos) {
    const face = faces.findIndex((x) => x.m === f.m && x.camada === f.camada && x.abas === f.abas && contem(x.o, centroide([a, b, c])));
    const em = (i: number, j: number): P => soma(soma(a, menos(b, a), i / K), menos(c, a), j / K);
    const por = (...o: [P, P, P]) => finos.push({ t: o.map((p) => no(p, f)) as [number, number, number], o, f, parado, face, peca });
    for (let i = 0; i < K; i++) {
      for (let j = 0; j < K - i; j++) {
        por(em(i, j), em(i + 1, j), em(i, j + 1));
        if (j < K - i - 1) por(em(i + 1, j), em(i + 1, j + 1), em(i, j + 1));
      }
    }
  }

  // ---------- o que fica parado anda grudado ----------
  const grupo = naFolha.map((_, i) => i);
  const raiz = (i: number): number => (grupo[i] === i ? i : (grupo[i] = raiz(grupo[i])));
  const pilhas = new Map<string, number[]>();
  finos.forEach(({ t }, i) => {
    const k = chave(...centroide(t.map((n) => plano[n])));
    pilhas.set(k, [...(pilhas.get(k) ?? []), i]);
  });
  // De que camada solta cada pedaço parado virou parte.
  const colado = finos.map((_, i) => i);
  const grudar = (i: number, j: number) => {
    for (const a of finos[i].t) {
      const b = finos[j].t.find((n) => perto(plano[n], plano[a]));
      if (b !== undefined) grupo[raiz(a)] = raiz(b);
    }
  };
  for (const pilha of pilhas.values()) {
    pilha.sort((a, b) => finos[a].f.camada - finos[b].f.camada);
    if (paredes) {
      // Cada parede anda inteira, com a folha que aparece por cima.
      for (const i of pilha) {
        const parede = paredes.de(finos[i].peca);
        const capa = pilha.find((j) => finos[j].peca === parede.capa)!;
        if (i !== capa) grudar(i, capa);
        colado[i] = capa;
      }
      continue;
    }
    for (let i = 0; i < pilha.length; ) {
      if (!finos[pilha[i]].parado) {
        i++;
        continue;
      }
      let j = i;
      while (j + 1 < pilha.length && finos[pilha[j + 1]].parado) j++;
      // Uma aba por fora do modelo fica encostada no papel embaixo dela.
      const base = i === 0 ? (j + 1 < pilha.length ? j + 1 : i) : j === pilha.length - 1 ? i - 1 : i;
      for (let k = i; k <= j; k++) {
        if (k !== base) grudar(pilha[k], pilha[base]);
        colado[pilha[k]] = pilha[base];
      }
      i = j + 1;
    }
  }
  const novo = new Map<number, number>();
  const nos: P[] = [];
  const indice = (n: number) => {
    const r = raiz(n);
    if (!novo.has(r)) {
      novo.set(r, nos.length);
      nos.push(plano[r]);
    }
    return novo.get(r)!;
  };

  // ---------- faces e arestas, sem repetição ----------
  const unicas = new Map<string, number>();
  const malha: [number, number, number][] = [];
  const camadas: number[] = [];
  const deParede: Parede[] = [];
  const pedacos = finos.map(({ t, o, f, face }, i): Pedaco => {
    const n = t.map(indice) as [number, number, number];
    const k = [...n].sort((a, b) => a - b).join();
    if (!unicas.has(k)) {
      unicas.set(k, malha.length);
      malha.push(n);
      camadas.push(finos[colado[i]].f.camada);
      if (paredes) deParede.push(paredes.de(finos[i].peca));
    }
    const sobra = f.camada - finos[colado[i]].f.camada;
    // Uma parede grossa abriria frestas nas quinas, então ela é desenhada mais fina.
    const fina = Math.sign(sobra) * Math.min(Math.abs(sobra), 2 + Math.abs(sobra) * 0.06);
    return { nos: n, o, frente: f.m[0] * f.m[3] - f.m[1] * f.m[2] > 0 ? 1 : -1, sobra: paredes ? fina : sobra, face };
  });

  const arestas: Aresta[] = [];
  const porPar = new Map<string, number>();
  malha.forEach((t, face) =>
    t.forEach((a, i) => {
      const [b, ponta] = [t[(i + 1) % 3], t[(i + 2) % 3]];
      let k = porPar.get(par(a, b));
      if (k === undefined) {
        k = arestas.length;
        porPar.set(par(a, b), k);
        arestas.push({ a, b, comprimento: tamanho(menos(nos[a], nos[b])), vinco: false, tipo: 0, lados: [] });
      }
      arestas[k].lados.push({ face, ponta });
    })
  );
  const vistas = new Map<string, { s: Segmento; aresta: number; f: Face; vinco: boolean }>();
  const porLado = new Map<number, boolean>();
  const emVinco = (s: Segmento) => vincos.some((v) => mesmaLinha(s, v) && sobre(s, v));
  pedacos.forEach(({ nos: n, o }, i) =>
    n.forEach((a, k) => {
      const s: Segmento = [o[k], o[(k + 1) % 3]];
      const id = [chave(...s[0]), chave(...s[1])].sort().join();
      const aresta = porPar.get(par(a, n[(k + 1) % 3]))!;
      const outra = vistas.get(id);
      if (!outra) vistas.set(id, { s, aresta, f: finos[i].f, vinco: emVinco(s) });
      const vinco = outra ? outra.vinco || !mesmaMatriz(outra.f.m, finos[i].f.m) : vistas.get(id)!.vinco;
      vistas.get(id)!.vinco = vinco;
      if (vinco) arestas[aresta].vinco = true;
    })
  );

  pedacos.forEach(({ o }, i) => o.forEach((p, k) => porLado.set(i * 3 + k, vistas.get([chave(...p), chave(...o[(k + 1) % 3])].sort().join())!.vinco)));

  // ---------- a bolsa: o que sobra tirando as abas de beirada solta ----------
  let dentro = malha.map((_, i) => i);
  const naBoca = new Set(paredes ? arestas.flatMap((x, k) => (paredes.boca(nos[x.a], nos[x.b]) ? [k] : [])) : []);
  for (;;) {
    const conta = new Map<number, number[]>();
    const aqui = new Set(dentro);
    arestas.forEach((x, k) => conta.set(k, x.lados.map((l) => l.face).filter((f) => aqui.has(f))));
    const soltas = new Set([...conta].filter(([k, l]) => l.length === 1 && !naBoca.has(k)).flatMap(([, l]) => l));
    if (!soltas.size) break;
    dentro = dentro.filter((f) => !soltas.has(f));
  }
  const daqui = new Set(dentro);
  const vizinhas = (f: number) =>
    malha[f].map((a, i) => {
      const [b, x] = [malha[f][(i + 1) % 3], arestas[porPar.get(par(malha[f][i], malha[f][(i + 1) % 3]))!]];
      return { a, b, faces: x.lados.map((l) => l.face).filter((g) => g !== f && daqui.has(g)) };
    });
  const partes: number[][] = [];
  const feitas = new Set<number>();
  for (const f of dentro) {
    if (feitas.has(f)) continue;
    const parte = [f];
    feitas.add(f);
    for (const g of parte) {
      for (const { a, b, faces: ao } of vizinhas(g)) {
        if (!ao.length && naBoca.has(porPar.get(par(a, b))!)) continue;
        if (ao.length !== 1 && paredes) throw new ErroDobra(SEM_SOPRO);
        if (ao.length !== 1) throw new ErroDobra("três folhas se encontram na mesma beirada da bolsa. Confira o que fica parado");
        const h = ao[0];
        if (feitas.has(h)) continue;
        // Vizinhas viradas para o mesmo lado percorrem a beirada ao contrário.
        const t = malha[h];
        if (t[(t.indexOf(a) + 1) % 3] === b) malha[h] = [t[0], t[2], t[1]];
        feitas.add(h);
        parte.push(h);
      }
    }
    partes.push(parte);
  }
  if (!partes.length && paredes) throw new ErroDobra(SEM_SOPRO);
  if (!partes.length) throw new ErroDobra('não há bolsa de ar fechada para encher. Confira as abas em "parados"');
  let bolsa = partes[0];
  if (partes.length > 1) {
    if (!sopro) throw new ErroDobra('há mais de uma bolsa de ar. Diga por onde soprar, em "sopro"');
    const longe = (l: number[]) => Math.min(...l.flatMap((f) => malha[f].map((n) => tamanho(menos(nos[n], sopro)))));
    bolsa = partes.reduce((a, b) => (longe(b) < longe(a) ? b : a));
  }
  const daBolsa = malha.map(() => false);
  for (const f of bolsa) daBolsa[f] = true;
  // A folha de cima da bolsa olha para cima.
  const topo = bolsa.reduce((a, b) => (camadas[b] > camadas[a] ? b : a));
  if (area(malha[topo].map((n) => nos[n])) < 0) for (const f of bolsa) malha[f] = [malha[f][0], malha[f][2], malha[f][1]];

  // Um fio de altura entre as camadas, para o ar saber para onde empurrar.
  const andar = (f: number) => (paredes ? deParede[f].id : camadas[f]);
  const ordem = [...new Set(bolsa.map(andar))].sort((a, b) => a - b);
  const lugares = new Float64Array(nos.length * 3);
  const peso = new Float64Array(nos.length);
  malha.forEach((t, f) => {
    if (!daBolsa[f]) return;
    for (const n of t) {
      lugares[n * 3 + 2] += (ordem.indexOf(andar(f)) - (ordem.length - 1) / 2) * (paredes ? 0.005 : 0.002);
      peso[n]++;
    }
  });
  nos.forEach(([x, y], i) => {
    lugares[i * 3] = x;
    lugares[i * 3 + 1] = y;
    if (peso[i]) lugares[i * 3 + 2] /= peso[i];
  });
  const bolsaPronta: Bolsa = { lugares, pedacos, faces: malha, daBolsa, arestas, naFolha: [...vistas.values()].map(({ s, aresta }) => ({ s, aresta })), porLado };
  if (paredes) bolsaPronta.aberta = { paredes: deParede, abrindo };
  return bolsaPronta;
}

// O trecho está dentro do segmento, os dois na mesma reta?
function sobre([a, b]: Segmento, [p, q]: Segmento) {
  const r = retaPor(p, q);
  const t = (x: P) => (x[0] - p[0]) * r.d[0] + (x[1] - p[1]) * r.d[1];
  const m = (t(a) + t(b)) / 2;
  return m > 0 && m < tamanho(menos(q, p));
}

export function volume({ lugares: X, faces, daBolsa }: Bolsa) {
  let v = 0;
  faces.forEach(([a, b, c], i) => {
    if (!daBolsa[i]) return;
    const [i0, i1, i2] = [a * 3, b * 3, c * 3];
    v += X[i0] * (X[i1 + 1] * X[i2 + 2] - X[i1 + 2] * X[i2 + 1]);
    v -= X[i0 + 1] * (X[i1] * X[i2 + 2] - X[i1 + 2] * X[i2]);
    v += X[i0 + 2] * (X[i1] * X[i2 + 1] - X[i1 + 1] * X[i2]);
  });
  return v / 6;
}

// Leva os dois nós à distância certa. "estica" e "encolhe" dizem quanto do erro some.
function ligar(X: Float64Array, a: number, b: number, l: number, estica: number, encolhe: number) {
  const [i, j] = [a * 3, b * 3];
  const [x, y, z] = [X[i] - X[j], X[i + 1] - X[j + 1], X[i + 2] - X[j + 2]];
  const d = Math.sqrt(x * x + y * y + z * z) || 1e-9;
  const k = ((d > l ? estica : encolhe) * (d - l)) / d / 2;
  X[i] -= x * k;
  X[i + 1] -= y * k;
  X[i + 2] -= z * k;
  X[j] += x * k;
  X[j + 1] += y * k;
  X[j + 2] += z * k;
}

// Distância entre as duas pontas em volta de cada aresta, com o papel plano.
function abertas({ arestas }: Bolsa) {
  const comprimento = new Map(arestas.map((x) => [par(x.a, x.b), x.comprimento]));
  return arestas
    .filter((x) => x.lados.length === 2)
    .map((x) => {
      const [p, q] = x.lados.map(({ ponta }): P => {
        const [da, db] = [comprimento.get(par(x.a, ponta))!, comprimento.get(par(x.b, ponta))!];
        const t = (da * da - db * db + x.comprimento ** 2) / (2 * x.comprimento);
        return [t, Math.sqrt(Math.max(0, da * da - t * t))];
      });
      return { x, a: x.lados[0].ponta, b: x.lados[1].ponta, longe: Math.hypot(p[0] - q[0], p[1] + q[1]) };
    });
}

// A normal de cada nó da bolsa, pesada pela área.
function normais({ lugares: X, faces, daBolsa }: Bolsa) {
  const n = new Float64Array(X.length);
  faces.forEach((t, f) => {
    if (!daBolsa[f]) return;
    const [a, b, c] = [t[0] * 3, t[1] * 3, t[2] * 3];
    const [ux, uy, uz] = [X[b] - X[a], X[b + 1] - X[a + 1], X[b + 2] - X[a + 2]];
    const [vx, vy, vz] = [X[c] - X[a], X[c + 1] - X[a + 1], X[c + 2] - X[a + 2]];
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const i of [a, b, c]) {
      n[i] += x;
      n[i + 1] += y;
      n[i + 2] += z;
    }
  });
  return n;
}

// Quanto as metades abrem: a distância para o lado, em partes da distância até a dobra.
const ABERTURA = 0.55;

// Com a boca aberta o ar escapa, e a mão ajuda: as beiradas são puxadas para os
// lados enquanto o corpo enche. As paredes têm muitas camadas, então só dobram
// nas beiradas de verdade.
function abrir(b: Bolsa): Float64Array[] {
  const X = b.lugares;
  const { paredes, abrindo } = b.aberta!;
  const plano = Array.from({ length: X.length / 3 }, (_, i): P => [X[i * 3], X[i * 3 + 1]]);
  const reta = ({ a, b: c, lados }: Aresta) => {
    const r = retaPor(plano[a], plano[c]);
    return distancia(r, plano[lados[0].ponta]) * distancia(r, plano[lados[1].ponta]) < 0;
  };
  const eixos = abrindo.map((x) => retaPor(...x.linha));
  const noEixo = (x: Aresta) => eixos.some((r) => [x.a, x.b].every((n) => Math.abs(distancia(r, plano[n])) < EPS * 100));
  const planas = abertas(b).filter(({ x }) => reta(x)).map((d) => ({ ...d, firmeza: noEixo(d.x) ? 0.3 : 1 }));

  // As beiradas em que a parede de fora encontra a de dentro abrem para o lado delas.
  const beiradas = new Map<number, number>();
  for (const x of b.arestas) {
    if (x.lados.length !== 2 || reta(x)) continue;
    const [p, q] = x.lados.map((l) => paredes[l.face]);
    if (p.fora === q.fora || p.lado !== q.lado || !p.lado) continue;
    for (const n of [x.a, x.b]) beiradas.set(n, p.lado * ABERTURA * Math.min(...eixos.map((r) => Math.abs(distancia(r, plano[n])))));
  }

  // No mesmo lugar do modelo, a parede de fora nunca passa pela de dentro.
  const donos = new Map<number, Set<Parede["id"]>>();
  const pares = new Map<string, { fora?: number; dentro?: number; lado: number }>();
  b.faces.forEach((t, f) => t.forEach((n) => donos.set(n, (donos.get(n) ?? new Set()).add(paredes[f].id))));
  b.faces.forEach((t, f) => {
    const { fora, lado } = paredes[f];
    if (!lado || !b.daBolsa[f]) return;
    for (const n of t) {
      if (donos.get(n)!.size > 1) continue;
      const k = chave(...plano[n], lado);
      pares.set(k, { ...(pares.get(k) ?? { lado }), [fora ? "fora" : "dentro"]: n });
    }
  });
  const separar = [...pares.values()].flatMap((p) => (p.fora !== undefined && p.dentro !== undefined ? [{ fora: p.fora * 3 + 2, dentro: p.dentro * 3 + 2, lado: p.lado }] : []));

  // O que fica fora da bolsa, como um pé, é uma tábua reta com a parede de fora.
  const seguem = b.arestas.flatMap(({ lados }) => {
    const ponta = lados.find((l) => !b.daBolsa[l.face]);
    const fora = lados.find((l) => b.daBolsa[l.face] && paredes[l.face].fora);
    return lados.length > 2 && ponta && fora ? [{ a: ponta.ponta, b: fora.ponta, longe: tamanho(menos(plano[ponta.ponta], plano[fora.ponta])) }] : [];
  });
  const vizinhas = new Map<number, number[]>();
  for (const { lados } of b.arestas) {
    const soltas = lados.map((l) => l.face).filter((f) => !b.daBolsa[f]);
    for (const f of soltas) vizinhas.set(f, [...(vizinhas.get(f) ?? []), ...soltas]);
  }
  const vistas = new Set<number>();
  const pontas: Tabua[] = [];
  for (const f of vizinhas.keys()) {
    if (vistas.has(f)) continue;
    const parte = new Set([f]);
    for (const g of parte) for (const h of vizinhas.get(g)!) parte.add(h);
    parte.forEach((g) => vistas.add(g));
    const nos = [...new Set([...parte].flatMap((g) => b.faces[g]))];
    const meio = centroide(nos.map((n) => plano[n]));
    pontas.push({ nos, ref: nos.map((n) => menos(plano[n], meio)) });
  }

  const media = b.arestas.reduce((s, x) => s + x.comprimento, 0) / b.arestas.length;
  const caminho = [X.slice()];
  for (let q = 1; q <= 300; q++) {
    const n = normais(b);
    const passo = 0.0005 / (6 * media * media);
    for (let i = 0; i < X.length; i++) X[i] += n[i] * passo;
    for (const [i, alvo] of beiradas) if (X[i * 3 + 2] * Math.sign(alvo) < Math.abs(alvo)) X[i * 3 + 2] += Math.sign(alvo) * 0.0015;
    for (let r = 0; r < 24; r++) {
      for (const x of b.arestas) ligar(X, x.a, x.b, x.comprimento, 1, 0.5);
      for (const d of planas) ligar(X, d.a, d.b, d.longe, 0, d.firmeza);
      for (const d of seguem) ligar(X, d.a, d.b, d.longe, 0, 0.8);
      for (const t of pontas) firmar(X, t, 0.6);
      for (const { fora, dentro, lado } of separar) {
        const falta = 0.004 - (X[fora] - X[dentro]) * lado;
        if (falta > 0) {
          X[fora] += (falta / 2) * lado;
          X[dentro] -= (falta / 2) * lado;
        }
      }
    }
    if (q % 3 === 0) caminho.push(X.slice());
  }
  return caminho;
}

// Sopra até encher e devolve o caminho, quadro a quadro.
export function soprar(b: Bolsa): Float64Array[] {
  if (b.aberta) return abrir(b);
  const X = b.lugares;
  const dobras = abertas(b).filter(({ x }) => !x.vinco);
  const media = b.arestas.reduce((s, x) => s + x.comprimento, 0) / b.arestas.length;
  const caminho = [X.slice()];
  let antes = volume(b);
  let paradas = 0;
  for (let q = 0; q < 900 && paradas < 12; q++) {
    const n = normais(b);
    const passo = 0.0007 / (6 * media * media);
    for (let i = 0; i < X.length; i++) X[i] += n[i] * passo;
    for (let r = 0; r < 24; r++) {
      // Papel não estica, mas pode encolher um pouco: são as ruguinhas.
      for (const x of b.arestas) ligar(X, x.a, x.b, x.comprimento, 1, 0.12);
      for (const d of dobras) ligar(X, d.a, d.b, d.longe, 0, 0.12);
    }
    if (q % 3 === 2) caminho.push(X.slice());
    const v = volume(b);
    paradas = Math.abs(v - antes) < v * 1e-4 ? paradas + 1 : 0;
    antes = v;
  }
  caminho.push(X.slice());
  return caminho;
}

type Tabua = { nos: number[]; ref: P[] };

// Os pedaços cercados por vincos marcados viram tábuas: planas e do tamanho
// que têm na folha. Um pedaço que não abre no plano continua mole.
function tabuas(b: Bolsa): Tabua[] {
  const comprimento = new Map(b.arestas.map((x) => [par(x.a, x.b), x.comprimento]));
  const l = (i: number, j: number) => comprimento.get(par(i, j))!;
  const porPar = new Map(b.arestas.map((x) => [par(x.a, x.b), x]));
  // Terceiro canto de um triângulo, à esquerda de quem vai de a até b.
  const terceiro = (a: P, b2: P, da: number, db: number): P => {
    const d = tamanho(menos(b2, a));
    const t = (da * da - db * db + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, da * da - t * t));
    const u: P = [(b2[0] - a[0]) / d, (b2[1] - a[1]) / d];
    return [a[0] + u[0] * t - u[1] * h, a[1] + u[1] * t + u[0] * h];
  };
  const vistas = new Set<number>();
  const saida: Tabua[] = [];
  b.faces.forEach((_, f0) => {
    if (!b.daBolsa[f0] || vistas.has(f0)) return;
    const [a, c, d] = b.faces[f0];
    const onde = new Map<number, P>([[a, [0, 0]], [c, [l(a, c), 0]]]);
    onde.set(d, terceiro(onde.get(a)!, onde.get(c)!, l(a, d), l(c, d)));
    const fila = [f0];
    vistas.add(f0);
    let plana = true;
    for (const f of fila) {
      const t = b.faces[f];
      t.forEach((p, i) => {
        const q = t[(i + 1) % 3];
        const x = porPar.get(par(p, q))!;
        const outro = x.lados.find((y) => y.face !== f && b.daBolsa[y.face]);
        if (x.tipo || !outro) return;
        const r = terceiro(onde.get(q)!, onde.get(p)!, l(q, outro.ponta), l(p, outro.ponta));
        const ja = onde.get(outro.ponta);
        if (ja && tamanho(menos(ja, r)) > 1e-4) plana = false;
        if (!ja) onde.set(outro.ponta, r);
        if (!vistas.has(outro.face)) {
          vistas.add(outro.face);
          fila.push(outro.face);
        }
      });
    }
    if (!plana) return;
    const nos = [...onde.keys()];
    const meio = centroide(nos.map((n) => onde.get(n)!));
    saida.push({ nos, ref: nos.map((n) => menos(onde.get(n)!, meio)) });
  });
  return saida;
}

// Leva cada nó para onde ele estaria se a tábua fosse rígida, no lugar médio dela.
function firmar(X: Float64Array, { nos, ref }: Tabua, quanto: number) {
  const c = [0, 0, 0];
  for (const n of nos) for (let k = 0; k < 3; k++) c[k] += X[n * 3 + k] / nos.length;
  // As duas direções do plano, corrigidas para ficarem retas e de tamanho 1.
  const [u, v] = [[0, 0, 0], [0, 0, 0]];
  nos.forEach((n, i) => {
    for (let k = 0; k < 3; k++) {
      const d = X[n * 3 + k] - c[k];
      u[k] += d * ref[i][0];
      v[k] += d * ref[i][1];
    }
  });
  const ponto = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const [uu, uv, vv] = [ponto(u, u), ponto(u, v), ponto(v, v)];
  const raiz = Math.sqrt(Math.max(0, uu * vv - uv * uv));
  const t = Math.sqrt(uu + vv + 2 * raiz);
  if (raiz < 1e-14 || !t) return;
  // Inversa da raiz quadrada da matriz 2×2.
  const [a, b, d] = [(vv + raiz) / (raiz * t), -uv / (raiz * t), (uu + raiz) / (raiz * t)];
  const e = [0, 1, 2].map((k) => u[k] * a + v[k] * b);
  const f = [0, 1, 2].map((k) => u[k] * b + v[k] * d);
  nos.forEach((n, i) => {
    for (let k = 0; k < 3; k++) X[n * 3 + k] += (c[k] + e[k] * ref[i][0] + f[k] * ref[i][1] - X[n * 3 + k]) * quanto;
  });
}

// Afunda os vales e levanta as montanhas. As faces entre eles ficam planas.
export function afiar(b: Bolsa): Float64Array[] {
  const X = b.lugares;
  const marcadas = abertas(b).filter(({ x }) => x.tipo);
  const rigidas = tabuas(b);
  const caminho = [X.slice()];
  const PASSOS = 200;
  for (let q = 1; q <= PASSOS; q++) {
    const firmeza = Math.min(1, q / (PASSOS * 0.7));
    const forca = 0.02 * Math.max(0, 1 - q / (PASSOS * 0.6));
    const n = normais(b);
    const empurrar = (i: number, k: number) => {
      const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1;
      for (let j = 0; j < 3; j++) X[i * 3 + j] += (n[i * 3 + j] / l) * k;
    };
    for (const { x, a, b: c } of marcadas) {
      const k = forca * x.comprimento * x.tipo;
      empurrar(x.a, k);
      empurrar(x.b, k);
      empurrar(a, -k);
      empurrar(c, -k);
    }
    for (let r = 0; r < 20; r++) {
      for (const t of rigidas) firmar(X, t, 0.02 + 0.6 * firmeza ** 2);
      for (const x of b.arestas) ligar(X, x.a, x.b, x.comprimento, 1, 0.12 + 0.88 * firmeza);
    }
    if (q % 2 === 0) caminho.push(X.slice());
  }
  return caminho;
}

// Até onde soprar: a primeira vez que o volume passa desta parte do total.
export function ate(b: Bolsa, caminho: Float64Array[], parte: number): Float64Array[] {
  if (parte >= 1) return caminho;
  const cheio = volume(b);
  const i = caminho.findIndex((lugares) => volume({ ...b, lugares }) >= cheio * parte);
  const corte = caminho.slice(0, Math.max(2, i + 1));
  b.lugares.set(corte[corte.length - 1]);
  return corte;
}

// Soprar é a conta mais demorada do motor. No editor o arquivo é refeito a cada
// mudança, então guarda os últimos caminhos para o que não mudou.
const guardados = new Map<string, Float64Array[]>();
export function lembrar(b: Bolsa, chave: string, fazer: () => Float64Array[]): Float64Array[] {
  const caminho = guardados.get(chave) ?? fazer();
  guardados.delete(chave);
  guardados.set(chave, caminho);
  if (guardados.size > 6) guardados.delete(guardados.keys().next().value!);
  b.lugares.set(caminho[caminho.length - 1]);
  return caminho;
}

// Diz quais vincos são vales e quais são montanhas. Devolve os nomes que não estão na bolsa.
export function marcarVincos(b: Bolsa, vincos: { nome: string; trechos: Segmento[]; tipo: 1 | -1 }[]): string[] {
  for (const x of b.arestas) x.tipo = 0;
  const daqui = (k: number) => b.arestas[k].lados.some((l) => b.daBolsa[l.face]);
  return vincos.flatMap(({ nome, trechos, tipo }) => {
    let achou = false;
    for (const { s, aresta } of b.naFolha) {
      if (!daqui(aresta) || !trechos.some((t) => mesmaLinha(s, t) && sobre(s, t))) continue;
      const x = b.arestas[aresta];
      if (x.tipo === -tipo) throw new ErroDobra(`"${nome}" cai em cima de outro vinco marcado ao contrário`);
      x.tipo = tipo;
      achou = true;
    }
    return achou ? [] : [nome];
  });
}

const mesmaLinha = ([a, b]: Segmento, t: Segmento) => {
  const r = retaPor(...t);
  return Math.abs(distancia(r, a)) < EPS * 10 && Math.abs(distancia(r, b)) < EPS * 10;
};

// ---------- para a tela ----------

export type Malha = {
  // Cantos da malha: o nó e quantas camadas ele fica para fora. Dois cantos no
  // mesmo nó são os dois lados de um vinco.
  cantos: [no: number, sobra: number][];
  triangulos: [number, number, number][];
  // Cada vinco ou beirada, em pedacinhos: um par de cantos de cada lado.
  riscos: number[][][];
  // Os lugares dos nós em cada momento, em décimos de milésimo da folha.
  momentos: number[][];
};

// Escolhe momentos com a mesma quantidade de movimento entre um e outro.
function espacar(caminho: Float64Array[], quantos: number): Float64Array[] {
  if (caminho.length === 1) return caminho;
  const andou = [0];
  for (let i = 1; i < caminho.length; i++) {
    let m = 0;
    for (let j = 0; j < caminho[i].length; j++) m = Math.max(m, Math.abs(caminho[i][j] - caminho[i - 1][j]));
    andou.push(andou[i - 1] + m + 1e-6);
  }
  return Array.from({ length: quantos }, (_, q) => {
    const alvo = (andou[andou.length - 1] * q) / (quantos - 1);
    const i = Math.max(1, andou.findIndex((v) => v >= alvo - 1e-12));
    const k = (alvo - andou[i - 1]) / (andou[i] - andou[i - 1]);
    return caminho[i].map((v, j) => caminho[i - 1][j] + (v - caminho[i - 1][j]) * k);
  });
}

export function paraTela(b: Bolsa, caminho: Float64Array[], quantos: number): Malha {
  // Cantos ligados por papel sem vinco são um só, e a luz passa lisa por eles.
  const grupo = b.pedacos.flatMap((_, i) => [i * 3, i * 3 + 1, i * 3 + 2]);
  const raiz = (i: number): number => (grupo[i] === i ? i : (grupo[i] = raiz(grupo[i])));
  const lados = new Map<string, { i: number; k: number }[]>();
  b.pedacos.forEach(({ o }, i) =>
    o.forEach((p, k) => {
      const id = [chave(...p), chave(...o[(k + 1) % 3])].sort().join();
      lados.set(id, [...(lados.get(id) ?? []), { i, k }]);
    })
  );
  const riscados: { i: number; k: number }[][] = [];
  for (const l of lados.values()) {
    const x = b.porLado.get(l[0].i * 3 + l[0].k)!;
    if (l.length === 1 || x) {
      riscados.push(l);
      continue;
    }
    const [p, q] = l;
    // O mesmo lado, percorrido ao contrário pelo vizinho.
    grupo[raiz(p.i * 3 + p.k)] = raiz(q.i * 3 + ((q.k + 1) % 3));
    grupo[raiz(p.i * 3 + ((p.k + 1) % 3))] = raiz(q.i * 3 + q.k);
  }
  const cantos: Malha["cantos"] = [];
  const novo = new Map<number, number>();
  const canto = (i: number, k: number) => {
    const r = raiz(i * 3 + k);
    if (!novo.has(r)) {
      novo.set(r, cantos.length);
      cantos.push([b.pedacos[i].nos[k], b.pedacos[i].sobra * b.pedacos[i].frente]);
    }
    return novo.get(r)!;
  };
  const triangulos = b.pedacos.map((_, i) => [0, 1, 2].map((k) => canto(i, k)) as [number, number, number]);

  // Junta os pedacinhos da mesma dobra, para ela aparecer ou sumir inteira.
  const dobras = new Map<string, number[][]>();
  for (const l of riscados) {
    const { o } = b.pedacos[l[0].i];
    const [p, q] = [o[l[0].k], o[(l[0].k + 1) % 3]];
    const r = retaPor(p, q);
    const n: P = r.d[0] < -EPS || (Math.abs(r.d[0]) < EPS && r.d[1] < 0) ? [-r.d[0], -r.d[1]] : r.d;
    const id = [...l.map(({ i }) => b.pedacos[i].face).sort((x, y) => x - y), chave(...n)].join();
    const [a, c] = l;
    const pares = [canto(a.i, a.k), canto(a.i, (a.k + 1) % 3)];
    if (c) pares.push(canto(c.i, (c.k + 1) % 3), canto(c.i, c.k));
    dobras.set(id, [...(dobras.get(id) ?? []), pares]);
  }
  return {
    cantos,
    triangulos,
    riscos: [...dobras.values()],
    momentos: espacar(caminho, quantos).map((X) => Array.from(X, (v) => Math.round(v * 1e4))),
  };
}
