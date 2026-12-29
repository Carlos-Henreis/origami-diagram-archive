import { LineCounter, isNode, parseDocument, type Document } from "yaml";
import {
  NOME_VALIDO,
  RESERVADOS,
  conferirReferencia,
  sugestao,
  type Tipo,
} from "./referencias";
import { CAMPOS } from "./operacoes";
import type { Acao, Animacao, Leitura, Papel, Passo, Peca, Problema } from "./tipos";

type Caminho = (string | number)[];
type Mapa = Record<string, unknown>;

const COR = /^#[0-9a-f]{6}$/i;

const ehMapa = (v: unknown): v is Mapa =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function lerPorcentagem(valor: unknown) {
  const m = typeof valor === "string" && valor.match(/^(\d+(?:\.\d+)?)%$/);
  const n = m ? Number(m[1]) : NaN;
  return n >= 0 && n <= 100 ? n : null;
}

function lerProporcao(valor: unknown) {
  if (typeof valor !== "string") return null;
  const partes = valor.split(":").map((p) => {
    const m = p.trim().match(/^(√?)(\d+(?:\.\d+)?)$/);
    return m ? (m[1] ? Math.sqrt(Number(m[2])) : Number(m[2])) : 0;
  });
  if (partes.length !== 2 || partes.some((p) => p <= 0)) return null;
  const menor = Math.min(...partes);
  return { largura: partes[0] / menor, altura: partes[1] / menor };
}

class Leitor {
  problemas: Problema[] = [];
  private passo?: number;
  private peca?: string;
  // Dados da peça que está sendo lida.
  private emCima: Papel["emCima"] = "lado";
  private nomes = new Map<string, Tipo>();
  private passosLidos = new Set<number>();
  private copias: Set<string> | null = null;

  constructor(
    private doc: Document,
    private linhas: LineCounter
  ) {}

  private anotar(nivel: Problema["nivel"], caminho: Caminho, mensagem: string) {
    this.problemas.push({ nivel, mensagem, passo: this.passo, peca: this.peca, linha: this.linhaDe(caminho) });
  }

  // Se o campo não existe, usa a linha do bloco onde ele deveria estar.
  private linhaDe(caminho: Caminho) {
    for (let i = caminho.length; i >= 0; i--) {
      const no = this.doc.getIn(caminho.slice(0, i), true);
      if (isNode(no) && no.range) return this.linhas.linePos(no.range[0]).line;
    }
    return undefined;
  }

  private erro(caminho: Caminho, mensagem: string) {
    this.anotar("erro", caminho, mensagem);
  }

  private campos(mapa: Mapa, aceitos: string[], caminho: Caminho) {
    for (const campo of Object.keys(mapa)) {
      if (!aceitos.includes(campo)) {
        this.erro([...caminho, campo], `o campo "${campo}" não existe aqui${sugestao(campo, aceitos)}`);
      }
    }
  }

  private umDe(mapa: Mapa, campo: string, opcoes: string[], caminho: Caminho) {
    const valor = mapa[campo];
    if (valor !== undefined && !opcoes.includes(String(valor))) {
      this.erro([...caminho, campo], `"${campo}" deve ser ${opcoes.join(" ou ")}`);
    }
  }

  // ---------- estrutura ----------

  ler(raiz: unknown): Animacao | null {
    if (!ehMapa(raiz)) {
      this.erro([], "o arquivo está vazio ou não tem o formato esperado");
      return null;
    }
    this.campos(raiz, ["papel", "passos", "pecas", "montagem", "cena"], []);

    let fundo: string | undefined;
    if (raiz.cena !== undefined) {
      if (ehMapa(raiz.cena)) {
        this.campos(raiz.cena, ["fundo"], ["cena"]);
        fundo = this.cor(raiz.cena, "fundo", ["cena"]);
      } else this.erro(["cena"], '"cena" deve ser assim: { fundo: "#ab1f2b" }');
    }

    if (raiz.pecas === undefined) {
      if (raiz.montagem !== undefined) {
        this.erro(["montagem"], '"montagem" só funciona junto com "pecas"');
      }
      return { fundo, pecas: { unica: this.lerPeca(raiz, []) } };
    }

    for (const campo of ["papel", "passos"]) {
      if (raiz[campo] !== undefined) {
        this.erro([campo], `com "pecas", o campo "${campo}" fica dentro de cada peça`);
      }
    }
    if (!ehMapa(raiz.pecas) || !Object.keys(raiz.pecas).length) {
      this.erro(["pecas"], '"pecas" deve ter pelo menos uma peça com nome');
      return null;
    }
    const pecas: Record<string, Peca> = {};
    for (const [nome, peca] of Object.entries(raiz.pecas)) {
      this.peca = nome;
      if (ehMapa(peca)) {
        this.campos(peca, ["titulo", "papel", "passos"], ["pecas", nome]);
        pecas[nome] = { ...this.lerPeca(peca, ["pecas", nome]), titulo: this.titulo(peca, ["pecas", nome]) };
      } else this.erro(["pecas", nome], `a peça "${nome}" precisa de "papel" e "passos"`);
    }
    this.peca = undefined;
    return { fundo, pecas, montagem: this.lerMontagem(raiz.montagem, pecas) };
  }

