import { GeistSans } from "geist/font/sans";
import type { Roteiro } from "../../lib/dobras/roteiro";
import { criarCena, tempos } from "./cena";
import { nomeDoPasso, titulo } from "./titulo";

// Grava a animação num MP4 vertical, quadro a quadro, no próprio navegador.
// Não é uma gravação de tela: cada momento é desenhado e codificado na ordem,
// então o vídeo sai liso mesmo num computador lento.

const [LARGURA, ALTURA, POR_SEGUNDO] = [1080, 1920, 30];
// O palco fica longe das bordas, onde o YouTube põe o título e os botões.
const PALCO = { topo: 400, altura: 1000 };
const ABERTURA = 2.2;
const ENCERRAMENTO = 3.2;
const OURO = "#d6a13a";
const AMOSTRAS = 48000;

// Acima disto o YouTube publica como vídeo comum, e não como Short.
export const LIMITE_DO_SHORT = 180;

export const duracaoDoShort = (roteiro: Roteiro) => ABERTURA + tempos(roteiro).total + ENCERRAMENTO;

type Pedido = {
  roteiro: Roteiro;
  nome: string;
  credito: string;
  // Endereço do MP3.
  musica: string;
  aoAvancar: (parte: number) => void;
  sinal: AbortSignal;
};

const suave = (p: number) => {
  const x = Math.max(0, Math.min(1, p));
  return x * x * (3 - 2 * x);
};

export async function gravarShort({ roteiro, nome, credito, musica, aoAvancar, sinal }: Pedido): Promise<Blob> {
  const { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo } = await import("mediabunny");
  const bitrate = 8_000_000;
  if (!(await canEncodeVideo("avc", { width: LARGURA, height: ALTURA, bitrate }))) {
    throw new Error("Este navegador não grava MP4. Abra a página no Chrome ou no Edge do computador.");
  }
  const som = { codec: "aac" as const, bitrate: 192_000 };
  if (!(await canEncodeAudio("aac", { sampleRate: AMOSTRAS, numberOfChannels: 2, bitrate: som.bitrate }))) {
    // O Chrome do Linux, por exemplo, não traz este codificador.
    (await import("@mediabunny/aac-encoder")).registerAacEncoder();
  }

  const segundos = Math.ceil(duracaoDoShort(roteiro) * POR_SEGUNDO) / POR_SEGUNDO;
  const trilha = await montarTrilha(musica, segundos);
  const pintor = await criarPintor(roteiro, nome, credito);
  const saida = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  try {
    const [video, audio] = [new CanvasSource(pintor.tela, { codec: "avc", bitrate, keyFrameInterval: 2 }), new AudioBufferSource(som)];
    saida.addVideoTrack(video, { frameRate: POR_SEGUNDO });
    saida.addAudioTrack(audio);
    await saida.start();
    const quadros = Math.round(segundos * POR_SEGUNDO);
    let respiro = performance.now();
    for (let i = 0; i < quadros; i++) {
      sinal.throwIfAborted();
      // Um segundo de música de cada vez, junto com a imagem.
      if (i % POR_SEGUNDO === 0) await audio.add(fatiar(trilha, i / POR_SEGUNDO));
      pintor.pintar(i / POR_SEGUNDO);
      await video.add(i / POR_SEGUNDO, 1 / POR_SEGUNDO);
      if (performance.now() - respiro > 80) {
        aoAvancar(i / quadros);
        await respirar();
        respiro = performance.now();
      }
    }
    await saida.finalize();
    return new Blob([saida.target.buffer!], { type: "video/mp4" });
  } catch (e) {
    if (saida.state === "started" || saida.state === "pending") await saida.cancel();
    throw e;
  } finally {
    pintor.descartar();
  }
}

// Deixa a página responder. Um "setTimeout" ficaria lento com a aba escondida.
function respirar() {
  return new Promise<void>((pronto) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      pronto();
    };
    port2.postMessage(null);
  });
}

// ---------- imagem ----------

