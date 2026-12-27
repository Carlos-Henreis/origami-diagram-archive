import { levarTriangulo, mover, type V } from "./movimento";
import { ErroDobra, dividir, fronteira, lugar, type Face } from "./papel";
import { EPS, aplicar, centroide, distancia, menos, retaPor, tamanho, type Matriz, type P, type Reta, type Segmento } from "./plano";
import type { Movimento } from "./roteiro";
import type { Malha } from "./soprar";

// Uma cesta com fundo de saco de papel. O papel está plano, com as duas pontas
// dobradas para dentro. Primeiro sobe uma parede e depois a outra, e as pontas
// fecham em volta delas ("levantar"). A beirada de cada ponta, a barra, dobra junto
// com a primeira parede: do lado dela para o branco, e do outro para a cor. Assim
// as duas barras terminam escondidas entre as abas. Só a barra cede um pouco, na
// quina do fundo; o resto do papel é rígido. Depois a boca
// vira um oval ("arredondar") e a borda enrola para dentro ("enrolar").
//
// As contas usam a folha aberta: "x" ao longo da cesta e "y" atravessado, com o
// centro no zero. O fundo vai de -meioComprido a meioComprido e de -meioLargo a
// meioLargo, e cada ponta termina em "fim", onde a barra dobra.

const QUADROS = 24;
// Quanto a cesta se inclina para trás, para mostrar o lado de dentro e o de fora.
const INCLINA = 0.7;
// Espessura de uma camada no papel curvo.
const FOLHA = 0.0004;

const PI = Math.PI;
const soma3 = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const vezes = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const interno = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const externo = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const girar = (v: V, eixo: V, a: number): V =>
  soma3(soma3(vezes(v, Math.cos(a)), externo(eixo, v), Math.sin(a)), eixo, interno(eixo, v) * (1 - Math.cos(a)));
const suave = (x: number) => x * x * (3 - 2 * x);

// "t2" tem a barra em dois pedaços, porque é ela que cede na quina.
type Zona = "fundo" | "parede1" | "parede2" | "aba1" | "aba2" | "t1" | "t2" | "t3" | "t4";

export type Cesta = {
  meioComprido: number;
  meioLargo: number;
  fim: number;
  alto: number;
  // Leva a folha para a tela, pelo lugar do fundo.
  fundo: Matriz;
  // De que lado de "y" está a parede que sobe primeiro.
  primeira: 1 | -1;
  pecas: { f: Face; zona: Zona; lado: 1 | -1; barra: 0 | 1 | 2 }[];
  // Quantas paredes já subiram.
  paredes: number;
  // As linhas da folha em que a borda pode enrolar, pela altura na parede.
  niveis: number[];
  oval: number;
  voltas: number[];
};

const FORMATO =
  '"levantar" precisa do papel plano, com as duas pontas dobradas para dentro na mesma medida';

// Uma linha da folha que não muda de altura, e a altura dela.
function alturaDe(trechos: Segmento[], nome: string): number {
  const y = trechos.flat().map((p) => p[1]);
  if (y.some((v) => Math.abs(v - y[0]) > 1e-4)) throw new ErroDobra(`"${nome}" precisa ser uma linha reta ao longo da cesta`);
  return y[0];
}

