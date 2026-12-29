import {
  EPS,
  aoLongo,
  aplicar,
  area,
  compor,
  contem,
  distancia,
  espelho,
  inversa,
  mesmaMatriz,
  menos,
  perto,
  retaPor,
  sobrepoe,
  soma,
  tamanho,
  type Matriz,
  type P,
  type Reta,
  type Segmento,
} from "./plano";

// O papel é um conjunto de faces planas. Cada face guarda o seu lugar na folha
// aberta (o) e a transformação que a leva para o lugar atual (m), sempre como
// quem olha vê o modelo.

export type Face = {
  o: P[];
  m: Matriz;
  // Quanto maior, mais perto de quem olha.
  camada: number;
  // Abas com nome a que a face pertence.
  abas: string[];
  // De que peça ela é, depois de cortar a folha.
  peca?: string;
  // Que parte de cada prega ela é, e a camada que tinha antes da prega.
  pregas?: Record<string, { parte: "cobre" | "tira" | "coberta"; camada: number }>;
  // Onde a face estava no começo do movimento, e qual movimento ela faz.
  inicio?: { m: Matriz; camada: number };
  movimento?: number;
  // Já passou por uma dobra que para no meio do papel. As emendas entre os pedaços não são dobras.
  moldada?: boolean;
};

export class ErroDobra extends Error {}

export const lugar = (f: Face) => f.o.map((p) => aplicar(f.m, p));

export type Escolha = {
  camadas?: number | "todas" | "ponta";
  // Conta as camadas de trás para a frente.
  deTras?: boolean;
  aba?: string;
  // Em "camadas: ponta", um ponto da folha aberta: só dobra o papel preso a ele,
  // do lado que se move, mesmo que esteja guardado dentro de outra ponta.
  ponta?: P;
  // Só separa a ponta, sem dobrar. A linha pode estar em cima de uma dobra.
  solta?: boolean;
  // Só dobra esta peça.
  peca?: string;
  destino?: [number, number];
  // O papel dobra só um pouco e volta, então não muda de camada.
  volta?: boolean;
  // Só dobra o papel que cruza a reta entre estes dois pontos, medidos ao longo dela.
  entre?: P;
  // Numa dobra de canto: a quina e as duas pontas do vinco. O papel que não
  // chega à quina e está quase todo fora deste triângulo é de outra parte do
  // modelo, e não dobra.
  quina?: [P, P, P];
};

export type Plano = {
  reta: Reta;
  // +1 se a parte que se move fica à esquerda da direção da reta.
  sentido: 1 | -1;
  tipo: "vale" | "montanha";
  movem: Face[];
  ficam: Face[];
  // O vinco, no lugar atual e na folha aberta.
  vinco: Segmento[];
  vincoNaFolha: Segmento[];
};

// Divide a face pela reta: [parte à esquerda, parte à direita].
export function dividir(f: Face, reta: Reta, menor = EPS): [Face | null, Face | null] {
  const d = lugar(f).map((p) => distancia(reta, p));
  const parte = (s: number) => {
    const o: P[] = [];
    f.o.forEach((p, i) => {
      const j = (i + 1) % f.o.length;
      const [a, b] = [d[i] * s, d[j] * s];
      if (a >= -EPS) o.push(p);
      if ((a > EPS && b < -EPS) || (a < -EPS && b > EPS)) o.push(soma(p, menos(f.o[j], p), a / (a - b)));
    });
    return o.length > 2 && Math.abs(area(o)) > menor ? { ...f, o } : null;
  };
  return [parte(1), parte(-1)];
}

// Trecho da face que está em cima da reta, medido ao longo dela.
export function trechoNaReta(f: Face, reta: Reta): P | null {
  const t = lugar(f).filter((p) => Math.abs(distancia(reta, p)) < EPS * 10).map((p) => aoLongo(reta, p));
  const [a, b] = [Math.min(...t), Math.max(...t)];
  return t.length > 1 && b - a > EPS * 10 ? [a, b] : null;
}

const comum = (a: P, b: P) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > EPS * 10;

// As caixas dos dois polígonos nem se encostam? É o caso da maioria dos pares.
const caixas = new WeakMap<P[], [number, number, number, number]>();
function caixa(o: P[]) {
  let c = caixas.get(o);
  if (!c) {
    c = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of o) c = [Math.min(c[0], x), Math.max(c[1], x), Math.min(c[2], y), Math.max(c[3], y)];
    caixas.set(o, c);
  }
  return c;
}
function longe(a: P[], b: P[]) {
  const [p, q] = [caixa(a), caixa(b)];
  const folga = EPS * 100;
  return p[0] > q[1] + folga || q[0] > p[1] + folga || p[2] > q[3] + folga || q[2] > p[3] + folga;
}

