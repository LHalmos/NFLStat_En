"""NFL Stat - local web app. Start: python app.py  (http://127.0.0.1:8766)"""
from __future__ import annotations

import argparse
import json
import math
import mimetypes
import socket
import threading
import webbrowser
from functools import lru_cache

from flask import Flask, Response, request, send_from_directory

import nfl_data as nfl

# On Windows the registry can give the wrong type for these
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/css", ".css")

app = Flask(__name__, static_folder="static")


def clean(o):
    if isinstance(o, dict):
        return {str(k): clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean(v) for v in o]
    if isinstance(o, float) and not math.isfinite(o):
        return None
    return o


def reply(obj, code=200):
    return Response(obj if isinstance(obj, str) else json.dumps(clean(obj), ensure_ascii=False, default=float),
                    code, mimetype="application/json")


@lru_cache(maxsize=64)
def _stats(_stamp, *args) -> str:
    return json.dumps(clean(nfl.compute(*args)), ensure_ascii=False, default=float)


def pick(name, allowed, default):
    v = request.args.get(name, default)
    return v if v in allowed else default


def season_arg() -> int:
    ss = nfl.seasons()
    s = request.args.get("season", ss[0], type=int)
    return s if s in ss else ss[0]


@app.errorhandler(nfl.DataError)
def data_error(e):
    return reply({"error": str(e)}, 503)


@app.get("/")
def index():
    return send_from_directory("static", "index.html")


@app.get("/api/meta")
def meta():
    return reply({"seasons": nfl.seasons()})


@app.get("/api/stats")
def stats():
    s = season_arg()
    nfl.games()
    nfl.pbp(s)  # downloads/updates if needed
    return reply(_stats(nfl.data_time(s), s, pick("type", {"REG", "POST", "ALL"}, "REG"),
                        request.args.get("w1", 1, type=int), request.args.get("w2", 22, type=int),
                        pick("loc", {"all", "home", "away"}, "all"), request.args.get("garbage") == "1",
                        pick("scramble", {"pass", "run"}, "pass")))


@app.post("/api/refresh")
def refresh():
    nfl.refresh(season_arg())
    _stats.cache_clear()
    return reply({"ok": True})


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1", help="0.0.0.0 = also reachable from the local network")
    ap.add_argument("--port", type=int, default=8766)
    ap.add_argument("--no-browser", action="store_true")
    a = ap.parse_args()
    with socket.socket() as s:
        s.settimeout(1)
        busy = s.connect_ex(("127.0.0.1", a.port)) == 0
    if busy:
        print(f"Something is already running on port {a.port}, probably this app: http://127.0.0.1:{a.port}")
        print("If it is not, start on another port, for example: --port 9000")
        if not a.no_browser:
            webbrowser.open(f"http://127.0.0.1:{a.port}")
        raise SystemExit
    if not a.no_browser:
        threading.Timer(1.2, webbrowser.open, [f"http://127.0.0.1:{a.port}"]).start()
    print(f"NFL Stat: http://127.0.0.1:{a.port}  (stop: Ctrl+C)")
    app.run(a.host, a.port, threaded=True)
