import { ErroDobra, dividir, lugar, type Face } from "./papel";
import { EPS, aplicar, centroide, inversa, menos, perto, retaPor, soma, tamanho, type P } from "./plano";
import type { Movimento } from "./roteiro";

// O último passo do barco de papel quadrado. O modelo é um losango: o centro da
// folha e os quatro cantos dela num bico, e o meio das quatro bordas no outro.
// Puxando os cantos, o losango dobra ao meio, os lados sobem e viram o casco, e
// o centro da folha fica parado: é a vela. O papel não estica.

const QUADROS = 24;
// Quanto o barco aberto se inclina para quem olha, em radianos: mostra a vela dentro do casco.
const INCLINA = 0.75;
type V3 = [number, number, number];
const FORMATO =
  '"armar_barco" precisa do losango do passo anterior, com o centro da folha e os quatro cantos no mesmo bico, e o meio das bordas no outro';

// Onde estão as pontas, com a vela no plano do papel. As medidas são em lados do losango.
function pose(t: number) {
  const beira: V3 = [0, -Math.cos(t), Math.sin(t)];
  // A ponta do casco fica no plano do meio, na distância certa da quina e da beira.
  const [x, y, z] = [beira[0] + 1, beira[1], beira[2]];
  const n = x * x + y * y;
  const c = (2 + n + z * z - 4) / 2;
  const h = Math.sqrt(Math.max(0, 2 - (c * c) / n));
  const ponta: V3 = [-1 + (x * c) / n - (y / Math.sqrt(n)) * h, (y * c) / n + (x / Math.sqrt(n)) * h, 0];
  return { beira, ponta };
}

