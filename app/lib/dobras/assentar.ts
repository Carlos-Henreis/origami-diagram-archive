import { mover } from "./movimento";
import { aplicar, area, sobrepoe, type P } from "./plano";
import type { Quadro, Roteiro } from "./roteiro";

// Distância entre camadas: perto da espessura de um papel fino, e o bastante
// para uma face não piscar por cima da outra.
export const ESPESSURA = 0.0003;

// Troca a ordem das camadas pela altura em que cada uma assenta. O número de
// ordem conta o modelo inteiro, então uma aba com pouco papel embaixo ficaria
// flutuando. Aqui a camada encosta no papel que está de fato embaixo dela.
export function assentarCamadas(roteiro: Roteiro): Roteiro {
  return {
    ...roteiro,
    quadros: roteiro.quadros.map(({ planas, ...q }) => {
      if (q.malha) return q;
      const conta = (k: 0 | 1) => {
        const lugares = q.faces.map((f) => f.o.map((p): P => {
          const [x, y] = mover(q.movimentos, f.movimento, aplicar(f.m, p), k);
          return [x, y];
        }));
        return emendar(q.faces.map((f) => f.camadas[k]), lugares, planas?.[k] ?? []);
      };
      const antes = conta(0);
      // Se nada muda de lugar, a conta é a mesma.
      const igual = q.parcial || (!q.movimentos.length && q.faces.every((f) => f.camadas[0] === f.camadas[1]));
      const depois = igual ? antes : conta(1);
      if (q.acao === "tubo") return centrar({ ...q, faces: q.faces.map((f, i) => ({ ...f, camadas: [antes[i], antes[i]] as [number, number] })) });
      return { ...q, faces: q.faces.map((f, i) => ({ ...f, camadas: [q.erguido ? f.camadas[0] : antes[i], q.armado ? f.camadas[1] : depois[i]] as [number, number] })) };
    }),
  };
}

// Num tubo, as camadas contam a partir do meio dele, e não do meio do modelo.
// Senão a parede do tubo ganharia a espessura do corpo inteiro.
function centrar(q: Quadro): Quadro {
  const frente = q.movimentos.length / 2;
  const camadas = (s: boolean) => q.faces.flatMap((f) => (f.movimento !== undefined && f.movimento < frente === s ? [f.camadas[0]] : []));
  const meio = (Math.min(...camadas(true)) + Math.max(...camadas(false))) / 2;
  return {
    ...q,
    faces: q.faces.map((f) => (f.movimento === undefined ? f : { ...f, camadas: [f.camadas[0], f.camadas[0] - meio] as [number, number] })),
    movimentos: q.movimentos.map((m) =>
      m.tipo === "chaves"
        ? { ...m, chaves: m.chaves.map((c, i) => c.map((v, k) => (k === 11 ? v + (meio * ESPESSURA * i) / (m.chaves.length - 1) : v))) }
        : m
    ),
  };
}

// Parte da maior folha, no meio da pilha, e encosta as outras nela: primeiro as
// da frente, depois as de trás.
export function alturas(camadas: number[], lugares: P[][]): number[] {
  const ordem = [...new Set(camadas)].sort((a, b) => a - b);
  const faces = ordem.map((c) => lugares.filter((_, i) => camadas[i] === c));
  const tamanhos = faces.map((l) => l.reduce((s, f) => s + Math.abs(area(f)), 0));
  const maior = Math.max(...tamanhos);
  const doMeio = (i: number) => Math.abs(i - (ordem.length - 1) / 2);
  const base = ordem
    .map((_, i) => i)
    .filter((i) => tamanhos[i] > maior * 0.99)
    .sort((a, b) => doMeio(a) - doMeio(b))[0];

  const altura = new Map([[base, 0]]);
  const assentarFace = (i: number, lado: 1 | -1) => {
    let h: number | null = null;
    for (const [j, hj] of altura) {
      const encosta = faces[i].some((a) => faces[j].some((b) => sobrepoe(a, b)));
      if (encosta && (h === null || (hj + lado - h) * lado > 0)) h = hj + lado;
    }
    altura.set(i, h ?? 0);
  };
  for (let i = base + 1; i < ordem.length; i++) assentarFace(i, 1);
  for (let i = base - 1; i >= 0; i--) assentarFace(i, -1);
  return camadas.map((c) => altura.get(ordem.indexOf(c))!);
}

