import { lerAnimacao } from "./leitor";
import { Lugares, contorno, type Lugar } from "./lugares";
import { ErroDobra, dobrar, lugar, numerar, planejar, pregar, type Escolha, type Face, type Plano } from "./papel";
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
  juntar,
  lado,
  meio,
  menos,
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
import type { Acao, Papel, Problema } from "./tipos";

// O roteiro é tudo de que a tela precisa. Ela só desenha: nenhuma conta de
// dobra acontece no navegador.

export type FaceRoteiro = {
  o: P[];
  m: Matriz;
  // Camada e lado (1 frente, -1 verso), antes e depois.
  camadas: [number, number];
  lados: [number, number];
  movimento?: number;
};

export type Movimento =
  // Gira em volta da reta. "n" aponta para a parte que se move.
  | { tipo: "dobra"; a: P; n: P; z: 1 | -1 }
  // Parte de trás de uma prega: recua sem girar.
  | { tipo: "recuo"; n: P; largura: number };

export type Quadro = {
  passo: number;
  texto?: string;
  acao: "vincar" | "dobrar" | "prega" | "virar" | "girar" | "ampliar";
  tipo?: Plano["tipo"];
  eixo?: "horizontal" | "vertical";
  angulo?: number;
  foco?: P;
  noOlho: boolean;
  faces: FaceRoteiro[];
  movimentos: Movimento[];
  // Bordas e vincos já feitos, por face, na folha aberta.
  bordas: [number, P, P][];
  vincos: [number, P, P][];
  // A linha que está sendo dobrada, no lugar em que está.
  linhas: Segmento[];
};

export type Roteiro = {
  papel: Papel;
  fundo?: string;
  quadros: Quadro[];
  // Primeiro passo que o motor ainda não sabe animar.
  paraEm?: number;
};

type Mapa = Record<string, unknown>;

const ANIMADAS = new Set(["vincar", "dobrar", "prega", "virar", "girar", "ampliar"]);
const VIRAR: Record<string, Matriz> = {
  horizontal: [-1, 0, 0, 1, 0, 0],
  vertical: [1, 0, 0, -1, 0, 0],
};
const ESPELHO = VIRAR.horizontal;

type Dobra = { reta: Reta; sentido: 1 | -1 };

class Montador {
  quadros: Quadro[] = [];
  private faces: Face[];
  private bordas: Segmento[];
  private vincos: Segmento[] = [];
  private lugares: Lugares;
  private passo = 0;
  private texto?: string;

  constructor(papel: Papel) {
    const c = contorno(papel);
    this.faces = [{ o: c, m: IDENTIDADE, camada: 0, abas: [] }];
    this.bordas = c.map((p, i): Segmento => [p, c[(i + 1) % c.length]]);
    this.lugares = new Lugares(papel);
  }

  rodar(passo: number, texto: string | undefined, { operacao, campos }: Acao) {
    this.passo = passo;
    this.texto = texto;
    const mapa = (typeof campos === "object" && campos !== null ? campos : {}) as Mapa;
    if (operacao === "vincar" || operacao === "dobrar") this.dobra(operacao, mapa);
    if (operacao === "prega") this.prega(mapa);
    if (operacao === "virar") this.virar(campos === "vertical" ? "vertical" : "horizontal");
    if (operacao === "girar") this.girar(Number(mapa.angulo));
    if (operacao === "ampliar") {
      const l = this.lugares.achar(campos, this.faces);
      this.quadro("ampliar", this.faces, { foco: "ponto" in l ? l.ponto : meio(...l.linha) });
    }
  }

  // Registra um quadro. Cada face sabe onde estava e onde termina.
  private quadro(acao: Quadro["acao"], faces: Face[], extra: Partial<Quadro> = {}) {
    const desenhar = (segmentos: Segmento[]) =>
      faces.flatMap((f, i) =>
        segmentos.flatMap((s): [number, P, P][] => {
          const r = recortar(f.o, s);
          return r ? [[i, r[0], r[1]]] : [];
        })
      );
    this.quadros.push({
      passo: this.passo,
      texto: this.texto,
      acao,
      noOlho: false,
      movimentos: [],
      linhas: [],
      ...extra,
      faces: faces.map((f) => {
        const inicio = f.inicio ?? { m: f.m, camada: f.camada };
        return {
          o: f.o,
          m: inicio.m,
          camadas: [inicio.camada, f.camada],
          lados: [lado(inicio.m), lado(f.m)],
          movimento: f.movimento,
        };
      }),
      bordas: desenhar(this.bordas),
      vincos: desenhar(this.vincos),
    });
  }

