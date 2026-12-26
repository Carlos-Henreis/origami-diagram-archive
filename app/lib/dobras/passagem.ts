import { dividir, fronteira, lugar, type Face } from "./papel";
import { EPS, aplicar, centroide, distancia, mesmaMatriz, mesmaReta, normal, retaPor, sobrepoe, soma, type P, type Reta } from "./plano";
import type { Movimento } from "./roteiro";

// O papel de trás vem para a frente e termina por baixo das abas. Para ele não
// atravessar, as abas levantam, esperam a passagem e fecham de novo. As curvas
// são pares [tempo, parte de meia volta].
const ABRE: P[] = [[0, 0], [0.28, 0.8], [0.72, 0.8], [1, 0]];
const PASSA: P[] = [[0, 0], [0.2, 0], [0.76, 1], [1, 1]];

// Devolve null quando nada cobre o caminho, ou quando as abas não levantam
// inteiras em volta de uma dobra que já existe. Aí a dobra segue sem abrir.
export function abrirPassagem(faces: Face[], movimentos: Movimento[]): { faces: Face[]; movimentos: Movimento[] } | null {
  const passam = faces.filter((f) => f.movimento !== undefined);
  const topo = Math.max(...passam.map((f) => f.camada));
  const naFrente = faces.filter((f) => f.movimento === undefined && f.camada > topo);
  const resto = faces.filter((f) => !naFrente.includes(f));
  if (!naFrente.some((f) => passam.some((p) => sobrepoe(lugar(f), lugar(p))))) return null;

  // As dobradiças possíveis: onde o que está na frente se prende ao resto.
  const retas: Reta[] = [];
  for (const f of naFrente) {
    for (const g of resto) {
      const s = fronteira(f, g);
      if (!s) continue;
      const r = retaPor(aplicar(f.m, s[0]), aplicar(f.m, s[1]));
      if (!retas.some((x) => mesmaReta(x, r))) retas.push(r);
    }
  }
  if (retas.length !== 1) return null;
  const [reta] = retas;
  const lados = passam.flatMap(lugar).map((p) => distancia(reta, p));
  const lado = Math.max(...lados) > EPS * 100 ? 1 : -1;
  if (lados.some((d) => d * lado < -EPS * 100)) return null;

  // Só levanta a parte da frente que está do lado da passagem.
  const partes = naFrente.flatMap((f) => dividir(f, reta).filter((x) => x !== null));
  const abas = partes.filter((f) => distancia(reta, centroide(lugar(f))) * lado > 0);
  const paradas = partes.filter((f) => !abas.includes(f));
  const solta = abas.every((f) =>
    paradas.every((g) => {
      const s = fronteira(f, g);
      return !s || s.every((p) => Math.abs(distancia(reta, aplicar(f.m, p))) < EPS * 100);
    })
  );
  if (!solta || abas.some((f) => passam.some((p) => mesmaMatriz(f.m, p.m) && fronteira(f, p)))) return null;

  return {
    faces: [...resto, ...paradas, ...abas.map((f) => ({ ...f, movimento: movimentos.length }))],
    movimentos: [
      ...movimentos.map((m) => (m.tipo === "dobra" ? { ...m, curva: PASSA } : m)),
      { tipo: "dobra", a: reta.p, n: soma([0, 0], normal(reta.d), lado), z: 1, curva: ABRE },
    ],
  };
}
