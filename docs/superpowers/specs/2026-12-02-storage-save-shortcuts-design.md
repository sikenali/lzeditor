# UI/行为 批量调整 #68–#71 设计

> 批准此设计后走 superpowers:writing-plans。

## 意图与背景

用户在「应用行为 / 快捷键」设置区与关闭/历史行为上提了 4 项打磨，多数是把既有设置区收紧、给已有「仅工具栏按钮」的操作补快捷键，外加一个「未保存关闭防护」的行为改进。全部为现有功能的结构性调整，不引入新依赖、不改分页引擎 / EditorFacade 契约。

## 目标 / 非目标

**目标**
- 数据备份区 → 数据存储区，只留「存储路径」一项。
- 移除导出/恢复备份（含 backup.ts）。
- 保存快捷键行文案简化；未保存时关闭标签/主窗口弹【关闭文档之前需要保存】。
- 预览/代码预览/大纲导航/阅读模式补快捷键。

**非目标**
- 不引入自动保存（历史仍只由 Ctrl+S 记录——现状已满足，加断言锁定）。
- 不改变历史面板数据源/分页逻辑。
- 不新增备份功能替代品。

## 现状（How it works today）

- **数据备份**区在 `src/components/panels/settings/BehaviorSettingsTab.tsx:63-83`：两行（导出全部文档备份 + 从备份恢复），`downloadBackup`/`restoreBackup` 只在此用（`src/utils/backup.ts`）。
- **自动保存（无需手动）仅提示**是快捷键列表行（`src/components/panels/settings/ShortcutSettingsTab.tsx:24`），即 Ctrl+S 保存展示，非开关。
- **无自动保存记录历史**：只有 Ctrl+S → `saveCurrentDoc`（`App.tsx:460`）写版本；实时编辑（`markdownUpdated`）只更新 `docsMd` + 防抖 html，从不写版本。本地记录带 `source:'local'`、desc `ctrl+s 保存`；git 文件走 `recordVersion` → 提交记录。
- **关闭标签**：`closeDoc`（`editorStore.ts:363`）静默关闭，无未保存提示。**关窗**：自定义标题栏按钮 `api.close()`（`Toolbar.tsx:40`）→ IPC `window-close` → `mainWindow.close()`；`beforeunload`（`settingsStore.ts:177`）只刷设置，无文档提示。
- **快捷键**（`App.tsx:205` `onKey`）：阅读模式已 **Ctrl+R**（:235）；预览/代码/大纲仅工具栏按钮（`modeAction('preview'|'code')`、`setShowOutline`）；Ctrl+Shift+O=打开文件夹批量导入（:215）。
- **无任何存储路径设置**；保存对话框只默认文件名（`electron/main.ts:244-250`）。

## 决策（用户已拍板）

- #68：数据存储区只有「存储路径」一行；desc「默认保存到懒猫网盘下」；值=按环境读取（Electron 用 OS 常用文档路径，lpk 从 lpk 平台 API 读）。
- #69：整块移除导出/恢复（含 backup.ts）。
- #70 关闭提示：未保存关闭弹【关闭文档之前需要保存】，操作=**保存并关闭 / 取消**。
- #70 历史去重：已满足，加结构断言锁定（本地只 Ctrl+S 记录、git 走提交）。
- #71：打开文件夹批量导入改 **Ctrl+Shift+D**；大纲导航 **Ctrl+Shift+O**；预览模式 **Ctrl+Shift+P**；代码预览 **Ctrl+Shift+C**；阅读模式 **Ctrl+Shift+R**（原 Ctrl+R 弃用）。

## 改动（How）

### Task 1（#68+#69）：数据存储区 + 移除备份

`BehaviorSettingsTab.tsx`：
- 删 `backupInputRef`、`handleExport`、`handleRestoreFile`、`downloadBackup/restoreBackup` import。
- 把「数据备份」区（两行）替换为「数据存储」区，单行：
  `<UDSettingRow icon="ri-hard-drive-2-line" label="存储路径" desc="默认保存到懒猫网盘下"><span className="storage-path-value">{path}</span></UDSettingRow>`
- 路径值来自新 util `getStoragePath()`（异步，挂载时取一次存 state）：
  - Electron（`window.electronAPI`）：新增 IPC `getStoragePath()` → `app.getPath('documents')`（OS 常用路径，满足「windows/macos/linux 常用路径」）。
  - lpk：从 lpk 平台 API 读（见下方「我的决定」）。
  - 都不可用：显示占位（如「未设置」）。

`src/utils/backup.ts`：整文件删除（唯一调用方已移除）。若 `tests/` 有 backup 断言一并删。

**接线**：`electron/api.ts`（ElectronAPI 加 `getStoragePath: () => Promise<{ ok: boolean; path?: string; error?: string }>`）+ `electron/preload.ts`（`getStoragePath: () => ipcRenderer.invoke('storage:get-path')`）+ `electron/main.ts`（`ipcMain.handle('storage:get-path', () => ({ ok: true, path: app.getPath('documents') }))`）。

