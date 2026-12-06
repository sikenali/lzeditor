# LPK 后端改用 python3 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 LPK 后端从 Node（node.gz 45M + node_modules 23M + lib 2.9M ≈ 71M）改成容器自带的 python3，LPK 从 ~106 MB 降到 ~35 MB，且行为与现 Node 后端完全一致。

**Architecture:** 单一 Python3 后端 `server/src/server.py`（仅标准库 `http.server`/`json`/`os`/`pathlib`/`subprocess`），dev（vite 代理 → 3001）与 LPK（lzcinit exec://3001）共用。`build.sh` 不再下载 node/lib、不再打包 node_modules；`start.sh` 改 `exec python3 src/server.py`。

**Tech Stack:** Python 3.8+ 标准库；Node 侧仅 `tests/*.test.mjs`（node --test）；`lzc/build.sh`（shell）。

**Spec:** `docs/superpowers/specs/2026-12-03-lpk-backend-python-design.md`

## Global Constraints

- Python 版本下限 **3.8**，只用标准库；禁止 3.9+ 专属语法（`dict | dict`、内建泛型 `list[str]` 等）。
- 后端四条路由、前缀双路径、body 上限、持久卷路径、版本来源、错误串与 Node 版逐字一致（见 Spec 行为契约表）。
- LPK 内容不得再含 `node.gz`、`backend/node_modules`、`backend/lib`。
- Electron 桌面端不改（走 IPC，不调该 HTTP 后端）。
- 前端调用侧（`versionApi.ts`/`persistBackup.ts`/`storagePath.ts`）不改。

## Review Focus

1. **python3 在 lzcapp 容器缺失/版本过低** → `start.sh` 必须显式报错并退出非 0，让 lzcinit 健康检查可观测。测试：Task 3 静态断言 `start.sh` 有 `python3` 且带 `command -v` 守卫。
2. **body 超限** → 400 `{ok:false,error:'body too large'}`。测试：Task 1 运行时用例（POST 3MB body 到 `/api/versions`）。
3. **state.json 旧形状 `{keys:{...}}`** → 必须解包返回扁平 keys。测试：Task 1 运行时用例（GET /api/state 返回扁平）。
4. **只读持久卷** → 落盘静默失败不崩溃、仍返回 200。测试：Task 1 静态断言 `_save_json` 含 `except Exception`（运行时只读用例在 root 下不稳定，用静态 pin）。
5. **docId 缺失** → 400 `{ok:false,error:'docId required'}`。测试：Task 1 运行时用例（GET /api/versions 无 docId）。

---

### Task 1: Python 后端 `server/src/server.py` + 行为契约测试

**Files:**
- Create: `server/src/server.py`
- Create: `tests/server-python.test.mjs`
- Modify: `tests/ui-persist-fixes.test.mjs:40-43`（读 `server/src/server.py`，Python 断言）
- Modify: `tests/controls-boundary.test.mjs:16,77-79`（同上）

**Interfaces:**
- Consumes: Spec 行为契约表（四条路由/前缀/上限/持久卷/版本来源）。
- Produces: `server/src/server.py` 可由 `python3` 直接运行，监听 `$PORT`（默认 3001）/`$HOST`，是后续 dev 与 LPK 的入口。

- [ ] **Step 1: 写失败测试 `tests/server-python.test.mjs`**

