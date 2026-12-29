"""Build a single standalone HTML file (works without Python or internet).

    python export_html.py                    -> NFL-Stat-EN.html with the last two seasons
    python export_html.py 2026 2025 2024     -> with the given seasons
"""
from __future__ import annotations

import base64
import gzip
import json
import re
import sys
from pathlib import Path

import nfl_data as nfl
from app import clean

HERE = Path(__file__).resolve().parent
OUT = HERE / "NFL-Stat-EN.html"
# The other fields (n, y, e, s, fd, x) are run + pass, the browser calculates them
KEEP = ["p", "r", "py", "ry", "pe", "re", "ps", "rs", "pfd", "rfd", "td", "px", "rx"]
WK_BASE = ("wk", "date", "opp", "home", "neutral", "pf", "pa", "res", "pn", "py")


def pack(o) -> str:
    raw = json.dumps(clean(o), ensure_ascii=False, separators=(",", ":"), default=num).encode()
    return base64.b64encode(gzip.compress(raw, 9, mtime=0)).decode()


def num(x):
    x = float(x)
    return int(x) if x.is_integer() else x


def slim(o):
    """Shorten whole numbers and turn run/pass aggregates into arrays."""
    if isinstance(o, dict):
        if set(o) == set(nfl.AGG):
            v = [num(o[k]) for k in KEEP]
            while len(v) > 3 and v[-1] == 0:  # arrays of length 2 are penalties
                v.pop()
            return v
        return {k: slim(v) for k, v in o.items()}
    if isinstance(o, list):
        return [slim(v) for v in o]
    return num(o) if isinstance(o, float) and o == o else o


def delta(a: dict, b: dict) -> dict:
    """Only what differs in b compared with a; "~" = key missing from b."""
    d = {k: "~" for k in a if k not in b}
    for k, v in b.items():
        if k in a and isinstance(v, dict) and isinstance(a[k], dict):
            x = delta(a[k], v)
            if x:
                d[k] = x
        elif k not in a or a[k] != v:
            d[k] = v
    return d


def season_chunks(y: int) -> dict:
    d = nfl.pbp(y)
    weeks = sorted(int(w) for w in d.week.unique())
    reg = int(d[d.season_type == "REG"].week.max())
    base = {"reg": reg, "atoms": {}, "teams": nfl.teams(), "next": nfl.compute(y, "ALL", 1, 0)["next"], "cols": {}}
    units = {(g, s): {} for g in (0, 1) for s in ("pass", "run")}
    for w in weeks:
        base["atoms"][w] = {}
        for u in units.values():
            u[w] = {}
        for loc in ("home", "away"):
            for (g, s), u in units.items():
                st = nfl.compute(y, "ALL", w, w, loc, bool(g), s)["stats"]
                st.pop("LG", None)
                u[w][loc] = {t: slim({"off": v.get("off"), "def": v.get("def"),
                                      "wk": {k: x for k, x in v["weeks"][0].items() if k not in WK_BASE}})
                             for t, v in st.items()}
            b = {t: slim({k: v for k, v in x.items() if k not in ("off", "def", "sos", "players", "weeks")})
                 for t, x in st.items()}
            for t, x in st.items():
                b[t]["weeks"] = [{k: r[k] for k in WK_BASE} for r in x["weeks"]]
                b[t]["players"] = {}
            for kind, t in nfl._player_rows(d[d.week == w], loc).items():
                cols = [c for c in t.columns if c not in ("team", "id", "name")]
                base["cols"][kind] = cols
                for r in t.round(3).to_dict("records"):
                    if r["team"] in b:
                        b[r["team"]]["players"].setdefault(kind, []).append([r["id"], r["name"], *(num(r[c]) for c in cols)])
            base["atoms"][w][loc] = b
        print(f"  {y}, week {w}", end="\r", flush=True)
    print(f"  {y}: {len(weeks)} weeks done      ")
    # the base variant is stored in full, only differences for the other filter states
    full = units[0, "pass"]
    return {str(y): pack(base), f"{y}-0pass": pack(full), f"{y}-0run": pack(delta(full, units[0, "run"])),
            f"{y}-1pass": pack(delta(full, units[1, "pass"])),
            f"{y}-1run": pack(delta(units[1, "pass"], units[1, "run"]))}


def main():
    seasons = sorted({int(a) for a in sys.argv[1:]} or set(nfl.seasons()[:2]), reverse=True)
    bad = set(seasons) - set(nfl.seasons())
    if bad:
        sys.exit(f"No such season: {sorted(bad)}")
    chunks: dict = {}
    for y in seasons:
        chunks.update(season_chunks(y))
    st = HERE / "static"
    html = (st / "index.html").read_text("utf-8")
    html = html.replace('<link rel="stylesheet" href="/static/style.css">', f"<style>{(st / 'style.css').read_text('utf-8')}</style>")
    html = re.sub(r'\s*<button id="refresh".*?</button>', '\n    <button id="refresh" class="btn" hidden></button>', html)
    data = "\n".join(f'<script type="text/plain" id="d-{k}">{v}</script>' for k, v in chunks.items())
    js = f"window.NFL_SEASONS={json.dumps(seasons)};window.NFL_AGG={json.dumps(KEEP)};"
    html = html.replace('<script src="/static/app.js"></script>',
                        f"{data}\n<script>{js}</script>\n<script>{(st / 'offline.js').read_text('utf-8')}</script>\n<script>{(st / 'app.js').read_text('utf-8')}</script>")
    OUT.write_text(html, "utf-8")
    print(f"Done: {OUT} ({OUT.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