  private lerMontagem(valor: unknown, pecas: Record<string, Peca>): Animacao["montagem"] {
    if (!ehMapa(valor) || !ehMapa(valor.usar) || !Object.keys(valor.usar).length) {
      this.erro(["montagem"], 'faltou "montagem" com "usar", dizendo quais peças entram no modelo');
      return undefined;
    }
    this.campos(valor, ["titulo", "usar", "passos"], ["montagem"]);
    const usar: Record<string, string> = {};
    const tamanhos: Record<string, number> = {};
    for (const [copia, item] of Object.entries(valor.usar)) {
      let peca = item;
      if (ehMapa(item)) {
        const aqui = ["montagem", "usar", copia];
        this.campos(item, ["peca", "tamanho"], aqui);
        this.exigir(item, "peca", aqui);
        peca = item.peca;
        const t = this.tamanho(item.tamanho, [...aqui, "tamanho"]);
        if (t) tamanhos[copia] = t;
      }
      usar[copia] = String(peca);
      if (!Object.hasOwn(pecas, usar[copia])) {
        this.erro(["montagem", "usar", copia], `não encontrei a peça "${peca}"${sugestao(String(peca), Object.keys(pecas))}`);
      }
    }
    this.nomes = new Map();
    this.passosLidos = new Set();
    this.copias = new Set(Object.keys(usar));
    const passos = this.lerPassos(valor.passos, ["montagem", "passos"]);
    this.copias = null;
    return { titulo: this.titulo(valor, ["montagem"]), usar, tamanhos, passos };
  }

  private titulo(mapa: Mapa, caminho: Caminho) {
    if (mapa.titulo === undefined || typeof mapa.titulo === "string") return mapa.titulo as string | undefined;
    this.erro([...caminho, "titulo"], '"titulo" deve ser um texto');
  }

  private tamanho(valor: unknown, caminho: Caminho) {
    if (valor === undefined) return undefined;
    const t = lerPorcentagem(valor);
    if (!t) this.erro(caminho, '"tamanho" é o lado menor do papel comparado com a folha inteira, como 50%');
    return t ? parseFloat(String(valor)) / 100 : undefined;
  }

  private lerPeca(mapa: Mapa, caminho: Caminho): Peca {
    this.nomes = new Map();
    this.passosLidos = new Set();
    const papel = this.lerPapel(mapa.papel, [...caminho, "papel"]);
    this.emCima = papel.emCima;
    return { papel, passos: this.lerPassos(mapa.passos, [...caminho, "passos"]) };
  }

  private lerPapel(valor: unknown, caminho: Caminho): Papel {
    const papel: Papel = { largura: 1, altura: 1, emCima: "lado", frente: "", verso: "" };
    if (!ehMapa(valor)) {
      this.erro(caminho, 'faltou o "papel", com proporcao, frente e verso');
      return papel;
    }
    this.campos(valor, ["proporcao", "tamanho", "em_cima", "frente", "verso"], caminho);
    const tamanho = this.tamanho(valor.tamanho, [...caminho, "tamanho"]);
    if (tamanho) papel.tamanho = tamanho;
    const proporcao = lerProporcao(valor.proporcao);
    if (proporcao) Object.assign(papel, proporcao);
    else this.erro([...caminho, "proporcao"], '"proporcao" deve ser largura:altura entre aspas, como "1:1", "1:2" ou "1:√2"');

    this.umDe(valor, "em_cima", ["lado", "ponta"], caminho);
    if (valor.em_cima === "ponta") {
      papel.emCima = "ponta";
      if (proporcao && proporcao.largura !== proporcao.altura) {
        this.erro([...caminho, "em_cima"], '"em_cima: ponta" por enquanto só funciona com papel quadrado');
      }
    }
    papel.frente = this.cor(valor, "frente", caminho) ?? "";
    papel.verso = this.cor(valor, "verso", caminho) ?? "";
    return papel;
  }

