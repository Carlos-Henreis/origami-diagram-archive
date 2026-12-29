import { achatarAba } from "./aba";
import { abrir } from "./abrir";
import { armarBarco } from "./barco";
import { armarCaixa } from "./caixa";
import { arredondar, enrolar, levantar, montarCesta, type Cesta, type Passo } from "./cesta";
import { acompanhar, desdobrar, type Volta } from "./desdobrar";
import { assentarCamadas } from "./assentar";
import { colapsar, reabrir, type Vinco } from "./colapsar";
import { achatar, puxar } from "./compostas";
import { lerAnimacao } from "./leitor";
import { Lugares, contorno, type Lugar } from "./lugares";
import { ErroDobra, dividir, dobrar, fronteira, lugar, numerar, planejar, pregar, trechoNaReta, type Escolha, type Face, type Plano } from "./papel";
import {
  EPS,
  IDENTIDADE,
  aoLongo,
  aplicar,
  area,
  compor,
  cruzamento,
  distancia,
  espelho,
  inversa,
  juntar,
  lado,
  meio,
  menos,
  mesmaMatriz,
  normal,
  perto,
  recortar,
  retaPor,
  sobrepoe,
  soma,
  tamanho,
  unitario,
  type Matriz,
  type P,
  type Reta,
  type Segmento,
} from "./plano";
import { abrirPassagem } from "./passagem";
import { copiar, cortar, encaixar, espelhada, girarPeca, juntar as juntarPecas, planta, posicionar, reunir, travar, virarPeca, type Lugar as LugarDaPeca } from "./pecas";
import { reversa, type Jeito } from "./reversa";
import { dobrarEntre, refazer } from "./moldar";
import { tubo } from "./tubo";
import { ANIMADAS, contador } from "./operacoes";
import { afiar, ate, encherDeAr, lembrar, marcarVincos, paraTela, soprar, type Abrindo, type Bolsa, type Malha } from "./soprar";
import type { Acao, Papel, Passo as PassoDoArquivo, Problema } from "./tipos";

// O roteiro é tudo de que a tela precisa. Ela só desenha: nenhuma conta de
// dobra acontece no navegador.

export type FaceRoteiro = {
  o: P[];
  m: Matriz;
  // Camada e lado (1 frente, -1 verso), antes e depois.
  camadas: [number, number];
  lados: [number, number];
  movimento?: number;
  // Qual das cores do roteiro, contando de 1. Sem ela, são as do papel.
  cor?: number;
};

export type Movimento =
  // Gira em volta da reta. "n" aponta para a parte que se move. A curva diz
  // quanto girou em cada momento, em pares [tempo, parte de meia volta].
  | { tipo: "dobra"; a: P; n: P; z: 1 | -1; curva?: P[] }
  // Papel esticado entre dois movimentos: "u" segue o primeiro e "k" o segundo.
  | { tipo: "entre"; b: P; u: P; k: P; movimentos: [number, number] }
  // Um lugar no espaço para cada momento: três linhas de [x, y, z, deslocamento].
  | { tipo: "chaves"; chaves: number[][] }
  // Parte de trás de uma prega: recua sem girar.
  | { tipo: "recuo"; n: P; largura: number };

export type Quadro = {
  // Quando a contagem recomeça em cada parte, a segunda vai de 101 em diante, a
  // terceira de 201, e assim por diante. Na tela só aparecem os dois últimos números.
  passo: number;
  // O nome da parte, num modelo de peças diferentes.
  parte?: string;
  texto?: string;
  acao: "vincar" | "dobrar" | "prega" | "virar" | "girar" | "ampliar" | "puxar" | "achatar" | "colapsar" | "reversa" | "afundar" | "cortar" | "juntar" | "copiar" | "reunir" | "posicionar" | "encaixar" | "virarPeca" | "girarPeca" | "inflar" | "marcar" | "desdobrar" | "abrir" | "armar_barco" | "armar_caixa" | "levantar" | "arredondar" | "enrolar" | "tubo" | "desenhar";
  tipo?: Plano["tipo"];
  eixo?: "horizontal" | "vertical";
  angulo?: number;
  foco?: P;
  noOlho: boolean;
  // As abas da frente levantam, e o papel de trás passa por baixo delas.
  porBaixo?: boolean;
  // Um vinco que só dobra um pouco e volta: nada muda de camada nem de lado.
  parcial?: boolean;
  // O papel estica um pouco no caminho, mas termina no lugar certo.
  aproximado?: boolean;
  faces: FaceRoteiro[];
  movimentos: Movimento[];
  // Bordas e vincos já feitos, por face, na folha aberta.
  bordas: [number, P, P][];
  vincos: [number, P, P][];
  // Beiradas em que o papel está dobrado, no começo e no fim do movimento.
  contornos: [[number, P, P][], [number, P, P][]];
  // Faces vizinhas que estão retas uma com a outra, no começo e no fim. Só
  // "assentar" usa, e a tela não recebe.
  planas?: [[number, number][], [number, number][]];
  // Onde o papel curva: a face, a vizinha e a beirada em que elas se emendam.
  emendas?: [number, number, P, P][];
  // A linha que está sendo dobrada, no lugar em que está.
  linhas: Segmento[];
  // Passo repetido: a tela pode ir mais rápido.
  repetido?: boolean;
  // Várias dobras voltando em seguida: quanto do tempo normal cada uma leva.
  ritmo?: number;
  // O modelo termina armado, e cada parede já conta as camadas dela, para fora.
  armado?: boolean;
  // O modelo já começa este quadro em pé.
  erguido?: boolean;
  // Depois de inflar o papel é curvo, e a tela desenha esta malha no lugar das faces.
  malha?: Malha;
  desenhos?: Desenho[];
};

// Formas desenhadas em cima do modelo pronto.
export type Desenho = { cor: string } & (
  | { tipo: "circulo"; centro: P; raio: number }
  | { tipo: "poligono"; pontos: P[] }
  | { tipo: "curva"; pontos: [P, P, P]; espessura: number }
);

export type Roteiro = {
  papel: Papel;
  // Frente e verso dos outros papéis, quando cada peça tem a sua cor.
  cores?: [string, string][];
  fundo?: string;
  quadros: Quadro[];
  // Primeiro passo que o motor ainda não sabe animar.
  paraEm?: number;
};

type Mapa = Record<string, unknown>;

const trocarLado = (nome: string) => nome.replace(/_(esq|dir)$/, (_, l) => (l === "esq" ? "_dir" : "_esq"));

const assentar = ({ o, m, camada, abas, peca, pregas, moldada }: Face): Face => ({ o, m, camada, abas, peca, pregas, ...(moldada && { moldada }) });
const VIRAR: Record<string, Matriz> = {
  horizontal: [-1, 0, 0, 1, 0, 0],
  vertical: [1, 0, 0, -1, 0, 0],
};
const ESPELHO = VIRAR.horizontal;

type Dobra = { reta: Reta; sentido: 1 | -1; entre?: P; quina?: Escolha["quina"] };

// Uma peça já dobrada: as faces, os riscos na folha dela e a cor do papel.
type Pronta = { faces: Face[]; bordas: Segmento[]; vincos: Segmento[]; cor: number };

class Montador {
  quadros: Quadro[] = [];
  private faces: Face[];
  private bordas: Segmento[];
  private vincos: Segmento[] = [];
  private lugares: Lugares;
  private passo = 0;
  private texto?: string;
  private repetindo = false;
  // A peça da operação atual, quando a folha já foi cortada.
  private peca?: string;
  private juntas = false;
  private feitos = new Map<number, Acao[]>();
  // O modelo cheio de ar. Daí em diante não há mais faces planas para dobrar.
  private bolsa?: Bolsa;
  // De onde veio a bolsa, para não refazer a conta sem precisar.
  private receita = "";
  // As dobras que "desdobrar" ainda pode voltar.
  private voltas: Volta[] = [];
  private aberto = false;
  // A cesta que está sendo montada, depois da primeira parede em pé.
  private cesta?: Cesta;

  // A parte do modelo e a cor de cada peça, num modelo de peças diferentes.
  parte?: string;
  private cor = 0;
  private prontas = new Map<string, Pronta>();
  private mesa = new Map<string, LugarDaPeca>();
  private alvos = new Map<string, P>();

