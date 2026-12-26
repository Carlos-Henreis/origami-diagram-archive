import type { Face } from "./papel";
import { aplicar, centroide, compor, contem, menos, mesmaMatriz, soma, tamanho, type Matriz, type P } from "./plano";
import type { Movimento } from "./roteiro";

// Uma dobra que ainda pode voltar: como o papel estava antes dela, no lugar em
// que o modelo está agora. "nomes" vazio é um passo que não volta.
export type Volta = { nomes: string[]; operacao: string; antes: Face[]; z: 1 | -1 };

// Virar ou girar o modelo leva junto o que as dobras guardam.
export const acompanhar = (voltas: Volta[], m: Matriz, virou: boolean): Volta[] =>
  voltas.map((v) => ({
    ...v,
    antes: v.antes.map((f) => ({ ...f, m: compor(m, f.m), camada: virou ? -f.camada : f.camada })),
    z: virou ? (-v.z as 1 | -1) : v.z,
  }));

// A mesma dobra, ao contrário: cada pedaço volta para onde estava antes dela.
export function desdobrar(faces: Face[], { antes, z }: Volta): { faces: Face[]; movimentos: Movimento[] } {
  const movimentos: Movimento[] = [];
  const destinos: Matriz[] = [];
  const voltam = faces.map((f): Face => {
    const alvo = antes.find((x) => contem(x.o, centroide(f.o)))!;
    const nova: Face = { ...f, m: alvo.m, camada: alvo.camada, inicio: { m: f.m, camada: f.camada } };
    if (mesmaMatriz(f.m, alvo.m)) return nova;
    // O eixo fica no meio do caminho entre onde o ponto está e para onde vai.
    const pares = f.o.map((p): [P, P] => [aplicar(f.m, p), aplicar(alvo.m, p)]);
    const [p, q] = pares.reduce((a, b) => (tamanho(menos(b[1], b[0])) > tamanho(menos(a[1], a[0])) ? b : a));
    const d = menos(p, q);
    const n: P = [d[0] / tamanho(d), d[1] / tamanho(d)];
    const a = soma(q, d, 0.5);
    let i = movimentos.findIndex((m, k) => m.tipo === "dobra" && mesmaMatriz(destinos[k], alvo.m) && Math.abs((m.a[0] - a[0]) * n[0] + (m.a[1] - a[1]) * n[1]) < 1e-5 && m.n[0] * n[0] + m.n[1] * n[1] > 0.999);
    if (i < 0) {
      i = movimentos.length;
      movimentos.push({ tipo: "dobra", a, n, z });
      destinos.push(alvo.m);
    }
    return { ...nova, movimento: i };
  });
  return { faces: voltam, movimentos };
}
