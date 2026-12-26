import { ErroDobra, lugar, type Face } from "./papel";
import { EPS, aoLongo, area, centroide, distancia, menos, perto, retaPor, tamanho, type P, type Segmento } from "./plano";

export const SEM_SOPRO = 'não há por onde soprar em "sopro". Aponte um canto da abertura';

// Um modelo com muitas camadas e a boca aberta. Aqui o motor descobre por onde o
// ar passa e que camadas formam cada parede. Quem sopra só diz a boca e as abas
// que abrem.

export type Parede = {
  id: number;
  // A de fora da metade, ou a que fica virada para a outra metade.
  fora: boolean;
  // Para que lado a metade abre: +1 para quem olha, -1 para trás.
  lado: 1 | -1 | 0;
  // A camada mais longe do ar, que é a que aparece.
  capa: number;
};

export type Paredes = {
  de: (peca: number) => Parede;
  // Este trecho fica na boca?
  boca: (a: P, b: P) => boolean;
};

const chave = (...p: P[]) => p.map((q) => q.map((v) => Math.round(v * 1e5)).join()).join("_");
const ladoDe = (a: P, b: P) => [chave(a), chave(b)].sort().join("|");

// "faces" já vem cortada: em cada lugar do modelo, todas têm o mesmo contorno.
export function acharParedes(faces: Face[], sopro: P, abrindo: string[]): Paredes {
  const lugares = faces.map(lugar);
  const pilhas = new Map<string, number[]>();
  faces.forEach((_, i) => {
    const k = chave(centroide(lugares[i]));
    pilhas.set(k, [...(pilhas.get(k) ?? []), i]);
  });
  const celulas = [...pilhas.values()].map((l) => l.sort((a, b) => faces[a].camada - faces[b].camada));
  const celulaDe = new Map(celulas.flatMap((l, c) => l.map((i) => [i, c])));

  // Quem divide cada beirada da folha.
  const naFolha = new Map<string, number[]>();
  const beiradas = faces.map((f) => f.o.map((p, k) => ladoDe(p, f.o[(k + 1) % f.o.length])));
  beiradas.forEach((l, i) => l.forEach((k) => naFolha.set(k, [...(naFolha.get(k) ?? []), i])));
  const outro = (i: number, k: number) => naFolha.get(beiradas[i][k])!.find((j) => j !== i);

  // Os vãos entre as camadas: o vão "g" fica entre a camada g-1 e a g.
  const inicio = celulas.map(() => 0);
  let total = 0;
  celulas.forEach((l, c) => {
    inicio[c] = total;
    total += l.length + 1;
  });
  const grupo = Array.from({ length: total }, (_, i) => i);
  const raiz = (i: number): number => (grupo[i] === i ? i : (grupo[i] = raiz(grupo[i])));
  const saidas: { vao: number; s: Segmento }[] = [];

  const lados = new Map<string, { c: number; s: Segmento }[]>();
  celulas.forEach((l, c) => {
    const p = lugares[l[0]];
    p.forEach((a, k) => {
      const s: Segmento = [a, p[(k + 1) % p.length]];
      lados.set(ladoDe(...s), [...(lados.get(ladoDe(...s)) ?? []), { c, s }]);
    });
  });
  for (const [id, vizinhas] of lados) {
    // Em cada trecho entre folhas que seguem para o outro lado, os vãos se ligam.
    const trechos = new Map<number, { vaos: number[]; fora: boolean }>();
    for (const { c } of vizinhas) {
      const l = celulas[c];
      const quem = l.map((i) => {
        const k = lugares[i].findIndex((a, n) => ladoDe(a, lugares[i][(n + 1) % lugares[i].length]) === id);
        const j = k < 0 ? undefined : outro(i, k);
        return j === undefined ? null : celulaDe.get(j) === c ? { dobra: l.indexOf(j) } : { segue: true };
      });
      let trecho = 0;
      for (let g = 0; g <= l.length; g++) {
        const x = trechos.get(trecho) ?? { vaos: [], fora: vizinhas.length < 2 };
        trechos.set(trecho, x);
        // Uma dobra nesta beirada fecha o que está dentro dela.
        const fechado = quem.some((q, i) => q && "dobra" in q && i < g && q.dobra! >= g);
        if (!fechado) {
          if (g === 0 || g === l.length) x.fora = true;
          x.vaos.push(inicio[c] + g);
        }
        if (g < l.length && quem[g] && "segue" in quem[g]!) trecho++;
      }
    }
    for (const { vaos, fora } of trechos.values()) {
      // O que dá para o lado de fora não liga um vão ao outro.
      if (fora) saidas.push(...vaos.map((vao) => ({ vao, s: vizinhas[0].s })));
      else for (const v of vaos) grupo[raiz(v)] = raiz(vaos[0]);
    }
  }

  // O ar é o maior espaço que chega à boca.
  const tamanhos = new Map<number, number>();
  const chegam = new Set<number>();
  celulas.forEach((l, c) => {
    for (let g = 1; g < l.length; g++) {
      const r = raiz(inicio[c] + g);
      tamanhos.set(r, (tamanhos.get(r) ?? 0) + Math.abs(area(lugares[l[0]])));
    }
  });
  for (const { vao, s } of saidas) if (s.some((p) => perto(p, sopro))) chegam.add(raiz(vao));
  const ar = [...chegam].filter((r) => tamanhos.has(r)).reduce<number | null>((a, b) => (a === null || tamanhos.get(b)! > tamanhos.get(a)! ? b : a), null);
  if (ar === null) throw new ErroDobra(SEM_SOPRO);
  const bocas = saidas.filter(({ vao }) => raiz(vao) === ar).map(({ s }) => s);

  // Em cada lugar, separa as metades que abrem e depois as paredes em volta do ar.
  const parede: Parede[] = [];
  celulas.forEach((l, c) => {
    const nomes = l.map((i) => abrindo.filter((a) => faces[i].abas.includes(a)).join());
    const cortes = l.map((_, i) => i).filter((i) => i > 0 && nomes[i] !== nomes[i - 1]);
    const pedacos = [0, ...cortes].map((a, k) => [a, cortes[k] ?? l.length]);
    pedacos.forEach(([a, b], k) => {
      const lado = pedacos.length < 2 ? 0 : k === pedacos.length - 1 ? 1 : k === 0 ? -1 : 0;
      const vaos = Array.from({ length: b - a - 1 }, (_, x) => a + x + 1).filter((g) => raiz(inicio[c] + g) === ar);
      // Numa prega o ar pode passar em mais de um vão. Vale o mais perto da outra
      // metade, e a prega fica inteira na parede de fora.
      const meio = vaos.length ? vaos[lado === 1 ? 0 : lado === -1 ? vaos.length - 1 : Math.floor(vaos.length / 2)] : null;
      const partes = meio === null ? [[a, b]] : [[a, meio], [meio, b]];
      partes.forEach(([x, y], n) => {
        const emCima = n === partes.length - 1 && meio !== null;
        // Sem ar no meio, é uma ponta solta: vale como a parede de dentro.
        const fora = meio !== null && (lado === -1 ? !emCima : emCima);
        const capa = l[(meio === null ? lado === -1 : emCima) ? y - 1 : x];
        const nova: Parede = { id: k * 2 + n, fora, lado, capa };
        for (let i = x; i < y; i++) parede[l[i]] = nova;
      });
    });
  });

  return {
    de: (peca) => parede[peca],
    boca: (a, b) => bocas.some((s) => {
      const r = retaPor(...s);
      const [x, y] = [a, b].map((p) => aoLongo(r, p));
      const fim = tamanho(menos(s[1], s[0]));
      return [a, b].every((p) => Math.abs(distancia(r, p)) < EPS * 10) && Math.min(x, y) > -EPS * 10 && Math.max(x, y) < fim + EPS * 10;
    }),
  };
}
