import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DirectionalLight,
  FrontSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  QuadraticBezierCurve3,
  Scene,
  Shape,
  ShapeGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { avanco, mover, type V } from "../../lib/dobras/movimento";
import { aplicar, soma, type P } from "../../lib/dobras/plano";
import type { Desenho, Quadro, Roteiro } from "../../lib/dobras/roteiro";
import type { Malha } from "../../lib/dobras/soprar";

// Desenha o roteiro. O tempo entra de fora, então dá para pausar, voltar e
// arrastar a barra sem guardar nada aqui.

// Distância entre camadas: perto da espessura de um papel fino, e o bastante
// para uma face não piscar por cima da outra.
const FOLGA = 0.0003;
// Grossura das linhas, em pixels.
const LINHA = 1.1;
const PAUSA = 0.5;
const DURACAO: Record<Quadro["acao"], number> = {
  vincar: 2.4,
  dobrar: 2,
  prega: 2.6,
  virar: 1.8,
  girar: 1.4,
  ampliar: 0.8,
  puxar: 4.5,
  achatar: 3.6,
  colapsar: 4.5,
  reversa: 4,
  afundar: 4,
  cortar: 1.6,
  juntar: 2,
  copiar: 1.8,
  reunir: 2.4,
  posicionar: 2,
  encaixar: 3.2,
  inflar: 5,
  marcar: 3.2,
  virarPeca: 1.6,
  girarPeca: 1.2,
  desdobrar: 1.8,
  abrir: 3.4,
  armar_barco: 4.5,
  armar_caixa: 6,
  levantar: 4,
  arredondar: 2.4,
  enrolar: 2.8,
  tubo: 3.2,
  desenhar: 2.5,
};

// Um modelo que se arma deixa de ser uma pilha só logo no começo, e cada parede
// passa a contar as camadas dela.
const ASSENTA = 0.15;

const suave = (p: number) => p * p * (3 - 2 * p);
const mistura = (a: number, b: number, p: number) => a + (b - a) * p;
const escalarV = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const limitar = (v: number) => Math.max(0, Math.min(1, v));

// Passos repetidos passam mais rápido.
const duracao = (q: Quadro) => (q.porBaixo ? 3.6 : DURACAO[q.acao]) * (q.repetido ? 0.6 : 1) * (q.ritmo ?? 1);

export function tempos({ quadros }: Roteiro) {
  let total = 0;
  const inicios = quadros.map((q) => {
    const inicio = total;
    total += duracao(q) + PAUSA;
    return { inicio, passo: q.passo };
  });
  return { inicios, total };
}

// Posição de um ponto da face, com a altura da camada na direção da normal.
function posicionar(q: Quadro, e: number) {
  const faces = q.faces.map((f) => {
    const onde = (p: P) => mover(q.movimentos, f.movimento, aplicar(f.m, p), e);
    const [a, b, c] = [f.o[0], soma(f.o[0], [1, 0]), soma(f.o[0], [0, 1])].map(onde);
    const u = b.map((v, i) => v - a[i]);
    const v = c.map((w, i) => w - a[i]);
    const n: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    // No giro do modelo inteiro as faces não se movem entre si.
    const solta = q.acao === "virar" || q.acao === "girar";
    const altura = solta
      ? f.camadas[0] * f.lados[0]
      : mistura(f.camadas[0] * f.lados[0], f.camadas[1] * f.lados[1], q.armado ? limitar(e / ASSENTA) : e);
    return { onde, sobe: n.map((x) => x * altura * FOLGA) as V };
  });
  return faces.map(({ onde, sobe }, k) => {
    const emendas = (q.emendas ?? []).filter((x) => x[0] === k);
    return (p: P): V => {
      const r = onde(p);
      // Na emenda de um papel curvo, as duas faces usam o mesmo ponto.
      const x = emendas.find(([, , a, b]) => {
        const d = [b[0] - a[0], b[1] - a[1]];
        return Math.abs(d[0] * (p[1] - a[1]) - d[1] * (p[0] - a[0])) < 1e-4 * Math.hypot(d[0], d[1]);
      });
      // Quando elas pousam em camadas diferentes, cada uma volta para a sua.
      const junta = !x ? 0 : q.faces[k].camadas[1] === q.faces[x[1]].camadas[1] ? 1 : limitar((1 - e) * 12);
      const s = x ? (sobe.map((v, i) => v + ((faces[x[1]].sobe[i] - v) / 2) * junta) as V) : sobe;
      return [r[0] + s[0], r[1] + s[1], r[2] + s[2]];
    };
  });
}

