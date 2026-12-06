import { EditorView, Decoration, type DecorationSet } from "@codemirror/view";
import { EditorSelection, EditorState, StateEffect, StateField, type Extension } from "@codemirror/state";
import { redo, undo } from "@codemirror/commands";
import { foldAll, unfoldAll, toggleFold } from "@codemirror/language";
import type {
  EditorFacade,
  FacadeSelection,
  SearchQueryOptions,
  TableContext,
} from "../EditorFacade";
import { applyEditorCommand } from "./cm6-commands";
import { createSearchSession } from "./cm6-search";
import { parseTableAt } from "../../../../utils/markdownTable";

/**
 * The CM6-backed {@link EditorFacade}.
 *
 * The facade owns the {@link EditorView} (created over `parent`) because CM6
 * update listeners are fixed at view construction — wrapping a pre-created view
 * would leave onChange/onSelectionChange unreachable. Callers get the handle
 * back with `view` for mounting/lifecycle and `destroy()` to tear it down.
 */

export interface CM6FacadeOptions {
  /** Editor extensions from the component (history, keymap, markdown, theme). */
  extensions?: Extension[];
  labels?: Record<string, string>;
  locale?: "en" | "zh-CN";
}

export interface CM6FacadeHandle {
  facade: EditorFacade;
  view: EditorView;
  destroy(): void;
}

/* 优化 #56（复调）：大纲跳转后目标行强调色背景闪现。用 StateField + 行 Decoration，
   避免直接改 DOM 类名在 CM6 虚拟滚动下失效（行节点会被复用/回收）。 */
