import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { descrever } from "./leitor";
import { avanco, mover } from "./movimento";
import { fronteira } from "./papel";
import { aplicar, area, contem, sobrepoe, type P } from "./plano";
import { montarRoteiro, type Quadro } from "./roteiro";

const QUADRADO = 'papel: { proporcao: "1:1", em_cima: ponta, frente: "#1f7a55", verso: "#ffffff" }';
const RETANGULO = 'papel: { proporcao: "1:2", em_cima: lado, frente: "#1f7a55", verso: "#ffffff" }';

const arquivo = (papel: string, ...ops: string[]) =>
  [papel, "passos:", ...ops.flatMap((o, i) => [`  - n: ${i + 1}`, "    fazer:", `      - ${o}`])].join("\n");

function montar(texto: string) {
  const { roteiro, problemas } = montarRoteiro(texto);
  assert.deepEqual(problemas.filter((p) => p.nivel === "erro").map(descrever), []);
  return roteiro!;
}
const erro = (texto: string) =>
  montarRoteiro(texto).problemas.filter((p) => p.nivel === "erro").map(descrever)[0];

const modelo = (slug: string) => montar(readFileSync(`src/content/animations/${slug}/animation.yaml`, "utf8"));

// Lugar de cada face no fim do quadro, refazendo o movimento que a tela faz.
function fim(q: Quadro): P[][] {
  return q.faces.map((f) => {
    const p = f.o.map((x) => aplicar(f.m, x));
    if (q.acao === "vincar") return p;
    return p.map((x) => {
      const r = mover(q.movimentos, f.movimento, x, 1);
      assert.ok(Math.abs(r[2]) < 1e-6, `passo ${q.passo}: a dobra não terminou plana`);
      return [r[0], r[1]];
    });
  });
}

const caixa = (faces: P[][]) => {
  const p = faces.flat();
  const [x, y] = [p.map((v) => v[0]), p.map((v) => v[1])];
  return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
};
// Na shuriken, a folha é cortada ao meio: de que lado do corte está a face.
const lateral = (o: P[]) => Math.sign(o.reduce((s, p) => s + p[0], 0));
const quase = (a: number[], b: number[]) =>
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-4, `${a} deveria ser ${b}`));

for (const slug of ["christmas-origami-snowman", "sitting-cat-origami-diagram", "traditional-origami-dove-step-by-step-instructions", "easy-origami-ninja-star-shuriken"]) {
  test(`${slug}: o papel não estica, não rasga e não se atravessa`, () => {
    const { papel, quadros } = modelo(slug);
    const total = papel.emCima === "ponta" ? 1 : papel.largura * papel.altura;
    for (const q of quadros) {
      const soma = q.faces.reduce((s, f) => s + area(f.o), 0);
      assert.ok(Math.abs(soma - total) < 1e-6, `passo ${q.passo}: a área mudou`);
      // Faces sobrepostas precisam estar em camadas diferentes.
      const lugares = fim(q);
      if (q.acao === "vincar") continue;
      lugares.forEach((a, i) =>
        lugares.slice(i + 1).forEach((b, j) => {
          if (sobrepoe(a, b)) assert.notEqual(q.faces[i].camadas[1], q.faces[i + 1 + j].camadas[1]);
        })
      );
    }
  });
}

test("boneco: as medidas saem das dobras de referência", () => {
  const { quadros, paraEm } = modelo("christmas-origami-snowman");
  assert.equal(paraEm, undefined);
  const ultimo = quadros.filter((q) => q.passo === 5).at(-1)!;
  // Fração da meia diagonal da folha. O topo é 0,5 + (√2 - 1)·√2/2.
  const r = Math.SQRT1_2;
  const base = Math.SQRT2 - 1;
  quase(caixa(fim(ultimo)), [-base * r, base * r, -(2 - Math.SQRT2) * r, (0.5 + base * r) * r]);
  // No passo 6 do PDF, o lado esquerdo fica por cima do direito.
  const abas = ultimo.faces.filter((f) => f.lados[1] === -1);
  const esquerda = abas.find((f) => f.movimento !== undefined)!;
  assert.equal(esquerda.camadas[1], Math.max(...ultimo.faces.map((f) => f.camadas[1])));
});

for (const slug of ["christmas-origami-snowman", "sitting-cat-origami-diagram", "easy-origami-ninja-star-shuriken"]) {
test(`${slug}: durante a dobra as distâncias dentro de cada face não mudam`, () => {
  for (const q of modelo(slug).quadros) {
    for (const p of [0.1, 0.33, 0.5, 0.72, 0.9]) {
      const t = avanco(q.acao, p);
      for (const f of q.faces) {
        const v = f.o.map((x) => mover(q.movimentos, f.movimento, aplicar(f.m, x), t));
        v.forEach((a, i) => {
          const b = v[(i + 1) % v.length];
          const c = f.o[(i + 1) % v.length];
          const agora = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
          const naFolha = Math.hypot(f.o[i][0] - c[0], f.o[i][1] - c[1]);
          assert.ok(Math.abs(agora - naFolha) < 1e-3, `passo ${q.passo} (${q.acao}): esticou ${agora - naFolha}`);
        });
      }
    }
  }
});

test(`${slug}: durante a dobra o papel não rasga`, () => {
  for (const q of modelo(slug).quadros) {
    for (const p of [0.2, 0.5, 0.8]) {
      const t = avanco(q.acao, p);
      // O mesmo ponto da folha precisa estar no mesmo lugar em todas as faces.
      for (const f of q.faces) {
        for (const x of f.o) {
          const lugares = q.faces
            .filter((g) => contem(g.o, x) && (slug !== "easy-origami-ninja-star-shuriken" || q.passo < 2 || lateral(g.o) === lateral(f.o)))
            .map((g) => mover(q.movimentos, g.movimento, aplicar(g.m, x), t));
          for (const l of lugares) {
            const d = Math.hypot(l[0] - lugares[0][0], l[1] - lugares[0][1], l[2] - lugares[0][2]);
            assert.ok(d < 2e-3, `passo ${q.passo} (${q.acao}): rasgou ${d}`);
          }
        }
      }
    }
  }
});

}

const SHURIKEN = "easy-origami-ninja-star-shuriken";

test("shuriken: vira uma estrela de quatro pontas iguais, como no passo 11", () => {
  const { quadros, paraEm } = modelo(SHURIKEN);
  assert.equal(paraEm, undefined);
  const m = (3 * Math.SQRT2) / 16;
  quase(caixa(fim(quadros.at(-1)!)), [-m, m, -m, m]);
});

test("shuriken: cada ponta termina debaixo do bolso e em cima do resto", () => {
  const encaixes = modelo(SHURIKEN).quadros.filter((q) => q.acao === "encaixar");
  assert.equal(encaixes.length, 4);
  for (const q of encaixes) {
    const lugares = fim(q);
    const pontas = q.faces.map((f, i) => ({ f, i })).filter(({ f }) => f.movimento !== undefined);
    const cobertas = pontas.filter(({ f, i }) =>
      q.faces.some((g, j) => g.movimento === undefined && g.camadas[1] > f.camadas[1] && sobrepoe(lugares[i], lugares[j]))
    );
    // Metade de cada ponta entra, e a outra metade fica à vista.
    assert.equal(cobertas.length * 2, pontas.length);
  }
});

test("peças: avisos de quem ainda está escrevendo", () => {
  const texto = readFileSync(`src/content/animations/${SHURIKEN}/animation.yaml`, "utf8");
  assert.match(erro(texto.replace("dobrar: { peca: a, levar: meio", "dobrar: { levar: meio")), /passo 3, .*Diga em qual peça/);
  assert.match(erro(texto.replace("{ peca: b, eixo: horizontal }", "horizontal")), /passo 2, .*peças ainda estão separadas/);
  assert.match(erro(texto.replace("juntar: { peca: b, em: a }", "juntar: { peca: b, em: c }")), /não encontrei a peça "c"/);
  assert.match(erro(texto.replace("camadas: todas, bolso: bolso_baixo_dir", "camadas: todas, bolso: bolso_cima_dir")), /passo 8, .*bolso/);
});

const POMBA = "traditional-origami-dove-step-by-step-instructions";

test("pomba: termina como no passo 11 do PDF", () => {
  const { quadros, paraEm } = modelo(POMBA);
  assert.equal(paraEm, undefined);
  const ultimo = quadros.at(-1)!;
  assert.equal(ultimo.passo, 10);
  // O rabo sai na bissetriz e aponta para baixo. As asas sobem até o meio da folha.
  const [x0, , y0, y1] = caixa(fim(ultimo));
  quase([x0, y0, y1], [-0.5, -0.25 - Math.SQRT2 / 4, 0]);
});

