import { levarTriangulo, type V } from "./movimento";
import { ErroDobra, dividir, lugar, type Face } from "./papel";
import { EPS, aplicar, centroide, inversa, menos, perto, retaPor, sobrepoe, soma, tamanho, type P } from "./plano";
import type { Movimento } from "./roteiro";

// O último passo da caixa estrela. O modelo está achatado, com o centro da
// folha embaixo e os quatro cantos dobrados por fora. Empurrando os lados, a
// boca abre, o fundo achata, e as quatro pontas se abrem para fora.
//
// A caixa pronta é mais estreita na boca do que no fundo, e papel rígido não
// chega até ela. No meio do caminho o papel cede um pouco (menos de 6%). As
// poses abaixo saíram de uma conta que procura o caminho em que ele cede menos.
// O começo e o fim são exatos.

const QUADROS = 48;
// Até onde a caixa abre, antes de as pontas se abrirem.
const ABRE = 0.7;
// Quanto ela se inclina para quem olha, em radianos: mostra o lado de dentro.
const INCLINA = 0.85;

// Medidas para um papel de lado 1.
const PE = Math.tan(Math.PI / 8) / 2;
const FUNDO = (0.5 - PE) * Math.SQRT1_2;
const ALTURA = PE * Math.sin((3 * Math.PI) / 8);
const BOCA = FUNDO - PE * Math.cos((3 * Math.PI) / 8);
const PONTA = Math.SQRT1_2 - FUNDO - ALTURA;
const DE_PE = Math.sqrt(ALTURA ** 2 - (FUNDO - BOCA) ** 2);

// Um quarto da caixa, a partir do centro do fundo: largura, profundidade, altura.
// Os números são, na ordem: quina do fundo (3), meio do fundo na frente (2) e no
// lado (2), quina da boca (3), meio da boca na frente (2) e no lado (2). O que
// fica no plano do meio não escreve o zero.
const POSES = [
  [FUNDO, 0, FUNDO, 0, FUNDO, 0, FUNDO, BOCA, 0, FUNDO + ALTURA, 0, FUNDO + ALTURA, 0, FUNDO + ALTURA],
  [0.186, 0.094, 0.206, 0.002, 0.207, 0.001, 0.207, 0.115, 0.06, 0.398, 0.003, 0.398, 0.002, 0.398],
  [0.171, 0.144, 0.188, 0.028, 0.205, 0.023, 0.206, 0.119, 0.109, 0.385, 0.063, 0.393, 0.052, 0.395],
  [0.178, 0.171, 0.173, 0.071, 0.192, 0.067, 0.194, 0.128, 0.128, 0.372, 0.117, 0.378, 0.113, 0.379],
  [0.192, 0.19, 0.151, 0.129, 0.158, 0.127, 0.159, 0.129, 0.129, 0.344, 0.131, 0.349, 0.13, 0.349],
  [0.2, 0.2, 0.118, 0.169, 0.117, 0.169, 0.117, 0.128, 0.128, 0.302, 0.136, 0.306, 0.137, 0.306],
  [0.205, 0.205, 0.076, 0.194, 0.074, 0.194, 0.073, 0.127, 0.127, 0.253, 0.141, 0.258, 0.142, 0.258],
  [0.207, 0.207, 0.03, 0.205, 0.028, 0.205, 0.028, 0.127, 0.126, 0.204, 0.143, 0.209, 0.145, 0.21],
  [FUNDO, FUNDO, 0, FUNDO, 0, FUNDO, 0, BOCA, BOCA, DE_PE, BOCA, DE_PE, BOCA, DE_PE],
];

// Uma curva lisa que passa por todas as poses.
function pose(t: number): number[] {
  const n = POSES.length - 1;
  const i = Math.min(n - 1, Math.floor(t * n));
  const r = t * n - i;
  const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((k) => POSES[Math.max(0, Math.min(n, k))]);
  return b.map((_, k) => (2 * b[k] + (c[k] - a[k]) * r + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * r ** 2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * r ** 3) / 2);
}

const suave = (x: number) => x * x * (3 - 2 * x);
const FORMATO =
  '"armar_caixa" precisa da caixa estrela achatada: o centro da folha numa ponta, e os quatro cantos já dobrados por fora, no meio do modelo';