  constructor(papel: Papel, cor = 0) {
    this.cor = cor;
    const c = contorno(papel);
    this.faces = [{ o: c, m: IDENTIDADE, camada: 0, abas: [] }];
    this.bordas = c.map((p, i): Segmento => [p, c[(i + 1) % c.length]]);
    this.lugares = new Lugares(papel);
  }

  rodar(passo: number, texto: string | undefined, acao: Acao) {
    this.passo = passo;
    this.texto = texto;
    if (this.quadros.at(-1)?.desenhos && acao.operacao !== "desenhar") {
      throw new ErroDobra('depois de "desenhar" não dá para dobrar mais nada');
    }
    this.feitos.set(passo, [...(this.feitos.get(passo) ?? []), acao]);
    this.fazer(acao);
  }

  private get aqui() {
    return this.peca ? this.faces.filter((f) => f.peca === this.peca) : this.faces;
  }

  private fazer({ operacao, campos }: Acao) {
    const mapa = (typeof campos === "object" && campos !== null ? campos : {}) as Mapa;
    this.peca = mapa.peca === undefined ? undefined : String(mapa.peca);
    if (this.bolsa) return this.depoisDeInflar(operacao, campos, mapa);
    if (operacao === "levantar" || operacao === "arredondar" || operacao === "enrolar") return this.armarCesta(operacao, mapa);
    if (this.aberto) throw new ErroDobra('o modelo está aberto, em pé, e não dá para dobrar mais nada');
    if (operacao === "desdobrar") return this.desdobrar(campos);
    if (operacao === "abrir") return this.abrir(mapa);
    if (operacao === "armar_barco") return this.armarBarco(mapa);
    if (operacao === "armar_caixa") return this.armarCaixa(mapa);
    if (operacao === "tubo") return this.tubo(mapa);
    if (["prega", "puxar", "achatar", "colapsar", "reversa", "afundar", "cortar", "juntar", "posicionar", "encaixar"].includes(operacao) || (this.peca && operacao !== "vincar")) {
      this.voltas.push({ nomes: [], operacao, antes: [], z: 1 });
    }
    if (operacao === "marcar") throw new ErroDobra('"marcar" só funciona depois de "inflar"');
    const cortada = this.faces.some((f) => f.peca);
    if (cortada && !this.peca && !["virar", "girar", "ampliar", "desenhar", "repetir"].includes(operacao)) {
      throw new ErroDobra('a folha foi cortada. Diga em qual peça mexer, em "peca"');
    }
    if (cortada && !this.peca && !this.juntas && ["virar", "girar"].includes(operacao)) {
      throw new ErroDobra(`as peças ainda estão separadas. Diga qual ${operacao}, em "peca"`);
    }
    if (operacao === "cortar") return this.cortar(mapa);
    if (operacao === "juntar") return this.juntar(mapa);
    if (operacao === "encaixar") return this.encaixar(mapa);
    if (operacao === "posicionar") return this.posicionar(mapa);
    if (operacao === "virar" && this.peca) {
      const r = virarPeca(this.faces, this.peca, mapa.eixo === "vertical" ? "vertical" : "horizontal");
      this.quadro("virarPeca", r.faces, { movimentos: r.movimentos });
      return this.parar(r.faces);
    }
    if (operacao === "girar" && this.peca) {
      const r = girarPeca(this.faces, this.peca, Number(mapa.angulo));
      this.quadro("girarPeca", r.faces, { movimentos: r.movimentos, angulo: Number(mapa.angulo) });
      return this.parar(r.faces);
    }
    if (operacao === "dobrar" && (mapa.entre || mapa.refaz)) return this.dobraParcial(mapa);
    if (operacao === "vincar" || operacao === "dobrar") this.dobra(operacao, mapa);
    if (operacao === "prega") this.prega(mapa);
    if (operacao === "virar") this.virar(campos === "vertical" ? "vertical" : "horizontal");
    if (operacao === "girar") this.girar(Number(mapa.angulo));
    if (operacao === "puxar") this.puxar(mapa);
    if (operacao === "achatar") this.achatar(mapa);
    if (operacao === "colapsar") this.colapsar(mapa);
    if (operacao === "reversa" || operacao === "afundar") this.reversa(operacao, mapa);
    if (operacao === "repetir") this.repetir(mapa);
    if (operacao === "inflar") this.inflar(mapa);
    if (operacao === "desenhar") this.desenhar(campos as Mapa[]);
    if (operacao === "ampliar") {
      const l = this.lugares.achar(campos, this.faces);
      this.quadro("ampliar", this.faces, { foco: "ponto" in l ? l.ponto : meio(...l.linha) });
    }
  }

  // Registra um quadro. Cada face sabe onde estava e onde termina.
  private quadro(acao: Quadro["acao"], faces: Face[], extra: Partial<Quadro> = {}) {
    const desenhar = (quais: "bordas" | "vincos") =>
      faces.flatMap((f, i) =>
        (this.prontas.get(f.peca ?? "") ?? { bordas: this.bordas, vincos: this.vincos })[quais].flatMap((s): [number, P, P][] => {
          const r = recortar(f.o, s);
          return r ? [[i, r[0], r[1]]] : [];
        })
      );
    const contornos: Quadro["contornos"] = [[], []];
    const planas: NonNullable<Quadro["planas"]> = [[], []];
    faces.forEach((a, i) => {
      for (let j = i + 1; j < faces.length; j++) {
        const b = faces[j];
        const dobrada = (m: Matriz, n: Matriz) => !mesmaMatriz(m, n) && !(a.moldada && b.moldada && lado(m) === lado(n));
        const dobradas = [dobrada(a.inicio?.m ?? a.m, b.inicio?.m ?? b.m), dobrada(a.m, b.m)];
        const s = fronteira(a, b);
        if (!s) continue;
        dobradas.forEach((d, k) => {
          if (d) contornos[k].push([i, ...s], [j, ...s]);
          else planas[k].push([i, j]);
        });
      }
    });
    this.quadros.push({
      passo: this.passo,
      parte: this.parte,
      texto: this.texto,
      acao,
      noOlho: false,
      movimentos: [],
      linhas: [],
      repetido: this.repetindo || undefined,
      ...extra,
      faces: faces.map((f) => {
        const inicio = f.inicio ?? { m: f.m, camada: f.camada };
        return {
          o: f.o,
          m: inicio.m,
          camadas: [inicio.camada, f.camada],
          lados: [lado(inicio.m), lado(extra.parcial ? inicio.m : f.m)],
          movimento: f.movimento,
          cor: (this.prontas.get(f.peca ?? "")?.cor ?? this.cor) || undefined,
        };
      }),
      bordas: desenhar("bordas"),
      vincos: desenhar("vincos"),
      contornos: extra.parcial ? [contornos[0], contornos[0]] : contornos,
      planas,
    });
  }

  private parar(faces: Face[]) {
    this.faces = faces.map(assentar);
  }

  // ---------- onde dobrar ----------

  // A parte que se move leva "levar" até "ate"?
  private leva(de: Segmento, para: Segmento, { reta, sentido }: Dobra) {
    const m = espelho(reta);
    const alvo = retaPor(...para);
    const [t0, t1] = de.map((p) => distancia(reta, p) * sentido);
    if (t0 < EPS && t1 < EPS) return false;
    // Corta o pedaço de "levar" que está do lado que se move.
    const corte = (p: P, a: number, q: P, b: number) => (a < 0 ? soma(p, menos(q, p), a / (a - b)) : p);
    const [a, b] = [corte(de[0], t0, de[1], t1), corte(de[1], t1, de[0], t0)].map((p) => aplicar(m, p));
    if (Math.abs(distancia(alvo, a)) > EPS * 100 || Math.abs(distancia(alvo, b)) > EPS * 100) return false;
    const [s0, s1] = [aoLongo(alvo, a), aoLongo(alvo, b)].sort((x, y) => x - y);
    return Math.min(s1, tamanho(menos(para[1], para[0]))) - Math.max(s0, 0) > EPS * 100;
  }

