import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import { EditorView as CMView } from "@codemirror/view";
import { foldEffect, foldedRanges, unfoldEffect } from "@codemirror/language";
import { createCM6EditorFacade } from "./facade/cm6/CM6EditorFacade";
import { buildCM6Core, createCm6Settings, type Cm6Settings } from "./facade/cm6/cm6-extensions";
import { installAssist } from "./facade/cm6/cm6-assist";
import { getEditorFacade, registerEditorFacade } from "./facade/registry";
import type { EditorFacade } from "./facade/EditorFacade";
import { useEditorStore } from "../../store/editorStore";
import { useSettingsStore } from "../../store/settingsStore";
import { fontStackFor } from "../../hooks/useTypographyOverrides";
import { lineContentOffset } from "../../utils/textStats";
import "../../styles/code-editor.css";
import { ScrollRail } from "../ui/ScrollRail";
import { markersFromMarkdown } from "../../utils/railMarkers";

// #138：全部折叠/展开快捷键的修饰键标签（foldKeymap：Ctrl-Shift-[ / mac Cmd-Alt-[）。
// 与 ShortcutSettingsTab 的显示一致：mac 用 ⌘+⌥，其余用 Ctrl+Shift。
const IS_MAC_UA = /Mac|iPhone|iPad/i.test(navigator.userAgent);
const FOLD_MOD = IS_MAC_UA ? "⌘+⌥" : "Ctrl+Shift";

/**
 * lzeditor's source editor: a CodeMirror 6 canvas (left-write / right-read,
 * as in Backtickle) exposed through the typed {@link EditorFacade}.
 *
 * The facade owns the {@link EditorView} and routes every edit through CM6
 * transactions; `md` that flows out of `onChange` is byte-faithful to what the
 * user sees. External source changes (document switch, import, programmatic
 * write) push into the facade only when the content actually differs, so an
 * edit that already came out of `onChange` never resets the caret.
 */
export interface CodeEditorHandle {
  focus(): void;
  insertText(text: string): void;
  replaceRange(from: number, to: number, text: string): void;
  execCommand(name: string, args?: Record<string, unknown>): unknown;
  getText(): string;
  setText(markdown: string): void;
}

