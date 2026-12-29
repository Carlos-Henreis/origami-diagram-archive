import { ErroDobra, lugar, type Face } from "./papel";
import {
  EPS,
  aoLongo,
  aplicar,
  contem,
  cruzamento,
  distancia,
  juntar,
  menos,
  mesmaReta,
  perto,
  recortar,
  retaPor,
  soma,
  tamanho,
  type P,
  type Segmento,
} from "./plano";
import type { Papel } from "./tipos";

// Acha onde cada referência do arquivo está agora. Tudo é guardado na folha
// aberta, então um ponto continua o mesmo depois de dobrado ou virado.

export type Nomeado = {
  linha: Segmento[];
  pontos: Record<string, P>;
};

export type Lugar = { ponto: P } | { linha: Segmento };

type Mapa = Record<string, unknown>;

// Contorno da folha aberta, no sentido anti-horário.
export function contorno({ largura, altura, emCima }: Papel): P[] {
  if (emCima === "ponta") {
    const r = Math.SQRT1_2;
    return [[0, r], [-r, 0], [0, -r], [r, 0]];
  }
  const [x, y] = [largura / 2, altura / 2];
  return [[x, y], [-x, y], [-x, -y], [x, -y]];
}

export class Lugares {
  nomes = new Map<string, Nomeado>();
  // A dobra de trás de cada prega.
  private pregas = new Map<string, Segmento[]>();
  private cantos: Record<string, P>;
  private bordas: Record<string, Segmento>;

  constructor(papel: Papel) {
    const c = contorno(papel);
    const nomesCantos = papel.emCima === "ponta" ? ["topo", "esquerda", "base", "direita"] : ["sup_dir", "sup_esq", "inf_esq", "inf_dir"];
    const nomesBordas = papel.emCima === "ponta" ? ["sup_esq", "inf_esq", "inf_dir", "sup_dir"] : ["topo", "esquerda", "base", "direita"];
    this.cantos = Object.fromEntries(c.map((p, i) => [nomesCantos[i], p]));
    this.bordas = Object.fromEntries(c.map((p, i): [string, Segmento] => [nomesBordas[i], [p, c[(i + 1) % 4]]]));
  }

  // Um ponto da folha aberta, no lugar em que está agora.
  private agora(p: P, faces: Face[]): P {
    const f = faces.find((x) => contem(x.o, p));
    if (!f) throw new ErroDobra("o ponto ficou fora do papel");
    return aplicar(f.m, p);
  }

  // Os trechos de um vinco na folha aberta.
  trechos(nome: string): Segmento[] {
    const r = this.naFolha(nome);
    if ("ponto" in r) throw new ErroDobra(`"${nome}" é um ponto, e aqui precisa ser uma linha`);
    return r.linha;
  }

  // O vinco de ponta a ponta. Um que passou por várias camadas muda de direção
  // em cada dobra, depois que o papel é aberto. Pedacinhos soltos, de uma aba
  // que estava no caminho, ficam de fora.
  linhas(nome: string, faces: Face[]): Segmento[] {
    const faltam = this.agrupar(this.trechos(nome), faces, nome).map((g) => g.linha);
    const inteiro = [this.linhaAgora(this.trechos(nome), faces, nome)];
    for (const s of inteiro) {
      for (const t of faltam) {
        if (!inteiro.some((x) => perto(x[0], t[0]) && perto(x[1], t[1])) && s.some((p) => t.some((q) => perto(p, q)))) inteiro.push(t);
      }
    }
    return inteiro;
  }

  // Uma linha dobrada pode estar em vários lugares: vale o que está à vista.
  private linhaAgora(partes: Segmento[], faces: Face[], nome: string, vale: "vista" | "maior" = "vista"): Segmento {
    const grupos = this.agrupar(partes, faces, nome);
    const topo = Math.max(...grupos.map((g) => g.camada));
    return grupos
      .filter((g) => vale === "maior" || g.camada === topo)
      .map((g) => g.linha)
      .sort((a, b) => tamanho(menos(b[1], b[0])) - tamanho(menos(a[1], a[0])))[0];
  }

