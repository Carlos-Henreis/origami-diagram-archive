"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import type { Quadro, Roteiro } from "../../lib/dobras/roteiro";
import type { criarCena } from "./cena";

type Cena = ReturnType<typeof criarCena>;

function titulo({ acao, tipo }: Quadro) {
  const lado = tipo === "montanha" ? "mountain" : "valley";
  if (acao === "vincar") return `Fold and unfold (${lado})`;
  if (acao === "encaixar") return "Insert into pocket";
  if (acao === "dobrar") return tipo === "montanha" ? "Mountain fold" : "Valley fold";
  if (acao === "prega") return "Pleat fold";
  if (acao === "virar") return "Turn the paper over";
  if (acao === "girar") return "Rotate the model";
  if (acao === "puxar") return "Pull out the flap";
  if (acao === "achatar") return "Open and squash";
  if (acao === "cortar") return "Cut along the line";
  if (acao === "juntar") return "Place one piece on the other";
  if (acao === "copiar") return "Make another one";
  if (acao === "reunir") return "All the pieces, ready to assemble";
  if (acao === "posicionar") return "Put the piece in place";
  if (acao === "virarPeca") return "Turn one piece over";
  if (acao === "girarPeca") return "Rotate one piece";
  if (acao === "reversa") return "Inside reverse fold";
  if (acao === "afundar") return "Sink fold";
  if (acao === "colapsar") return "Collapse along the creases";
  if (acao === "inflar") return "Blow to inflate";
  if (acao === "marcar") return "Sharpen the creases";
  if (acao === "desdobrar") return "Unfold";
  if (acao === "abrir") return "Push the ends to open";
  if (acao === "levantar") return "Raise the side and close the ends";
  if (acao === "arredondar") return "Shape the rim into an oval";
  if (acao === "enrolar") return "Roll the rim inwards";
  if (acao === "armar_caixa") return "Open the box and flatten the bottom";
  if (acao === "armar_barco") return "Pull the points apart";
  if (acao === "desenhar") return "Draw the details";
  return "Enlarged view";
}

const FOCO = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]";
const BOTAO = `grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--surface-muted)] disabled:opacity-40 ${FOCO}`;

// O tamanho segue o espaço que o componente recebe (@container), não a tela.
type Props = {
  roteiro: Roteiro;
  // Leva a animação até um passo. Se ele ainda não existe, espera o próximo roteiro.
  pedido?: { passo: number } | null;
  aoMudarPasso?: (passo: number) => void;
};

