import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assentarCamadas } from "./assentar";
import { mover } from "./movimento";
import { aplicar, sobrepoe, type P } from "./plano";
import { montarRoteiro } from "./roteiro";

for (const slug of ["christmas-origami-snowman", "sitting-cat-origami-diagram"]) {
  test(`${slug}: as camadas encostam sem trocar de ordem`, () => {
    const { roteiro } = montarRoteiro(readFileSync(`src/content/animations/${slug}/animation.yaml`, "utf8"));
    const pronto = assentarCamadas(roteiro!);
    pronto.quadros.forEach((q, n) => {
      for (const k of [0, 1]) {
        const lugares = q.faces.map((f) => f.o.map((p) => mover(q.movimentos, f.movimento, aplicar(f.m, p), k).slice(0, 2) as P));
        const ordem = roteiro!.quadros[n].faces.map((f) => f.camadas[k]);
        const altura = q.faces.map((f) => f.camadas[k]);
        ordem.forEach((a, i) => ordem.forEach((b, j) => {
          if (a > b && sobrepoe(lugares[i], lugares[j])) assert.ok(altura[i] - altura[j] >= 1, `passo ${q.passo}`);
        }));
        assert.ok(Math.max(...altura) - Math.min(...altura) <= Math.max(...ordem));
      }
    });
  });
}
