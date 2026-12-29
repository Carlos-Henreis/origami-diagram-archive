import { ANIMADAS, CAMPOS, contador } from "./operacoes";
import { BORDAS, CANTOS } from "./referencias";

// O que pode vir no ponto em que se está escrevendo. Lê o texto por conta
// própria, porque no meio da digitação o YAML quase nunca está inteiro.

export type Opcao = {
  rotulo: string;
  grupo: "operacao" | "campo" | "papel" | "nome" | "valor";
  detalhe?: string;
  // Texto que entra, quando é diferente do rótulo. ${} marca onde continuar.
  modelo?: string;
};
export type Sugestoes = { de: number; opcoes: Opcao[] };

const MODELOS: Record<string, [modelo: string, detalhe: string]> = {
  vincar: ["vincar: { levar: ${}, ate: ${}, nome: ${} }", "dobra e abre"],
  dobrar: ["dobrar: { levar: ${}, ate: ${}, camadas: ${} }", "dobra e deixa dobrado"],
  prega: ["prega: { encostar_em: ${}, tamanho: ${}, por_cima: ${}, camadas: ${}, nome: ${} }", "sanfona"],
  virar: ["virar: ${}", "vira o papel"],
  girar: ["girar: { angulo: ${} }", "gira no plano, em graus"],
  ampliar: ["ampliar: ${}", "aproxima a câmera"],
  repetir: ["repetir: { passos: [${}], em: [${}] }", "refaz passos em outro lugar"],
  desenhar: ['desenhar:\n    - { circulo: [${50%}, ${50%}], raio: ${3%}, cor: "${#1a1a1a}" }', "rosto, botões"],
  puxar: ["puxar: { aba: ${}, abrindo: [${}] }", "puxa uma aba para fora"],
  achatar: ["achatar: { canto: ${}, tamanho: [${6%}, ${12%}] }", "abre e achata a prega"],
  cortar: ["cortar: { linha: ${}, pecas: [${a}, ${b}] }", "corta a folha em duas"],
  posicionar: ["posicionar: { peca: ${}, em: [${}, ${}], angulo: ${} }", "leva a peça ao lugar dela no modelo pronto"],
  juntar: ["juntar: { peca: ${}, em: ${} }", "põe uma peça sobre a outra"],
  encaixar: ["encaixar: { peca: ${}, linha: ${}, mover: ${}, camadas: ${}, bolso: ${} }", "dobra e enfia no bolso"],
  afundar: ["afundar: { linha: ${}, mover: ${}, camadas: ${} }", "empurra um canto para dentro"],
  reversa: ["reversa: { linha: ${}, mover: ${}, camadas: ${} }", "a ponta entra no meio das camadas"],
  inflar: ["inflar: { quanto: ${100%}, parados: [${}] }", "sopra a bolsa de ar"],
  marcar: ["marcar: { vales: [${}], montanhas: [${}] }", "afia os vincos depois do sopro"],
  desdobrar: ["desdobrar: [${}]", "volta dobras, e deixa o vinco"],
  abrir: ["abrir: { eixo: ${}, atras: ${}, quanto: ${50%} }", "empurra as pontas e abre"],
  levantar: ["levantar: { linha: ${}, barra: ${} }", "sobe a parede e fecha as pontas"],
  arredondar: ["arredondar: { quanto: ${100%} }", "a boca da cesta vira oval"],
  enrolar: ["enrolar: { linha: ${} }", "enrola a borda para dentro"],
  afinar: ["afinar: { linha: { por: ${}, angulo: 0 }, mover: ${} }", "dobra uma ponta comprida em três, e a boca continua larga"],
  alargar: ["alargar: { linha: { por: ${}, angulo: 0 }, mover: ${} }", "refaz a lombada na diagonal, e a ponta abre"],
  tubo: ["tubo: { aba: ${} }", "abre uma ponta invertida num tubo"],
  armar_caixa: ["armar_caixa: { pontas: ${90%} }", "abre a boca, achata o fundo e abre as pontas"],
  armar_barco: ["armar_barco: { quanto: ${80%} }", "puxa as pontas do losango"],
  colapsar: ["colapsar: { vales: [${}], montanhas: [${}] }", "fecha vários vincos juntos"],
};

