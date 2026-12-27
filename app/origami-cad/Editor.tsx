"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import Animacao from "../components/Animacao/Animacao";
import type { Roteiro } from "../lib/dobras/roteiro";
import Short from "./Short";
import type { Controle } from "./Codigo";
import type { Aviso, Resposta } from "./motor.worker";

// O editor só existe no navegador, e só esta página o carrega.
const Codigo = dynamic(() => import("./Codigo"), {
  ssr: false,
  loading: () => <p className="p-4 text-[var(--muted)]">Carregando o editor…</p>,
});

export type Exemplo = { nome: string; texto: string; titulo?: string; credito?: string };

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
  // O passo em que o cursor entrou, e o que a animação está mostrando.
  const [pedido, setPedido] = useState<{ passo: number } | null>(null);
  const [passo, setPasso] = useState<number | null>(null);
  const controle = useRef<Controle | null>(null);
  const entrarNoPasso = useCallback((n: number) => setPedido({ passo: n }), []);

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

  // O modelo que está aberto. Depois de mexer no texto, continua o último.
  const [aberto, setAberto] = useState("");
  const igual = exemplos.find((e) => e.texto === texto)?.nome;
  if (igual !== undefined && igual !== aberto) setAberto(igual);
  const modelo = exemplos.find((e) => e.nome === aberto);

  const erros = avisos.filter((a) => a.nivel === "erro").length;

  function abrir(nome: string) {
    const novo = nome === "" ? EM_BRANCO : exemplos.find((e) => e.nome === nome)?.texto;
    if (novo === undefined) return;
    const intocado = texto === EM_BRANCO || exemplos.some((e) => e.texto === texto);
    if (intocado || window.confirm("Trocar o texto atual? O que você escreveu será perdido.")) {
      setTexto(novo);
      setAberto(nome);
    }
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
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
      <div className="min-w-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex items-center gap-2 border-b border-[var(--border)] p-2">
          <select
            aria-label="Abrir um exemplo"
            value="abrir"
            onChange={(e) => abrir(e.target.value)}
            className={`${CAMPO} min-w-0 flex-1 sm:w-32 sm:flex-none`}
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
          <p role="status" className="ml-auto shrink-0 px-2 text-sm text-[var(--muted)]">
            {calculando ? "Calculando…" : erros ? `${erros} ${erros > 1 ? "erros" : "erro"}` : "Sem erros"}
          </p>
          <button
            type="button"
            onClick={baixar}
            aria-label="Baixar o arquivo .yaml"
            className={`${CAMPO} flex shrink-0 items-center gap-2`}
          >
            <Download size={16} />
            <span className="hidden sm:inline">Baixar</span>
          </button>
        </div>

        {/* 16 px no celular: com menos, o iPhone aproxima a tela ao tocar. */}
        <div className="h-[50svh] min-h-64 text-base sm:text-sm lg:h-[calc(100svh-18rem)] lg:min-h-96">
          {texto !== null && (
            <Codigo
              texto={texto}
              avisos={avisos}
              passo={passo}
              aoMudar={setTexto}
              aoEntrarNoPasso={entrarNoPasso}
              controleRef={controle}
            />
          )}
        </div>

        {avisos.length > 0 && (
          <ul className="max-h-40 space-y-2 overflow-y-auto border-t border-[var(--border)] p-4 text-sm">
            {avisos.map(({ nivel, texto: mensagem, linha }, i) => (
              <li key={i} className={nivel === "erro" ? "text-[var(--foreground)]" : "text-[var(--muted)]"}>
                <strong>{nivel === "erro" ? "Erro" : "Aviso"}:</strong>{" "}
                {linha ? (
                  <button
                    type="button"
                    onClick={() => controle.current?.irParaLinha(linha)}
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
        )}
      </div>

      <div className="min-w-0 lg:sticky lg:top-6">
        {roteiro ? (
          <>
            <Animacao roteiro={roteiro} pedido={pedido} aoMudarPasso={setPasso} />
            <Short
              key={aberto}
              roteiro={roteiro}
              modelo={{ nome: aberto || "origami", titulo: modelo?.titulo ?? "", credito: modelo?.credito ?? "" }}
              bloqueado={calculando || erros > 0}
              campo={CAMPO}
            />
          </>
        ) : (
          <div className="grid aspect-square max-h-[60svh] w-full place-items-center rounded-2xl border border-dashed border-[var(--border)] px-6 text-center text-[var(--muted)]">
            {calculando ? "Calculando…" : "A animação aparece aqui quando o texto tiver pelo menos uma dobra sem erro."}
          </div>
        )}
      </div>
    </div>
  );
}
