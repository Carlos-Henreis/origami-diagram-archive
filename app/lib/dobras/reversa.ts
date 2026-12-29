import { ErroDobra, fronteira, lugar, numerar, type Face, type Plano } from "./papel";
import {
  EPS,
  aplicar,
  compor,
  cruzamento,
  distancia,
  escalar,
  espelho,
  menos,
  mesmaMatriz,
  mesmaReta,
  normal,
  retaPor,
  sobrepoe,
  soma,
  tamanho,
  unitario,
  type P,
  type Reta,
} from "./plano";
import type { Movimento } from "./roteiro";

// Dobra reversa para dentro: a ponta entra no meio das camadas e sai virada.
//
// Papel rígido só faria isso desdobrando o modelo inteiro. Na mão, as camadas
// abrem um pouco e a ponta salta para o outro lado, entortando. O caminho aqui
// é esse: abrir e fechar são exatos, e só o salto estica o papel.

type V = [number, number, number];
type Mapa = number[];

const FECHADO = 'este canto está fechado dos dois lados. Por enquanto, "afundar" só funciona num canto com uma beirada aberta';

const MOMENTOS = 48;
// Quanto cada lado abre, no máximo.
const ABERTURA = (50 * Math.PI) / 180;

const vetor = (v: V, w: V): V => [v[1] * w[2] - v[2] * w[1], v[2] * w[0] - v[0] * w[2], v[0] * w[1] - v[1] * w[0]];

// Leva "b" a "b" e as direções u e v do plano a u3 e v3 no espaço.
export function levar(b: P, u: P, v: P, u3: V, v3: V): Mapa {
  const det = u[0] * v[1] - u[1] * v[0];
  const cx = u3.map((x, i) => (x * v[1] - v3[i] * u[1]) / det) as V;
  const cy = u3.map((x, i) => (v3[i] * u[0] - x * v[0]) / det) as V;
  const n = vetor(cx, cy);
  const t = Math.hypot(...n) || 1;
  return [0, 1, 2].flatMap((i) => [cx[i], cy[i], n[i] / t, (i < 2 ? b[i] : 0) - cx[i] * b[0] - cy[i] * b[1]]);
}

// Aplica primeiro n, depois m.
const juntarMapas = (m: Mapa, n: Mapa): Mapa =>
  [0, 1, 2].flatMap((i) =>
    [0, 1, 2, 3].map((j) => [0, 1, 2].reduce((s, k) => s + m[i * 4 + k] * n[k * 4 + j], j === 3 ? m[i * 4 + 3] : 0))
  );
const ponto = (m: Mapa, [x, y]: P): V => [0, 1, 2].map((i) => m[i * 4] * x + m[i * 4 + 1] * y + m[i * 4 + 3]) as V;

// Gira em volta de uma reta do plano. O lado para onde "n" aponta sobe.
function giro(b: P, d: P, n: P, angulo: number): Mapa {
  const [c, s] = [Math.cos(angulo), Math.sin(angulo)];
  return levar(b, d, n, [d[0], d[1], 0], [n[0] * c, n[1] * c, s]);
}

type Encontro = { a: Face; b: Face; onde: [P, P]; reta: Reta };

// Os lugares em que duas faces se juntam numa dobra já feita.
function encontros(faces: Face[]): Encontro[] {
  return faces.flatMap((a, i) =>
    faces.slice(i + 1).flatMap((b): Encontro[] => {
      if (mesmaMatriz(a.m, b.m)) return [];
      const s = fronteira(a, b);
      if (!s) return [];
      const onde = s.map((p) => aplicar(a.m, p)) as [P, P];
      return [{ a, b, onde, reta: retaPor(...onde) }];
    })
  );
}

const marca = (f: Face) => f.abas.filter((x) => x.startsWith("#"));
// As duas metades de uma ponta que já foi invertida.
const metades = (a: Face, b: Face) => marca(a).some((x) => marca(b).includes(x.endsWith("+") ? x.slice(0, -1) + "-" : x.slice(0, -1) + "+"));

// "todas" abre o modelo inteiro. "fora" vira a ponta por cima do corpo, que fica
// guardado dentro dela. "ponta" inverte só uma das pontas guardadas uma na outra.
// "nome" batiza a ponta que virou.
export type Jeito = { todas: boolean; afundando?: boolean; fora?: boolean; ponta?: boolean; nome?: string };

// Quanto a ponta abre sozinha, quando o corpo está preso e não abre com ela.
const FOLGA = (20 * Math.PI) / 180;

