import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { listarAnimacoes } from "../lib/dobras/arquivos";
import Editor, { type Exemplo } from "./Editor";

// Não aparece no menu nem no sitemap.
export const metadata: Metadata = {
  title: "Origami CAD",
  robots: { index: false, follow: false },
};

const EXEMPLOS = path.join(process.cwd(), "app/lib/dobras/exemplos");

function lerExemplos(): Exemplo[] {
  const testes = readdirSync(EXEMPLOS).map((a) => ({ slug: a.replace(".yaml", ""), arquivo: path.join(EXEMPLOS, a) }));
  return [...listarAnimacoes(), ...testes].map(({ slug, arquivo }) => ({
    nome: slug,
    texto: readFileSync(arquivo, "utf8"),
  }));
}

export default function OrigamiCadPage() {
  return (
    <div lang="pt-BR" className="mx-auto max-w-[100rem] px-4 py-8 sm:px-6 sm:py-12">
      <h2 className="text-3xl font-semibold tracking-tight">Origami CAD</h2>
      <p className="mt-2 max-w-prose text-[var(--muted)]">
        Escreva os passos e veja a dobra. O texto fica só neste navegador: para publicar, baixe o arquivo e envie no
        Keystatic.
      </p>
      <Editor exemplos={lerExemplos()} />
    </div>
  );
}