test("reversa: o papel não rasga, e só a ponta estica, no salto", () => {
  const reversas = modelo(POMBA).quadros.filter((q) => q.acao === "reversa");
  assert.equal(reversas.length, 4);
  for (const q of reversas) {
    assert.ok(q.aproximado);
    const pontas = new Set(q.faces.flatMap((f, i) => (Math.sign(f.lados[0]) !== Math.sign(f.lados[1]) ? [i] : [])));
    assert.ok(pontas.size > 0);
    for (let k = 0; k <= 24; k++) {
      const t = k / 24;
      const onde = (i: number, p: P) => mover(q.movimentos, q.faces[i].movimento, aplicar(q.faces[i].m, p), t);
      const entre = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
      q.faces.forEach((f, i) => {
        const salto = pontas.has(i) && t > 0.3 && t < 0.6;
        for (const a of f.o) {
          for (const b of f.o) {
            if (a === b) continue;
            const real = Math.hypot(a[0] - b[0], a[1] - b[1]);
            assert.ok(Math.abs(entre(onde(i, a), onde(i, b)) / real - 1) < (salto ? 0.25 : 2e-3), `passo ${q.passo}, ${t}: esticou`);
          }
          q.faces.forEach((g, j) => {
            if (j > i && contem(g.o, a)) assert.ok(entre(onde(i, a), onde(j, a)) < 2e-3, `passo ${q.passo}, ${t}: rasgou`);
          });
        }
      });
    }
  }
});

test("pomba: marcar o rabo não mexe nas asas", () => {
  const q = modelo(POMBA).quadros.find((x) => x.passo === 9)!;
  const movem = q.faces.filter((f) => f.movimento !== undefined).flatMap((f) => f.o.map((p) => aplicar(f.m, p)));
  assert.ok(movem.length > 0);
  assert.ok(movem.every(([, y]) => y < -0.25 + 1e-6));
});

test("reversa: avisa quando a ponta não está presa por uma lombada", () => {
  const texto = readFileSync(`src/content/animations/${POMBA}/animation.yaml`, "utf8");
  assert.match(erro(arquivo(QUADRADO, "reversa: { canto: canto.topo, tamanho: 20%, camadas: todas }")), /não dá para inverter/);
  assert.match(erro(texto.replace("mover: meio.baixo, camadas: 4 }\n  - n: 6", "mover: meio.baixo, camadas: 2 }\n  - n: 6")), /passo 5, .*está presa à camada/);
  assert.match(erro(texto.replace("mover: meio.baixo, camadas: 4 }\n  - n: 6", "mover: meio.baixo, camadas: 40 }\n  - n: 6")), /passo 5, .*só há/);
});

const RIFLE = readFileSync("app/lib/dobras/exemplos/rifle.yaml", "utf8");

test("rifle: as pontas guardadas uma na outra viram sozinhas, para dentro e para fora", () => {
  const { quadros, paraEm } = montar(RIFLE);
  assert.equal(paraEm, undefined);
  const reversas = quadros.filter((q) => q.acao === "reversa");
  assert.equal(reversas.length, 11);
  for (const q of reversas) {
    // Termina plano, com o papel inteiro, e cada camada em um lugar só.
    const lugares = fim(q);
    assert.ok(Math.abs(q.faces.reduce((s, f) => s + area(f.o), 0) - 1) < 1e-6, `passo ${q.passo}: a área mudou`);
    lugares.forEach((a, i) =>
      lugares.slice(i + 1).forEach((b, j) => {
        assert.ok(q.faces[i].camadas[1] !== q.faces[i + 1 + j].camadas[1] || !sobrepoe(a, b), `passo ${q.passo}: duas faces na mesma camada`);
      })
    );
  }
  // A tira tem uma folha de comprimento. A ponta do cano tira 1/16, e a prega da coronha, 1/8.
  const [, , y0, y1] = caixa(fim(reversas.at(-1)!));
  quase([y1 - y0, 0], [13 / 16, 0]);
});

test("tubo: o papel não estica, e a tira fechada vira um cilindro", () => {
  const q = montar(RIFLE).quadros.at(-1)!;
  assert.equal(q.acao, "tubo");
  const alturas: number[] = [];
  for (let k = 0; k <= 8; k++) {
    for (const f of q.faces.filter((f) => f.movimento !== undefined)) {
      const v = f.o.map((p) => mover(q.movimentos, f.movimento, aplicar(f.m, p), k / 8));
      f.o.forEach((a, i) => f.o.forEach((b, j) => {
        const real = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (i < j) assert.ok(Math.abs(Math.hypot(...v[i].map((x, l) => x - v[j][l])) - real) < 1e-6);
      }));
      if (k === 8) alturas.push(...v.map((p) => p[2]));
    }
  }
  // Duas voltas de 1/16: o diâmetro fica perto de 1/8 dividido por pi.
  assert.ok(Math.abs(Math.max(...alturas) - Math.min(...alturas) - 1 / 8 / Math.PI) < 2e-3);
  assert.ok(Math.abs(Math.max(...alturas) + Math.min(...alturas)) < 1e-9);
});

test("dobra que para no meio, e dobra refeita na diagonal: a folha não se solta", () => {
  const { quadros } = montar(RIFLE);
  const parciais = quadros.filter((x) => x.acao === "dobrar" && x.aproximado);
  assert.equal(parciais.length, 3);
  for (const q of parciais) {
    for (let k = 0; k <= 4; k++) {
      const cantos = new Map<string, number[]>();
      for (const f of q.faces) {
        for (const p of f.o) {
          const v = mover(q.movimentos, f.movimento, aplicar(f.m, p), k / 4);
          const nome = p.map((x) => x.toFixed(4)).join();
          const outro = cantos.get(nome) ?? v;
          assert.ok(Math.hypot(...v.map((x, i) => x - outro[i])) < 1e-6, `passo ${q.passo}: a folha se soltou`);
          cantos.set(nome, [...v]);
        }
      }
    }
  }
  // Na ponta, a coronha abre até 1/8 da folha: o dobro do corpo.
  const pontos = fim(parciais.at(-1)!).flat();
  const baixo = Math.min(...pontos.map((p) => p[1]));
  const x = pontos.filter((p) => p[1] < baixo + 1e-6).map((p) => p[0]);
  quase([Math.max(...x) - Math.min(...x), 0], [1 / 8, 0]);
  assert.match(erro(RIFLE.replace("mover: { em: boca, a: 0% }, camadas: todas, entre: [7%, 27%]", "mover: { em: boca, a: 0% }, camadas: todas, entre: [7%, 9%]")), /"entre" é curto demais/);
});

test("camadas: ponta avisa quando o lado não combina", () => {
  assert.match(erro(RIFLE.replace("angulo: 45 }, mover: canto.inf_esq, camadas: ponta, lado: fora", "angulo: 45 }, mover: canto.inf_esq, camadas: ponta")), /use "lado: fora"/);
  assert.match(erro(RIFLE.replace("angulo: -45 }, mover: canto.inf_esq, camadas: ponta", "angulo: -45 }, mover: canto.inf_esq, camadas: ponta, lado: fora")), /use "lado: dentro"/);
  assert.match(erro(arquivo(QUADRADO, "vincar: { levar: canto.topo, ate: centro, camadas: ponta }")), /só funciona em "dobrar" e "reversa"/);
  assert.match(erro(RIFLE.replace("aba: luneta", "aba: metade")), /precisa ser uma ponta/);
});

test("gato: os dois colapsos têm movimento exato e terminam onde o PDF mostra", () => {
  const colapsos = modelo("sitting-cat-origami-diagram").quadros.filter((q) => q.acao === "colapsar");
  assert.equal(colapsos.length, 2);
  assert.ok(colapsos.every((q) => !q.aproximado));
  // Passo 8: a aba de cima tem a largura da folha, e o corpo tem a metade.
  quase(caixa(fim(colapsos[0])), [-0.5, 0.5, -1, 0.5]);
  // Passo 17: o rabo deita para a direita, com metade da largura do corpo.
  const m = -(1 - (Math.SQRT2 - 1) * Math.SQRT1_2 / 2) / 2;
  assert.ok(Math.abs(caixa(fim(colapsos[1]))[2] - m) < 1e-3);
  assert.ok(caixa(fim(colapsos[1]))[1] > 0.5);
});

test("erro numa dobra: devolve os passos antes dela", () => {
  const texto = readFileSync("src/content/animations/sitting-cat-origami-diagram/animation.yaml", "utf8");
  const { roteiro, parcial, problemas } = montarRoteiro(texto.replace("ate: eixo, camadas: 4", "ate: eixo, camadas: 40"));
  assert.equal(roteiro, null);
  assert.equal(problemas[0].passo, 8);
  assert.equal(parcial!.quadros.at(-1)!.passo, 7);
});

