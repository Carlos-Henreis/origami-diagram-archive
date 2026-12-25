import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { descrever, lerAnimacao } from "./leitor";

const PAPEL = 'papel: { proporcao: "1:1", em_cima: ponta, frente: "#1f7a55", verso: "#ffffff" }';

// Monta um arquivo com um passo por item. Cada item é a lista de operações do passo.
const arquivo = (...passos: string[][]) =>
  [PAPEL, "passos:", ...passos.flatMap((ops, i) => [`  - n: ${i + 1}`, "    fazer:", ...ops.map((o) => `      - ${o}`)])].join("\n");

const erros = (texto: string) =>
  lerAnimacao(texto).problemas.filter((p) => p.nivel === "erro").map(descrever);

const V2 = "vincar: { levar: canto.topo, ate: centro, nome: v2 }";

for (const slug of ["christmas-origami-snowman", "sitting-cat-origami-diagram"]) {
  test(`${slug} não tem erros`, () => {
    const texto = readFileSync(`src/content/animations/${slug}.yaml`, "utf8");
    assert.deepEqual(erros(texto), []);
    assert.ok(lerAnimacao(texto).animacao);
  });
}

test("proporção: o lado menor vale 1", () => {
  const papel = (p: string) =>
    lerAnimacao(`papel: { proporcao: "${p}", frente: "#ffffff", verso: "#000000" }\npassos:\n  - { n: 1, fazer: [{ virar: horizontal }] }`)
      .animacao?.pecas.unica.papel;
  assert.deepEqual([papel("1:2")?.largura, papel("1:2")?.altura], [1, 2]);
  assert.deepEqual([papel("2:1")?.largura, papel("2:1")?.altura], [2, 1]);
  assert.equal(papel("1:√2")?.altura, Math.SQRT2);
  assert.equal(papel("1:0"), undefined);
});

test("vinco que não existe: diz o passo, a linha e sugere o nome", () => {
  assert.deepEqual(erros(arquivo([V2], ["dobrar: { linha: v3, mover: canto.topo }"])), [
    'passo 2, linha 8: não encontrei "v3". Você quis dizer "v2"?',
  ]);
});

test("um nome só vale depois de criado", () => {
  assert.match(erros(arquivo(["dobrar: { linha: v2, mover: canto.topo }"], [V2]))[0], /passo 1, .*não encontrei "v2"/);
});

test("nome repetido", () => {
  assert.match(erros(arquivo([V2], [V2]))[0], /passo 2, .*"v2" já foi usado/);
});

test("os cantos dependem de como a folha começa", () => {
  assert.match(erros(arquivo(["vincar: { levar: canto.sup_esq, ate: centro }"]))[0], /não existe com "em_cima: ponta".*canto\.topo/);
});

test("ponto até ponto, linha até linha", () => {
  assert.match(erros(arquivo(["vincar: { levar: canto.topo, ate: borda.inf_esq }"]))[0], /"levar" é ponto e "ate" é linha/);
});

test("só linhas se cruzam", () => {
  assert.match(erros(arquivo(["vincar: { levar: canto.topo, ate: centro x borda.sup_dir }"]))[0], /"centro" é um ponto/);
});

test("dobrar numa linha exige dizer o que se move", () => {
  assert.match(erros(arquivo([V2, "dobrar: { linha: v2 }"]))[0], /"mover"/);
});

test("um jeito só de dizer onde dobrar", () => {
  assert.match(erros(arquivo([V2, "vincar: { linha: v2, levar: canto.topo, ate: centro }"]))[0], /de um jeito só/);
  assert.match(erros(arquivo(["vincar: { tipo: vale }"]))[0], /de um jeito só/);
});

test("operação e campo com erro de digitação", () => {
  assert.match(erros(arquivo(["dobar: { linha: v2 }"]))[0], /"dobar" não existe\. Você quis dizer "dobrar"/);
  assert.match(erros(arquivo([V2, "dobrar: { linha: v2, mover: canto.topo, camada: 1 }"]))[0], /"camada" não existe aqui\. Você quis dizer "camadas"/);
});

test("valores inválidos", () => {
  const dobra = (extra: string) => erros(arquivo([V2, `dobrar: { linha: v2, mover: canto.topo, ${extra} }`]))[0];
  assert.match(dobra("camadas: 0"), /"camadas"/);
  assert.match(dobra("tipo: vales"), /vale ou montanha/);
  assert.match(dobra("destino: entre 1 e 3"), /camadas seguidas/);
  assert.match(erros(arquivo(["dobrar: { canto: canto.topo, tamanho: 0.06 }"]))[0], /porcentagem/);
});

test("espelhar cria o par do outro lado", () => {
  const vinco = (nome: string) => `vincar: { levar: canto.esquerda, ate: centro, nome: ${nome}, espelhar: sim }`;
  assert.deepEqual(erros(arquivo([vinco("q_esq")], ["dobrar: { linha: q_dir, mover: canto.direita }"])), []);
  assert.match(erros(arquivo([vinco("q")]))[0], /_esq ou _dir/);
});

test("cor sem aspas", () => {
  assert.deepEqual(erros('papel: { proporcao: "1:1", frente: #1f7a55, verso: "#ffffff" }'), [
    'linha 1: a cor precisa de aspas, como "#1f7a55"',
  ]);
});

test("passos fora de ordem", () => {
  assert.match(erros(`${PAPEL}\npassos:\n  - { n: 2, fazer: [{ virar: horizontal }] }\n  - { n: 1, fazer: [{ virar: horizontal }] }`)[0], /em ordem/);
});

test("operações de fases futuras só avisam", () => {
  const { animacao, problemas } = lerAnimacao(arquivo(["inflar: { qualquer: coisa }"]));
  assert.ok(animacao);
  assert.deepEqual(problemas.map((p) => p.nivel), ["aviso"]);
});

test("modelo com duas peças", () => {
  const cruz = (peca: string, copia: string) => `
pecas:
  unidade:
    papel: { proporcao: "2:1", frente: "#ffffff", verso: "#de8886" }
    passos:
      - { n: 4, fazer: [{ vincar: { levar: borda.topo, ate: borda.base } }] }
montagem:
  usar: { a: unidade, b: ${peca} }
  passos:
    - n: 21
      fazer:
        - girar: { peca: b, angulo: 90 }
        - juntar: { peca: ${copia}, em: a, centro_com: centro }`;
  assert.deepEqual(erros(cruz("unidade", "b")), []);
  assert.match(erros(cruz("unidad", "b"))[0], /não encontrei a peça "unidad"/);
  assert.match(erros(cruz("unidade", "c"))[0], /passo 21, .*não encontrei a cópia "c"/);
});

test("arquivo vazio ou quebrado não derruba o leitor", () => {
  for (const texto of ["", "- 1", "papel: {", "passos: 3", "papel: 1\npassos: [1, { n: 1 }, { n: 2, fazer: [null, 3, { dobrar: null }] }]"]) {
    assert.ok(erros(texto).length, texto);
  }
});