```js
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(fileURLToPath(new URL('..', import.meta.url)))
const PY = join(ROOT, 'server/src/server.py')

const hasPy = await new Promise((res) => {
  const c = spawn('python3', ['--version'], { stdio: 'ignore' })
  c.on('exit', (code) => res(code === 0)); c.on('error', () => res(false))
})
if (!hasPy) {
  console.log('python3 不可用，跳过后端运行时测试')
} else {
  const port = 20000 + Math.floor(Math.random() * 9000)
  const dataDir = mkdtempSync(join(tmpdir(), 'lz-server-'))
  const proc = spawn('python3', [PY], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let logs = ''
  proc.stdout.on('data', (d) => (logs += d)); proc.stderr.on('data', (d) => (logs += d))
  const base = `http://127.0.0.1:${port}`
  const post = (path, body) => fetch(`${base}${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

  async function waitHealth(timeout = 10000) {
    const start = Date.now()
    while (Date.now() - start < timeout) {
      try { const r = await fetch(`${base}/api/health`); if (r.ok) return await r.json() } catch {}
      await new Promise((r) => setTimeout(r, 200))
    }
    throw new Error('server did not become healthy: ' + logs)
  }

  try {
    // health
    const health = await waitHealth()
    assert.equal(health.status, 'ok')
    assert.ok(typeof health.version === 'string')

    // Review Focus 5: docId 缺失 → 400
    assert.equal((await fetch(`${base}/api/versions`)).status, 400)

    // 前缀/剥前缀等价
    assert.deepEqual((await (await fetch(`${base}/api/versions?docId=d1`)).json()).versions, [])
    assert.deepEqual((await (await fetch(`${base}/versions?docId=d1`)).json()).versions, [])

    // 创建并返回
    let r = await post('/api/versions', { docId: 'd1', md: '# hi', html: '<h1>hi</h1>', changes: 1 })
    assert.equal(r.status, 200)
    const v = (await r.json()).version
    assert.equal(v.docId, 'd1'); assert.equal(v.md, '# hi'); assert.equal(v.changes, 1)
    assert.ok(v.id && v.ts && v.date && v.time)

    // 同内容去重
    await post('/api/versions', { docId: 'd1', md: '# hi', html: '<h1>hi</h1>', changes: 1 })
    assert.equal((await (await fetch(`${base}/api/versions?docId=d1`)).json()).versions.length, 1)

    // 上限 10，最新在前
    for (let i = 0; i < 12; i++) await post('/api/versions', { docId: 'd2', md: `v${i}`, html: '', changes: i })
    const list = (await (await fetch(`${base}/api/versions?docId=d2`)).json()).versions
    assert.equal(list.length, 10); assert.equal(list[0].md, 'v11')

    // Review Focus 3: state 旧形状解包 + 读写
    assert.deepEqual((await (await fetch(`${base}/api/state`)).json()).keys, {})
    r = await post('/api/state', { keys: { 'lzeditor-x': 'a', drop: null } })
    assert.equal(r.status, 200)
    assert.deepEqual((await (await fetch(`${base}/state`)).json()).keys, { 'lzeditor-x': 'a' })
    assert.equal((await post('/api/state', {})).status, 400) // 无 keys

    // storage-path 指向 DATA_DIR
    const sp = (await (await fetch(`${base}/api/storage-path`)).json()).path
    assert.ok(sp.includes('lz-server-'))

    // 404
    assert.equal((await fetch(`${base}/api/nope`)).status, 404)

    // Review Focus 2: body 超限 → 400 body too large
    r = await fetch(`${base}/api/versions`, { method: 'POST', body: 'x'.repeat(3 * 1024 * 1024) })
    assert.equal(r.status, 400)
    assert.match((await r.json()).error, /body too large/)
  } finally {
    proc.kill('SIGKILL')
  }
  console.log('server python runtime ok')
}
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --import tsx --test tests/server-python.test.mjs`
Expected: FAIL —— `python3 server/src/server.py` 不存在，spawn 报错/健康检查超时。

- [ ] **Step 3: 实现 `server/src/server.py`**

只标准库；逐字复刻 Spec 行为契约（四路由 + 前缀双路径 + 上限 + 持久卷 + 版本来源 + 错误串）。要点：`http.server.ThreadingHTTPServer` + `BaseHTTPRequestHandler`（`protocol_version="HTTP/1.0"` 使响应带 `Connection: close`）；`DATA_DIR` = `env.DATA_DIR` → `env.LZEDITOR_DATA_DIR` → `server/data`；`STATE_FILE`/`VERSIONS_FILE` 为 `os.path.join(DATA_DIR, ...)`；`_save_json` 用 `try/except Exception` 静默失败（只读卷）；`loadAppState` 对齐 Node 的 `{keys:{...}}` 解包；health `timestamp` 用 `datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00","Z")`（与 `Date().toISOString()` 同形）；版本来源 `version.json` → `git describe --tags --always`（`subprocess.run(..., timeout=2)`）→ `'unknown'`；`/versions` POST 的 id = `{ts}-{6位随机字母数字}`；`/versions` 同 `md` 去重、保留 `MAX_SAVES=10`、最新在前；body 上限 2MB、`/state` 16MB，超限抛 `body too large` → 400。路由用 `urlparse(path).path` 精确匹配 `('/health','/api/health')` 等元组（不做泛化剥前缀，与 Node 的逐字等值一致）。禁止 3.9+ 语法。

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --import tsx --test tests/server-python.test.mjs`
Expected: PASS —— 打印 `server python runtime ok`。

- [ ] **Step 5: 更新契约测试指向 Python**

`tests/ui-persist-fixes.test.mjs:40-43` 改为读 `server/src/server.py`：
```js
const server = read('server/src/server.py')
assert.match(server, /STATE_FILE = os\.path\.join\(DATA_DIR, 'state\.json'\)/, '后端镜像必须落在持久卷')
assert.match(server, /p in \('\/api\/state', '\/state'\)/, '后端必须提供 state 读写接口')
assert.match(server, /p in \('\/api\/storage-path', '\/storage-path'\)/, '后端必须提供存储路径接口')
assert.match(server, /def _save_json[\s\S]*?except Exception/, '只读卷落盘必须静默失败（Review Focus 4）')
```
`tests/controls-boundary.test.mjs:16,77-79` 改读 `server/src/server.py`：
```js
const healthServer = read('server/src/server.py')
assert.match(healthServer, /import http\.server|from http\.server/, '健康检查必须用零依赖 http')
assert.doesNotMatch(healthServer, /express/, '健康检查不能依赖 express')
assert.match(healthServer, /health/, '必须暴露健康检查端点')
```

- [ ] **Step 6: 运行全部测试**

Run: `npm test`
Expected: PASS（含改后契约 + 新运行时测试；其余测试不受影响）。

- [ ] **Step 7: 提交**

```bash
git add server/src/server.py tests/server-python.test.mjs tests/ui-persist-fixes.test.mjs tests/controls-boundary.test.mjs
git commit -m "feat(server): 后端改用 python3 标准库，行为与 Node 版一致"
```

---

### Task 2: 移除 TS 后端，dev 脚本切换 python3

**Files:**
- Delete: `server/src/index.ts`
- Delete: `server/tsconfig.json`
- Modify: `package.json:9,17`（`dev:server`、`server:start`）
- Modify: `server/package.json`（dev 脚本，去 tsx devDep）

**Interfaces:**
- Consumes: Task 1 的 `server/src/server.py`。
- Produces: `npm run dev:server` 与 `npm run server:start` 用 python3 起后端，绑定 3001，vite 代理链路可用。

- [ ] **Step 1: 修改 `package.json` 脚本**

`"dev:server": "python3 server/src/server.py"`，`"server:start": "python3 server/src/server.py"`。`electron:dev` 复用 `dev:server`，无需改。

- [ ] **Step 2: 精简 `server/package.json`**

只留 `{ "name": "lzeditor-server", "scripts": { "dev": "python3 src/server.py" } }`；删 `"type":"module"` 与 `tsx` devDependency。

- [ ] **Step 3: 删除 `server/src/index.ts` 与 `server/tsconfig.json`**

- [ ] **Step 4: 验证 dev 链路**

Run: `(python3 server/src/server.py &) ; sleep 1; curl -s http://127.0.0.1:3001/api/health`
Expected: JSON 含 `"status":"ok"`，且 `version` 非 `'unknown'`（dev 有 git）。再 `kill %1`。

- [ ] **Step 5: 运行全部测试**

Run: `npm test && npm run typecheck`
Expected: PASS（typecheck 不再编译 server/src，无 TS 残留引用）。

- [ ] **Step 6: 提交**

```bash
git add package.json server/package.json server/src/index.ts server/tsconfig.json
git commit -m "refactor(server): 删除 TS 后端，dev 脚本改用 python3"
```

---

### Task 3: `build.sh` / `start.sh` 切 python3，LPK 去 node 运行时

**Files:**
- Modify: `lzc/build.sh:47-156`（后端构建段）、`lzc/build.sh:186-235`（start.sh 生成段）
- Modify: `lzc/lzc-manifest.yml:16`（`start_period`，可选）
- Modify: `lzc/_runtime_cache` 清理（可选）

**Interfaces:**
- Consumes: Task 1 的 `server/src/server.py`。
- Produces: `_lpk_content/backend/` 只含 `src/server.py` + `version.json`（+`data/`），无 `node.gz`/`node_modules`/`lib`；`scripts/start.sh` 用 python3 启动。

- [ ] **Step 1: 改后端构建段**

把 `build.sh` 的"复制 server/src + package.json"改为拷 `server/src/server.py` 进 `_lpk_content/backend/src/`（保留 src 目录，与 `start.sh` 相对路径一致）；**删除** node 运行时下载/校验段（`NODE_VERSION`..`fetch_verify` node 分支）、lib apk 解包段、node_modules 闭包段（`BACKEND_NM`/`DEPS_LIST`/`.bin` 软链）、`node.gz`/`node.gz.sha256` 生成段。保留 `backend/data` 拷贝与 `backend/version.json` 写入。

- [ ] **Step 2: 改 `start.sh` 生成段**

```sh
#!/bin/sh
set -e
mkdir -p /lzcapp/var/data
cd /lzcapp/pkg/content/backend
# Review Focus 1: 容器必须自带 python3（lzcapp:3.20.3 无 node，仅 python3+wget+sh）
if ! command -v python3 >/dev/null 2>&1; then
  echo "ERROR: python3 不在容器里，无法启动后端" >&2
  exit 1
fi
PY_MAJOR="$(python3 -c 'import sys; print(sys.version_info[0])' 2>/dev/null)"
[ "$PY_MAJOR" = "3" ] || { echo "ERROR: 需要 python3" >&2; exit 1; }
export DATA_DIR=/lzcapp/var/data
PORT="${PORT:-3001}"
export PORT
exec python3 src/server.py
```

- [ ] **Step 3: 降低 `start_period`（可选）**

`lzc-manifest.yml` 的 `health_check.start_period` 60s → `20s`（首启不再解压 127MB node，20s 安全）。保守可不动。

- [ ] **Step 4: 静态断言 start.sh 有 python3 守卫**

新增或复用契约：确认生成的 start.sh 含 `command -v python3` 与 `exec python3 src/server.py`（Review Focus 1）。可在 `tests/server-python.test.mjs` 追加两行 `assert.match(read('lzc/build.sh'), /exec python3 src\/server\.py/)`。

- [ ] **Step 5: 本地出包验证**

Run: `bash lzc/build.sh`
Expected: `_lpk_content/backend` 无 `node.gz`/`node_modules`/`lib`；`backend/src/server.py` 与 `version.json` 存在；`scripts/start.sh` 为 python3 版。有 lzc-cli 则 `bash lzc/package.sh`，LPK 体积 ≈ 35 MB（对照 v0.9.2 的 106 MB）。

- [ ] **Step 6: 运行全部测试 + 提交**

Run: `npm test`
Expected: PASS。

```bash
git add lzc/build.sh lzc/lzc-manifest.yml
git commit -m "build(lpk): 后端改 python3，去掉 node.gz/node_modules/lib (~71MB)"
```

---

## 验证（全量）

- `python3 -m py_compile server/src/server.py` 无错误。
- `npm run typecheck && npm test` 全绿。
- `python3 server/src/server.py` 起后逐条 curl：`/health`、`/versions` GET/POST、`/state` GET/POST、`/storage-path`、404、前缀双路径。
- `bash lzc/build.sh` 后确认包内无 node 产物；`package.sh`（若 lzc-cli 在）LPK ~35 MB。