  private cor(mapa: Mapa, campo: string, caminho: Caminho) {
    const valor = mapa[campo];
    if (typeof valor === "string" && COR.test(valor)) return valor;
    this.erro([...caminho, campo], `"${campo}" deve ser uma cor entre aspas, como "#1f7a55"`);
    return undefined;
  }

  private lerPassos(valor: unknown, caminho: Caminho): Passo[] {
    if (!Array.isArray(valor) || !valor.length) {
      this.erro(caminho, 'faltou a lista de "passos"');
      return [];
    }
    const passos: Passo[] = [];
    let anterior = 0;
    valor.forEach((item, i) => {
      const aqui = [...caminho, i];
      this.passo = undefined;
      if (!ehMapa(item) || !Number.isInteger(item.n) || Number(item.n) < 1) {
        this.erro(aqui, `o ${i + 1}º item da lista precisa de "n", o número do passo no PDF`);
        return;
      }
      const n = Number(item.n);
      this.passo = n;
      this.campos(item, ["n", "texto", "fazer"], aqui);
      if (n <= anterior) this.erro([...aqui, "n"], `os passos devem estar em ordem, e este vem depois do ${anterior}`);
      anterior = n;
      if (item.texto !== undefined && typeof item.texto !== "string") {
        this.erro([...aqui, "texto"], '"texto" deve ser um texto');
      }

      const fazer: Acao[] = [];
      if (Array.isArray(item.fazer) && item.fazer.length) {
        item.fazer.forEach((acao, j) => {
          const lida = this.lerAcao(acao, [...aqui, "fazer", j]);
          if (lida) fazer.push(lida);
        });
      } else this.erro([...aqui, "fazer"], 'faltou "fazer", com pelo menos uma operação');

      this.passosLidos.add(n);
      passos.push({ n, texto: typeof item.texto === "string" ? item.texto : undefined, fazer });
    });
    this.passo = undefined;
    return passos;
  }

  // ---------- operações ----------