export function armarCaixa(faces: Face[], pontas: number): { faces: Face[]; movimentos: Movimento[]; vinco: [number, P, P][] } {
  const cantos = faces.flatMap((f) => f.o);
  const [x1, y1] = [0, 1].map((k) => Math.max(...cantos.map((p) => p[k])));
  const lado = 2 * x1;
  const agora = (p: P): P => {
    const l = faces.filter((f) => f.o.some((q) => perto(q, p))).map((f) => aplicar(f.m, p));
    if (!l.length || l.some((q) => tamanho(menos(q, l[0])) > 1e-4 * lado)) throw new ErroDobra(FORMATO);
    return l[0];
  };
  const quinas: P[] = [[x1, y1], [-x1, y1], [-x1, -y1], [x1, -y1]];
  const meios: P[] = [[x1, 0], [0, y1], [-x1, 0], [0, -y1]];
  const centro = agora([0, 0]);
  const bico = agora(quinas[0]);
  if (perto(centro, bico) || Math.abs(x1 - y1) > EPS) throw new ErroDobra(FORMATO);

  // Um sistema de medidas no modelo achatado: sai do centro da folha, para a boca.
  const cima: P = [(bico[0] - centro[0]) / tamanho(menos(bico, centro)), (bico[1] - centro[1]) / tamanho(menos(bico, centro))];
  const direita: P = [cima[1], -cima[0]];
  const medir = inversa([direita[0] * lado, direita[1] * lado, cima[0] * lado, cima[1] * lado, centro[0], centro[1]]);
  const medido = (p: P) => aplicar(medir, p);
  const tela = ([x, y]: P): P => soma(soma(centro, direita, x * lado), cima, y * lado);
  const boca = FUNDO + ALTURA;
  const em = (p: P, x: number, y: number) => tamanho(menos(medido(agora(p)), [x, y])) < 1e-3;
  const lados = meios.map((p) => Math.sign(medido(agora(p))[0]));
  if (!quinas.every((p) => em(p, 0, boca - PONTA)) || !meios.every((p, i) => em(p, lados[i] * BOCA, boca)) || lados[0] + lados[1] + lados[2] + lados[3]) {
    throw new ErroDobra(FORMATO);
  }

  // O quarto "q" da folha fica entre os meios de borda q e q + 1. Os dois que
  // têm um meio de cada lado são a frente e as costas.
  const qual = (o: P) => (o[1] > 0 ? (o[0] > 0 ? 0 : 1) : o[0] < 0 ? 2 : 3);
  const inteiros = [0, 1, 2, 3].filter((q) => lados[q] !== lados[(q + 1) % 4]);
  if (inteiros.length !== 2) throw new ErroDobra(FORMATO);
  const altura = (q: number) => Math.max(...faces.filter((f) => qual(centroide(f.o)) === q).map((f) => f.camada));
  const frente = altura(inteiros[0]) > altura(inteiros[1]) ? inteiros[0] : inteiros[1];
  // De que lado da profundidade fica cada meio de borda.
  const fundos = meios.map((_, i) => (i === frente || i === (frente + 1) % 4 ? 1 : -1));

  // A ponta é o canto da folha além da boca. O papel que dobrou por cima dela
  // conta pela distância até o canto.
  const doCanto = (f: Face) => {
    const o = centroide(f.o);
    const k = quinas[qual(o)];
    const v = menos(k, o);
    return { v, angulo: Math.acos(Math.min(1, Math.abs(v[0] * k[0] + v[1] * k[1]) / (tamanho(v) * tamanho(k)))) };
  };
  const naPonta = (f: Face) => {
    const { v, angulo } = doCanto(f);
    return (tamanho(v) / lado) * Math.cos(angulo > Math.PI / 8 ? Math.PI / 4 - angulo : angulo) < PONTA;
  };

  // Separa o papel nos vincos que se mexem: o meio, o fundo e o meio das paredes.
  const reta = (a: P, b: P) => retaPor(tela(a), tela(b));
  const cortar = (l: Face[], r: ReturnType<typeof reta>) => l.flatMap((f) => dividir(f, r).filter((x) => x !== null));
  const pecas = faces.flatMap((f) => {
    const metades = cortar([f], reta([0, 0], [0, 1]));
    if (naPonta(f)) return metades;
    return cortar(metades, reta([-1, FUNDO], [1, FUNDO])).flatMap((g) => {
      const [x, y] = medido(centroide(lugar(g)));
      return y < FUNDO ? [g] : cortar([g], reta([0, FUNDO], [Math.sign(x) * BOCA, boca]));
    });
  });

  // Cada pedaço é de um quarto, de um meio de borda e de uma zona.
  const ZONAS = 4;
  const movimento = pecas.map((f) => {
    const o = centroide(f.o);
    const q = qual(o);
    const i = tamanho(menos(o, meios[q])) < tamanho(menos(o, meios[(q + 1) % 4])) ? q : (q + 1) % 4;
    const [x, y] = medido(centroide(lugar(f)));
    const acima = (y - FUNDO) / ALTURA > Math.abs(x) / BOCA;
    return (q * 4 + i) * ZONAS + (naPonta(f) ? 3 : y < FUNDO ? 0 : acima ? 2 : 1);
  });

  const usados = [...new Set(movimento)];
  const chaves = usados.map((mov) => {
    const i = Math.floor(mov / ZONAS) % 4;
    const deLado = !inteiros.includes(Math.floor(mov / ZONAS / 4));
    const [sx, sy] = [lados[i], fundos[i]];
    const plano: Record<string, P> = {
      c: [0, 0], n: [0, FUNDO], e: [sx * FUNDO, FUNDO], m: [sx * BOCA, boca], p: [0, boca], k: [0, boca - PONTA],
    };
    const nomes = [["c", "n", "e"], ["n", "e", "m"], ["n", "m", "p"], ["p", "m", "k"]][mov % ZONAS];
    return Array.from({ length: QUADROS + 1 }, (_, quadro) => {
      const t = quadro / QUADROS;
      const abre = Math.min(1, t / ABRE);
      const v = pose(suave(abre));
      // Enquanto a caixa abre, as pontas se afastam o bastante para não atravessar
      // as paredes, que beliscam no meio do caminho. Depois
      // elas vão até a horizontal (100%).
      const folga = 0.08 * suave(abre) + 0.16 * Math.sin(Math.PI * suave(abre));
      const deitada = Math.PI / 2 - Math.asin((FUNDO - BOCA) / ALTURA);
      const desce = folga + (Math.max(folga, pontas * deitada) - folga) * suave(Math.max(0, (t - ABRE) / (1 - ABRE)));

      const [n, p] = deLado ? [v.slice(5, 7), v.slice(12, 14)] : [v.slice(3, 5), v.slice(10, 12)];
      const h = Math.hypot(n[0] - p[0], n[1] - p[1]);
      const [fora, baixo] = [(n[0] - p[0]) / h, (n[1] - p[1]) / h];
      const k = [
        p[0] + PONTA * (fora * Math.cos(desce) - baixo * Math.sin(desce)),
        p[1] + PONTA * (baixo * Math.cos(desce) + fora * Math.sin(desce)),
      ];
      const noMeio = ([d, z]: number[]): V => (deLado ? [d * sx, 0, z] : [0, d * sy, z]);
      const espaco: Record<string, V> = {
        c: [0, 0, 0], n: noMeio(n), p: noMeio(p), k: noMeio(k),
        e: [v[0] * sx, v[1] * sy, v[2]], m: [v[7] * sx, v[8] * sy, v[9]],
      };
      const inclina = INCLINA * suave(abre);
      const naTela = ([x, y, z]: V): V => {
        const [sobe, vem] = [z * Math.cos(inclina) - y * Math.sin(inclina), z * Math.sin(inclina) + y * Math.cos(inclina)];
        const [a, b] = tela([x, sobe]);
        return [a, b, vem * lado];
      };
      const de = nomes.map((a) => tela(plano[a])) as [P, P, P];
      return levarTriangulo(de, nomes.map((a) => naTela(espaco[a])) as [V, V, V]).map((x) => Math.round(x * 1e6) / 1e6);
    });
  });

  // A folha que forma a caixa fica toda na mesma altura, sem fresta nas quinas. O
  // papel que dobrou por fora dela conta a partir dali, e as pontas, que cobrem as
  // paredes no começo, contam depois dele.
  const daCaixa = pecas.map((f) => doCanto(f).angulo < Math.PI / 8);
  const zona = movimento.map((m) => m % ZONAS);
  const camada = pecas.map((f, i) => {
    const pilha = pecas.filter((g, j) => movimento[j] === movimento[i] && sobrepoe(lugar(f), lugar(g)));
    const parede = pecas.find((_, j) => movimento[j] - zona[j] === movimento[i] - zona[i] && zona[j] === 0)!.camada;
    if (daCaixa[i] && zona[i] !== 3) return 0;
    const lado = Math.sign(f.camada - parede);
    const embaixo = new Set(pilha.filter((g) => (f.camada - g.camada) * lado > 0).map((g) => g.camada)).size;
    return lado * (zona[i] === 3 ? 3 + embaixo : embaixo);
  });
  // O contorno da beirada do fundo, que é uma dobra nova.
  const vinco = pecas.flatMap((f, i): [number, P, P][] => {
    if (naPonta(f)) return [];
    const p = f.o.filter((x) => Math.abs(medido(aplicar(f.m, x))[1] - FUNDO) < 1e-4);
    return p.length === 2 ? [[i, p[0], p[1]]] : [];
  });
  return {
    faces: pecas.map((f, i) => ({ ...f, camada: camada[i], inicio: { m: f.m, camada: f.camada }, movimento: usados.indexOf(movimento[i]) })),
    movimentos: chaves.map((c) => ({ tipo: "chaves", chaves: c })),
    vinco,
  };
}
