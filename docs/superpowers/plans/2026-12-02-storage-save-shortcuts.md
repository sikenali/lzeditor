# 存储/保存/快捷键 批量调整 #68–#71 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 应用 4 项调整：数据备份区→数据存储区（只留存储路径）、移除导出/恢复备份、保存快捷键行文案简化+未保存关闭防护、预览/代码/大纲/阅读模式补快捷键。

**Architecture:** 全部为源码级结构性调整（TSX/TS/CSS + 结构测试）。存储路径按环境读取（Electron 新增 IPC `getStoragePath`→`app.getPath('documents')`；lpk 读 `window.lpk.storagePath`；兜底「未设置」）。未保存判定用新增 `savedMdByDoc`（比较当前有效 md vs 上次保存 md），把 Ctrl+S 保存逻辑抽成可参数化的 `saveCurrentDoc(docId)` 供关闭防护复用。

**Tech Stack:** React 19 + zustand 4 + TypeScript + CSS（tokens）+ Electron IPC。测试为 `node --import tsx --test tests/*.test.mjs` 源码结构断言（tests/ 被 .gitignore 忽略，仅本地验证，提交只带 src/ + electron/）。

**Spec:** `docs/superpowers/specs/2026-12-02-storage-save-shortcuts-design.md`

## Global Constraints

- 不改分页引擎（`src/utils/pagination.ts`）、不改 `EditorFacade` 契约、不改历史面板数据源/分页。
- 不引入新依赖；不新增自动保存（历史仍只由 Ctrl+S 记录，现状已满足，加断言锁定）。
- 每个 task 结束跑 `npm run typecheck && npm test`（全量门禁）；e2e（`tests/e2e/`）需整包构建+浏览器，不在本环境跑，但源码断言必须保持一致。
- 遵循既有注释/命名风格；lpk 全局用 `(window as any).lpk?.storagePath`，取不到显示「未设置」不报错。

## Review Focus

- 无存储路径（lpk 无全局、Electron 无 IPC）：路径行显示「未设置」，不报错。→ Task 1 断言 `getStoragePath` 有兜底分支。
- 关闭「无未保存改动」的文档：不弹提示直接关。→ Task 5 断言 `isDocUnsaved` 对已保存文档返回 false。
- 保存被取消（另存为对话框取消）：不关标签/窗口、不丢内容。→ Task 4 断言 `saveCurrentDoc` 返回 false。
- Ctrl+Shift+P/C/O/R 与既有快捷键不冲突（打开文件夹挪 Ctrl+Shift+D；Ctrl+R 弃用）。→ Task 3 断言分支用 `e.shiftKey` 且旧 Ctrl+Shift+O/Ctrl+R 分支移除。
- 关闭主窗口时多个未保存文档：逐个保存后再关。→ Task 5 断言 guard 遍历未保存文档列表。

---

### Task 1: 数据存储区 + 移除备份（#68+#69）

**Files:**
- Modify: `src/components/panels/settings/BehaviorSettingsTab.tsx`（删备份行/处理函数/import；加数据存储区存储路径行）
- Create: `src/utils/storagePath.ts`（`getStoragePath(): Promise<string>`）
- Modify: `electron/api.ts`（ElectronAPI.getStoragePath）、`electron/preload.ts`（暴露）、`electron/main.ts`（IPC handler）
- Delete: `src/utils/backup.ts`
- Test: `tests/settings-structure.test.mjs`
- Test: `tests/e2e/verify-new-features.mjs`（e2e 一致性，不本地运行）

**Interfaces:**
- Consumes: 无。
- Produces: `getStoragePath()`（Promise<string>，Electron 走 IPC，lpk 读 `(window as any).lpk?.storagePath`，否则「未设置」）；`BehaviorSettingsTab` 渲染「数据存储」区含「存储路径」行。

- [ ] **Step 1: 更新结构测试**

