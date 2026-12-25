import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import { descrever } from "../lib/dobras/leitor";
import { compactar, montarRoteiro } from "../lib/dobras/roteiro";
import Modelos, { type Modelo } from "./Modelos";

// Página de teste do motor de dobras. Não aparece no menu nem no sitemap.
export const metadata: Metadata = {
  title: "Teste do motor de dobras",
  robots: { index: false, follow: false },
};

const PASTAS = ["src/content/animations", "app/lib/dobras/exemplos"];

async function lerModelos(): Promise<Modelo[]> {
  const listas = await Promise.all(
    PASTAS.map(async (pasta) => {
      const caminho = path.join(process.cwd(), pasta);
      const arquivos = (await readdir(caminho)).filter((a) => a.endsWith(".yaml")).sort();
      return Promise.all(
        arquivos.map(async (arquivo) => {
          const { roteiro, problemas } = montarRoteiro(await readFile(path.join(caminho, arquivo), "utf8"));
          return { nome: arquivo.replace(".yaml", ""), roteiro: roteiro && compactar(roteiro), problemas: problemas.map(descrever) };
        })
      );
    })
  );
  return listas.flat();
}

export default async function TesteAnimacaoPage() {
  return (
    <div className="mx-auto max-w-4xl px-6 py-12">
      <h2 className="text-4xl font-semibold tracking-tight">Teste do motor de dobras</h2>
      <p className="mt-3 text-[var(--muted)]">
        Cada animação abaixo sai só do arquivo de passos. Arraste o papel para girar.
      </p>
      <Modelos modelos={await lerModelos()} />
    </div>
  );
}
