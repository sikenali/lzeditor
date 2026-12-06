# 样式模式 3 段式重构设计

- 日期：2026-11-30
- 状态：待批准
- 范围：样式模式（`StyleMainPanel`）布局重构 + 公众号主题侧边栏 + 真机预览

## 1. 意图与为什么

用户希望把样式模式从「底部横向卡片条 + 全宽阅读区」重构为 **3 段式**：

1. **左侧**：`style-cards-inner` 改为**竖向**主题卡片侧栏（类 AI 面板的左侧列表），带 上一/下一 切换。
2. **中部**：阅读/预览区，顶部**常驻居中**「真机预览」头部（3 个平台标签 iPhone / android / iPad + 手机/平板外框），文章在所选平台设备框内渲染并滚动。
3. **右侧（按需）**：点击工具栏「公众号」区域新增的按钮后，**右侧浮出**主题定制侧边栏（类 AI 面板抽屉），实现参考图 1 的「主题」定制面板。

其余逻辑保持不变（`其他逻辑不变`）。

## 2. 目标 / 非目标 / 反目标

### 目标
- 样式模式采用 3 段式布局：左卡栏 | 中阅读区（含真机预览）| 右主题侧边栏（浮层）。
- 左侧卡栏竖向、可滚动，选中主题高亮，提供 上一/下一 跳转选中项并滚动到可见。
- 阅读区顶部居中常驻 3 平台预览标签；切换平台后文章在对应设备框内渲染并内部滚动。
- 公众号主题侧边栏：参考图 1 的标签页 + 手风琴分区 + 底部按钮，**token 类控件实时生效**。
- 其它逻辑（复制、导出、大纲、章节导航、主题切换写设置等）不变。

### 非目标（本次不做）
- 复制到公众号时把 ACKS 主题样式**内联**进富文本（现状 `copyRichText(mdToHtml(...))` 已不含主题 token，保持原样；主题样式内联属后续增强）。
- 图片样式（常规图注/拍立得）：引擎无对应 token（`imageStyle` 不存在），本次仅忠实构建 UI，不接实时渲染。
- 主题定制的持久化（跨会话）：本次为**会话内状态**（关闭面板保留，仅切预设主题/「默认」清空）；跨会话持久化后续再说。
- 移动端适配 / 真实响应式断点：设备框是固定逻辑宽度（手机 375 / 平板 768）的视觉预览，不改全局响应式。
- 复制/导出仍用**基础预设主题**（`copyRichText(mdToHtml(...))` 不含主题 token），不改复制/导出路径。

### 反目标（失败定义）
- 破坏现有主题渲染（`renderAcksArticle` 产物）或现有 ACKS 主题选择行为。
- 布局改动影响非样式模式（编辑/阅读/历史/导出）。
- 复制/导出功能回归。

## 3. 约束
- 复用 ACKS 引擎（`src/vendor/acks/engine/`），**不改** vendored 引擎源码；通过派生主题对象注入覆盖。
- 主题对象 `AcksTheme`（`src/styles/acks-mapping.ts`）为数据契约，`paintTokens`/`applyDesignAttrs`（`theme-render.js`）直接读 `t.*`，故 `{...baseTheme, ...overrides}` 即可实时换肤。
- **覆盖类型**：引擎实际读取的字段（`radius`/`markBg`/`h1Style`/`headingMark`/`quoteStyle`/`dividerStyle` 等）不在 `AcksTheme` 接口内；故**新增** `AcksThemeOverrides` 显式类型（含受控字段及正确枚举域）于 `acks-themes.ts`，`acks-mapping.ts` 的 `AcksTheme` **不改**。
- **对比度再稳定**：底色/荧光笔/随机改背景后，需保证文字可读。引擎已全局暴露 `MD.stabilizeTheme` / `MD.readingColor`（`theme-revision.js:469-470`），在 facade 合并后对**副本**调用 `MD.stabilizeTheme(t)`（在 `{...base,...overrides}` 新对象上原地修正 text/heading/quoteText/markText/thText），引擎源码零改动。
- 复用现有 AI 面板抽屉样式（`ai-chat.css` 的 `position:fixed; right:0; top:56px; bottom:58px`）作为侧边栏定位基准。
- 状态用 zustand store（项目已用 `useEditorStore`/`useSettingsStore`），保证侧边栏组件与阅读区共享并跨模式切换存活。

## 4. 方案（Approaches）