  private agrupar(partes: Segmento[], faces: Face[], nome: string): { linha: Segmento; camada: number }[] {
    const grupos: { trechos: Segmento[]; camada: number }[] = [];
    for (const f of faces) {
      for (const parte of partes) {
        const r = recortar(f.o, parte);
        if (!r) continue;
        const s: Segmento = [aplicar(f.m, r[0]), aplicar(f.m, r[1])];
        const g = grupos.find((x) => mesmaReta(retaPor(...x.trechos[0]), retaPor(...s)));
        if (g) {
          g.trechos.push(s);
          g.camada = Math.max(g.camada, f.camada);
        } else grupos.push({ trechos: [s], camada: f.camada });
      }
    }
    if (!grupos.length) throw new ErroDobra(`não achei "${nome}" no papel`);
    const extremos = ({ trechos }: { trechos: Segmento[] }): Segmento => {
      const reta = retaPor(...trechos[0]);
      const t = trechos.flat().map((p) => aoLongo(reta, p));
      return [soma(reta.p, reta.d, Math.min(...t)), soma(reta.p, reta.d, Math.max(...t))];
    };
    return grupos.map((g) => ({ linha: extremos(g), camada: g.camada }));
  }

  private naFolha(nome: string): { linha: Segmento[] } | { ponto: P } {
    if (nome === "centro") return { ponto: [0, 0] };
    const [base, parte] = nome.split(".");
    if (base === "canto") return { ponto: this.cantos[parte] };
    if (base === "borda") return { linha: [this.bordas[parte]] };
    const n = this.nomes.get(base);
    if (!n) throw new ErroDobra(`não achei "${base}"`);
    if (!parte) return { linha: n.linha };
    const ponto = n.pontos[parte];
    if (!ponto) {
      const partes = Object.keys(n.pontos).map((p) => `${base}.${p}`);
      throw new ErroDobra(`"${nome}" não existe${partes.length ? `. Existem ${partes.join(", ")}` : ""}`);
    }
    return { ponto };
  }

  achar(valor: unknown, faces: Face[]): Lugar {
    if (typeof valor === "object" && valor !== null) {
      const { em, a } = valor as Mapa;
      return { ponto: this.pontoEm(this.linha(em, faces), a) };
    }
    const texto = String(valor).trim();
    const lados = texto.split(/\s+x\s+/);
    if (lados.length === 2) return { ponto: this.cruzar(lados[0], lados[1], faces) };
    const r = this.naFolha(texto);
    return "ponto" in r ? { ponto: this.agora(r.ponto, faces) } : { linha: this.linhaAgora(r.linha, faces, texto) };
  }

  // A porcentagem conta da esquerda para a direita, ou de cima para baixo.
  pontoEm([p, q]: Segmento, porcentagem: unknown): P {
    const deitada = Math.abs(p[0] - q[0]) > EPS * 10;
    const [a, b] = (deitada ? p[0] < q[0] : p[1] > q[1]) ? [p, q] : [q, p];
    return soma(a, menos(b, a), parseFloat(String(porcentagem)) / 100);
  }

  ponto(valor: unknown, faces: Face[]): P {
    const r = this.achar(valor, faces);
    if ("linha" in r) throw new ErroDobra(`"${valor}" é uma linha, e aqui precisa ser um ponto`);
    return r.ponto;
  }

  // Onde um ponto com nome fica na folha aberta.
  pontoNaFolha(valor: unknown): P {
    const r = typeof valor === "string" && !/\sx\s/.test(valor) ? this.naFolha(valor.trim()) : null;
    if (!r || !("ponto" in r)) throw new ErroDobra('com "camadas: ponta", diga em "mover" um ponto com nome, como canto.sup_dir');
    return r.ponto;
  }

  linha(valor: unknown, faces: Face[]): Segmento {
    // De um ponto a outro, para marcar um lugar entre os dois.
    if (Array.isArray(valor)) return [this.ponto(valor[0], faces), this.ponto(valor[1], faces)];
    const r = this.achar(valor, faces);
    if ("ponto" in r) throw new ErroDobra(`"${valor}" é um ponto, e aqui precisa ser uma linha`);
    return r.linha;
  }