export function montarCesta(faces: Face[], trechos: Segmento[], nome: string, barra: Segmento[], vincos: Segmento[]): Cesta {
  const y0 = alturaDe(trechos, nome);
  const meioLargo = Math.abs(y0);
  const primeira = y0 > 0 ? 1 : -1;
  const cantos = faces.flatMap((f) => f.o);
  const borda = [0, 1].map((k) => Math.max(...cantos.map((p) => p[k])));
  const base = faces.find((f) => f.o.some((p) => p[0] > EPS) && f.o.some((p) => p[0] < -EPS));
  if (!base || meioLargo < EPS) throw new ErroDobra(FORMATO);
  const xs = [...new Set(cantos.map((p) => Math.round(Math.abs(p[0]) * 1e6) / 1e6))].sort((a, b) => a - b);
  if (xs.length !== 2) throw new ErroDobra(FORMATO);
  const [meioComprido, ponta] = xs;
  const daBarra = barra.flat().map((p) => Math.abs(p[0]));
  const fim = daBarra[0];
  if (daBarra.some((x) => Math.abs(x - fim) > 1e-4)) throw new ErroDobra('a linha de "barra" precisa atravessar a ponta de um lado ao outro');
  const alto = borda[1] - meioLargo;
  // Onde cada ponto da folha tem que estar no papel plano.
  const plano = ([x, y]: P): P => aplicar(base.m, [Math.abs(x) > meioComprido ? Math.sign(x) * (2 * meioComprido - Math.abs(x)) : x, y]);
  if (!faces.every((f) => f.o.every((p) => tamanho(menos(plano(p), aplicar(f.m, p))) < 1e-4))) throw new ErroDobra(FORMATO);
  const aba = fim - meioComprido;
  if (!(aba > meioLargo && aba <= 2 * meioLargo + EPS && fim < ponta - EPS && 2 * fim - ponta >= meioComprido + meioLargo - EPS)) {
    throw new ErroDobra("as pontas precisam ser mais compridas que metade da largura do fundo, e a barra não pode passar do bico da diagonal");
  }

  // Separa o papel onde ele dobra: nas beiradas do fundo e, nas pontas, nas
  // diagonais. A barra repete, espelhadas, as dobras da folha em que vai encostar.
  const tela = (x: number, y: number) => aplicar(base.m, [x, y]);
  const cortar = (l: Face[], r: Reta) => l.flatMap((f) => dividir(f, r).filter((x) => x !== null));
  const pecas = faces.flatMap((f) => {
    let l = [f];
    for (const s of [1, -1]) l = cortar(l, retaPor(tela(-1, s * meioLargo), tela(1, s * meioLargo)));
    if (f === base) return l.map((g) => peca(g, "fundo", 1, false));
    const lado = centroide(f.o)[0] > 0 ? 1 : -1;
    // Um ponto da ponta, na folha, no lugar em que ele está agora.
    const daPonta = (x: number, y: number) => tela(lado * (2 * meioComprido - x), y);
    const bico = meioComprido + meioLargo;
    return cortar(l, retaPor(daPonta(fim, -1), daPonta(fim, 1))).flatMap((g) => {
      const naBarra = Math.abs(centroide(g.o)[0]) > fim;
      if (Math.abs(centroide(g.o)[1]) > meioLargo) return [peca(g, "aba1", lado, naBarra)];
      const diagonal = (s: number) =>
        naBarra ? retaPor(daPonta(fim, s * (fim - bico)), daPonta(2 * fim - bico, 0)) : retaPor(daPonta(meioComprido, s * meioLargo), daPonta(bico, 0));
      const partes = cortar(cortar([g], diagonal(1)), diagonal(-1)).map((h) => peca(h, "t1", lado, naBarra));
      // Na barra, o pedaço da quina se divide em dois triângulos.
      return partes.flatMap((h) => {
        if (h.zona !== "t2" || !h.barra) return [h];
        const corte = retaPor(daPonta(fim, primeira * (fim - bico)), daPonta(ponta, primeira * meioLargo));
        const daQuina = distancia(corte, daPonta(fim, primeira * meioLargo));
        return cortar([h.f], corte).map((f) => ({ ...h, f, barra: distancia(corte, centroide(lugar(f))) * daQuina > 0 ? (1 as const) : (2 as const) }));
      });
    });
  });
  function peca(f: Face, qual: "fundo" | "aba1" | "t1", lado: 1 | -1, naBarra: boolean): Cesta["pecas"][number] {
    const barra = naBarra ? 1 : 0;
    // Com a primeira parede do lado positivo, e a barra já no lugar em que encosta.
    const o = centroide(f.o);
    const y = o[1] * primeira;
    if (qual === "fundo") return { f, zona: Math.abs(y) < meioLargo ? "fundo" : y > 0 ? "parede1" : "parede2", lado, barra };
    if (qual === "aba1") return { f, zona: y > 0 ? "aba1" : "aba2", lado, barra };
    // As quatro partes em volta do bico, que fica a "meioLargo" da dobra da ponta.
    const x = naBarra ? 2 * fim - Math.abs(o[0]) : Math.abs(o[0]);
    const d = meioComprido + meioLargo - x;
    const zona = Math.abs(y) < Math.abs(d) ? (d > 0 ? "t1" : "t4") : y > 0 ? "t2" : "t3";
    return { f, zona, lado, barra };
  }

  const compridas = vincos.filter(([a, b]) => Math.abs(a[1] - b[1]) < 1e-5 && Math.abs(a[0] - b[0]) > 2 * meioComprido - EPS);
  const niveis = [...new Set(compridas.map(([a]) => Math.round((Math.abs(a[1]) - meioLargo) * 1e6) / 1e6))].filter((h) => h > EPS && h < alto - EPS);
  return { meioComprido, meioLargo, fim, alto, fundo: base.m, primeira, pecas, paredes: 0, niveis: niveis.sort((a, b) => a - b), oval: 0, voltas: [] };
}