  private parar(faces: Face[]) {
    this.faces = faces.map(({ o, m, camada, abas }) => ({ o, m, camada, abas }));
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
    return this.faces.some((f) => {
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
    for (const f of this.faces) {
      const p = lugar(f);
      const d = p.map((q) => distancia(reta, q));
      const c = d.reduce((s, x) => s + x, 0) / d.length;
      saldo += Math.abs(area(p)) * c;
    }
    return { reta, sentido: saldo > EPS ? -1 : 1 };
  }

  private linhaDescrita(valor: unknown): Reta {
    if (typeof valor !== "object" || valor === null) return retaPor(...this.lugares.linha(valor, this.faces));
    const m = valor as Mapa;
    if (m.paralela !== undefined) {
      const { d } = retaPor(...this.lugares.linha(m.paralela, this.faces));
      return { p: this.lugares.ponto(m.por, this.faces), d };
    }
    if (m.em !== undefined) {
      const linha = this.lugares.linha(m.em, this.faces);
      const t = (Number(m.angulo) * Math.PI) / 180;
      return { p: this.lugares.pontoEm(linha, m.a), d: [Math.cos(t), Math.sin(t)] };
    }
    const [a, b] = (m.por as unknown[]).map((p) => this.lugares.ponto(p, this.faces));
    if (perto(a, b)) throw new ErroDobra("os dois pontos da linha estão no mesmo lugar");
    return retaPor(a, b);
  }

  // Canto dobrado no olho: anda uma porcentagem em cada lado do canto.
  private cantoNoOlho(canto: P, valor: unknown): Dobra {
    const direcoes: P[] = [];
    for (const f of this.faces) {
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
    const reta = retaPor(soma(canto, lados[0], t[0]), soma(canto, lados[1], t[1]));
    return this.orientar(reta, canto);
  }

  private onde(campos: Mapa): Dobra {
    const mover = campos.mover === undefined ? null : this.lugares.ponto(campos.mover, this.faces);
    if (campos.canto !== undefined) return this.cantoNoOlho(this.lugares.ponto(campos.canto, this.faces), campos.tamanho);
    if (campos.linha !== undefined) return this.orientar(this.linhaDescrita(campos.linha), mover);
    return this.levar(this.lugares.achar(campos.levar, this.faces), this.lugares.achar(campos.ate, this.faces), mover);
  }

  // Deixa só o trecho do vinco entre as duas referências.
  private aparar(plano: Plano, trecho: unknown[]) {
    const t = trecho.map((v) => {
      const l = this.lugares.achar(v, this.faces);
      const p = "ponto" in l ? l.ponto : cruzamento(plano.reta, retaPor(...l.linha));
      if (!p) throw new ErroDobra(`em "trecho", "${v}" não cruza a dobra`);
      return aoLongo(plano.reta, p);
    });
    const [a, b] = [Math.min(...t), Math.max(...t)];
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
    const escolha: Escolha = {
      camadas: campos.camadas as Escolha["camadas"],
      aba: campos.aba as string | undefined,
      destino: destino ? [Number(destino[1]), Number(destino[2])] : undefined,
    };
    const nome = campos.nome as string | undefined;
    const uma = this.onde(campos);
    const lados: { dobra: Dobra; nome?: string }[] = [{ dobra: uma, nome }];
    if (campos.espelhar === "sim") {
      const reta: Reta = { p: aplicar(ESPELHO, uma.reta.p), d: [-uma.reta.d[0], uma.reta.d[1]] };
      lados.push({
        dobra: { reta, sentido: -uma.sentido as 1 | -1 },
        nome: nome?.replace(/_(esq|dir)$/, (_, l) => (l === "esq" ? "_dir" : "_esq")),
      });
    }

    const antes = this.faces;
    let atuais = antes;
    const novos: Segmento[] = [];
    let espera: { faces: Face[]; planos: Plano[] } | null = null;
    const gravar = () => {
      if (!espera) return;
      this.quadro(operacao, espera.faces, {
        tipo,
        noOlho: campos.tamanho !== undefined,
        movimentos: espera.planos.map(({ reta, sentido }) => ({
          tipo: "dobra",
          a: reta.p,
          n: soma([0, 0], normal(reta.d), sentido),
          z: tipo === "vale" ? 1 : -1,
        })),
        linhas: espera.planos.flatMap((p) => juntar(p.vinco)),
      });
      espera = null;
    };

    const trechos: Segmento[][] = [];
    let vincoDoPrimeiro: Segmento[] = [];
    for (const { dobra } of lados) {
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
      if (!anterior) atuais = (operacao === "vincar" ? antes : atuais).map(({ o, m, camada, abas }) => ({ o, m, camada, abas }));
      if (!anterior && operacao === "dobrar") plano = planejar(atuais, dobra.reta, dobra.sentido, tipo, escolha);
      const i = lados.findIndex((l) => l.dobra === dobra);
      if (campos.trecho) {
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
        this.lugares.batizar(batismo, trechos[i], operacao === "vincar" ? antes : atuais, operacao === "vincar" ? [] : plano.movem);
        if (operacao === "dobrar") {
          atuais = atuais.map((f) => (f.movimento === planos.length - 1 ? { ...f, abas: [...f.abas, batismo] } : f));
          espera = { faces: atuais, planos };
        }
      }
    }
    gravar();
    this.vincos.push(...novos);
    if (operacao === "dobrar") this.parar(atuais);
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
    const r = pregar(this.faces, montanha, vale);
    this.quadro("prega", r.faces, {
      tipo: "montanha",
      noOlho: true,
      movimentos: [
        { tipo: "dobra", a: montanha.p, n: [-n[0], -n[1]], z: -1 },
        { tipo: "recuo", n, largura },
      ],
      linhas: juntar(r.vinco),
    });
    if (typeof campos.nome === "string") this.lugares.batizar(campos.nome, r.vincos, r.faces, []);
    this.vincos.push(...r.vincos);
    this.parar(r.faces);
  }

  private virar(eixo: "horizontal" | "vertical") {
    const m = VIRAR[eixo];
    const viradas = numerar(
      this.faces.map((f) => ({ ...f, m: compor(m, f.m), camada: -f.camada, inicio: { m: f.m, camada: f.camada } }))
    );
    this.quadro("virar", viradas, { eixo });
    this.parar(viradas);
  }

  // Ângulo em graus, no sentido horário, como na página de símbolos.
  private girar(angulo: number) {
    const t = (-angulo * Math.PI) / 180;
    const m: Matriz = [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0];
    const giradas = this.faces.map((f) => ({ ...f, m: compor(m, f.m), inicio: { m: f.m, camada: f.camada } }));
    this.quadro("girar", giradas, { angulo });
    this.parar(giradas);
  }
}

// Lê um arquivo de passos e monta a animação até onde o motor consegue ir.
export function montarRoteiro(texto: string): { roteiro: Roteiro | null; problemas: Problema[] } {
  const { animacao, problemas } = lerAnimacao(texto);
  if (!animacao) return { roteiro: null, problemas };
  const peca = animacao.pecas.unica;
  if (!peca) {
    problemas.push({ nivel: "aviso", mensagem: "modelos com mais de uma peça ainda não são animados" });
    return { roteiro: null, problemas };
  }

  const montador = new Montador(peca.papel);
  const roteiro: Roteiro = { papel: peca.papel, fundo: animacao.fundo, quadros: montador.quadros };
  for (const { n, texto: legenda, fazer } of peca.passos) {
    const parada = fazer.find((a) => !ANIMADAS.has(a.operacao));
    if (parada) {
      roteiro.paraEm = n;
      problemas.push({
        nivel: "aviso",
        passo: n,
        linha: parada.linha,
        mensagem: `a animação para antes daqui, porque o motor ainda não faz "${parada.operacao}"`,
      });
      break;
    }
    for (const acao of fazer) {
      try {
        montador.rodar(n, legenda, acao);
      } catch (e) {
        if (!(e instanceof ErroDobra)) throw e;
        problemas.push({ nivel: "erro", passo: n, linha: acao.linha, mensagem: e.message });
        return { roteiro: null, problemas };
      }
    }
  }
  return { roteiro, problemas };
}