  private lerAcao(valor: unknown, caminho: Caminho): Acao | null {
    const chaves = ehMapa(valor) ? Object.keys(valor) : [];
    if (!ehMapa(valor) || chaves.length !== 1) {
      this.erro(caminho, "cada item de \"fazer\" deve ter uma operação só, como: - virar: horizontal");
      return null;
    }
    const operacao = chaves[0];
    const campos = valor[operacao];
    const aqui = [...caminho, operacao];
    if (!Object.hasOwn(CAMPOS, operacao)) {
      this.erro(aqui, `a operação "${operacao}" não existe${sugestao(operacao, Object.keys(CAMPOS))}`);
      return null;
    }

    const aceitos = CAMPOS[operacao];
    if (aceitos === null) return { operacao, campos, linha: this.linhaDe(aqui) };

    // Operações de um valor só.
    if (operacao === "virar" && !ehMapa(campos)) {
      this.umDe({ virar: campos }, "virar", ["horizontal", "vertical"], caminho);
      if (campos === undefined || campos === null) this.erro(aqui, '"virar" deve ser horizontal ou vertical');
      return { operacao, campos, linha: this.linhaDe(aqui) };
    }
    if (operacao === "ampliar") {
      this.referencia(campos, aqui);
      return { operacao, campos, linha: this.linhaDe(aqui) };
    }
    if (operacao === "desdobrar") {
      if (ehMapa(campos)) {
        this.campos(campos, ["linhas"], aqui);
        this.exigir(campos, "linhas", aqui, (v, c) => this.lista(v, c, (item, onde) => this.referencia(item, onde, "linha")));
      } else if (campos !== "todas") {
        this.lista(campos, aqui, (v, c) => {
          if (typeof v !== "string") this.erro(c, 'em "desdobrar" vão os nomes das dobras, como [aba_1, aba_2]');
        });
      }
      return { operacao, campos, linha: this.linhaDe(aqui) };
    }
    if (operacao === "desenhar") {
      this.lista(campos, aqui, (forma, c) => this.lerForma(forma, c));
      return { operacao, campos, linha: this.linhaDe(aqui) };
    }

    if (!ehMapa(campos)) {
      this.erro(aqui, `"${operacao}" precisa de campos, entre chaves`);
      return null;
    }
    this.campos(campos, aceitos, aqui);
    this.camposComuns(campos, aqui);

    if (operacao === "vincar" || operacao === "dobrar") this.lerDobra(operacao, campos, aqui);
    if (operacao === "virar") {
      this.exigir(campos, "peca", aqui);
      this.exigir(campos, "eixo", aqui);
      this.umDe(campos, "eixo", ["horizontal", "vertical"], aqui);
    }
    if (operacao === "encaixar") {
      this.lerDobra(operacao, campos, aqui);
      this.exigir(campos, "camadas", aqui);
      if (campos.bolso !== undefined) this.referencia(campos.bolso, [...aqui, "bolso"]);
    }
    if (operacao === "cortar") {
      this.exigir(campos, "linha", aqui, (v, c) => this.linha(v, c));
      this.exigir(campos, "pecas", aqui, (v, c) => {
        const nomes = Array.isArray(v) ? v.map(String) : [];
        if (nomes.length !== 2 || nomes[0] === nomes[1] || nomes.some((x) => !NOME_VALIDO.test(x))) {
          return this.erro(c, '"pecas" deve ter dois nomes diferentes, como [a, b]');
        }
        if (this.copias) return this.erro(c, "por enquanto, só dá para cortar uma vez");
        this.copias = new Set(nomes);
      });
    }
    if (operacao === "reversa" || operacao === "afundar") {
      this.lerDobra(operacao, campos, aqui);
      this.exigir(campos, "camadas", aqui);
      this.umDe(campos, "lado", ["dentro", "fora"], aqui);
    }
    if (operacao === "prega") {
      this.exigir(campos, "encostar_em", aqui, (v, c) => this.referencia(v, c, "linha"));
      this.exigir(campos, "tamanho", aqui);
      this.exigir(campos, "por_cima", aqui);
      this.umDe(campos, "por_cima", ["cima", "baixo", "esquerda", "direita"], aqui);
    }
    if (operacao === "girar") {
      this.exigir(campos, "angulo", aqui, (v, c) => {
        if (typeof v !== "number") this.erro(c, '"angulo" deve ser um número em graus');
      });
    }
    if (operacao === "repetir") this.lerRepetir(campos, aqui);
    if (operacao === "puxar") {
      this.exigir(campos, "aba", aqui, (v, c) => this.referencia(v, c));
      if (campos.abrindo !== undefined) this.lista(campos.abrindo, [...aqui, "abrindo"]);
    }
    if (operacao === "tubo") this.exigir(campos, "aba", aqui, (v, c) => this.referencia(v, c));
    if (operacao === "achatar" && campos.aba !== undefined) {
      this.exigir(campos, "aba", aqui, (v, c) => this.referencia(v, c));
      for (const sobra of ["canto", "tamanho", "camadas"]) {
        if (campos[sobra] !== undefined) this.erro([...aqui, sobra], `com "aba", o "achatar" não usa "${sobra}"`);
      }
    } else if (operacao === "achatar") {
      this.exigir(campos, "canto", aqui, (v, c) => this.referencia(v, c));
      this.exigir(campos, "tamanho", aqui);
    }
    if (operacao === "colapsar") {
      if (campos.parado !== undefined) this.referencia(campos.parado, [...aqui, "parado"], "ponto");
      for (const campo of ["vales", "montanhas", "abrir"]) {
        if (campo === "abrir" && campos.abrir === undefined) continue;
        this.exigir(campos, campo, aqui, (v, c) => this.lista(v, c, (item, onde) => {
          if (!ehMapa(item)) return this.referencia(item, onde, "linha");
          const { trecho, camada, ...linha } = item;
          if (trecho !== undefined) this.par(trecho, [...onde, "trecho"]);
          if (camada !== undefined && !(Number.isInteger(camada) && Number(camada) > 0)) {
            this.erro([...onde, "camada"], '"camada" conta da frente: use 1, 2, 3...');
          }
          if ("levar" in linha) {
            this.campos(linha, ["levar", "ate"], onde);
            for (const k of ["levar", "ate"]) this.exigir(linha, k, onde, (l, cl) => this.referencia(l, cl));
            return;
          }
          // Uma linha descrita, como em "dobrar", atravessa o modelo de ponta a ponta.
          if (["por", "em", "paralela"].some((k) => k in linha)) return this.linha(linha, onde);
          this.campos(linha, ["linha"], onde);
          this.exigir(linha, "linha", onde, (l, cl) => this.referencia(l, cl, "linha"));
        }));
      }
    }
    if (campos.quanto !== undefined && !lerPorcentagem(campos.quanto)) {
      this.erro([...aqui, "quanto"], '"quanto" deve ser uma porcentagem acima de 0%, como 60%');
    }
    if (operacao === "levantar" && campos.barra !== undefined) this.referencia(campos.barra, [...aqui, "barra"], "linha");
    if (operacao === "levantar" || operacao === "enrolar") {
      this.exigir(campos, "linha", aqui, (v, c) => this.referencia(v, c, "linha"));
    }
    if (campos.pontas !== undefined) this.porcentagem(campos.pontas, [...aqui, "pontas"]);
    if (operacao === "abrir") {
      this.exigir(campos, "eixo", aqui, (v, c) => this.linha(v, c));
      this.exigir(campos, "atras", aqui, (v, c) => this.referencia(v, c, "linha"));
    }
    if (operacao === "inflar") {
      if (campos.abrindo !== undefined) {
        this.lista(campos.abrindo, [...aqui, "abrindo"], (v, c) => this.referencia(v, c, "linha"));
        if (campos.sopro === undefined) this.erro([...aqui, "abrindo"], 'com "abrindo", diga por onde o ar entra, em "sopro"');
        if (campos.parados !== undefined) this.erro([...aqui, "parados"], 'com "abrindo", o motor acha sozinho o que fica parado. Tire "parados"');
      }
      if (campos.sopro !== undefined) this.referencia(campos.sopro, [...aqui, "sopro"], "ponto");
      if (campos.parados !== undefined) this.lista(campos.parados, [...aqui, "parados"], (v, c) => this.referencia(v, c, "linha"));
    }
    if (operacao === "marcar") {
      if (campos.vales === undefined && campos.montanhas === undefined) this.erro(aqui, 'diga o que marcar, em "vales" ou "montanhas"');
      for (const campo of ["vales", "montanhas"]) {
        if (campos[campo] !== undefined) this.lista(campos[campo], [...aqui, campo], (v, c) => this.referencia(v, c, "linha"));
      }
    }
    if (operacao === "posicionar") {
      this.exigir(campos, "peca", aqui);
      this.exigir(campos, "em", aqui, (v, c) => {
        if (!Array.isArray(v) || v.length !== 2 || v.some((x) => lerPorcentagem(x) === null)) {
          this.erro(c, '"em" é o meio da peça no modelo pronto, da esquerda e de cima, como [50%, 25%]');
        }
      });
      if (campos.angulo !== undefined && typeof campos.angulo !== "number") this.erro([...aqui, "angulo"], '"angulo" deve ser um número em graus');
      if (campos.virar !== undefined) this.umDe(campos, "virar", ["sim"], aqui);
    }
    if (operacao === "juntar") {
      this.exigir(campos, "peca", aqui);
      this.exigir(campos, "em", aqui);
    }
    for (const campo of operacao === "juntar" ? ["peca", "em"] : ["peca"]) {
      const copia = campos[campo];
      if (copia === undefined) continue;
      if (!this.copias) this.erro([...aqui, campo], `"${campo}" só funciona depois de "cortar", ou dentro de "montagem"`);
      else if (!this.copias.has(String(copia))) {
        this.erro([...aqui, campo], `não encontrei a peça "${copia}"${sugestao(String(copia), this.copias)}`);
      }
    }

    // O nome só vale daqui em diante, por isso é guardado no fim.
    if (campos.nome !== undefined) {
      const tipo = ["vincar", "dobrar", "reversa", "afundar", "encaixar"].includes(operacao) ? "linha" : "parte";
      this.batizar(campos.nome, tipo, campos.espelhar === "sim", [...aqui, "nome"]);
    }
    return { operacao, campos, linha: this.linhaDe(aqui) };
  }