// ---------- as paredes ----------

// Do espaço da cesta para a tela, com o modelo inclinado para trás.
function naTela(c: Cesta, [x, y, z]: V, inclina: number): V {
  const [sobe, vem] = [y * c.primeira * Math.cos(inclina) + z * Math.sin(inclina), z * Math.cos(inclina) - y * c.primeira * Math.sin(inclina)];
  const [a, b] = aplicar(c.fundo, [x, sobe * c.primeira]);
  return [a, b, vem];
}

// Onde está um ponto da folha (sem contar a barra) com a primeira parede em "d" e
// a segunda em "e", de 0 a meia volta. "y" já vem com a primeira parede no lado
// positivo. A diagonal vira "d", e a parede sobe o que a aba dela pede: o ângulo
// reto entre a aba e a parede não muda.
function rigido(c: Cesta, zona: Zona, lado: number, [x, y]: P, d: number, e: number): V {
  const [b, a] = [c.meioComprido, c.meioLargo];
  const ax = Math.abs(x);
  const espelhar = ([u, v, w]: V): V => [u * lado, v, w];
  const parede = (py: number, t: number): V => {
    const sobe = t > PI - 1e-9 ? PI / 2 : Math.atan(Math.tan(t / 2) / Math.SQRT2);
    const w: V = [0, Math.cos(sobe), Math.sin(sobe)];
    const u: V = ax <= b ? [1, 0, 0] : [-0.5 - Math.cos(t) / 2, -0.5 + Math.cos(t) / 2, Math.sin(t) / Math.SQRT2];
    return soma3(soma3([b, a, 0], u, ax - b), w, py - a);
  };
  if (zona === "fundo") return [x, y, 0];
  if (zona === "parede1" || zona === "aba1") return espelhar(parede(y, d));
  if (zona === "parede2" || zona === "aba2") {
    const [u, v, w] = parede(-y, e);
    return espelhar([u, -v, w]);
  }
  let p: V = [2 * b - ax, y, 0];
  const diagonal = Math.SQRT1_2;
  if (zona === "t2" || zona === "t4") p = soma3([b, a, 0], girar(soma3(p, [b, a, 0], -1), [diagonal, diagonal, 0], d));
  if (zona === "t3" || zona === "t4") p = soma3([b, -a, 0], girar(soma3(p, [b, -a, 0], -1), [-diagonal, diagonal, 0], e));
  return espelhar(p);
}

// Em que altura cada parte fica depois que a parede sobe, na direção que era para
// cima no papel plano. Quem virou de cabeça para baixo conta ao contrário, e a barra
// vira uma vez a mais que a folha dela.
const ALTURAS: Record<Zona, [number, number][]> = {
  // [folha, barra] depois da primeira parede e depois da segunda.
  fundo: [[0, 0], [0, 0]],
  parede1: [[0, 0], [0, 0]],
  parede2: [[0, 0], [0, 0]],
  aba1: [[0, 1], [0, 1]],
  aba2: [[1, -2], [-2, 1]],
  t1: [[1, 1], [1, 1]],
  t2: [[-3, 4], [-3, 4]],
  t3: [[1, -2], [-8, 7]],
  t4: [[-3, 4], [6, -5]],
};

export type Passo = {
  faces: Face[];
  movimentos: Movimento[];
  contornos: [[number, P, P][], [number, P, P][]];
};

type Momento = { d: number; e: number; barra: number; inclina: number };

// A barra e a diagonal se cruzam, e fecham no mesmo ritmo para o papel não rasgar.
const barraCom = (d: number) => (d > PI - 1e-9 ? PI : 2 * Math.atan(Math.SQRT1_2 * Math.tan(d / 2)));