const DETALHES: Record<string, string> = {
  levar: "o que se move",
  ate: "onde encosta",
  linha: "onde fica o vinco",
  canto: "quina dobrada no olho",
  tamanho: "% do lado menor da folha",
  mover: "a parte que se move",
  tipo: "vale ou montanha",
  camadas: "quantas camadas pega",
  aba: "uma aba com nome",
  destino: "entre quais camadas fica",
  trecho: "marca só um pedaço",
  espelhar: "repete do outro lado",
  nome: "para usar depois",
  por: "ponto por onde passa",
  paralela: "vinco de referência",
  em: "a linha de apoio",
  a: "% ao longo da linha",
  angulo: "graus, 0 é deitado",
  proporcao: "largura:altura",
  em_cima: "como a folha começa",
  frente: "cor virada para você",
  verso: "cor de trás",
  fundo: "cor atrás do papel",
  fazer: "as dobras do passo",
  texto: "legenda para o visitante",
  n: "número do passo no PDF",
  encostar_em: "linha onde a prega encosta",
  por_cima: "lado que fica na frente",
  peca: "em qual peça mexer",
  pecas: "nomes das duas partes",
  sopro: "por onde soprar",
  quanto: "até onde ir",
  parados: "abas que não enchem",
  bolso: "a aba que cobre a ponta",
  eixo: "a linha do meio",
  atras: "uma aba das costas",
};

const VALORES: Record<string, string[]> = {
  tipo: ["vale", "montanha"],
  espelhar: ["sim"],
  camadas: ["todas", "1", "2", "4", "2 de tras", "ponta"],
  por_cima: ["cima", "baixo", "esquerda", "direita"],
  destino: ["entre 1 e 2", "entre 2 e 3"],
  virar: ["horizontal", "vertical"],
  eixo: ["horizontal", "vertical"],
  lado: ["dentro"],
  em_cima: ["lado", "ponta"],
  proporcao: ['"1:1"', '"1:2"', '"2:1"', '"1:√2"'],
  tamanho: ["5%", "10%", "15%"],
  a: ["25%", "50%", "75%"],
  quanto: ["100%", "75%", "50%"],
  angulo: ["45", "90", "135", "180"],
};

const SO_LINHA = new Set(["paralela", "encostar_em", "vales", "montanhas", "linha", "parados"]);
const REFERENCIAS = new Set([
  "levar",
  "ate",
  "mover",
  "canto",
  "trecho",
  "por",
  "em",
  "aba",
  "bolso",
  "sopro",
  "abrindo",
  "ampliar",
  "atras",
  ...SO_LINHA,
]);

// Listas de referências que também podem ser escritas uma por linha.
const LISTAS = new Set(["vales", "montanhas", "abrir", "abrindo", "em", "parados", "desdobrar"]);

type Bloco = { abre: "{" | "["; chave: string | null; atual: string | null; usadas: Set<string>; inicio: number };
type Lugar = { caminho: string[]; papel: "chave" | "valor"; campo: string | null; usadas: Set<string>; trecho: string };

const LINHA = /^(\s*)((?:-\s+)*)([a-z_]+)?(:)?/;

// As chaves em volta desta linha, de fora para dentro.
function emVolta(linhas: string[], i: number): string[] {
  const [, recuo, tracos] = linhas[i].match(LINHA)!;
  let limite = recuo.length;
  let ehItem = tracos !== "";
  const caminho: string[] = [];
  for (let k = i - 1; k >= 0 && (limite > 0 || ehItem); k--) {
    const [, r, t, chave, dois] = linhas[k].match(LINHA)!;
    if (!chave || !dois) continue;
    const coluna = r.length + t.length;
    if (coluna < limite || (ehItem && !t && coluna === limite)) {
      caminho.unshift(chave);
      limite = r.length;
      ehItem = t !== "";
    }
  }
  return caminho;
}

