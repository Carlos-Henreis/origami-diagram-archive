"use client";

import { useEffect, useRef } from "react";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  acceptCompletion,
  clearSnippet,
  completionStatus,
  nextSnippetField,
  prevSnippetField,
  snippet,
  snippetKeymap,
  startCompletion,
  type Completion,
  type CompletionContext,
} from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab, isolateHistory } from "@codemirror/commands";
import {
  HighlightStyle,
  StreamLanguage,
  bracketMatching,
  codeFolding,
  foldGutter,
  foldKeymap,
  foldService,
  indentService,
  indentUnit,
  syntaxHighlighting,
} from "@codemirror/language";
import { lintGutter, setDiagnostics } from "@codemirror/lint";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { EditorState, RangeSetBuilder, StateEffect, StateField } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  WidgetType,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { CAMPOS } from "../lib/dobras/operacoes";
import { sugerir, trechosDosPassos, type Opcao } from "../lib/dobras/sugestoes";
import type { Aviso } from "./motor.worker";

// ---------- cores do texto ----------

const linguagem = StreamLanguage.define<{ valor: boolean }>({
  startState: () => ({ valor: false }),
  token(fluxo, estado) {
    if (fluxo.sol()) estado.valor = false;
    if (fluxo.eatSpace()) return null;
    if (fluxo.match(/^#.*/)) return "comment";
    if (fluxo.match(/^"[^"]*"?|^'[^']*'?/)) return "string";
    const chave = fluxo.match(/^[a-z_]+(?=:(\s|$))/) as RegExpMatchArray | null;
    if (chave) return Object.hasOwn(CAMPOS, chave[0]) ? "keyword" : "propertyName";
    if (fluxo.match(/^\d+(\.\d+)?%?(?![\w.])/)) return "number";
    if (fluxo.match(/^(canto|borda)\.[a-z_]*|^centro\b/)) return "atom";
    if (fluxo.match(/^x(?=\s)|^[-:,{}[\]]/)) return "punctuation";
    if (fluxo.match(/^(vale|montanha|sim|nao|todas|horizontal|vertical|lado|ponta|cima|baixo|esquerda|direita)\b/))
      return "bool";
    if (!fluxo.match(/^[\p{L}\d_.]+/u)) fluxo.next();
    return null;
  },
  languageData: { commentTokens: { line: "#" }, closeBrackets: { brackets: ["{", "[", '"'] } },
});

const cores = HighlightStyle.define([
  { tag: tags.comment, color: "var(--muted)", fontStyle: "italic" },
  { tag: tags.string, color: "light-dark(#4b6420, #a9c98b)" },
  { tag: tags.keyword, color: "light-dark(#94500f, #e3b04e)", fontWeight: "600" },
  { tag: tags.propertyName, color: "light-dark(#2b5f86, #8fbadb)" },
  { tag: [tags.number, tags.bool], color: "light-dark(#a3401c, #ec9f7f)" },
  { tag: tags.atom, color: "light-dark(#6a4596, #c7aae6)" },
  { tag: tags.punctuation, color: "var(--muted)" },
]);

const aparencia = EditorView.theme({
  "&": { height: "100%", color: "var(--foreground)", backgroundColor: "transparent", fontSize: "inherit" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", lineHeight: "1.7" },
  ".cm-content": { padding: "12px 0", caretColor: "var(--accent)" },
  ".cm-line": { padding: "0 16px 0 8px" },
  ".cm-cursor": { borderLeftColor: "var(--accent)", borderLeftWidth: "2px" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground": {
    backgroundColor: "color-mix(in srgb, var(--accent) 28%, transparent)",
  },
  ".cm-gutters": { backgroundColor: "transparent", color: "var(--muted)", border: "none" },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 4px 0 12px", minWidth: "36px" },
  ".cm-gutter-lint": { width: "14px" },
  ".cm-gutter-lint .cm-gutterElement": { padding: "0 2px" },
  ".cm-foldGutter .cm-gutterElement": { padding: "0 4px", cursor: "pointer" },
  ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--foreground) 5%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--foreground)" },
  ".cm-passo": { backgroundColor: "var(--accent-soft)", boxShadow: "inset 2px 0 0 var(--accent)" },
  ".cm-matchingBracket, &.cm-focused .cm-matchingBracket": {
    backgroundColor: "transparent",
    outline: "1px solid var(--accent)",
    borderRadius: "2px",
  },
  "input.cm-amostra::-webkit-color-swatch-wrapper": { padding: "0" },
  "input.cm-amostra::-webkit-color-swatch": { border: "none" },
  "input.cm-amostra::-moz-color-swatch": { border: "none" },
  ".cm-foldPlaceholder": {
    backgroundColor: "var(--surface-muted)",
    border: "none",
    color: "var(--muted-strong)",
    padding: "0 6px",
  },
  ".cm-tooltip": {
    backgroundColor: "var(--surface-elevated)",
    color: "var(--foreground)",
    border: "1px solid var(--border)",
    borderRadius: "10px",
    overflow: "hidden",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul": { fontFamily: "inherit", maxHeight: "15em" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": { padding: "5px 12px", lineHeight: "1.5" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": {
    backgroundColor: "var(--accent)",
    color: "var(--accent-foreground)",
  },
  ".cm-completionMatchedText": { textDecoration: "none", fontWeight: "700" },
  ".cm-completionDetail": {
    fontStyle: "normal",
    color: "var(--muted)",
    marginLeft: "12px",
    fontFamily: "Arial, Helvetica, sans-serif",
  },
  "li[aria-selected] .cm-completionDetail": { color: "inherit" },
  ".cm-snippetField": { backgroundColor: "var(--accent-soft)" },
  ".cm-diagnostic": {
    padding: "8px 12px",
    maxWidth: "min(28rem, 80vw)",
    fontFamily: "Arial, Helvetica, sans-serif",
    borderLeft: "none",
  },
  ".cm-panels": { backgroundColor: "var(--surface-muted)", color: "var(--foreground)", borderColor: "var(--border)" },
  ".cm-textfield": { backgroundColor: "var(--surface)", borderColor: "var(--border)", borderRadius: "6px" },
  ".cm-button": {
    backgroundImage: "none",
    backgroundColor: "var(--surface)",
    borderColor: "var(--border)",
    borderRadius: "6px",
  },
  ".cm-searchMatch": { backgroundColor: "color-mix(in srgb, var(--accent) 35%, transparent)" },
  ".cm-selectionMatch": { backgroundColor: "color-mix(in srgb, var(--foreground) 12%, transparent)" },
});

// ---------- amostra de cor ----------

class Amostra extends WidgetType {
  constructor(readonly cor: string) {
    super();
  }
  eq(outra: Amostra) {
    return outra.cor === this.cor;
  }
  toDOM(view: EditorView) {
    const campo = document.createElement("input");
    campo.type = "color";
    campo.value = this.cor;
    campo.className = "cm-amostra";
    campo.setAttribute("aria-label", `Trocar a cor ${this.cor}`);
    campo.style.cssText =
      "appearance:none;width:1.1em;height:1.1em;margin:0 .35em 0 0;padding:0;border:1px solid var(--border);border-radius:4px;vertical-align:-.2em;cursor:pointer;overflow:hidden;background:none";
    campo.addEventListener("input", () => {
      const de = view.posAtDOM(campo);
      const atual = view.state.sliceDoc(de, de + 9);
      if (/^"#[0-9a-f]{6}"?$/i.test(atual))
        view.dispatch({ changes: { from: de + 1, to: de + 8, insert: campo.value } });
    });
    return campo;
  }
  // Reaproveita o campo, para o seletor não fechar enquanto a cor muda.
  updateDOM(dom: HTMLElement) {
    if (!(dom instanceof HTMLInputElement)) return false;
    dom.value = this.cor;
    dom.setAttribute("aria-label", `Trocar a cor ${this.cor}`);
    return true;
  }
  ignoreEvent() {
    return true;
  }
}

const achaCores = new MatchDecorator({
  regexp: /"(#[0-9a-f]{6})"/gi,
  decorate: (juntar, de, _ate, [, cor]) =>
    juntar(de, de, Decoration.widget({ widget: new Amostra(cor.toLowerCase()), side: -1 })),
});
const amostras = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = achaCores.createDeco(view);
    }
    update(u: ViewUpdate) {
      this.decorations = achaCores.updateDeco(u, this.decorations);
    }
  },
  { decorations: (v) => v.decorations },
);

