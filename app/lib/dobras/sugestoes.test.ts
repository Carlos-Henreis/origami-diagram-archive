import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sugerir, trechosDosPassos } from "./sugestoes";

const INICIO = `papel: { proporcao: "1:2", em_cima: lado, frente: "#ffffff", verso: "#e79ab0" }
passos:
  - n: 1
    fazer:
      - vincar: { levar: borda.topo, ate: borda.direita, nome: d1 }
      - vincar: { levar: borda.esquerda, ate: d1, nome: q_esq, espelhar: sim }
      - dobrar: { levar: borda.topo, ate: d1, camadas: 1, nome: aba_topo }
  - n: 2
    fazer:
`;
// "|" marca o cursor.
const em = (texto: string, pedido = false) => {
  const tudo = INICIO + texto;
  const pos = tudo.indexOf("|");
  return sugerir(tudo.replace("|", ""), pos, pedido)?.opcoes.map((o) => o.rotulo) ?? [];
};

test("sugere operações dentro de fazer", () => {
  assert.ok(em("      - |").includes("dobrar"));
  assert.ok(em("      - do|").includes("dobrar"));
  assert.ok(em("      |", true).includes("vincar"));
  assert.deepEqual(em("      |"), []);
});

test("sugere só os campos que ainda cabem", () => {
  const campos = em("      - dobrar: { levar: d1, | }");
  assert.ok(campos.includes("ate") && campos.includes("camadas"));
  assert.ok(!campos.includes("levar") && !campos.includes("linha") && !campos.includes("canto"));
  assert.ok(!em("      - dobrar: { |, camadas: 2 }").includes("camadas"));
});

test("sugere nomes já dados, o par do espelho e as partes do papel", () => {
  const refs = em("      - vincar: { levar: | }");
  for (const r of ["d1", "q_esq", "q_dir", "borda.topo", "canto.sup_esq", "centro"]) assert.ok(refs.includes(r), r);
  assert.ok(!em("      - vincar: { linha: { paralela: | } }").includes("centro"));
  assert.ok(em("      - vincar: { levar: d1 x | }").includes("q_esq"));
  assert.deepEqual(em("      - vincar: { levar: d1 | }"), ["x"]);
  assert.deepEqual(em("      - puxar: { aba: | }"), ["aba_topo"]);
  assert.ok(em("      - dobrar: { mover: aba_topo.| }").includes("aba_topo.ponta"));
});

test("não sugere um nome antes de ele existir", () => {
  const texto = INICIO.replace("levar: borda.topo, ate: borda.direita", "levar: , ate: borda.direita");
  const pos = texto.indexOf("levar: ,") + 7;
  assert.ok(!sugerir(texto, pos)!.opcoes.some((o) => o.rotulo === "d1"));
});

test("sugere valores e entende blocos com recuo", () => {
  assert.deepEqual(em("      - dobrar: { tipo: | }"), ["vale", "montanha"]);
  assert.deepEqual(em("      - virar: |"), ["horizontal", "vertical"]);
  assert.deepEqual(em("      - repetir: { passos: [|"), ["1"]);
  assert.ok(em("      - colapsar:\n          vales:\n            - |").includes("d1"));
  assert.ok(em("      - colapsar:\n          vales: [d1, |").includes("q_dir"));
  assert.deepEqual(em("      - colapsar:\n          vales: [d1]\n          m|"), ["montanhas", "abrir", "parado", "camadas", "nome"]);
  assert.deepEqual(em("      # comentário |"), []);
});

test("no gato, toda referência escrita está entre as sugestões", () => {
  const texto = readFileSync("src/content/animations/sitting-cat-origami-diagram/animation.yaml", "utf8");
  for (const m of texto.matchAll(/\b(?:levar|ate|canto|mover|paralela|aba): ([a-z][\w.]*)/g)) {
    const pos = m.index + m[0].length;
    const inicio = pos - m[1].length;
    const corte = m[1].includes(".") ? inicio + m[1].indexOf(".") + 1 : inicio;
    const antes = texto.slice(0, corte) + texto.slice(pos);
    assert.ok(sugerir(antes, corte)?.opcoes.some((o) => o.rotulo === m[1]), m[0]);
  }
});

test("acha as linhas de cada passo", () => {
  assert.deepEqual(trechosDosPassos(INICIO), [
    { n: 1, de: 3, ate: 7 },
    { n: 2, de: 8, ate: 9 },
  ]);
});

test("sugere as peças, os bolsos e o eixo depois do corte", () => {
  const corte = "      - cortar: { linha: d1, pecas: [a, b] }\n";
  assert.deepEqual(em(corte + "      - virar: { peca: | }"), ["a", "b"]);
  assert.deepEqual(em(corte + "      - virar: { peca: a, eixo: | }"), ["horizontal", "vertical"]);
  assert.deepEqual(em(corte + "      - juntar: { peca: a, em: | }"), ["a", "b"]);
  assert.deepEqual(em(corte + "      - encaixar: { bolso: | }"), ["aba_topo"]);
});

test("inflar e marcar sugerem campos e nomes", () => {
  assert.deepEqual(em("      - inflar: { |"), ["sopro", "quanto", "parados", "abrindo"]);
  assert.ok(em("      - marcar:\n          vales: [|").includes("d1"));
});