  private exigir(mapa: Mapa, campo: string, caminho: Caminho, conferir?: (v: unknown, c: Caminho) => void) {
    if (mapa[campo] === undefined) this.erro(caminho, `faltou o campo "${campo}"`);
    else conferir?.(mapa[campo], [...caminho, campo]);
  }

  private camposComuns(campos: Mapa, caminho: Caminho) {
    this.umDe(campos, "tipo", ["vale", "montanha"], caminho);
    this.umDe(campos, "espelhar", ["sim", "nao"], caminho);

    const { camadas, tamanho, destino } = campos;
    const deTras = typeof camadas === "string" && /^[1-9]\d* de tras$/.test(camadas);
    if (deTras && !["dobrar", "vincar"].includes(String(caminho.at(-1)))) {
      this.erro([...caminho, "camadas"], 'contar as camadas "de tras" só funciona em "dobrar" e "vincar"');
    } else if (camadas !== undefined && camadas !== "todas" && camadas !== "ponta" && !deTras && !(Number.isInteger(camadas) && Number(camadas) > 0)) {
      this.erro([...caminho, "camadas"], '"camadas" deve ser um número a partir de 1, todas, ou contando por trás, como: 3 de tras');
    }
    if (camadas === "ponta") {
      if (!["dobrar", "reversa"].includes(String(caminho.at(-1)))) {
        this.erro([...caminho, "camadas"], '"camadas: ponta" só funciona em "dobrar" e "reversa"');
      } else if (campos.mover === undefined) this.erro([...caminho, "camadas"], 'com "camadas: ponta", diga em "mover" qual é a ponta, como canto.sup_dir');
    }
    if (tamanho !== undefined) {
      const lista = Array.isArray(tamanho) ? tamanho : [tamanho];
      if (lista.length > 2 || !lista.length || lista.some((t) => !lerPorcentagem(t))) {
        this.erro([...caminho, "tamanho"], '"tamanho" deve ser uma porcentagem, como 6%, ou duas, como [6%, 8%]');
      }
    }
    if (destino !== undefined) {
      const m = typeof destino === "string" && destino.match(/^entre (\d+) e (\d+)$/);
      if (!m || Number(m[2]) !== Number(m[1]) + 1) {
        this.erro([...caminho, "destino"], '"destino" deve ser entre duas camadas seguidas, como: entre 1 e 2');
      }
    }
  }

