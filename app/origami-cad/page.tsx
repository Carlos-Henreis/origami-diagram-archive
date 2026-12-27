import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import type { Metadata } from "next";
import { listarAnimacoes } from "../lib/dobras/arquivos";
import Editor, { type Exemplo } from "./Editor";

// Não aparece no menu nem no sitemap.
export const metadata: Metadata = {
  title: "Origami CAD",
  robots: { index: false, follow: false },
};

const EXEMPLOS = path.join(process.cwd(), "app/lib/dobras/exemplos");

// O título e o autor do diagrama, para o Short já vir preenchido.
function lerFicha(slug: string) {
  const arquivo = path.join(process.cwd(), "src/content/diagrams", `${slug}.yaml`);
  if (!existsSync(arquivo)) return {};
  const { title, originalAuthor: autor } = parse(readFileSync(arquivo, "utf8")) as { title?: string; originalAuthor?: string };
  const titulo = title?.split(/ [—–] /)[0].replace(/ \(Step-by-Step.*\)| Diagram$/g, "");
  const credito = !autor || autor === "N/A" ? "" : autor === "Traditional" ? "Traditional model" : `Original author: ${autor}`;
  return { titulo, credito };
}

function lerExemplos(): Exemplo[] {
  const testes = readdirSync(EXEMPLOS).map((a) => ({ slug: a.replace(".yaml", ""), arquivo: path.join(EXEMPLOS, a) }));
  return [...listarAnimacoes(), ...testes].map(({ slug, arquivo }) => ({
    nome: slug,
    texto: readFileSync(arquivo, "utf8"),
    ...lerFicha(slug),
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
