// A lista de operações do formato. O leitor, o motor e o editor usam esta mesma.

// Campos de cada operação. As que estão com "null" ainda não têm os campos
// definidos na especificação: o leitor as reconhece, mas não confere o conteúdo.
export const CAMPOS: Record<string, string[] | null> = {
  vincar: ["levar", "ate", "por", "linha", "canto", "tamanho", "mover", "tipo", "camadas", "quanto", "trecho", "espelhar", "peca", "nome"],
  dobrar: ["levar", "ate", "por", "linha", "canto", "tamanho", "mover", "tipo", "camadas", "aba", "destino", "trecho", "espelhar", "peca", "nome"],
  prega: ["encostar_em", "tamanho", "por_cima", "camadas", "nome"],
  virar: ["peca", "eixo"],
  girar: ["angulo", "peca"],
  ampliar: [],
  repetir: ["passos", "em"],
  desenhar: [],
  puxar: ["aba", "abrindo"],
  achatar: ["aba", "canto", "tamanho", "camadas", "nome"],
  colapsar: ["vales", "montanhas", "abrir", "parado", "camadas", "nome"],
  juntar: ["peca", "em", "centro_com", "camadas"],
  posicionar: ["peca", "em", "angulo", "virar"],
  transformar: null,
  reversa: ["linha", "canto", "tamanho", "mover", "lado", "camadas", "peca", "nome"],
  cortar: ["linha", "pecas"],
  encaixar: ["levar", "ate", "linha", "mover", "camadas", "trecho", "bolso", "peca", "nome"],
  // Um canto com a beirada aberta entra como na reversa.
  afundar: ["linha", "canto", "tamanho", "mover", "camadas", "peca", "nome"],
  inflar: ["sopro", "quanto", "parados", "abrindo"],
  marcar: ["vales", "montanhas"],
  // Uma lista de nomes, "todas", ou as linhas da folha que abrem, em "linhas".
  desdobrar: [],
  abrir: ["eixo", "atras", "quanto"],
  armar_barco: ["quanto"],
  armar_caixa: ["pontas"],
  levantar: ["linha", "barra"],
  arredondar: ["quanto"],
  enrolar: ["linha"],
  afinar: ["linha", "mover", "cantos"],
  alargar: ["linha", "mover", "quanto"],
  tubo: ["aba", "quanto"],
};

// As que o motor já sabe animar.
export const ANIMADAS = new Set([
  "vincar", "dobrar", "prega", "virar", "girar", "ampliar", "puxar", "achatar", "colapsar", "reversa", "afundar", "cortar", "juntar", "posicionar", "encaixar", "inflar", "marcar", "desdobrar", "abrir", "armar_barco", "armar_caixa", "levantar", "arredondar", "enrolar", "afinar", "alargar", "tubo", "repetir", "desenhar",
]);

// Quando os passos de outra parte recomeçam do 1, soma 100 para cada um continuar único.
export function contador() {
  let [base, anterior] = [0, 0];
  return (n: number) => {
    if (n <= anterior) base += 100;
    anterior = n;
    return base + n;
  };
}