### Task 2（#70 文案）：保存快捷键行

`ShortcutSettingsTab.tsx:24`：`row('ri-save-line', '自动保存（无需手动）', \`${mod}+S\`, '仅提示')` → `row('ri-save-line', '保存', \`${mod}+S\`)`。

### Task 3（#70 未保存关闭防护）

- `editorStore.ts`：新增 `savedMdByDoc: Record<string, string>` + `setSavedMd(docId, md)`。`createDoc`/载入（`openMarkdownDoc`/`switchDoc`/`hydrateVersions` 首载）时初始化 `savedMdByDoc[id]=初始 md`；`saveCurrentDoc` 成功后 `setSavedMd(docId, md)`。
- 未保存判定：`getEffectiveMd(activeDocId, mdContent, docsMd) !== savedMdByDoc[docId]`。
- **标签关闭**：`DocumentMetaBar.tsx:74` close 前检查；未保存则弹 `UiModal`「关闭文档之前需要保存」+ 保存并关闭 / 取消。保存并关闭→ `saveCurrentDoc()` 后 `closeDoc(id)`；取消→ 不动。
- **主窗口关闭**：`Toolbar.tsx:40` `api.close()` 前检查；任一打开文档未保存则弹同款 modal，保存并关闭→ 先 `saveCurrentDoc()`（所有未保存文档）再 `api.close()`；取消→ 不动。浏览器/原生关窗回落 `beforeunload`（原生确认，仅当存在未保存文档时设 `e.returnValue`）。
- 弹窗用既有 `UiModal`+`UiButton`，文案「关闭文档之前需要保存」。

### Task 4（#71）：快捷键

`ShortcutSettingsTab.tsx:85-89`：预览模式→`${mod}+${shift}+P`、代码预览→`${mod}+${shift}+C`、大纲导航→`${mod}+${shift}+O`、阅读模式→`${mod}+${shift}+R`。

`App.tsx` `onKey`：
- `key==='d' && e.shiftKey` → `openFolderAndImport()`（原 Ctrl+Shift+O 挪来）。
- `key==='o' && e.shiftKey` → 大纲导航：`es.setShowOutline(!es.showOutline)`（原 Ctrl+Shift+O 语义改）。
- `key==='p' && e.shiftKey` → 预览模式：`modeAction('preview')` 等价（toggle `showPreview`，打开时非编辑/代码则归位 `edit`）。
- `key==='c' && e.shiftKey` → 代码预览：`es.setAppMode(es.appMode==='code' ? 'edit' : 'code')`。
- `key==='r' && e.shiftKey` → 阅读模式：`es.setAppMode(es.appMode==='read' ? 'edit' : 'read')`；删除原 `key==='r' && !e.shiftKey` 分支（Ctrl+R 弃用，回落浏览器/Electron 刷新）。
- 注意：这些分支要放在 `mod(e)` 守卫内，且避免与既有 `key==='o'`（打开文件）冲突（用 `e.shiftKey` 区分）。

## 我的决定（用户已确认）

1. **lpk 存储路径 API**：lpk 全局为 `window.lpk`，路径取 `(window as any).lpk?.storagePath`（字符串）。Electron 走 IPC `getStoragePath()`→`app.getPath('documents')`。取不到则显示「未设置」。
2. **未保存判定基准**：以「当前有效 md ≠ 上次保存的 md」为准，不依赖磁盘内容比对（避免每键 stat）。初次打开/新建文档视作已保存。
3. **Ctrl+R 弃用**：阅读模式仅 Ctrl+Shift+R；Ctrl+R 不保留（回落浏览器/Electron 默认刷新）。

## Approaches（考虑过的方案）

- **#68 路径来源**：① Electron `app.getPath('documents')` + lpk 平台 API（采用）；② 固定懒猫网盘挂载路径常量（放弃：两环境不同且字面值未定）；③ 仅展示占位文案（放弃：用户明确要读真实路径）。
- **#70 关闭提示**：① 自定义 `UiModal` 拦截（采用：可控的 保存并关闭/取消，贴合文案）；② 原生 `confirm`/`beforeunload`（放弃：只能浏览器原生确认，无自定义按钮、文案受限）；③ 静默自动保存（放弃：用户明确要提示）。
- **#71 快捷键**：① Ctrl+Shift+P/C/O/R（采用，用户指定）；② 沿用 Ctrl+R 仅改其它（放弃：用户明确要 shift）。

## 留给 builder

- 具体 CSS 类名（`.storage-path-value`）与图标选择；弹窗尺寸；未保存判定的边缘（无文档、无 diskPath）。
- lpk 全局 `window.lpk.storagePath` 确认前用兜底显示，不报错。
