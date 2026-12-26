import { levarTriangulo, type V } from "./movimento";
import { ErroDobra, dividir, fronteira, lugar, numerar, type Face } from "./papel";
import { aplicar, centroide, compor, distancia, espelho, menos, perto, sobrepoe, soma, unitario, type P, type Reta, type Segmento } from "./plano";
import type { Movimento } from "./roteiro";

// Abre uma aba de duas camadas e achata em cima da própria dobra. A camada de
// cima passa para o outro lado, e o canto fechado da aba vira um triângulo no
// meio. O papel é rígido, e os dois vincos novos caem na metade do ângulo.

const QUADROS = 24;

const vezes = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const mais = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const interno = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const externo = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const direcao = (a: V) => vezes(a, 1 / Math.sqrt(interno(a, a)));
const limitar = (x: number) => Math.max(-1, Math.min(1, x));
const girar = (v: V, eixo: V, a: number): V =>
  mais(mais(vezes(v, Math.cos(a)), vezes(externo(eixo, v), Math.sin(a))), vezes(eixo, interno(eixo, v) * (1 - Math.cos(a))));

export type AbaAchatada = {
  faces: Face[];
  movimentos: Movimento[];
  // Os vincos novos na tela, antes de abrir, e na folha.
  linhas: Segmento[];
  naFolha: Segmento[];
  // A dobra da aba na folha, do lado que virou, e as faces que viraram.
  dobra: Segmento;
  asa: Face[];
};

export function achatarAba(faces: Face[], nome: string, eixo: Reta, asa?: string): AbaAchatada {
  const aba = faces.filter((f) => f.abas.includes(nome)).sort((a, b) => a.camada - b.camada);
  if (aba.length !== 2) throw new ErroDobra(`"achatar" precisa de uma aba de duas camadas, e "${nome}" tem ${aba.length}`);
  const [baixo, cima] = aba;
  const resto = faces.filter((f) => !aba.includes(f));
  if (resto.some((f) => f.camada > baixo.camada && sobrepoe(lugar(f), lugar(baixo)))) {
    throw new ErroDobra(`há papel na frente da aba "${nome}". Vire o modelo ou tire o que está na frente`);
  }

  // As duas camadas são presas uma na outra por uma borda que sai da dobra.
  const junta = fronteira(baixo, cima)?.map((p) => aplicar(baixo.m, p));
  const naDobra = (p: P) => Math.abs(distancia(eixo, p)) < 1e-5;
  const quina = junta?.find(naDobra);
  const canto = junta?.find((p) => !naDobra(p));
  const topo = quina && lugar(cima).find((p) => naDobra(p) && !perto(p, quina));
  if (!quina || !canto || !topo) throw new ErroDobra(`a aba "${nome}" não tem um canto fechado encostado na dobra, e não dá para achatar`);

  const bissetriz: Reta = { p: quina, d: unitario(soma(unitario(menos(topo, quina)), unitario(menos(canto, quina)))) };
  const separar = (f: Face): [Face, Face] => {
    const [a, b] = dividir(f, bissetriz);
    if (!a || !b) throw new ErroDobra(`a aba "${nome}" é pequena demais para achatar`);
    return distancia(bissetriz, centroide(lugar(a))) * distancia(bissetriz, topo) > 0 ? [a, b] : [b, a];
  };
  const [baixoFica, baixoVira] = separar(baixo);
  const [cimaFica, cimaVira] = separar(cima);

  const [dobrar, cruzar] = [espelho(bissetriz), espelho(eixo)];
  const abas = asa ? [asa] : [];
  const destino = (f: Face, m: Face["m"], movimento: number, sobe: number, nomes: string[]) => ({
    f: { ...f, m: compor(m, f.m), abas: nomes, inicio: { m: f.m, camada: f.camada }, movimento },
    sobe,
  });
  const viram = [
    destino(cimaFica, cruzar, 0, 1, abas),
    destino(baixoVira, dobrar, 1, 2, baixo.abas),
    destino(cimaVira, compor(cruzar, dobrar), 2, 2, abas),
  ];
  // Assenta no papel que está embaixo, e não mais alto: assim as abas dos dois
  // lados do modelo ficam na mesma camada.
  const formas = [lugar(baixoFica), ...viram.map((v) => lugar(v.f))];
  const chao = Math.max(...resto.filter((f) => formas.some((p) => sobrepoe(p, lugar(f)))).map((f) => f.camada), -1);

  // O movimento, em direções que saem da quina.
  const [u, j, m] = [menos(topo, quina), bissetriz.d, menos(canto, quina)].map((p) => direcao([p[0], p[1], 0]));
  const meioAngulo = Math.acos(limitar(interno(j, m)));
  const sentido = externo(u, j)[2] > 0 ? 1 : -1;
  const pontos: [P, P, P][] = [
    [quina, soma(quina, [u[0], u[1]]), soma(quina, [j[0], j[1]])],
    [quina, soma(quina, [j[0], j[1]]), soma(quina, [m[0], m[1]])],
    [quina, soma(quina, [j[0], j[1]]), soma(quina, [m[0], m[1]])],
  ];
  const base: V = [quina[0], quina[1], 0];
  const chaves: number[][][] = [[], [], []];
  for (let q = 0; q <= QUADROS; q++) {
    // A camada de cima gira meia volta em torno da dobra, vindo para quem olha.
    const l = girar(j, u, (sentido * Math.PI * q) / QUADROS);
    // O canto fica à mesma distância dos dois vincos novos.
    const g = direcao(mais(j, l));
    const abertura = Math.acos(limitar(interno(j, l))) / 2;
    const sobra = Math.acos(limitar(Math.cos(meioAngulo) / Math.cos(abertura)));
    const lado = externo(u, g);
    const n = interno(lado, lado) < 1e-12 ? g : girar(g, direcao(lado), sobra);
    const em = (v: V) => mais(base, v);
    const para: [V, V, V][] = [
      [base, em(u), em(l)],
      [base, em(j), em(n)],
      [base, em(l), em(n)],
    ];
    para.forEach((p, i) => chaves[i].push(levarTriangulo(pontos[i], p).map((x) => Math.round(x * 1e7) / 1e7)));
  }

  const vinco = (a: Face, b: Face) => fronteira(a, b)!;
  const naFolha = [vinco(baixoFica, baixoVira), vinco(cimaFica, cimaVira)];
  const novas = numerar([...resto, { ...baixoFica, camada: chao + 1 }, ...viram.map((v) => ({ ...v.f, camada: chao + v.sobe }))]);
  const beirada = cimaFica.o.filter((p) => naDobra(aplicar(cimaFica.m, p)));
  return {
    faces: novas,
    movimentos: chaves.map((c) => ({ tipo: "chaves", chaves: c })),
    linhas: [naFolha[1].map((p) => aplicar(cima.m, p)) as Segmento],
    naFolha,
    dobra: [beirada[0], beirada[1]],
    asa: novas.filter((f) => f.movimento === 0 || f.movimento === 2),
  };
}