// O trecho em que as duas faces se encostam na folha aberta.
export function fronteira(a: Face, b: Face): Segmento | null {
  // Peças cortadas não se prendem mais.
  if (a.peca !== b.peca || longe(a.o, b.o)) return null;
  for (const [i, p] of a.o.entries()) {
    const d = menos(a.o[(i + 1) % a.o.length], p);
    const t = tamanho(d);
    if (t < EPS) continue;
    const reta: Reta = { p, d: [d[0] / t, d[1] / t] };
    for (const [j, q] of b.o.entries()) {
      const r = b.o[(j + 1) % b.o.length];
      if (Math.abs(distancia(reta, q)) > EPS * 10 || Math.abs(distancia(reta, r)) > EPS * 10) continue;
      const [s, u] = [aoLongo(reta, q), aoLongo(reta, r)].sort((x, y) => x - y);
      if (comum([0, t], [s, u])) return [soma(p, reta.d, Math.max(0, s)), soma(p, reta.d, Math.min(t, u))];
    }
  }
  return null;
}

export const vizinhas = (a: Face, b: Face) => fronteira(a, b) !== null;

// Escolhe o que se move numa dobra e confere se ela é possível.
export function planejar(
  faces: Face[],
  reta: Reta,
  sentido: 1 | -1,
  tipo: Plano["tipo"],
  escolha: Escolha
): Plano {
  const partes = faces.map((f): { f: Face; move: Face | null; fica: Face | null } => {
    if (escolha.peca && f.peca !== escolha.peca) return { f, move: null, fica: f };
    const [esq, dir] = dividir(f, reta);
    return sentido === 1 ? { f, move: esq, fica: dir } : { f, move: dir, fica: esq };
  });

  // Ligações: lugares em que o papel atravessa a reta sem estar dobrado nela.
  let ligacoes: { i: number; j: number; trecho: P; camada: number; ordem: number }[] = [];
  partes.forEach((a, i) => {
    const ta = a.move && trechoNaReta(a.move, reta);
    if (!ta) return;
    partes.forEach((b, j) => {
      const tb = b.fica && trechoNaReta(b.fica, reta);
      if (escolha.entre && !comum(ta, escolha.entre)) return;
      if (tb && a.f.peca === b.f.peca && comum(ta, tb) && mesmaMatriz(a.f.m, b.f.m) && (i === j || vizinhas(a.move!, b.fica!))) {
        ligacoes.push({ i, j, camada: a.f.camada, ordem: 1, trecho: [Math.max(ta[0], tb[0]), Math.min(ta[1], tb[1])] });
      }
    });
  });
  if (escolha.quina) {
    const [quina, ...pontas] = escolha.quina;
    // Área da face dentro do triângulo. O lado do vinco já foi cortado.
    const dentro = (f: Face) => {
      let resto: Face | null = f;
      pontas.forEach((p, i) => {
        const lado = retaPor(quina, p);
        resto = resto && dividir(resto, lado)[distancia(lado, pontas[1 - i]) > 0 ? 0 : 1];
      });
      return resto ? Math.abs(area((resto as Face).o)) : 0;
    };
    const deFora = new Set<number>();
    const vistos = new Set<number>();
    partes.forEach((p, i) => {
      if (!p.move || vistos.has(i)) return;
      const grupo = new Set([i]);
      for (const k of grupo) partes.forEach((q, j) => q.move && vizinhas(partes[k].move!, q.move) && grupo.add(j));
      const papel = [...grupo].map((k) => partes[k].move!);
      const chega = papel.some((f) => lugar(f).some((q) => perto(q, quina)));
      const total = papel.reduce((s, f) => s + Math.abs(area(f.o)), 0);
      const sai = papel.reduce((s, f) => s + dentro(f), 0) < total / 2;
      for (const k of grupo) {
        vistos.add(k);
        if (!chega && sai) deFora.add(k);
      }
    });
    ligacoes = ligacoes.filter((l) => !deFora.has(l.i));
  }
  if (!ligacoes.length) throw new ErroDobra("a dobra não passa pelo papel");

  for (const l of ligacoes) {
    const acima = ligacoes.filter((k) => (escolha.deTras ? k.camada < l.camada : k.camada > l.camada) && comum(k.trecho, l.trecho));
    l.ordem = 1 + new Set(acima.map((k) => k.camada)).size;
  }
  const total = Math.max(...ligacoes.map((l) => l.ordem));

  // Duas faces presas em cima da própria reta giram em volta dela, então uma não puxa a outra.
  const presas = (a: Face, b: Face) => {
    const s = fronteira(a, b);
    return s !== null && s.some((p) => Math.abs(distancia(reta, aplicar(a.m, p))) > EPS * 10);
  };

  const { camadas, aba } = escolha;
  let sementes = ligacoes;
  if (camadas === "ponta") {
    const { ponta } = escolha;
    const grupo = new Set(partes.flatMap((p, i) => (ponta && p.move && contem(p.move.o, ponta) ? [i] : [])));
    for (const i of grupo) {
      partes.forEach((p, k) => {
        if (p.move && !grupo.has(k) && presas(partes[i].move!, p.move)) grupo.add(k);
      });
    }
    sementes = ligacoes.filter((l) => grupo.has(l.i));
    if (escolha.solta && grupo.size) {
      return {
        reta,
        sentido,
        tipo,
        movem: [...grupo].map((i) => partes[i].move!),
        ficam: partes.flatMap((p, i) => (grupo.has(i) ? (p.fica ? [p.fica] : []) : [p.f])),
        vinco: [],
        vincoNaFolha: [],
      };
    }
    if (!sementes.length) throw new ErroDobra("a dobra não passa por esta ponta");
  } else if (aba !== undefined) {
    sementes = ligacoes.filter((l) => faces[l.i].abas.includes(aba));
    if (!sementes.length) throw new ErroDobra(`a dobra não passa pela aba "${aba}"`);
  } else if (camadas === undefined) {
    if (total > 1) throw new ErroDobra(`a dobra pega ${total} camadas. Diga quantas dobrar, em "camadas"`);
  } else if (camadas !== "todas") {
    if (camadas > total) throw new ErroDobra(`"camadas: ${camadas}" não dá, porque aqui só há ${total}`);
    sementes = ligacoes.filter((l) => l.ordem <= camadas);
  }

  // Tudo que está preso às sementes, do lado que se move, vai junto.
  const movem = new Set<number>(sementes.map((l) => l.i));
  if (camadas === "todas" && !escolha.entre) partes.forEach((p, i) => p.move && movem.add(i));
  else {
    const livres = new Set(sementes);
    const fila = [...movem];
    // Papel solto, guardado entre as camadas que se movem, vai junto com elas.
    const cobre = (k: number, lado: 1 | -1) =>
      [...movem].some((i) => (faces[i].camada - faces[k].camada) * lado > 0 && sobrepoe(lugar(partes[i].move!), lugar(partes[k].move!)));
    const guardar = () => {
      // Em "camadas: ponta", o que está guardado é outra ponta, e fica.
      if (camadas === "ponta") return false;
      const k = partes.findIndex((p, k) => p.move && !movem.has(k) && !ligacoes.some((l) => l.i === k) && cobre(k, 1) && cobre(k, -1));
      if (k < 0) return false;
      movem.add(k);
      fila.push(k);
      return true;
    };
    while (fila.length || guardar()) {
      const i = fila.pop()!;
      partes.forEach((p, k) => {
        if (!p.move || movem.has(k) || !presas(partes[i].move!, p.move)) return;
        const presa = ligacoes.find((l) => l.i === k && !livres.has(l));
        if (presa) {
          const daqui = Math.max(...sementes.map((l) => l.ordem));
          throw new ErroDobra(`dobra impossível: a camada ${daqui} está presa à camada ${presa.ordem}`);
        }
        movem.add(k);
        fila.push(k);
      });
    }
  }

  const plano: Plano = { reta, sentido, tipo, movem: [], ficam: [], vinco: [], vincoNaFolha: [] };
  partes.forEach((p, i) => {
    if (!movem.has(i)) plano.ficam.push(p.f);
    else {
      plano.movem.push(p.move!);
      if (p.fica) plano.ficam.push(p.fica);
    }
  });

  if (tipo === "vale" && !escolha.destino && !escolha.deTras) {
    const tampa = plano.ficam.some((f) =>
      plano.movem.some((g) => f.camada > g.camada && sobrepoe(lugar(f), lugar(g)))
    );
    if (tampa) {
      const dica = escolha.quina ? '. Diminua o "tamanho" do canto' : "";
      throw new ErroDobra(`dobra impossível: há papel na frente da aba que se move${dica}`);
    }
  }

  for (const l of sementes) {
    const vinco: Segmento = [soma(reta.p, reta.d, l.trecho[0]), soma(reta.p, reta.d, l.trecho[1])];
    const volta = inversa(faces[l.i].m);
    plano.vinco.push(vinco);
    plano.vincoNaFolha.push([aplicar(volta, vinco[0]), aplicar(volta, vinco[1])]);
  }
  return plano;
}