// Uma folha reta pode ter cada metade numa pilha diferente. As duas metades
// ficam na mesma altura, e a pilha mais fina se abre para acompanhar a outra.
export function emendar(camadas: number[], lugares: P[][], planas: [number, number][]): number[] {
  const soltas = alturas(camadas, lugares);
  if (planas.every(([i, j]) => soltas[i] === soltas[j])) return soltas;

  const grupo = lugares.map((_, i) => i);
  const encosta = lugares.map((a, i) => lugares.map((b, j) => camadas[i] < camadas[j] && sobrepoe(a, b)));
  // Quem está em cima de cada grupo.
  const acima = () => {
    const mapa = new Map([...new Set(grupo)].map((g) => [g, new Set<number>()]));
    encosta.forEach((linha, i) => linha.forEach((sim, j) => sim && mapa.get(grupo[i])!.add(grupo[j])));
    return mapa;
  };
  const chega = (de: number, ate: number, mapa: Map<number, Set<number>>) => {
    const vistos = new Set([de]);
    for (const g of vistos) for (const h of mapa.get(g)!) vistos.add(h);
    return vistos.has(ate);
  };
  // Ao juntar dois grupos, só as ligações deles mudam.
  const emCima = acima();
  const embaixo = new Map([...emCima.keys()].map((g) => [g, new Set<number>()]));
  emCima.forEach((hs, g) => hs.forEach((h) => embaixo.get(h)!.add(g)));
  const unir = (a: number, b: number) => {
    for (const [ida, volta] of [[emCima, embaixo], [embaixo, emCima]]) {
      for (const h of ida.get(b)!) {
        ida.get(a)!.add(h);
        volta.get(h)!.delete(b);
        volta.get(h)!.add(a);
      }
    }
    emCima.delete(b);
    embaixo.delete(b);
  };
  for (const [i, j] of planas) {
    const [a, b] = [grupo[i], grupo[j]];
    if (a === b) continue;
    const mapa = emCima;
    // Se há papel entre as duas, elas não podem ficar na mesma altura.
    if (chega(a, b, mapa) || chega(b, a, mapa)) continue;
    grupo.forEach((g, k) => g === b && (grupo[k] = a));
    unir(a, b);
  }

  const mapa = acima();
  const abaixo = new Map([...mapa.keys()].map((g) => [g, [...mapa.keys()].filter((h) => mapa.get(h)!.has(g))]));
  // De baixo para cima: cada grupo só depois dos que estão embaixo dele.
  const fila: number[] = [];
  while (fila.length < mapa.size) fila.push([...mapa.keys()].find((g) => !fila.includes(g) && abaixo.get(g)!.every((h) => fila.includes(h)))!);

  // A maior folha é a base. O que está ligado a ela conta para cima ou para baixo.
  const tamanho = (g: number) => lugares.reduce((t, f, i) => t + (grupo[i] === g ? Math.abs(area(f)) : 0), 0);
  const base = [...new Set(grupo.filter((_, i) => soltas[i] === 0))].reduce((x, y) => (tamanho(y) > tamanho(x) ? y : x));
  const altura = new Map([[base, 0]]);
  const contar = (lista: number[], vizinhos: (g: number) => number[], lado: 1 | -1) => {
    for (const g of lista) {
      const perto = vizinhos(g).filter((h) => h === base || (altura.has(h) && altura.get(h)! * lado > 0));
      if (g !== base && perto.length) altura.set(g, lado * (1 + Math.max(...perto.map((h) => altura.get(h)! * lado))));
    }
  };
  contar(fila, (g) => abaixo.get(g)!, 1);
  contar([...fila].reverse(), (g) => [...mapa.get(g)!], -1);
  // O resto encosta no que já está embaixo dele, e empurra o que está em cima.
  for (const g of fila) {
    const piso = Math.max(...abaixo.get(g)!.map((h) => altura.get(h)! + 1));
    altura.set(g, Math.max(altura.get(g) ?? (piso === -Infinity ? 0 : piso), piso));
  }
  // Entre duas folhas emendadas pode sobrar um vão. As camadas que estão dentro
  // dele se espalham por igual.
  const presas = new Set(planas.filter(([i, j]) => soltas[i] !== soltas[j]).flatMap(([i, j]) => [grupo[i], grupo[j]]));
  const caminho = (lista: number[], vizinhos: (g: number) => number[], extremo: (...n: number[]) => number) => {
    const passos = new Map<number, { conta: number; ponta: number }>();
    for (const g of lista) {
      const antes = vizinhos(g).flatMap((h) => passos.get(h) ?? []);
      if (presas.has(g)) antes.push({ conta: -1, ponta: altura.get(g)! });
      if (antes.length) passos.set(g, { conta: 1 + Math.max(...antes.map((x) => x.conta)), ponta: extremo(...antes.map((x) => x.ponta)) });
    }
    return passos;
  };
  const deBaixo = caminho(fila, (g) => abaixo.get(g)!, Math.min);
  const deCima = caminho([...fila].reverse(), (g) => [...mapa.get(g)!], Math.max);
  const juntas = grupo.map((g) => altura.get(g)!);
  const abertas = grupo.map((g) => {
    const [a, b] = [deBaixo.get(g), deCima.get(g)];
    if (presas.has(g) || !a || !b) return altura.get(g)!;
    return a.ponta + ((b.ponta - a.ponta) * a.conta) / (a.conta + b.conta);
  });
  // Espalhar não pode apertar duas camadas que se encostam.
  const cabe = encosta.every((linha, i) => linha.every((sim, j) => !sim || abertas[j] - abertas[i] > 1 - 1e-9));
  return cabe ? abertas : juntas;
}