test("gato: a última dobra, no queixo, ganha contorno", () => {
  const ultimo = modelo("sitting-cat-origami-diagram").quadros.at(-1)!;
  const [a, b] = ultimo.linhas[0];
  const noVinco = ultimo.contornos.map((lista) =>
    lista.filter(([i, p, q]) => {
      const [u, v] = [p, q].map((x) => mover(ultimo.movimentos, ultimo.faces[i].movimento, aplicar(ultimo.faces[i].m, x), 1));
      return [u, v].every((x) => Math.abs(x[1] - a[1]) < 1e-6 && Math.abs(x[0]) <= Math.max(Math.abs(a[0]), Math.abs(b[0])) + 1e-6);
    }).length
  );
  assert.equal(noVinco[0], 0);
  assert.ok(noVinco[1] > 0);
});

test("gato: a ponta da cabeça dobra para trás e as orelhas continuam em pé", () => {
  const quadros = modelo("sitting-cat-origami-diagram").quadros;
  const topo = (q: (typeof quadros)[number]) => caixa(fim(q))[3];
  const antes = topo(quadros.filter((q) => q.passo === 19).at(-1)!);
  assert.ok(antes > 0.55);
  assert.ok(Math.abs(topo(quadros.at(-1)!) - antes) < 1e-6);
});

test("colapsar: avisa quando os vincos não fecham planos", () => {
  const texto = readFileSync("src/content/animations/sitting-cat-origami-diagram/animation.yaml", "utf8");
  assert.match(erro(texto.replace("montanhas: [h1, h2]", "montanhas: [h1]")), /passo 7, .*(não fecham planos|não separam)/);
});

test("colapsar: avisa quando vales e montanhas se atravessam", () => {
  const texto = readFileSync("src/content/animations/sitting-cat-origami-diagram/animation.yaml", "utf8");
  const trocado = texto.replace("            - c_esq\n", "").replace("montanhas: [h1, h2]", "montanhas: [h1, h2, c_esq]");
  assert.match(erro(trocado), /passaria por dentro dele mesmo/);
});

test("boneco: o modelo pronto é simétrico e tem o rosto", () => {
  const ultimo = modelo("christmas-origami-snowman").quadros.at(-1)!;
  const [x0, x1] = caixa(fim(ultimo));
  assert.ok(Math.abs(x0 + x1) < 1e-6);
  assert.equal(ultimo.desenhos?.length, 7);
});

test("puxar: a ponta volta para o lugar que tinha na folha aberta", () => {
  const q = modelo("christmas-origami-snowman").quadros.find((x) => x.acao === "puxar")!;
  quase(caixa(fim(q)).slice(2), [-Math.SQRT1_2, (0.5 + (Math.SQRT2 - 1) * Math.SQRT1_2) * Math.SQRT1_2]);
});

test("achatar: avisa quando o tamanho não fecha", () => {
  const texto = readFileSync("src/content/animations/christmas-origami-snowman/animation.yaml", "utf8");
  assert.match(erro(texto.replace("[5.5%, 12%]", "[20%, 5.5%]")), /não achata com esse "tamanho"/);
});

test("canto: avisa quando outra parte do papel invade a quina, e um canto menor resolve", () => {
  const texto = readFileSync("src/content/animations/christmas-origami-snowman/animation.yaml", "utf8").replace("[5.5%, 12%]", "[5%, 12%]");
  assert.match(erro(texto), /passo 13, .*Diminua o "tamanho"/);
  assert.deepEqual(montarRoteiro(texto.replace("[4.5%, 8.5%]", "[4%, 8%]")).problemas, []);
});

test("repetir: precisa de um canto", () => {
  assert.match(
    erro(arquivo(QUADRADO, "vincar: { levar: canto.topo, ate: centro }", "repetir: { passos: [1], em: [canto.base] }")),
    /"repetir" só funciona em passos com "canto"/
  );
});

test("gato: os vincos parciais param no lugar certo", () => {
  const { quadros, paraEm } = modelo("sitting-cat-origami-diagram");
  assert.equal(paraEm, undefined);
  assert.equal(quadros.at(-1)!.passo, 23);
  const linhas = (passo: number) => quadros.filter((q) => q.passo === passo && q.acao === "vincar").flatMap((q) => q.linhas);
  const ordenar = (s: P[]) => [...s].sort((a, b) => b[1] - a[1]).flat();
  // Passo 4: dos vincos diagonais até a base, nos dois lados.
  quase(ordenar(linhas(4)[0]), [-0.25, 0.25, -0.25, -1]);
  quase(ordenar(linhas(4)[1]), [0.25, 0.25, 0.25, -1]);
  // Passo 5: da borda até o vinco do passo 4.
  quase(ordenar(linhas(5)[0]), [-0.5, 0.5, -0.25, 0.25]);
  quase(ordenar(linhas(5)[1]), [0.5, 0.5, 0.25, 0.25]);
  // Passo 6: só entre os dois vincos do passo 4.
  quase([...linhas(6)[0]].sort((a, b) => a[0] - b[0]).flat(), [-0.25, 0.25, 0.25, 0.25]);
});

test("prega: a beirada encosta na linha pedida", () => {
  const q = montar(arquivo(RETANGULO,
    "vincar: { levar: borda.topo, ate: borda.base, nome: meio }",
    "prega: { encostar_em: meio, tamanho: 10%, por_cima: baixo, camadas: todas }"
  )).quadros[1];
  // Perde duas vezes a largura, e a parte de baixo não sai do lugar.
  quase(caixa(fim(q)), [-0.5, 0.5, -1, 0.8]);
  const camada = (movimento?: number) => q.faces.find((f) => f.movimento === movimento)!.camadas[1];
  assert.ok(camada(undefined) > camada(0) && camada(0) > camada(1));
});

test("exemplo das pregas roda inteiro", () => {
  const { quadros } = montar(readFileSync("app/lib/dobras/exemplos/pregas.yaml", "utf8"));
  assert.equal(quadros.at(-1)!.acao, "girar");
});

test("vale vem para a frente e montanha vai para trás", () => {
  const camada = (tipo: string) => {
    const q = montar(arquivo(QUADRADO, `dobrar: { levar: canto.topo, ate: centro, tipo: ${tipo} }`)).quadros[0];
    return q.faces.find((f) => f.movimento === 0)!.camadas[1];
  };
  assert.equal(camada("vale"), 1);
  assert.equal(camada("montanha"), 0);
});

test("virar: o que estava à direita vai para a esquerda", () => {
  const q = montar(arquivo(QUADRADO, "virar: horizontal", "dobrar: { levar: canto.direita, ate: centro }")).quadros[1];
  quase(caixa(fim(q)), [-Math.SQRT1_2 / 2, Math.SQRT1_2, -Math.SQRT1_2, Math.SQRT1_2]);
});

const DUPLO = "dobrar: { levar: canto.topo, ate: canto.base, nome: metade }";

test("mais de uma camada: pede para dizer quantas", () => {
  assert.equal(
    erro(arquivo(QUADRADO, DUPLO, "dobrar: { levar: canto.direita, ate: canto.esquerda }")),
    'passo 2, linha 8: a dobra pega 2 camadas. Diga quantas dobrar, em "camadas"'
  );
});

test("camadas: 1 dobra só a da frente", () => {
  const q = montar(arquivo(QUADRADO, DUPLO, "dobrar: { levar: canto.topo, ate: { em: metade, a: 50% }, camadas: 1 }")).quadros[1];
  assert.equal(q.faces.filter((f) => f.movimento !== undefined).length, 1);
  quase(caixa(fim(q)), [-Math.SQRT1_2, Math.SQRT1_2, -Math.SQRT1_2, 0]);
});

test("dobra impossível: a camada está presa na de baixo", () => {
  assert.match(
    erro(arquivo(QUADRADO, DUPLO, "dobrar: { levar: canto.direita, ate: canto.esquerda, camadas: 1 }")),
    /passo 2, .*dobra impossível: a camada 1 está presa à camada 2/
  );
});

test("camadas demais", () => {
  assert.match(erro(arquivo(QUADRADO, "dobrar: { levar: canto.topo, ate: centro, camadas: 2 }")), /aqui só há 1/);
});

test("linhas que não se cruzam dentro do papel", () => {
  assert.match(
    erro(arquivo(QUADRADO, "vincar: { levar: canto.topo, ate: centro, nome: v }", "vincar: { linha: { paralela: v, por: v x borda.inf_dir } }")),
    /não se cruzam dentro do papel/
  );
});

test("duas dobras possíveis: pede para dizer qual parte se move", () => {
  const passos = (mover: string) => arquivo(QUADRADO,
    "vincar: { levar: canto.direita, ate: canto.esquerda, nome: a }",
    "vincar: { levar: canto.topo, ate: canto.base, nome: b }",
    `vincar: { levar: a, ate: b${mover} }`
  );
  assert.match(erro(passos("")), /mais de uma dobra possível/);
});

