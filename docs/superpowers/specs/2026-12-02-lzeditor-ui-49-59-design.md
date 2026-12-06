# lzeditor UI 优化 #49–#59 设计

日期：2026-12-02
状态：待批准
范围：项 49–59（11 项 UI/行为优化），在既有 lzeditor 工作流内完成。

## Intent

继续 lzeditor 界面批量打磨。上一批（#40–45）已提交并部署；本批聚焦：复制提示改 Toast、
后端 `/api/versions` 404、排版微调开关右对齐、主题色板加自定义取色、启动不再强制打开
readme、模型管理/AI 面板模型选择、大纲与模式按钮的「未打开文档时点击无反应」门控、
大纲跳转丝滑滚动、默认开启预览且模式子菜单不变、设备预览头高度调小。

## Goals

- 项 49：复制到公众号后，由常驻 `copyNotice` 条改为全局 Toast 弹层。
- 项 50：消除 `/api/versions?docId=readme:1` 的 404（LPK 里 lzcinit 剥 `/api` 前缀导致）。
- 项 51：排版微调「公众号兼容」3 个开关改为右侧对齐。
- 项 52：主题色板「+」占位改为设置页同款强调色取色（可选自定义颜色）。
- 项 53：启动「记住上次文档」；从未打开过任何文档时不强制打开 readme（欢迎/空态）。
- 项 54：AI 面板加模型下拉列表 + 勾选启用/停用；模型数据本地持久化（已满足，重装/升级不清）。
- 项 55/59：大纲按钮、模式按钮与历史/导出一致——未打开文档时可点但无反应，打开后生效。
- 项 56：大纲点击后内容随之滚动（编辑/代码/排版/阅读全模式）；编辑与代码模式滚动丝滑。
- 项 57：默认显示预览模式；点排版/阅读时模式子菜单不变化（编辑/代码项不动）。
- 项 58：3 个设备预览模式下文章导航头高度调小。

## Non-goals / Anti-goals

- 不改 `src/vendor/acks/engine/`（ACKS 引擎）。
- 不触碰用户未提交 AI WIP：`src/hooks/useAI.ts`、`src/hooks/aiApply.ts`（有 tsc 错误，勿动）。
- 不把用户并行改动（`SettingsDialog.tsx`）纳入本批提交；构建前临时 stash，构建后原样恢复。
- 不改变模型数据的存储位置（保持 localStorage 本地持久化，不推送到服务器）。

## Constraints

- `tsc --noEmit` 干净（用户 AI WIP 排除后）；全量 `npm test` 391/392（1 项既有失败，
  `ai-chat-useai.test.mjs:275` 归属门控用例，源于用户 `c320caa`，与本批无关）。
- LPK 版本保持 0.9.0；盒子 `192.168.106.141`；安装 `lzc-cli lpk install ... --apk n`。
- 构建前必须临时 stash 用户 AI WIP（`useAI.ts`、`aiApply.ts`，有 tsc 错误会阻断构建），
  构建后 `git stash apply` + `git stash drop`（避免 pop 冲突）原样恢复。
- 服务器代码改动（项 50）会重新打进 LPK，需重建。

## Approaches（每项选定的做法与理由）

### 49 wechat-copy-notice → Toast
- **选**：`handleCopyWechat` 成功后调用现有 `toast()`（info 型，较长时长），删除
  `copyNotice` 状态与 `<div class="wechat-copy-notice">` JSX；保留 `copied`（按钮「已复制」态）。
- 理由：全局 Toast 组件已存在（`src/utils/toast.ts`），复用统一弹层，去掉内嵌常驻条。
- 备选：保留常驻条改样式——被否，用户明确要 Toast。

### 50 /api/versions 404
- **根因**：`lzc-manifest.yml` 挂 `/api/=exec://3001`，lzcinit 转发时剥 `/api` 前缀，服务器
  收到 `/versions`；`server/src/index.ts` 只处理 `/api/versions`，未匹配 → 404。健康检查
  `/api/health` 正常，因为服务器同时处理 `/health` 与 `/api/health`。
- **选**：`server/src/index.ts` 把版本路由条件改为同时接受 `/api/versions` 与 `/versions`。
- 理由：与现有 `/health`+`/api/health` 双路径一致，dev（vite 保留 `/api`）与 LPK（剥前缀）都通。
- 备选：客户端改走无 `/api` 路径——dev 下 vite 代理会 404，不通用；否决。

### 51 微调 3 开关右对齐
- **选**：`ToggleRow`（WechatThemePanel）渲染顺序改为「label 在前、UiSwitch 在后」，
  `.ft-toggle-label{flex:1}` 把开关推到行尾（右侧）。
- 理由：仅影响「公众号兼容」3 开关；`ft-slider-row` 不受影响。

### 52 主题色板「+」→ 取色器
- **选**：把占位 `wechat-theme-swatch--add` 换成 `<label>` 包裹 `<input type="color">` +
  图标，仿 `SettingsDialog` 的 `accent-circle-custom`；change 时 `patchOverride({ accent })`。
  自定义色激活时显示该色为底并打勾。CSS 隐藏 color input（绝对定位、透明）。
- 理由：复用既有取色交互与视觉，与设置页强调色一致。
- 备选：保留占位——用户明确要求开放取色；否决。

### 53 启动不强制 readme
- **选**：`restoreSession` 在「无存档」与「存档里 activeDocId 已不存在」时返回
  `activeDocId: null`（不再回落到 `fallbackActiveId`/readme）；`Catalog.activeDocId` 类型放宽
  为 `string | null`；`App.tsx` `editorMd` 去掉 `|| 'readme'` 回落（无文档时为空）。