export function armarBarco(faces: Face[], quanto: number): { faces: Face[]; movimentos: Movimento[]; vinco: [number, P, P][] } {
  const cantos = faces.flatMap((f) => f.o);
  const [x1, y1] = [0, 1].map((k) => Math.max(...cantos.map((p) => p[k])));
  const agora = (p: P): P => {
    const l = faces.filter((f) => f.o.some((q) => perto(q, p))).map((f) => aplicar(f.m, p));
    if (!l.length || l.some((q) => !perto(q, l[0]))) throw new ErroDobra(FORMATO);
    return l[0];
  };
  const quinas: P[] = [[x1, y1], [-x1, y1], [-x1, -y1], [x1, -y1]];
  const meios: P[] = [[x1, 0], [0, y1], [-x1, 0], [0, -y1]];
  const vela = agora([0, 0]);
  const fundo = agora(meios[0]);
  if (perto(vela, fundo) || !quinas.every((p) => perto(agora(p), vela)) || !meios.every((p) => perto(agora(p), fundo))) throw new ErroDobra(FORMATO);

  // Um sistema de medidas no losango: a origem é o centro dele.
  const origem = soma(fundo, menos(vela, fundo), 0.5);
  const cima = menos(vela, origem);
  const direita: P = [cima[1], -cima[0]];
  const medir = inversa([direita[0], direita[1], cima[0], cima[1], origem[0], origem[1]]);
  const naBase = (f: Face) => Math.abs(centroide(f.o)[0]) + Math.abs(centroide(f.o)[1]) < x1;
  const meio = retaPor(soma(origem, direita, -1), soma(origem, direita));
  const pecas = faces.flatMap((f) => (naBase(f) ? dividir(f, meio).filter((x) => x !== null) : [f]));

  // De que borda é cada pedaço, e se ela está na frente ou atrás.
  const borda = (f: Face) => {
    const [x, y] = centroide(f.o);
    return Math.abs(x) > Math.abs(y) ? (x > 0 ? 0 : 2) : y > 0 ? 1 : 3;
  };
  const altura = meios.map((_, k) => {
    const l = pecas.filter((f) => naBase(f) && borda(f) === k).map((f) => f.camada);
    return l.reduce((s, c) => s + c, 0) / l.length;
  });
  const ordem = [0, 1, 2, 3].sort((a, b) => altura[a] - altura[b]);
  const naFrente = (f: Face) => ordem.indexOf(borda(f)) > 1;

  // 0 e 1: os lados do casco, frente e trás. De 2 a 5: as pontas. 6: a vela.
  const movimento = pecas.map((f) => {
    const [x, y] = aplicar(medir, centroide(lugar(f)));
    const tras = naFrente(f) ? 0 : 1;
    if (naBase(f)) return y > 0 ? 6 : tras;
    return 2 + tras + (x > 0 ? 2 : 0);
  });

  // Cada parte leva três cantos dela, no plano, para o lugar deles no espaço.
  const levar = (de: [P, P, P], para: [V3, V3, V3], inclina: number) => {
    const [a, b, c] = de;
    const base = inversa([b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1], a[0], a[1]]);
    // Sai das medidas do losango e volta para o lugar do papel na tela.
    const tela = ([x, y0, z0]: V3): V3 => {
      const y = y0 * Math.cos(inclina) - z0 * Math.sin(inclina);
      const z = y0 * Math.sin(inclina) + z0 * Math.cos(inclina);
      return [origem[0] + direita[0] * x + cima[0] * y, origem[1] + direita[1] * x + cima[1] * y, z * tamanho(cima)];
    };
    const [p, q, r] = para.map(tela);
    const u = [0, 1].map((k) => base[k]);
    const v = [base[2], base[3]];
    const t = [base[4], base[5]];
    return [0, 1, 2].flatMap((l) => {
      const [d, e] = [q[l] - p[l], r[l] - p[l]];
      const [mx, my, mt] = [d * u[0] + e * u[1], d * v[0] + e * v[1], d * t[0] + e * t[1] + p[l]];
      // De um ponto na tela: primeiro as medidas, depois o espaço.
      return [
        mx * medir[0] + my * medir[1],
        mx * medir[2] + my * medir[3],
        0,
        mx * medir[4] + my * medir[5] + mt,
      ];
    });
  };
  const inteiro = quanto > 0.97;
  const chaves = [0, 1, 2, 3, 4, 5, 6].map((k) =>
    Array.from({ length: QUADROS + 1 }, (_, q) => {
      // Todo aberto, para um fio antes de achatar: as camadas não se atropelam.
      const { beira, ponta } = pose((Math.PI * Math.min(quanto, 0.97) * q) / QUADROS);
      const z = k % 2 ? -1 : 1;
      const b: V3 = [beira[0], beira[1], beira[2] * z];
      const lado = k > 3 ? 1 : -1;
      const inclina = inteiro ? 0 : (INCLINA * q) / QUADROS;
      const pontas: P[] = [[-1, 0], [1, 0]];
      const paradas: V3[] = [[-1, 0, 0], [1, 0, 0]];
      const m =
        k === 6
          ? levar([pontas[0], pontas[1], [0, 1]], [paradas[0], paradas[1], [0, 1, 0]], inclina)
          : k < 2
            ? levar([pontas[0], pontas[1], [0, -1]], [paradas[0], paradas[1], b], inclina)
            : levar([[lado, 0], [0, -1], [0, 1]], [[lado, 0, 0], b, [-ponta[0] * lado, ponta[1], 0]], inclina);
      return m.map((x) => Math.round(x * 1e6) / 1e6);
    })
  );

  // O casco dobra no meio do losango, e a dobra precisa de contorno.
  const vinco = pecas.flatMap((f, i): [number, P, P][] => {
    if (!naBase(f)) return [];
    const p = f.o.filter((x) => Math.abs(aplicar(medir, aplicar(f.m, x))[1]) < EPS * 100);
    return p.length === 2 ? [[i, p[0], p[1]]] : [];
  });
  return {
    faces: pecas.map((f, i) => ({ ...f, inicio: { m: f.m, camada: f.camada }, movimento: movimento[i] })),
    movimentos: chaves.map((c) => ({ tipo: "chaves", chaves: c })),
    vinco,
  };
}
