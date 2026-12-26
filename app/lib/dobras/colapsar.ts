import { ErroDobra, dividir, lugar, numerar, trechoNaReta, vizinhas, type Face } from "./papel";
import {
  EPS,
  IDENTIDADE,
  aoLongo,
  aplicar,
  area,
  compor,
  distancia,
  espelho,
  inversa,
  lado,
  mesmaMatriz,
  retaPor,
  sobrepoe,
  soma,
  type Matriz,
  type Reta,
  type Segmento,
} from "./plano";
import type { Movimento } from "./roteiro";

// Fecha vários vincos de uma vez. O papel é separado em blocos pelos vincos, e
// três perguntas são respondidas em ordem: onde cada bloco termina, em que
// camada fica, e por onde passa no caminho.

export type Vinco = { trecho: Segmento; tipo: "vale" | "montanha" };

// "lado" diz de que lado do vinco está "b": 1 à esquerda, -1 à direita.
type Junta = { id: number; a: number; b: number; vinco: number; lado: 1 | -1 };
// Transformação no espaço: três linhas de [x, y, z, deslocamento].
type M3 = number[];

const QUADROS = 40;

export function colapsar(faces: Face[], vincos: Vinco[]) {
  const retas = vincos.map(({ trecho }) => {
    const reta = retaPor(...trecho);
    return { reta, fim: aoLongo(reta, trecho[1]) };
  });

  // Corta as faces nas retas dos vincos que passam por elas.
  let pecas = faces;
  retas.forEach(({ reta, fim }) => {
    pecas = pecas.flatMap((f) => {
      const [esq, dir] = dividir(f, reta);
      if (!esq || !dir) return [f];
      const t = trechoNaReta(esq, reta);
      return t && Math.min(t[1], fim) - Math.max(t[0], 0) > EPS * 100 ? [esq, dir] : [f];
    });
  });

  // Onde duas peças se encontram: num vinco que fecha agora, ou coladas.
  const centro = (f: Face, reta: Reta) => lugar(f).reduce((s, p) => s + distancia(reta, p), 0);
  const vincoEntre = (a: Face, b: Face) =>
    retas.findIndex(({ reta, fim }) => {
      const [ta, tb] = [trechoNaReta(a, reta), trechoNaReta(b, reta)];
      if (!ta || !tb || !mesmaMatriz(a.m, b.m)) return false;
      return (
        centro(a, reta) * centro(b, reta) < 0 &&
        Math.min(ta[1], tb[1], fim) - Math.max(ta[0], tb[0], 0) > EPS * 100
      );
    });
  const contatos: { a: number; b: number; vinco: number }[] = [];
  pecas.forEach((a, i) =>
    pecas.slice(i + 1).forEach((b, k) => {
      if (vizinhas(a, b)) contatos.push({ a: i, b: i + 1 + k, vinco: vincoEntre(a, b) });
    })
  );

  // Blocos: peças que continuam presas umas às outras.
  const bloco = pecas.map((_, i) => i);
  const raiz = (i: number): number => (bloco[i] === i ? i : (bloco[i] = raiz(bloco[i])));
  for (const c of contatos) if (c.vinco < 0) bloco[raiz(c.a)] = raiz(c.b);
  const nomes = [...new Set(pecas.map((_, i) => raiz(i)))];
  const de = pecas.map((_, i) => nomes.indexOf(raiz(i)));
  const blocos = nomes.map((_, b) => pecas.filter((_, i) => de[i] === b));

  const juntas: Junta[] = [];
  for (const c of contatos) {
    if (c.vinco < 0) continue;
    const [a, b] = [de[c.a], de[c.b]];
    if (a === b) throw new ErroDobra("os vincos não separam o papel. Falta fechar algum deles");
    if (!juntas.some((j) => j.vinco === c.vinco && ((j.a === a && j.b === b) || (j.a === b && j.b === a)))) {
      const lado = centro(pecas[c.b], retas[c.vinco].reta) > 0 ? 1 : -1;
      juntas.push({ id: juntas.length, a, b, vinco: c.vinco, lado });
    }
  }
  if (!juntas.length) throw new ErroDobra("os vincos não passam pelo papel");

  // O bloco maior fica parado.
  const tamanhos = blocos.map((b) => b.reduce((s, f) => s + Math.abs(area(f.o)), 0));
  const parado = tamanhos.indexOf(Math.max(...tamanhos));

  // Caminho do bloco parado até cada um dos outros.
  const arvore: Junta[] = [];
  const vistos = new Set([parado]);
  for (let achou = true; achou; ) {
    achou = false;
    for (const j of juntas) {
      if (vistos.has(j.a) === vistos.has(j.b)) continue;
      const ida = vistos.has(j.a);
      arvore.push(ida ? j : { ...j, a: j.b, b: j.a, lado: -j.lado as 1 | -1 });
      vistos.add(ida ? j.b : j.a);
      achou = true;
    }
  }

  // ---------- onde termina ----------
  const finais: Matriz[] = blocos.map(() => IDENTIDADE);
  for (const j of arvore) finais[j.b] = compor(finais[j.a], espelho(retas[j.vinco].reta));
  for (const j of juntas) {
    if (!mesmaMatriz(finais[j.b], compor(finais[j.a], espelho(retas[j.vinco].reta)))) {
      throw new ErroDobra("esses vincos não fecham planos. Confira se falta algum, ou se um trecho está errado");
    }
  }

  const ordem = empilhar(blocos, finais, juntas, retas, vincos);

  // ---------- camadas ----------
  const novas: Face[][] = blocos.map((b, i) =>
    b.map((f) => ({ ...f, m: compor(finais[i], f.m), inicio: { m: f.m, camada: f.camada }, movimento: i === parado ? undefined : i }))
  );
  const posicao = ordem.indexOf(parado);
  const assentar = (b: number, prontos: Face[], sentido: 1 | -1) => {
    const embaixo = prontos.filter((f) => novas[b].some((g) => sobrepoe(lugar(f), lugar(g)))).map((f) => f.camada * sentido);
    const chao = embaixo.length ? Math.max(...embaixo) : -1;
    const sobe = lado(finais[b]) * sentido;
    const altura = novas[b].map((f) => f.camada * sobe);
    const menor = Math.min(...altura);
    novas[b].forEach((f, k) => (f.camada = (chao + 1 + altura[k] - menor) * sentido));
  };
  const prontos = [...novas[parado]];
  for (const b of ordem.slice(posicao + 1)) {
    assentar(b, prontos, 1);
    prontos.push(...novas[b]);
  }
  for (const b of ordem.slice(0, posicao).reverse()) {
    assentar(b, prontos, -1);
    prontos.push(...novas[b]);
  }

  // ---------- caminho ----------
  // Um bloco escondido atrás de um maior, que vai para o mesmo lugar, acompanha ele.
  const junto = blocos.map((x, a) =>
    blocos.reduce(
      (melhor, y, b) =>
        tamanhos[b] > tamanhos[melhor] && mesmaMatriz(finais[a], finais[b]) && x.every((f) => y.some((g) => sobrepoe(lugar(f), lugar(g)))) ? b : melhor,
      a
    )
  );
  const { chaves, exato } = caminho(blocos.length, juntas, arvore, retas, vincos, junto);
  const movimentos: Movimento[] = chaves.map((m) => ({ tipo: "chaves", chaves: m }));

  const naFolha: Segmento[] = [];
  for (const f of pecas) {
    for (const { reta, fim } of retas) {
      const t = trechoNaReta(f, reta);
      const [s0, s1] = t ? [Math.max(t[0], 0), Math.min(t[1], fim)] : [0, 0];
      if (s1 - s0 < EPS * 100) continue;
      const volta = inversa(f.m);
      naFolha.push([aplicar(volta, soma(reta.p, reta.d, s0)), aplicar(volta, soma(reta.p, reta.d, s1))]);
    }
  }
  return { faces: numerar(novas.flat()), movimentos, naFolha, exato };
}