在 `tests/settings-structure.test.mjs` 追加：
```js
const behavior = read('src/components/panels/settings/BehaviorSettingsTab.tsx')
assert.match(behavior, /数据存储/, '应用行为必须含数据存储区')
assert.match(behavior, /存储路径/, '数据存储区必须含存储路径行')
assert.match(behavior, /默认保存到懒猫网盘下/, '存储路径 desc 必须是默认保存到懒猫网盘下')
assert.doesNotMatch(behavior, /数据备份|导出全部文档备份|从备份恢复|导出备份/, '数据备份区/导出/恢复必须移除')
assert.doesNotMatch(behavior, /downloadBackup|restoreBackup/, '必须不再引入备份工具')
const storagePath = read('src/utils/storagePath.ts')
assert.match(storagePath, /electronAPI\?\.getStoragePath/, 'getStoragePath 必须走 Electron IPC')
assert.match(storagePath, /lpk\?\.storagePath/, 'getStoragePath 必须读 lpk.storagePath')
assert.match(storagePath, /未设置/, 'getStoragePath 取不到必须兜底未设置')
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --import tsx --test tests/settings-structure.test.mjs`
Expected: FAIL（当前 BehaviorSettingsTab 仍含 数据备份/导出备份；storagePath.ts 不存在）。

- [ ] **Step 3: 创建 `src/utils/storagePath.ts`**

```ts
export async function getStoragePath(): Promise<string> {
  const api = (window as any).electronAPI
  if (api?.getStoragePath) {
    try { const r = await api.getStoragePath(); if (r?.ok && r.path) return r.path } catch {}
  }
  const lpk = (window as any).lpk
  if (lpk?.storagePath) return String(lpk.storagePath)
  return '未设置'
}
```

- [ ] **Step 4: 接线 Electron IPC**

`electron/api.ts`：ElectronAPI 加 `getStoragePath: () => Promise<{ ok: boolean; path?: string; error?: string }>`。
`electron/preload.ts`：加 `getStoragePath: () => ipcRenderer.invoke('storage:get-path')`。
`electron/main.ts`：加 `ipcMain.handle('storage:get-path', () => ({ ok: true, path: app.getPath('documents') }))`。

- [ ] **Step 5: 改 `BehaviorSettingsTab.tsx`**

删 `backupInputRef`、`handleExport`、`handleRestoreFile`、`import { downloadBackup, restoreBackup }`。把「数据备份」区（两行）替换为「数据存储」区单行：
```tsx
<div className="settings-section">
  <div className="settings-section-title"><span>数据存储</span></div>
  <UDSettingRow icon="ri-hard-drive-2-line" label="存储路径" desc="默认保存到懒猫网盘下">
    <span className="storage-path-value">{storagePath || '未设置'}</span>
  </UDSettingRow>
</div>
```
组件内 `const [storagePath, setStoragePath] = useState<string>('')`，`useEffect(() => { void getStoragePath().then(setStoragePath) }, [])`。

- [ ] **Step 6: 删除 `src/utils/backup.ts`**

`rm src/utils/backup.ts`（唯一调用方已移除）。若 `tests/` 有 backup 断言一并删。

- [ ] **Step 7: 跑测试确认通过**

Run: `node --import tsx --test tests/settings-structure.test.mjs`
Expected: PASS。

- [ ] **Step 8: 同步 e2e 一致性（不本地运行）**

`tests/e2e/verify-new-features.mjs`：删「3. 备份导出」与「5. 恢复备份」两块（:29-38、:45-53），保留「2. 关闭标签」「4. 从库重开」——但注意 #70 改后关闭未保存标签会弹确认，需按 Task 5 同步。

- [ ] **Step 9: 全量门禁 + 提交**

Run: `npm run typecheck && npm test`
Expected: PASS。

```bash
git add src/components/panels/settings/BehaviorSettingsTab.tsx src/utils/storagePath.ts src/utils/backup.ts electron/api.ts electron/preload.ts electron/main.ts
git commit -m "feat(settings): 数据备份区→数据存储区（存储路径），移除导出/恢复备份 (#68 #69)"
```