interface CodeEditorProps {
  /** The canonical markdown source to display (fidelity: no re-serialization). */
  md: string;
  /** Emitted with fidelity markdown after every committed edit. */
  onChange: (markdown: string) => void;
  /** 预览分屏时隐藏编辑区导航 rail（避免与预览 rail 重复，优化 #6）。 */
  hideRail?: boolean;
  /** 即时预览打开时触发 rail 靠拢/辐射动画（#124）。 */
  splitPreview?: boolean;
  /** 编辑/代码分屏（显示模式）时，代码区右上角的关闭按钮：关闭分屏回到编辑单栏（#149）。 */
  onCloseSplit?: () => void;
}

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  function CodeEditor({ md, onChange, hideRail, splitPreview, onCloseSplit }, ref) {
    const shellRef = useRef<HTMLDivElement>(null);
    const handleRef = useRef<{ facade: EditorFacade; view: EditorView; destroy: () => void } | null>(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const mdRef = useRef(md);
    mdRef.current = md;

    // 输入辅助设置（typewriter/focus-mode）每次渲染刷新到 ref，installAssist
    // 在事件时读它，这样设置切换即时生效、无需重挂编辑器。
    const typewriterMode = useSettingsStore((s) => s.typewriterMode) ?? false;
    const focusMode = useSettingsStore((s) => s.focusMode) ?? false;
    const assistSettingsRef = useRef({ typewriterMode, focusMode });
    assistSettingsRef.current = { typewriterMode, focusMode };

    // 编辑设置（换行/高亮行/自动配对/缩进/行号/拼写/输入变换）接入 CM6。
    // 用 Compartment 控制器在运行时重配置，切换即时生效、不重挂编辑器。
    const softWrap = useSettingsStore((s) => s.softWrap);
    const currentLine = useSettingsStore((s) => s.currentLine);
    const autoPair = useSettingsStore((s) => s.autoPair);
    const tabSize = useSettingsStore((s) => s.tabSize);
    const showLineNumbers = useSettingsStore((s) => s.showLineNumbers);
    const enableSpellCheck = useSettingsStore((s) => s.enableSpellCheck);
    const spellCheckLang = useSettingsStore((s) => s.spellCheckLang);
    const smartQuotes = useSettingsStore((s) => s.smartQuotes);
    const cornerQuotes = useSettingsStore((s) => s.cornerQuotes);
    const autoSpaceCJK = useSettingsStore((s) => s.autoSpaceCJK);
    const fullwidthSymbols = useSettingsStore((s) => s.fullwidthSymbols);
    const autoCompleteMarkdownPairs = useSettingsStore((s) => s.autoCompleteMarkdownPairs);
    const allowMarkdownSymbols = useSettingsStore((s) => s.allowMarkdownSymbols);
    const cmSettings = useMemo<Cm6Settings>(() => ({
      softWrap, currentLine, autoPair, tabSize, showLineNumbers,
      enableSpellCheck, spellCheckLang,
      smartQuotes, cornerQuotes, autoSpaceCJK, fullwidthSymbols,
      autoCompleteMarkdownPairs, allowMarkdownSymbols,
    }), [
      softWrap, currentLine, autoPair, tabSize, showLineNumbers,
      enableSpellCheck, spellCheckLang,
      smartQuotes, cornerQuotes, autoSpaceCJK, fullwidthSymbols,
      autoCompleteMarkdownPairs, allowMarkdownSymbols,
    ]);
    const cmSettingsRef = useRef(cmSettings);
    cmSettingsRef.current = cmSettings;
    const settingsCtrl = useRef(createCm6Settings());

    // #138：已折叠处数——顶栏反馈（全部折叠后「N 处已折叠」）。折叠/展开经
    // foldEffect/unfoldEffect 变更文档，update 监听在 doc 或折叠状态变化时重算。
    const [foldCount, setFoldCount] = useState(0);

    // Mount: create the CM6 view + facade over the shell, seed the source,
    // subscribe, register, and expose the scroll container for scroll-sync.
    useEffect(() => {
      const shell = shellRef.current;
      if (!shell) return;
      const { facade, view, destroy } = createCM6EditorFacade(shell, {
        // #138：折叠计数——foldEffect/unfoldEffect 或文档变化时重算已折叠范围数，
        // 顶栏显示「N 处已折叠」反馈。折叠 gutter 点击/快捷键都走这些 effect；
        // update 监听经 update.view 拿到视图，无需在构建期前向引用。
        extensions: [
          ...buildCM6Core(),
          ...settingsCtrl.current.build(cmSettingsRef.current),
          CMView.updateListener.of((update) => {
            // 折叠/展开只发 effect（不改文档，docChanged 为 false），而编辑正文
            // 会清掉部分折叠——两种情况都要重算。纯光标/选区移动不触发。
            const foldTouched = update.transactions.some((tr) =>
              tr.effects.some((e) => e.is(foldEffect) || e.is(unfoldEffect)),
            );
            if (!foldTouched && !update.docChanged) return;
            let n = 0;
            foldedRanges(update.view.state).between(0, update.view.state.doc.length, () => { n += 1; });
            setFoldCount(n);
          }),
        ],
      });
      handleRef.current = { facade, view, destroy };
      facade.setText(mdRef.current);
      // 编辑/代码模式互切：沿用切换前的光标行（此前每次进代码模式都停在
      // 第 1 行）。只在不是首行时恢复，避免首次打开文档无故滚动。
      const cursor = useEditorStore.getState().cursorPosition
      if (cursor?.line > 1) {
        const off = lineContentOffset(mdRef.current, cursor.line)
        facade.setSelection(off, off)
        facade.focus()
      }
      const unsubscribe = facade.onChange((markdown) => onChangeRef.current(markdown));
      // 光标位置跟踪 → cursorPosition：大纲当前节 / 状态栏行列跟随真实光标。
      // handleJump 的 setSelection 同样触发（update.selectionSet），故大纲点击切换会跟随。
      const unsubscribeCursor = facade.onSelectionChange((sel) => {
        if (!sel) return;
        const line = view.state.doc.lineAt(sel.from);
        useEditorStore.getState().setCursorPosition({ line: line.number, column: sel.from - line.from + 1 });
      });
      const uninstallAssist = installAssist(
        view,
        facade,
        () => assistSettingsRef.current,
      );
      registerEditorFacade(facade);
      useEditorStore.getState().setEditorContentRef(view.scrollDOM as HTMLDivElement);

      return () => {
        unsubscribe();
        unsubscribeCursor();
        uninstallAssist();
        if (getEditorFacade() === facade) registerEditorFacade(null);
        useEditorStore.getState().setEditorContentRef(null);
        handleRef.current = null;
        destroy();
      };
    }, []);

    // 编辑设置切换 → 重配置 Compartment（换行/高亮行/自动配对/缩进/行号/拼写/输入变换）。
    // cmSettings 仅在任一设置字段变化时重建（useMemo 依赖数组），因此这里只在真正变化时触发。
    useEffect(() => {
      const handle = handleRef.current;
      if (handle) settingsCtrl.current.reconfigure(handle.view, cmSettings);
    }, [cmSettings]);

    // External source changes (document switch, import, programmatic write).
    // An edit that already flowed out of onChange comes back equal, so this is
    // a no-op and never resets the caret.
    useEffect(() => {
      const handle = handleRef.current;
      if (handle && handle.facade.getText() !== md) handle.facade.setText(md);
    }, [md]);

    // 排版设置接线到 CM6 画布：内容宽度 / 字体 / 字号 / 行高 / 缩进 / 两端对齐。
    const contentWidth = useSettingsStore((s) => s.contentWidth);
    const editorFont = useSettingsStore((s) => s.editorFont);
    const defaultFontSize = useSettingsStore((s) => s.defaultFontSize);
    const lineHeight = useSettingsStore((s) => s.lineHeight);
    const textIndent = useSettingsStore((s) => s.textIndent);
    const textJustify = useSettingsStore((s) => s.textJustify);
    useEffect(() => {
      const shell = shellRef.current;
      if (!shell) return;
      const style = shell.style;
      const widthNum = Number(contentWidth) || 1024;
      style.setProperty("--document-width", `${contentWidth}px`);
      style.setProperty("--cm-font-family", fontStackFor(editorFont));
      style.setProperty("--cm-font-size", `${defaultFontSize}px`);
      style.setProperty("--cm-line-height", lineHeight ?? "1.7");
      style.setProperty("--cm-text-indent", textIndent ? "2em" : "0");
      style.setProperty("--cm-text-justify", textJustify ? "justify" : "start");
      // CM6 gutter 默认贴编辑器最左缘；按内容列左缘 + 偏移把它平移到正文旁边
      // （与 Milkdown 行号栏同一位置）。用 transform 只做视觉平移，不改变 CM6 布局。
      // #138：折叠 gutter（.cm-foldGutter）插在行号左侧，需把它的宽度一并减去，
      // 否则行号会被折叠箭头往右顶开、不再贴齐正文列。
      const applyGutterShift = () => {
        const w = shell.clientWidth;
        const foldW =
          shell.querySelector<HTMLElement>(".cm-foldGutter")?.getBoundingClientRect().width ?? 0;
        // 行号 gutter 宽度动态量（关闭行号时不存在 → 0）；不能硬编码 41px，
        // 否则关行号时整个 gutter 会多左移一个行号位，折叠箭头不再贴齐正文列。
        const lineNumW =
          shell.querySelector<HTMLElement>(".cm-lineNumbers")?.getBoundingClientRect().width ?? 0;
        // 正文列左缘：宽容器时居中（(w-widthNum)/2 + 96px 内边距）；窄容器（分屏）
        // 时 .cm-content 撑满、左缘就是 96px 内边距。居中项不能是负值——
        // (w-widthNum)/2 为负时 clamp 到 0，否则窄面板里 gutter 会多左移、
        // 折叠箭头不再贴齐正文列（#138 窄分屏错位）。
        const contentLeft = 96 + Math.max(0, (w - widthNum) / 2);
        const shift = Math.max(0, contentLeft - lineNumW - foldW);
        style.setProperty("--cm-gutter-shift", `${shift}px`);
      };
      applyGutterShift();
      const ro = new ResizeObserver(applyGutterShift);
      ro.observe(shell);
      // 折叠 gutter 随编辑器异步挂载，挂载后 .cm-gutters 宽度变化 → 重算偏移。
      // 观察 shell 子树的 gutter 容器，出现后纳入观察。
      let guttersObserved = false;
      const bindGutters = () => {
        const gutters = shell.querySelector<HTMLElement>(".cm-gutters");
        if (gutters && !guttersObserved) {
          ro.observe(gutters);
          guttersObserved = true;
        }
      };
      bindGutters();
      const gutterObs = new MutationObserver(bindGutters);
      gutterObs.observe(shell, { childList: true, subtree: true });
      window.addEventListener("resize", applyGutterShift);
      return () => {
        ro.disconnect();
        gutterObs.disconnect();
        window.removeEventListener("resize", applyGutterShift);
      };
    }, [contentWidth, editorFont, defaultFontSize, lineHeight, textIndent, textJustify]);

    const getScroller = useCallback(
      () => handleRef.current?.view.scrollDOM ?? null,
      [],
    );
    const getMarkers = useCallback(
      (contentHeight: number) => markersFromMarkdown(md, contentHeight),
      [md],
    );

    useImperativeHandle(
      ref,
      () => ({
        focus: () => handleRef.current?.facade.focus(),
        insertText: (text) => handleRef.current?.facade.insertText(text),
        replaceRange: (from, to, text) =>
          handleRef.current?.facade.replaceRange(from, to, text),
        execCommand: (name, args) => handleRef.current?.facade.execCommand(name, args),
        getText: () => handleRef.current?.facade.getText() ?? "",
        setText: (markdown) => handleRef.current?.facade.setText(markdown),
      }),
      [],
    );

    return (
      <div className="code-editor-shell" ref={shellRef}>
        {/* #138：代码模式专属组件——顶栏标识 + 全部折叠/展开。内容列对齐，
            不占用全文宽度；右侧导航 rail 落在 shell 最右，不与其重叠。 */}
        <div className="code-mode-strip">
          <span className="code-mode-strip-label">
            <span className="remix ri-code-s-line" aria-hidden="true"></span>
            Markdown 源码
          </span>
          <div className="code-mode-strip-actions">
            {foldCount > 0 && (
              <span className="code-mode-strip-count" data-title="已折叠">{foldCount} 处已折叠</span>
            )}
            <button
              type="button"
              className="code-mode-strip-btn"
              data-title={`全部折叠（${FOLD_MOD}+Shift+[）`}
              aria-label="全部折叠"
              onClick={() => handleRef.current?.facade.execCommand("view.fold-all")}
            >
              <span className="remix ri-menu-fold-line" aria-hidden="true"></span>
            </button>
            <button
              type="button"
              className="code-mode-strip-btn"
              data-title={`全部展开（${FOLD_MOD}+Shift+]）`}
              aria-label="全部展开"
              disabled={foldCount === 0}
              onClick={() => handleRef.current?.facade.execCommand("view.unfold-all")}
            >
              <span className="remix ri-menu-unfold-line" aria-hidden="true"></span>
            </button>
            {onCloseSplit && (
              <button
                type="button"
                className="code-mode-strip-btn code-mode-strip-btn--close"
                data-title="关闭代码分屏"
                aria-label="关闭代码分屏"
                onClick={onCloseSplit}
              >
                <span className="remix ri-close-line" aria-hidden="true"></span>
              </button>
            )}
          </div>
        </div>
        {!hideRail && (
          <ScrollRail
            getScroller={getScroller}
            getMarkers={getMarkers}
            version={md}
            ariaLabel="编辑区文档导航"
            className="scroll-rail--preview"
            split={splitPreview}
          />
        )}
      </div>
    );
  },
);
