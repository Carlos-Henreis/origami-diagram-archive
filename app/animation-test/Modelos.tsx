"use client";

import { useState } from "react";
import Animacao from "../components/Animacao/Animacao";
import type { Roteiro } from "../lib/dobras/roteiro";

export type Modelo = { nome: string; roteiro: Roteiro | null; problemas: string[] };

export default function Modelos({ modelos }: { modelos: Modelo[] }) {
  const [escolhido, setEscolhido] = useState(0);
  const modelo = modelos[escolhido];
  return (
    <>
      <div className="mt-8 mb-4 flex flex-wrap gap-2">
        {modelos.map(({ nome }, i) => (
          <button
            key={nome}
            type="button"
            aria-pressed={i === escolhido}
            onClick={() => setEscolhido(i)}
            className={`min-h-11 rounded-full border px-4 text-sm font-medium ${
              i === escolhido
                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                : "border-[var(--border)] text-[var(--foreground)]"
            }`}
          >
            {nome}
          </button>
        ))}
      </div>
      {modelo.roteiro && modelo.roteiro.quadros.length > 0 && <Animacao key={modelo.nome} roteiro={modelo.roteiro} />}
      {modelo.problemas.length > 0 && (
        <ul className="mt-4 space-y-1 text-sm text-[var(--muted)]">
          {modelo.problemas.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </>
  );
}