// Acha uma ordem para os blocos em que o papel não atravessa a si mesmo.
function empilhar(
  blocos: Face[][],
  finais: Matriz[],
  juntas: Junta[],
  retas: { reta: Reta; fim: number }[],
  vincos: Vinco[]
): number[] {
  const formas = blocos.map((b, i) => b.map((f) => lugar(f).map((p) => aplicar(finais[i], p))));
  const cruza = (b: number, s: Segmento) => {
    // O bloco passa por cima da junta, dos dois lados dela?
    const reta = retaPor(...s);
    const fim = aoLongo(reta, s[1]);
    const lados = [1, -1].map((n) =>
      formas[b].some((f) => {
        const [esq, dir] = dividir({ o: f, m: IDENTIDADE, camada: 0, abas: [] }, reta);
        const parte = n > 0 ? esq : dir;
        const t = parte && trechoNaReta(parte, reta);
        return Boolean(t && Math.min(t[1], fim) - Math.max(t[0], 0) > EPS * 100);
      })
    );
    return lados[0] && lados[1];
  };

  // Vale: o vizinho de um bloco com a frente para cima fica por cima dele.
  const acima: [number, number][] = juntas.map(({ a, b, vinco }) =>
    (vincos[vinco].tipo === "vale") === lado(finais[a]) > 0 ? [b, a] : [a, b]
  );
  // Duas folhas uma sobre a outra, que vão juntas para o mesmo lugar, não trocam de ordem.
  blocos.forEach((x, a) => {
    for (let b = a + 1; b < blocos.length; b++) {
      if (!mesmaMatriz(finais[a], finais[b])) continue;
      for (const f of x) {
        const g = blocos[b].find((y) => sobrepoe(lugar(f), lugar(y)));
        if (!g) continue;
        acima.push(f.camada > g.camada === lado(finais[a]) > 0 ? [a, b] : [b, a]);
        break;
      }
    }
  });
  const dobras = juntas.map((j) => {
    const { reta, fim } = retas[j.vinco];
    const s = [reta.p, soma(reta.p, reta.d, fim)].map((p) => aplicar(finais[j.a], p)) as Segmento;
    // Para que lado da junta ficam os dois blocos, depois de fechada.
    const n = j.lado * -lado(finais[j.a]);
    return { ...j, s, n, atravessam: blocos.map((_, b) => b !== j.a && b !== j.b && cruza(b, s)) };
  });
  const juntasNoMesmoLugar = (i: number, k: number) => {
    const [x, y] = [dobras[i], dobras[k]];
    const reta = retaPor(...x.s);
    if (y.s.some((p) => Math.abs(distancia(reta, p)) > EPS * 100)) return false;
    const [a, b] = y.s.map((p) => aoLongo(reta, p)).sort((u, v) => u - v);
    const mesmoSentido = aoLongo(reta, y.s[1]) > aoLongo(reta, y.s[0]) ? 1 : -1;
    return Math.min(b, aoLongo(reta, x.s[1])) - Math.max(a, 0) > EPS * 100 && x.n * y.n * mesmoSentido > 0;
  };

  const serve = (pos: number[]) => {
    const entre = (x: number, a: number, b: number) => pos[x] >= 0 && Math.min(pos[a], pos[b]) < pos[x] && pos[x] < Math.max(pos[a], pos[b]);
    for (let i = 0; i < dobras.length; i++) {
      const { a, b, atravessam } = dobras[i];
      if (pos[a] < 0 || pos[b] < 0) continue;
      if (atravessam.some((sim, x) => sim && entre(x, a, b))) return false;
      for (let k = 0; k < i; k++) {
        const y = dobras[k];
        if (pos[y.a] < 0 || pos[y.b] < 0 || !juntasNoMesmoLugar(i, k)) continue;
        if ([a, b].includes(y.a) || [a, b].includes(y.b)) continue;
        if (entre(y.a, a, b) !== entre(y.b, a, b)) return false;
      }
    }
    return true;
  };

  const pos = blocos.map(() => -1);
  const pilha: number[] = [];
  let tentativas = 0;
  const buscar = (): boolean => {
    if (pilha.length === blocos.length) return true;
    if (++tentativas > 200000) return false;
    for (let b = 0; b < blocos.length; b++) {
      if (pos[b] >= 0 || acima.some(([x, y]) => x === b && pos[y] < 0)) continue;
      pos[b] = pilha.length;
      pilha.push(b);
      if (serve(pos) && buscar()) return true;
      pilha.pop();
      pos[b] = -1;
    }
    return false;
  };
  if (!buscar()) throw new ErroDobra("com esses vales e montanhas o papel passaria por dentro dele mesmo");
  return pilha;
}