  private lerDobra(operacao: string, campos: Mapa, caminho: Caminho) {
    if (campos.refaz !== undefined) {
      this.referencia(campos.refaz, [...caminho, "refaz"], "linha");
      this.exigir(campos, "de", caminho, (v, c) => this.referencia(v, c));
      this.exigir(campos, "mover", caminho, (v, c) => this.referencia(v, c));
      return;
    }
    if (campos.entre !== undefined) this.par(campos.entre, [...caminho, "entre"]);
    const formas = [
      campos.levar !== undefined || campos.ate !== undefined,
      campos.linha !== undefined,
      campos.canto !== undefined,
    ].filter(Boolean).length;
    if (formas !== 1) {
      const levar = ["reversa", "afundar"].includes(operacao) ? "" : '"levar" e "ate", ';
      this.erro(caminho, `diga onde ${operacao === "reversa" ? "fazer a reversa" : operacao} de um jeito só: ${levar}"linha", ou "canto" e "tamanho"`);
    }

    if (campos.levar !== undefined || campos.ate !== undefined) {
      let levar: Tipo | null = null;
      let ate: Tipo | null = null;
      this.exigir(campos, "levar", caminho, (v, c) => (levar = this.referencia(v, c)));
      this.exigir(campos, "ate", caminho, (v, c) => (ate = this.referencia(v, c)));
      if (campos.por !== undefined) {
        this.referencia(campos.por, [...caminho, "por"], "ponto");
        if (levar === "linha" || ate === "ponto") this.erro(caminho, 'com "por", leve um ponto até uma linha');
      } else if (levar && ate && levar !== ate && levar !== "parte" && ate !== "parte") {
        this.erro(caminho, `"levar" é ${levar} e "ate" é ${ate}. Leve ponto até ponto, ou linha até linha`);
      }
    }
    if (campos.por !== undefined && campos.levar === undefined) this.erro([...caminho, "por"], '"por" só funciona junto com "levar" e "ate"');
    if (campos.linha !== undefined) {
      this.linha(campos.linha, [...caminho, "linha"]);
      if (operacao !== "vincar" && campos.mover === undefined && campos.aba === undefined) {
        this.erro(caminho, 'com "linha", diga também qual parte se move, em "mover"');
      }
    }
    if (campos.canto !== undefined) {
      this.referencia(campos.canto, [...caminho, "canto"]);
      this.exigir(campos, "tamanho", caminho);
    }
    if (campos.mover !== undefined) this.referencia(campos.mover, [...caminho, "mover"]);
    if (campos.aba !== undefined) this.referencia(campos.aba, [...caminho, "aba"]);
    if (campos.trecho !== undefined) this.par(campos.trecho, [...caminho, "trecho"]);
  }