test("espelhar dobra os dois lados ao mesmo tempo quando eles não se tocam", () => {
  const quadros = (tamanho: string) =>
    montar(arquivo(RETANGULO, `dobrar: { canto: canto.sup_esq, tamanho: ${tamanho}, camadas: todas, espelhar: sim }`)).quadros;
  assert.equal(quadros("20%").length, 1);
  assert.equal(quadros("20%")[0].movimentos.length, 2);
  // Com abas grandes, uma passaria pela outra: são duas dobras seguidas.
  assert.equal(quadros("[60%, 60%]").length, 2);
});

// ---------- papel inflado ----------

const ESTRELA = "3-d-inflatable-origami-star-stellated-octahedron";
type Ponto = [number, number, number];
const nosDe = (m: number[]): Ponto[] => Array.from({ length: m.length / 3 }, (_, i) => [m[i * 3] / 1e4, m[i * 3 + 1] / 1e4, m[i * 3 + 2] / 1e4]);
const longe = (a: Ponto, b: Ponto) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Quanto o papel esticou e encolheu num momento, comparado com o hexágono plano.
function esticada(q: Quadro, base: Ponto[], momento: number) {
  const { cantos, triangulos, momentos } = q.malha!;
  const nos = nosDe(momentos[momento]);
  let maior = 0;
  for (const t of triangulos) {
    t.forEach((c, i) => {
      const [a, b] = [cantos[c][0], cantos[t[(i + 1) % 3]][0]];
      const plano = Math.hypot(base[a][0] - base[b][0], base[a][1] - base[b][1]);
      maior = Math.max(maior, longe(nos[a], nos[b]) / plano - 1);
    });
  }
  return maior;
}

test("estrela: as quatro travas fecham o hexágono do passo 15", () => {
  const encaixes = modelo(ESTRELA).quadros.filter((x) => x.acao === "encaixar");
  assert.deepEqual(encaixes.map((x) => x.passo), [13, 14, 14, 14]);
  const q = encaixes.at(-1)!;
  quase(caixa(fim(q)), [-0.125, 0.125, -0.5, 0]);
});

test("estrela: o papel infla e chega ao octaedro estrelado sem esticar", () => {
  const quadros = modelo(ESTRELA).quadros;
  const [inflar, marcar] = [quadros.at(-2)!, quadros.at(-1)!];
  assert.deepEqual([inflar.acao, marcar.acao], ["inflar", "marcar"]);
  const base = nosDe(inflar.malha!.momentos[0]);
  for (let i = 0; i < inflar.malha!.momentos.length; i++) assert.ok(esticada(inflar, base, i) < 0.08, `momento ${i}: esticou ${esticada(inflar, base, i)}`);
  assert.ok(esticada(marcar, base, marcar.malha!.momentos.length - 1) < 0.01);

  // A estrela de aresta 1/4: seis fundos num octaedro e oito pontas num cubo.
  const nos = nosDe(marcar.malha!.momentos.at(-1)!);
  const centro = [0, 1, 2].map((k) => (Math.min(...nos.map((p) => p[k])) + Math.max(...nos.map((p) => p[k]))) / 2) as Ponto;
  const raio = Math.sqrt(3) * (0.25 / Math.SQRT2) * (2 / 3);
  const pontas = nos.filter((p) => Math.abs(longe(p, centro) - raio) < 0.004);
  const separadas = pontas.filter((p, i) => pontas.findIndex((q) => longe(p, q) < 0.05) === i);
  assert.equal(separadas.length, 8);
  assert.ok(nos.every((p) => longe(p, centro) < raio + 0.004));
});

test("inflar: enche até onde pediram, e depois só marca, vira e gira", () => {
  const texto = readFileSync(`src/content/animations/${ESTRELA}/animation.yaml`, "utf8");
  const ate15 = texto.slice(0, texto.indexOf("  - n: 16"));
  const largura = (t: string) => {
    const z = nosDe(montar(t).quadros.at(-1)!.malha!.momentos.at(-1)!).map((p) => p[2]);
    return Math.max(...z) - Math.min(...z);
  };
  assert.ok(largura(ate15.replace("- inflar:", "- inflar:\n          quanto: 30%")) < largura(ate15) * 0.8);
  assert.match(erro(ate15 + "  - n: 16\n    fazer:\n      - vincar: { levar: canto.sup_esq, ate: centro }"), /depois de "inflar", só dá para/);
  assert.match(erro(ate15 + "  - n: 16\n    fazer:\n      - marcar: { vales: [pe], montanhas: [pe] }"), /marcado ao contrário/);
  // Virar uma vez e voltar deixa cada nó onde estava.
  const viradas = montar(ate15 + "  - n: 16\n    fazer:\n      - virar: horizontal\n      - virar: horizontal\n      - virar: vertical").quadros;
  assert.deepEqual(viradas.at(-1)!.malha!.momentos[0], viradas.at(-3)!.malha!.momentos[0]);
});

test("inflar: avisa quando não há bolsa de ar", () => {
  assert.match(erro(arquivo(QUADRADO, "dobrar: { levar: canto.topo, ate: canto.base, nome: m }", "inflar: { quanto: 50% }")), /não há bolsa de ar fechada/);
  assert.match(erro(arquivo(QUADRADO, "vincar: { levar: canto.topo, ate: canto.base, nome: m }", "inflar: { parados: [m] }")), /vão só abas dobradas/);
  assert.match(erro(arquivo(QUADRADO, "vincar: { levar: canto.topo, ate: canto.base, nome: m }", "marcar: { vales: [m] }")), /só funciona depois de "inflar"/);
});

test("encaixar: com a boca na própria dobra, a ponta entra entre as metades da aba", () => {
  for (const q of modelo(ESTRELA).quadros.filter((x) => x.acao === "encaixar")) {
    // As metades da aba: a de cima abre a boca, e a de baixo não sai do lugar.
    const lugarDe = (f: Quadro["faces"][number], t: number) => f.o.map((p) => mover(q.movimentos, f.movimento, aplicar(f.m, p), t));
    const pontas = q.faces.filter((f) => f.movimento !== undefined && lugarDe(f, 0.3).some((p, i) => Math.hypot(p[0] - lugarDe(f, 1)[i][0], p[1] - lugarDe(f, 1)[i][1]) > 0.04));
    assert.ok(pontas.length > 0);
    const alto = Math.max(...q.faces.filter((f) => !pontas.includes(f)).flatMap((f) => lugarDe(f, 0.4).map((p) => p[2])));
    assert.ok(alto > 0.03, `a boca abriu ${alto}`);
    // No fim há duas camadas da aba por cima da ponta e duas por baixo.
    const triangulo = (f: Quadro["faces"][number]) => lugarDe(f, 1).map(([x, y]): P => [x, y]);
    const acima = q.faces.filter((f) => !pontas.includes(f) && f.camadas[1] > pontas[0].camadas[1] && sobrepoe(triangulo(f), triangulo(pontas[0])));
    assert.equal(new Set(acima.map((f) => f.camadas[1])).size, 2);
  }
});

// ---------- afundar ----------

test("pintinho: os dois cantos afundam para o meio da aba", () => {
  const cantos = modelo("baby-chick-origami").quadros.filter((q) => q.acao === "afundar");
  assert.equal(cantos.length, 2);
  for (const q of cantos) {
    const viradas = q.faces.filter((f) => f.camadas[0] !== f.camadas[1] && f.lados[0] !== f.lados[1]);
    assert.equal(viradas.length, 8);
    // O canto termina coberto: há papel na frente e atrás dele.
    const lugarFim = fim(q);
    for (const f of viradas) {
      const aqui = lugarFim[q.faces.indexOf(f)];
      const outras = q.faces.filter((g, i) => !viradas.includes(g) && sobrepoe(lugarFim[i], aqui));
      assert.ok(outras.some((g) => g.camadas[1] > f.camadas[1]) && outras.some((g) => g.camadas[1] < f.camadas[1]));
    }
    // A aba abre de verdade no meio do caminho.
    const alto = Math.max(...q.faces.flatMap((f) => f.o.map((p) => mover(q.movimentos, f.movimento, aplicar(f.m, p), 0.45)[2])));
    assert.ok(alto > 0.1, `abriu só ${alto}`);
  }
  // No fim, os lados do passo 9 ficam em pé, a um quarto da largura da aba.
  const frente = [...cantos[1].faces.keys()].sort((a, b) => cantos[1].faces[b].camadas[1] - cantos[1].faces[a].camadas[1]).slice(0, 2);
  quase(caixa(frente.map((i) => fim(cantos[1])[i])), [-Math.SQRT2 / 16, Math.SQRT2 / 16, -Math.SQRT2 / 4, 0]);
});

