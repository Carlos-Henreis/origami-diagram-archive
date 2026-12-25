import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { listarAnimacoes } from "../lib/dobras/arquivos";
import { descrever } from "../lib/dobras/leitor";
import { compactar, montarRoteiro } from "../lib/dobras/roteiro";
import Modelos, { type Modelo } from "./Modelos";

// Página de teste do motor de dobras. Não aparece no menu nem no sitemap.
export const metadata: Metadata = {
  title: "Teste do motor de dobras",
  robots: { index: false, follow: false },
};

const EXEMPLOS = path.join(process.cwd(), "app/lib/dobras/exemplos");

function lerModelos(): Modelo[] {
  const exemplos = readdirSync(EXEMPLOS).map((a) => ({ slug: a.replace(".yaml", ""), arquivo: path.join(EXEMPLOS, a) }));
  return [...listarAnimacoes(), ...exemplos].map(({ slug, arquivo }) => {
    const { roteiro, problemas } = montarRoteiro(readFileSync(arquivo, "utf8"));
    return { nome: slug, roteiro: roteiro && compactar(roteiro), problemas: problemas.map(descrever) };
  });
}

export default function TesteAnimacaoPage() {
  return (
    <div className="mx-auto max-w-4xl px-6 py-12">
      <h2 className="text-4xl font-semibold tracking-tight">Teste do motor de dobras</h2>
      <p className="mt-3 text-[var(--muted)]">
        Cada animação abaixo sai só do arquivo de passos. Arraste o papel para girar.
      </p>
      <Modelos modelos={lerModelos()} />
    </div>
  );
}