### A（采纳）：派生主题对象注入覆盖 + 常驻设备预览 + 竖向卡栏
- `renderAcksArticle(host, mdHtml, themeId, overrides?: AcksThemeOverrides)` 新增可选 `overrides`，内部 `const t = MD.stabilizeTheme({ ...(getAcksTheme(themeId) ?? fallback), ...overrides })`（对副本再稳定对比度），其余渲染逻辑不变。
- 主题侧边栏控件改 `overrides`（accent/bg/emphasis/markBg/quoteStyle/codeBlock*/radius/h1Style/headingMark/dividerStyle），触发重渲染。
- 设备预览：阅读区顶部常驻头部 + 单个设备框，文章 `renderAcksArticle` 渲染进设备框宿主，内部 `overflow-y:auto` 滚动。
- **适配缩放 = 宽度重排**（非 transform）：设备框渲染宽度 = 平台逻辑宽 × 适配比例，文章在该宽度**重排**；无 transform，`getBoundingClientRect` 与 `scrollTop` 不产生比例误差，`useScrollSpy`/章节导航精确（与参考图 2 副标题「尺寸按机型逻辑宽度重排」一致）。
- 竖向卡栏：全部主题卡片竖向滚动列表 + 上一/下一跳转选中。
- 权衡：实现直观、改动局部（主要 `StyleMainPanel` + 2 新组件 + CSS + 1 store）；引擎零改动；风险最低。
- 代价：图片样式不实时（无 token）；主题样式不内联进复制富文本（与现状一致）。

### B：并行覆盖系统（不采纳）
- 另建一套「WeChat 主题覆盖」数据 + 独立渲染，不复用 `AcksTheme`。
- 权衡：与 ACKS 引擎/主题目录脱节，需维护两套 token 与两套渲染路径，易漂移、成本高、收益低。

### C：仅 UI 壳（不采纳）
- 只搭侧边栏/设备预览/竖向卡栏 UI，不接实时换肤。
- 权衡：最快，但「token 类控件实时生效」这一核心诉求落空，需二次返工。

## 5. 已确定的具体决策（与用户确认）
- 右侧主题侧边栏：**浮层**（类 AI 面板固定抽屉，`position:fixed; right:0; top:56px; bottom:58px; width:min(420px,92vw)`，`slideInRight` 滑入，`z-index` 高于内容），点击公众号区域按钮开/关。
- 真机预览头部：**常驻居中**于阅读区顶部（无关闭 X）；平台标签 iPhone/android/iPad；含「适配」缩放控件。
- 现有工具栏（文档样式 / 显示 / 导出 / 关闭 / 公众号按钮）：**保留在中部列底部**（不移动顶部）；「显示/隐藏」改为**折叠左侧卡栏**（`cardVisible`），阅读区常驻。
- 竖向卡栏：**可滚动列表 + 上一/下一跳转**选中项并滚动到可见。
- 主题侧边栏功能范围：**token 类控件实时生效**（主题色/底色/加粗色/引用块/代码块/圆角/标题样式/荧光笔/分割线），图片样式忠实构建 UI 但不接实时渲染。
- 引用块控件映射到 `quoteStyle` 枚举（色条引用→leftbar、淡底引言→card、便签虚线→box、细描边→plain）。
- 关闭面板**保留**覆盖（会话内）；切预设主题（卡栏/下拉选主题）与「默认」**清空**覆盖；「完成」仅关闭。
- 「随机」仅在**显式合法域**内取色/取枚举（枚举域在面板内定义常量映射，避免越界值静默 no-op）。

## 6. 组件与改动清单

### 新增
- `src/components/panels/WechatThemePanel.tsx`：右侧浮层主题定制面板（参考图 1）。
  - 头部：「主题」标题 + 「自定义组合」徽标 + 关闭 X。
  - 标签页：预设主题 / 自由组合 / 我的收藏 / 排版微调。
  - 手风琴分区：配色（主题色色板、底色 浅色/纸感/深色）、文字（标题样式、加粗颜色、荧光笔）、元素（引用块、图片、分割线、代码块、圆角）。
  - 底部：随机 / 默认 / 收藏 / 完成。
  - 交互：控件改 `overrides`，调用 `onChange(overrides)`；「默认」清空覆盖；「随机」随机打 token；「完成」关闭面板。
- `src/components/panels/DevicePreviewBar.tsx`：真机预览头部（参考图 2）。
  - 左：标题「真机预览」+ 副标题「尺寸按机型逻辑宽度重排，滚动查看全文」。
  - 右：3 平台标签（iPhone/android/iPad）+「适配 xx%」缩放 +（常驻模式无关闭）。
- `src/components/panels/DeviceFrame.tsx`：设备外框。
  - 按平台渲染手机/平板外框（含状态栏/标题栏装饰），渲染宽度 = 平台逻辑宽 × 适配比例（**宽度重排**，无 transform）；内部宿主 `renderAcksArticle` 输出，`overflow-y:auto`。