test("afundar: avisa quando o canto está fechado dos dois lados", () => {
  const base = arquivo(
    'papel: { proporcao: "1:1", em_cima: lado, frente: "#1f7a55", verso: "#ffffff" }',
    "vincar: { levar: canto.sup_esq, ate: canto.inf_dir, nome: a }",
    "vincar: { levar: canto.sup_dir, ate: canto.inf_esq, nome: b }",
    "vincar: { levar: borda.topo, ate: borda.base, nome: m }",
    "colapsar: { vales: [a, b], montanhas: [m] }",
    "afundar: { linha: { em: a, a: 50%, angulo: 0 }, mover: centro, camadas: todas }"
  );
  assert.match(erro(base), /fechado dos dois lados/);
});

test("pintinho: a silhueta de cada passo bate com o PDF", () => {
  const quadros = modelo("baby-chick-origami").quadros;
  const depois = (n: number) => fim(quadros.findLast((q) => q.passo === n)!);
  const w = (Math.SQRT2 - 1) / 2;
  // Passo 11: as laterais param na altura do meio da folha. Passo 12: viram a ponta.
  quase(caixa(depois(11)), [-w, w, -Math.SQRT1_2, 0]);
  const x12 = (Math.SQRT2 - 1) * (Math.SQRT1_2 - Math.SQRT2 / 4);
  quase(caixa(depois(12)), [-x12, x12, -Math.SQRT1_2, 0]);
  assert.ok(Math.abs(caixa(depois(14))[2] + 0.4142) < 1e-3);
});

test("camadas de tras: a lateral passa por baixo das abas, que levantam e fecham", () => {
  const laterais = modelo("baby-chick-origami").quadros.filter((q) => q.passo === 11);
  assert.equal(laterais.length, 2);
  for (const q of laterais) {
    assert.ok(q.porBaixo);
    const [lateral, abas] = [0, 1].map((m) => q.faces.filter((f) => f.movimento === m));
    assert.equal(new Set(lateral.map((f) => f.camadas[0])).size, 3);
    assert.ok(Math.max(...lateral.map((f) => f.camadas[1])) < Math.min(...abas.map((f) => f.camadas[1])));
    // Enquanto a lateral gira, as abas estão do outro lado da dobradiça.
    const eixo = q.movimentos[1];
    assert.ok(eixo.tipo === "dobra");
    for (const t of [0.3, 0.5, 0.7]) {
      const lados = abas.flatMap((f) => f.o.map((p) => mover(q.movimentos, 1, aplicar(f.m, p), t))).map((p) => (p[0] - eixo.a[0]) * eixo.n[0] + (p[1] - eixo.a[1]) * eixo.n[1]);
      assert.ok(Math.max(...lados) < 1e-6);
    }
  }
  assert.match(erro(arquivo(QUADRADO, "afundar: { linha: { por: centro, angulo: 0 }, mover: canto.topo, camadas: 1 de tras }")), /só funciona em "dobrar" e "vincar"/);
});

test("pintinho: no passo 17 as costas sobem, os pés descem e o papel guardado vai junto", () => {
  const quadros = modelo("baby-chick-origami").quadros.filter((q) => q.passo === 17);
  assert.deepEqual(quadros.map((q) => q.acao), ["dobrar", "virar", "dobrar", "girar"]);
  const x12 = (Math.SQRT2 - 1) * (Math.SQRT1_2 - Math.SQRT2 / 4);
  const [x0, x1, , y1] = caixa(fim(quadros[2]));
  quase([x0, x1, y1], [-x12, 1 / 8, 0]);
  // O recheio, que só encosta no eixo, acompanhou as costas.
  assert.ok(quadros[0].faces.filter((f) => f.movimento !== undefined).length > 12);
  // Nenhuma folha do lado das costas cruza o eixo do meio.
  for (const f of fim(quadros[2])) assert.ok(f.every((p) => p[0] < 1e-6) || f.every((p) => p[0] > -1e-6));
});

test("vincar com quanto: dobra só um pouco, volta e nada muda de lugar", () => {
  const quadros = modelo("baby-chick-origami").quadros;
  const cabeca = quadros.filter((q) => q.passo === 18);
  assert.deepEqual(cabeca.map((q) => q.tipo), ["montanha", "vale"]);
  for (const [i, q] of cabeca.entries()) {
    const z = q.faces.flatMap((f) => f.o.map((p) => mover(q.movimentos, f.movimento, aplicar(f.m, p), 1)[2]));
    // A cabeça inteira vai para trás, e depois para a frente.
    assert.ok(i ? Math.max(...z) > 0.05 && Math.min(...z) > -1e-9 : Math.min(...z) < -0.05 && Math.max(...z) < 1e-9);
    assert.ok(q.faces.every((f) => f.camadas[0] === f.camadas[1] && f.lados[0] === f.lados[1]));
  }
  assert.match(erro(arquivo(QUADRADO, "vincar: { levar: canto.topo, ate: canto.base, quanto: muito }")), /"quanto" deve ser uma porcentagem/);
});

test("inflar com a boca aberta: a barriga enche, as costas abrem em V e o bico e os pés ficam retos", () => {
  const { malha } = modelo("baby-chick-origami").quadros.at(-1)!;
  const [antes, depois] = [malha!.momentos[0], malha!.momentos.at(-1)!].map(nosDe);
  const no = (x: number, y: number, perto = 2e-3) => antes.flatMap((p, i) => (Math.hypot(p[0] - x, p[1] - y) < perto ? [i] : []));
  const largura = (l: number[]) => Math.max(...l.map((i) => depois[i][2])) - Math.min(...l.map((i) => depois[i][2]));
  // No plano o modelo não tem quase nenhuma espessura.
  const z = (l: Ponto[]) => Math.max(...l.map((p) => p[2])) - Math.min(...l.map((p) => p[2]));
  assert.ok(z(antes) < 0.02 && z(depois) > 0.12);
  // O alto da cabeça: uma beirada de cada lado, bem separadas, e o meio das costas embaixo.
  const alto = no(-Math.SQRT1_2 / 2, (Math.SQRT2 - 1) * Math.SQRT1_2 / 2);
  assert.equal(alto.length, 2);
  assert.ok(largura(alto) > 0.1, `as costas abriram só ${largura(alto)}`);
  assert.ok(largura(no(-0.0884, -0.0884)) > 0.02);
  // O bico continua no meio, e o papel não estica.
  const ponta = no(-0.48, 0, 5e-3);
  assert.ok(ponta.length && ponta.every((i) => Math.abs(depois[i][2]) < 0.03));
  for (const [a, b, c] of malha!.triangulos) {
    for (const [i, j] of [[a, b], [b, c], [c, a]].map((l) => l.map((k) => malha!.cantos[k][0]))) {
      const [l0, l1] = [Math.hypot(antes[i][0] - antes[j][0], antes[i][1] - antes[j][1]), longe(depois[i], depois[j])];
      assert.ok(l1 < l0 + 0.004, `esticou de ${l0} para ${l1}`);
    }
  }
});

test("inflar com abrindo: precisa do sopro, e de um canto da abertura", () => {
  const texto = readFileSync("src/content/animations/baby-chick-origami/animation.yaml", "utf8");
  assert.match(erro(texto.replace("sopro: f1.ponta, abrindo", "abrindo")), /diga por onde o ar entra/);
  assert.match(erro(texto.replace("sopro: f1.ponta", "sopro: o1.ponta")), /não há por onde soprar/);
  assert.match(erro(texto.replace("[costas, pes]", "[costas, pes], parados: [bico]")), /Tire "parados"/);
  assert.match(erro(texto.replace("[costas, pes]", "[cabeca]")), /vão só abas dobradas/);
});

// A maior distância entre dois lados do mesmo pedaço de papel, num instante.
const rasgo = (q: Quadro, t: number) => {
  let pior = 0;
  const comoFace = (f: (typeof q.faces)[number]) => ({ ...f, camada: 0, abas: [] });
  q.faces.forEach((a, i) => q.faces.slice(i + 1).forEach((b) => {
    for (const p of fronteira(comoFace(a), comoFace(b)) ?? []) {
      const [u, v] = [a, b].map((f) => mover(q.movimentos, f.movimento, aplicar(f.m, p), t));
      pior = Math.max(pior, longe(u, v));
    }
  }));
  return pior;
};