---

### Task 2: 快捷键页文案（#70 保存 + #71 行）

**Files:**
- Modify: `src/components/panels/settings/ShortcutSettingsTab.tsx`（:24 保存行；:85-89 系统快捷键行）
- Test: `tests/settings-row-styling.test.mjs`

**Interfaces:**
- Consumes: 无。
- Produces: 「保存」行（无 note）；系统行显示 Ctrl+Shift+P/C/O/R。

- [ ] **Step 1: 更新结构测试**

`tests/settings-row-styling.test.mjs` 追加：
```js
const shortcut = read('src/components/panels/settings/ShortcutSettingsTab.tsx')
assert.doesNotMatch(shortcut, /自动保存（无需手动）/, '保存行不得再标自动保存（无需手动）')
assert.doesNotMatch(shortcut, /仅提示/, '保存行不得再带「仅提示」note')
assert.match(shortcut, /'保存'/, '保存行文案必须是「保存」')
assert.match(shortcut, /\$\{mod\}\+\$\{shift\}\+P/, '预览模式必须 Ctrl+Shift+P')
assert.match(shortcut, /\$\{mod\}\+\$\{shift\}\+C/, '代码预览必须 Ctrl+Shift+C')
assert.match(shortcut, /\$\{mod\}\+\$\{shift\}\+O/, '大纲导航必须 Ctrl+Shift+O')
assert.match(shortcut, /\$\{mod\}\+\$\{shift\}\+R/, '阅读模式必须 Ctrl+Shift+R')
assert.doesNotMatch(shortcut, /仅工具栏按钮/, '预览/代码/大纲不得再标仅工具栏按钮')
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --import tsx --test tests/settings-row-styling.test.mjs`
Expected: FAIL。

- [ ] **Step 3: 实现**

`ShortcutSettingsTab.tsx`：
- :24 `row('ri-save-line', '自动保存（无需手动）', \`${mod}+S\`, '仅提示')` → `row('ri-save-line', '保存', \`${mod}+S\`)`。
- :86-89 系统行：预览模式 `\`${mod}+${shift}+P\``、代码预览 `\`${mod}+${shift}+C\``、大纲导航 `\`${mod}+${shift}+O\``、阅读模式 `\`${mod}+${shift}+R\``。

- [ ] **Step 4: 跑测试确认通过**

