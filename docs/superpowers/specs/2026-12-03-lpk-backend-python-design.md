# LPK 后端改用 python3：缩小安装包设计

日期：2026-12-03
状态：待确认
作者：jingle

## Intent / 为什么

LPK 安装包 106 MB，其中约 71 MB 是 Node.js 运行时链：`node.gz`（45M，127MB 二进制压成 45M）+ `backend/node_modules`（23M，tsx/esbuild）+ `backend/lib`（2.9M，libstdc++/libgcc_s）。

这些全是为了在 lzcapp 容器里跑一个**零依赖的 Node HTTP 服务**（`server/src/index.ts`，约 250 行，只用 `node:http`/`fs`/`json`）。但目标容器 `lzcapp:3.20.3`（Alpine/musl）里**没有 node/npm/npx，却自带 python3**（build.sh 注释确认：容器只有 `python3 + wget + sh`），且无公网、apk 源不可达。

把后端改用容器自带的 python3，即可一次性丢掉上述 71 MB，LPK 从 ~106 MB 降到 ~35 MB（只剩前端 37M）。

## Goals

- LPK 后端在 lzcapp 容器里用 python3 运行，**行为与现 Node 后端完全一致**（四条路由、前缀兼容、body 上限、持久卷落盘）。
- LPK 包体去掉 `node.gz`、`backend/node_modules`、`backend/lib`，内容只留 `backend/src/server.py` + `backend/version.json` + `backend/package.json`（可选）+ 前端。
- `build.sh` / `start.sh` 改为打包、启动 Python 后端；不再下载 node 运行时与 libstdc++/libgcc_s。

## Non-goals

- 不动前端（字体子集化是后续优化 ②，本次不做）。
- 不改 Electron 桌面端：`electron/main.ts:374-377` 已明确 Electron 的 Ctrl+S 历史走 IPC，**从不调用该 HTTP 后端**；Electron 发布包不受影响。
- 不改 LPK 对外 API / 前端调用侧（`versionApi.ts`、`persistBackup.ts`、`storagePath.ts` 均无需改动）。

## Anti-goals（哪怕技术上可行也不算成功）

- 后端行为漂移：任一 route 的路径匹配、body 上限、持久卷路径、版本来源与现 Node 实现不一致。
- `npm run dev` / `electron:dev` 在无 python3 的机器上挂掉而未在文档中说明。
- 保留两套后端（TS + Python）导致后续维护双份、悄然漂移。

## 约束

- 容器里的 python3 版本未知（本地无 docker，无法起 lzcapp 容器验证）。**只能使用 Python 3.8+ 标准库**（`http.server`/`BaseHTTPRequestHandler`/`json`/`os`/`pathlib`/`subprocess`），不引入任何第三方依赖，不用 3.9+ 专属语法（如 `dict | dict`、`list[str]` 内建泛型），避免版本不兼容。
- 本机 python3 = 3.13.5（开发用，满足约束）。
- Alpine 的 python3 包包含完整标准库（`http.server`/`socketserver` 在内），非裁剪构建。
- `start.sh` 需对 python3 缺失/版本过低给出明确报错并退出非 0，让 lzcinit 健康检查可观测。

## 现状（改动前）

后端 `server/src/index.ts` 被两处消费：
1. **浏览器 dev**：`npm run dev:server` = `tsx watch server/src/index.ts`，vite 代理 `/api` → `http://127.0.0.1:3001`（vite.config.ts:35-45）。
2. **LPK**：`lzc-manifest.yml` 的 `/api/=exec://3001,.../start.sh`，`start.sh` 用包内 node 跑 `tsx src/index.ts`。

`server/src/index.ts` 提供（同一函数同时接受带 `/api` 前缀与剥前缀两种路径，dev 走 vite proxy 保留前缀、LPK 里 lzcinit 剥前缀）：

| 路由 | 方法 | 行为 |
|---|---|---|
| `/health` 或 `/api/health` | GET | `{status:'ok',timestamp,version}`，version 来自 `backend/version.json`，无则 git describe，再退 `'unknown'` |
| `/versions` 或 `/api/versions` | GET | `?docId=` 必填，返回最近 10 条（`{ok:true,versions}`） |
| 同上 | POST | body `{docId,md,html,changes}`，记录到 store 并落盘 `DATA_DIR/versions.json`，返回 `{ok:true,version}` |
| `/state` 或 `/api/state` | GET | `{ok:true,keys:appState}` |
| 同上 | POST | body `{keys}`，合并写 `DATA_DIR/state.json` |
| `/storage-path` 或 `/api/storage-path` | GET | `{ok:true,path:DATA_DIR}` |
| 其余 | - | `404 {error:'not found'}` |

关键实现细节（必须保持）：
- `DATA_DIR` = `env.DATA_DIR` → `env.LZEDITOR_DATA_DIR` → `server/data`（相对 src 的 `../data`）。LPK 由 manifest 注入 `DATA_DIR=/lzcapp/var/data`（持久卷、可写）。
- body 上限：默认 2MB，`/state` POST 放宽到 16MB；超限拒绝（Node 里 destroy + reject → 400）。
- 每文档保留最近 `MAX_SAVES=10` 条；同内容连续保存去重（`last.md === md` 则返回 last 不重复落库）。
- `state.json` / `versions.json` 落盘为**尽力而为**：只读目录时静默失败，仅内存保留。
- 响应头 `Content-Type: application/json; charset=utf-8`、`Connection: close`。
- `recordVersion` 的 id = `${ts}-${Math.random().toString(36).slice(2,8)}`；date/time 用服务器本地时区 `YYYY-MM-DD` / `HH:mm:ss`。
- `versionFromPackage` 读 `../version.json`（相对 backend 目录）；`versionFromGit` 用 `git describe --tags --always`（LPK 里必失败，退回）。

