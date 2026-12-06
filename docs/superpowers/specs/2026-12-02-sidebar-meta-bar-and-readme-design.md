# 侧栏贴合标签栏 + README 优化（#82/#83）设计

> 短设计。小改动。批准后才进入 writing-plans。

## 意图与原因
- #82：左导航模式（navMode='left'）下，用户希望所有左右侧栏统一从「文档标签栏」（document-meta-bar）下沿开始、贴合填满剩余高度，与顶栏模式观感一致。当前左模式里标签栏被 CSS 隐藏且只在中间编辑区内部渲染，侧栏从最顶部开始、无横跨全宽的标签栏。
- #83：README 功能说明补强——加入公众号排版/预览相关功能，按项目特点补强或新增功能点，并在「轻文档 · Markdown · AI 辅助写作 · 多端可用」上方加一个适中大小的项目 logo，把「软件说明」段写得更有气势。

## 目标 / 非目标
- 目标（#82）：左模式出现横跨全宽的标签栏，rail/文档库/大纲/编辑区/右栏均位于其下并贴合填满。
- 目标（#83）：README 核心功能表含公众号功能；功能描述更强；副标题上方有 logo；软件说明段更有气势。
- 非目标：不改顶栏模式（其标签栏本就横跨全宽、侧栏在其下）；不改标签栏的标签功能本身；不新增运行时功能。
- 反目标：破坏 rail 的可用性、或让侧栏在标签栏隐藏的模式（style/history/read）下错位到不可用。

## 约束
- 并行进程在活跃提交同一仓库（layout.css 等），实施前先 `git status`，必要时 `git add -p` 隔离。
- 标签栏仅在 `appMode !== style/history/read` 且 enableTabs 且有文档时渲染；其余模式无标签栏，rail 回到顶部属预期。
- README logo 用仓库内 `public/logo.svg`（相对路径 `public/logo.svg`，GitHub 可渲染）。

## 方案（已选 A）
- #82 方案 A（已选）：把 `<DocumentMetaBar />` 从 `.app-center` 内移出，作为 `.app-left-layout` 的直接子级、置于 `.app-left-body` 之上（横跨全宽）；删除 `.app.nav-mode-left .document-meta-bar { display:none }`。`.app-left-body` 保持 `flex:1`、标签栏 `flex-shrink:0`，侧栏自然贴合填满其下。
  - 我做的取舍（我的判断）：标签栏横跨全宽即包含 rail 上方，rail 也随之从标签栏下沿开始。若你更想要 rail 保持全高、标签栏从 rail 右侧开始（VS Code 式），这是小变体，说一声即可调整。
  - 备选 B（未选）：标签栏仍只在中间，仅侧栏顶端与标签栏下沿对齐（纯 CSS，改动更小）。
  - 备选 C（未选）：只改顶栏模式（本已贴合，无需改）。
- #83 方案（按推荐）：核心功能表新增「公众号排版」条目（公众号文章样式预览/导出、微信排版适配）；按项目特点补强现有条目描述并新增合理功能点（如多端/LPK/桌面、隐私）；副标题上方加 `<img src="public/logo.svg" width="112" height="112">` 居中；重写「软件说明」首段使其更有气势与定位感。

## 留给实施者的
- 具体 JSX 位置、CSS 选择器与 README 文案措辞由实施者按此设计落地；测试需覆盖「左模式标签栏不再 display:none」「DocumentMetaBar 作为 leftLayout 顶层子级」「README 含公众号条目与 logo 引用」。
