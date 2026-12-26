import welcomeRaw from '../../content/welcome.md?raw'
// 文档库默认 readme 取 src/content/readme.md：每次构建由 lzc/build.sh 从项目
// README.md 派生出的随包快照（仅做 logo/徽章离线安全适配，其余内容保持同步）。
// 发布包不引用 git 仓库的活 README —— 应用内只是一篇普通继承文档，用户可删除/修改。
import readmeRaw from '../../content/readme.md?raw'

export const DEFAULT_CONTENT = welcomeRaw.trim() + '\n'
export const README_CONTENT = readmeRaw.trim() + '\n'

export const DEFAULT_DOC_TITLE = 'Welcome to LZEditor'