test("kabuto: a silhueta bate com o PDF, e o capacete abre sem rasgar", () => {
  const quadros = modelo("kabuto-samurai-helmet-traditional-origami").quadros;
  const q = Math.SQRT1_2 / 2;
  quase(caixa(fim(quadros.findLast((x) => x.passo === 6)!)), [-q, q, -2 * q, 0]);
  quase(caixa(fim(quadros.findLast((x) => x.passo === 11)!)), [-q, q, -q, 0]);
  const abre = quadros.at(-1)!;
  assert.equal(abre.acao, "abrir");
  const z = abre.faces.flatMap((f) => f.o.map((p) => mover(abre.movimentos, f.movimento, aplicar(f.m, p), 1)[2]));
  assert.ok(Math.max(...z) > 0.1 && Math.min(...z) < -0.1);
  for (const t of [0.3, 0.7, 1]) assert.ok(rasgo(abre, t) < 1e-5);
});

test("tornado: seis pregas, desdobra tudo e fecha de novo na mesma forma", () => {
  const quadros = modelo("origami-tornado-diagram").quadros;
  assert.equal(quadros.filter((q) => q.acao === "dobrar" && q.passo >= 10).length, 12);
  assert.equal(quadros.filter((q) => q.acao === "desdobrar").length, 13);
  const fechado = quadros.at(-1)!;
  assert.equal(fechado.acao, "colapsar");
  // A maior distância entre dois cantos é a mesma de antes de desdobrar.
  const maior = (l: P[][]) => Math.max(...l.flat().flatMap((p, _, todos) => todos.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))));
  assert.ok(Math.abs(maior(fim(fechado)) - maior(fim(quadros.findLast((q) => q.passo === 12)!))) < 1e-4);
  // Na segunda metade o papel é rígido. Antes disso ele cede um pouco.
  assert.ok(rasgo(fechado, 0.8) < 1e-5 && rasgo(fechado, 1) < 1e-5);
  for (const t of [0.1, 0.3, 0.5]) assert.ok(rasgo(fechado, t) < 0.03);
});

test("desdobrar: a folha volta aberta, com os vincos, mesmo depois de virar", () => {
  const quadros = modelo("divide-a-square-into-thirds").quadros;
  const aberta = quadros.findLast((q) => q.passo === 5)!;
  quase(caixa(fim(aberta)), [-0.5, 0.5, -0.5, 0.5]);
  assert.ok(aberta.faces.every((f) => f.lados[1] === -1) && new Set(aberta.faces.map((f) => f.camadas[1])).size === 1);
  // Os dois vincos em pé e os dois deitados caem nos terços.
  const retas = (passo: number) => quadros.findLast((q) => q.passo === passo && q.acao === "vincar")!.linhas.flat();
  assert.ok(retas(6).every((p) => Math.abs(p[1] + 1 / 6) < 1e-5));
  assert.ok(retas(9).every((p) => Math.abs(p[0] - 1 / 6) < 1e-5) && retas(10).every((p) => Math.abs(p[0] + 1 / 6) < 1e-5));
});

test("desdobrar: avisa quando a dobra não pode voltar ainda", () => {
  const duas = ["dobrar: { levar: canto.topo, ate: canto.base, nome: a }", "dobrar: { levar: canto.esquerda, ate: canto.direita, camadas: todas, nome: b }"];
  assert.match(erro(arquivo(QUADRADO, ...duas, "desdobrar: [a]")), /desdobre primeiro "b"/);
  assert.match(erro(arquivo(QUADRADO, ...duas, "desdobrar: [c]")), /não há uma dobra "c"/);
  assert.match(erro(arquivo(QUADRADO, "desdobrar: todas")), /não há nada para desdobrar/);
});

test("A4: a folha cortada tem a proporção de 1 para raiz de 2", () => {
  const corte = modelo("a4-iso-216-rectangle-from-a-square").quadros.find((q) => q.acao === "cortar")!;
  const y = corte.linhas.flat().map((p) => p[1]);
  assert.ok(y.every((v) => Math.abs(0.5 - v - Math.SQRT1_2) < 1e-6));
});

test("kabuto: a aba das costas entra no capacete, e o branco não aparece por trás", () => {
  const dobra = modelo("kabuto-samurai-helmet-traditional-origami").quadros.find((q) => q.passo === 10)!;
  assert.equal(dobra.tipo, "montanha");
  const aba = dobra.faces.filter((f) => f.movimento !== undefined);
  const costas = Math.max(...dobra.faces.map((f) => f.camadas[1]));
  // Fica logo atrás da folha das costas, que é a da frente com o modelo virado.
  assert.ok(aba.every((f) => f.camadas[1] === costas - 1));
});

test("barco: fecha no losango, abre sem rasgar e a vela fica dentro do casco", () => {
  const quadros = modelo("classic-origami-boat-square-version").quadros;
  const [abre, arma] = quadros.slice(-2);
  assert.deepEqual([abre.acao, arma.acao], ["abrir", "armar_barco"]);
  for (const q of [abre, arma]) for (const t of [0.1, 0.4, 0.7, 1]) assert.ok(rasgo(q, t) < 1e-5, `${q.acao} ${t}: ${rasgo(q, t)}`);
  // O "abrir" para onde o quadro seguinte começa, no plano, num quadrado em pé numa ponta.
  const noFim = abre.faces.flatMap((f) => f.o.map((p) => [mover(abre.movimentos, f.movimento, aplicar(f.m, p), 1), p] as const));
  assert.ok(noFim.every(([v]) => Math.abs(v[2]) < 1e-5));
  const inicio = arma.faces.flatMap((f) => f.o.map((p) => [aplicar(f.m, p), p] as const));
  for (const [v, p] of noFim) for (const [w, q] of inicio) if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-9) assert.ok(Math.hypot(v[0] - w[0], v[1] - w[1]) < 1e-5);
  const [x0, x1, y0, y1] = caixa(fim(abre));
  assert.ok(Math.abs(x1 - x0 - 0.5) < 1e-5 && Math.abs(y1 - y0 - 0.5) < 1e-5);
  // Rígido: cada pedaço guarda as medidas dele.
  for (const f of arma.faces) for (const t of [0, 0.5, 1]) {
    const v = f.o.map((p) => mover(arma.movimentos, f.movimento, aplicar(f.m, p), t));
    v.forEach((a, i) => v.slice(i + 1).forEach((b, j) => {
      const [p, q] = [f.o[i], f.o[i + 1 + j]];
      assert.ok(Math.abs(longe(a, b) - Math.hypot(p[0] - q[0], p[1] - q[1])) < 1e-5);
    }));
  }
});

test("barco: fora do losango, avisa; e depois dele não dobra mais", () => {
  assert.match(erro(arquivo(QUADRADO, "dobrar: { levar: canto.topo, ate: canto.base, nome: m }", "armar_barco: { quanto: 80% }")), /precisa do losango/);
  const texto = readFileSync("src/content/animations/classic-origami-boat-square-version/animation.yaml", "utf8");
  assert.match(erro(`${texto}      - virar: horizontal\n`), /está aberto, em pé/);
});

test("abrir até 100%: o modelo fica achatado e dá para continuar dobrando", () => {
  const texto = readFileSync("src/content/animations/classic-origami-boat-square-version/animation.yaml", "utf8");
  const sem = texto.slice(0, texto.indexOf("  - n: 7"));
  const { roteiro, problemas } = montarRoteiro(`${sem}  - n: 7\n    fazer:\n      - virar: horizontal\n      - dobrar: { levar: canto.sup_dir, ate: quarto.dir, camadas: todas, nome: metade }\n`);
  assert.deepEqual(problemas, []);
  assert.equal(roteiro!.quadros.at(-1)!.acao, "dobrar");
  assert.match(erro(`${sem}      - desdobrar: [popa]\n`), /abrir/);
});

// Quanto o papel de um quadro estica ou encolhe num instante, na pior borda.
const estica = (q: Quadro, t: number) =>
  Math.max(...q.faces.flatMap((f) => {
    const v = f.o.map((p) => mover(q.movimentos, f.movimento, aplicar(f.m, p), t));
    return v.flatMap((a, i) => v.slice(i + 1).map((b, j) => {
      const [p, r] = [f.o[i], f.o[i + 1 + j]];
      return Math.abs(longe(a, b) / Math.hypot(p[0] - r[0], p[1] - r[1]) - 1);
    }));
  }));

