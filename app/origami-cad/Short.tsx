"use client";

import { useEffect, useRef, useState } from "react";
import { Clapperboard, Download, Shuffle, X } from "lucide-react";
import type { Roteiro } from "../lib/dobras/roteiro";
import { tracks } from "../lib/musicas";

type Props = {
  roteiro: Roteiro;
  // O modelo aberto, para já vir com o título e o crédito.
  modelo: { nome: string; titulo: string; credito: string };
  bloqueado: boolean;
  campo: string;
};

type Estado =
  | { fase: "parado"; erro?: string }
  | { fase: "gravando"; parte: number; musica: string }
  | { fase: "pronto"; url: string; musica: string };

const relogio = (segundos: number) => {
  const s = Math.round(segundos);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export default function Short({ roteiro, modelo, bloqueado, campo }: Props) {
  const [titulo, setTitulo] = useState(modelo.titulo);
  const [credito, setCredito] = useState(modelo.credito);
  const [estado, setEstado] = useState<Estado>({ fase: "parado" });
  // A duração vem da cena, que só carrega quando precisa.
  const [duracao, setDuracao] = useState<{ total: number; limite: number } | null>(null);
  const freio = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);
  const ultima = useRef("");

  useEffect(() => {
    let vivo = true;
    import("../components/Animacao/short").then(
      ({ duracaoDoShort, LIMITE_DO_SHORT }) => vivo && setDuracao({ total: duracaoDoShort(roteiro), limite: LIMITE_DO_SHORT }),
      () => {}
    );
    return () => {
      vivo = false;
    };
  }, [roteiro]);

  useEffect(
    () => () => {
      freio.current?.abort();
      if (url.current) URL.revokeObjectURL(url.current);
    },
    []
  );

  async function gravar() {
    // Sorteia sem repetir a última.
    const opcoes = tracks.filter((t) => tracks.length < 2 || t.slug !== ultima.current);
    const musica = opcoes[Math.floor(Math.random() * opcoes.length)];
    ultima.current = musica.slug;
    const controle = new AbortController();
    freio.current = controle;
    setEstado({ fase: "gravando", parte: 0, musica: musica.title });
    try {
      const { gravarShort } = await import("../components/Animacao/short");
      const video = await gravarShort({
        roteiro,
        nome: titulo,
        credito,
        musica: musica.audioMp3,
        aoAvancar: (parte) => setEstado({ fase: "gravando", parte, musica: musica.title }),
        sinal: controle.signal,
      });
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = URL.createObjectURL(video);
      setEstado({ fase: "pronto", url: url.current, musica: musica.title });
    } catch (e) {
      if (controle.signal.aborted) return setEstado({ fase: "parado" });
      console.error(e);
      setEstado({ fase: "parado", erro: e instanceof Error ? e.message : "O vídeo não foi gerado. Tente de novo." });
    }
  }

  const gravando = estado.fase === "gravando";
  const texto = `${campo} w-full font-normal`;
  return (
    <section aria-label="Short para o YouTube" className="mt-6 space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 @container">
      <div>
        <h3 className="font-semibold">Short para o YouTube</h3>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Vídeo vertical{duracao && ` de ${relogio(duracao.total)}`}, com uma música sorteada da página Music.
        </p>
      </div>
      <div className="grid gap-3 @md:grid-cols-2">
        <label className="block space-y-1 text-sm text-[var(--muted)]">
          <span>Título</span>
          <input value={titulo} disabled={gravando} onChange={(e) => setTitulo(e.target.value)} className={texto} lang="en" />
        </label>
        <label className="block space-y-1 text-sm text-[var(--muted)]">
          <span>Crédito</span>
          <input value={credito} disabled={gravando} onChange={(e) => setCredito(e.target.value)} className={texto} lang="en" />
        </label>
      </div>
      {duracao && duracao.total > duracao.limite && (
        <p className="text-sm text-[var(--accent)]">Passa de 3 minutos. O YouTube vai publicar como vídeo comum, e não como Short.</p>
      )}
      {estado.fase === "parado" && estado.erro && (
        <p role="alert" className="text-sm">
          <strong>Erro:</strong> {estado.erro}
        </p>
      )}

      {gravando ? (
        <div className="space-y-3">
          <div
            role="progressbar"
            aria-label="Gravando o vídeo"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.floor(estado.parte * 100)}
            className="h-2 overflow-hidden rounded-full bg-[var(--surface-muted)]"
          >
            <div className="h-full bg-[var(--accent)]" style={{ width: `${estado.parte * 100}%` }} />
          </div>
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 text-sm text-[var(--muted)]">
              Gravando, {Math.floor(estado.parte * 100)}%. Música: {estado.musica}
            </p>
            <button type="button" onClick={() => freio.current?.abort()} className={`${campo} flex shrink-0 items-center gap-2`}>
              <X size={16} /> Cancelar
            </button>
          </div>
        </div>
      ) : (
        <>
          {estado.fase === "pronto" && (
            <div className="space-y-2">
              <video src={estado.url} controls playsInline className="mx-auto aspect-[9/16] max-h-[70svh] rounded-xl bg-black" />
              <p className="text-center text-sm text-[var(--muted)]">Música: {estado.musica}</p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {estado.fase === "pronto" && (
              <a
                href={estado.url}
                download={`${modelo.nome}-short.mp4`}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold whitespace-nowrap text-[var(--accent-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                <Download size={16} /> Baixar o MP4
              </a>
            )}
            <button
              type="button"
              onClick={gravar}
              disabled={bloqueado}
              className={
                estado.fase === "pronto"
                  ? `${campo} flex flex-1 items-center justify-center gap-2 whitespace-nowrap disabled:opacity-40`
                  : "flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:opacity-40"
              }
            >
              {estado.fase === "pronto" ? <Shuffle size={16} /> : <Clapperboard size={16} />}
              {estado.fase === "pronto" ? "Gravar com outra música" : "Exportar Short"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
