import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { compactar, montarRoteiro, type Roteiro } from "./roteiro";

// Os arquivos de passos ficam em <slug>/animation.yaml, como o Keystatic grava.
export const PASTA = path.join(process.cwd(), "src/content/animations");

export function listarAnimacoes(): { slug: string; arquivo: string }[] {
  if (!existsSync(PASTA)) return [];
  return readdirSync(PASTA, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) =>
      readdirSync(path.join(PASTA, d.name))
        .filter((a) => !a.startsWith("."))
        .map((a) => ({ slug: d.name, arquivo: path.join(PASTA, d.name, a) }))
    )
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

// A animação da página de um modelo, ou null se ela não existe, tem erro ou
// ainda não vai até o fim. "campo" é o valor gravado no diagrama.
export function animacaoDoModelo(slug: string, campo: string | null): Roteiro | null {
  if (!campo) return null;
  const arquivo = path.join(PASTA, slug, path.basename(campo));
  if (!existsSync(arquivo)) return null;
  const { roteiro, problemas } = montarRoteiro(readFileSync(arquivo, "utf8"));
  if (!roteiro?.quadros.length || roteiro.paraEm || problemas.some((p) => p.nivel === "erro")) return null;
  return compactar(roteiro);
}