`build.sh` 相关逻辑（改动点）：
- 后端复制：`cp -a server/src → _lpk_content/backend/`，`cp server/package.json`。
- node 运行时：下载 node-24.22.0-musl.tar.xz，gzip 成 `node.gz`（45M），带 `node.gz.sha256`。
- lib：从 Alpine apk 解出 `libstdc++.so.6` / `libgcc_s.so.1` 进 `backend/lib/`。
- `node_modules`：递归解析 tsx/esbuild/@esbuild/linux-x64 闭包进 `backend/node_modules`（23M）。
- `start.sh`：首启 `gzip -dc node.gz > 持久卷`，校验 sha256，`exec $NODE_BIN node_modules/tsx/dist/cli.mjs src/index.ts`，`LD_LIBRARY_PATH=$PWD/lib`。
- `lzc-manifest.yml`：`health_check.start_period: 60s`（给 node 解压 + tsx 冷启动留余量）。

## 方案（Approaches）

### A. 单一 Python 后端（推荐）

`server/src/index.ts` → `server/src/server.py`，**dev 与 LPK 共用这一份**。

- dev：`package.json` `dev:server` / `server:start` → `python3 server/src/server.py`；`server/package.json` dev → 同。vite 代理不变。
- LPK：`build.sh` 拷贝 `server/src/server.py`（+ `server/package.json` 保留），**删除** node 下载、lib 解包、node_modules 闭包三段逻辑；`start.sh` → `exec python3 src/server.py`。
- 测试：`tests/controls-boundary.test.mjs`、`tests/ui-persist-fixes.test.mjs` 改为读 `server/src/server.py` 并断言 Python 等价契约（`import http.server`、无 express、`health`、`STATE_FILE = os.path.join(...)`、`/api/state`、`/api/storage-path`）。
- `server/package.json` / `server/tsconfig.json`：tsconfig 不再需要（无 TS 文件），可删除 tsconfig；package.json 保留作标记或一并精简。
- `server/core` 防垃圾测试（build-artifacts-removed）不受影响。

**取舍**：实现唯一、零漂移、最贴合"重写后端"；但 `npm run dev` 从此要求本机有 python3（本机 3.13.5 满足；Windows 开发机若走 `npm run dev` 需装 python3，Electron 发布不受影响）。

### B. 仅 LPK 用 Python，dev 保留 TS（备选）

保留 `server/src/index.ts` 供 dev，新增 `server/src/server.py` 仅 LPK 用；`build.sh`/`start.sh` 走 Python，dev 脚本与测试不动。

**取舍**：改动最小、dev 无 python3 要求；但**两套后端并存**，后续容易漂移，且用户改一处忘了另一处 → 与 Anti-goals 冲突。

### 推荐：A

## 受影响的文件

| 文件 | 改动 |
|---|---|
| `server/src/index.ts` | 删除；由 `server/src/server.py` 取代 |
| `server/src/server.py` | 新增：Python3 标准库实现，行为与上表一致 |
| `server/package.json` | dev 脚本指向 python3；或精简 |
| `server/tsconfig.json` | 删除（无 TS 源） |
| `package.json`（根） | `dev:server`、`server:start` → `python3 server/src/server.py` |
| `lzc/build.sh` | 拷 `server.py`；删 node 下载/lib/闭包三段；`start.sh` 改 `exec python3 src/server.py` |
| `lzc/lzc-manifest.yml` | `start_period` 60s → 降低（首启不再解压 127MB，可选优化） |
| `tests/controls-boundary.test.mjs` | 读 `server/src/server.py`，断言 Python 契约 |
| `tests/ui-persist-fixes.test.mjs` | 同上 |
| `lzc/_runtime_cache` / `_lpk_content` | 不再需要 node 产物（可清缓存） |

## 验证计划

1. `npm run typecheck`、`npm test` 全绿（含改后的两个契约测试）。
2. 本地起 Python 后端，逐条 curl 验证：`/health`、`/versions` GET/POST（含去重、上限 10、docId 必填 400）、`/state` GET/POST（含 16MB 上限）、`/storage-path`、404、前缀/剥前缀双路径。
3. `python3 server/src/server.py` 绑定 3001 时 vite 代理链路可用。
4. `bash lzc/build.sh` 成功，确认 `_lpk_content` 不再含 node.gz/node_modules/lib，`start.sh` 为 python3 版；本地若有 lzc-cli 则 `package.sh` 出包并检查体积（目标 ~35 MB）。
5. 语法检查：`python3 -m py_compile server/src/server.py`；用 `python3 -c "import ast; ast.parse(...)"` 确保无 3.9+ 语法（可选用 `ast` feature_version=8 校验）。

## 留给实现者的决定

- `start_period` 是否下调、下调到多少（首启不再解压，60s → 20s 安全；保守可先不动）。
- `server/package.json` 保留还是精简（无实际运行时用途）。
- 版本兼容下限：定为 Python 3.8（约束里已定，实现时若发现某标准库 API 在 3.8 缺失需回退写法）。