test("caixa estrela: achatar a aba é rígido e bate com o PDF", () => {
  const quadros = modelo("classic-origami-star-box").quadros;
  const achatadas = quadros.filter((q) => q.acao === "achatar");
  assert.equal(achatadas.length, 4);
  for (const q of achatadas) for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    // Entre duas chaves o papel anda em linha reta, e a diferença some no arredondamento.
    assert.ok(estica(q, t) < 1e-4, `estica ${estica(q, t)}`);
    assert.ok(rasgo(q, t) < 1e-5, `rasga ${rasgo(q, t)}`);
  }
  // Os vincos novos caem na metade do ângulo: o canto do branco fica na altura do desenho 8.
  const pe = Math.tan(Math.PI / 8) / 2;
  const alto = pe + pe * Math.tan((3 * Math.PI) / 16) - (pe - (0.5 - pe) * Math.SQRT1_2);
  const depois = quadros.findLast((q) => q.passo === 7)!;
  const topo = Math.max(...fim(depois).flat().map((p) => p[1]));
  const base = Math.min(...fim(depois).flat().map((p) => p[1]));
  assert.ok(Math.abs(topo - base - Math.SQRT1_2) < 1e-5);
  assert.ok(fim(depois).flat().some((p) => Math.abs(p[1] - base - alto) < 1e-4 && Math.abs(p[0]) < 1e-5));
});

test("caixa estrela: a caixa começa e termina exata, e no meio o papel cede pouco", () => {
  const q = modelo("classic-origami-star-box").quadros.at(-1)!;
  assert.equal(q.acao, "armar_caixa");
  assert.ok(q.aproximado && q.armado);
  assert.ok(estica(q, 0) < 1e-4 && estica(q, 1) < 1e-4, `${estica(q, 0)} ${estica(q, 1)}`);
  for (let i = 0; i <= 48; i++) {
    assert.ok(rasgo(q, i / 48) < 1e-4, `rasga em ${i}: ${rasgo(q, i / 48)}`);
    assert.ok(estica(q, i / 48) < 0.06, `estica em ${i}: ${estica(q, i / 48)}`);
  }
});

test("achatar com aba e armar_caixa: avisam quando não dá", () => {
  assert.match(erro(arquivo(QUADRADO, "dobrar: { levar: canto.topo, ate: canto.base, nome: m }", "achatar: { aba: m }")), /precisa de uma aba de duas camadas/);
  assert.match(erro(arquivo(QUADRADO, "dobrar: { levar: canto.topo, ate: canto.base, nome: m }", "achatar: { aba: m, tamanho: 5% }")), /não usa "tamanho"/);
  assert.match(erro(arquivo(QUADRADO, "dobrar: { levar: canto.topo, ate: canto.base, nome: m }", "armar_caixa: { pontas: 90% }")), /precisa da caixa estrela achatada/);
});

test("cesta: as paredes sobem e as pontas fecham sem rasgar, com as barras escondidas", () => {
  const quadros = modelo("origami-oval-basket").quadros;
  const sobem = quadros.filter((q) => q.acao === "levantar");
  assert.deepEqual(sobem.map((q) => q.passo), [18, 20]);
  for (const q of sobem) for (let i = 0; i <= 24; i++) {
    assert.ok(rasgo(q, i / 24) < 1e-5, `passo ${q.passo}, ${i}: ${rasgo(q, i / 24)}`);
    // Só a barra das pontas cede, e só enquanto a primeira parede sobe.
    const semBarra = { ...q, faces: q.faces.filter((f) => f.o.every((p) => Math.abs(p[0]) < 0.4376)) };
    assert.ok(estica(semBarra, i / 24) < 1e-5);
    if (q.passo === 20 || i === 24) assert.ok(estica(q, i / 24) < 1e-5);
  }
  // A segunda parede começa onde a primeira terminou.
  const [a, b] = sobem;
  a.faces.forEach((f, i) => f.o.forEach((p) => {
    const g = b.faces[i];
    assert.ok(longe(mover(a.movimentos, f.movimento, aplicar(f.m, p), 1), mover(b.movimentos, g.movimento, aplicar(g.m, p), 0)) < 1e-5);
  }));
  // Onde cada camada fica de verdade: a altura dela, na direção em que a face está virada.
  const alturas = (q: Quadro, para: (v: number[]) => number, vale: (p: P[]) => boolean) =>
    q.faces.filter((f) => vale(f.o)).map((f) => {
      const [o, x, y] = [[0, 0], [1, 0], [0, 1]].map((p) => mover(q.movimentos, f.movimento, aplicar(f.m, p as P), 1));
      const [u, v] = [x.map((n, i) => n - o[i]), y.map((n, i) => n - o[i])];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      return Math.round(para(n) * f.camadas[1] * f.lados[1]) + 0;
    });
  // O fundo inclina 0,7 para trás. Tudo que dobrou nas pontas fica em cima dele, dentro da cesta.
  const paraCima = ([, y, z]: number[]) => y * Math.sin(0.7) + z * Math.cos(0.7);
  for (const q of [a, b, modelo("origami-oval-basket").quadros.at(-1)!]) {
    const doFundo = alturas(q, paraCima, (o) => o.every((p) => Math.abs(p[1]) < 0.1251 && Math.abs(p[0]) > 0.2499) && o.some((p) => Math.abs(p[0]) > 0.3));
    assert.ok(doFundo.length === 16 && doFundo.every((h) => h > 0), doFundo.join());
  }
  // Na ponta direita, contando para dentro da cesta: aba, as duas barras, aba.
  const daPonta = (sinal: number, barra: boolean) =>
    alturas(b, ([x]) => -x, (o) => o.every((p) => p[1] * sinal > 0.124 && p[0] > (barra ? 0.437 : 0.249)) && o.some((p) => p[0] > 0.45) === barra);
  assert.deepEqual([daPonta(1, false), daPonta(1, true), daPonta(-1, true), daPonta(-1, false)], [[0], [1], [1], [2]]);
  // No fim as pontas fecham a boca.
  const beirada = b.faces.flatMap((f) => f.o.filter((p) => Math.abs(p[1]) > 0.499).map((p) => mover(b.movimentos, f.movimento, aplicar(f.m, p), 1)));
  assert.ok(Math.abs(Math.max(...beirada.map((v) => v[0])) - 0.25) < 1e-5);
});

test("cesta: a boca vira oval sem mudar de tamanho, e a borda enrola inteira para dentro", () => {
  const quadros = modelo("origami-oval-basket").quadros;
  const curvos = quadros.filter((q) => q.malha);
  assert.deepEqual(curvos.map((q) => q.acao), ["arredondar", "enrolar", "enrolar"]);
  const pontos = (q: Quadro, k: number) => {
    const m = q.malha!.momentos.at(k)!;
    return Array.from({ length: m.length / 3 }, (_, i): [number, number, number] => [m[i * 3] / 1e4, m[i * 3 + 1] / 1e4, m[i * 3 + 2] / 1e4]);
  };
  // Cada quadro começa onde o anterior parou.
  for (const i of [1, 2]) {
    const [a, b] = [pontos(curvos[i - 1], -1), pontos(curvos[i], 0)];
    assert.ok(a.every((v, k) => longe(v, b[k]) < 1e-3));
  }
  // Os lados dos triângulos no começo e no fim: o papel não muda de medida.
  const lados = (q: Quadro, k: number) => {
    const l = pontos(q, k);
    return q.malha!.triangulos.flatMap((t) => t.map((c, j) => longe(l[q.malha!.cantos[c][0]], l[q.malha!.cantos[t[(j + 1) % 3]][0]])));
  };
  const medida = lados(curvos[0], 0);
  curvos.forEach((q) => lados(q, -1).forEach((d, i) => {
    if (medida[i] > 0.02) assert.ok(Math.abs(d / medida[i] - 1) < 0.08, `${q.passo}: ${d / medida[i] - 1}`);
  }));
});

test("cesta: avisa quando a ordem ou o papel não servem", () => {
  const texto = readFileSync("src/content/animations/origami-oval-basket/animation.yaml", "utf8");
  assert.match(erro(arquivo(QUADRADO, "vincar: { levar: canto.topo, ate: canto.base, nome: m }", "levantar: { linha: m, barra: m }")), /precisa/);
  assert.match(erro(texto.replace(", barra: v15", "")), /diga em "barra"/);
  assert.match(erro(texto.replace("levantar: { linha: f2 }", "enrolar: { linha: c1 }")), /levante as duas paredes/);
  assert.match(erro(texto.replace("levantar: { linha: f2 }", "levantar: { linha: f1 }")), /já está em pé/);
  assert.match(erro(texto.replace("enrolar: { linha: c1 }", "enrolar: { linha: f1 }")), /não é um vinco que dá a volta/);
  assert.match(erro(texto + "      - virar: horizontal\n"), /em pé/);
});

