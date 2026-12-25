"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Quadro, Roteiro } from "../../lib/dobras/roteiro";
import type { criarCena } from "./cena";

type Cena = ReturnType<typeof criarCena>;

function titulo({ acao, tipo }: Quadro) {
  const lado = tipo === "montanha" ? "mountain" : "valley";
  if (acao === "vincar") return `Fold and unfold (${lado})`;
  if (acao === "dobrar") return tipo === "montanha" ? "Mountain fold" : "Valley fold";
  if (acao === "prega") return "Pleat fold";
  if (acao === "virar") return "Turn the paper over";
  if (acao === "girar") return "Rotate the model";
  if (acao === "puxar") return "Pull out the flap";
  if (acao === "achatar") return "Open and squash";
  if (acao === "colapsar") return "Collapse along the creases";
  if (acao === "desenhar") return "Draw the details";
  return "Enlarged view";
}

const BOTAO =
  "h-11 rounded-full border border-[var(--border)] px-4 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]";

export default function Animacao({ roteiro }: { roteiro: Roteiro }) {
  const { quadros, fundo } = roteiro;
  const palco = useRef<HTMLDivElement>(null);
  const barra = useRef<HTMLInputElement>(null);
  const cena = useRef<Cena | null>(null);
  const tempo = useRef(0);
  const velocidade = useRef(1);
  const arrasto = useRef<[number, number] | null>(null);
  const [indice, setIndice] = useState(0);
  const [tocando, setTocando] = useState(false);
  const [estado, setEstado] = useState<"carregando" | "pronta" | "falhou">("carregando");
  const [fim, setFim] = useState(false);
  const [vista, setVista] = useState(false);

  const desenhar = useCallback(() => {
    const c = cena.current;
    if (!c) return;
    setIndice(c.desenhar(tempo.current));
    setFim(tempo.current >= c.total);
    if (barra.current) barra.current.value = String((tempo.current / c.total) * 1000);
  }, []);

  // Fora da tela, a animação não carrega e não toca.
  useEffect(() => {
    const alvo = palco.current;
    if (!alvo) return;
    const observador = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setVista(true);
      else setTocando(false);
    });
    observador.observe(alvo);
    return () => observador.disconnect();
  }, []);

  // A biblioteca 3D só é baixada quando a animação aparece.
  useEffect(() => {
    const alvo = palco.current;
    if (!alvo || !vista) return;
    let vivo = true;
    let observador: ResizeObserver | undefined;
    tempo.current = 0;
    import("./cena")
      .then(({ criarCena }) => {
        if (!vivo) return;
        cena.current = criarCena(alvo, roteiro);
        observador = new ResizeObserver(() => {
          cena.current?.ajustar();
          desenhar();
        });
        observador.observe(alvo);
        setEstado("pronta");
        setTocando(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      })
      .catch(() => vivo && setEstado("falhou"));
    return () => {
      vivo = false;
      observador?.disconnect();
      cena.current?.descartar();
      cena.current = null;
    };
  }, [roteiro, desenhar, vista]);

  useEffect(() => {
    if (!tocando) return;
    let anterior = performance.now();
    let id = requestAnimationFrame(function quadro(agora) {
      const c = cena.current;
      if (!c) return;
      // Limita o salto quando a aba do navegador fica escondida.
      tempo.current += Math.min(0.06, (agora - anterior) / 1000) * velocidade.current;
      anterior = agora;
      if (tempo.current >= c.total) {
        tempo.current = c.total;
        setTocando(false);
      }
      desenhar();
      id = requestAnimationFrame(quadro);
    });
    return () => cancelAnimationFrame(id);
  }, [tocando, desenhar]);

  const passos = [...new Set(quadros.map((q) => q.passo))];
  const atual = quadros[indice];
  const posicao = passos.indexOf(atual.passo);

  function irPara(i: number) {
    const passo = passos[Math.max(0, Math.min(passos.length - 1, i))];
    const inicio = cena.current?.inicios.find((x) => x.passo === passo)?.inicio;
    if (inicio === undefined) return;
    tempo.current = inicio;
    desenhar();
  }

  return (
    <section aria-label="Folding animation" className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div
        ref={palco}
        role="img"
        aria-label={`Step ${atual.passo}: ${titulo(atual)}`}
        className="relative h-[min(60vh,520px)] cursor-grab touch-pan-y active:cursor-grabbing"
        style={{ background: fundo ?? "var(--surface-muted)" }}
        onPointerDown={(e) => {
          arrasto.current = [e.clientX, e.clientY];
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!arrasto.current) return;
          cena.current?.girar(e.clientX - arrasto.current[0], e.clientY - arrasto.current[1]);
          arrasto.current = [e.clientX, e.clientY];
          desenhar();
        }}
        onPointerUp={() => (arrasto.current = null)}
        onPointerCancel={() => (arrasto.current = null)}
      >
        {estado !== "pronta" && (
          <p className="absolute inset-0 grid place-items-center px-6 text-center text-white">
            {estado === "carregando" ? "Loading animation…" : "This browser could not show the 3D animation."}
          </p>
        )}
      </div>

      <div className="space-y-4 p-5">
        <div>
          <h3 className="text-lg font-semibold">
            Step {atual.passo}. {titulo(atual)}
            {atual.noOlho && <span className="ml-2 text-sm font-normal text-[var(--accent)]">by eye</span>}
            {atual.aproximado && <span className="ml-2 text-sm font-normal text-[var(--accent)]">approximate motion</span>}
          </h3>
          {atual.texto && <p className="mt-1 text-[var(--muted)]">{atual.texto}</p>}
        </div>

        <div className="flex flex-wrap gap-1">
          {passos.map((p, i) => (
            <button
              key={p}
              type="button"
              aria-label={`Go to step ${p}`}
              aria-current={i === posicao ? "step" : undefined}
              onClick={() => irPara(i)}
              className={`h-11 min-w-11 flex-1 border-t-4 text-sm font-semibold ${
                i === posicao ? "border-[var(--accent)] text-[var(--accent)]" : "border-[var(--border)] text-[var(--muted)]"
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="h-11 min-w-24 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--foreground)]"
            onClick={() => {
              if (!tocando && fim) tempo.current = 0;
              setTocando(!tocando);
            }}
          >
            {tocando ? "Pause" : fim ? "Replay" : "Play"}
          </button>
          <button type="button" className={BOTAO} onClick={() => irPara(posicao - 1)}>
            Previous
          </button>
          <button type="button" className={BOTAO} onClick={() => irPara(posicao + 1)}>
            Next
          </button>
          <input
            ref={barra}
            type="range"
            min={0}
            max={1000}
            defaultValue={0}
            aria-label="Position in the animation"
            className="h-11 min-w-32 flex-1 accent-[var(--accent)]"
            onChange={(e) => {
              if (!cena.current) return;
              setTocando(false);
              tempo.current = (Number(e.target.value) / 1000) * cena.current.total;
              desenhar();
            }}
          />
          <select
            aria-label="Speed"
            defaultValue="1"
            className={`${BOTAO} bg-[var(--surface)]`}
            onChange={(e) => (velocidade.current = Number(e.target.value))}
          >
            <option value="0.5">Slow</option>
            <option value="1">Normal</option>
            <option value="2">Fast</option>
          </select>
        </div>
      </div>
    </section>
  );
}
