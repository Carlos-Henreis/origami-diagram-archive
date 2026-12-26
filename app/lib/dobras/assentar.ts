import { mover } from "./movimento";
import { aplicar, area, sobrepoe, type P } from "./plano";
import type { Roteiro } from "./roteiro";

// Troca a ordem das camadas pela altura em que cada uma assenta. O número de
// ordem conta o modelo inteiro, então uma aba com pouco papel embaixo ficaria
// flutuando. Aqui a camada encosta no papel que está de fato embaixo dela.
export function assentarCamadas(roteiro: Roteiro): Roteiro {
  return {
    ...roteiro,
    quadros: roteiro.quadros.map((q) => {
      if (q.malha) return q;
      const [antes, depois] = [0, 1].map((k) => {
        const lugares = q.faces.map((f) => f.o.map((p): P => {
          const [x, y] = mover(q.movimentos, f.movimento, aplicar(f.m, p), k);
          return [x, y];
        }));
        return alturas(q.faces.map((f) => f.camadas[k]), lugares);
      });
      return { ...q, faces: q.faces.map((f, i) => ({ ...f, camadas: [antes[i], depois[i]] as [number, number] })) };
    }),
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