// ---------- passo em destaque ----------

const marcarPasso = StateEffect.define<number | null>();
const linhasDoPasso = (estado: EditorState, n: number | null) => {
  const juntar = new RangeSetBuilder<Decoration>();
  const trecho = trechosDosPassos(estado.doc.toString()).find((p) => p.n === n);
  if (trecho) {
    for (let l = trecho.de; l <= trecho.ate; l++) {
      const { from } = estado.doc.line(l);
      juntar.add(from, from, Decoration.line({ class: "cm-passo" }));
    }
  }
  return juntar.finish();
};
const destaque = StateField.define<{ n: number | null; deco: DecorationSet }>({
  create: () => ({ n: null, deco: Decoration.none }),
  update(antes, t) {
    let { n } = antes;
    for (const e of t.effects) if (e.is(marcarPasso)) n = e.value;
    return n === antes.n && !t.docChanged ? antes : { n, deco: linhasDoPasso(t.state, n) };
  },
  provide: (c) => EditorView.decorations.from(c, (v) => v.deco),
});

// ---------- autocompletar ----------

const TIPOS: Record<Opcao["grupo"], string> = {
  operacao: "function",
  campo: "property",
  papel: "constant",
  nome: "variable",
  valor: "enum",
};

function completar(contexto: CompletionContext) {
  const s = sugerir(contexto.state.doc.toString(), contexto.pos, contexto.explicit);
  if (!s) return null;
  return {
    from: s.de,
    validFor: /^[\p{L}\d_%"]*$/u,
    options: s.opcoes.map(({ rotulo, grupo, detalhe, modelo }, i): Completion => ({
      label: rotulo,
      type: TIPOS[grupo],
      detail: detalhe,
      // Mantém a ordem da lista: a mais provável primeiro.
      boost: -i,
      apply: modelo
        ? (view, opcao, de, ate) => {
            snippet(modelo)(view, opcao, de, ate);
            // Já mostra o que pode entrar no primeiro espaço.
            setTimeout(() => startCompletion(view));
          }
        : undefined,
    })),
  };
}

// Tab aceita a sugestão aberta. Sem lista, pula para o próximo espaço e mostra o que cabe nele.
const pular = snippetKeymap.of([
  {
    key: "Tab",
    run(view) {
      if (completionStatus(view.state) === "active" && acceptCompletion(view)) return true;
      if (!nextSnippetField(view)) return false;
      setTimeout(() => startCompletion(view));
      return true;
    },
    shift: prevSnippetField,
  },
  { key: "Escape", run: clearSnippet },
]);

const recuo = indentService.of((contexto, pos) => {
  const linha = contexto.lineAt(pos, -1);
  const [espacos] = linha.text.match(/^\s*/)!;
  const conteudo = linha.text.match(/^\s*(?:-\s+)*/)![0].length;
  // Depois de "fazer:" o que vem é filho, e fica mais para dentro.
  return /:\s*$/.test(linha.text) ? conteudo + 2 : espacos.length;
});

const recolher = foldService.of((estado, inicio) => {
  const linha = estado.doc.lineAt(inicio);
  const passo = trechosDosPassos(estado.doc.toString()).find((p) => p.de === linha.number);
  return passo && passo.ate > passo.de ? { from: linha.to, to: estado.doc.line(passo.ate).to } : null;
});

const PORTUGUES = EditorState.phrases.of({
  Find: "Buscar",
  Replace: "Trocar por",
  next: "próximo",
  previous: "anterior",
  all: "todos",
  "match case": "maiúsculas",
  "by word": "palavra inteira",
  regexp: "regex",
  replace: "trocar",
  "replace all": "trocar todos",
  close: "fechar",
  "Fold line": "Recolher",
  "Unfold line": "Abrir",
  "folded code": "passo recolhido",
  unfold: "abrir",
});

export type Controle = { irParaLinha: (n: number) => void };

type Props = {
  texto: string;
  avisos: Aviso[];
  // O passo que a animação está mostrando.
  passo: number | null;
  aoMudar: (texto: string) => void;
  // O cursor entrou em outro passo.
  aoEntrarNoPasso: (n: number) => void;
  controleRef: React.RefObject<Controle | null>;
};

export default function Codigo({ texto, avisos, passo, aoMudar, aoEntrarNoPasso, controleRef }: Props) {
  const lugar = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const avisar = useRef({ aoMudar, aoEntrarNoPasso });
  useEffect(() => {
    avisar.current = { aoMudar, aoEntrarNoPasso };
  });

  useEffect(() => {
    if (!lugar.current) return;
    let passoDoCursor: number | null = null;
    const view = new EditorView({
      parent: lugar.current,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        lintGutter(),
        foldGutter({ openText: "▾", closedText: "▸" }),
        codeFolding({ placeholderText: "…" }),
        recolher,
        history(),
        drawSelection(),
        EditorState.tabSize.of(2),
        indentUnit.of("  "),
        recuo,
        linguagem,
        syntaxHighlighting(cores),
        bracketMatching(),
        closeBrackets(),
        autocompletion({ override: [completar], activateOnCompletion: () => true, icons: false }),
        highlightActiveLine(),
        highlightSelectionMatches(),
        search({ top: true }),
        pular,
        amostras,
        destaque,
        aparencia,
        PORTUGUES,
        EditorView.contentAttributes.of({
          "aria-label": "Arquivo de passos",
          autocapitalize: "off",
          autocorrect: "off",
          spellcheck: "false",
        }),
        keymap.of([
          { key: "Tab", run: acceptCompletion },
          ...closeBracketsKeymap,
          ...completionKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...foldKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) avisar.current.aoMudar(u.state.doc.toString());
          if (!u.selectionSet && !u.docChanged) return;
          const linha = u.state.doc.lineAt(u.state.selection.main.head).number;
          const n = trechosDosPassos(u.state.doc.toString()).findLast((p) => p.de <= linha)?.n ?? null;
          if (n === passoDoCursor) return;
          passoDoCursor = n;
          // Só quando a pessoa mexe no cursor, não quando um arquivo é aberto.
          if (n !== null && view.hasFocus) avisar.current.aoEntrarNoPasso(n);
        }),
      ],
    });
    editor.current = view;
    controleRef.current = {
      irParaLinha(n) {
        const l = view.state.doc.line(Math.min(n, view.state.doc.lines));
        view.focus();
        view.dispatch({ selection: { anchor: l.to }, effects: EditorView.scrollIntoView(l.from, { y: "center" }) });
      },
    };
    return () => {
      controleRef.current = null;
      editor.current = null;
      view.destroy();
    };
  }, [controleRef]);

  // Um texto que veio de fora, como um exemplo aberto. Dá para desfazer.
  useEffect(() => {
    const view = editor.current;
    if (!view || view.state.doc.toString() === texto) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: texto },
      selection: { anchor: 0 },
      scrollIntoView: true,
      annotations: isolateHistory.of("full"),
    });
  }, [texto]);

  useEffect(() => {
    const view = editor.current;
    if (!view) return;
    const { doc } = view.state;
    const marcas = avisos.flatMap(({ nivel, texto: message, linha }) => {
      if (!linha || linha > doc.lines) return [];
      const l = doc.line(linha);
      const from = l.from + l.text.search(/\S|$/);
      return [
        {
          from,
          to: Math.max(from, l.to),
          severity: nivel === "erro" ? ("error" as const) : ("warning" as const),
          message,
        },
      ];
    });
    view.dispatch(setDiagnostics(view.state, marcas));
  }, [avisos]);

  useEffect(() => {
    const view = editor.current;
    if (!view) return;
    const trecho = trechosDosPassos(view.state.doc.toString()).find((p) => p.n === passo);
    view.dispatch({
      effects: [
        marcarPasso.of(passo),
        // Acompanha a animação, menos enquanto a pessoa está escrevendo.
        ...(trecho && !view.hasFocus
          ? [EditorView.scrollIntoView(view.state.doc.line(trecho.de).from, { y: "nearest", yMargin: 60 })]
          : []),
      ],
    });
  }, [passo, texto]);

  return <div ref={lugar} className="h-full min-w-0" />;
}
