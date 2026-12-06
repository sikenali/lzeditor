import { useEffect, useRef } from "react";
import { SplitPreview } from "./lzeditor/editor/modes/SplitPreview";
import "./milkdown.css";
import "@milkdown/kit/prose/view/style/prosemirror.css";
import "./lzeditor/theme/content-base.css";
import "./lzeditor/theme/content-themes.css";
import "./lzeditor/editor/milkdown-theme.css";
import "./lzeditor/editor/completion/completion-panel.css";
import "./lzeditor/editor/diagram-zoom.css";
import "./lzeditor/editor/hover/hover-card.css";

/** 只读预览外壳：`.lzeditor-editor-shell` 是 vendored lzeditor CSS 的作用域，
 *  `data-content-theme` 激活 `--doc-*` token，`data-theme` 镜像应用亮/暗。 */
export function lzeditorPreview({ markdown }: { markdown: string }) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const root = document.documentElement;
    const apply = () => {
      const theme = root.getAttribute("data-theme");
      if (theme === "dark" || theme === "light") shell.setAttribute("data-theme", theme);
      else shell.removeAttribute("data-theme");
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={shellRef} className="lzeditor-editor-shell" data-content-theme="slate">
      <SplitPreview markdown={markdown} filePath={null} />
    </div>
  );
}
