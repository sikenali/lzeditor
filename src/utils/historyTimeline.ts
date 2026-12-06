import type { DocVersion } from '../shared/types'

/** 历史页展示上限：合并时间线只保留最近 MAX_TIMELINE 条。
 * 本地版本记录已在 MAX_VERSIONS=10 截断，git 提交（MAX_GIT_COMMITS=50）合并进来后
 * 仍只展示最近 10 条，避免历史页列出远超 10 根的时间线柱。 */
export const MAX_TIMELINE = 10

/** git 提交信息（来自 electron git:history IPC 的 commits）。 */
export interface GitVersionLike {
  oid: string
  message: string
  author: string
  ts: number
  changes: number
  gitPath?: string
}

/**
 * 合并时间线：本地快照 + git 提交按 `ts` 倒序，只保留最近 MAX_TIMELINE 条。
 *
 * git 项转成 DocVersion（id=oid、source:'git'、isFromGit=true、desc=message、
 * md/html 置空——内容由 HistoryPanel 选中时经 git:show 惰性拉取）。
 * 截断在展示层：历史页只画最近 10 根柱，超出部分不展示（硬截断，无展开入口）。
 */
export function mergeTimeline(local: DocVersion[], git: GitVersionLike[], gitPath?: string): DocVersion[] {
  const gitVersions: DocVersion[] = git.map(g => {
    const t = formatTimeTs(g.ts)
    return {
      id: g.oid,
      source: 'git',
      isFromGit: true,
      gitPath: g.gitPath ?? gitPath,
      desc: g.message,
      changes: g.changes,
      ts: g.ts,
      md: '',
      html: '',
      time: t.time,
      date: t.date,
    }
  })
  return [...local, ...gitVersions].sort((a, b) => b.ts - a.ts).slice(0, MAX_TIMELINE)
}

/** 短哈希：git SHA 取前 6 位；本地纯数字 id 走现有的 parseInt→toString(16)。 */
export function commitShortHash(id: string): string {
  if (/^\d+$/.test(id)) {
    const n = parseInt(id, 10)
    return n.toString(16).slice(-6)
  }
  return id.slice(0, 6)
}

/**
 * 行级 diff 的行数（added + deleted），行级 LCS 近似。
 *
 * 不必 Myers：用于给时间线柱状图定高度，近似即可。
 *
 * 先裁掉公共前缀/后缀——Ctrl+S 保存的改动几乎都是局部的（末次编辑附近），
 * 裁完后 m、n 通常都只剩几行；再用滚动两行 DP 求 LCS，内存 O(min(m,n)) 而非
 * 完整 (m+1)×(n+1) 矩阵（大文档下整矩阵会吃掉几十 MB）。语义与结果完全一致。
 */
export function countLineDiff(prev: string, next: string): number {
  const a = prev === '' ? [] : prev.split('\n')
  const b = next === '' ? [] : next.split('\n')
  let m = a.length, n = b.length
  // 公共前缀
  let start = 0
  while (start < m && start < n && a[start] === b[start]) start++
  // 公共后缀（不与前缀重叠）
  let endA = m, endB = n
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB-- }
  const l = a.slice(start, endA)
  const r = b.slice(start, endB)
  const lm = l.length, ln = r.length
  if (lm === 0) return ln // 只剩插入
  if (ln === 0) return lm // 只剩删除
  // 滚动两行 DP：dp[j] 存上一行、cur[j] 存当前行，只需两行内存。
  const dp = new Array(ln + 1).fill(0)
  const cur = new Array(ln + 1).fill(0)
  for (let i = 1; i <= lm; i++) {
    for (let j = 1; j <= ln; j++) {
      cur[j] = l[i - 1] === r[j - 1] ? dp[j - 1] + 1 : Math.max(dp[j], cur[j - 1])
    }
    for (let j = 0; j <= ln; j++) dp[j] = cur[j]
  }
  const lcs = dp[ln]
  return (lm - lcs) + (ln - lcs)
}

/** epoch ms → { date: 'YYYY-MM-DD', time: 'HH:MM:SS' }。 */
export function formatTimeTs(ts: number): { date: string; time: string } {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
  }
}
