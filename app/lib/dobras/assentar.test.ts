import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assentarCamadas } from "./assentar";
import { mover } from "./movimento";
import { aplicar, sobrepoe, type P } from "./plano";
import { montarRoteiro } from "./roteiro";

for (const slug of ["christmas-origami-snowman", "sitting-cat-origami-diagram", "baby-chick-origami", "easy-origami-ninja-star-shuriken", "traditional-origami-dove-step-by-step-instructions"]) {
  test(`${slug}: as camadas encostam sem trocar de ordem`, () => {
    const { roteiro } = montarRoteiro(readFileSync(`src/content/animations/${slug}/animation.yaml`, "utf8"));
    const pronto = assentarCamadas(roteiro!);
    pronto.quadros.forEach((q, n) => {
      for (const k of [0, 1]) {
        const lugares = q.faces.map((f) => f.o.map((p) => mover(q.movimentos, f.movimento, aplicar(f.m, p), k).slice(0, 2) as P));
        const ordem = roteiro!.quadros[n].faces.map((f) => f.camadas[k]);
        const altura = q.faces.map((f) => f.camadas[k]);
        ordem.forEach((a, i) => ordem.forEach((b, j) => {
          if (a > b && sobrepoe(lugares[i], lugares[j])) assert.ok(altura[i] - altura[j] >= 1 - 1e-9, `passo ${q.passo}`);
        }));
        assert.ok(Math.max(...altura) - Math.min(...altura) <= Math.max(...ordem) + 1e-9);
      }
    });
  });
}

test("uma folha reta fica na mesma altura dos dois lados da dobra aberta", () => {
  const { roteiro } = montarRoteiro(readFileSync("src/content/animations/baby-chick-origami/animation.yaml", "utf8"));
  const pronto = assentarCamadas(roteiro!);
  let emendas = 0;
  roteiro!.quadros.forEach((q, n) => {
    if (q.passo !== 17) return;
    for (const k of [0, 1]) for (const [i, j] of q.planas![k]) {
      assert.equal(pronto.quadros[n].faces[i].camadas[k], pronto.quadros[n].faces[j].camadas[k]);
      if (q.faces[i].camadas[k] !== q.faces[j].camadas[k]) emendas++;
    }
  });
  // De perfil, a folha da frente e a de trás vão das costas aos pés.
  assert.ok(emendas > 0);
});
