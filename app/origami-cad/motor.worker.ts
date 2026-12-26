import { descrever } from "../lib/dobras/leitor";
import { compactar, montarRoteiro, type Roteiro } from "../lib/dobras/roteiro";

export type Aviso = { nivel: "erro" | "aviso"; texto: string; linha?: number };
export type Resposta = { roteiro: Roteiro | null; avisos: Aviso[] };

// Calcula as dobras fora da tela, para a digitação não travar.
self.onmessage = ({ data }: MessageEvent<string>) => {
  let resposta: Resposta;
  try {
    const { roteiro, parcial, problemas } = montarRoteiro(data);
    const serve = roteiro ?? parcial;
    resposta = {
      roteiro: serve?.quadros.length ? compactar(serve) : null,
      avisos: problemas.map((p) => ({ nivel: p.nivel, texto: descrever(p), linha: p.linha })),
    };
  } catch {
    resposta = {
      roteiro: null,
      avisos: [{ nivel: "erro", texto: "o motor falhou com este arquivo. É um defeito dele, não do seu texto" }],
    };
  }
  self.postMessage(resposta);
};