// O papel inflado, num instante: cada canto com a sua normal, e a camada dele
// levada para fora.
function curvar({ cantos, triangulos, momentos }: Malha, e: number) {
  const x = Math.min(momentos.length - 1, Math.max(0, e * (momentos.length - 1)));
  const [a, b] = [momentos[Math.floor(x)], momentos[Math.ceil(x)]];
  const k = x % 1;
  const lugares = cantos.map(([no]) => [0, 1, 2].map((j) => mistura(a[no * 3 + j], b[no * 3 + j], k) / 1e4) as V);
  const normais = cantos.map((): V => [0, 0, 0]);
  for (const t of triangulos) {
    const [p, q, r] = t.map((i) => lugares[i]);
    const [u, v] = [q.map((w, j) => w - p[j]), r.map((w, j) => w - p[j])];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of t) for (let j = 0; j < 3; j++) normais[i][j] += n[j];
  }
  for (const n of normais) {
    const l = Math.hypot(...n) || 1;
    for (let j = 0; j < 3; j++) n[j] /= l;
  }
  return { pontos: lugares.map((p, i) => p.map((v, j) => v + normais[i][j] * cantos[i][1] * FOLGA) as V), normais };
}

function criarMalha() {
  const geometria = new BufferGeometry();
  const malha = new Mesh(
    geometria,
    new MeshLambertMaterial({ vertexColors: true, side: FrontSide, polygonOffset: true, polygonOffsetFactor: 0.01, polygonOffsetUnits: 4 })
  );
  malha.frustumCulled = false;
  return malha;
}

function trocar(geometria: BufferGeometry, nome: string, valores: number[]) {
  const atual = geometria.getAttribute(nome);
  if (atual && atual.array.length === valores.length) {
    (atual.array as Float32Array).set(valores);
    atual.needsUpdate = true;
  } else {
    // Tamanho novo pede um buffer novo, e o antigo precisa sair da placa de vídeo.
    geometria.dispose();
    geometria.setAttribute(nome, new BufferAttribute(new Float32Array(valores), 3));
  }
}

// Traços da linha de dobra: pontos no vale, traço e ponto na montanha.
function tracejar(q: Quadro): number[] {
  const saida: number[] = [];
  for (const [a, b] of q.linhas) {
    const total = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // Numa dobra pequena, o traço encolhe junto.
    const escala = Math.min(1, 0.25 + total * 1.5);
    const largura = 0.006 * escala;
    const padrao = (q.tipo === "montanha" ? [0.04, 0.014, 0.008, 0.014] : [0.009, 0.013]).map((v) => v * escala);
    const d: P = [(b[0] - a[0]) / total, (b[1] - a[1]) / total];
    const n: P = [-d[1] * largura, d[0] * largura];
    for (let t = 0, i = 0; t < total; t += padrao[i % padrao.length], i++) {
      if (i % 2) continue;
      const [p, r] = [soma(a, d, t), soma(a, d, Math.min(total, t + padrao[i % padrao.length]))];
      const c = [soma(p, n), soma(p, n, -1), soma(r, n, -1), soma(r, n)];
      for (const k of [0, 1, 2, 0, 2, 3]) saida.push(c[k][0], c[k][1], 0);
    }
  }
  return saida;
}

function formar(d: Desenho) {
  if (d.tipo === "circulo") return new CircleGeometry(d.raio, 32).translate(d.centro[0], d.centro[1], 0);
  if (d.tipo === "poligono") return new ShapeGeometry(new Shape(d.pontos.map(([x, y]) => new Vector2(x, y))));
  const [a, b, c] = d.pontos.map(([x, y]) => new Vector3(x, y, 0));
  return new TubeGeometry(new QuadraticBezierCurve3(a, b, c), 24, d.espessura / 2, 8);
}

type Caixa = { centro: Vector3; tamanho: Vector3 };

// De onde se olha. Fica fora da cena para sobreviver a uma troca de roteiro.
export type Olhar = { guinada: number; inclinacao: number };

