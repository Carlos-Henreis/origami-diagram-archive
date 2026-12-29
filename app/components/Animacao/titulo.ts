import type { Quadro } from "../../lib/dobras/roteiro";

// O nome de cada operação na tela, e no Short.
export function titulo({ acao, tipo }: Quadro) {
  const lado = tipo === "montanha" ? "mountain" : "valley";
  if (acao === "vincar") return `Fold and unfold (${lado})`;
  if (acao === "encaixar") return "Insert into pocket";
  if (acao === "dobrar") return tipo === "montanha" ? "Mountain fold" : "Valley fold";
  if (acao === "prega") return "Pleat fold";
  if (acao === "virar") return "Turn the paper over";
  if (acao === "girar") return "Rotate the model";
  if (acao === "puxar") return "Pull out the flap";
  if (acao === "achatar") return "Open and squash";
  if (acao === "cortar") return "Cut along the line";
  if (acao === "juntar") return "Place one piece on the other";
  if (acao === "copiar") return "Make another one";
  if (acao === "reunir") return "All the pieces, ready to assemble";
  if (acao === "posicionar") return "Put the piece in place";
  if (acao === "virarPeca") return "Turn one piece over";
  if (acao === "girarPeca") return "Rotate one piece";
  if (acao === "reversa") return "Inside reverse fold";
  if (acao === "afundar") return "Sink fold";
  if (acao === "colapsar") return "Collapse along the creases";
  if (acao === "inflar") return "Blow to inflate";
  if (acao === "marcar") return "Sharpen the creases";
  if (acao === "desdobrar") return "Unfold";
  if (acao === "abrir") return "Push the ends to open";
  if (acao === "levantar") return "Raise the side and close the ends";
  if (acao === "arredondar") return "Shape the rim into an oval";
  if (acao === "enrolar") return "Roll the rim inwards";
  if (acao === "afinar") return "Fold in thirds to make it thin";
  if (acao === "alargar") return "Refold the edge at an angle";
  if (acao === "tubo") return "Open the point into a tube";
  if (acao === "armar_caixa") return "Open the box and flatten the bottom";
  if (acao === "armar_barco") return "Pull the points apart";
  if (acao === "desenhar") return "Draw the details";
  return "Enlarged view";
}

// Num modelo de peças diferentes, cada parte conta os passos do 1.
export const numeroDoPasso = (passo: number) => passo % 100;
export const nomeDoPasso = (passo: number, parte?: string) => (parte ? `${parte}, step ${numeroDoPasso(passo)}` : `Step ${numeroDoPasso(passo)}`);