  private levar(de: Lugar, para: Lugar, mover: P | null): Dobra {
    if ("ponto" in de && "ponto" in para) {
      if (perto(de.ponto, para.ponto)) throw new ErroDobra('"levar" e "ate" estão no mesmo lugar');
      const d = unitario(menos(para.ponto, de.ponto));
      return this.orientar({ p: meio(de.ponto, para.ponto), d: normal(d) }, mover ?? de.ponto);
    }
    if (!("linha" in de) || !("linha" in para)) {
      throw new ErroDobra('leve ponto até ponto, ou linha até linha');
    }
    const [a, b] = [retaPor(...de.linha), retaPor(...para.linha)];
    const p = cruzamento(a, b);
    let retas: Reta[];
    if (p) retas = [soma(a.d, b.d), menos(a.d, b.d)].map((d) => ({ p, d: unitario(d) }));
    else {
      const folga = distancia(a, b.p);
      if (Math.abs(folga) < EPS * 10) throw new ErroDobra('"levar" e "ate" já estão na mesma linha');
      retas = [{ p: soma(a.p, normal(a.d), folga / 2), d: a.d }];
    }
    const opcoes = retas.flatMap((reta) =>
      ([1, -1] as const)
        .map((sentido): Dobra => ({ reta, sentido }))
        .filter((d) => this.passa(d.reta) && this.leva(de.linha, para.linha, d))
        .filter((d) => !mover || distancia(d.reta, mover) * d.sentido > EPS * 10)
    );
    if (!opcoes.length) throw new ErroDobra('não há dobra que leve "levar" até "ate" dentro do papel');
    if (opcoes.length > 1) {
      throw new ErroDobra('há mais de uma dobra possível. Diga qual parte se move, em "mover"');
    }
    return opcoes[0];
  }

  private passa(reta: Reta) {
    return this.aqui.some((f) => {
      const d = lugar(f).map((p) => distancia(reta, p));
      return Math.max(...d) > EPS * 10 && Math.min(...d) < -EPS * 10;
    });
  }

  private orientar(reta: Reta, mover: P | null): Dobra {
    if (mover) {
      const d = distancia(reta, mover);
      if (Math.abs(d) < EPS * 10) throw new ErroDobra('"mover" está em cima da linha da dobra');
      return { reta, sentido: d > 0 ? 1 : -1 };
    }
    // Sem "mover", quem se move é a parte menor.
    let saldo = 0;
    for (const f of this.aqui) {
      const p = lugar(f);
      const d = p.map((q) => distancia(reta, q));
      const c = d.reduce((s, x) => s + x, 0) / d.length;
      saldo += Math.abs(area(p)) * c;
    }
    return { reta, sentido: saldo > EPS ? -1 : 1 };
  }

  private linhaDescrita(valor: unknown): Reta {
    if (typeof valor !== "object" || valor === null) return retaPor(...this.lugares.linha(valor, this.aqui));
    const m = valor as Mapa;
    if (m.paralela !== undefined) {
      const { d } = retaPor(...this.lugares.linha(m.paralela, this.aqui));
      return { p: this.lugares.ponto(m.por, this.aqui), d };
    }
    if (m.angulo !== undefined && m.em === undefined) {
      const t = (Number(m.angulo) * Math.PI) / 180;
      return { p: this.lugares.ponto(m.por, this.aqui), d: [Math.cos(t), Math.sin(t)] };
    }
    if (m.em !== undefined) {
      const linha = this.lugares.linha(m.em, this.aqui);
      const t = (Number(m.angulo) * Math.PI) / 180;
      return { p: this.lugares.pontoEm(linha, m.a), d: [Math.cos(t), Math.sin(t)] };
    }
    const [a, b] = (m.por as unknown[]).map((p) => this.lugares.ponto(p, this.aqui));
    if (perto(a, b)) throw new ErroDobra("os dois pontos da linha estão no mesmo lugar");
    return retaPor(a, b);
  }