// ---------- movimento no espaço ----------

const ID3: M3 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

function compor3(a: M3, b: M3): M3 {
  const r: M3 = [];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 4; j++) {
      let v = j === 3 ? a[i * 4 + 3] : 0;
      for (let k = 0; k < 3; k++) v += a[i * 4 + k] * b[k * 4 + j];
      r.push(v);
    }
  }
  return r;
}

const levar3 = (m: M3, [x, y, z]: number[]) => [0, 1, 2].map((i) => m[i * 4] * x + m[i * 4 + 1] * y + m[i * 4 + 2] * z + m[i * 4 + 3]);

// Giro em volta de uma reta do plano do papel.
function giro(reta: Reta, angulo: number): M3 {
  const [x, y] = reta.d;
  const [c, s] = [Math.cos(angulo), Math.sin(angulo)];
  const k = 1 - c;
  const m = [c + x * x * k, x * y * k, y * s, x * y * k, c + y * y * k, -x * s, -y * s, x * s, c];
  const [p, q] = reta.p;
  const t = [p - m[0] * p - m[1] * q, q - m[3] * p - m[4] * q, -m[6] * p - m[7] * q];
  return [m[0], m[1], m[2], t[0], m[3], m[4], m[5], t[1], m[6], m[7], m[8], t[2]];
}

