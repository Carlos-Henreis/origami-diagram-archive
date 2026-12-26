import { fronteira, lugar, type Face } from "./papel";
import { EPS, aplicar, centroide, distancia, normal, retaPor, sobrepoe, soma, type P } from "./plano";
import type { Movimento } from "./roteiro";

// Quando uma ponta entra num bolso, a aba que o cobre levanta, espera a ponta
// passar e fecha de novo. As curvas são pares [tempo, parte de meia volta].
const ABRE: P[] = [[0, 0], [0.28, 0.8], [0.72, 0.8], [1, 0]];
const ENTRA: P[] = [[0, 0], [0.2, 0], [0.76, 1], [1, 1]];

// Devolve null quando não há aba que levante inteira em volta de uma reta só.
// Aí a dobra segue sem abrir nada.
export function abrirBolso(faces: Face[], movimentos: Movimento[]): { faces: Face[]; movimentos: Movimento[] } | null {
  const pontas = faces.filter((f) => f.movimento !== undefined);
  const topo = Math.max(...pontas.map((f) => f.camada));
  const acima = faces.filter((f) => f.movimento === undefined && f.camada > topo);
  const cobre = new Set(acima.filter((f) => pontas.some((p) => sobrepoe(lugar(f), lugar(p)))));
  if (!cobre.size) return null;
  for (const f of cobre) acima.forEach((g) => !cobre.has(g) && fronteira(f, g) && cobre.add(g));

  // A dobradiça: onde a aba se prende ao papel que fica.
  const presas = [...cobre].flatMap((f) =>
    faces.flatMap((g) => {
      const s = cobre.has(g) ? null : fronteira(f, g);
      return s ? [{ s: s.map((p) => aplicar(f.m, p)) as [P, P], naPonta: g.movimento !== undefined }] : [];
    })
  );
  if (!presas.length || presas.some((x) => x.naPonta)) return null;
  const reta = retaPor(...presas[0].s);
  if (presas.some(({ s }) => s.some((p) => Math.abs(distancia(reta, p)) > EPS * 100))) return null;
  const lados = [...cobre].map((f) => distancia(reta, centroide(lugar(f))));
  if (Math.min(...lados) * Math.max(...lados) < 0) return null;

  return {
    faces: faces.map((f) => (cobre.has(f) ? { ...f, movimento: movimentos.length } : f)),
    movimentos: [
      ...movimentos.map((m) => (m.tipo === "dobra" ? { ...m, curva: ENTRA } : m)),
      { tipo: "dobra", a: reta.p, n: soma([0, 0], normal(reta.d), Math.sign(lados[0])), z: 1, curva: ABRE },
    ],
  };
}