function achar(texto: string, pos: number): Lugar | null {
  const linhas = texto.slice(0, pos).split("\n");
  const ultima = linhas.length - 1;
  // Um item de lista ou uma chave sem recuo sempre começa fora de chaves e colchetes.
  let primeira = ultima;
  while (primeira > 0 && !/^(\s*-\s|\S)/.test(linhas[primeira])) primeira--;

  const pilha: Bloco[] = [];
  let aspas: string | null = null;
  let solta: string | null = null;
  let onde = primeira;
  let coluna = 0;
  for (let i = primeira; i <= ultima; i++) {
    const l = linhas[i];
    if (!pilha.length) solta = null;
    let palavra = "";
    for (let c = 0; c < l.length; c++) {
      const x = l[c];
      if (aspas) {
        if (x === aspas) aspas = null;
        continue;
      }
      const topo = pilha.at(-1);
      if (x === '"' || x === "'") aspas = x;
      else if (x === "#" && (c === 0 || /\s/.test(l[c - 1]))) {
        if (i === ultima) return null;
        break;
      } else if (x === "{" || x === "[") {
        if (!topo) onde = i;
        pilha.push({ abre: x, chave: topo ? topo.atual : solta, atual: null, usadas: new Set(), inicio: c + 1 });
        coluna = c + 1;
      } else if (x === "}" || x === "]") {
        pilha.pop();
        coluna = c + 1;
      } else if (x === ",") {
        if (topo) topo.atual = null;
        coluna = c + 1;
      } else if (x === ":" && /^(\s|$)/.test(l.slice(c + 1, c + 2))) {
        if (topo?.abre === "{") {
          topo.atual = palavra;
          topo.usadas.add(palavra);
        } else if (!topo) solta = palavra;
        coluna = c + 1;
      }
      palavra = /[a-z_]/.test(x) ? palavra + x : "";
    }
    if (i < ultima) coluna = 0;
  }
  const linha = linhas[ultima];
  if (aspas) return null;

  const topo = pilha.at(-1);
  if (topo) {
    const caminho = [...emVolta(linhas, onde), ...pilha.map((b) => b.chave).filter((c) => c !== null)];
    // O que já existe depois do cursor, até fechar.
    let fundo = 0;
    for (const [m] of texto.slice(pos).matchAll(/[{[\]}]|[a-z_]+:|\n\s*- /g)) {
      if (m === "{" || m === "[") fundo++;
      else if (m === "}" || m === "]") {
        if (fundo-- === 0) break;
      } else if (m.startsWith("\n")) break;
      else if (fundo === 0) topo.usadas.add(m.slice(0, -1));
    }
    const chave = topo.abre === "{" && topo.atual === null;
    return {
      caminho,
      papel: chave ? "chave" : "valor",
      campo: topo.abre === "{" ? topo.atual : (caminho.at(-1) ?? null),
      usadas: topo.usadas,
      trecho: linha.slice(coluna),
    };
  }

  const caminho = emVolta(linhas, ultima);
  const [tudo, recuo, tracos] = linha.match(/^(\s*)((?:-\s+)*)/)!;
  if (solta !== null) return { caminho, papel: "valor", campo: solta, usadas: new Set(), trecho: linha.slice(coluna) };
  const lista = caminho.at(-1);
  if (tracos && lista && LISTAS.has(lista))
    return { caminho, papel: "valor", campo: lista, usadas: new Set(), trecho: linha.slice(tudo.length) };
  // As irmãs desta chave, nas linhas de cima e de baixo.
  const usadas = new Set<string>();
  const minha = recuo.length + tracos.length;
  const todas = texto.split("\n");
  const percorrer = (passo: 1 | -1) => {
    if (passo === -1 && tracos) return;
    for (let k = ultima + passo; k >= 0 && k < todas.length; k += passo) {
      if (!todas[k].trim()) continue;
      const [, r, t, chave, dois] = todas[k].match(LINHA)!;
      if (passo === 1 && r.length < minha) return;
      if (r.length + t.length < minha) return;
      if (r.length + t.length === minha && chave && dois) usadas.add(chave);
      if (t && r.length < minha) return;
    }
  };
  percorrer(-1);
  percorrer(1);
  return { caminho, papel: "chave", campo: null, usadas, trecho: linha.slice(tudo.length) };
}

// Os nomes dados antes deste ponto, com a operação que criou cada um.
function nomesAte(texto: string, pos: number) {
  const nomes = new Map<string, string>();
  const partes = texto.slice(0, pos).split(/^(?=\s*- )/m);
  for (const parte of partes.slice(0, -1)) {
    const operacao = parte.match(/^\s*- ([a-z]+):/)?.[1];
    const nome = parte.match(/\bnome:\s*([a-z][a-z0-9_]*)/)?.[1];
    if (!operacao || !nome) continue;
    nomes.set(nome, operacao);
    if (/\bespelhar:\s*sim\b/.test(parte)) {
      nomes.set(
        nome.replace(/_(esq|dir)$/, (_, l) => (l === "esq" ? "_dir" : "_esq")),
        operacao,
      );
    }
  }
  return nomes;
}