// Resolve um sistema pequeno por eliminação de Gauss.
function resolver(a: number[][], b: number[]) {
  const n = b.length;
  const m = a.map((l, i) => [...l, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(m[k][i]) > Math.abs(m[p][i])) p = k;
    [m[i], m[p]] = [m[p], m[i]];
    for (let k = i + 1; k < n; k++) {
      const f = m[k][i] / m[i][i];
      for (let j = i; j <= n; j++) m[k][j] -= f * m[i][j];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    x[i] = (m[i][n] - m[i].slice(i + 1, n).reduce((s, v, k) => s + v * x[i + 1 + k], 0)) / m[i][i];
  }
  return x;
}

// Quando o papel cede, as pontas de dois blocos vizinhos não se encontram bem.
// Cada uma vai para o meio do caminho, e o bloco estica para acompanhar.
function emendar3(t: M3[], juntas: Junta[], retas: { reta: Reta; fim: number }[]): M3[] {
  const pontos: number[][] = [];
  const doBloco = t.map(() => new Set<number>());
  for (const j of juntas) {
    const { reta, fim } = retas[j.vinco];
    for (const p of [reta.p, soma(reta.p, reta.d, fim)]) {
      let i = pontos.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < EPS * 100);
      if (i < 0) i = pontos.push([p[0], p[1], 0]) - 1;
      doBloco[j.a].add(i);
      doBloco[j.b].add(i);
    }
  }
  let atual = t;
  for (let volta = 0; volta < 40; volta++) {
    const somas = pontos.map(() => [0, 0, 0, 0]);
    atual.forEach((m, b) => doBloco[b].forEach((i) => levar3(m, pontos[i]).concat(1).forEach((v, k) => (somas[i][k] += v))));
    const meio = somas.map((s) => s.slice(0, 3).map((v) => v / s[3]));
    atual = atual.map((m, b) => {
      const meus = [...doBloco[b]];
      if (!meus.length) return m;
      const c = [0, 1].map((k) => meus.reduce((s, i) => s + pontos[i][k], 0) / meus.length);
      // O ajuste mais perto do que o bloco já era.
      const a = [[1e-3, 0, 0], [0, 1e-3, 0], [0, 0, 1e-3]];
      const d = [0, 1, 2].map(() => [0, 0, 0]);
      for (const i of meus) {
        const x = [pontos[i][0] - c[0], pontos[i][1] - c[1], 1];
        const falta = levar3(m, pontos[i]).map((v, k) => meio[i][k] - v);
        x.forEach((u, r) => x.forEach((v, s) => (a[r][s] += u * v)));
        falta.forEach((f, k) => x.forEach((u, r) => (d[k][r] += f * u)));
      }
      const n = m.slice();
      d.forEach((l, k) => {
        const [u, v, w] = resolver(a, l);
        n[k * 4] += u;
        n[k * 4 + 1] += v;
        n[k * 4 + 3] += w - u * c[0] - v * c[1];
      });
      return n;
    });
  }
  return atual;
}