  // Canto dobrado no olho: anda uma porcentagem em cada lado do canto.
  private cantoNoOlho(canto: P, valor: unknown, camadas: unknown): Dobra {
    const direcoes: P[] = [];
    let daqui = this.aqui.filter((f) => lugar(f).some((q) => perto(q, canto)));
    if (typeof camadas === "number") {
      // As camadas de trás podem não ter quina neste ponto.
      const ordem = [...new Set(daqui.map((f) => f.camada))].sort((a, b) => b - a).slice(0, camadas);
      daqui = daqui.filter((f) => ordem.includes(f.camada));
    }
    for (const f of daqui) {
      const p = lugar(f);
      p.forEach((q, i) => {
        if (!perto(q, canto)) return;
        for (const v of [p[(i + 1) % p.length], p[(i + p.length - 1) % p.length]]) direcoes.push(unitario(menos(v, q)));
      });
    }
    // Os lados do canto são as duas direções mais abertas entre si.
    let lados: [P, P] | null = null;
    let menor = 1;
    for (const a of direcoes) {
      for (const b of direcoes) {
        const c = a[0] * b[0] + a[1] * b[1];
        if (c < menor - EPS) [lados, menor] = [[a, b], c];
      }
    }
    if (!lados || menor < -1 + EPS) throw new ErroDobra('"canto" precisa ser uma quina do modelo');
    // A primeira porcentagem vale para o lado mais deitado.
    lados.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]));
    const t = (Array.isArray(valor) ? valor : [valor, valor]).map((x) => parseFloat(String(x)) / 100);
    const pontas = [soma(canto, lados[0], t[0]), soma(canto, lados[1], t[1])];
    const reta = retaPor(pontas[0], pontas[1]);
    // Fora do canto a reta não vale: ela pode passar por outras partes do modelo.
    return { ...this.orientar(reta, canto), entre: [0, tamanho(menos(pontas[1], pontas[0]))], quina: [canto, pontas[0], pontas[1]] };
  }

  private onde(campos: Mapa): Dobra {
    const mover = campos.mover === undefined ? null : this.lugares.ponto(campos.mover, this.aqui);
    if (campos.canto !== undefined) return this.cantoNoOlho(this.lugares.ponto(campos.canto, this.aqui), campos.tamanho, campos.camadas);
    if (campos.linha !== undefined) return this.orientar(this.linhaDescrita(campos.linha), mover);
    if (campos.por !== undefined) return this.levarPassandoPor(campos, mover);
    return this.levar(this.lugares.achar(campos.levar, this.aqui), this.lugares.achar(campos.ate, this.aqui), mover);
  }

  // A dobra passa por um ponto e leva outro até uma linha. O ponto anda num
  // círculo em volta do primeiro, e pode encontrar a linha em dois lugares.
  private levarPassandoPor(campos: Mapa, mover: P | null): Dobra {
    const eixo = this.lugares.ponto(campos.por, this.aqui);
    const de = this.lugares.ponto(campos.levar, this.aqui);
    const linha = this.lugares.linha(campos.ate, this.aqui);
    const alvo = retaPor(...linha);
    const raio = tamanho(menos(de, eixo));
    const h = distancia(alvo, eixo);
    if (raio < EPS * 10) throw new ErroDobra('"levar" e "por" estão no mesmo lugar');
    const meia = Math.sqrt(Math.max(0, raio * raio - h * h));
    const pe = aoLongo(alvo, eixo);
    const fim = aoLongo(alvo, linha[1]);
    const chegadas = [pe - meia, pe + meia].filter((t) => Math.abs(h) <= raio + EPS && t > -EPS * 100 && t < fim + EPS * 100).map((t) => soma(alvo.p, alvo.d, t));
    const longe = chegadas.filter((p) => !perto(p, de));
    if (!longe.length) throw new ErroDobra('girando em volta de "por", o ponto de "levar" não chega na linha de "ate"');
    // Entre os dois, o que pede a dobra menor.
    const ate = longe.reduce((a, b) => (tamanho(menos(b, de)) < tamanho(menos(a, de)) ? b : a));
    return this.orientar({ p: eixo, d: normal(unitario(menos(ate, de))) }, mover ?? de);
  }

  // Deixa só o trecho do vinco entre as duas referências.
  private limites(reta: Reta, trecho: unknown[]): P {
    // Em porcentagem, conta do comprimento da reta de uma beirada do modelo à outra.
    const inteira = (): Segmento => {
      const t = this.aqui.flatMap((f) => dividir(f, reta)).flatMap((f) => (f && trechoNaReta(f, reta)) || []);
      if (!t.length) throw new ErroDobra("a dobra não passa pelo papel");
      return [soma(reta.p, reta.d, Math.min(...t)), soma(reta.p, reta.d, Math.max(...t))];
    };
    const t = trecho.map((v) => {
      if (/^\d+(\.\d+)?%$/.test(String(v))) return aoLongo(reta, this.lugares.pontoEm(inteira(), v));
      const l = this.lugares.achar(v, this.aqui);
      const p = "ponto" in l ? l.ponto : cruzamento(reta, retaPor(...l.linha));
      if (!p) throw new ErroDobra(`em "trecho", "${v}" não cruza a dobra`);
      return aoLongo(reta, p);
    });
    return [Math.min(...t), Math.max(...t)];
  }

  private aparar(plano: Plano, trecho: unknown[]) {
    const [a, b] = this.limites(plano.reta, trecho);
    const partes = plano.vinco.flatMap((s, i): { vinco: Segmento; naFolha: Segmento }[] => {
      const [s0, s1] = s.map((p) => aoLongo(plano.reta, p));
      const [k0, k1] = [Math.max(a, s0), Math.min(b, s1)].map((x) => (x - s0) / (s1 - s0));
      if (k1 - k0 < EPS * 10) return [];
      const [p, q] = plano.vincoNaFolha[i];
      return [{
        vinco: [soma(s[0], menos(s[1], s[0]), k0), soma(s[0], menos(s[1], s[0]), k1)],
        naFolha: [soma(p, menos(q, p), k0), soma(p, menos(q, p), k1)],
      }];
    });
    if (!partes.length) throw new ErroDobra('o "trecho" ficou vazio');
    plano.vinco = partes.map((x) => x.vinco);
    plano.vincoNaFolha = partes.map((x) => x.naFolha);
  }

  // ---------- operações ----------

  private dobra(operacao: "vincar" | "dobrar", campos: Mapa) {
    const tipo = campos.tipo === "montanha" ? "montanha" : "vale";
    const destino = String(campos.destino ?? "").match(/(\d+) e (\d+)/);
    const deTras = String(campos.camadas ?? "").match(/^(\d+) de tras$/);
    const escolha: Escolha = {
      camadas: deTras ? Number(deTras[1]) : (campos.camadas as Escolha["camadas"]),
      deTras: deTras ? true : undefined,
      aba: campos.aba as string | undefined,
      ponta: campos.camadas === "ponta" ? this.lugares.pontoNaFolha(campos.mover) : undefined,
      peca: this.peca,
      destino: destino ? [Number(destino[1]), Number(destino[2])] : undefined,
      volta: campos.quanto === undefined ? undefined : true,
    };
    const quanto = campos.quanto === undefined ? undefined : parseFloat(String(campos.quanto)) / 100;
    const nome = this.repetindo ? undefined : (campos.nome as string | undefined);
    const uma = this.onde(campos);
    // Com "trecho", o papel que cruza a mesma reta mais adiante fica parado.
    const trecho = campos.trecho && (operacao === "dobrar" || campos.espelhar !== "sim") ? this.limites(uma.reta, campos.trecho as unknown[]) : undefined;
    escolha.entre = uma.entre ?? trecho;
    const lados: { dobra: Dobra; nome?: string }[] = [{ dobra: uma, nome }];
    if (campos.espelhar === "sim") {
      const reta: Reta = { p: aplicar(ESPELHO, uma.reta.p), d: [-uma.reta.d[0], uma.reta.d[1]] };
      lados.push({
        dobra: { reta, sentido: -uma.sentido as 1 | -1, entre: uma.entre, quina: uma.quina?.map((p) => aplicar(ESPELHO, p)) as Escolha["quina"] },
        nome: nome && trocarLado(nome),
      });
    }

    const antes = this.faces;
    let atuais = antes;
    const novos: Segmento[] = [];
    let espera: { faces: Face[]; planos: Plano[] } | null = null;
    const gravar = () => {
      if (!espera) return;
      const movimentos = espera.planos.map(({ reta, sentido }): Movimento => ({
        tipo: "dobra",
        a: reta.p,
        n: soma([0, 0], normal(reta.d), sentido),
        z: tipo === "vale" ? 1 : -1,
        curva: quanto === undefined ? undefined : [[0, 0], [1, quanto]],
      }));
      const passagem = deTras && operacao === "dobrar" && tipo === "vale" ? abrirPassagem(espera.faces, movimentos) : null;
      this.quadro(operacao, passagem?.faces ?? espera.faces, {
        tipo,
        noOlho: campos.tamanho !== undefined,
        porBaixo: passagem ? true : undefined,
        parcial: escolha.volta,
        movimentos: passagem?.movimentos ?? movimentos,
        linhas: espera.planos.flatMap((p) => juntar(p.vinco)),
      });
      espera = null;
    };

    const trechos: Segmento[][] = [];
    let vincoDoPrimeiro: Segmento[] = [];
    for (const [qual, { dobra }] of lados.entries()) {
      escolha.quina = dobra.quina;
      // Do outro lado, a aba com nome também é a do outro lado.
      if (qual === 1 && escolha.aba) escolha.aba = trocarLado(escolha.aba);
      // Com a folha cortada, o outro lado é a peça espelhada.
      if (qual === 1 && this.peca) {
        escolha.peca = espelhada(antes, this.peca);
        if (!escolha.peca) throw new ErroDobra(`não há uma peça espelhada para a "${this.peca}"`);
      }
      const conferido = planejar(operacao === "vincar" ? antes : atuais, dobra.reta, dobra.sentido, tipo, escolha);
      let plano = conferido;
      let anterior: { faces: Face[]; planos: Plano[] } | null = espera;
      if (anterior) {
        // Os dois lados só se movem juntos se um não passa pelo outro.
        const juntos: Plano | null = (() => {
          try {
            return planejar(anterior.faces, dobra.reta, dobra.sentido, tipo, escolha);
          } catch {
            return null;
          }
        })();
        const ocupado = anterior.faces.filter((f) => f.movimento !== undefined).map(lugar);
        const passagem = conferido.movem.flatMap((f) => {
          const p = lugar(f);
          const m = espelho(dobra.reta);
          return [p, p.map((q) => aplicar(m, q))];
        });
        if (juntos && !passagem.some((x) => ocupado.some((y) => sobrepoe(x, y)))) plano = juntos;
        else {
          gravar();
          anterior = null;
        }
      }
      if (!anterior) atuais = (operacao === "vincar" ? antes : atuais).map(assentar);
      if (!anterior && operacao === "dobrar") plano = planejar(atuais, dobra.reta, dobra.sentido, tipo, escolha);
      const i = lados.findIndex((l) => l.dobra === dobra);
      if (campos.trecho && operacao === "vincar") {
        if (i === 0) this.aparar(plano, campos.trecho as unknown[]);
        else {
          // O outro lado tem o mesmo trecho, espelhado.
          plano.vincoNaFolha = this.espelhar(trechos[0]);
          plano.vinco = vincoDoPrimeiro.map((s) => s.map((p) => aplicar(ESPELHO, p)) as Segmento);
        }
      }
      if (i === 0) vincoDoPrimeiro = plano.vinco;
      const planos: Plano[] = [...(anterior?.planos ?? []), plano];
      atuais = dobrar(plano, escolha, planos.length - 1);
      espera = { faces: atuais, planos };
      trechos.push(plano.vincoNaFolha);
      novos.push(...plano.vincoNaFolha);
      const batismo = lados[i].nome;
      if (batismo) {
        const daPeca = (operacao === "vincar" ? antes : atuais).filter((f) => !escolha.peca || f.peca === escolha.peca);
        this.lugares.batizar(batismo, trechos[i], daPeca, operacao === "vincar" ? [] : plano.movem);
        if (operacao === "dobrar") {
          atuais = atuais.map((f) => (f.movimento === planos.length - 1 ? { ...f, abas: [...f.abas, batismo] } : f));
          espera = { faces: atuais, planos };
        }
      }
    }
    gravar();
    this.vincos.push(...novos);
    if (operacao === "dobrar") {
      this.voltas.push({ nomes: lados.flatMap((l) => l.nome ?? []), operacao, antes, z: tipo === "vale" ? 1 : -1 });
      this.parar(atuais);
    }
  }

  // Abre as dobras em cima de algumas linhas da folha. O resto continua dobrado.
  private reabrir(linhas: unknown[]) {
    const r = reabrir(this.faces, linhas.flatMap((l) => this.lugares.trechos(String(l))));
    this.quadro("desdobrar", r.faces, { movimentos: r.movimentos, aproximado: !r.exato || undefined });
    this.voltas.push({ nomes: [], operacao: "desdobrar", antes: [], z: 1 });
    this.parar(r.faces);
  }

  // Volta dobras, da última para a primeira. Os vincos continuam marcados.
  private desdobrar(campos: unknown) {
    if (typeof campos === "object" && campos !== null && !Array.isArray(campos)) return this.reabrir((campos as Mapa).linhas as unknown[]);
    const nomes = campos === "todas" ? null : new Set((campos as unknown[]).map(String));
    for (const n of nomes ?? []) if (!this.faces.some((f) => f.abas.includes(n))) throw new ErroDobra(`não há uma dobra "${n}" para desdobrar`);
    const quantas = nomes ? this.voltas.filter((v) => v.nomes.some((n) => nomes.has(n))).length : this.voltas.length;
    if (!quantas) throw new ErroDobra("não há nada para desdobrar");
    for (let i = 0; i < quantas; i++) {
      const volta = this.voltas.at(-1)!;
      if (!volta.antes.length) throw new ErroDobra(`"desdobrar" só volta o que foi feito com "dobrar", e antes disso há um "${volta.operacao}"`);
      if (nomes && !volta.nomes.some((n) => nomes.has(n))) {
        throw new ErroDobra(`desdobre primeiro ${volta.nomes.length ? `"${volta.nomes.join('" e "')}"` : "a última dobra, que está sem nome"}, que foi feita depois`);
      }
      const r = desdobrar(this.faces, volta);
      this.quadro("desdobrar", r.faces, { movimentos: r.movimentos, ritmo: quantas > 3 ? Math.max(0.3, 3 / quantas) : undefined });
      this.voltas.pop();
      this.parar(volta.antes);
    }
  }

  private abrir(campos: Mapa) {
    const quanto = Math.min(1, campos.quanto === undefined ? 0.5 : parseFloat(String(campos.quanto)) / 100);
    const eixo = this.linhaDescrita(campos.eixo);
    const r = abrir(this.faces, eixo, String(campos.atras), quanto);
    if (quanto < 1) return this.emPe("abrir", r);
    // Fechou de novo, no outro sentido: dá para continuar dobrando.
    this.quadro("abrir", r.faces, { movimentos: r.movimentos });
    this.vincos.push(...r.vinco.map(([, a, b]): Segmento => [a, b]));
    this.voltas.push({ nomes: [], operacao: "abrir", antes: [], z: 1 });
    this.parar(r.faces);
  }

  // Uma dobra que para no meio do papel, ou uma dobra antiga refeita na diagonal.
  private dobraParcial(campos: Mapa) {
    const tipo = campos.tipo === "montanha" ? "montanha" : "vale";
    const pronto = (r: { faces: Face[]; movimentos: Movimento[] }, linhas: Segmento[]) => {
      this.voltas.push({ nomes: [], operacao: "dobrar", antes: [], z: 1 });
      this.quadro("dobrar", r.faces, { movimentos: r.movimentos, aproximado: true, tipo, linhas });
      this.parar(r.faces);
    };
    if (campos.refaz !== undefined) {
      const lombada = retaPor(...this.lugares.linha(campos.refaz, this.aqui));
      const { reta, sentido } = this.orientar({ p: this.lugares.ponto(campos.de, this.aqui), d: normal(lombada.d) }, this.lugares.ponto(campos.mover, this.aqui));
      const plano = planejar(this.faces, reta, sentido, tipo, { camadas: "ponta", ponta: this.lugares.pontoNaFolha(campos.mover), solta: true });
      const r = refazer(plano);
      return pronto(r, [r.linha]);
    }
    const { reta, sentido } = this.onde(campos);
    const [a, b] = this.limites(reta, campos.entre as unknown[]);
    pronto(dobrarEntre(this.faces, reta, sentido, [Math.min(a, b), Math.max(a, b)], tipo), [[soma(reta.p, reta.d, a), soma(reta.p, reta.d, b)]]);
  }

  private tubo(campos: Mapa) {
    const quanto = campos.quanto === undefined ? 1 : Math.min(1, parseFloat(String(campos.quanto)) / 100);
    const r = tubo(this.faces, String(campos.aba), quanto);
    this.quadro("tubo", r.faces, { movimentos: r.movimentos, emendas: r.emendas, parcial: true });
    this.aberto = true;
  }

  private armarBarco(campos: Mapa) {
    this.emPe("armar_barco", armarBarco(this.faces, campos.quanto === undefined ? 0.8 : parseFloat(String(campos.quanto)) / 100));
  }

  private armarCaixa(campos: Mapa) {
    const pontas = campos.pontas === undefined ? 0.9 : parseFloat(String(campos.pontas)) / 100;
    this.emPe("armar_caixa", armarCaixa(this.faces, pontas), { aproximado: true, armado: true });
  }

  // A cesta sobe em várias etapas, e cada uma começa de onde a outra parou.
  private armarCesta(operacao: "levantar" | "arredondar" | "enrolar", campos: Mapa) {
    if (this.aberto && !this.cesta) throw new ErroDobra('o modelo está aberto, em pé, e não dá para dobrar mais nada');
    const nome = String(campos.linha);
    const comeca = !this.cesta;
    if (!this.cesta && operacao !== "levantar") throw new ErroDobra(`antes de "${operacao}", levante as duas paredes com "levantar"`);
    if (comeca && campos.barra === undefined) throw new ErroDobra('na primeira parede, diga em "barra" o vinco em que a beirada das pontas dobra');
    if (!comeca && campos.barra !== undefined) throw new ErroDobra('"barra" vai só na primeira parede: ela já dobrou');
    const cesta = this.cesta ?? montarCesta(this.faces, this.lugares.trechos(nome), nome, this.lugares.trechos(String(campos.barra)), juntar(this.vincos));
    let r: Passo & { malha?: Malha };
    if (operacao === "levantar") r = levantar(cesta, this.lugares.trechos(nome), nome);
    else if (operacao === "enrolar") r = enrolar(cesta, this.lugares.trechos(nome), nome);
    else r = arredondar(cesta, campos.quanto === undefined ? 1 : Math.min(1, parseFloat(String(campos.quanto)) / 100));
    this.quadro(operacao, r.faces, {
      movimentos: r.movimentos,
      parcial: true,
      armado: true,
      erguido: !comeca || undefined,
      aproximado: comeca || r.malha ? true : undefined,
      malha: r.malha,
    });
    this.quadros.at(-1)!.contornos = r.contornos;
    this.cesta = cesta;
    this.aberto = true;
  }

  // O modelo termina aberto, fora do plano. As camadas continuam as mesmas.
  private emPe(acao: "abrir" | "armar_barco" | "armar_caixa", r: { faces: Face[]; movimentos: Movimento[]; vinco: [number, P, P][] }, extra: Partial<Quadro> = {}) {
    this.quadro(acao, r.faces, { movimentos: r.movimentos, parcial: true, ...extra });
    const ultimo = this.quadros.at(-1)!;
    ultimo.contornos = [ultimo.contornos[0], [...ultimo.contornos[0], ...r.vinco]];
    this.aberto = true;
  }

  // Espelha um vinco pelo eixo em pé, como quem olha vê o modelo.
  private espelhar(naFolha: Segmento[]): Segmento[] {
    return naFolha.flatMap((s): Segmento[] => {
      const dono = this.faces.find((f) => recortar(f.o, s));
      if (!dono) return [];
      const alvo = s.map((p) => aplicar(ESPELHO, aplicar(dono.m, p))) as Segmento;
      for (const f of [...this.faces].sort((a, b) => b.camada - a.camada)) {
        const r = recortar(lugar(f), alvo);
        if (!r) continue;
        const [a, b] = lugar(f);
        const reta = retaPor(a, b);
        const naBase = retaPor(f.o[0], f.o[1]);
        const n = lado(f.m);
        return [r.map((p) => {
          const [t, d] = [aoLongo(reta, p), distancia(reta, p) * n];
          return soma(soma(naBase.p, naBase.d, t), normal(naBase.d), d);
        }) as Segmento];
      }
      return [];
    });
  }

  private prega(campos: Mapa) {
    if (campos.camadas !== "todas") throw new ErroDobra('por enquanto, "prega" só funciona com "camadas: todas"');
    const alvo = retaPor(...this.lugares.linha(campos.encostar_em, this.faces));
    const largura = parseFloat(String(campos.tamanho)) / 100;
    const direcao: P = { cima: [0, 1], baixo: [0, -1], esquerda: [-1, 0], direita: [1, 0] }[String(campos.por_cima)] as P;
    const [n0, n1] = normal(alvo.d);
    const escala = n0 * direcao[0] + n1 * direcao[1];
    if (Math.abs(escala) < EPS * 10) {
      throw new ErroDobra(`"por_cima: ${campos.por_cima}" não combina com a direção de "encostar_em"`);
    }
    // Aponta para a parte que cobre.
    const n: P = escala > 0 ? [n0, n1] : [-n0, -n1];
    const montanha: Reta = { p: soma(alvo.p, n, 2 * largura), d: alvo.d };
    const vale: Reta = { p: soma(alvo.p, n, largura), d: alvo.d };
    const antes = new Map(this.faces.map((f) => [f.camada, f]));
    const r = pregar(this.faces, montanha, vale);
    const nome = typeof campos.nome === "string" ? campos.nome : "";
    if (nome) {
      const partes = ["tira", "coberta"] as const;
      r.faces = r.faces.map((f) => {
        const camada = f.inicio?.camada ?? [...antes.values()].find((x) => x.m === f.m)?.camada ?? 0;
        return { ...f, pregas: { ...f.pregas, [nome]: { parte: f.movimento === undefined ? "cobre" : partes[f.movimento], camada } } };
      });
    }
    this.quadro("prega", r.faces, {
      tipo: "montanha",
      noOlho: true,
      movimentos: [
        { tipo: "dobra", a: montanha.p, n: [-n[0], -n[1]], z: -1 },
        { tipo: "recuo", n, largura },
      ],
      linhas: juntar(r.vinco),
    });
    if (nome) this.lugares.batizarPrega(nome, r.montanha, r.vale, r.faces);
    this.vincos.push(...r.vincos);
    this.parar(r.faces);
  }

  private puxar(campos: Mapa) {
    const linha = (nome: unknown) => ({ aba: String(nome), linha: this.lugares.linha(nome, this.faces) });
    const { aba, linha: l } = linha(campos.aba);
    const abrindo = ((campos.abrindo as unknown[] | undefined) ?? []).map(linha);
    const r = puxar(this.faces, aba, l, abrindo);
    this.quadro("puxar", r.faces, { movimentos: r.movimentos, linhas: r.vinco });
    this.parar(r.faces);
  }

  private achatar(campos: Mapa) {
    if (campos.aba !== undefined) return this.achatarAba(String(campos.aba), campos.nome === undefined ? undefined : String(campos.nome));
    const canto = String(campos.canto);
    const m = canto.match(/^(\w+)\.(esq|dir|cima|baixo)$/);
    if (!m || !this.lugares.ehPrega(m[1])) {
      throw new ErroDobra('por enquanto, "achatar" só funciona no canto de uma prega, como prega_1.dir');
    }
    const lado = m[2];
    const t = (Array.isArray(campos.tamanho) ? campos.tamanho : [campos.tamanho, campos.tamanho]).map((x) => parseFloat(String(x)) / 100);
    const r = achatar(this.faces, {
      nome: m[1],
      canto: this.lugares.ponto(canto, this.faces),
      beirada: this.lugares.beirada(m[1], this.faces),
      ombro: this.lugares.ponto(`${m[1]}.ombro_${lado}`, this.faces),
      tamanho: [t[0], t[1]],
    });
    this.quadro("achatar", r.faces, { tipo: "vale", noOlho: true, movimentos: r.movimentos, linhas: juntar(r.vinco) });
    this.vincos.push(...r.naFolha);
    this.parar(r.faces);
  }

  private achatarAba(aba: string, nome?: string) {
    const r = achatarAba(this.faces, aba, retaPor(...this.lugares.linha(aba, this.aqui)), nome);
    this.quadro("achatar", r.faces, { tipo: "vale", movimentos: r.movimentos, linhas: r.linhas });
    this.vincos.push(...r.naFolha);
    if (nome && !this.repetindo) this.lugares.batizar(nome, [r.dobra], r.faces, r.asa);
    this.parar(r.faces);
  }

  private colapsar(campos: Mapa) {
    const vincos = (["vales", "montanhas", "abrir"] as const).flatMap((campo) =>
      ((campos[campo] ?? []) as unknown[]).flatMap((v): Vinco[] => {
        const { linha, trecho, camada, ...resto } = (typeof v === "object" && v !== null ? v : { linha: v }) as { linha?: string; trecho?: unknown[]; camada?: number };
        const extra = { tipo: campo === "montanhas" ? "montanha" : "vale", camada, abre: campo === "abrir" || undefined } as const;
        // Um vinco com várias retas fecha em todas elas.
        if (linha && !trecho && /^\w+$/.test(linha)) return this.lugares.linhas(linha, this.faces).map((s) => ({ trecho: s, ...extra }));
        if (linha && !trecho) return [{ trecho: this.lugares.linha(linha, this.faces), ...extra }];
        const reta = linha ? retaPor(...this.lugares.linha(linha, this.faces)) : "levar" in resto ? this.onde(resto).reta : this.linhaDescrita(resto);
        const [a, b] = trecho ? this.limites(reta, trecho) : [-9, 9];
        return [{ trecho: [soma(reta.p, reta.d, a), soma(reta.p, reta.d, b)], ...extra }];
      })
    );
    const camadas = campos.camadas === undefined || campos.camadas === "todas" ? undefined : Number(campos.camadas);
    const r = colapsar(this.faces, vincos, camadas, campos.parado === undefined ? undefined : this.lugares.ponto(campos.parado, this.faces));
    this.quadro("colapsar", r.faces, { movimentos: r.movimentos, aproximado: !r.exato || undefined });
    this.vincos.push(...r.naFolha);
    this.parar(r.faces);
  }

  // "afundar" é a mesma conta: o canto entra pela beirada aberta e fica no meio.
  private reversa(operacao: "reversa" | "afundar", campos: Mapa) {
    const fora = campos.lado === "fora";
    if (fora && operacao === "afundar") throw new ErroDobra('"lado: fora" só funciona em "reversa"');
    if (campos.camadas === "ponta") {
      const { reta, sentido } = this.onde(campos);
      const plano = planejar(this.faces, reta, sentido, "montanha", { camadas: "ponta", ponta: this.lugares.pontoNaFolha(campos.mover), peca: this.peca });
      return this.inverter(operacao, campos, plano, { todas: true, fora, ponta: true, nome: campos.nome === undefined ? undefined : String(campos.nome) });
    }
    const { reta, sentido } = this.onde(campos);
    const ponta = this.lugares.ponto(campos.mover ?? campos.canto, this.aqui);
    // Só entra o papel que chega à ponta, e não o que está mais adiante na mesma reta.
    const partes = this.aqui.flatMap((f) => dividir(f, reta)[sentido === 1 ? 0 : 1] ?? []);
    const chegam = partes.filter((f) => lugar(f).some((q) => perto(q, ponta))).sort((a, b) => b.camada - a.camada);
    const camadas = [...new Set(chegam.map((f) => f.camada))];
    const usadas = campos.camadas === "todas" ? camadas : camadas.slice(0, Number(campos.camadas));
    if (campos.camadas !== "todas" && Number(campos.camadas) > camadas.length) {
      throw new ErroDobra(`"camadas: ${campos.camadas}" não dá, porque nesta ponta só há ${camadas.length}`);
    }
    const grupo = new Set(chegam.filter((f) => usadas.includes(f.camada)));
    for (const f of grupo) partes.forEach((g) => !grupo.has(g) && fronteira(f, g) && grupo.add(g));
    const trechos = [...grupo].flatMap((f) => trechoNaReta(f, reta) ?? []);
    if (!trechos.length) throw new ErroDobra("a dobra não passa por esta ponta");
    const escolha: Escolha = {
      camadas: campos.camadas as Escolha["camadas"],
      peca: this.peca,
      entre: [Math.min(...trechos), Math.max(...trechos)],
    };
    const plano = planejar(this.faces, reta, sentido, "montanha", escolha);
    this.inverter(operacao, campos, plano, { todas: campos.camadas === "todas", afundando: operacao === "afundar", fora });
  }

  private inverter(operacao: "reversa" | "afundar", campos: Mapa, plano: Plano, jeito: Jeito) {
    const antes = this.faces;
    const r = reversa(plano, jeito);
    this.quadro(operacao, r.faces, {
      tipo: jeito.fora ? "vale" : "montanha",
      noOlho: campos.tamanho !== undefined,
      aproximado: true,
      movimentos: r.movimentos,
      linhas: juntar(plano.vinco),
    });
    if (campos.nome && !this.repetindo) this.lugares.batizar(String(campos.nome), plano.vincoNaFolha, antes.filter((f) => !this.peca || f.peca === this.peca), plano.movem);
    this.vincos.push(...plano.vincoNaFolha);
    this.parar(r.faces);
  }

  private inflar(campos: Mapa) {
    const sopro = campos.sopro === undefined ? undefined : this.lugares.ponto(campos.sopro, this.faces);
    const parados = ((campos.parados as unknown[] | undefined) ?? []).map(String);
    for (const nome of parados) {
      if (!this.faces.some((f) => f.abas.includes(nome))) throw new ErroDobra(`"${nome}" é um vinco, e em "parados" vão só abas dobradas`);
    }
    const abrindo = ((campos.abrindo as unknown[] | undefined) ?? []).map((v): Abrindo => {
      const nome = String(v);
      if (!this.faces.some((f) => f.abas.includes(nome))) throw new ErroDobra(`"${nome}" é um vinco, e em "abrindo" vão só abas dobradas`);
      return { nome, linha: this.lugares.linha(nome, this.faces) };
    });
    const bolsa = encherDeAr(this.faces, juntar(this.vincos), parados, sopro, abrindo);
    const quanto = campos.quanto === undefined ? 1 : parseFloat(String(campos.quanto)) / 100;
    this.receita = JSON.stringify([this.faces, this.vincos, parados, sopro, abrindo, quanto]);
    const caminho = lembrar(bolsa, this.receita, () => ate(bolsa, soprar(bolsa), quanto));
    const malha = paraTela(bolsa, caminho, 22);
    this.quadro("inflar", [], { aproximado: true, noOlho: campos.quanto !== undefined, malha });
    this.bolsa = bolsa;
  }

  private depoisDeInflar(operacao: string, campos: unknown, mapa: Mapa) {
    const bolsa = this.bolsa!;
    const parada = () => paraTela(bolsa, [bolsa.lugares], 1);
    if (operacao === "marcar") {
      const vincos = (["vales", "montanhas"] as const).flatMap((campo) =>
        ((mapa[campo] as unknown[] | undefined) ?? []).map((v) => ({
          nome: String(v),
          trechos: this.lugares.trechos(String(v)),
          tipo: campo === "vales" ? (-1 as const) : (1 as const),
        }))
      );
      const fora = marcarVincos(bolsa, vincos);
      if (fora.length) throw new ErroDobra(`"${fora[0]}" não aparece na parte cheia de ar`);
      this.receita += JSON.stringify(vincos);
      const caminho = lembrar(bolsa, this.receita, () => afiar(bolsa));
      this.quadro("marcar", [], { aproximado: true, malha: paraTela(bolsa, caminho, 14) });
    } else if (operacao === "virar" || operacao === "girar") {
      const eixo = campos === "vertical" ? "vertical" : "horizontal";
      this.quadro(operacao, [], { malha: parada(), ...(operacao === "virar" ? { eixo } : { angulo: Number(mapa.angulo) }) });
      this.receita += operacao + (operacao === "virar" ? eixo : mapa.angulo);
      const t = (-Number(mapa.angulo) * Math.PI) / 180;
      const X = bolsa.lugares;
      for (let i = 0; i < X.length; i += 3) {
        const [x, y, z] = [X[i], X[i + 1], X[i + 2]];
        if (operacao === "girar") X.set([x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t), z], i);
        else X.set(eixo === "horizontal" ? [-x, y, -z] : [x, -y, -z], i);
      }
    } else throw new ErroDobra('depois de "inflar", só dá para "marcar", "virar" e "girar"');
  }

  private cortar(campos: Mapa) {
    const reta = this.linhaDescrita(campos.linha);
    const r = cortar(this.faces, reta, (campos.pecas as unknown[]).map(String) as [string, string]);
    const corte = this.faces.flatMap((f): Segmento[] => {
      const t = dividir(f, reta)[0];
      const s = t && trechoNaReta(t, reta);
      return s ? [s.map((x) => aplicar(inversa(f.m), soma(reta.p, reta.d, x))) as Segmento] : [];
    });
    const linhas = juntar(corte.map((s) => s.map((p) => aplicar(this.faces[0].m, p)) as Segmento));
    this.bordas.push(...corte);
    this.quadro("cortar", r.faces, { movimentos: r.movimentos, linhas });
    this.parar(r.faces);
  }

  // Começa a montagem: a peça pronta, e as cópias dela ao lado.
  copiar(passo: number, texto: string | undefined, nomes: string[]) {
    [this.passo, this.texto] = [passo, texto];
    this.peca = undefined;
    const r = copiar(this.faces, nomes);
    this.quadro("copiar", r.faces, { movimentos: r.movimentos });
    this.voltas = [];
    this.parar(r.faces);
  }

  // A peça como ela ficou, para entrar na montagem.
  pronta(): Pronta {
    return { faces: this.faces, bordas: this.bordas, vincos: this.vincos, cor: this.cor };
  }

  // Começa a montagem de peças diferentes, já dobradas, cada uma no seu tamanho.
  reunir(passo: number, texto: string | undefined, pecas: { nome: string; pronta: Pronta; escala: number }[], mesa: Map<string, LugarDaPeca>) {
    [this.passo, this.texto] = [passo, texto];
    this.peca = undefined;
    this.mesa = mesa;
    this.prontas = new Map(pecas.map(({ nome, pronta }) => [nome, pronta]));
    const faces = pecas.flatMap(({ nome, pronta, escala }) =>
      pronta.faces.map((f): Face => ({ ...f, peca: nome, m: compor([escala, 0, 0, escala, 0, 0], f.m) }))
    );
    this.alvos = planta(faces, mesa);
    const r = reunir(faces, this.alvos, mesa);
    this.quadro("reunir", r.faces, { movimentos: r.movimentos });
    this.parar(r.faces);
  }

  private posicionar(campos: Mapa) {
    const peca = String(campos.peca);
    const [lugar_, alvo] = [this.mesa.get(peca), this.alvos.get(peca)];
    if (!lugar_ || !alvo) throw new ErroDobra('"posicionar" só funciona numa montagem de peças diferentes');
    const r = posicionar(this.faces, peca, lugar_, alvo);
    this.quadro("posicionar", r.faces, { movimentos: r.movimentos });
    this.parar(r.faces);
  }

  private juntar(campos: Mapa) {
    const [peca, em] = [String(campos.peca), String(campos.em)];
    if (peca === em) throw new ErroDobra('"peca" e "em" precisam ser peças diferentes');
    const alvo =
      campos.centro_com === undefined
        ? undefined
        : this.lugares.ponto(campos.centro_com, this.faces.filter((f) => f.peca === em));
    if (campos.camadas !== undefined) {
      const t = travar(this.faces, peca, em, Number(campos.camadas));
      this.quadro("juntar", t.faces, { movimentos: t.movimentos, aproximado: true, ritmo: 2.4 });
      this.juntas = true;
      return this.parar(t.inteiras);
    }
    const r = juntarPecas(this.faces, peca, em, alvo);
    this.quadro("juntar", r.faces, { movimentos: r.movimentos });
    this.juntas = true;
    this.parar(r.faces);
  }

  private encaixar(campos: Mapa) {
    const { reta, sentido } = this.onde(campos);
    const escolha: Escolha = {
      camadas: campos.camadas as Escolha["camadas"],
      peca: this.peca,
      entre: campos.trecho ? this.limites(reta, campos.trecho as unknown[]) : undefined,
    };
    const antes = this.faces;
    const nome = campos.nome && !this.repetindo ? String(campos.nome) : undefined;
    const plano = planejar(this.faces, reta, sentido, "vale", escolha);
    const r = encaixar(plano, campos.bolso === undefined ? undefined : String(campos.bolso), nome);
    const emendas = r.tiras.flatMap((a, i) =>
      r.tiras.flatMap((b, j): [number, number, P, P][] => {
        if (i === j || a.movimento === undefined || b.movimento === undefined || !mesmaMatriz(a.m, b.m)) return [];
        const s = fronteira(a, b);
        return s ? [[i, j, ...s]] : [];
      })
    );
    if (nome) this.lugares.batizar(nome, plano.vincoNaFolha, antes, plano.movem);
    this.quadro("encaixar", r.tiras, { tipo: "vale", aproximado: r.aproximado, movimentos: r.movimentos, linhas: juntar(plano.vinco), emendas });
    this.vincos.push(...plano.vincoNaFolha);
    this.parar(r.faces);
  }

  // Refaz passos anteriores em outros lugares: troca o nome e o lado da
  // primeira referência pelos do lugar novo.
  private repetir(campos: Mapa) {
    const acoes = (campos.passos as unknown[]).flatMap((n) => this.feitos.get(Number(n)) ?? []).filter((a) => a.operacao !== "ampliar");
    const partes = (v: unknown) => String(v).match(/^(\w+)\.(\w*?)(esq|dir|cima|baixo)$/);
    const origem = acoes.map((a) => partes((a.campos as Mapa)?.canto)).find(Boolean);
    if (!origem) throw new ErroDobra('"repetir" só funciona em passos com "canto", como prega_1.dir');
    this.repetindo = true;
    for (const alvo of campos.em as unknown[]) {
      const novo = partes(alvo);
      if (!novo) throw new ErroDobra(`"${alvo}" não é um canto como ${origem[0]}`);
      const trocar = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(trocar);
        if (typeof v === "object" && v !== null) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trocar(x)]));
        const p = typeof v === "string" ? partes(v) : null;
        return p && p[1] === origem[1] && p[3] === origem[3] ? `${novo[1]}.${p[2]}${novo[3]}` : v;
      };
      for (const a of acoes) this.fazer({ ...a, campos: trocar(a.campos) });
    }
    this.repetindo = false;
  }

  // As porcentagens contam a partir do canto de cima, à esquerda do modelo.
  private desenhar(formas: Mapa[]) {
    const pontos = this.faces.flatMap(lugar);
    const [x0, x1] = [Math.min, Math.max].map((g) => g(...pontos.map((p) => p[0])));
    const [y0, y1] = [Math.min, Math.max].map((g) => g(...pontos.map((p) => p[1])));
    const n = (v: unknown) => parseFloat(String(v)) / 100;
    const ponto = (v: unknown): P => {
      const [x, y] = (v as unknown[]).map(n);
      return [x0 + (x1 - x0) * x, y1 - (y1 - y0) * y];
    };
    const desenhos = formas.map((f): Desenho => {
      const cor = String(f.cor);
      if (f.circulo) return { tipo: "circulo", centro: ponto(f.circulo), raio: n(f.raio) * (x1 - x0), cor };
      if (f.poligono) return { tipo: "poligono", pontos: (f.poligono as unknown[]).map(ponto), cor };
      return { tipo: "curva", pontos: (f.curva as unknown[]).map(ponto) as [P, P, P], espessura: n(f.espessura) * (x1 - x0), cor };
    });
    this.quadro("desenhar", this.faces, { desenhos: [...(this.quadros.at(-1)?.desenhos ?? []), ...desenhos] });
  }

  private virar(eixo: "horizontal" | "vertical") {
    const m = VIRAR[eixo];
    const viradas = numerar(
      this.faces.map((f) => ({
        ...f,
        m: compor(m, f.m),
        camada: -f.camada,
        // Virado, o que estava na frente fica atrás, também dentro das pregas.
        pregas: f.pregas && Object.fromEntries(Object.entries(f.pregas).map(([k, v]) => [k, { ...v, camada: -v.camada }])),
        inicio: { m: f.m, camada: f.camada },
      }))
    );
    this.quadro("virar", viradas, { eixo });
    this.voltas = acompanhar(this.voltas, m, true);
    this.parar(viradas);
  }

  // Ângulo em graus, no sentido horário, como na página de símbolos.
  private girar(angulo: number) {
    const t = (-angulo * Math.PI) / 180;
    const m: Matriz = [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0];
    const giradas = this.faces.map((f) => ({ ...f, m: compor(m, f.m), inicio: { m: f.m, camada: f.camada } }));
    this.quadro("girar", giradas, { angulo });
    this.voltas = acompanhar(this.voltas, m, false);
    this.parar(giradas);
  }
}