  private lerRepetir(campos: Mapa, caminho: Caminho) {
    this.exigir(campos, "passos", caminho, (v, c) => {
      if (!Array.isArray(v) || !v.length) return this.erro(c, '"passos" deve ser uma lista, como [11, 13]');
      v.forEach((n, i) => {
        if (!this.passosLidos.has(Number(n))) {
          this.erro([...c, i], `não dá para repetir o passo ${n}, porque ele não existe antes deste`);
        }
      });
    });
    this.exigir(campos, "em", caminho, (v, c) => this.lista(v, c));
  }

  private lerForma(forma: unknown, caminho: Caminho) {
    const FORMAS: Record<string, string[]> = { circulo: ["raio"], poligono: [], curva: ["espessura"] };
    const tipo = ehMapa(forma) ? Object.keys(FORMAS).find((t) => forma[t] !== undefined) : undefined;
    if (!ehMapa(forma) || !tipo) {
      this.erro(caminho, "cada desenho deve ser um circulo, um poligono ou uma curva");
      return;
    }
    this.campos(forma, [tipo, "cor", ...FORMAS[tipo]], caminho);
    this.cor(forma, "cor", caminho);
    for (const campo of FORMAS[tipo]) this.exigir(forma, campo, caminho, (v, c) => this.porcentagem(v, c));
    const onde = [...caminho, tipo];
    const ponto = (v: unknown, c: Caminho) => {
      if (!Array.isArray(v) || v.length !== 2 || v.some((n) => lerPorcentagem(n) === null)) {
        this.erro(c, "o ponto deve ser [da esquerda, de cima], em porcentagem, como [40%, 10%]");
      }
    };
    const valor = forma[tipo];
    if (tipo === "circulo") return ponto(valor, onde);
    if (!Array.isArray(valor) || (tipo === "curva" ? valor.length !== 3 : valor.length < 3)) {
      return this.erro(onde, tipo === "curva" ? "a curva precisa de três pontos" : "o poligono precisa de três pontos ou mais");
    }
    valor.forEach((v, i) => ponto(v, [...onde, i]));
  }

  // ---------- referências ----------

  private referencia(valor: unknown, caminho: Caminho, esperado?: "ponto" | "linha"): Tipo | null {
    if (ehMapa(valor)) {
      if (esperado === "linha") {
        this.erro(caminho, "aqui precisa ser uma linha, e isto é um ponto");
        return null;
      }
      this.campos(valor, ["em", "a"], caminho);
      this.exigir(valor, "em", caminho, (v, c) => this.lugarEm(v, c));
      this.exigir(valor, "a", caminho, (v, c) => this.porcentagem(v, c));
      return "ponto";
    }
    if (typeof valor !== "string") {
      this.erro(caminho, "aqui precisa ser um ponto ou uma linha do papel");
      return null;
    }
    const r = conferirReferencia(valor.trim(), this.emCima, this.nomes);
    if ("erro" in r) {
      this.erro(caminho, r.erro);
      return null;
    }
    if (esperado && r.tipo !== "parte" && r.tipo !== esperado) {
      this.erro(caminho, `aqui precisa ser ${esperado === "linha" ? "uma linha" : "um ponto"}, e "${valor}" é ${r.tipo === "linha" ? "uma linha" : "um ponto"}`);
      return null;
    }
    return r.tipo;
  }

  private linha(valor: unknown, caminho: Caminho) {
    if (!ehMapa(valor)) {
      this.referencia(valor, caminho, "linha");
      return;
    }
    this.campos(valor, ["por", "paralela", "em", "a", "angulo"], caminho);
    if (valor.paralela !== undefined) {
      this.referencia(valor.paralela, [...caminho, "paralela"], "linha");
      this.exigir(valor, "por", caminho, (v, c) => this.referencia(v, c, "ponto"));
    } else if (valor.em !== undefined) {
      this.lugarEm(valor.em, [...caminho, "em"]);
      this.exigir(valor, "a", caminho, (v, c) => this.porcentagem(v, c));
      this.exigir(valor, "angulo", caminho);
    } else if (valor.angulo !== undefined) {
      this.exigir(valor, "por", caminho, (v, c) => this.referencia(v, c, "ponto"));
    } else {
      this.exigir(valor, "por", caminho, (v, c) => this.par(v, c, "ponto"));
    }
    if (valor.angulo !== undefined && typeof valor.angulo !== "number") {
      this.erro([...caminho, "angulo"], '"angulo" deve ser um número em graus');
    }
  }