// Em cada momento, acha os ângulos dos vincos que mantêm todas as faces rígidas
// e juntas. Parte do meio do movimento, porque aberto e fechado são pontos em
// que a conta trava.
function caminho(n: number, juntas: Junta[], arvore: Junta[], retas: { reta: Reta; fim: number }[], vincos: Vinco[], junto: number[]) {
  const livres = juntas.filter((j) => !arvore.some((x) => x.id === j.id));

  // Vale positivo: o bloco que gira vem para a frente.
  const transformar = (angulos: number[]) => {
    const t: M3[] = new Array(n).fill(ID3);
    for (const j of arvore) t[j.b] = compor3(t[j.a], giro(retas[j.vinco].reta, angulos[j.id] * j.lado));
    return t;
  };

  // Quanto falta para as juntas que fecham as voltas se encontrarem.
  const sobra = (angulos: number[]) => {
    const t = transformar(angulos);
    return livres.flatMap((j) => {
      const { reta, fim } = retas[j.vinco];
      const alvo = compor3(t[j.a], giro(reta, angulos[j.id] * j.lado));
      return [reta.p, soma(reta.p, reta.d, fim), soma(reta.p, [-reta.d[1], reta.d[0]], fim)].flatMap((p) => {
        const [u, v] = [levar3(t[j.b], [...p, 0]), levar3(alvo, [...p, 0])];
        return u.map((x, k) => x - v[k]);
      });
    });
  };

  const alvo = juntas.map((j) => (vincos[j.vinco].tipo === "vale" ? Math.PI : -Math.PI));

  // Com muitos vincos, a mesma conta sai pelo lado dos ângulos, que é bem menor.
  // Um vinco só mexe nos blocos que vêm depois dele no caminho.
  const depois = new Map<number, Set<number>>();
  for (const j of arvore) {
    const blocos = new Set([j.b]);
    for (const k of arvore) if (blocos.has(k.a)) blocos.add(k.b);
    depois.set(j.id, blocos);
  }
  const noVinco = (j: Junta) => {
    const { reta, fim } = retas[j.vinco];
    return [reta.p, soma(reta.p, reta.d, fim), soma(reta.p, [-reta.d[1], reta.d[0]], fim)];
  };
  // Cada momento tem de avançar o seu tanto, senão a conta pula para uma posição
  // que serve, mas que fica longe do momento anterior.
  const passoGrande = (angulos: number[], r: number[], avanco: number, perto?: { chute: number[]; peso: number }) => {
    const n9 = r.length;
    const t = transformar(angulos);
    const jac = angulos.map(() => new Float64Array(n9));
    // Velocidade de um ponto que gira em volta do vinco, visto do bloco "a".
    const girar = (j: Junta, x: number[], l: Float64Array, em: number, sinal: number) => {
      const { reta } = retas[j.vinco];
      const o = levar3(t[j.a], [...reta.p, 0]);
      const e = levar3(t[j.a], [...soma(reta.p, reta.d), 0]).map((v, i) => (v - o[i]) * j.lado * sinal);
      const d = x.map((v, i) => v - o[i]);
      l[em] += e[1] * d[2] - e[2] * d[1];
      l[em + 1] += e[2] * d[0] - e[0] * d[2];
      l[em + 2] += e[0] * d[1] - e[1] * d[0];
    };
    livres.forEach((j, q) => {
      const alvo = compor3(t[j.a], giro(retas[j.vinco].reta, angulos[j.id] * j.lado));
      noVinco(j).forEach((p, k) => {
        const em = q * 9 + k * 3;
        const [u, v] = [levar3(t[j.b], [...p, 0]), levar3(alvo, [...p, 0])];
        for (const g of arvore) {
          const blocos = depois.get(g.id)!;
          if (blocos.has(j.b)) girar(g, u, jac[g.id], em, 1);
          if (blocos.has(j.a)) girar(g, v, jac[g.id], em, -1);
        }
        girar(j, v, jac[j.id], em, -1);
      });
    });
    const jtj = jac.map(() => new Array<number>(jac.length).fill(0));
    for (let i = 0; i < jac.length; i++) {
      for (let k = i; k < jac.length; k++) {
        let v = 0;
        for (let m = 0; m < n9; m++) v += jac[i][m] * jac[k][m];
        jtj[i][k] = jtj[k][i] = v;
      }
    }
    const topo = Math.max(...jtj.map((l, i) => l[i]));
    // Perto do lugar certo, menos amortecimento: chega em poucas voltas.
    const freio = Math.hypot(...r) < 1e-3 ? 1e-8 : 1e-5;
    const cede = perto?.peso ?? 0;
    const guia = alvo.map((v) => v / (Math.PI * Math.PI * alvo.length));
    const falta = angulos.reduce((s, v, i) => s + v * guia[i], 0) - avanco;
    const forca = topo * alvo.length * 10;
    jtj.forEach((l, i) => l.forEach((_, k) => (l[k] += guia[i] * guia[k] * forca)));
    jtj.forEach((l, i) => (l[i] += topo * freio + 1e-14 + cede));
    return resolver(jtj, jac.map((c, k) => -c.reduce((s, v, i) => s + v * r[i], 0) - guia[k] * falta * forca - (perto ? cede * (angulos[k] - perto.chute[k]) : 0)));
  };

  const projetar = (chute: number[], avanco: number, cede = 0) => {
    let angulos = chute;
    for (let volta = 0; volta < 200; volta++) {
      const r = sobra(angulos);
      if (Math.hypot(...r) < 1e-9) break;
      const h = 1e-6;
      if (angulos.length > 20) {
        const passo = passoGrande(angulos, r, avanco, cede ? { chute, peso: cede } : undefined);
        const calma = Math.min(1, 0.1 / Math.max(...passo.map(Math.abs)));
        angulos = angulos.map((v, i) => v + passo[i] * calma);
        if (cede && Math.max(...passo.map(Math.abs)) < 1e-7) break;
        continue;
      }
      const jac = angulos.map((_, k) => sobra(angulos.map((v, i) => (i === k ? v + h : v))).map((v, i) => (v - r[i]) / h));
      const jjt = r.map((_, i) => r.map((_, k) => jac.reduce((s, c) => s + c[i] * c[k], 0)));
      // Com o papel quase plano a conta é mal condicionada: o amortecimento
      // evita que um ajuste mínimo vire um salto.
      const maior = Math.max(...jjt.map((l, i) => l[i]));
      jjt.forEach((l, i) => (l[i] += maior * 1e-5 + 1e-14));
      const y = resolver(jjt, r);
      const passo = jac.map((c) => -c.reduce((s, v, i) => s + v * y[i], 0));
      const freio = Math.min(1, 0.1 / Math.max(...passo.map(Math.abs)));
      angulos = angulos.map((v, i) => v + passo[i] * freio);
    }
    return { angulos, erro: Math.hypot(...sobra(angulos)) };
  };

  const meio = QUADROS / 2;
  const lista: number[][] = new Array(QUADROS + 1);
  let pior = 0;
  const guardar = (k: number, chute: number[]) => {
    const r = projetar(chute, k / QUADROS);
    lista[k] = r.angulos;
    pior = Math.max(pior, r.erro);
  };
  lista[0] = alvo.map(() => 0);
  lista[QUADROS] = alvo;
  let firme = 0;
  if (juntas.length > 20) {
    // Do fechado para o aberto, com o papel rígido, até onde os ângulos deixam.
    for (firme = QUADROS; firme > 1; firme--) {
      const k = firme - 1;
      const antes = lista[firme];
      const { angulos, erro } = projetar(antes.map((v) => (v * k) / firme), k / QUADROS);
      if (erro > 1e-5 || angulos.some((v, i) => v * alvo[i] < 0 || Math.abs(v) > Math.PI + 1e-3 || Math.abs(v - antes[i]) > 0.3)) break;
      lista[k] = angulos;
    }
    // Daí até a folha aberta o papel cede um pouco, como na mão.
    for (let k = firme - 1; k > 0; k--) lista[k] = projetar(lista[firme].map((v) => (v * k) / firme), k / QUADROS, 1e-3).angulos;
    if (firme > 1) pior = 1;
  } else {
    guardar(meio, alvo.map((v) => v / 2));
    for (let k = meio + 1; k < QUADROS; k++) guardar(k, lista[k - 1].map((v, i) => v + (alvo[i] - v) / (QUADROS - k + 1)));
    for (let k = meio - 1; k > 0; k--) guardar(k, lista[k + 1].map((v) => (v * k) / (k + 1)));
  }

  const quadros = lista.map((l, k) => (k > 0 && k < firme ? emendar3(transformar(l), juntas.filter((j) => junto[j.a] === j.a && junto[j.b] === j.b), retas).map((_, b, t) => t[junto[b]]) : transformar(l)));
  return {
    angulos: lista,
    chaves: Array.from({ length: n }, (_, b) => quadros.map((t) => t[b].map((v) => Math.round(v * 1e6) / 1e6))),
    exato: pior < 1e-5,
  };
}