// Onde está um ponto da barra, que gira em volta da linha "fim".
function naBarra(c: Cesta, zona: Zona, [x, y]: P, { d, e, barra }: Momento): V {
  const base = (z: Zona) => {
    const o = rigido(c, z, 1, [c.fim, y], d, e);
    const u = soma3(rigido(c, z, 1, [c.fim + 1, y], d, e), o, -1);
    const v = soma3(rigido(c, z, 1, [c.fim, y + 1], d, e), o, -1);
    return { o, u, branco: externo(u, v) };
  };
  const { o, u, branco } = base(zona);
  let para = zona === "aba1" || zona === "t2" || zona === "t4" ? branco : vezes(branco, -1);
  // Na quina do fundo a aba e a ponta fazem ângulo, e a barra passa pelo meio dele.
  if ((zona === "aba1" || zona === "t2") && Math.abs(y - c.meioLargo) < 1e-9) {
    para = soma3(base("aba1").branco, base("t2").branco);
    para = vezes(para, 1 / tamanho3(para));
  }
  return soma3(soma3(o, u, (x - c.fim) * Math.cos(barra)), para, (x - c.fim) * Math.sin(barra));
}

const chavesDe = (c: Cesta, { zona, lado, barra }: Pick<Cesta["pecas"][number], "zona" | "lado" | "barra">, momentos: Momento[]) => {
  const [b, a, f] = [c.meioComprido, c.meioLargo, c.fim];
  // Três pontos da folha dentro da zona, e onde eles estão no papel plano.
  const naPonta = zona.startsWith("aba") || zona.startsWith("t");
  const s = zona === "parede2" || zona === "aba2" ? -1 : 1;
  const x = naPonta ? b + a / 2 : 0;
  const [borda, bico] = [0.5, f - b - a];
  let folha: [P, P, P] = [[x, s * a], [x + a / 4, s * a], [x, s * (a + 0.1)]];
  if (barra && zona === "t2") folha = barra === 1 ? [[f, a], [borda, a], [f, bico]] : [[borda, a], [2 * f - b - a, 0], [f, bico]];
  else if (barra) folha = [[f, s * a], [borda, s * a], [f, s * (a + 0.1)]];
  const plano = folha.map(([u, v]) => aplicar(c.fundo, [lado * (naPonta ? 2 * b - u : u), v * c.primeira])) as [P, P, P];
  return momentos.map((m) => {
    const onde = (p: P): V => {
      const [u, v, w] = barra ? naBarra(c, zona, p, m) : rigido(c, zona, 1, p, m.d, m.e);
      return naTela(c, emFolha(c, [u * lado, v, w]), m.inclina);
    };
    return levarTriangulo(plano, folha.map(onde) as [V, V, V]).map((v) => Math.round(v * 1e7) / 1e7);
  });
};
// A conta das paredes usa a primeira no lado positivo de "y"; aqui volta para a folha.
const emFolha = (c: Cesta, [x, y, z]: V): V => [x, y * c.primeira, z];

export function levantar(c: Cesta, trechos: Segmento[], nome: string): Passo {
  const y = alturaDe(trechos, nome);
  if (Math.abs(Math.abs(y) - c.meioLargo) > 1e-4) throw new ErroDobra(`"${nome}" não é uma beirada do fundo`);
  if (c.paredes === 2) throw new ErroDobra("as duas paredes já estão em pé");
  if ((Math.sign(y) === c.primeira) !== (c.paredes === 0)) throw new ErroDobra(`a parede de "${nome}" já está em pé`);
  const segunda = c.paredes === 1;
  const momentos = Array.from({ length: QUADROS + 1 }, (_, q): Momento => {
    const t = q / QUADROS;
    return segunda ? { d: PI, e: PI * t, barra: PI, inclina: INCLINA } : { d: PI * t, e: 0, barra: barraCom(PI * t), inclina: INCLINA * suave(t) };
  });
  const { movimentos, qual } = mexer(c, c.pecas, momentos);
  const camada = (p: Cesta["pecas"][number], depois: number) => (depois < 0 ? p.f.camada : ALTURAS[p.zona][depois][p.barra ? 1 : 0]);
  const faces = c.pecas.map((p): Face => ({
    ...p.f,
    camada: camada(p, c.paredes),
    inicio: { m: p.f.m, camada: camada(p, c.paredes - 1) },
    movimento: qual(p),
  }));
  c.paredes++;
  return { faces, movimentos, contornos: [dobras(faces, movimentos, 0), dobras(faces, movimentos, 1)] };
}

// Um movimento para cada grupo de peças que anda junto.
function mexer(c: Cesta, pecas: Cesta["pecas"], momentos: Momento[]) {
  const chave = (p: Cesta["pecas"][number]) => `${p.zona} ${p.lado} ${p.barra}`;
  const grupos = new Map(pecas.map((p) => [chave(p), p]));
  const ordem = [...grupos.keys()];
  return {
    movimentos: [...grupos.values()].map((p): Movimento => ({ tipo: "chaves", chaves: chavesDe(c, p, momentos) })),
    qual: (p: Cesta["pecas"][number]) => ordem.indexOf(chave(p)),
  };
}

