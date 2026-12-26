// A lista de operações do formato. O leitor, o motor e o editor usam esta mesma.

// Campos de cada operação. As que estão com "null" ainda não têm os campos
// definidos na especificação: o leitor as reconhece, mas não confere o conteúdo.
export const CAMPOS: Record<string, string[] | null> = {
  vincar: ["levar", "ate", "linha", "canto", "tamanho", "mover", "tipo", "camadas", "trecho", "espelhar", "nome"],
  dobrar: ["levar", "ate", "linha", "canto", "tamanho", "mover", "tipo", "camadas", "aba", "destino", "espelhar", "nome"],
  prega: ["encostar_em", "tamanho", "por_cima", "camadas", "nome"],
  virar: [],
  girar: ["angulo", "peca"],
  ampliar: [],
  repetir: ["passos", "em"],
  desenhar: [],
  puxar: ["aba", "abrindo"],
  achatar: ["canto", "tamanho", "camadas", "nome"],
  colapsar: ["vales", "montanhas", "nome"],
  juntar: ["peca", "em", "centro_com"],
  transformar: null,
  reversa: ["linha", "canto", "tamanho", "mover", "lado", "camadas", "nome"],
  cortar: null,
  encaixar: null,
  afundar: null,
  inflar: null,
};

// As que o motor já sabe animar.
export const ANIMADAS = new Set([
  "vincar", "dobrar", "prega", "virar", "girar", "ampliar", "puxar", "achatar", "colapsar", "reversa", "repetir", "desenhar",
]);
