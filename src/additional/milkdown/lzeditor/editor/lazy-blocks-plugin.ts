import type { EditorView } from "@milkdown/kit/prose/view";
import { Plugin, PluginKey } from "@milkdown/kit/prose/state";
import { $prose } from "@milkdown/kit/utils";
import { drawsLazily, keepsDrawingLazily } from "./large-doc";

/**
 * Lazy drawing of a long document's blocks (#155 收尾 / P0).
 *
 * 超过 LAZY_BLOCKS_THRESHOLD 的文档，正文里每个块都建 DOM 会把首开和滚动
 * 拖垮。这里不做手工虚拟化（ProseMirror 的模型/选区/序列化深度耦合，拆它
 * 风险高），而是给 `view.dom` 打一个类，让 CSS 对 `.ProseMirror > *` 用
 * `content-visibility: auto`：浏览器原生只布局/绘制视口附近（含 contain 边缘）
 * 的块，远处的块只保留占位高度（contain-intrinsic-size），滚动条稳定、滚动到
 * 时再绘制。不改 PM 文档树、不改选区换算、不改序列化——语义完全不变。
 *
 * 进入阈值即开；一旦开着，等文档缩到阈值九成以下才关（与 keepsDrawingLazily
 * 一致），避免在阈值附近打字来回切换。
 */
export const LAZY_BLOCKS_CLASS = "lz-lazy-blocks";

const lazyBlocksKey = new PluginKey<boolean>("lazy-blocks");

function apply(view: EditorView): void {
  const state = lazyBlocksKey.getState(view.state);
  const on = state === true;
  view.dom.classList.toggle(LAZY_BLOCKS_CLASS, on);
  // 行号栏同步（WYSIWYG 行号栏是 .ProseMirror 的兄弟，见 MilkdownEditor）。
  view.dom.parentElement?.classList.toggle(LAZY_BLOCKS_CLASS, on);
}

export const lazyBlocksPlugin = $prose(
  () =>
    new Plugin({
      key: lazyBlocksKey,
      state: {
        init: (_, state) => {
          const on = drawsLazily(state.doc);
          return on;
        },
        apply: (tr, value, _old, state) => {
          if (!tr.docChanged) return value;
          // 开着就保持，直到文档缩到 keepsDrawingLazily 阈值以下才关。
          return value || keepsDrawingLazily(state.doc);
        },
      },
      view: () => ({
        update: (view) => apply(view),
      }),
    }),
);
