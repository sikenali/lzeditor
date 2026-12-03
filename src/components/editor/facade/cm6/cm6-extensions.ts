import { EditorView, keymap, highlightActiveLine, highlightActiveLineGutter, lineNumbers } from "@codemirror/view";
import { EditorState, Compartment, type Extension } from "@codemirror/state";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  HighlightStyle,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
  bracketMatching,
  codeFolding,
  foldGutter,
  foldKeymap,
} from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from "@codemirror/autocomplete";
import { smartPasteExtension, headingShortcutKeymap, backspacePairKeymap } from "./cm6-assist";
import { buildInputTransformExtension } from "./cm6-input-transform";
import { wrapSelection } from "./cm6-commands";

/**
 * Markdown source syntax colours.
 *
 * The stock `defaultHighlightStyle` is tuned for light backgrounds: markdown
 * markers (`#`, `**`, backticks, table pipes) come out as #404740, which is
 * ~1.8:1 against the dark editor background. Colours here are CSS variables
 * so the same style follows the app theme; the values live in code-editor.css.
 */
const lzSourceHighlightStyle = HighlightStyle.define([
  { tag: tags.meta, color: "var(--cm-syn-punctuation)" },
  { tag: tags.processingInstruction, color: "var(--cm-syn-punctuation)" },
  { tag: tags.punctuation, color: "var(--cm-syn-punctuation)" },
  { tag: tags.contentSeparator, color: "var(--cm-syn-punctuation)" },
  { tag: tags.heading, color: "var(--cm-syn-heading)", fontWeight: "bold", textDecoration: "underline" },
  { tag: [tags.heading1, tags.heading2, tags.heading3, tags.heading4, tags.heading5, tags.heading6], color: "var(--cm-syn-heading)", fontWeight: "bold" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strong, fontWeight: "bold" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: tags.link, color: "var(--cm-syn-link)", textDecoration: "underline" },
  { tag: tags.url, color: "var(--cm-syn-link)" },
  { tag: tags.keyword, color: "var(--cm-syn-keyword)" },
  { tag: [tags.atom, tags.bool, tags.number, tags.integer, tags.float], color: "var(--cm-syn-number)" },
  { tag: [tags.literal, tags.inserted, tags.string, tags.deleted], color: "var(--cm-syn-string)" },
  { tag: [tags.regexp, tags.escape, tags.special(tags.string)], color: "var(--cm-syn-escape)" },
  { tag: [tags.typeName, tags.namespace, tags.className], color: "var(--cm-syn-type)" },
  { tag: [tags.variableName, tags.propertyName, tags.labelName], color: "var(--cm-syn-variable)" },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: "var(--cm-syn-comment)", fontStyle: "italic" },
  { tag: tags.invalid, color: "var(--cm-syn-invalid)" },
]);

/** Inline-format shortcut for source mode (Mod-B/Mod-I/Mod-Shift-X). Wraps the
 *  selection with the same delimiters as the toolbar; collapsed selection opens
 *  an empty pair with the caret inside. */
function wrapShortcut(name: string) {
  return (view: EditorView): boolean => {
    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to);
    const wrapped = wrapSelection(selected, name);
    if (!wrapped) return false;
    const inner = wrapped.indexOf(selected);
    const anchor = from + (selected ? inner : Math.floor(wrapped.length / 2));
    view.dispatch({
      changes: { from, to, insert: wrapped },
      selection: { anchor, head: anchor + selected.length },
      scrollIntoView: true,
    });
    return true;
  };
}

/**
 * Editor settings that the CM6 source editor reads (settings panel switches).
 *
 * Previously these were declared in the settings store but never consumed —
 * the editor hardcoded every extension, so toggling the switches did nothing.
 * Each setting now maps to a CM6 extension wrapped in a {@link Compartment},
 * so toggles take effect at runtime without re-mounting the editor.
 */
export interface Cm6Settings {
  softWrap?: boolean;
  currentLine?: boolean;
  autoPair?: boolean;
  tabSize?: number;
  showLineNumbers?: boolean;
  enableSpellCheck?: boolean;
  spellCheckLang?: string;
  smartQuotes?: boolean;
  cornerQuotes?: boolean;
  autoSpaceCJK?: boolean;
  fullwidthSymbols?: boolean;
  autoCompleteMarkdownPairs?: boolean;
  allowMarkdownSymbols?: boolean;
}

