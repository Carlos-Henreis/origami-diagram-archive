import type { Papel } from "./tipos";

// Nesta etapa o leitor só confere se cada referência existe. Saber onde ela
// fica no papel é trabalho da geometria.

export type Tipo = "ponto" | "linha" | "parte";

export const CANTOS = {
  ponta: ["topo", "direita", "base", "esquerda"],
  lado: ["sup_esq", "sup_dir", "inf_esq", "inf_dir"],
};
export const BORDAS = {
  ponta: ["sup_esq", "sup_dir", "inf_esq", "inf_dir"],
  lado: ["topo", "direita", "base", "esquerda"],
};

export const NOME_VALIDO = /^[a-z][a-z0-9_]*$/;
export const RESERVADOS = new Set(["canto", "borda", "centro", "x", "todas"]);

// Distância entre duas palavras, para sugerir o nome certo em erros de digitação.
function distancia(a: string, b: string) {
  let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    for (let j = 1; j <= b.length; j++) {
      atual[j] = Math.min(
        anterior[j] + 1,
        atual[j - 1] + 1,
        anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    anterior = atual;
  }
  return anterior[b.length];
}

export function sugestao(palavra: string, opcoes: Iterable<string>) {
  let melhor = "";
  let menor = 3;
  for (const opcao of opcoes) {
    const d = distancia(palavra, opcao);
    if (d < menor && d < palavra.length) [melhor, menor] = [opcao, d];
  }
  return melhor ? `. Você quis dizer "${melhor}"?` : "";
}

export type Resultado = { tipo: Tipo } | { erro: string };

export function conferirReferencia(
  texto: string,
  emCima: Papel["emCima"],
  nomes: Map<string, Tipo>
): Resultado {
  const lados = texto.split(/\s+x\s+/);
  if (lados.length > 2) {
    return { erro: `"${texto}" cruza mais de duas linhas` };
  }
  if (lados.length === 2) {
    for (const lado of lados) {
      const r = conferirReferencia(lado, emCima, nomes);
      if ("erro" in r) return r;
      if (r.tipo === "ponto") {
        return { erro: `em "${texto}", "${lado}" é um ponto, e só linhas se cruzam` };
      }
    }
    return { tipo: "ponto" };
  }

  if (texto === "centro") return { tipo: "ponto" };

  const [base, parte, sobra] = texto.split(".");
  if (sobra !== undefined) return { erro: `não entendi a referência "${texto}"` };

  if (base === "canto" || base === "borda") {
    const opcoes = (base === "canto" ? CANTOS : BORDAS)[emCima];
    if (parte && opcoes.includes(parte)) {
      return { tipo: base === "canto" ? "ponto" : "linha" };
    }
    return {
      erro: `"${texto}" não existe com "em_cima: ${emCima}". Use ${opcoes
        .map((o) => `${base}.${o}`)
        .join(", ")}`,
    };
  }

  const tipo = nomes.get(base);
  if (!tipo) {
    return { erro: `não encontrei "${base}"${sugestao(base, nomes.keys())}` };
  }
  // As partes de uma dobra (ponta_cima.dir) podem ser ponto ou linha.
  return { tipo: parte ? "parte" : tipo };
}
