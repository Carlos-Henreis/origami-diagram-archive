import { ErroDobra, dividir, fronteira, lugar, numerar, trechoNaReta, type Face } from "./papel";
import { EPS, aplicar, centroide, compor, distancia, inversa, perto, sobrepoe, type P, type Reta } from "./plano";
import type { Movimento } from "./roteiro";

// Empurra as duas pontas de um modelo achatado, e ele abre como um chapéu: a
// frente vem, as costas vão, e as pontas se aproximam. São quatro paredes
// rígidas em volta do bico, então o movimento é exato.

const QUADROS = 24;
type V3 = [number, number, number];

// Com "quanto" em 1 o modelo fecha achatado no outro sentido, e gira junto para
// terminar de frente para quem olha.
export function abrir(faces: Face[], eixo: Reta, atras: string, quanto: number): { faces: Face[]; movimentos: Movimento[]; vinco: [number, P, P][] } {
  if (!faces.some((f) => f.abas.includes(atras))) throw new ErroDobra(`"${atras}" é um vinco, e em "atras" vai uma aba dobrada`);
  const pecas = faces.flatMap((f) => dividir(f, eixo).filter((x) => x !== null));
  const ladoDe = pecas.map((f) => (distancia(eixo, centroide(lugar(f))) > 0 ? 1 : -1));

  // O bico: a ponta do eixo em que as beiradas dos dois lados se encontram.
  const pontos = pecas.flatMap(lugar);
  const noEixo = pecas.flatMap((f) => trechoNaReta(f, eixo) ?? []);
  const emReta = (t: number): P => [eixo.p[0] + eixo.d[0] * t, eixo.p[1] + eixo.d[1] * t];
  const pontas = [Math.min(...noEixo), Math.max(...noEixo)].map(emReta);
  const angulo = (bico: P, sentido: P, p: P) => {
    const [x, y] = [p[0] - bico[0], p[1] - bico[1]];
    return Math.atan2(Math.abs(x * sentido[1] - y * sentido[0]), x * sentido[0] + y * sentido[1]);
  };
  const tentar = [0, 1].map((i) => {
    const sentido: P = [pontas[1 - i][0] - pontas[i][0], pontas[1 - i][1] - pontas[i][1]];
    const l = Math.hypot(...sentido);
    const s: P = [sentido[0] / l, sentido[1] / l];
    const ate = (lado: number) => Math.max(...pecas.flatMap((f, k) => (ladoDe[k] === lado && f.abas.includes(atras) ? lugar(f).filter((p) => !perto(p, pontas[i])).map((p) => angulo(pontas[i], s, p)) : [])));
    return { bico: pontas[i], sentido: s, meia: ate(1), outra: ate(-1) };
  });
  const escolhida = tentar.filter((t) => Math.abs(t.meia - t.outra) < 1e-3 && t.meia < Math.PI / 2 - 1e-3).sort((a, b) => a.meia - b.meia)[0];
  if (!escolhida || !pontos.length) throw new ErroDobra('"abrir" precisa de um modelo igual dos dois lados do "eixo", com um bico em cima dele');
  const { bico, sentido, meia } = escolhida;

  // Grupos presos por papel que não gira: só a beirada e o eixo são dobradiças.
  const beirada = (lado: number): P => {
    const n: P = [-eixo.d[1] * lado, eixo.d[0] * lado];
    return [sentido[0] * Math.cos(meia) + n[0] * Math.sin(meia), sentido[1] * Math.cos(meia) + n[1] * Math.sin(meia)];
  };
  const naBeirada = (p: P, lado: number) => distancia({ p: bico, d: beirada(lado) }, p);
  const grupo = pecas.map((_, i) => i);
  const raiz = (i: number): number => (grupo[i] === i ? i : (grupo[i] = raiz(grupo[i])));
  pecas.forEach((a, i) => {
    for (let j = i + 1; j < pecas.length; j++) {
      if (ladoDe[i] !== ladoDe[j]) continue;
      const s = fronteira(a, pecas[j])?.map((p) => aplicar(a.m, p));
      if (!s) continue;
      if (s.every((p) => Math.abs(naBeirada(p, ladoDe[i])) < EPS * 100) || s.every((p) => Math.abs(distancia(eixo, p)) < EPS * 100)) continue;
      grupo[raiz(i)] = raiz(j);
    }
  });
  const costas = new Set(pecas.flatMap((f, i) => (f.abas.includes(atras) ? [raiz(i)] : [])));
  const deTras = pecas.map((_, i) => costas.has(raiz(i)));
  // O que está atrás das costas vai com elas.
  pecas.forEach((f, i) => {
    if (!deTras[i] && pecas.some((g, j) => deTras[j] && g.camada > f.camada && sobrepoe(lugar(f), lugar(g)))) deTras[i] = true;
  });

  const parede = pecas.map((_, i) => (deTras[i] ? 2 : 0) + (ladoDe[i] > 0 ? 1 : 0));
  pecas.forEach((a, i) => {
    for (let j = i + 1; j < pecas.length; j++) {
      if (parede[i] === parede[j]) continue;
      const s = fronteira(a, pecas[j])?.map((p) => aplicar(a.m, p));
      if (!s) continue;
      const dobradica = ladoDe[i] !== ladoDe[j] ? s.every((p) => Math.abs(distancia(eixo, p)) < EPS * 100) : s.every((p) => Math.abs(naBeirada(p, ladoDe[i])) < EPS * 100);
      if (!dobradica) throw new ErroDobra(`a frente está presa a "${atras}" fora da beirada, e o modelo não abre`);
    }
  });

  // Em cada momento, onde ficam o meio e a beirada de cada parede.
  const n1: P = [-eixo.d[1], eixo.d[0]];
  const fecha = quanto > 1 - 1e-9;
  const chaves = [0, 1, 2, 3].map((k): number[][] => {
    const [tras, lado] = [k >= 2, k % 2 ? 1 : -1];
    return Array.from({ length: QUADROS + 1 }, (_, q) => {
      const vira = fecha ? ((Math.PI / 2) * q) / QUADROS : 0;
      // Gira em volta do eixo: a frente vai para a direita dele.
      const girar = ([x, y, z]: V3): V3 => {
        const b = x * n1[0] + y * n1[1];
        const [b2, z2] = [b * Math.cos(vira) + z * Math.sin(vira), z * Math.cos(vira) - b * Math.sin(vira)];
        return [x + n1[0] * (b2 - b), y + n1[1] * (b2 - b), z2];
      };
      const frente = (meia * quanto * q) / QUADROS;
      const ponta = Math.acos(Math.min(1, Math.cos(meia) / Math.cos(frente)));
      const c = girar([sentido[0] * Math.cos(frente), sentido[1] * Math.cos(frente), Math.sin(frente) * (tras ? -1 : 1)]);
      const e = girar([
        sentido[0] * Math.cos(ponta) + n1[0] * lado * Math.sin(ponta),
        sentido[1] * Math.cos(ponta) + n1[1] * lado * Math.sin(ponta),
        0,
      ]);
      const plano = inversa([sentido[0], sentido[1], beirada(lado)[0], beirada(lado)[1], bico[0], bico[1]]);
      const linhas = [0, 1, 2].flatMap((l) => {
        const [u, v] = [c[l] * plano[0] + e[l] * plano[1], c[l] * plano[2] + e[l] * plano[3]];
        return [u, v, 0, c[l] * plano[4] + e[l] * plano[5] + (l < 2 ? bico[l] : 0)];
      });
      return linhas;
    });
  });

  const maior = Math.max(...pecas.map((f) => Math.abs(f.camada))) + 1;
  const novas = pecas.map((f, i): Face => {
    const nova: Face = { ...f, inicio: { m: f.m, camada: f.camada }, movimento: parede[i] };
    if (!fecha) return nova;
    // Achatado de novo: o lado esquerdo do eixo fica na frente do direito, e em
    // cada parede o que estava por fora continua por fora.
    const [a, b, , c, d, e, , g] = chaves[parede[i]][QUADROS];
    const paraFora = (deTras[i] ? -f.camada : f.camada) + maior;
    return { ...nova, m: compor([a, d, b, e, c, g], f.m), camada: ladoDe[i] < 0 ? paraFora + 1 : -paraFora - 1 };
  });
  // No eixo o papel agora faz quina, e ela precisa de contorno.
  const vinco = pecas.flatMap((f, i): [number, P, P][] => {
    const t = trechoNaReta(f, eixo);
    return t ? [[i, ...(t.map((x) => aplicar(inversa(f.m), emReta(x))) as [P, P])]] : [];
  });
  const curtas = chaves.map((l) => l.map((m) => m.map((x) => Math.round(x * 1e6) / 1e6)));
  return { faces: fecha ? numerar(novas) : novas, movimentos: curtas.map((m) => ({ tipo: "chaves", chaves: m })), vinco };
}