// Lê um arquivo de passos e monta a animação até onde o motor consegue ir.
// Quando uma dobra falha, "parcial" traz os passos antes dela, para quem está escrevendo.
export function montarRoteiro(texto: string): { roteiro: Roteiro | null; parcial?: Roteiro; problemas: Problema[] } {
  const { animacao, problemas } = lerAnimacao(texto);
  if (!animacao) return { roteiro: null, problemas };
  const { montagem, pecas } = animacao;
  const contar = contador();
  const roteiro: Roteiro = { papel: Object.values(pecas)[0].papel, fundo: animacao.fundo, quadros: [] };

  // Anima os passos de uma parte. Devolve falso se parou antes do fim.
  const animar = (montador: Montador, passos: PassoDoArquivo[], comecar?: (n: number, legenda?: string) => void) => {
    for (const [i, { n, texto: legenda, fazer }] of passos.entries()) {
      const passo = contar(n);
      const parada = fazer.find((a) => !ANIMADAS.has(a.operacao));
      const feito = montador.quadros.length;
      try {
        if (parada) {
          roteiro.paraEm = passo;
          problemas.push({
            nivel: "aviso",
            passo: n,
            linha: parada.linha,
            mensagem: `a animação para antes daqui, porque o motor ainda não faz "${parada.operacao}"`,
          });
          return "parou";
        }
        if (i === 0) comecar?.(passo, legenda);
        for (const acao of fazer) {
          try {
            montador.rodar(passo, legenda, acao);
          } catch (e) {
            if (!(e instanceof ErroDobra)) throw e;
            problemas.push({ nivel: "erro", passo: n, linha: acao.linha, mensagem: e.message });
            return "erro";
          }
        }
      } finally {
        roteiro.quadros.push(...montador.quadros.slice(feito));
      }
    }
    return "certo";
  };
  const fim = (como: string) => (como === "erro" ? { roteiro: null, parcial: roteiro, problemas } : { roteiro, problemas });

  const nomes = Object.keys(pecas);
  const usar = montagem?.usar ?? {};
  // Cópias de uma peça só continuam no mesmo montador, com os vincos à mão.
  if (nomes.length === 1 && !Object.keys(montagem?.tamanhos ?? {}).length) {
    const peca = pecas[nomes[0]];
    const montador = new Montador(peca.papel);
    const como = animar(montador, peca.passos);
    if (como !== "certo" || !montagem) return fim(como);
    return fim(animar(montador, montagem.passos, (n, legenda) => montador.copiar(n, legenda, Object.keys(usar))));
  }

  // Peças diferentes: uma parte para cada, e a montagem no fim.
  roteiro.cores = nomes.slice(1).map((x) => [pecas[x].papel.frente, pecas[x].papel.verso]);
  const prontas = new Map<string, Pronta>();
  for (const [i, nome] of nomes.entries()) {
    const montador = new Montador(pecas[nome].papel, i);
    montador.parte = pecas[nome].titulo ?? nome;
    const como = animar(montador, pecas[nome].passos);
    if (como !== "certo") return fim(como);
    prontas.set(nome, montador.pronta());
  }
  if (!montagem) return fim("certo");
  const mesa = new Map<string, LugarDaPeca>();
  for (const { operacao, campos } of montagem.passos.flatMap((p) => p.fazer)) {
    if (operacao !== "posicionar") continue;
    const c = campos as Mapa;
    const em = (c.em as unknown[]).map((v) => parseFloat(String(v)) / 100) as unknown as P;
    mesa.set(String(c.peca), { em, angulo: Number(c.angulo ?? 0), virar: c.virar === "sim" });
  }
  const montador = new Montador(roteiro.papel);
  montador.parte = montagem.titulo ?? "Assembly";
  const copias = Object.entries(usar).map(([nome, de]) => ({
    nome,
    pronta: prontas.get(de)!,
    escala: montagem.tamanhos[nome] ?? pecas[de].papel.tamanho ?? 1,
  }));
  return fim(animar(montador, montagem.passos, (n, legenda) => montador.reunir(n, legenda, copias, mesa)));
}

// Prepara o roteiro para a tela: assenta as camadas e arredonda os números,
// para a página ficar mais leve. Cinco casas são menos de
// um centésimo de milímetro numa folha comum.
export function compactar(roteiro: Roteiro): Roteiro {
  return JSON.parse(JSON.stringify(assentarCamadas(roteiro), (_, v) => (typeof v === "number" ? Math.round(v * 1e5) / 1e5 : v)));
}