export function reversa(plano: Plano, { todas, afundando = false, fora = false, ponta = false, nome: batismo }: Jeito) {
  const { movem, ficam, reta } = plano;
  const camadas = [...new Set(movem.map((f) => f.camada))].sort((a, b) => b - a);
  const naPonta = encontros(movem);

  // A ponta entra pelo meio: o vão em que mais camadas estão presas pela lombada.
  let vao: { i: number; presas: Encontro[] } | null = null;
  const doMeio = (i: number) => Math.abs(i - camadas.length / 2);
  for (let i = 1; i < camadas.length; i++) {
    const presas = naPonta.filter(({ a, b }) => a.camada >= camadas[i - 1] !== b.camada >= camadas[i - 1]);
    if (!presas.length || !presas.every((e) => mesmaReta(e.reta, presas[0].reta))) continue;
    if (!vao || presas.length > vao.presas.length || (presas.length === vao.presas.length && doMeio(i) < doMeio(vao.i))) {
      vao = { i, presas };
    }
  }
  if (!vao && afundando) throw new ErroDobra(FECHADO);
  if (!vao) throw new ErroDobra("esta ponta não dá para inverter, porque as camadas dela não estão presas por uma dobra só");
  const lombada = vao.presas[0].reta;
  const b = cruzamento(lombada, reta);
  if (!b) throw new ErroDobra("a dobra precisa cruzar a lombada da ponta");
  const dentroDaFrente = camadas[vao.i - 1];
  const dentroDeTras = camadas[vao.i];

  // "v" vai pela lombada até a ponta, "n" entra no papel e "u" segue o vinco.
  const fim = vao.presas.flatMap((e) => e.onde).sort((p, q) => tamanho(menos(q, b)) - tamanho(menos(p, b)))[0];
  const v = unitario(menos(fim, b));
  const saldo = movem.flatMap(lugar).reduce((s, p) => s + distancia({ p: b, d: v }, p), 0);
  const n = saldo > 0 ? normal(v) : soma([0, 0], normal(v), -1);
  // Com papel dos dois lados da lombada, não há beirada aberta por onde entrar.
  if (afundando && movem.flatMap(lugar).some((p) => escalar(menos(p, b), n) < -EPS * 100)) throw new ErroDobra(FECHADO);
  const u: P = escalar(reta.d, n) > 0 ? reta.d : [-reta.d[0], -reta.d[1]];
  const beta = Math.atan2(escalar(u, n), escalar(u, v));

  if (fora && beta < Math.PI / 2 - EPS) throw new ErroDobra('esta linha leva a ponta para o lado aberto do papel. Para isso, use "lado: dentro"');
  if (ponta && !fora && beta > Math.PI / 2 + EPS) throw new ErroDobra('esta linha leva a ponta para o lado da lombada. Para isso, use "lado: fora"');
  if (fora || ponta) {
    // Para fora, a ponta precisa ser a de fora. Para dentro, a de dentro.
    const noCaminho = (g: Face, s: 1 | -1) =>
      ficam.some((f) => (fora ? (f.camada - g.camada) * s > 0 : (g.camada - f.camada) * s > 0 && (s === 1 ? f.camada > dentroDeTras : f.camada < dentroDaFrente)) && sobrepoe(lugar(f), lugar(g)));
    if (movem.some((g) => noCaminho(g, g.camada >= dentroDaFrente ? 1 : -1))) {
      throw new ErroDobra(fora ? "esta ponta está guardada dentro de outra, e não dá para virar para fora" : "há papel dentro desta ponta, e não dá para virar para dentro");
    }
  }

  // Quem abre para a frente e quem abre para trás.
  // Ao afundar, só abre a aba do canto: o que está ao lado dela fica parado.
  const doCanto = (f: Face) => !afundando || movem.some((g) => mesmaMatriz(f.m, g.m) && fronteira(f, g));
  const frente = new Set(ficam.filter((f) => f.camada >= dentroDaFrente && doCanto(f)));
  const tras = new Set(ficam.filter((f) => f.camada <= dentroDeTras));
  const juntas = encontros(ficam);
  const naLombada = (e: Encontro) => mesmaReta(e.reta, lombada);
  const cola = ficam.flatMap((a, i) =>
    ficam.slice(i + 1).flatMap((c) => (mesmaMatriz(a.m, c.m) && fronteira(a, c) ? [[a, c]] : []))
  );
  const pares = [...juntas.filter((e) => !naLombada(e) && !metades(e.a, e.b)).map((e) => [e.a, e.b]), ...cola];
  for (let mudou = true; mudou; ) {
    mudou = false;
    for (const [x, y] of [...pares, ...pares.map(([p, q]) => [q, p])]) {
      if (frente.has(y) || tras.has(y)) continue;
      const lado = frente.has(x) ? frente : tras.has(x) ? tras : null;
      if (lado) mudou = !!lado.add(y);
    }
  }
  // Se os lados também estão presos em outro lugar, o modelo não abre.
  let abre = !pares.some(([x, y]) => frente.has(x) !== frente.has(y));

  // Pontas invertidas antes, no meio das camadas: elas acompanham a abertura.
  const antigas = juntas
    .filter((e) => metades(e.a, e.b) && !naLombada(e) && frente.has(e.a) !== frente.has(e.b))
    .flatMap((e) => {
      const grupo = (f: Face) => ficam.filter((g) => frente.has(g) === frente.has(f) && marca(g).some((x) => marca(f).includes(x)));
      return [e.a, e.b].map((f) => {
        const faces = grupo(f);
        const vinco = juntas.find((j) => faces.includes(j.a) !== faces.includes(j.b) && !metades(j.a, j.b));
        const c = vinco && cruzamento(vinco.reta, e.reta);
        if (!vinco || !c || Math.abs(distancia(lombada, c)) > EPS * 100) {
          abre = false;
          return null;
        }
        const longe = (s: [P, P]) => unitario(menos(tamanho(menos(s[0], c)) > tamanho(menos(s[1], c)) ? s[0] : s[1], c));
        const [uk, vk] = [longe(vinco.onde), longe(e.onde)];
        // A direção que a lombada desta ponta tinha antes de inverter.
        const k = 2 * escalar(uk, vk);
        const v0: P = [k * uk[0] - vk[0], k * uk[1] - vk[1]];
        return { faces, b: c, u: uk, v: vk, v0, beta: Math.atan2(escalar(uk, n), escalar(uk, v0)) };
      });
    })
    .filter((x) => x !== null);
  const emAntiga = (f: Face) => antigas.find((x) => x.faces.includes(f));

  // Abas que passam da lombada, como uma asa levantada, abrem para fora.
  const passa = (f: Face) => !emAntiga(f) && lugar(f).some((p) => escalar(menos(p, b), n) < -EPS * 100);
  const asa = (lado: Set<Face>) => {
    const faces = [...lado].filter(passa);
    if (!faces.length) return null;
    const presas = juntas.filter((e) => lado.has(e.a) && lado.has(e.b) && faces.includes(e.a) !== faces.includes(e.b));
    if (!presas.length || !presas.every((e) => mesmaReta(e.reta, presas[0].reta))) {
      abre = false;
      return null;
    }
    const { p, d } = presas[0].reta;
    const s = faces.flatMap(lugar).reduce((t, q) => t + distancia(presas[0].reta, q), 0);
    return { faces, p, d, n: s > 0 ? normal(d) : soma([0, 0], normal(d), -1) };
  };
  const asas = { 1: todas ? asa(frente) : null, [-1]: todas ? asa(tras) : null } as Record<1 | -1, ReturnType<typeof asa>>;
  if (!todas && [...frente].some(passa)) abre = false;

  const maximo = abre ? ABERTURA : 0;
  const solta = !abre && (fora || ponta);
  // Para fora, a ponta vai pelo outro lado, em volta da lombada.
  const volta = fora ? 2 * Math.PI : 0;
  const salto = (abertura: number, angulo: number) => 2 * Math.atan2(Math.sin(angulo) * Math.cos(abertura), Math.cos(angulo));
  const suave = (x: number) => x * x * (3 - 2 * x);
  const emPe = (d: P, abertura: number, s: 1 | -1): V => {
    const [l, w] = [escalar(d, v), escalar(d, n)];
    const p = soma([v[0] * l, v[1] * l], n, w * Math.cos(abertura));
    return [p[0], p[1], s * w * Math.sin(abertura)];
  };
  const deitada = (d: P, angulo: number): V => {
    const p = soma([d[0] * Math.cos(angulo), d[1] * Math.cos(angulo)], n, Math.sin(angulo));
    return [p[0], p[1], 0];
  };

  // Um mapa por grupo de faces e por momento.
  const movimentos: { chaves: Mapa[] }[] = [];
  const criar = (conta: (abertura: number, angulo: number) => Mapa, sozinha = false) => {
    const chaves: Mapa[] = [];
    const limite = sozinha && solta ? FOLGA : maximo;
    for (let i = 0; i <= MOMENTOS; i++) {
      const t = i / MOMENTOS;
      const abertura = limite * (t < 0.3 ? suave(t / 0.3) : t < 0.6 ? 1 : suave((1 - t) / 0.4));
      const alvo = salto(abertura, beta) - volta;
      const m = conta(abertura, t < 0.3 ? 0 : t < 0.6 ? alvo * suave((t - 0.3) / 0.3) : alvo);
      // Só com algumas camadas, o resto do modelo fica parado e a frente abre em dobro.
      chaves.push(todas ? m : juntarMapas(giro(b, v, n, abertura), m));
    }
    movimentos.push({ chaves });
    return movimentos.length - 1;
  };
  const corpo = (abertura: number, s: 1 | -1) => giro(b, v, n, s * abertura);

  const indices = new Map<Face, number>();
  for (const [lado, s] of [[frente, 1], [tras, -1]] as const) {
    if (s === -1 && !todas) continue;
    const i = criar((a) => corpo(a, s));
    lado.forEach((f) => indices.set(f, i));
    const w = asas[s];
    if (w) {
      const pontos = w.faces.flatMap(lugar);
      const k = criar((a) => {
        const com = (angulo: number) => juntarMapas(corpo(a, s), giro(w.p, w.d, w.n, s * angulo));
        // O menor ângulo que não deixa a asa atravessar o meio.
        let [de, ate] = [0, Math.PI / 2];
        if (pontos.every((p) => ponto(com(0), p)[2] * s > -EPS)) return com(0);
        for (let j = 0; j < 30; j++) {
          const m = (de + ate) / 2;
          if (pontos.every((p) => ponto(com(m), p)[2] * s > -EPS)) ate = m;
          else de = m;
        }
        return com(ate);
      });
      w.faces.forEach((f) => indices.set(f, k));
    }
  }
  for (const x of antigas) {
    const s = frente.has(x.faces[0]) ? 1 : -1;
    const i = criar((a) => levar(x.b, x.u, x.v, emPe(x.u, a, s), deitada(x.v0, salto(a, x.beta))));
    x.faces.forEach((f) => indices.set(f, i));
  }

  const r = espelho(reta);
  const nome = `#${Math.max(0, ...[...movem, ...ficam].flatMap(marca).map((x) => parseInt(x.slice(1)))) + 1}`;
  const pontas = ([1, -1] as const).flatMap((s) => {
    const minhas = movem.filter((f) => (s === 1 ? f.camada >= dentroDaFrente : f.camada <= dentroDeTras));
    const i = criar((a, angulo) => levar(b, u, v, emPe(u, a, s), deitada(v, angulo)), true);
    // De dentro para fora, a ordem se inverte: a camada de dentro encosta no corpo.
    const ordem = [...new Set(minhas.map((f) => f.camada))].sort((x, y) => (x - y) * s);
    const passo = (dentroDaFrente - dentroDeTras) / (camadas.length + 1);
    const base = s === 1 ? dentroDaFrente : dentroDeTras;
    // Para fora, a camada que encosta no corpo é a que estava mais longe do meio.
    const pousos = minhas.map((f) => lugar({ ...f, m: compor(r, f.m) }));
    const embaixo = ficam.filter((f) => pousos.some((p) => sobrepoe(p, lugar(f))));
    const topo = Math.max(...[...minhas, ...embaixo].map((f) => f.camada * s));
    return minhas.map((f): Face => ({
      ...f,
      m: compor(r, f.m),
      inicio: { m: f.m, camada: f.camada },
      movimento: i,
      camada: fora ? s * (topo + (ordem.length - ordem.indexOf(f.camada)) / (ordem.length + 1)) : base - s * passo * (ordem.indexOf(f.camada) + 1),
      abas: [...f.abas, nome + (s === 1 ? "+" : "-"), ...(batismo ? [batismo] : [])],
    }));
  });
  const paradas = ficam.map((f): Face => (indices.has(f) ? { ...f, inicio: { m: f.m, camada: f.camada }, movimento: indices.get(f) } : f));
  return {
    faces: numerar([...paradas, ...pontas]),
    movimentos: movimentos.map(({ chaves }): Movimento => ({ tipo: "chaves", chaves })),
  };
}