async function criarPintor(roteiro: Roteiro, nome: string, credito: string) {
  // Só a primeira da lista: a reserva dela depende de letras instaladas. Se não
  // carregar, o vídeo sai com a letra comum.
  const geist = GeistSans.style.fontFamily.split(",")[0];
  const letra = `${geist}, sans-serif`;
  await Promise.all([700, 600, 400].map((peso) => document.fonts.load(`${peso} 60px ${geist}`))).catch(() => {});

  // A cena precisa de um lugar na página, mas não aparece.
  const palco = document.createElement("div");
  palco.setAttribute("aria-hidden", "true");
  palco.style.cssText = `position:fixed;left:-${LARGURA * 2}px;top:0;width:${LARGURA}px;height:${PALCO.altura}px;pointer-events:none`;
  document.body.append(palco);
  const olhar = { guinada: 0, inclinacao: 0.3 };
  const cena = criarCena(palco, roteiro, olhar);
  cena.ajustar(1);

  const tela = document.createElement("canvas");
  [tela.width, tela.height] = [LARGURA, ALTURA];
  const x = tela.getContext("2d", { alpha: false })!;
  x.textAlign = "center";
  const fundo = roteiro.fundo ?? "#121510";
  const [tinta, apagado] = claro(fundo) ? ["#241d16", "rgba(36,29,22,.2)"] : ["#f6f1e7", "rgba(246,241,231,.22)"];
  const destaque = claro(fundo) ? "#8a4d0f" : OURO;

  // Quebra em linhas e, se ainda não couber, diminui a letra. O que está entre
  // parênteses fica junto.
  const escrever = (texto: string, y: number, peso: number, corpo: number, cor: string, linhasNoMaximo = 2, largura = 900) => {
    let linhas: string[] = [];
    for (let t = corpo; t > 20; t -= 4) {
      x.font = `${peso} ${t}px ${letra}`;
      linhas = [];
      for (const palavra of texto.match(/\([^)]*\)|\S+/g) ?? []) {
        const junto = linhas.length ? `${linhas.at(-1)} ${palavra}` : palavra;
        if (linhas.length && x.measureText(junto).width <= largura) linhas[linhas.length - 1] = junto;
        else linhas.push(palavra);
      }
      corpo = t;
      if (linhas.length <= linhasNoMaximo && linhas.every((l) => x.measureText(l).width <= largura)) break;
    }
    x.fillStyle = cor;
    linhas.forEach((l, i) => x.fillText(l, LARGURA / 2, y + i * corpo * 1.15));
    return y + (linhas.length - 1) * corpo * 1.15;
  };

  const { quadros } = roteiro;
  const passos = [...new Set(quadros.map((q) => q.passo))];
  const fimDasDobras = ABERTURA + cena.total;

  function progresso(passo: number, dobrado: number) {
    const [largura, vao, y] = [760, 8, 1420];
    const esquerda = (LARGURA - largura) / 2;
    // Com passos demais, os pedaços ficariam finos: vira uma barra só.
    const partes = passos.length > 24 ? 1 : passos.length;
    const cada = (largura - vao * (partes - 1)) / partes;
    for (let i = 0; i < partes; i++) {
      x.fillStyle = apagado;
      x.fillRect(esquerda + i * (cada + vao), y, cada, 8);
      const cheio = partes === 1 ? dobrado : i <= passos.indexOf(passo) ? 1 : 0;
      x.fillStyle = destaque;
      x.fillRect(esquerda + i * (cada + vao), y, cada * cheio, 8);
    }
  }

  return {
    tela,
    pintar(t: number) {
      const [abrindo, fechando] = [t < ABERTURA, t >= fimDasDobras];
      // O modelo pronto gira na abertura e no fim. Nas dobras, só um balanço.
      if (abrindo) olhar.guinada = -0.75 + 0.9 * suave(t / ABERTURA);
      else if (fechando) olhar.guinada = -0.3 - 0.55 * Math.sin(((t - fimDasDobras) / ENCERRAMENTO) * Math.PI * 2);
      else olhar.guinada = -0.3 + 0.12 * Math.sin((t - ABERTURA) * 0.5) * suave((fimDasDobras - t) / 2);
      const tempo = abrindo || fechando ? cena.total : t - ABERTURA;
      const q = quadros[cena.desenhar(tempo)];

      x.fillStyle = fundo;
      x.fillRect(0, 0, LARGURA, ALTURA);
      x.drawImage(cena.tela, 0, PALCO.topo, LARGURA, PALCO.altura);
      const y = escrever(nome || "Origami", 235, 700, 84, tinta);
      if (credito.trim()) escrever(credito, y + 80, 400, 40, destaque, 1);
      if (fechando) {
        escrever("Free diagram and PDF", 1500, 600, 50, tinta);
        escrever("origami.cahenre.com.br", 1572, 600, 46, destaque);
      } else if (!abrindo) {
        progresso(q.passo, tempo / cena.total);
        escrever(nomeDoPasso(q.passo, q.parte), 1490, 600, 42, destaque, 1);
        escrever(titulo(q), 1562, 700, 60, tinta, 2, 860);
      }
    },
    descartar() {
      cena.descartar();
      palco.remove();
    },
  };
}