export function criarCena(alvo: HTMLElement, roteiro: Roteiro, olhar: Olhar) {
  const { quadros, papel } = roteiro;
  const { inicios, total } = tempos(roteiro);
  const desenhista = new WebGLRenderer({ antialias: true, alpha: true });
  desenhista.domElement.style.cssText = "display:block;width:100%;height:100%";
  alvo.append(desenhista.domElement);

  const cena = new Scene();
  const camera = new PerspectiveCamera(28, 1, 0.5, 40);
  cena.add(new AmbientLight(0xffffff, 1.9));
  const sol = new DirectionalLight(0xffffff, 1.7);
  sol.position.set(-3, 5, 8);
  cena.add(sol);

  const modelo = new Group();
  const [frente, verso] = [criarMalha(), criarMalha()];
  const papeis = [[papel.frente, papel.verso], ...(roteiro.cores ?? [])].map((c) => c.map((x) => new Color(x)));
  const linhas = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ vertexColors: true, side: 2 }));
  linhas.frustumCulled = false;
  const dobra = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: 0xf0521f, depthTest: false, side: 2 }));
  dobra.frustumCulled = false;
  dobra.renderOrder = 10;
  modelo.add(frente, verso, linhas, dobra);

  // Desenhos em cima do modelo, um para cada forma do último quadro.
  const quadroDoDesenho = quadros.findIndex((q) => q.desenhos);
  const desenhos = (quadros[quadroDoDesenho]?.desenhos ?? []).map((d) => {
    const altura = Math.max(...quadros[quadroDoDesenho].faces.map((f) => f.camadas[1])) * FOLGA + 0.0008;
    const forma = new Mesh(formar(d), new MeshBasicMaterial({ color: d.cor, side: 2 }));
    forma.position.z = altura;
    modelo.add(forma);
    return forma;
  });
  cena.add(modelo);

  // Enquadramento de cada quadro: o papel antes e depois, ou o detalhe ampliado.
  let foco: { passo: number; p: P } | null = null;
  const caixas = quadros.map((q): Caixa & { depois?: Caixa } => {
    if (q.foco) foco = { passo: q.passo, p: q.foco };
    if (foco && foco.passo === q.passo) {
      return { centro: new Vector3(foco.p[0], foco.p[1], 0), tamanho: new Vector3(0.34, 0.34, 0) };
    }
    const pontos = [0, 1].flatMap((e) => {
      if (q.malha) return curvar(q.malha, e).pontos;
      const f = posicionar(q, e);
      return q.faces.flatMap((face, i) => face.o.map((p) => f[i](p)));
    });
    // Ao virar ou girar o modelo passa por outras posições, simétricas ao centro.
    if (q.acao === "virar") pontos.push(...pontos.map(([x, y, z]): V => (q.eixo === "vertical" ? [x, -y, z] : [-x, y, z])));
    if (q.acao === "girar") pontos.push(...pontos.flatMap(([x, y, z]): V[] => [[y, x, z], [-y, -x, z]]));
    const caixa = (pontos: V[]): Caixa => {
      const [min, max] = [Math.min, Math.max].map((g) => [0, 1].map((k) => g(...pontos.map((p) => p[k]))));
      return {
        centro: new Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, 0),
        tamanho: new Vector3(max[0] - min[0], max[1] - min[1], 0),
      };
    };
    // Na montagem, a câmera se aproxima quando a peça chega ao lugar dela.
    return { ...caixa(pontos), depois: q.acao === "posicionar" ? caixa(pontos.slice(pontos.length / 2)) : undefined };
  });

  // Um vinco em que o papel está dobrado já tem o contorno escuro. Os dois no
  // mesmo lugar ficariam piscando.
  const vincosLivres = quadros.map((q) =>
    q.contornos.map((contorno) =>
      q.vincos.filter(
        ([k, a, b]) =>
          !contorno.some(([j, c, d]) => {
            if (j !== k) return false;
            const t = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1;
            const u: P = [(d[0] - c[0]) / t, (d[1] - c[1]) / t];
            return [a, b].every((p) => {
              const v: P = [p[0] - c[0], p[1] - c[1]];
              const ao = v[0] * u[0] + v[1] * u[1];
              return Math.abs(v[0] * u[1] - v[1] * u[0]) < 1e-4 && ao > -1e-4 && ao < t + 1e-4;
            });
          })
      )
    )
  );

  let tracejado = -1;
  const [corBorda, corVinco] = [new Color("#20242a"), new Color("#98a0a6")];

  function desenhar(tempo: number) {
    let i = quadros.length - 1;
    while (i > 0 && inicios[i].inicio > tempo) i--;
    const q = quadros[i];
    const p = limitar((tempo - inicios[i].inicio) / duracao(q));
    const e = avanco(q.acao, p);
    const inteiro = q.acao === "virar" || q.acao === "girar";
    const onde = posicionar(q, inteiro ? 0 : e);
    const curva = q.malha && curvar(q.malha, e);

    const triangulos: number[] = [];
    const invertidos: number[] = [];
    const luz: [number[], number[]] = [[], []];
    const tinta: [number[], number[]] = [[], []];
    const pintar = (cor: number, vertices: number) => {
      for (let j = 0; j < vertices; j++) papeis[cor].forEach((c, lado) => tinta[lado].push(c.r, c.g, c.b));
    };
    if (q.malha && curva) {
      for (const [a, b, c] of q.malha.triangulos) {
        pintar(0, 3);
        for (const i of [a, b, c]) {
          triangulos.push(...curva.pontos[i]);
          luz[0].push(...curva.normais[i]);
        }
        for (const i of [a, c, b]) {
          invertidos.push(...curva.pontos[i]);
          luz[1].push(...curva.normais[i].map((v) => -v));
        }
      }
    }
    q.faces.forEach((f, k) => {
      const v = f.o.map(onde[k]);
      for (let j = 2; j < v.length; j++) {
        pintar(f.cor ?? 0, 3);
        triangulos.push(...v[0], ...v[j - 1], ...v[j]);
        invertidos.push(...v[0], ...v[j], ...v[j - 1]);
      }
    });
    trocar(frente.geometry, "position", triangulos);
    trocar(verso.geometry, "position", invertidos);
    trocar(frente.geometry, "color", tinta[0]);
    trocar(verso.geometry, "color", tinta[1]);
    if (curva) {
      // Num modelo com partes curvas e partes planas, as planas entram depois.
      for (let i = luz[0].length; i < triangulos.length; i += 9) {
        const [a, b, c] = [0, 3, 6].map((k) => triangulos.slice(i + k, i + k + 3));
        const [u, v] = [b.map((x, j) => x - a[j]), c.map((x, j) => x - a[j])];
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const l = Math.hypot(...n) || 1;
        for (let k = 0; k < 3; k++) {
          luz[0].push(...n.map((x) => x / l));
          luz[1].push(...n.map((x) => -x / l));
        }
      }
      trocar(frente.geometry, "normal", luz[0]);
      trocar(verso.geometry, "normal", luz[1]);
    } else {
      frente.geometry.computeVertexNormals();
      verso.geometry.computeVertexNormals();
    }

    // A linha some quando a dobra passa da metade: dali em diante há papel em cima.
    dobra.visible = q.linhas.length > 0 && (q.acao === "vincar" || e < 0.5);
    if (tracejado !== i) {
      trocar(dobra.geometry, "position", tracejar(q));
      tracejado = i;
    }

    desenhos.forEach((forma, k) => {
      const parte = (p * 1.4 * desenhos.length - k) / Math.max(1, desenhos.length * 0.4);
      forma.visible = i >= quadroDoDesenho && parte > 0;
    });

    modelo.rotation.set(
      q.acao === "virar" && q.eixo === "vertical" ? e * Math.PI : 0,
      q.acao === "virar" && q.eixo === "horizontal" ? e * Math.PI : 0,
      q.acao === "girar" ? (-e * (q.angulo ?? 0) * Math.PI) / 180 : 0
    );

    const { guinada, inclinacao } = olhar;
    const passagem = suave(limitar(p * 4));
    const agora = caixas[i];
    const antes = caixas[Math.max(0, i - 1)].depois ?? caixas[Math.max(0, i - 1)];
    const centro = antes.centro.clone().lerp(agora.centro, passagem);
    const tamanho = antes.tamanho.clone().lerp(agora.tamanho, passagem);
    if (agora.depois) {
      const chegada = suave(limitar((p - 0.6) / 0.4));
      centro.lerp(agora.depois.centro, chegada);
      tamanho.lerp(agora.depois.tamanho, chegada);
    }
    const aspecto = Math.max(0.2, alvo.clientWidth / Math.max(1, alvo.clientHeight));
    const meiaAltura = Math.max((tamanho.x * 1.15) / aspecto, tamanho.y * 1.15) / 2 + 0.04;
    // Cada linha é uma tira no plano da própria face. Assim o papel que está na
    // frente cobre a linha, mesmo com as camadas quase encostadas.
    const meiaLinha = (LINHA * meiaAltura) / Math.max(1, alvo.clientHeight);
    const pontos: number[] = [];
    const cores: number[] = [];
    const metade = e < 0.5 ? 0 : 1;
    for (const [lista, cor] of [[vincosLivres[i][metade], corVinco], [q.bordas, corBorda], [q.contornos[metade], corBorda]] as const) {
      for (const [k, a, b] of lista) {
        const t = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const n: P = [(-(b[1] - a[1]) / t) * meiaLinha, ((b[0] - a[0]) / t) * meiaLinha];
        const c = [soma(a, n), soma(a, n, -1), soma(b, n, -1), soma(b, n)].map(onde[k]);
        for (const v of [0, 1, 2, 0, 2, 3]) {
          pontos.push(...c[v]);
          cores.push(cor.r, cor.g, cor.b);
        }
      }
    }
    if (q.malha && curva) {
      for (const risco of q.malha.riscos) {
        // Dobrado, o vinco é um contorno escuro. Aberto, só a marca clara.
        const reto = risco.reduce((s, [a, , c]) => s + (c === undefined ? -1 : escalarV(curva.normais[a], curva.normais[c])), 0) / risco.length;
        const cor = reto > 0.95 ? corVinco : corBorda;
        for (const r of risco) {
          for (let l = 0; l < r.length; l += 2) {
            const [a, b, n] = [curva.pontos[r[l]], curva.pontos[r[l + 1]], curva.normais[r[l]]];
            const d = b.map((v, j) => v - a[j]);
            const m = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]];
            const t = meiaLinha / (Math.hypot(...m) || 1);
            const c = [[a, 1], [a, -1], [b, -1], [b, 1]].map(([p, s]) => (p as V).map((v, j) => v + m[j] * t * (s as number)));
            for (const v of [0, 1, 2, 0, 2, 3]) {
              pontos.push(...c[v]);
              cores.push(cor.r, cor.g, cor.b);
            }
          }
        }
      }
    }
    trocar(linhas.geometry, "position", pontos);
    trocar(linhas.geometry, "color", cores);

    const distancia = meiaAltura / Math.tan((14 * Math.PI) / 180) + 0.3;
    camera.aspect = aspecto;
    camera.position.set(
      centro.x + Math.sin(guinada) * Math.cos(inclinacao) * distancia,
      centro.y - Math.sin(inclinacao) * distancia,
      Math.cos(guinada) * Math.cos(inclinacao) * distancia
    );
    camera.lookAt(centro);
    camera.updateProjectionMatrix();
    desenhista.render(cena, camera);
    return i;
  }

  // Onde um instante cai: o passo e quanto dele já passou.
  function achar(tempo: number) {
    const { passo } = inicios.findLast((x) => x.inicio <= tempo) ?? inicios[0];
    return { passo, dentro: tempo - inicios.find((x) => x.passo === passo)!.inicio };
  }

  // O mesmo ponto neste roteiro. Se o passo sumiu, fica no fim do anterior.
  function voltar({ passo, dentro }: { passo: number; dentro: number }) {
    const depois = inicios.find((x) => x.passo > passo)?.inicio ?? total + 0.001;
    const inicio = inicios.find((x) => x.passo === passo)?.inicio;
    return Math.max(0, inicio === undefined ? depois - 0.001 : Math.min(inicio + dentro, depois - 0.001));
  }

  return {
    tela: desenhista.domElement,
    total,
    inicios,
    achar,
    voltar,
    desenhar,
    ajustar(escala = Math.min(2, window.devicePixelRatio)) {
      desenhista.setPixelRatio(escala);
      desenhista.setSize(alvo.clientWidth, alvo.clientHeight, false);
    },
    girar(dx: number, dy: number) {
      olhar.guinada -= dx * 0.008;
      olhar.inclinacao = Math.max(-1.3, Math.min(1.3, olhar.inclinacao + dy * 0.006));
    },
    descartar() {
      for (const o of [frente, verso, linhas, dobra, ...desenhos]) {
        o.geometry.dispose();
        (o.material as MeshBasicMaterial).dispose();
      }
      desenhista.dispose();
      // O navegador limita quantas telas 3D existem ao mesmo tempo.
      desenhista.forceContextLoss();
      desenhista.domElement.remove();
    },
  };
}