export default function Animacao({ roteiro, pedido, aoMudarPasso }: Props) {
  const { quadros, fundo } = roteiro;
  const palco = useRef<HTMLDivElement>(null);
  const barra = useRef<HTMLInputElement>(null);
  const trilho = useRef<HTMLDivElement>(null);
  const cena = useRef<Cena | null>(null);
  const tempo = useRef(0);
  const velocidade = useRef(1);
  const arrasto = useRef<[number, number] | null>(null);
  const olhar = useRef({ guinada: -0.3, inclinacao: 0.3 });
  // Onde a animação estava quando o roteiro mudou, como acontece no /origami-cad.
  const lugar = useRef<ReturnType<Cena["achar"]> | null>(null);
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
    import("./cena")
      .then(({ criarCena }) => {
        if (!vivo) return;
        cena.current = criarCena(alvo, roteiro, olhar.current);
        const primeira = lugar.current === null;
        tempo.current = lugar.current ? cena.current.voltar(lugar.current) : 0;
        observador = new ResizeObserver(() => {
          cena.current?.ajustar();
          desenhar();
        });
        observador.observe(alvo);
        setEstado("pronta");
        if (primeira) setTocando(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      })
      .catch(() => vivo && setEstado("falhou"));
    return () => {
      vivo = false;
      observador?.disconnect();
      if (cena.current) lugar.current = cena.current.achar(tempo.current);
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
  // Um roteiro novo pode ser mais curto que o anterior.
  const atual = quadros[Math.min(indice, quadros.length - 1)];
  const posicao = passos.indexOf(atual.passo);
  // Num modelo de peças diferentes, cada parte conta os passos do 1.
  const partes = new Map(quadros.map((q) => [q.passo, q.parte]));
  const numero = (passo: number) => passo % 100;
  const nome = (passo: number) => (partes.get(passo) ? `${partes.get(passo)}, step ${numero(passo)}` : `Step ${numero(passo)}`);

  useEffect(() => aoMudarPasso?.(atual.passo), [atual.passo, aoMudarPasso]);

  const atendido = useRef<Props["pedido"]>(null);
  useEffect(() => {
    if (!pedido || estado !== "pronta" || atendido.current === pedido) return;
    // Quando o roteiro troca, a cena nova chega logo depois deste efeito.
    const id = setTimeout(() => {
      const c = cena.current;
      const alvo = c?.inicios.find((x) => x.passo === pedido.passo);
      if (!c || !alvo) return;
      atendido.current = pedido;
      if (c.achar(tempo.current).passo === pedido.passo) return;
      tempo.current = alvo.inicio;
      desenhar();
    }, 50);
    return () => clearTimeout(id);
  }, [pedido, roteiro, estado, desenhar]);

  // O passo atual fica no meio do trilho. Rola só o trilho, nunca a página.
  useEffect(() => {
    const t = trilho.current;
    const b = t?.children[posicao] as HTMLElement | undefined;
    if (!t || !b) return;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    t.scrollTo({ left: b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2, behavior: suave ? "smooth" : "auto" });
  }, [posicao]);

  function irPara(i: number) {
    const passo = passos[Math.max(0, Math.min(passos.length - 1, i))];
    const inicio = cena.current?.inicios.find((x) => x.passo === passo)?.inicio;
    if (inicio === undefined) return;
    tempo.current = inicio;
    desenhar();
  }

  return (
    <section
      aria-label="Folding animation"
      className="@container overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
    >
      <div className="@xl:deitada:grid @xl:deitada:grid-cols-2">
        <div
          ref={palco}
          role="img"
          aria-label={`${nome(atual.passo)}: ${titulo(atual)}`}
          className="relative aspect-square max-h-[60svh] w-full cursor-grab @xl:aspect-auto @xl:h-[min(60svh,520px)] @xl:deitada:h-[max(17rem,calc(100svh-3rem))] @xl:deitada:max-h-none touch-pan-y active:cursor-grabbing"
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

        <div className="@container self-center">
          <div className="space-y-3 p-4 @xl:space-y-4 @xl:p-5">
            <div>
              <h3 className="font-semibold @xl:text-lg">
                {nome(atual.passo)}. {titulo(atual)}
                {atual.noOlho && <span className="ml-2 text-sm font-normal text-[var(--accent)]">by eye</span>}
                {atual.aproximado && (
                  <span className="ml-2 text-sm font-normal text-[var(--accent)]">approximate motion</span>
                )}
              </h3>
              {atual.texto && <p className="mt-1 text-[var(--muted)]">{atual.texto}</p>}
            </div>

            <div
              ref={trilho}
              className="relative flex gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
            >
              {passos.map((p, i) => {
                const comeca = partes.get(p) && partes.get(p) !== partes.get(passos[i - 1]);
                return (
                <button
                  key={p}
                  type="button"
                  aria-label={`Go to ${nome(p).replace(/^Step/, "step")}`}
                  aria-current={i === posicao ? "step" : undefined}
                  onClick={() => irPara(i)}
                  className={`h-11 border-t-4 ${comeca ? "flex-none pr-3 whitespace-nowrap" : "min-w-11 flex-1"} text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)] ${
                    i === posicao
                      ? "border-[var(--accent)] text-[var(--accent)]"
                      : "border-[var(--border)] text-[var(--muted)]"
                  }`}
                >
                  {comeca && (
                    <span className="mr-2 rounded-full bg-[var(--surface-muted)] px-2 py-1 text-xs whitespace-nowrap">{partes.get(p)}</span>
                  )}
                  {numero(p)}
                </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={BOTAO}
                aria-label="Previous step"
                disabled={posicao === 0}
                onClick={() => irPara(posicao - 1)}
              >
                <SkipBack size={18} />
              </button>
              <button
                type="button"
                className={`flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-3 text-sm font-semibold text-[var(--accent-foreground)] @xs:w-28 @xs:flex-none ${FOCO}`}
                onClick={() => {
                  if (!tocando && fim) tempo.current = 0;
                  setTocando(!tocando);
                }}
              >
                {tocando ? <Pause size={16} /> : fim ? <RotateCcw size={16} /> : <Play size={16} />}
                <span className="sr-only @xs:not-sr-only">{tocando ? "Pause" : fim ? "Replay" : "Play"}</span>
              </button>
              <button
                type="button"
                className={BOTAO}
                aria-label="Next step"
                disabled={posicao === passos.length - 1}
                onClick={() => irPara(posicao + 1)}
              >
                <SkipForward size={18} />
              </button>
              <input
                ref={barra}
                type="range"
                min={0}
                max={1000}
                defaultValue={0}
                aria-label="Position in the animation"
                className="order-first h-8 w-full accent-[var(--accent)] @xl:order-none @xl:h-11 @xl:w-auto @xl:flex-1"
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
                className={`ml-auto h-11 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--foreground)] ${FOCO}`}
                onChange={(e) => (velocidade.current = Number(e.target.value))}
              >
                <option value="0.5">0.5×</option>
                <option value="1">1×</option>
                <option value="2">2×</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
