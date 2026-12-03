#!/usr/bin/env python3
# LZEditor 后端健康/版本服务 —— 零依赖，Python 3.8+ 标准库。
#
# 行为契约见 docs/superpowers/specs/2026-12-03-lpk-backend-python-design.md。
# 与旧 Node 版（server/src/index.ts，已删除）逐字一致：
#   GET  /health | /api/health              -> {status:'ok', timestamp, version}
#   GET  /versions?docId= | /api/versions?docId=  -> {ok, versions:[...]}（最近 10 条）
#   POST /versions | /api/versions           -> {ok, version}（body {docId,md,html,changes}）
#   GET  /state | /api/state                 -> {ok, keys}
#   POST /state | /api/state                 -> {ok}（body {keys}）
#   GET  /storage-path | /api/storage-path   -> {ok, path}
#   其余                                     -> 404 {error:'not found'}
#
# 每条路由同时接受带 /api 前缀与剥前缀两种路径：dev 走 vite proxy 保留前缀，
# LPK 里 lzcinit 转发时会剥掉前缀。

import http.server
import json
import os
import random
import string
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse

PORT = int(os.environ.get("PORT", "3001"))
HOST = os.environ.get("HOST", "127.0.0.1")
MAX_SAVES = 10


def _data_dir():
    env = os.environ.get("DATA_DIR") or os.environ.get("LZEDITOR_DATA_DIR")
    if env:
        return env
    # dev 默认退回 server/data（与 Node 版 server/src/index.ts 的 ../data 一致）
    return str(Path(__file__).resolve().parent.parent / "data")


DATA_DIR = _data_dir()
VERSIONS_FILE = os.path.join(DATA_DIR, 'versions.json')
STATE_FILE = os.path.join(DATA_DIR, 'state.json')


def _load_json(path, default):
    try:
        with open(path, "r", encoding="utf-8") as f:
            v = json.load(f)
        return v if isinstance(v, dict) else default
    except Exception:
        return default


