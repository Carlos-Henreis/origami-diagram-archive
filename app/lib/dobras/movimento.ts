import { inversa, menos, type P } from "./plano";
import type { Quadro } from "./roteiro";

// Onde cada ponto está no meio de uma dobra. A tela e os testes usam a mesma conta.

export type V = [number, number, number];

// A matriz que leva três pontos do plano para três lugares no espaço.
export function levarTriangulo([a, b, c]: [P, P, P], [p, q, r]: [V, V, V]): number[] {
  const [ab, ac] = [menos(b, a), menos(c, a)];
  const m = inversa([ab[0], ab[1], ac[0], ac[1], a[0], a[1]]);
  return [0, 1, 2].flatMap((l) => {
    const [d, e] = [q[l] - p[l], r[l] - p[l]];
    return [d * m[0] + e * m[1], d * m[2] + e * m[3], 0, d * m[4] + e * m[5] + p[l]];
  });
}

const suave = (p: number) => p * p * (3 - 2 * p);

// Segue a curva de um movimento, amaciando cada trecho quando são poucos.
function seguir(curva: P[], t: number) {
  if (t <= curva[0][0]) return curva[0][1];
  const i = curva.findIndex((c) => c[0] >= t);
  if (i < 0) return curva[curva.length - 1][1];
  const [a, b] = [curva[i - 1], curva[i]];
  const k = (t - a[0]) / (b[0] - a[0]);
  return a[1] + (b[1] - a[1]) * (curva.length > 10 ? k : suave(k));
}

export function mover(movimentos: Quadro["movimentos"], i: number | undefined, [x, y]: P, t: number): V {
  const mov = i === undefined ? undefined : movimentos[i];
  if (!mov) return [x, y, 0];
  if (mov.tipo === "entre") {
    const { b, u, k } = mov;
    const det = u[0] * k[1] - u[1] * k[0];
    const [dx, dy] = [x - b[0], y - b[1]];
    const s = (dx * k[1] - dy * k[0]) / det;
    const r = (u[0] * dy - u[1] * dx) / det;
    const pu = mover(movimentos, mov.movimentos[0], [b[0] + u[0], b[1] + u[1]], t);
    const pk = mover(movimentos, mov.movimentos[1], [b[0] + k[0], b[1] + k[1]], t);
    const origem: V = [b[0], b[1], 0];
    return origem.map((o, j) => o + s * (pu[j] - o) + r * (pk[j] - o)) as V;
  }
  if (mov.tipo === "chaves") {
    // Entre dois momentos calculados, vai em linha reta.
    const k = Math.min(mov.chaves.length - 1.000001, Math.max(0, t) * (mov.chaves.length - 1));
    const [a, b, f] = [mov.chaves[Math.floor(k)], mov.chaves[Math.floor(k) + 1], k % 1];
    const m = a.map((v, j) => v + (b[j] - v) * f);
    return [0, 1, 2].map((l) => m[l * 4] * x + m[l * 4 + 1] * y + m[l * 4 + 3]) as V;
  }
  if (mov.tipo === "recuo") {
    const k = mov.largura * (1 - Math.cos(t * Math.PI));
    return [x + mov.n[0] * k, y + mov.n[1] * k, -mov.largura * Math.sin(t * Math.PI)];
  }
  const angulo = (mov.curva ? seguir(mov.curva, t) : t) * Math.PI;
  const w = (x - mov.a[0]) * mov.n[0] + (y - mov.a[1]) * mov.n[1];
  const k = w * (Math.cos(angulo) - 1);
  return [x + mov.n[0] * k, y + mov.n[1] * k, mov.z * w * Math.sin(angulo)];
}

// Quanto da dobra já foi feito. Em "vincar" o papel vai e volta.
export function avanco(acao: Quadro["acao"], p: number) {
  if (acao === "puxar") return p;
  if (acao !== "vincar") return suave(p);
  if (p < 0.42) return suave(p / 0.42);
  return p < 0.55 ? 1 : 1 - suave((p - 0.55) / 0.45);
}