  // Uma linha, ou dois pontos: [A, B].
  private lugarEm(valor: unknown, caminho: Caminho) {
    if (Array.isArray(valor)) this.par(valor, caminho, "ponto");
    else this.referencia(valor, caminho, "linha");
  }

  private par(valor: unknown, caminho: Caminho, esperado?: "ponto") {
    if (!Array.isArray(valor) || valor.length !== 2) {
      this.erro(caminho, "aqui precisam ser duas referências, como [A, B]");
      return;
    }
    // Num trecho cabe também uma porcentagem do comprimento da dobra.
    valor.forEach((v, i) => (!esperado && lerPorcentagem(v) !== null ? undefined : this.referencia(v, [...caminho, i], esperado)));
  }

  private lista(
    valor: unknown,
    caminho: Caminho,
    conferir: (v: unknown, c: Caminho) => void = (v, c) => this.referencia(v, c)
  ) {
    if (!Array.isArray(valor) || !valor.length) {
      this.erro(caminho, "aqui precisa ser uma lista, entre colchetes");
      return;
    }
    valor.forEach((v, i) => conferir(v, [...caminho, i]));
  }

  private porcentagem(valor: unknown, caminho: Caminho) {
    if (lerPorcentagem(valor) === null) this.erro(caminho, "aqui precisa ser uma porcentagem de 0% a 100%");
  }

  private batizar(nome: unknown, tipo: Tipo, espelhado: boolean, caminho: Caminho) {
    if (typeof nome !== "string" || !NOME_VALIDO.test(nome) || RESERVADOS.has(nome)) {
      this.erro(caminho, `"${nome}" não serve como nome. Use letras minúsculas sem acento, números e _`);
      return;
    }
    const nomes = [nome];
    if (espelhado) {
      const par = nome.endsWith("_esq") ? nome.replace(/_esq$/, "_dir") : nome.replace(/_dir$/, "_esq");
      if (par === nome) this.erro(caminho, `com "espelhar", o nome deve terminar em _esq ou _dir`);
      else nomes.push(par);
    }
    for (const n of nomes) {
      if (this.nomes.has(n)) this.erro(caminho, `o nome "${n}" já foi usado antes`);
      this.nomes.set(n, tipo);
    }
  }
}

export function lerAnimacao(texto: string): Leitura {
  // Sem aspas, o YAML trata a cor como comentário e o erro dele não ajuda.
  const semAspas = texto
    .split("\n")
    .flatMap((l, i) => (/^[^#"']*(?:"[^"]*"[^#"']*)*:\s+#[0-9a-f]{3,8}\b/i.test(l) ? [i + 1] : []));
  if (semAspas.length) {
    return {
      animacao: null,
      problemas: semAspas.map((linha) => ({
        nivel: "erro",
        linha,
        mensagem: 'a cor precisa de aspas, como "#1f7a55"',
      })),
    };
  }

  const linhas = new LineCounter();
  const doc = parseDocument(texto, { lineCounter: linhas });
  if (doc.errors.length) {
    // Só o primeiro: os seguintes costumam ser consequência dele.
    const [e] = doc.errors;
    const detalhe = e.message.split("\n")[0].replace(/ at line .*/, "");
    return {
      animacao: null,
      problemas: [
        {
          nivel: "erro",
          linha: linhas.linePos(e.pos[0]).line,
          mensagem: `o texto não está bem formado. Confira chaves, colchetes, aspas e recuo aqui e na linha de cima (${detalhe})`,
        },
      ],
    };
  }

  const leitor = new Leitor(doc, linhas);
  const animacao = leitor.ler(doc.toJS());
  const temErro = leitor.problemas.some((p) => p.nivel === "erro");
  return { animacao: temErro ? null : animacao, problemas: leitor.problemas };
}

export function descrever({ passo, peca, linha, mensagem }: Problema) {
  const onde = [
    peca && `peça ${peca}`,
    passo && `passo ${passo}`,
    linha && `linha ${linha}`,
  ].filter(Boolean);
  return onde.length ? `${onde.join(", ")}: ${mensagem}` : mensagem;
}