/**
 * The core extension set that never changes: history, markdown language
 * highlighting, autocompletion, keymap, smart-paste and heading shortcuts.
 *
 * Settings-dependent extensions (wrapping, active line, auto-pair, tab size,
 * line numbers, spellcheck, input transforms) are provided by
 * {@link createCm6Settings} so they can be reconfigured at runtime.
 */
export function buildCM6Core(): Extension[] {
  return [
    history(),
    indentOnInput(),
    syntaxHighlighting(lzSourceHighlightStyle),
    markdown({ base: markdownLanguage }),
    autocompletion(),
    // #138：源码模式专属插件——括号配对高亮、代码折叠（标题/围栏，含折叠 gutter）、
    // 选中项全文高亮。三者均为纯装饰/交互扩展，不改文档内容。
    bracketMatching(),
    codeFolding(),
    foldGutter(),
    highlightSelectionMatches(),
    smartPasteExtension(),
    headingShortcutKeymap(),
    backspacePairKeymap(),
    keymap.of([
      { key: "Mod-b", run: wrapShortcut("selection.bold") },
      { key: "Mod-i", run: wrapShortcut("selection.italic") },
      { key: "Mod-Shift-x", run: wrapShortcut("selection.strike") },
      ...foldKeymap,
      ...defaultKeymap,
      ...historyKeymap,
      ...searchKeymap,
      ...completionKeymap,
      indentWithTab,
    ]),
  ];
}

/**
 * Manages the settings-dependent extensions through {@link Compartment}s so a
 * settings toggle reconfigures the live editor instead of re-mounting it.
 *
 * `build(settings)` returns the initial extensions; `reconfigure(view, settings)`
 * dispatches compartment effects when settings change.
 */
export function createCm6Settings() {
  const softWrap = new Compartment();
  const currentLine = new Compartment();
  const autoPair = new Compartment();
  const tabSize = new Compartment();
  const lineNumbersExt = new Compartment();
  const spellcheck = new Compartment();
  const inputTransform = new Compartment();

  const one = (s: Cm6Settings) => {
    const ts = s.tabSize ?? 2;
    return {
      softWrap: s.softWrap !== false ? EditorView.lineWrapping : [],
      currentLine: s.currentLine !== false ? highlightActiveLine() : [],
      autoPair: s.autoPair !== false ? [closeBrackets(), keymap.of(closeBracketsKeymap)] : [],
      tabSize: [
        EditorState.tabSize.of(ts),
        indentUnit.of(" ".repeat(ts)),
      ] as Extension[],
      lineNumbers: s.showLineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : [],
      spellcheck: EditorView.contentAttributes.of({
        spellcheck: s.enableSpellCheck !== false ? "true" : "false",
        lang: s.spellCheckLang || "zh-CN",
      }),
      inputTransform: buildInputTransformExtension(s),
    } as const;
  };

  const compartments = [
    ["softWrap", softWrap],
    ["currentLine", currentLine],
    ["autoPair", autoPair],
    ["tabSize", tabSize],
    ["lineNumbers", lineNumbersExt],
    ["spellcheck", spellcheck],
    ["inputTransform", inputTransform],
  ] as const;

  return {
    build(settings: Cm6Settings): Extension[] {
      const o = one(settings);
      return [
        // 输入变换必须先于 closeBrackets：后者会先把引号自动补成 ""，
        // 抢走智能/直角引号的输入，设置看起来没生效。
        inputTransform.of(o.inputTransform),
        softWrap.of(o.softWrap),
        currentLine.of(o.currentLine),
        autoPair.of(o.autoPair),
        tabSize.of(o.tabSize),
        lineNumbersExt.of(o.lineNumbers),
        spellcheck.of(o.spellcheck),
      ];
    },
    reconfigure(view: EditorView, settings: Cm6Settings): void {
      const o = one(settings);
      view.dispatch({
        effects: [
          softWrap.reconfigure(o.softWrap),
          currentLine.reconfigure(o.currentLine),
          autoPair.reconfigure(o.autoPair),
          tabSize.reconfigure(o.tabSize),
          lineNumbersExt.reconfigure(o.lineNumbers),
          spellcheck.reconfigure(o.spellcheck),
          inputTransform.reconfigure(o.inputTransform),
        ],
      });
    },
    // 供测试/自省用：各 Compartment 的 key 顺序与 one() 字段一致
    keys: compartments.map(([k]) => k),
  };
}

