// Formato dos arquivos de passos (src/content/animations/<slug>/animation.yaml).

export type Problema = {
  // "erro" barra a publicação; "aviso" só informa.
  nivel: "erro" | "aviso";
  mensagem: string;
  passo?: number;
  peca?: string;
  // Linha do arquivo, contando de 1.
  linha?: number;
};

export type Papel = {
  // Largura e altura, com o lado menor valendo 1.
  largura: number;
  altura: number;
  emCima: "lado" | "ponta";
  frente: string;
  verso: string;
  // O lado menor do papel, comparado com o da folha inteira. Sem ele, vale 1.
  tamanho?: number;
};

export type Acao = {
  operacao: string;
  // Os campos como estão no arquivo, já conferidos.
  campos: unknown;
  linha?: number;
};

export type Passo = {
  n: number;
  texto?: string;
  fazer: Acao[];
};

export type Peca = {
  // Como a parte dela se chama na tela.
  titulo?: string;
  papel: Papel;
  passos: Passo[];
};

export type Animacao = {
  fundo?: string;
  // Modelos de uma folha só têm uma peça, chamada "unica".
  pecas: Record<string, Peca>;
  montagem?: {
    titulo?: string;
    // Nome da cópia -> nome da peça.
    usar: Record<string, string>;
    // Cópias feitas de um papel de outro tamanho.
    tamanhos: Record<string, number>;
    passos: Passo[];
  };
};

export type Leitura = {
  // null quando há algum erro.
  animacao: Animacao | null;
  problemas: Problema[];
};
