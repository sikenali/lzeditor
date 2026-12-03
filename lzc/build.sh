#!/bin/sh
set -e

# 脚本所在目录（lzc/）
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# 项目根目录
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# 版本号：优先使用 LPK_VERSION 环境变量（自动剥离 v 前缀），其次从 git tag 提取，最后回退 0.1.0
LPK_TAG="${LPK_VERSION:-}"
LPK_TAG="${LPK_TAG#v}"
VERSION="${LPK_TAG:-$(cd "$PROJECT_ROOT" && git describe --tags --abbrev=0 2>/dev/null | sed 's/^v//' || true)}"
VERSION="${VERSION:-0.1.0}"
echo "Building version: $VERSION"

# 动态写入 package.yml
cat > "$SCRIPT_DIR/package.yml" <<PKGEOF
package: cloud.lazycat.app.lzeditor
version: ${VERSION}
name: 懒猫编辑器
description: 轻文档markdown编辑器，AI 辅助写作
author: sikenali
license: MIT
homepage: https://github.com/sikenali/lzeditor
min_os_version: 1.5.0
unsupported_platforms:
  - ios
locales:
  zh-CN:
    name: 懒猫编辑器
    description: 轻文档markdown编辑器，AI 辅助写作
  en:
    name: LZEditor
    description: Lightweight markdown document editor with AI assistance
permissions:
  required:
    - net.internet
    - net.local
PKGEOF

# 清理旧产物
rm -rf "$SCRIPT_DIR/_lpk_content"
mkdir -p "$SCRIPT_DIR/_lpk_content/backend"
mkdir -p "$SCRIPT_DIR/_lpk_content/frontend"
mkdir -p "$SCRIPT_DIR/_lpk_content/scripts"

# ========== 构建后端 ==========
echo "Building backend..."

# 后端是 Python 3 标准库零依赖服务（server/src/server.py）。lzcapp 容器
# （Alpine/musl 系）自带 python3，只有 python3+wget+sh，无 node/npm/npx，
# 且 apk 源不可达，所以 python3 是唯一可行的运行时 —— 不再打包 node 二进制、
# node_modules 或 libstdc++/libgcc_s，包体因此去掉约 71MB。
mkdir -p "$SCRIPT_DIR/_lpk_content/backend/src"
cp "$PROJECT_ROOT/server/src/server.py" "$SCRIPT_DIR/_lpk_content/backend/src/server.py"

# 数据目录（keys.json：API key 元信息，明文只在浏览器）
mkdir -p "$SCRIPT_DIR/_lpk_content/backend/data"
cp -a "$PROJECT_ROOT/server/data/." "$SCRIPT_DIR/_lpk_content/backend/data/" 2>/dev/null || true

# 版本号给后端健康检查读：/api/health 返回 version，首启就能确认部署的是哪一版。
# LPK 里没有 git 仓库，git describe 永远拿不到值。
echo "{\"version\":\"${VERSION}\"}" > "$SCRIPT_DIR/_lpk_content/backend/version.json"

# ========== 构建前端 ==========
echo "Building frontend..."
# 前端版本号单一来源：每次构建用解析后的 VERSION 重写 shared/version.ts，
# 使 About/Welcome/LeftNav 显示的版本与 LPK 版本（LPK_VERSION 或 git tag）同步。
cat > "$PROJECT_ROOT/src/shared/version.ts" <<VERTS
// 由 lzc/build.sh 在每次构建时按解析后的 VERSION 重写（与 package.json / git tag 同步）。
// 前端打包时读不到 package.json，故由构建注入；不要手动改这个文件。
export const APP_VERSION = '${VERSION}'
VERTS
rm -rf "$PROJECT_ROOT/dist"
(cd "$PROJECT_ROOT" && npm run build)
if [ ! -f "$PROJECT_ROOT/dist/index.html" ]; then
  echo "ERROR: frontend build failed, dist/index.html missing"
  exit 1
fi
cp -a "$PROJECT_ROOT/dist/." "$SCRIPT_DIR/_lpk_content/frontend/"

# 许可证声明随包分发。Apache-2.0 §4 和 BSD-3-Clause 要求声明跟着分发走，
# 而前端产物是 minified bundle，构建产物里带不出这些文本。
# 放 frontend 下顺带让它们在 /licenses/ 路径可直接访问。
mkdir -p "$SCRIPT_DIR/_lpk_content/frontend/licenses"
for f in THIRD_PARTY_NOTICES.md THIRD_PARTY_LICENSES.txt LICENSE; do
  [ -f "$PROJECT_ROOT/$f" ] && cp "$PROJECT_ROOT/$f" "$SCRIPT_DIR/_lpk_content/frontend/licenses/"
done

# 写入版本文件，供前端 "关于" 页面动态读取
echo "{\"version\":\"${VERSION}\"}" > "$SCRIPT_DIR/_lpk_content/frontend/version.json"

# ========== 创建启动脚本 ==========
cat > "$SCRIPT_DIR/_lpk_content/scripts/start.sh" << 'STARTSCRIPT'
#!/bin/sh
set -e

# 持久化数据目录（keys.json：API key 元信息，明文只在浏览器）。
# /lzcapp/pkg 在 compose 里是只读挂载，所以绝不能往包内 data/ 打软链（会 EROFS）。
mkdir -p /lzcapp/var/data

cd /lzcapp/pkg/content/backend

# lzcinit 通过 exec://3001 直接 exec 本脚本作为 API 进程，前台常驻，
# stdout/stderr 由 lzcinit 采集为容器日志。容器里没有 node/npm/npx，
# 只有 python3（lzcapp:3.20.3 Alpine/musl 系），后端因此用 Python 3 标准库实现。
# python3 缺失/版本过低要显式报错并退出非 0，让 lzcinit 健康检查可观测。
if ! command -v python3 >/dev/null 2>&1; then
  echo "ERROR: python3 不在容器里，无法启动后端" >&2
  exit 1
fi
PY_VER="$(python3 -c 'import sys; print("%d.%d" % (sys.version_info[0], sys.version_info[1]))' 2>/dev/null)"
PY_MAJOR="${PY_VER%%.*}"
PY_MINOR="${PY_VER#*.}"
if [ "$PY_MAJOR" != "3" ] || [ "${PY_MINOR:-0}" -lt 8 ]; then
  echo "ERROR: 需要 python3 >= 3.8（找到 ${PY_VER:-?}）" >&2
  exit 1
fi

# lzcinit 自带 healthcheck + start_period，这里无需再等就绪。
export DATA_DIR=/lzcapp/var/data
PORT="${PORT:-3001}"
export PORT
exec python3 src/server.py
STARTSCRIPT
chmod +x "$SCRIPT_DIR/_lpk_content/scripts/start.sh"

echo "Build complete: version=$VERSION"