function partesDe(operacao: string | undefined) {
  if (operacao === "prega") return ["esq", "dir", "ombro_esq", "ombro_dir"];
  const pontas = ["esq", "dir", "cima", "baixo"];
  return ["dobrar", "reversa", "afundar"].includes(operacao ?? "") ? ["ponta", ...pontas] : pontas;
}

function referencias(texto: string, pos: number, campo: string, trecho: string, palavra: string): Opcao[] {
  const nomes = nomesAte(texto, pos);
  const emCima = /\bem_cima:\s*ponta\b/.test(texto) ? "ponta" : "lado";
  const antes = trecho.slice(0, trecho.length - palavra.length);
  const cruza = /\sx\s+$/.test(antes);
  if (antes.trim() && !cruza)
    return [{ rotulo: "x", grupo: "valor", detalhe: "onde duas linhas se cruzam", modelo: "x ${}" }];

  const ponto = palavra.indexOf(".");
  if (ponto > 0) {
    const base = palavra.slice(0, ponto);
    const partes =
      base === "canto"
        ? CANTOS[emCima]
        : base === "borda"
          ? BORDAS[emCima]
          : nomes.has(base)
            ? partesDe(nomes.get(base))
            : [];
    return partes.map((p) => ({
      rotulo: `${base}.${p}`,
      grupo: base === "canto" || base === "borda" ? "papel" : "nome",
    }));
  }

  const dados: Opcao[] = [...nomes]
    .reverse()
    .map(([rotulo, operacao]) => ({ rotulo, grupo: "nome", detalhe: operacao }));
  if (campo === "aba" || campo === "bolso" || campo === "abrindo" || campo === "atras" || campo === "desdobrar") return dados.filter((o) => o.detalhe === "dobrar");
  const bordas = BORDAS[emCima].map((b): Opcao => ({ rotulo: `borda.${b}`, grupo: "papel" }));
  if (cruza || SO_LINHA.has(campo)) {
    const formas: Opcao[] =
      campo === "linha" && !cruza
        ? [
            { rotulo: "{ por: [A, B] }", grupo: "valor", detalhe: "por dois pontos", modelo: "{ por: [${}, ${}] }" },
            {
              rotulo: "{ paralela: … }",
              grupo: "valor",
              detalhe: "paralela a um vinco",
              modelo: "{ paralela: ${}, por: ${} }",
            },
            {
              rotulo: "{ angulo: … }",
              grupo: "valor",
              detalhe: "por um ponto, num ângulo",
              modelo: "{ por: ${}, angulo: ${} }",
            },
          ]
        : [];
    return [...dados, ...bordas, ...formas];
  }
  const cantos = CANTOS[emCima].map((c): Opcao => ({ rotulo: `canto.${c}`, grupo: "papel" }));
  return [...dados, ...cantos, ...bordas, { rotulo: "centro", grupo: "papel" }];
}