- 理由：满足「记住上次文档，无历史不自动打开」；readme 仍留在文档库列表，但不自动展开。
- 备选：保留 readme 默认——用户明确选择「无历史不自动打开」；否决。

### 54 模型管理 + AI 面板模型选择
- **现状**：`ModelSettingsTab` 已列出全部 `apiKeys`（点击选模型、UiSwitch 启停）；
  `settingsStore` 已把 `apiKeys/selectedModelId` 本地持久化，`resetSettings` 不清空。此部分已满足。
- **选**：仅在 `AIPanel` 增加模型选择区（列出已添加模型，勾选启停 + 点击选中当前模型，
  无模型时给「前往设置添加」提示）。复用 `settingsStore` 的 `apiKeys/selectedModelId/
  setSelectedModelId/toggleApiKey`，不改 `useAI`/`aiApply`（用户 WIP）。
- 理由：AIPanel.tsx 与 ai-chat.css 是独立文件，不触碰用户 WIP；useAI 已按
  `selectedModelId` 优先取 `enabled && key` 的模型。
- 备选：本轮跳过——用户明确选「加 AI 面板模型下拉+勾选」；否决。

### 55/59 大纲、模式按钮门控
- **选**：`LeftNav.togglePanel('outline')` 在 `showWelcome || activeDocId == null` 时直接
  return（可点无反应）；`editorActions.modeAction`（preview/code/style/read）同样门控。
- 理由：与历史/导出现有门控完全一致；未打开文档时点击无反应，打开后生效。

### 56 大纲跳转滚动（全模式 + 丝滑）
- **现状**：阅读/排版/历史模式已走 `scrollTo({behavior:'smooth'})`；编辑模式
  （Milkdown）`focus()` 已 `scrollTo smooth`；代码模式（CM6）`setSelection` 用
  `scrollIntoView:true`（瞬时跳，不丝滑）。
- **选**：`CM6EditorFacade` 增加自定义丝滑滚动——`setSelection` 后读 `view.coordsAtPos(pos)`
  计算目标 scrollTop，`view.scrollDOM.scrollTo({top, behavior:'smooth'})`；目标超出渲染区
  （coords 为空）时回退 `scrollIntoView`（瞬时）。编辑/预览/阅读保持既有 smooth。
- 理由：CM6 的 `scrollIntoView` effect 不支持 smooth（d.ts 仅 y/x/yMargin/xMargin）；
  手动动画 scrollDOM 是可靠做法，近距（常见）丝滑、远距可靠。

### 57 默认预览 + 子菜单不变
- **57a**：`loadLayoutState` 的 `showPreview` 默认由 `false` 改为 `true`（未显式保存布局时
  默认开启右侧预览）。
- **57b**：`getModeItems` 的「编辑模式/代码模式」文案改用 `codeMode`（编辑器当前模式）而非
  `appMode`，点排版/阅读不改变该文案，子菜单不跳变。
- 理由：`codeMode` 在 App.tsx 已与编辑器模式同步；排版/阅读不改变 codeMode，故子菜单稳定。

### 58 设备预览头高度
- **选**：`.device-frame-articlehead` `height: 44px → 36px`，微调 padding/字号；3 个预览
  模式共用该规则，统一变小。

## Parts of the how (实现要点)

1. `server/src/index.ts`：版本路由双路径。
2. `src/components/panels/StyleMainPanel.tsx`：Toast 替换 copyNotice（导入 `toast`）。
3. `src/components/panels/WechatThemePanel.tsx`：ToggleRow 顺序；主题色板取色 label。
4. `src/styles/wechat-theme.css`：取色 input 隐藏、激活态；开关右对齐由 DOM 顺序完成。
5. `src/styles/device-preview.css`：articlehead 高度。
6. `src/utils/docCatalog.ts`：`Catalog.activeDocId: string | null`；`restoreSession` 返回 null。
7. `src/store/editorStore.ts`：`loadLayoutState` showPreview 默认 true。
8. `src/App.tsx`：`editorMd` 去掉 `|| 'readme'` 回落。
9. `src/components/layout/editorActions.tsx`：`getModeItems` 用 `codeMode`；`modeAction` 门控。
10. `src/components/layout/LeftNav.tsx`：`togglePanel('outline')` 门控。
11. `src/components/editor/facade/cm6/CM6EditorFacade.ts`：丝滑滚动。
12. `src/components/editor/AIPanel.tsx` + `src/styles/ai-chat.css`：模型选择区。

## 交给构建者（What's left to the builder）

- 项 50 需重建 LPK 并重装；项 53 改动启动流程，需回归「首次启动欢迎页」「切/关文档」。
- 项 54 的 AIPanel 模型区交互细节（无模型空态、启停后自动切换）沿用 settingsStore 既有语义。
- 项 56 的 CM6 丝滑回退路径需实测（长文档远距跳转）。

## 验证

- `tsc --noEmit` 干净（stash 掉用户 AI WIP）。
- 全量 `npm test`：391 通过 / 1 既有失败（用户 AI 用例）。
- 部署后核对：复制提示 Toast；`/api/versions` 200；微调开关右对齐；主题色板取色；
  首启不强制 readme；AI 面板模型下拉+勾选；无文档时大纲/模式可点无反应；大纲点击丝滑
  滚动（编辑/代码）；默认右侧预览、子菜单不跳变；设备预览头变矮。
