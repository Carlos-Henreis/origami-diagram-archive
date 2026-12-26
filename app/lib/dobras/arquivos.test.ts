import assert from "node:assert/strict";
import { test } from "node:test";
import { animacaoDoModelo, listarAnimacoes } from "./arquivos";

test("página do modelo: mostra a animação completa", () => {
  const slug = "sitting-cat-origami-diagram";
  assert.ok(animacaoDoModelo(slug, `/animations/${slug}/animation.yaml`));
  assert.ok(listarAnimacoes().some((a) => a.slug === slug));
});

test("página do modelo: sem o campo ou sem o arquivo, não há animação", () => {
  assert.equal(animacaoDoModelo("origami-tangram-puzzle", null), null);
  assert.equal(animacaoDoModelo("origami-tangram-puzzle", "/animations/x/animation.yaml"), null);
});