// Faz a dobra: move as faces e acha a camada em que elas terminam.
export function dobrar(plano: Plano, escolha: Escolha, movimento: number): Face[] {
  const { movem, ficam, reta, tipo } = plano;
  const r = espelho(reta);
  const novas: Face[] = movem.map((f) => ({
    ...f,
    m: compor(r, f.m),
    inicio: f.inicio ?? { m: f.m, camada: f.camada },
    movimento,
  }));
  if (escolha.volta) return [...ficam, ...novas];
  const pousos = novas.map(lugar);
  const embaixo = ficam.filter((f) => pousos.some((p) => sobrepoe(p, lugar(f)))).map((f) => f.camada);
  // As faces do outro lado do vinco também servem de apoio.
  const donos = ficam.filter((f) => trechoNaReta(f, reta) && movem.some((g) => mesmaMatriz(f.m, g.m))).map((f) => f.camada);

  // Limites de camada entre os quais a aba vai ficar.
  let [baixo, alto] = [-Infinity, Infinity];
  if (escolha.destino) {
    const pilha = [...new Set(embaixo)].sort((a, b) => b - a);
    const [i, j] = escolha.destino;
    if (j > pilha.length) throw new ErroDobra(`"destino" não dá, porque ali só há ${pilha.length} camadas`);
    [alto, baixo] = [pilha[i - 1], pilha[j - 1]];
  } else if (tipo === "vale" && escolha.deTras) {
    // Vem de trás e para logo na frente do papel em que está preso.
    baixo = Math.max(...donos);
    alto = Math.min(Infinity, ...embaixo.filter((c) => c > baixo));
  } else if (tipo === "vale") {
    baixo = Math.max(...embaixo, ...donos);
  } else if (escolha.camadas === "todas" && !escolha.quina) {
    alto = Math.min(...embaixo, ...donos);
  } else {
    alto = Math.min(...donos);
    baixo = Math.max(...embaixo.filter((c) => c < alto));
  }

  const ordem = [...new Set(novas.map((f) => f.camada))].sort((a, b) => b - a);
  const passo = baixo === -Infinity || alto === Infinity ? 1 : (alto - baixo) / (ordem.length + 1);
  const base = baixo === -Infinity ? alto - ordem.length - 1 : baixo;
  for (const f of novas) f.camada = base + (ordem.indexOf(f.camada) + 1) * passo;
  return numerar([...ficam, ...novas]);
}

