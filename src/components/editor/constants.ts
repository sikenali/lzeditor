import welcomeRaw from '../../content/welcome.md?raw'
// 文档库默认 readme 取 src/content/readme.md：仓库 README.md 的快照拷贝，
// lzc/build.sh 每次打包时自动刷新（cp README.md src/content/readme.md）。
// 发布包不引用 git 仓库的活 README —— 发布后仓库文档更新不会随包生效，
// 内容更新 = 改仓库 README.md 后重新打包。
import readmeRaw from '../../content/readme.md?raw'

export const DEFAULT_CONTENT = welcomeRaw.trim() + '\n'
export const README_CONTENT = readmeRaw.trim() + '\n'

export const DEFAULT_DOC_TITLE = 'Welcome to LZEditor'