test("trevo: afunda, abre as pétalas e termina com quatro folhas iguais", () => {
  const quadros = modelo("origami-four-leaf-clover").quadros;
  for (const q of quadros.filter((x) => ["colapsar", "desdobrar"].includes(x.acao))) {
    // Nada rasga, e só o centro que afunda cede.
    for (let i = 1; i < 12; i++) {
      assert.ok(rasgo(q, i / 12) < 1e-4, `passo ${q.passo}: ${rasgo(q, i / 12)}`);
      if (!(q.passo === 6 && q.acao === "colapsar")) assert.ok(estica(q, i / 12) < 5e-3, `passo ${q.passo}: ${estica(q, i / 12)}`);
    }
    // O papel avança aos poucos, sem pular de um momento para o outro.
    for (let i = 0; i < 40; i++)
      for (const f of q.faces) for (const p of f.o) {
        const [a, b] = [i, i + 1].map((k) => mover(q.movimentos, f.movimento, aplicar(f.m, p), k / 40));
        assert.ok(longe(a, b) < 0.13, `passo ${q.passo}, momento ${i}: ${longe(a, b)}`);
      }
  }
  const ultimo = quadros.at(-1)!;
  const [x0, x1, y0, y1] = caixa(fim(ultimo));
  assert.ok(Math.abs(x1 - x0 - (y1 - y0)) < 1e-4 && Math.abs(x0 + x1) < 1e-4);
  // Virado um quarto de volta, o contorno é o mesmo.
  const meio = [(x0 + x1) / 2, (y0 + y1) / 2];
  const pontos = fim(ultimo).flat().map((p) => [p[0] - meio[0], p[1] - meio[1]]);
  const raio = (n: number) => Math.max(...pontos.map(([x, y]) => x * Math.cos(n) + y * Math.sin(n)));
  for (let n = 0; n < 1.6; n += 0.1) for (const k of [1, 2, 3]) assert.ok(Math.abs(raio(n) - raio(n + (k * Math.PI) / 2)) < 1e-4);
});

test("colapsar camadas e desdobrar linhas avisam quando não dá", () => {
  const base = [
    "vincar: { levar: canto.topo, ate: canto.base, nome: a }",
    "vincar: { levar: canto.esquerda, ate: canto.direita, nome: b }",
  ];
  assert.match(erro(arquivo(QUADRADO, ...base, "desdobrar: { linhas: [a] }")), /não há dobra para abrir/);
  assert.match(erro(arquivo(QUADRADO, ...base, "desdobrar: { linhas: [c] }")), /c/);
  assert.match(erro(arquivo(QUADRADO, ...base, "colapsar: { vales: [a], montanhas: [b], camadas: 2 de tras }")), /de tras/);
});

test("cruz: as duas pontas dobram juntas para o centro, sem esticar nem rasgar", () => {
  const { quadros } = modelo("cross-pattee-origami");
  const q = quadros.find((x) => x.passo === 10)!;
  for (let i = 0; i <= 20; i++) {
    assert.ok(estica(q, i / 20) < 5e-3 && rasgo(q, i / 20) < 1e-4, `${i}`);
    const x = q.faces.flatMap((f) => f.o.map((p) => mover(q.movimentos, f.movimento, aplicar(f.m, p), i / 20)[0]));
    assert.ok(Math.abs(Math.max(...x) + Math.min(...x)) < 5e-3, `momento ${i}: balançou para um lado`);
  }
});

test("cruz: a segunda peça é cópia da primeira, e as pontas de uma cobrem a barra da outra", () => {
  const { quadros } = modelo("cross-pattee-origami");
  const [copia, , trava] = quadros.slice(-3);
  assert.deepEqual([copia.acao, trava.acao], ["copiar", "juntar"]);
  assert.equal(copia.faces.length % 2, 0);
  for (let i = 0; i <= 24; i++) assert.ok(estica(trava, i / 24) < 5e-3);
  quase(caixa(fim(trava)), [-0.5, 0.5, -0.5, 0.5]);
  // Em cada braço, bem perto do centro, quem está na frente é a ponta daquele braço.
  const metade = copia.faces.length / 2;
  const lugares = fim(trava);
  const naFrente = (p: P) => trava.faces.map((f, i) => ({ i, c: f.camadas[1] })).filter(({ i }) => contem(lugares[i], p)).sort((a, b) => b.c - a.c).map(({ i }) => i);
  const donos = ([[0.012, 0.05], [0.05, 0.012], [0.012, -0.05], [-0.05, 0.012]] as P[]).map((p) => naFrente(p));
  assert.ok(metade > 0 && donos.every((d) => d.length > 8));
  const largura = (i: number) => caixa([lugares[i]]);
  donos.forEach((d, k) => {
    const [x0, x1, y0, y1] = largura(d[0]);
    // As pontas de pé ficam em cima e embaixo; as deitadas, dos lados.
    assert.ok(k % 2 ? Math.max(Math.abs(x0), Math.abs(x1)) >= Math.max(Math.abs(y0), Math.abs(y1)) : Math.max(Math.abs(y0), Math.abs(y1)) >= Math.max(Math.abs(x0), Math.abs(x1)));
  });
});

test("vincar com por, encaixar sem bolso e montagem avisam quando não dá", () => {
  assert.match(erro(arquivo(QUADRADO, "vincar: { por: centro, linha: { por: centro, angulo: 0 } }")), /"por" só funciona junto/);
  assert.match(erro(arquivo(QUADRADO, "vincar: { levar: centro, ate: borda.sup_dir, por: centro }")), /mesmo lugar/);
  assert.match(erro(arquivo(QUADRADO, "encaixar: { linha: { por: centro, angulo: 0 }, mover: canto.topo, camadas: todas }")), /não sai de um bolso/);
  const texto = readFileSync("src/content/animations/cross-pattee-origami/animation.yaml", "utf8");
  assert.match(erro(texto.replace("girar: { peca: b, angulo: 90 }", "girar: { peca: b, angulo: 180 }")), /Gire uma delas/);
  assert.match(erro(texto.replace("camadas: 4 }\n", "camadas: 40 }\n").replace("em: a, camadas: 4", "em: a, camadas: 40")), /pontas soltas/);
});

test("vincar com por leva o ponto até a linha", () => {
  // Um terço de volta: o meio do lado gira em volta do canto e cai na linha do meio.
  const { quadros } = montar(arquivo(
    'papel: { proporcao: "1:1", em_cima: lado, frente: "#1f7a55", verso: "#ffffff" }',
    "vincar: { levar: borda.esquerda, ate: borda.direita, nome: meio }",
    "dobrar: { levar: canto.inf_dir, ate: meio, por: canto.inf_esq }",
  ));
  const pontos = fim(quadros.at(-1)!).flat();
  assert.ok(pontos.some((p) => Math.abs(p[0]) < 1e-4 && Math.abs(p[1] - (Math.sqrt(3) / 2 - 0.5)) < 1e-4));
});

test("tangram: cada peça é uma parte, e as sete fecham o quadrado sem sobra nem falta", () => {
  const { quadros, cores } = modelo("origami-tangram-puzzle");
  assert.deepEqual([...new Set(quadros.map((q) => q.parte))], ["Piece A", "Piece C", "Piece D", "Piece E", "Assembly"]);
  // Os passos do PDF recomeçam em cada parte, e aqui cada um tem um número só dele.
  const passos = [...new Set(quadros.map((q) => q.passo))];
  assert.deepEqual(passos, [...passos].sort((a, b) => a - b));
  assert.equal(quadros.find((q) => q.parte === "Piece C")!.passo, 101);
  assert.equal(cores!.length, 3);
  for (const q of quadros.filter((x) => x.parte !== "Assembly" && ["dobrar", "colapsar", "encaixar"].includes(x.acao))) {
    for (let i = 1; i < 8; i++) assert.ok(rasgo(q, i / 8) < 1e-4, `${q.parte}, passo ${q.passo}: ${rasgo(q, i / 8)}`);
  }
  const ultimo = quadros.at(-1)!;
  const lado = Math.SQRT1_2;
  quase(caixa(fim(ultimo)), [-lado / 2, lado / 2, -lado / 2, lado / 2]);
  // Fora das emendas, todo ponto do quadrado está coberto por uma cor só.
  const lugares = fim(ultimo);
  for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) {
    const p: P = [((i + 0.31) / 20 - 0.5) * lado, ((j + 0.47) / 20 - 0.5) * lado];
    const aqui = new Set(ultimo.faces.flatMap((f, k) => (contem(lugares[k], p) ? [f.cor ?? 0] : [])));
    assert.equal(aqui.size, 1, `${p}`);
  }
});

test("montagem: avisa quando falta a posição ou o tamanho está errado", () => {
  const texto = readFileSync("src/content/animations/origami-tangram-puzzle/animation.yaml", "utf8");
  assert.match(erro(texto.replace("tamanho: 50% }", "tamanho: meio }")), /lado menor do papel/);
  assert.match(erro(texto.replace("em: [50%, 25%]", "em: [50%]")), /meio da peça/);
  assert.match(erro(texto.replace("parado: canto.sup_dir", "parado: deitado")), /ponto/);
  assert.match(erro(arquivo(QUADRADO, "posicionar: { peca: a, em: [50%, 50%] }")), /montagem/);
});