// As beiradas em que duas faces vizinhas não estão retas uma com a outra.
function dobras(faces: Face[], movimentos: Movimento[], t: number): [number, P, P][] {
  const onde = (f: Face, p: P) => mover(movimentos, f.movimento, aplicar(f.m, p), t);
  const saida: [number, P, P][] = [];
  faces.forEach((a, i) =>
    faces.forEach((b, j) => {
      const s = j > i ? fronteira(a, b) : null;
      if (!s) return;
      // Retas, as duas levam qualquer ponto da folha para o mesmo lugar.
      const reta = [[0, 0], [1, 0], [0, 1]].every((p) => tamanho3(soma3(onde(a, p as P), onde(b, p as P), -1)) < 1e-3);
      if (!reta) saida.push([i, ...s], [j, ...s]);
    })
  );
  return saida;
}
const tamanho3 = (a: V) => Math.sqrt(interno(a, a));

// ---------- o oval e a borda ----------

// Um quarto da boca, do meio da ponta (0) até o meio da parede. Guarda o ângulo da
// curva em cada lugar: misturar ângulos, e não pontos, mantém o comprimento.
const PARTES = 600;
function angulos(c: Cesta): { reto: number[]; oval: number[] } {
  const [a, b] = [c.meioLargo, c.meioComprido];
  const total = a + b;
  const A = b + 0.45 * a;
  const n = 2 / 2.5;
  const pontos = (B: number) =>
    Array.from({ length: 1201 }, (_, i): P => {
      const t = (i / 1200) * (PI / 2);
      return [A * Math.max(0, Math.cos(t)) ** n, B * Math.sin(t) ** n];
    });
  const medir = (l: P[]) => l.slice(1).reduce((s, p, i) => s + tamanho(menos(p, l[i])), 0);
  let [menor, maior] = [0.01 * a, 2 * total];
  for (let i = 0; i < 50; i++) {
    const m = (menor + maior) / 2;
    if (medir(pontos(m)) > total) maior = m;
    else menor = m;
  }
  const l = pontos(menor);
  const [onde, giro]: [number[], number[]] = [[], []];
  let s = 0;
  for (let i = 1; i < l.length; i++) {
    const d = menos(l[i], l[i - 1]);
    onde.push(s + tamanho(d) / 2);
    giro.push(Math.atan2(d[1], d[0]));
    s += tamanho(d);
  }
  let k = 0;
  const oval = Array.from({ length: PARTES }, (_, i) => {
    const r = ((i + 0.5) / PARTES) * total;
    while (k < onde.length - 2 && onde[k + 1] < r) k++;
    const f = Math.max(0, Math.min(1, (r - onde[k]) / (onde[k + 1] - onde[k])));
    return giro[k] + (giro[k + 1] - giro[k]) * f;
  });
  // A quina do fundo pode cair no meio de uma parte: o ângulo dela é a média.
  const quina = (a / total) * PARTES;
  const reto = Array.from({ length: PARTES }, (_, i) => PI - (PI / 2) * Math.max(0, Math.min(1, quina - i)));
  return { reto, oval };
}