const flashLineEffect = StateEffect.define<{ line: number } | null>();
const flashLineField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(flashLineEffect)) continue;
      if (e.value) {
        const line = tr.state.doc.line(e.value.line);
        deco = Decoration.set([Decoration.line({ class: "cm-outline-flash" }).range(line.from)]);
      } else {
        deco = Decoration.none;
      }
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export function createCM6EditorFacade(
  parent: HTMLElement,
  options: CM6FacadeOptions = {},
): CM6FacadeHandle {
  let revision = 0;
  let lastSelection: FacadeSelection | null = null;
  let viewRoot: HTMLElement | null = parent;
  const changeListeners = new Set<(markdown: string) => void>();
  const selectionListeners = new Set<(selection: FacadeSelection | null) => void>();
  let flashTimer: ReturnType<typeof setTimeout> | null = null;

  // 优化 #56（复调）：目标行强调色背景闪现约 900ms 后淡出清除。
  function flashLine(line: number): void {
    view.dispatch({ effects: flashLineEffect.of({ line }) });
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      view.dispatch({ effects: flashLineEffect.of(null) });
    }, 900);
  }

  const updateListener = EditorView.updateListener.of((update) => {
    if (update.docChanged) {
      revision += 1;
      const md = update.state.doc.toString();
      for (const listener of changeListeners) listener(md);
    }
    if (update.selectionSet || update.docChanged) {
      const main = update.state.selection.main;
      lastSelection = { from: main.from, to: main.to };
      for (const listener of selectionListeners) listener(lastSelection);
    }
  });

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: "",
      extensions: [...(options.extensions ?? []), updateListener, flashLineField],
    }),
  });

  function getDoc(): string {
    return view.state.doc.toString();
  }

  function docLen(): number {
    return view.state.doc.length;
  }

  function dispatchChanges(changes: Array<{ from: number; to: number; insert: string }>): void {
    view.dispatch({ changes, scrollIntoView: false });
  }

  // 丝滑滚动到目标位置（距容器顶 24px，与 Milkdown 编辑模式一致）。
  // 目标未渲染（远距，coords 为空）时退回 CM6 原生瞬时定位，保证可靠到达（优化 #56）。
  function smoothScrollTo(pos: number): void {
    const scrollDom = view.scrollDOM;
    const coords = scrollDom ? view.coordsAtPos(pos) : null;
    if (!scrollDom || !coords) {
      view.dispatch({ effects: EditorView.scrollIntoView(pos, { y: "start", yMargin: 24 }) });
      return;
    }
    const top = scrollDom.scrollTop + coords.top - scrollDom.getBoundingClientRect().top - 24;
    scrollDom.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }

  function setSelection(from: number, to: number): void {
    const len = docLen();
    const f = Math.max(0, Math.min(from, len));
    const t = Math.max(f, Math.min(to, len));
    // 不用 scrollIntoView:true（瞬时跳），改由 smoothScrollTo 做丝滑滚动（优化 #56）。
    view.dispatch({ selection: EditorSelection.range(f, t), scrollIntoView: false });
    // 查找/替换与大纲跳转都走这里：聚焦后选区才真正可见（并让键盘输入
    // 继续落在编辑器上）。预览点击跳源码走 goToLine，不夺焦点。
    smoothScrollTo(f);
    // 优化 #56（复调）：跳转后目标行强调色闪现。
    flashLine(view.state.doc.lineAt(f).number);
    view.focus();
  }

  const search = createSearchSession({
    getText: getDoc,
    replaceRange: (from, to, text) => dispatchChanges([{ from, to, insert: text }]),
    setSelection,
  });

  const facade: EditorFacade = {
    setText(markdown: string): void {
      // External source changes only when the content actually differs; an
      // edit that already flowed out of onChange comes back equal, so this is
      // a no-op and never resets the caret (Review Focus #1).
      if (getDoc() === markdown) return;
      lastSelection = null;
      view.dispatch({
        changes: { from: 0, to: docLen(), insert: markdown },
        scrollIntoView: false,
      });
    },

    getText: getDoc,

    getRevision(): number {
      return revision;
    },

    replaceRange(from: number, to: number, text: string): void {
      dispatchChanges([{ from, to, insert: text }]);
    },

    insertText(
      text: string,
      anchor?: FacadeSelection,
      expectedRevision?: number,
    ): void {
      if (
        expectedRevision !== undefined &&
        expectedRevision !== revision
      ) {
        throw new RangeError(
          `insert-text stale revision: expected ${expectedRevision}, got ${revision}`,
        );
      }
      const from = anchor ? anchor.from : docLen();
      const to = anchor ? anchor.to : from;
      dispatchChanges([{ from, to, insert: text }]);
    },

    insertBlock(text: string): void {
      const source = getDoc();
      const separator = source.length === 0 || source.endsWith("\n") ? "" : "\n";
      const offset = source.length;
      dispatchChanges([{ from: offset, to: offset, insert: `${separator}${text}` }]);
    },

    insertCodeBlock(language: string, code: string): void {
      facade.insertBlock(`\`\`\`${language}\n${code}\n\`\`\``);
    },

    insertFormula(text: string): void {
      facade.insertText(`$$${text}$$`);
    },

    onChange(listener: (markdown: string) => void): () => void {
      changeListeners.add(listener);
      return () => {
        changeListeners.delete(listener);
      };
    },

    getSelection(): FacadeSelection | null {
      if (lastSelection) return lastSelection;
      const main = view.state.selection.main;
      return { from: main.from, to: main.to };
    },

    setSelection,

    onSelectionChange(
      listener: (selection: FacadeSelection | null) => void,
    ): () => void {
      selectionListeners.add(listener);
      return () => {
        selectionListeners.delete(listener);
      };
    },

    // Source mode: parse the markdown table at the caret so table-structure
    // buttons enable in code mode too (insert/delete column/row, header row,
    // delete table). Outside a table → null.
    getTableContext(): TableContext | null {
      const sel = facade.getSelection();
      const table = parseTableAt(getDoc(), sel?.from ?? 0);
      if (!table) return null;
      return {
        rows: table.rows.length,
        cols: Math.max(...table.rows.map((r) => r.length), table.delimiter.length),
      };
    },

    setViewRoot(root: HTMLElement | null): void {
      viewRoot = root;
    },

    focus(): void {
      view.focus();
      if (!viewRoot) return;
      // 大纲/滚动跳转要把目标行放到编辑器顶部，而不是仅“露出来”（贴底）。
      const main = view.state.selection.main;
      view.dispatch({ effects: EditorView.scrollIntoView(main.head, { y: "start" }) });
    },

    scrollToBlock(blockId: string): void {
      const source = getDoc();
      const idx = source.indexOf(blockId);
      if (idx < 0) return;
      setSelection(idx, idx);
      view.focus();
    },

    undo(): boolean {
      return undo(view);
    },

    redo(): boolean {
      return redo(view);
    },

    execCommand(name: string, args?: Record<string, unknown>): unknown {
      // #138：代码模式专属动作——全部折叠/展开、折叠当前块。
      // 折叠/展开必须走 EditorView（不是纯文档改写），故在门面内分派。
      if (name === "view.fold-all") return foldAll(view);
      if (name === "view.unfold-all") return unfoldAll(view);
      if (name === "view.toggle-fold") return toggleFold(view);
      return applyEditorCommand(facade, name, args);
    },

    searchMatches(options: SearchQueryOptions): number {
      return search.searchMatches(options);
    },

    findNext(): boolean {
      return search.findNext();
    },

    findPrev(): boolean {
      return search.findPrev();
    },

    replaceCurrent(text: string): number {
      return search.replaceCurrent(text);
    },

    replaceAll(text: string): number {
      return search.replaceAll(text);
    },
  };

  return {
    facade,
    view,
    destroy() {
      view.destroy();
    },
  };
}