function claro(cor: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

// ---------- música ----------

const EMENDA = 0.6;

// A música repete até cobrir o vídeo, com uma emenda suave, e some no fim.
async function montarTrilha(endereco: string, segundos: number) {
  const resposta = await fetch(endereco);
  if (!resposta.ok) throw new Error("Não consegui carregar a música. Tente de novo.");
  const contexto = new OfflineAudioContext(2, Math.ceil(segundos * AMOSTRAS), AMOSTRAS);
  const musica = await contexto.decodeAudioData(await resposta.arrayBuffer());
  const volume = await nivelar(musica);

  const geral = contexto.createGain();
  geral.connect(contexto.destination);
  geral.gain.setValueAtTime(0, 0);
  geral.gain.linearRampToValueAtTime(volume, 0.4);
  geral.gain.setValueAtTime(volume, Math.max(0.4, segundos - 2));
  geral.gain.linearRampToValueAtTime(0, segundos);

  const passo = musica.duration - EMENDA;
  // As duas pontas se cruzam sem o volume cair no meio.
  const [sobe, desce] = [Math.sin, Math.cos].map((f) => Float32Array.from({ length: 32 }, (_, i) => f(((i / 31) * Math.PI) / 2)));
  for (let inicio = 0; inicio < segundos; inicio += passo) {
    const fonte = contexto.createBufferSource();
    const ganho = contexto.createGain();
    fonte.buffer = musica;
    fonte.connect(ganho).connect(geral);
    if (inicio > 0) ganho.gain.setValueCurveAtTime(sobe, inicio, EMENDA);
    if (inicio + passo < segundos) ganho.gain.setValueCurveAtTime(desce, inicio + passo, EMENDA);
    fonte.start(inicio);
  }
  return contexto.startRendering();
}

// Quanto aumentar para chegar perto do volume do YouTube (-14 LUFS), sem
// estourar. Os dois filtros imitam o ouvido, como na norma BS.1770.
async function nivelar(musica: AudioBuffer) {
  const contexto = new OfflineAudioContext(2, musica.length, musica.sampleRate);
  const fonte = contexto.createBufferSource();
  fonte.buffer = musica;
  const [agudos, graves] = [contexto.createBiquadFilter(), contexto.createBiquadFilter()];
  Object.assign(agudos, { type: "highshelf" });
  agudos.frequency.value = 1500;
  agudos.gain.value = 4;
  Object.assign(graves, { type: "highpass" });
  graves.frequency.value = 38;
  graves.Q.value = -6;
  fonte.connect(agudos).connect(graves).connect(contexto.destination);
  fonte.start();
  const ouvido = await contexto.startRendering();
  let [energia, pico] = [0, 1e-6];
  for (let c = 0; c < 2; c++) {
    for (const v of ouvido.getChannelData(c)) energia += v * v;
    for (const v of musica.getChannelData(Math.min(c, musica.numberOfChannels - 1))) pico = Math.max(pico, Math.abs(v));
  }
  const volume = -0.691 + 10 * Math.log10(Math.max(1e-9, energia / ouvido.length));
  return Math.min(10 ** ((-14 - volume) / 20), 10 ** (-1.5 / 20) / pico);
}

function fatiar(trilha: AudioBuffer, segundo: number) {
  const [de, ate] = [segundo * AMOSTRAS, Math.min(trilha.length, (segundo + 1) * AMOSTRAS)];
  const fatia = new AudioBuffer({ length: ate - de, numberOfChannels: 2, sampleRate: AMOSTRAS });
  for (let c = 0; c < 2; c++) fatia.copyToChannel(trilha.getChannelData(c).subarray(de, ate), c);
  return fatia;
}