// As curvas da parede, de baixo até onde ela para de abrir, com "oval" de 0 a 1.
const ALTURAS_DO_CORPO = 32;
function corpo(c: Cesta, oval: number) {
  const { reto, oval: curvo } = angulos(c);
  const total = c.meioComprido + c.meioLargo;
  const topo = (c.alto * 2) / 3;
  const ds = total / PARTES;
  const dh = topo / ALTURAS_DO_CORPO;
  const linhas: V[][] = [];
  const giros: number[][] = [];
  for (let k = 0; k <= ALTURAS_DO_CORPO; k++) {
    const mistura = oval * Math.sin(((k / ALTURAS_DO_CORPO) * PI) / 2);
    const giro = reto.map((r, i) => r + (curvo[i] - r) * mistura);
    const l: V[] = [[0, 0, 0]];
    giro.forEach((g, i) => l.push([l[i][0] + Math.cos(g) * ds, l[i][1] + Math.sin(g) * ds, 0]));
    const fundo = l[PARTES][0];
    linhas.push(l.map(([x, y], i): V => {
      const p: V = [x - fundo, y, 0];
      if (!k) return p;
      // Sobe o que falta para a parede não esticar.
      const antes = linhas[k - 1][i];
      const andou = Math.hypot(p[0] - antes[0], p[1] - antes[1]);
      return [p[0], p[1], antes[2] + Math.sqrt(Math.max(0, dh * dh - andou * andou))];
    }));
    giros.push(giro);
  }
  const em = (r: number, h: number): V => {
    const [x, y] = [(r / total) * PARTES, Math.min(ALTURAS_DO_CORPO, h / dh)];
    const [i, k] = [Math.min(PARTES - 1, Math.floor(x)), Math.min(ALTURAS_DO_CORPO - 1, Math.floor(y))];
    const linha = (l: V[]) => soma3(vezes(l[i], 1 - (x - i)), l[i + 1], x - i);
    return soma3(vezes(linha(linhas[k]), 1 - (y - k)), linha(linhas[k + 1]), y - k);
  };
  return (r: number, h: number) => {
    const topoAqui = Math.min(h, topo);
    const acima = em(r, Math.min(topo, topoAqui + dh));
    const abaixo = em(r, Math.max(0, Math.min(topo, topoAqui + dh) - 2 * dh));
    const sobe = vezes(soma3(acima, abaixo, -1), 1 / tamanho3(soma3(acima, abaixo, -1)));
    const k = Math.min(ALTURAS_DO_CORPO, Math.round(topoAqui / dh));
    const [g1, g2] = [Math.floor, Math.ceil].map((f) => giros[k][Math.max(0, Math.min(PARTES - 1, f((r / total) * PARTES - 0.5)))]);
    const g = (g1 + g2) / 2;
    // Para dentro da cesta, em ângulo reto com a parede.
    const dentro: V = [-Math.sin(g), Math.cos(g), 0];
    const reto = soma3(dentro, sobe, -interno(dentro, sobe));
    return { p: soma3(em(r, topoAqui), sobe, h - topoAqui), sobe, dentro: vezes(reto, 1 / tamanho3(reto)) };
  };
}

// Um ponto da parede: em que folha está, o "x" dela, a altura e se é da barra.
type No = { folha: 1 | -1; x: number; h: number; barra: boolean };

// As camadas de cada coluna, contadas para dentro. A aba da segunda parede fica
// por dentro da outra, e as duas barras ficam escondidas entre elas.
function pilha(c: Cesta, { folha, x, barra }: No) {
  const aba = c.fim - c.meioComprido;
  // De -meioLargo a meioLargo, atravessando a ponta.
  const y = folha * c.primeira * (Math.abs(x) <= c.meioComprido ? c.meioLargo : c.meioLargo - (Math.abs(x) - c.meioComprido));
  const naPonta = Math.abs(x) > c.meioComprido - EPS;
  const juntas = naPonta && Math.abs(y) <= aba - c.meioLargo + 1e-6;
  return { minha: barra ? 1 : folha !== c.primeira && juntas ? 2 : 0, dentro: juntas ? 2 : 0 };
}

function lugares(c: Cesta, nos: No[], oval: number, voltas: number[], giro: number): V[] {
  const onde = corpo(c, oval);
  const total = c.meioComprido + c.meioLargo;
  return nos.map((solto) => {
    // A barra está dobrada para trás, em cima da aba dela.
    const s = Math.sign(solto.x) || 1;
    const no = solto.barra ? { ...solto, x: s * (2 * c.fim - Math.abs(solto.x)) } : solto;
    const r = total - Math.abs(no.x);
    const lado = no.folha * (r < 0 ? -1 : 1);
    let { minha: p, dentro } = pilha(c, no);
    let z = no.h;
    let final: V | null = null;
    voltas.forEach((h, k) => {
      const meio = dentro + 0.5;
      const ultima = k === voltas.length - 1;
      const t = ultima ? giro : PI;
      if (z > h + 1e-9) {
        if (ultima) {
          const b = onde(Math.abs(r), h);
          const [longe, alto] = [z - h, p * FOLHA];
          final = soma3(
            soma3(b.p, b.sobe, Math.cos(t) * longe - Math.sin(t) * alto),
            b.dentro,
            Math.sin(t) * longe + Math.cos(t) * alto + meio * FOLHA * (1 - Math.cos(t))
          );
          // A parede é curva: a faixa sai reta da dobra e pousa acompanhando a curva.
          const pousa = onde(Math.abs(r), h - longe);
          const reta = soma3(soma3(b.p, b.sobe, -longe), b.dentro, 2 * meio * FOLHA - alto);
          const curva = soma3(pousa.p, pousa.dentro, 2 * meio * FOLHA - alto);
          final = soma3(final, soma3(curva, reta, -1), (1 - Math.cos(t)) / 2);
        }
        [z, p] = [2 * h - z, 2 * meio - p];
      } else if (z > h - 1e-9) p += ((meio - p) * (1 - Math.cos(t))) / 2;
      dentro = 2 * meio;
    });
    const b = onde(Math.abs(r), z);
    const [x, y, alto] = final ?? soma3(b.p, b.dentro, p * FOLHA);
    return naTela(c, [x * s, y * lado, alto], INCLINA);
  });
}

