import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const settings = read('src/components/panels/SettingsDialog.tsx')
const model = read('src/components/panels/settings/ModelSettingsTab.tsx')
const about = read('src/components/panels/settings/AboutSettingsTab.tsx')

for (const label of ['主题设置', '模型管理', '个性设置', '关于']) {
  assert.match(settings, new RegExp(label), `missing top nav ${label}`)
}
for (const label of ['编辑设置', '排版设置', '符号拼写', '应用行为', '快捷键设置']) {
  assert.match(settings, new RegExp(label), `missing profile sub-tab ${label}`)
}
assert.doesNotMatch(settings, /同步备份/, 'sync/backup group must be removed')
assert.doesNotMatch(settings, /@heroui|PanelContainer|UnifiedDialog|LFInput|SelectBox/, 'no legacy shells or inputs')
assert.match(settings, /from '\.\.\/\.\.\/components\/ui'/, 'must import the ui barrel')

for (const [f, marker] of [
  ['EditorSettingsTab.tsx', '编辑器内核'],
  ['LayoutSettingsTab.tsx', '内容排版'],
  ['SymbolSpellSettingsTab.tsx', '拼写检查'],
  ['BehaviorSettingsTab.tsx', '应用行为'],
  ['ShortcutSettingsTab.tsx', '文档操作'],
  ['AboutSettingsTab.tsx', '懒猫编辑器'],
  ['ModelSettingsTab.tsx', '自定义配置'],
]) {
  assert.match(read(`src/components/panels/settings/${f}`), new RegExp(marker), `${f} marker ${marker}`)
}

// #133：模型设置标签化 —— 顶部标签条（模型制造商/自定义配置）在 SettingsDialog 的 subs 里，
// 模型视图本身只渲染对应配置表单与已存密钥；页面头部卡片已随标签化移除。
assert.match(settings, /模型制造商/, 'provider sub-tab label 必须在顶层导航 subs')
assert.match(settings, /自定义配置/, 'custom sub-tab label 必须在顶层导航 subs')
assert.match(model, /subTab/, 'model tab 必须接 SettingsDialog 传入的 subTab')
assert.match(model, /modelConfigTab/, 'model tab 必须同步 modelConfigTab 持久化')
assert.doesNotMatch(model, /page-header-card/, 'model tab 页面头部卡片已移除（标签化后重复）')
assert.match(model, /apiKeys/, 'must use the apiKeys store')
assert.match(about, /ri-github-line/, 'about must show the centered GitHub icon (lzmail reference)')

for (const f of ['UnifiedDialog.tsx', 'PanelContainer.tsx', 'LFInput.tsx', 'LFSInput.internal.tsx', 'SelectBox.tsx', 'Checkbox.tsx']) {
  assert.equal(existsSync(new URL(`../src/components/ui/${f}`, import.meta.url)), false, `legacy ui file must be deleted: ${f}`)
}

// #35 subtabs 线框可见性：容器 1px 实体描边 + 激活页签 1px 外圈
const settingsCss = read('src/styles/settings-dialog.css')
const subtabs = settingsCss.match(/\.settings-subtabs\s*\{[\s\S]*?\}/)?.[0] ?? ''
assert.match(subtabs, /border:\s*1px\s+solid/, 'subtabs 容器线框必须 1px 可见')
const active = settingsCss.match(/\.settings-subtab\.active\s*\{[\s\S]*?\}/)?.[0] ?? ''
assert.match(active, /0 0 0 1px/, '激活页签外圈必须 1px')

// #68/#69 数据备份区 → 数据存储区（仅存储路径行），移除导出/恢复备份
const behavior = read('src/components/panels/settings/BehaviorSettingsTab.tsx')
assert.match(behavior, /数据存储/, '应用行为必须含数据存储区')
assert.match(behavior, /存储路径/, '数据存储区必须含存储路径行')
assert.match(behavior, /设置、文档与大模型配置会保存在这里/, '存储路径 desc 必须是数据保存说明')
assert.doesNotMatch(behavior, /数据备份|导出全部文档备份|从备份恢复|导出备份/, '数据备份区/导出/恢复必须移除')
assert.doesNotMatch(behavior, /downloadBackup|restoreBackup/, '必须不再引入备份工具')
const storagePath = read('src/utils/storagePath.ts')
assert.match(storagePath, /electronAPI\?\.getStoragePath/, 'getStoragePath 必须走 Electron IPC')
assert.match(storagePath, /lpk\?\.storagePath/, 'getStoragePath 必须读 lpk.storagePath')
assert.match(storagePath, /return ''/, '取不到默认路径时返回空字符串')

console.log('settings structure checks passed')