  private cruzar(a: string, b: string, faces: Face[]): P {
    const [ra, rb] = [this.naFolha(a), this.naFolha(b)];
    if (!("linha" in ra) || !("linha" in rb)) throw new ErroDobra(`em "${a} x ${b}", só linhas se cruzam`);
    const dentro = (p: P, s: Segmento) => {
      const reta = retaPor(...s);
      const t = aoLongo(reta, p);
      return t > -EPS * 100 && t < tamanho(menos(s[1], s[0])) + EPS * 100;
    };
    const achados: P[] = [];
    for (const s of ra.linha) {
      for (const t of rb.linha) {
        const p = cruzamento(retaPor(...s), retaPor(...t));
        if (!p || !dentro(p, s) || !dentro(p, t)) continue;
        const aqui = this.agora(p, faces);
        if (!achados.some((q) => perto(q, aqui))) achados.push(aqui);
      }
    }
    if (achados.length === 1) return achados[0];
    const nosDois = achados.length > 1 ? achados.filter((p) => [a, b].every((n) => this.linhas(n, faces).some((s) => Math.abs(distancia(retaPor(...s), p)) < EPS * 100 && dentro(p, s)))) : [];
    if (nosDois.length === 1) return nosDois[0];
    if (achados.length > 1) throw new ErroDobra(`"${a}" e "${b}" se cruzam em mais de um lugar`);

    // As linhas podem se cruzar só depois de dobradas.
    const [sa, sb] = [this.linhaAgora(ra.linha, faces, a), this.linhaAgora(rb.linha, faces, b)];
    const p = cruzamento(retaPor(...sa), retaPor(...sb));
    if (p && dentro(p, sa) && dentro(p, sb)) return p;
    throw new ErroDobra(`"${a}" e "${b}" não se cruzam dentro do papel`);
  }

  ehPrega(nome: string) {
    return this.pregas.has(nome);
  }

  // A beirada da prega. Um canto já achatado sai da linha, então vale a parte maior.
  beirada(nome: string, faces: Face[]) {
    return this.linhaAgora(this.pregas.get(nome)!, faces, nome, "maior");
  }

  // As pontas de uma prega ficam na dobra de trás, e os ombros na da frente.
  batizarPrega(nome: string, montanha: Segmento[], vale: Segmento[], faces: Face[]) {
    this.batizar(nome, vale, faces, []);
    const { pontos } = this.nomes.get(nome)!;
    this.batizar(nome, montanha, faces, []);
    const ombros = this.nomes.get(nome)!;
    ombros.pontos = {
      ...pontos,
      ...Object.fromEntries(Object.entries(ombros.pontos).map(([lado, p]) => [`ombro_${lado}`, p])),
    };
    this.pregas.set(nome, vale);
  }

  // Guarda um vinco com nome, e as pontas dele como quem olha vê agora.
  batizar(nome: string, vincoNaFolha: Segmento[], faces: Face[], movem: Face[]) {
    const linha = juntar(vincoNaFolha);
    const pontos: Record<string, P> = {};
    const pontas = vincoNaFolha.flat().map((o) => ({ o, p: this.agora(o, faces) }));
    const extremo = (nota: (p: P) => number) => {
      const melhor = pontas.reduce((a, b) => (nota(b.p) > nota(a.p) ? b : a));
      return pontas.every((x) => Math.abs(nota(x.p) - nota(melhor.p)) < EPS * 100) ? null : melhor.o;
    };
    const lados: [string, (p: P) => number][] = [
      ["dir", (p) => p[0]],
      ["esq", (p) => -p[0]],
      ["cima", (p) => p[1]],
      ["baixo", (p) => -p[1]],
    ];
    for (const [lado, nota] of lados) {
      const o = extremo(nota);
      if (o) pontos[lado] = o;
    }
    if (movem.length && pontas.length) {
      const reta = retaPor(pontas[0].p, pontas.find((x) => !perto(x.p, pontas[0].p))!.p);
      const cantos = movem.flatMap((f) => lugar(f).map((p, i) => ({ d: Math.abs(distancia(reta, p)), o: f.o[i] })));
      pontos.ponta = cantos.reduce((a, b) => (b.d > a.d ? b : a)).o;
    }
    this.nomes.set(nome, { linha, pontos });
  }
}