// A malha das paredes: colunas e linhas iguais em todas as camadas, para o papel
// encostado ficar mesmo encostado.
function malhar(c: Cesta, momentos: { oval: number; voltas: number[]; giro: number }[]): Malha {
  const { meioComprido: b, meioLargo: a, fim, alto } = c;
  const repartir = (cortes: number[], passo: number) =>
    cortes.slice(1).flatMap((v, i) => {
      const n = Math.max(1, Math.ceil((v - cortes[i]) / passo - 1e-9));
      return Array.from({ length: n }, (_, k) => cortes[i] + ((v - cortes[i]) * (k + 1)) / n);
    });
  const unicos = (l: number[]) => l.sort((x, y) => x - y).filter((v, i) => !i || v - l[i - 1] > 1e-6);
  const larga = 0.5 - fim;
  const marcas = unicos([b, 2 * a + 2 * b - fim, fim - larga, b + a, fim].filter((x) => x >= b - EPS && x <= fim + EPS));
  const fina = a / 12;
  const metade = unicos([...repartir([0, b], b / 6), ...repartir(marcas, a / 8), b - fina, b + fina]);
  const xs = [...metade.map((x) => -x).reverse(), 0, ...metade];
  const barra = [0, ...repartir([0, larga], a / 8)].map((d) => fim + d);
  // Perto de cada linha de enrolar, uma linha a mais: a dobra fica fina. E cada
  // linha se repete no lugar em que a borda enrolada vai encostar.
  const altas = [...repartir([0, ...c.niveis, alto], alto / 7), ...c.niveis.flatMap((h) => [h - fina, h + fina])];
  for (const n of [...c.niveis].reverse()) altas.push(...altas.filter((h) => h > n && 2 * n - h > 0).map((h) => 2 * n - h));
  const hs = unicos([0, ...altas]);

  const nos: No[] = [];
  const cantos: Malha["cantos"] = [];
  const triangulos: Malha["triangulos"] = [];
  const riscos: Malha["riscos"] = [];
  const quebraX = [-b, b];
  const quebraH = c.niveis;
  for (const folha of [1, -1] as const) {
    for (const parte of [{ xs, barra: false }, { xs: barra, barra: true }, { xs: barra.map((x) => -x).reverse(), barra: true }]) {
      const base = nos.length;
      const n = hs.length;
      parte.xs.forEach((x) => hs.forEach((h) => nos.push({ folha, x, h, barra: parte.barra })));
      // Dos dois lados de uma dobra a luz é outra, então o nó tem um canto para cada lado.
      const novos = new Map<string, number>();
      const canto = (i: number, k: number, ci: number, ck: number) => {
        const lx = quebraX.some((q) => !parte.barra && Math.abs(q - parte.xs[i]) < 1e-9) ? ci : -1;
        const lh = quebraH.some((q) => Math.abs(q - hs[k]) < 1e-9) ? ck : -1;
        const id = `${i} ${k} ${lx} ${lh}`;
        if (!novos.has(id)) {
          novos.set(id, cantos.length);
          cantos.push([base + i * n + k, 0]);
        }
        return novos.get(id)!;
      };
      const direto = folha === 1;
      for (let i = 0; i + 1 < parte.xs.length; i++) {
        for (let k = 0; k + 1 < n; k++) {
          const q = [canto(i, k, i, k), canto(i + 1, k, i, k), canto(i + 1, k + 1, i, k), canto(i, k + 1, i, k)];
          // A diagonal acompanha o papel que vai encostar aqui, dobrado ao contrário.
          const faixa = c.niveis.filter((n) => n < hs[k] + 1e-9).length;
          const virada = (faixa % 2 === 1) !== parte.barra !== direto !== parte.xs[i] >= 0;
          const l: [number, number, number][] = virada ? [[q[0], q[1], q[3]], [q[1], q[2], q[3]]] : [[q[0], q[1], q[2]], [q[0], q[2], q[3]]];
          triangulos.push(...l.map(([x, y, z]): [number, number, number] => (direto ? [x, y, z] : [z, y, x])));
        }
      }
      const ultimo = parte.xs.length - 1;
      const deitado = (k: number, ambos: boolean) =>
        parte.xs.slice(1).map((_, i) => {
          const de = (ck: number) => [canto(i, k, i, ck), canto(i + 1, k, i, ck)];
          return ambos ? [...de(k - 1), ...de(k)] : de(k ? k - 1 : 0);
        });
      riscos.push(deitado(0, false), deitado(n - 1, false));
      hs.forEach((h, k) => quebraH.some((q) => Math.abs(q - h) < 1e-9) && riscos.push(deitado(k, true)));
      const em_pe = (i: number, k: number, lados: number[]) => lados.flatMap((ci) => [canto(i, k, ci, k), canto(i, k + 1, ci, k)]);
      for (const i of [0, ultimo]) riscos.push(hs.slice(1).map((_, k) => em_pe(i, k, [i ? i - 1 : 0])));
      parte.xs.forEach((x, i) => {
        if (parte.barra) return;
        const fundo = quebraX.some((q) => Math.abs(q - x) < 1e-9);
        // Na quina, cada pedaço decide sozinho se ainda é dobra ou só uma marca.
        if (fundo) hs.slice(1).forEach((_, k) => riscos.push([em_pe(i, k, [i - 1, i])]));
        else if (Math.abs(Math.abs(x) - (fim - larga)) < 1e-6) riscos.push(hs.slice(1).map((_, k) => em_pe(i, k, [i - 1, i])));
      });
    }
  }
  return {
    cantos,
    triangulos,
    riscos,
    momentos: momentos.map((m) => lugares(c, nos, m.oval, m.voltas, m.giro).flatMap((p) => p.map((v) => Math.round(v * 1e4)))),
  };
}