def _save_json(path, obj):
    # 落盘为尽力而为：只读持久卷时静默失败，仅内存保留（Review Focus 4）
    try:
        os.makedirs(DATA_DIR, exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(obj, f)
    except Exception:
        pass


def _load_state():
    # 对齐 Node loadAppState：state.json 为 {keys:{...}} 时解包，否则整体
    parsed = _load_json(STATE_FILE, {})
    keys = parsed.get("keys")
    if isinstance(keys, dict):
        return keys
    return parsed if isinstance(parsed, dict) else {}


app_state = _load_state()
store = _load_json(VERSIONS_FILE, {})


def _persist_state():
    _save_json(STATE_FILE, {"keys": app_state, "updatedAt": _now_ms()})


def _persist():
    _save_json(VERSIONS_FILE, store)


def _now_ms():
    return int(datetime.now().timestamp() * 1000)


def _iso_now():
    # 与 JS Date().toISOString() 同形：UTC、毫秒、Z 结尾
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _version_from_package():
    try:
        p = Path(__file__).resolve().parent.parent / "version.json"
        return json.loads(p.read_text(encoding="utf-8")).get("version", "")
    except Exception:
        return ""


def _version_from_git():
    try:
        out = subprocess.run(
            ["git", "describe", "--tags", "--always"],
            capture_output=True, text=True, timeout=2,
        )
        return out.stdout.strip()
    except Exception:
        return ""


VERSION = _version_from_package() or _version_from_git() or "unknown"


def _to_num(v):
    # 对齐 Node 的 Number(x)||0：非法值归 0
    try:
        return int(v)
    except (TypeError, ValueError):
        return 0


def _record_version(doc_id, data):
    ts = _now_ms()
    d = datetime.fromtimestamp(ts / 1000.0)
    version = {
        "id": "%d-%s" % (
            ts,
            "".join(random.choice(string.ascii_lowercase + string.digits) for _ in range(6)),
        ),
        "docId": doc_id,
        "md": data.get("md", ""),
        "html": data.get("html", ""),
        "changes": _to_num(data.get("changes")),
        "ts": ts,
        "date": d.strftime("%Y-%m-%d"),
        "time": d.strftime("%H:%M:%S"),
        "desc": "ctrl+s 保存",
        "source": "local",
    }
    lst = store.get(doc_id, [])
    # 去重：同内容连续保存不重复落库
    if lst and lst[0].get("md") == version["md"]:
        return lst[0]
    store[doc_id] = [version] + lst[: MAX_SAVES - 1]
    _persist()
    return version


def _list_versions(doc_id):
    return (store.get(doc_id, []) or [])[:MAX_SAVES]


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, *args):
        pass  # 静默，避免污染 lzcinit 日志

    def _send_json(self, status, body):
        payload = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(payload)

    def _read_body(self, limit):
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length > limit:
            raise ValueError("body too large")
        return self.rfile.read(length)

    def _read_json_body(self, limit):
        # 返回 (body, err)：body 为解析后的值；err 为 (status, payload) 错误元组。
        # 对齐 Node readBody：body 过大 → 'body too large'；坏 JSON → 'bad json'。
        try:
            raw = self._read_body(limit)
        except ValueError as e:
            return None, (400, {"ok": False, "error": str(e)})
        try:
            return json.loads(raw or b"{}"), None
        except ValueError:
            return None, (400, {"ok": False, "error": "bad json"})

    def _handle(self, method):
        parsed = urlparse(self.path)
        p = parsed.path
        qs = parse_qs(parsed.query)
        doc_id = (qs.get("docId") or [""])[0]

        if method == "GET" and p in ('/health', '/api/health'):
            return self._send_json(200, {"status": "ok", "timestamp": _iso_now(), "version": VERSION})

        if p in ('/api/versions', '/versions'):
            if method == "GET":
                if not doc_id:
                    return self._send_json(400, {"ok": False, "error": "docId required"})
                return self._send_json(200, {"ok": True, "versions": _list_versions(doc_id)})
            if method == "POST":
                body, err = self._read_json_body(2 * 1024 * 1024)
                if err:
                    return self._send_json(err[0], err[1])
                if not isinstance(body, dict):
                    return self._send_json(400, {"ok": False, "error": "docId required"})
                doc_id = str(body.get("docId", ""))
                if not doc_id:
                    return self._send_json(400, {"ok": False, "error": "docId required"})
                return self._send_json(200, {"ok": True, "version": _record_version(doc_id, body)})

        if p in ('/api/state', '/state'):
            if method == "GET":
                return self._send_json(200, {"ok": True, "keys": app_state})
            if method == "POST":
                body, err = self._read_json_body(16 * 1024 * 1024)
                if err:
                    return self._send_json(err[0], err[1])
                if not isinstance(body, dict):
                    return self._send_json(400, {"ok": False, "error": "keys required"})
                keys = body.get("keys")
                if not isinstance(keys, dict):
                    return self._send_json(400, {"ok": False, "error": "keys required"})
                for k, v in keys.items():
                    if v is None:
                        app_state.pop(k, None)
                    elif isinstance(v, str):
                        app_state[k] = v
                _persist_state()
                return self._send_json(200, {"ok": True})

        if method == "GET" and p in ('/api/storage-path', '/storage-path'):
            return self._send_json(200, {"ok": True, "path": DATA_DIR})

        self._send_json(404, {"error": "not found"})

    def do_GET(self):
        self._handle("GET")

    def do_POST(self):
        self._handle("POST")

    def __getattr__(self, name):
        # 未实现的 HTTP 方法（PUT/DELETE/PATCH/HEAD/OPTIONS...）落到 404 JSON，
        # 对齐契约「其余 → 404 {error:'not found'}」，而非基类默认 501 HTML。
        if name.startswith("do_"):
            return lambda: self._handle(self.command)
        raise AttributeError(name)


if __name__ == "__main__":
    # 单线程 HTTPServer：与旧 Node 后端的请求模型一致（一次一个），
    # 避免多线程下 store/app_state 读改写竞态丢条目。
    server = http.server.HTTPServer((HOST, PORT), Handler)
    print("lzeditor health/version server running on http://%s:%d" % (HOST, PORT), flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
