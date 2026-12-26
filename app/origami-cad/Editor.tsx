"use client";

import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import Animacao from "../components/Animacao/Animacao";
import type { Roteiro } from "../lib/dobras/roteiro";
import type { Aviso, Resposta } from "./motor.worker";

export type Exemplo = { nome: string; texto: string };

const EM_BRANCO = `papel: { proporcao: "1:1", em_cima: lado, frente: "#d6503f", verso: "#ffffff" }
cena: { fundo: "#23303d" }
passos:
  - n: 1
    fazer:
      - vincar: { levar: borda.topo, ate: borda.base, nome: meio }
`;
const GUARDADO = "origami-cad:texto";
// Quanto esperar depois da última tecla, e quanto o motor pode demorar.
const PAUSA = 400;
const LIMITE = 10_000;

const CAMPO =
  "h-11 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]";

// O armazenamento do navegador pode estar bloqueado. Sem ele, só não guarda.
function guardar(texto: string) {
  try {
    localStorage.setItem(GUARDADO, texto);
  } catch {}
}
function lerGuardado() {
  try {
    return localStorage.getItem(GUARDADO);
  } catch {
    return null;
  }
}

export default function Editor({ exemplos }: { exemplos: Exemplo[] }) {
  // null até ler o que está guardado, que só existe no navegador.
  const [texto, setTexto] = useState<string | null>(null);
  const [roteiro, setRoteiro] = useState<Roteiro | null>(null);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [calculando, setCalculando] = useState(true);
  const area = useRef<HTMLTextAreaElement>(null);
  const numeros = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTexto(lerGuardado() ?? exemplos[0]?.texto ?? EM_BRANCO);
  }, [exemplos]);

  useEffect(() => {
    if (texto === null) return;
    let motor: Worker | undefined;
    let limite: ReturnType<typeof setTimeout> | undefined;
    const espera = setTimeout(() => {
      guardar(texto);
      setCalculando(true);
      const encerrar = (resposta: Resposta) => {
        clearTimeout(limite);
        motor?.terminate();
        // Sem animação nova, a última que funcionou continua na tela.
        if (resposta.roteiro) setRoteiro(resposta.roteiro);
        setAvisos(resposta.avisos);
        setCalculando(false);
      };
      const falha = (mensagem: string) => encerrar({ roteiro: null, avisos: [{ nivel: "erro", texto: mensagem }] });
      motor = new Worker(new URL("./motor.worker.ts", import.meta.url));
      motor.onmessage = ({ data }: MessageEvent<Resposta>) => encerrar(data);
      motor.onerror = () => falha("não consegui carregar o motor. Recarregue a página");
      limite = setTimeout(() => falha("o cálculo passou de 10 segundos e foi interrompido"), LIMITE);
      motor.postMessage(texto);
    }, PAUSA);
    return () => {
      clearTimeout(espera);
      clearTimeout(limite);
      motor?.terminate();
    };
  }, [texto]);

  const linhas = (texto ?? "").split("\n");
  const comErro = new Set(avisos.filter((a) => a.nivel === "erro").map((a) => a.linha));

  function abrir(nome: string) {
    const novo = nome === "" ? EM_BRANCO : exemplos.find((e) => e.nome === nome)?.texto;
    if (novo === undefined) return;
    const intocado = texto === EM_BRANCO || exemplos.some((e) => e.texto === texto);
    if (intocado || window.confirm("Trocar o texto atual? O que você escreveu será perdido.")) setTexto(novo);
  }

  function irParaLinha(n: number) {
    const a = area.current;
    if (!a) return;
    const inicio = linhas.slice(0, n - 1).reduce((s, l) => s + l.length + 1, 0);
    a.focus({ preventScroll: true });
    a.setSelectionRange(inicio, inicio + linhas[n - 1].length);
    a.scrollTo({ top: (n - 1) * parseFloat(getComputedStyle(a).lineHeight) - a.clientHeight / 2, left: 0 });
    a.scrollIntoView({ block: "nearest" });
  }

  function baixar() {
    const url = URL.createObjectURL(new Blob([texto ?? ""], { type: "text/yaml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "animation.yaml";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2 lg:items-start">
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <select
            aria-label="Abrir um exemplo"
            value="abrir"
            onChange={(e) => abrir(e.target.value)}
            className={`${CAMPO} min-w-0 flex-1 sm:flex-none`}
          >
            <option value="abrir" disabled>
              Abrir…
            </option>
            <option value="">Em branco</option>
            {exemplos.map(({ nome }) => (
              <option key={nome} value={nome}>
                {nome}
              </option>
            ))}
          </select>
          <button type="button" onClick={baixar} className={`${CAMPO} ml-auto flex items-center gap-2`}>
            <Download size={16} />
            Baixar .yaml
          </button>
        </div>

        <div className="flex h-[45svh] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-base leading-6 focus-within:border-[var(--accent)] sm:text-sm sm:leading-6 lg:h-[60svh]">
          <div
            aria-hidden
            className="shrink-0 overflow-hidden border-r border-[var(--border)] py-3 text-right text-[var(--muted)] select-none"
          >
            <div ref={numeros}>
              {linhas.map((_, i) => (
                <div
                  key={i}
                  className={`px-3 ${comErro.has(i + 1) ? "bg-[var(--accent)] text-[var(--accent-foreground)]" : ""}`}
                >
                  {i + 1}
                </div>
              ))}
            </div>
          </div>
          <textarea
            ref={area}
            aria-label="Arquivo de passos"
            value={texto ?? ""}
            onChange={(e) => setTexto(e.target.value)}
            onScroll={(e) => {
              if (numeros.current) numeros.current.style.transform = `translateY(${-e.currentTarget.scrollTop}px)`;
            }}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="min-w-0 flex-1 resize-none bg-transparent px-3 py-3 whitespace-pre text-[var(--foreground)] outline-none"
          />
        </div>

        <div role="status" className="mt-3 text-sm">
          {avisos.length === 0 && <p className="text-[var(--muted)]">{calculando ? "Calculando…" : "Sem erros."}</p>}
          <ul className="space-y-1">
            {avisos.map(({ nivel, texto: mensagem, linha }, i) => (
              <li key={i} className={nivel === "erro" ? "text-[var(--foreground)]" : "text-[var(--muted)]"}>
                <strong>{nivel === "erro" ? "Erro" : "Aviso"}:</strong>{" "}
                {linha ? (
                  <button
                    type="button"
                    onClick={() => irParaLinha(linha)}
                    className="min-h-6 text-left underline underline-offset-4"
                  >
                    {mensagem}
                  </button>
                ) : (
                  mensagem
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="min-w-0 lg:sticky lg:top-6">
        {roteiro ? (
          <Animacao roteiro={roteiro} />
        ) : (
          <div className="grid aspect-square max-h-[60svh] w-full place-items-center rounded-2xl border border-dashed border-[var(--border)] px-6 text-center text-[var(--muted)]">
            {calculando ? "Calculando…" : "A animação aparece aqui quando o texto tiver pelo menos uma dobra sem erro."}
          </div>
        )}
      </div>
    </div>
  );
}