// O fundo e as dobras das pontas não se mexem mais.
function parado(c: Cesta): Passo {
  const pecas = c.pecas.filter((p) => !/^(parede|aba)/.test(p.zona));
  const pronto: Momento = { d: PI, e: PI, barra: PI, inclina: INCLINA };
  const { movimentos, qual } = mexer(c, pecas, [pronto, pronto]);
  const faces = pecas.map((p): Face => {
    const camada = ALTURAS[p.zona][1][p.barra ? 1 : 0];
    return { ...p.f, camada, inicio: { m: p.f.m, camada }, movimento: qual(p) };
  });
  const linhas = dobras(faces, movimentos, 0);
  return { faces, movimentos, contornos: [linhas, linhas] };
}

const momentosDe = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

export function arredondar(c: Cesta, quanto: number): Passo & { malha: Malha } {
  if (c.paredes < 2) throw new ErroDobra('antes de "arredondar", levante as duas paredes');
  if (c.voltas.length) throw new ErroDobra('"arredondar" vem antes de "enrolar"');
  const antes = c.oval;
  c.oval = quanto;
  return { ...parado(c), malha: malhar(c, momentosDe(10).map((t) => ({ oval: antes + (quanto - antes) * t, voltas: [], giro: 0 }))) };
}

export function enrolar(c: Cesta, trechos: Segmento[], nome: string): Passo & { malha: Malha } {
  if (c.paredes < 2) throw new ErroDobra('antes de "enrolar", levante as duas paredes');
  const h = Math.abs(alturaDe(trechos, nome)) - c.meioLargo;
  if (!c.niveis.some((n) => Math.abs(n - h) < 1e-4)) throw new ErroDobra(`"${nome}" não é um vinco que dá a volta na borda`);
  const topo = c.voltas.at(-1) ?? c.alto;
  if (h > topo - EPS) throw new ErroDobra(`a borda já passou de "${nome}"`);
  // A faixa que já enrolou não pode ser maior que a que vai enrolar agora.
  const faixa = c.voltas.reduce((s, v, i) => Math.max(s, (c.voltas[i - 1] ?? c.alto) - v), 0);
  if (faixa > topo - h + 1e-6) throw new ErroDobra(`a faixa já enrolada é larga demais para virar em "${nome}"`);
  c.voltas = [...c.voltas, h];
  return { ...parado(c), malha: malhar(c, momentosDe(14).map((t) => ({ oval: c.oval, voltas: c.voltas, giro: PI * t }))) };
}