function chaves(lugar: Lugar, tracoAntes: boolean): Opcao[] {
  const { caminho, usadas } = lugar;
  const pai = caminho.at(-1);
  const campos = (lista: string[]) =>
    lista
      .filter((c) => !usadas.has(c))
      .map((c): Opcao => ({ rotulo: c, grupo: "campo", detalhe: DETALHES[c], modelo: `${c}: \${}` }));

  if (pai === undefined) return campos(["papel", "cena", "passos"]);
  if (pai === "papel") return campos(["proporcao", "em_cima", "frente", "verso"]);
  if (pai === "cena") return campos(["fundo"]);
  if (pai === "passos") {
    if (usadas.size) return campos(["n", "texto", "fazer"]);
    return [
      {
        rotulo: "n",
        grupo: "campo",
        detalhe: "um passo novo",
        modelo: `${tracoAntes ? "" : "- "}n: \${}\n  fazer:\n    - \${}`,
      },
    ];
  }
  if (pai === "fazer") {
    return Object.keys(CAMPOS).map((op): Opcao => {
      const [modelo, detalhe] = MODELOS[op] ?? [`${op}: \${}`, ""];
      return {
        rotulo: op,
        grupo: "operacao",
        detalhe: ANIMADAS.has(op) ? detalhe : "o motor ainda não anima",
        modelo: (tracoAntes ? "" : "- ") + modelo,
      };
    });
  }
  if (pai === "linha" && caminho.length > 1) return campos(["por", "paralela", "em", "a", "angulo"]);
  if (pai === "vales" || pai === "montanhas") return campos(["linha", "trecho"]);
  if (pai === "desenhar") return campos(["circulo", "poligono", "curva", "raio", "espessura", "cor"]);
  const lista = Object.hasOwn(CAMPOS, pai) ? CAMPOS[pai] : null;
  if (lista) {
    // Só existe um jeito de dizer onde dobrar por vez.
    const jeito = ["levar", "linha", "canto"].find((c) => usadas.has(c));
    const fora = new Set(["levar", "ate", "linha", "canto", "tamanho"]);
    const cabem: Record<string, string[]> = { levar: ["ate"], linha: [], canto: ["tamanho"] };
    const dobra = ["vincar", "dobrar", "reversa", "afundar", "encaixar"].includes(pai);
    return campos(lista.filter((c) => !dobra || !jeito || !fora.has(c) || cabem[jeito].includes(c)));
  }
  // Sobra um ponto no meio de uma linha: { em: borda.topo, a: 30% }.
  return REFERENCIAS.has(pai) ? campos(["em", "a"]) : [];
}

export function sugerir(texto: string, pos: number, pedido = false): Sugestoes | null {
  const lugar = achar(texto, pos);
  if (!lugar) return null;
  const palavra = lugar.trecho.match(/[\p{L}\d_.%]*$/u)![0];
  const de = pos - palavra.length;
  const linha = texto.slice(texto.lastIndexOf("\n", pos - 1) + 1, pos);
  const traco = /^\s*-\s+/.test(linha);
  let opcoes: Opcao[];

  if (lugar.papel === "chave") {
    if (lugar.trecho.trim() !== palavra) return null;
    // Numa linha vazia, só aparece se for pedido.
    if (!palavra && !linha.trim() && !pedido) return null;
    opcoes = chaves(lugar, traco);
  } else {
    const campo = lugar.campo ?? "";
    const naLista = lugar.caminho.includes("repetir");
    if (naLista && campo === "passos") {
      opcoes = [...texto.slice(0, de).matchAll(/^\s*- n:\s*(\d+)/gm)]
        .slice(0, -1)
        .map(([, n]) => ({ rotulo: n, grupo: "valor" }));
    } else if (campo === "peca" || (campo === "em" && lugar.caminho.includes("juntar"))) {
      const nomes = texto.match(/\bpecas:\s*\[([^\]]*)\]/)?.[1] ?? "";
      opcoes = nomes
        .split(",")
        .map((n) => n.trim())
        .filter(Boolean)
        .map((n) => ({ rotulo: n, grupo: "nome", detalhe: "peça" }));
    } else if (campo === "camadas" || !REFERENCIAS.has(campo)) {
      if (lugar.trecho.trim() !== palavra) return null;
      opcoes = (VALORES[campo] ?? []).map((v) => ({ rotulo: v, grupo: "valor" }));
    } else opcoes = referencias(texto, de, campo, lugar.trecho, palavra);
  }
  const servem = opcoes.filter((o) => o.modelo || o.rotulo !== palavra);
  return servem.length ? { de, opcoes } : null;
}

// Onde cada passo começa e termina no texto, em linhas contadas de 1.
export function trechosDosPassos(texto: string) {
  const linhas = texto.split("\n");
  const passos: { n: number; de: number; ate: number }[] = [];
  // Cada parte começa a contar de novo, e o motor soma 100 para não confundir.
  const contar = contador();
  linhas.forEach((l, i) => {
    const n = l.match(/^\s*-\s+n:\s*(\d+)/);
    if (n) passos.push({ n: contar(Number(n[1])), de: i + 1, ate: i + 1 });
    else if (passos.length && l.trim() && !/^\s*#/.test(l) && /^\s/.test(l)) passos.at(-1)!.ate = i + 1;
  });
  return passos;
}