// Troca as camadas por 0, 1, 2... sem mudar a ordem.
export function numerar(faces: Face[]): Face[] {
  const ordem = [...new Set(faces.map((f) => Math.round(f.camada * 1e6) / 1e6))].sort((a, b) => a - b);
  return faces.map((f) => ({ ...f, camada: ordem.indexOf(Math.round(f.camada * 1e6) / 1e6) }));
}

// Prega: a parte que cobre fica parada, e o resto recua duas vezes a largura.
// A reta é a dobra em montanha, e "n" aponta para a parte coberta.
export function pregar(faces: Face[], montanha: Reta, vale: Reta) {
  const sentido = distancia(montanha, vale.p) > 0 ? 1 : -1;
  const a = planejar(faces, montanha, sentido, "montanha", { camadas: "todas" });
  const dobradas = dobrar(a, { camadas: "todas" }, 0);
  // Depois da primeira dobra, a do vale fica espelhada do outro lado.
  const espelhada: Reta = { p: aplicar(espelho(montanha), vale.p), d: vale.d };
  const movidas = dobradas.filter((f) => f.movimento === 0);
  const paradas = dobradas.filter((f) => f.movimento === undefined);
  const b = planejar(movidas, espelhada, distancia(espelhada, montanha.p) > 0 ? -1 : 1, "montanha", { camadas: "todas" });
  const segundas = dobrar(b, { camadas: "todas" }, 1);
  // O que cobre continua na frente de tudo.
  const teto = Math.max(...segundas.map((f) => f.camada)) + 1;
  return {
    montanha: a.vincoNaFolha,
    vale: b.vincoNaFolha,
    vincos: [...a.vincoNaFolha, ...b.vincoNaFolha],
    vinco: a.vinco,
    faces: numerar([...segundas, ...paradas.map((f) => ({ ...f, camada: f.camada + teto }))]),
  };
}

