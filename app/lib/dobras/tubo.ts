import { ErroDobra, dividir, fronteira, lugar, vizinhas, type Face } from "./papel";
import { EPS, aplicar, distancia, menos, mesmaMatriz, normal, retaPor, soma, tamanho, type P, type Reta } from "./plano";
import type { Movimento } from "./roteiro";

// Abre uma ponta invertida, que é uma tira fechada na lombada, num tubo.
//
// As duas metades da tira arqueiam, uma para cada lado, e as beiradas continuam
// juntas. Cada metade vira uma fila de facetas planas, então o papel não estica.

const FACETAS = 6;
const MOMENTOS = 24;

const marcas = (f: Face) => f.abas.filter((x) => /^#\d+[+-]$/.test(x));

// Os cantos do arco, começando na beirada presa: [altura, para a frente].
function arco(largura: number, volta: number): P[] {
  const passo = largura / FACETAS;
  const pontos: P[] = [[0, 0]];
  for (let j = 0; j < FACETAS; j++) {
    const angulo = volta * (0.5 - (j + 0.5) / FACETAS);
    pontos.push(soma(pontos[j], [Math.cos(angulo), Math.sin(angulo)], passo));
  }
  return pontos;
}

export function tubo(faces: Face[], aba: string, quanto: number) {
  const tira = faces.filter((f) => f.abas.includes(aba));
  // A marca que a reversa deixou diz de que lado da lombada está cada metade.
  const marca = tira.length ? marcas(tira[0]).find((m) => tira.every((f) => marcas(f).some((x) => x.slice(0, -1) === m.slice(0, -1)))) : undefined;
  if (!marca) throw new ErroDobra(`"${aba}" precisa ser uma ponta feita com "reversa" e "camadas: ponta"`);
  const lado = (f: Face): 1 | -1 => (f.abas.includes(`${marca.slice(0, -1)}+`) ? 1 : -1);

  const lombadas = tira.flatMap((a, i) =>
    tira.slice(i + 1).flatMap((b) => {
      const s = lado(a) !== lado(b) && fronteira(a, b);
      return s ? [s.map((p) => aplicar(a.m, p)) as [P, P]] : [];
    })
  );
  if (!lombadas.length) throw new ErroDobra(`"${aba}" não tem lombada, e não dá para abrir num tubo`);
  const maior = lombadas.reduce((a, b) => (tamanho(menos(b[1], b[0])) > tamanho(menos(a[1], a[0])) ? b : a));
  const lombada = retaPor(...maior);
  const d = tira.flatMap(lugar).map((p) => distancia(lombada, p));
  const [menor, longe] = [Math.min(...d), Math.max(...d)];
  if (menor < -EPS * 100 && longe > EPS * 100) throw new ErroDobra(`"${aba}" passa dos dois lados da lombada, e não dá para abrir num tubo`);
  const s = longe > -menor ? 1 : -1;
  const largura = Math.max(longe, -menor);

  // A beirada do outro lado fica parada. "n" vai dela até a lombada.
  const n = soma([0, 0], normal(lombada.d), -s);
  const base = soma(lombada.p, n, -largura);
  const altura = (p: P) => menos(p, base)[0] * n[0] + menos(p, base)[1] * n[1];
  const corte = (h: number): Reta => ({ p: soma(base, n, h), d: lombada.d });
  const partir = (f: Face, h: number) => dividir(f, corte(h)).filter((x) => x !== null);
  const meio = (f: Face) => lugar(f).reduce((t, p) => t + altura(p), 0) / f.o.length;

  // O pedaço da haste que entra na tira curva junto com ela.
  const pedacos = faces.flatMap((f) => (f.abas.includes(aba) ? [f] : partir(f, 0)));
  const lados = new Map<Face, 1 | -1>();
  const fila = pedacos.filter((f) => f.abas.includes(aba));
  fila.forEach((f) => lados.set(f, lado(f)));
  for (const f of fila) {
    for (const g of pedacos) {
      if (lados.has(g) || meio(g) < EPS || !vizinhas(f, g)) continue;
      lados.set(g, lados.get(f)!);
      fila.push(g);
    }
  }

  const volta = Math.PI * quanto;
  const movimentos = ([1, -1] as const).flatMap((z) =>
    Array.from({ length: FACETAS }, (_, j): Movimento => {
      const de = (largura * j) / FACETAS;
      return {
        tipo: "chaves",
        chaves: Array.from({ length: MOMENTOS + 1 }, (_, i) => {
          const pontos = arco(largura, (volta * i) / MOMENTOS);
          const v = menos(pontos[j + 1], pontos[j]).map((x) => (x * FACETAS) / largura);
          // Ao longo da tira nada muda. Na largura, "h" vira a faceta inclinada.
          const linha = (k: 0 | 1) => {
            const m = [k === 0 ? 1 : 0, k === 1 ? 1 : 0].map((x, c) => x + n[k] * (v[0] - 1) * n[c]);
            const h0 = base[0] * n[0] + base[1] * n[1];
            return [m[0], m[1], 0, n[k] * (pontos[j][0] - v[0] * (de + h0) + h0)];
          };
          const alto = [v[1] * n[0] * z, v[1] * n[1] * z, 1, z * (pontos[j][1] - v[1] * (de + base[0] * n[0] + base[1] * n[1]))];
          return [...linha(0), ...linha(1), ...alto];
        }),
      };
    })
  );
  const novas = pedacos.flatMap((f): Face[] => {
    const z = lados.get(f);
    if (!z) return [f];
    let partes = [f];
    for (let j = 1; j < FACETAS; j++) partes = partes.flatMap((x) => partir(x, (largura * j) / FACETAS));
    return partes.map((x) => {
      const j = Math.max(0, Math.min(FACETAS - 1, Math.floor((meio(x) / largura) * FACETAS)));
      return { ...x, inicio: { m: x.m, camada: x.camada }, movimento: (z === 1 ? 0 : FACETAS) + j };
    });
  });
  // As facetas se emendam, para não abrir fresta entre uma e outra.
  const emendas = novas.flatMap((a, i) =>
    novas.flatMap((b, j): [number, number, P, P][] => {
      if (i === j || a.movimento === undefined || b.movimento === undefined || a.camada !== b.camada || Math.abs(a.movimento - b.movimento) !== 1 || !mesmaMatriz(a.m, b.m)) return [];
      const s = fronteira(a, b);
      return s ? [[i, j, ...s]] : [];
    })
  );
  return { faces: novas, movimentos, emendas };
}