- `src/store/styleModeStore.ts`：`useStyleModeStore`（zustand）。
  - state：`platform`、`fitScale`、`wechatThemeOpen`、`themeOverrides: AcksThemeOverrides`、`cardVisible`。
  - actions：setPlatform / setFitScale / toggleWechatTheme / setThemeOverrides / resetOverrides / setCardVisible。

### 修改
- `src/components/panels/StyleMainPanel.tsx`：
  - 布局改 3 段：左竖向卡栏（`style-cards-inner` 竖排 + 上一/下一）| 中列（`DevicePreviewBar` + 设备框/阅读区 + 底部工具栏）。
  - 阅读区顶部插入 `DevicePreviewBar`（常驻居中），其下 `DeviceFrame` 包裹 `style-read-acks`。
  - 工具栏「公众号」区域新增「主题」按钮（开 `WechatThemePanel`）；原「公众号」复制按钮保留。
  - 渲染逻辑改为带 `overrides` 的 `renderAcksArticle(..., overrides)`；切预设主题清空 `themeOverrides`。
- `src/styles/acks-themes.ts`：`renderAcksArticle` 增加可选 `overrides?: AcksThemeOverrides`；新增 `AcksThemeOverrides` 类型（受控字段 + 枚举域）；合并后调用 `MD.stabilizeTheme` 对副本再稳定对比度。
- `src/styles/panels.css`：竖向卡栏、设备预览、侧边栏布局样式（或拆分到新 `src/styles/wechat-theme.css`）。
- `src/styles/wechat-theme.css`（新增）：主题面板/标签/手风琴/色板/控件样式，复用现有 token 变量。

### 复用（不改）
- ACKS 引擎、`acks-mapping.ts` 的 `AcksTheme`/`acksThemeCardMeta`、`copyRichText`、`mdToHtml`、章节导航 `useScrollSpy`、大纲跳转。

## 7. 交给实现者的决策空间（builder 可自行定夺）
- 设备框的精确逻辑宽度（手机 ~375、平板 ~768 逻辑宽）；「适配」默认比例 73%。
- 卡栏宽度、卡片缩略图尺寸、上一/下一按钮样式细节。
- 侧边栏手风琴默认展开分区与动画时值。
- 主题色色板的具体色值（参考图 1 约 14 色）。
- 平台标签图标（remix 图标集）与激活态样式。
- 引用块枚举到具体 `quoteStyle` 值（参考 §5 映射，可微调以贴近参考图 1 视觉）。

## 8. 风险与缓解
- **主题覆盖与主题切换冲突**：切换预设主题（卡栏点选 / 文档样式下拉）清空 `themeOverrides`，回到纯预设；关闭面板**保留**覆盖（会话内）。符合「其他逻辑不变」与「收藏/自定义组合」语义。
- **对比度再稳定**：底色/荧光笔/随机改变背景后调用 `MD.stabilizeTheme` 重算 text/heading/quoteText/markText/thText，避免深底深字不可读。
- **`renderAcksArticle` 签名变更**：仅 `StyleMainPanel` 当前调用它（`ExportDialog`/`SidebarPreview` 走 `acksThemeToLzCss`），可选第 4 参向后兼容，无其它调用方受影响。
- **设备预览内滚动与外层滚动冲突**：设备框内部 `overflow-y:auto`，外层 `style-read-scroll` 高度撑满可用区且不滚，避免双重滚动；宽度重排（无 transform）保证 `useScrollSpy`/章节导航精确。
- **侧边栏遮挡工具栏**：浮层 `top:56px;bottom:58px` 与 AI 面板一致，不覆盖顶/底栏。
- **性能**：`renderAcksArticle` 覆盖变更时整体重渲染；43 主题目录 + 单文档量级无碍，无需增量。

## 9. 验收清单
- [ ] 样式模式为 3 段式：左竖向卡栏 + 中阅读区（真机预览）+ 右侧浮层（点按钮出）。
- [ ] 卡栏竖向、可滚动、选中高亮，上一/下一跳转选中并滚动到可见。
- [ ] 阅读区顶部居中常驻 3 平台标签；切换平台文章在对应设备框（手机/平板外框）内渲染并内部滚动。
- [ ] 「适配」缩放作用于设备框。
- [ ] 公众号区域「主题」按钮 → 右侧浮层打开；面板控件（主题色/底色/加粗色/引用块/代码块/圆角/标题样式/荧光笔/分割线）实时改阅读区文章。
- [ ] 关闭面板保留覆盖（会话内）；切预设主题 / 「默认」清空覆盖，行为回落到预设。
- [ ] 复制/导出/大纲/章节导航不受影响。
- [ ] 非样式模式无回归。