Run: `node --import tsx --test tests/settings-row-styling.test.mjs`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/components/panels/settings/ShortcutSettingsTab.tsx
git commit -m "feat(settings): 快捷键页——保存行文案简化，预览/代码/大纲/阅读补 Ctrl+Shift 键 (#70 #71)"
```

---

### Task 3: App 快捷键接线（#71）

**Files:**
- Modify: `src/App.tsx`（`onKey` :213-250）
- Test: `tests/shortcut-wiring.test.mjs`

**Interfaces:**
- Consumes: `useEditorStore.setShowOutline/setShowPreview/setAppMode`。
- Produces: Ctrl+Shift+P=预览、Ctrl+Shift+C=代码、Ctrl+Shift+O=大纲、Ctrl+Shift+R=阅读、Ctrl+Shift+D=打开文件夹批量导入；Ctrl+R 分支移除。

- [ ] **Step 1: 更新结构测试**

`tests/shortcut-wiring.test.mjs` 追加：
```js
assert.match(app, /key === 'o' && e\.shiftKey[\s\S]*?setShowOutline\(!showOutline\)/, 'Ctrl+Shift+O 必须切大纲')
assert.match(app, /key === 'd' && e\.shiftKey[\s\S]*?openFolderAndImport\(\)/, 'Ctrl+Shift+D 必须打开文件夹批量导入')
assert.match(app, /key === 'p' && !e\.shiftKey/, '打印必须仅 Ctrl+P（不吃掉 Ctrl+Shift+P）')
assert.match(app, /key === 'p' && e\.shiftKey[\s\S]*?setShowPreview\(/, 'Ctrl+Shift+P 必须切预览')
assert.match(app, /key === 'c' && e\.shiftKey[\s\S]*?setAppMode\(/, 'Ctrl+Shift+C 必须切代码')
assert.match(app, /key === 'r' && e\.shiftKey[\s\S]*?setAppMode\(.*'read'/, 'Ctrl+Shift+R 必须切阅读')
assert.doesNotMatch(app, /key === 'r' && !e\.shiftKey/, '旧 Ctrl+R 分支必须移除')
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --import tsx --test tests/shortcut-wiring.test.mjs`
Expected: FAIL。

- [ ] **Step 3: 实现 `App.tsx` `onKey`**

在 `if (!mod(e)) return` 守卫内，把原 :233 打印分支改为 `key === 'p' && !e.shiftKey`（否则 Ctrl+Shift+P 先命中打印），新增（放在对应非 shift 分支之前，'o' 的 shift 分支在打开文件分支之前）：
```ts
} else if (key === 'd' && e.shiftKey) {
  e.preventDefault(); dismissWelcome(); void openFolderAndImport()
} else if (key === 'o' && e.shiftKey) {
  e.preventDefault(); dismissWelcome(); es.setShowOutline(!es.showOutline)
} else if (key === 'p' && e.shiftKey) {
  e.preventDefault(); es.setShowPreview(!es.showPreview)
} else if (key === 'c' && e.shiftKey) {
  e.preventDefault(); es.setAppMode(es.appMode === 'code' ? 'edit' : 'code')
} else if (key === 'r' && e.shiftKey) {
  e.preventDefault(); es.setAppMode(es.appMode === 'read' ? 'edit' : 'read')
}
```
删原 `key === 'o' && e.shiftKey`（打开文件夹，:215）与 `key === 'r' && !e.shiftKey && !e.altKey`（:235）分支；打印分支加 `!e.shiftKey` 守卫。

- [ ] **Step 4: 跑测试确认通过**

Run: `node --import tsx --test tests/shortcut-wiring.test.mjs`
Expected: PASS。

- [ ] **Step 5: 全量门禁 + 提交**

Run: `npm run typecheck && npm test`
Expected: PASS。

```bash
git add src/App.tsx
git commit -m "feat(editor): 预览/代码/大纲/阅读快捷键 Ctrl+Shift+P/C/O/R，打开文件夹挪 Ctrl+Shift+D (#71)"
```

---

### Task 4: 保存抽成可参数化 + 未保存状态 + 历史锁（#70）

**Files:**
- Create: `src/utils/saveCurrentDoc.ts`（`saveCurrentDoc(docId?): Promise<boolean>`）
- Create: `src/utils/unsaved.ts`（`isDocUnsaved(id): boolean`、`unsavedOpenDocIds(): string[]`）
- Modify: `src/store/editorStore.ts`（`savedMdByDoc` + `setSavedMd` + 初始化）
- Modify: `src/App.tsx`（`saveCurrentDoc` useCallback 改调 util）
- Test: `tests/controls-boundary.test.mjs`、`tests/mode-boundary.test.mjs`

**Interfaces:**
- Consumes: `useEditorStore`、`window.electronAPI.saveFile`、`recordVersion`、`countLineDiff`、`formatTimeTs`、`nextVersionId`、`toast`、`mdToHtml`。
- Produces: `saveCurrentDoc(docId?)`（true=保存成功/false=失败或取消）、`savedMdByDoc: Record<string,string>`、`setSavedMd(docId, md)`、`isDocUnsaved(id)`、`unsavedOpenDocIds()`。

- [ ] **Step 1: 加结构断言**

`tests/mode-boundary.test.mjs` 追加：
```js
const saveUtil = read('src/utils/saveCurrentDoc.ts')
assert.match(saveUtil, /export async function saveCurrentDoc\(docId\?: string\)/, '保存必须抽成可参数化 saveCurrentDoc(docId?)')
assert.match(saveUtil, /return true/, '保存成功必须返回 true')
assert.match(saveUtil, /return false/, '保存失败/取消必须返回 false')
assert.match(saveUtil, /setSavedMd\(/, '保存成功后必须记 savedMdByDoc')
assert.match(store, /savedMdByDoc/, 'store 必须有 savedMdByDoc')
assert.match(store, /setSavedMd: \(docId/, 'store 必须有 setSavedMd')
const unsaved = read('src/utils/unsaved.ts')
assert.match(unsaved, /isDocUnsaved/, '必须导出 isDocUnsaved')
assert.match(unsaved, /unsavedOpenDocIds/, '必须导出 unsavedOpenDocIds')
// 历史锁：recordVersion/addVersion 只在保存路径调用
assert.doesNotMatch(read('src/services/versionApi.ts'), /markdownUpdated/, 'markdownUpdated 不得触发记录版本')
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --import tsx --test tests/mode-boundary.test.mjs`
Expected: FAIL（saveCurrentDoc 尚未抽离；store 无 savedMdByDoc）。

- [ ] **Step 3: 抽 `src/utils/saveCurrentDoc.ts`**

把 `App.tsx:460-494` 的保存逻辑迁入（`docId` 参数化，默认 `activeDocId`；有效 md 用 `es.docsMd?.[id] ?? (es.activeDocId===id ? es.mdContent : '') ?? ''`；成功后 `st.setSavedMd(id, md)`；返回 boolean）。`App.tsx` 的 `saveCurrentDoc` useCallback 改为 `() => { void saveCurrentDoc() }`（或直接删 useCallback，Ctrl+S 调 util）。

- [ ] **Step 4: `editorStore.ts` 加 `savedMdByDoc`**

`state` 加 `savedMdByDoc: {}`；action `setSavedMd: (docId, md) => set({ savedMdByDoc: { ...get().savedMdByDoc, [docId]: md } })`。`createDoc`/`switchDoc`/载入（首载）时初始化 `savedMdByDoc[id]=初始 md`（用 `getDocMd(id)` 或载入的 md）。

- [ ] **Step 5: 创建 `src/utils/unsaved.ts`**

```ts
export function isDocUnsaved(id: string): boolean {
  const s = useEditorStore.getState()
  const md = s.docsMd?.[id] ?? (s.activeDocId === id ? s.mdContent : '') ?? ''
  return md !== (s.savedMdByDoc?.[id] ?? '')
}
export function unsavedOpenDocIds(): string[] {
  const s = useEditorStore.getState()
  return s.docs.filter((d: any) => d.open !== false).map((d: any) => d.id).filter(isDocUnsaved)
}
```

- [ ] **Step 6: 跑测试确认通过**

Run: `node --import tsx --test tests/mode-boundary.test.mjs`
Expected: PASS。

- [ ] **Step 7: 全量门禁 + 提交**

Run: `npm run typecheck && npm test`
Expected: PASS。

```bash
git add src/utils/saveCurrentDoc.ts src/utils/unsaved.ts src/store/editorStore.ts src/App.tsx
git commit -m "feat(editor): 保存抽成 saveCurrentDoc(docId)，新增 savedMdByDoc 未保存判定 (#70)"
```

---

### Task 5: 未保存关闭防护（#70）

**Files:**
- Create: `src/components/ui/ConfirmCloseModal.tsx`（【关闭文档之前需要保存】+ 保存并关闭/取消）
- Modify: `src/components/layout/DocumentMetaBar.tsx`（标签 X 防护）
- Modify: `src/components/layout/Toolbar.tsx`（主窗口关闭防护）
- Modify: `src/store/settingsStore.ts`（`beforeunload` 文档防护兜底）
- Test: `tests/tab-close.test.mjs`、`tests/controls-boundary.test.mjs`

**Interfaces:**
- Consumes: `isDocUnsaved`、`unsavedOpenDocIds`、`saveCurrentDoc`、`closeDoc`、`UiModal`/`UiButton`。
- Produces: `ConfirmCloseModal`；`DocumentMetaBar`/`Toolbar` 关闭前未保存弹窗。

- [ ] **Step 1: 更新结构测试**

`tests/tab-close.test.mjs` 追加：
```js
const modal = read('src/components/ui/ConfirmCloseModal.tsx')
assert.match(modal, /关闭文档之前需要保存/, '弹窗必须提示关闭文档之前需要保存')
assert.match(modal, /保存并关闭/, '弹窗必须有保存并关闭')
assert.match(modal, /取消/, '弹窗必须有取消')
const bar = read('src/components/layout/DocumentMetaBar.tsx')
assert.match(bar, /isDocUnsaved\(/, '标签关闭必须判未保存')
assert.match(bar, /saveCurrentDoc\(/, '保存并关闭必须调 saveCurrentDoc')
assert.match(bar, /closeDoc\(doc\.id\)/, '保存成功后调 closeDoc')
const toolbar = read('src/components/layout/Toolbar.tsx')
assert.match(toolbar, /unsavedOpenDocIds/, '主窗口关闭必须遍历未保存文档')
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node --import tsx --test tests/tab-close.test.mjs`
Expected: FAIL。

- [ ] **Step 3: 创建 `ConfirmCloseModal.tsx`**

`UiModal`（open 受控）+「关闭文档之前需要保存」正文 + `UiButton`「保存并关闭」/「取消」，props `{ open, onSaveAndClose, onCancel }`。

- [ ] **Step 4: `DocumentMetaBar.tsx` 标签防护**

标签 X：`onClick` 改为 `if (isDocUnsaved(doc.id)) setPendingClose(doc.id) else closeDoc(doc.id)`；渲染 `<ConfirmCloseModal open={pendingClose!=null} onSaveAndClose={async () => { const ok = await saveCurrentDoc(pendingClose); if (ok) closeDoc(pendingClose); setPendingClose(null) }} onCancel={() => setPendingClose(null)} />`。

- [ ] **Step 5: `Toolbar.tsx` 主窗口防护**

`WinControls` 关闭按钮：`if (unsavedOpenDocIds().length) setPendingWindowClose(true) else api.close()`；渲染 `ConfirmCloseModal`，保存并关闭→`for (const id of unsavedOpenDocIds()) await saveCurrentDoc(id)` 后 `api.close()`；取消→不动。

- [ ] **Step 6: `settingsStore.ts` `beforeunload` 兜底**

既有 `beforeunload` 里加：若存在未保存文档则 `e.preventDefault(); e.returnValue = ''`（浏览器原生确认）。`controls-boundary.test.mjs` 既有 `window.addEventListener('beforeunload')` 断言保持通过。

- [ ] **Step 7: 跑测试确认通过**

Run: `node --import tsx --test tests/tab-close.test.mjs tests/controls-boundary.test.mjs`
Expected: PASS。

- [ ] **Step 8: 全量门禁 + 提交**

Run: `npm run typecheck && npm test`
Expected: PASS。

```bash
git add src/components/ui/ConfirmCloseModal.tsx src/components/layout/DocumentMetaBar.tsx src/components/layout/Toolbar.tsx src/store/settingsStore.ts
git commit -m "feat(editor): 未保存关闭标签/主窗口弹【关闭文档之前需要保存】 (#70)"
```

---

## 说明

- `tests/` 被 .gitignore 忽略：测试改动仅本地验证，提交只带 `src/` + `electron/`。
- 历史去重（#70）已满足（仅 Ctrl+S 记录版本），Task 4 用断言锁定。
- e2e `verify-new-features.mjs` 的备份/关闭流需按 Task 1/5 同步（不本地运行）。
