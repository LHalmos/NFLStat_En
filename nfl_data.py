"""Download NFL data (nflverse) and aggregate it by team."""
from __future__ import annotations

import os
import re
import threading
import time
from pathlib import Path

import pandas as pd
import requests

DATA = Path(os.environ.get("NFL_DATA_DIR", Path(__file__).resolve().parent / "data"))
REL = "https://github.com/nflverse/nflverse-data/releases/download"
URLS = {
    "games.csv": f"{REL}/schedules/games.csv",
    "teams.csv": f"{REL}/teams/teams_colors_logos.csv",
}
FIRST_SEASON = 2010
MAX_AGE = 6 * 3600  # seconds after which current-season data is downloaded again
RECODE = {"OAK": "LV", "SD": "LAC", "STL": "LA", "LAR": "LA"}
LG = "LG"  # the "team code" of the league average

COLS = """play_id game_id home_team away_team season_type week posteam defteam yardline_100 qtr down
ydstogo desc play_type yards_gained shotgun no_huddle qb_kneel qb_scramble pass_length pass_location
air_yards run_location run_gap field_goal_result kick_distance extra_point_result two_point_conv_result
two_point_attempt posteam_score posteam_score_post score_differential epa wp interception fumble_lost
fumbled_1_team touchback third_down_converted third_down_failed fourth_down_converted fourth_down_failed
first_down_rush first_down_pass first_down_penalty punt_inside_twenty tackled_for_loss qb_hit sack
touchdown td_team pass_touchdown rush_touchdown complete_pass pass_attempt rush_attempt incomplete_pass
passer_player_id passer_player_name passing_yards receiver_player_id receiver_player_name receiving_yards
rusher_player_id rusher_player_name rushing_yards return_team return_yards penalty penalty_team
penalty_type penalty_yards cpoe fixed_drive fixed_drive_result drive_time_of_possession success pass rush
sack_player_id sack_player_name half_sack_1_player_id half_sack_1_player_name half_sack_2_player_id
half_sack_2_player_name interception_player_id interception_player_name
pass_defense_1_player_id pass_defense_1_player_name pass_defense_2_player_id pass_defense_2_player_name
solo_tackle_1_team solo_tackle_1_player_id solo_tackle_1_player_name
solo_tackle_2_team solo_tackle_2_player_id solo_tackle_2_player_name
tackle_with_assist_1_team tackle_with_assist_1_player_id tackle_with_assist_1_player_name
assist_tackle_1_team assist_tackle_1_player_id assist_tackle_1_player_name
assist_tackle_2_team assist_tackle_2_player_id assist_tackle_2_player_name
forced_fumble_player_1_team forced_fumble_player_1_player_id forced_fumble_player_1_player_name
pass_oe""".split()

_lock = threading.RLock()
_mem: dict = {}


# ---------------------------------------------------------------- download
class DataError(RuntimeError):
    pass


def _fetch(name: str, url: str, max_age: float | None, force=False) -> Path:
    """File from the local cache, downloaded if stale. The old one is kept on a network error."""
    DATA.mkdir(parents=True, exist_ok=True)
    path = DATA / name
    fresh = path.exists() and (max_age is None or time.time() - path.stat().st_mtime < max_age)
    if fresh and not force:
        return path
    try:
        r = requests.get(url, timeout=120)
        r.raise_for_status()
        tmp = path.with_suffix(path.suffix + ".tmp")
        tmp.write_bytes(r.content)
        tmp.replace(path)
    except OSError as e:  # network error (includes those of requests) or locked file
        if not path.exists():
            raise DataError(f"Download failed: {name} ({e})") from e
    return path


def _cached(key, path: Path, loader):
    stamp = path.stat().st_mtime
    hit = _mem.get(key)
    if hit and hit[0] == stamp:
        return hit[1]
    val = loader(path)
    _mem[key] = (stamp, val)
    return val


def games(force=False) -> pd.DataFrame:
    def load(p):
        g = pd.read_csv(p, low_memory=False)
        for c in ("home_team", "away_team"):
            g[c] = g[c].replace(RECODE)
        return g
    with _lock:
        return _cached("games", _fetch("games.csv", URLS["games.csv"], MAX_AGE, force), load)


def teams() -> dict:
    with _lock:
        t = _cached("teams", _fetch("teams.csv", URLS["teams.csv"], None), pd.read_csv)
    t = t[~t.team_abbr.isin(RECODE)]
    return {r.team_abbr: {"name": r.team_name, "nick": r.team_nick, "conf": r.team_conf,
                          "div": r.team_division, "color": r.team_color, "color2": r.team_color2}
            for r in t.itertuples()}


def seasons() -> list[int]:
    g = games()
    done = g[g.home_score.notna()].season.unique()
    return sorted((int(s) for s in done if s >= FIRST_SEASON), reverse=True)


def pbp(season: int, force=False) -> pd.DataFrame:
    current = season == seasons()[0]
    name = f"play_by_play_{season}.parquet"
    with _lock:
        path = _fetch(name, f"{REL}/pbp/{name}", MAX_AGE if current else None, force)
        # keep only the seasons in use in memory
        for k in [k for k in _mem if k[0] == "pbp" and k[1] != season][:-2]:
            _mem.pop(k)
        return _cached(("pbp", season), path, _prepare)


def data_time(season: int):
    p = DATA / f"play_by_play_{season}.parquet"
    return p.stat().st_mtime if p.exists() else None


def refresh(season: int):
    games(force=True)
    pbp(season, force=True)


# ---------------------------------------------------------------- preparation
def _prepare(path: Path) -> pd.DataFrame:
    import pyarrow.parquet as pq
    have = set(pq.read_schema(path).names)
    d = pd.read_parquet(path, columns=[c for c in COLS if c in have])
    for c in COLS:
        if c not in d:
            d[c] = None
    for c in d.columns:
        if c == "posteam" or c == "defteam" or c.endswith("_team"):
            d[c] = d[c].astype(object).where(d[c].notna(), None).replace(RECODE)
    ytg = d.ydstogo
    d["b_dist"] = pd.cut(ytg, [0, 3, 6, 10, 99], labels=["1-3", "4-6", "7-10", "11+"]).astype(object)
    d["b_zone"] = pd.cut(d.yardline_100, [0, 10, 20, 49, 80, 100],
                         labels=["opp10", "opp20", "opp49", "own50", "own20"]).astype(object)
    d["b_score"] = pd.cut(d.score_differential, [-99, -9, -1, 0, 8, 99],
                          labels=["m9", "m1", "0", "p1", "p9"]).astype(object)
    d["b_qtr"] = d.qtr.clip(upper=5)
    d["b_form"] = d.shotgun.map({1.0: "shotgun", 0.0: "center"})
    d["b_pass"] = d.pass_length.astype(object) + "|" + d.pass_location.astype(object)
    gap = d.run_gap.astype(object).where(d.run_location != "middle", "middle")
    d["b_run"] = d.run_location.astype(object) + "|" + gap
    return d


# ---------------------------------------------------------------- aggregation
def _agg(p: pd.DataFrame, key: str, by: str | None = None) -> dict:
    """Run/pass totals by team and league. n=plays, y=yards, e=EPA, s=successful..."""
    out: dict = {}
    for team_col in (key, "_lg"):
        cols = [team_col] + ([by] if by else [])
        t = p.groupby(cols, observed=True)[AGG].sum()
        for idx, row in zip(t.index, t.itertuples(index=False)):
            team, b = idx if by else (idx if not isinstance(idx, tuple) else idx[0], None)
            v = {k: round(float(x), 3) for k, x in zip(AGG, row)}
            if by:
                b = str(int(b)) if isinstance(b, float) else str(b)
                out.setdefault(team, {})[b] = v
            else:
                out[team] = v
    return out


AGG = ["n", "p", "r", "y", "py", "ry", "e", "pe", "re", "s", "ps", "rs", "fd", "pfd", "rfd",
       "td", "x", "px", "rx"]


def _plays(d: pd.DataFrame, scramble_run: bool) -> pd.DataFrame:
    """Real run/pass plays (no kneel-downs, spikes, two-point attempts or nullified plays)."""
    p = d[d.play_type.isin(["pass", "run"]) & d.down.notna() & (d.two_point_attempt != 1)].copy()
    is_pass = (p["pass"] == 1)
    if scramble_run:
        is_pass &= p.qb_scramble != 1
    P, R = is_pass.astype(int), (~is_pass).astype(int)
    y, e, s = p.yards_gained.fillna(0), p.epa.fillna(0), p.success.fillna(0)
    fd = ((p.first_down_rush == 1) | (p.first_down_pass == 1)).astype(int)
    td = ((p.touchdown == 1) & (p.td_team == p.posteam)).astype(int)
    x = ((is_pass & (y >= 20)) | (~is_pass & (y >= 10))).astype(int)
    new = {"n": 1, "p": P, "r": R, "y": y, "py": y * P, "ry": y * R, "e": e, "pe": e * P, "re": e * R,
           "s": s, "ps": s * P, "rs": s * R, "fd": fd, "pfd": fd * P, "rfd": fd * R,
           "td": td, "x": x, "px": x * P, "rx": x * R}
    return p.assign(_lg=LG, **new)


def _sum(d: pd.DataFrame, key: str, cols: dict) -> dict:
    """cols: name -> Series; sums by team and for the league."""
    t = pd.DataFrame(cols, index=d.index).astype(float).fillna(0)
    a = t.groupby(d[key]).sum().round(3).to_dict("index")
    a[LG] = t.sum().round(3).to_dict()
    return a


def _drives(d: pd.DataFrame) -> pd.DataFrame:
    s = d[d.posteam.notna() & d.fixed_drive.notna()
          & d.play_type.isin(["pass", "run", "punt", "field_goal", "qb_kneel", "qb_spike", "no_play", "extra_point"])]
    first = s.drop_duplicates(["game_id", "fixed_drive"])[["game_id", "fixed_drive", "posteam"]]
    s = s.merge(first.rename(columns={"posteam": "_own"}), on=["game_id", "fixed_drive"])
    s = s[s.posteam == s._own]
    s["_sc"] = s.play_type.isin(["pass", "run"]).astype(int)
    s["_fd"] = ((s.first_down_rush == 1) | (s.first_down_pass == 1) | (s.first_down_penalty == 1)).astype(int)
    s["_yl"] = s.yardline_100.where(s.down.notna())
    g = s.groupby(["game_id", "fixed_drive"], sort=False).agg(
        posteam=("posteam", "first"), defteam=("defteam", "first"), home_team=("home_team", "first"),
        res=("fixed_drive_result", "first"), s0=("posteam_score", "min"), s1=("posteam_score_post", "max"),
        start=("_yl", "first"), best=("_yl", "min"), plays=("_sc", "sum"), fd=("_fd", "sum"),
        top=("drive_time_of_possession", "first")).reset_index()
    mmss = g.top.astype(object).where(g.top.notna(), "0:00").astype(str).str.split(":", expand=True)
    g["sec"] = pd.to_numeric(mmss[0], errors="coerce") * 60 + pd.to_numeric(mmss[1], errors="coerce")
    g["pts"] = (g.s1 - g.s0).clip(0, 8)
    return g


def _drive_stats(g: pd.DataFrame, key: str) -> dict:
    r = g.res
    rz = g.best <= 20
    return _sum(g, key, {
        "n": pd.Series(1, g.index), "pts": g.pts, "sec": g.sec, "plays": g.plays,
        "start": 100 - g.start, "startn": g.start.notna(),
        "td": r == "Touchdown", "fg": r == "Field goal", "punt": r == "Punt",
        "to": r.isin(["Turnover", "Opp touchdown", "Safety"]), "downs": r == "Turnover on downs",
        "miss": r == "Missed field goal", "end": r == "End of half",
        "tao": (r == "Punt") & (g.fd == 0) & (g.plays <= 3),
        "rz": rz, "rztd": rz & (r == "Touchdown")})


PEN_RE = re.compile(r"penalty on ([A-Z]{2,3})(?:-[^,]*)?, ([^,]+?)(?:, (\d+) yards?)?, (enforced|declined|offsetting|placed)", re.I)


def _penalties(d: pd.DataFrame) -> pd.DataFrame:
    """Parsed from the play description, so plays with several penalties are complete."""
    s = d[d.desc.str.contains("penalty on", case=False, na=False)]
    rows = []
    for x in s.itertuples():
        for tm, typ, yds, st in PEN_RE.findall(x.desc):
            tm = {"BLT": "BAL", "CLV": "CLE", "HST": "HOU", "ARZ": "ARI", "SL": "LA", "JAC": "JAX", "WSH": "WAS"}.get(tm, tm)
            tm = RECODE.get(tm, tm)
            if tm not in (x.home_team, x.away_team):
                continue
            special = x.play_type in ("kickoff", "punt", "field_goal", "extra_point")
            phase = "st" if special else "off" if tm == x.posteam else "def"
            rows.append((x.game_id, x.week, x.home_team, tm, x.away_team if tm == x.home_team else x.home_team,
                         typ.strip(), int(yds or 0), "enforced" if st.lower() == "placed" else st.lower(), phase,
                         int(x.first_down_penalty == 1 and tm == x.defteam)))
    return pd.DataFrame(rows, columns="game_id week home_team team opp type yds st phase fd".split())


def _loc(df: pd.DataFrame, key: str, loc: str) -> pd.DataFrame:
    if loc == "home":
        return df[df[key] == df.home_team]
    if loc == "away":
        return df[df[key] != df.home_team]
    return df


def _unit(d, plays, drives, turnovers, key, loc) -> dict:
    """All stats of one unit. key=posteam -> offense, key=defteam -> defense (allowed)."""
    p = _loc(plays, key, loc)
    res: dict = {}

    def put(name, table):
        for tm, v in table.items():
            res.setdefault(tm, {})[name] = v

    put("tot", _agg(p, key))
    for name, col in (("down", "down"), ("dist", "b_dist"), ("zone", "b_zone"), ("qtr", "b_qtr"),
                      ("score", "b_score"), ("form", "b_form"), ("tempo", "no_huddle")):
        put(name, _agg(p, key, col))
    put("dd", _agg(p.assign(b_dd=p.down.astype(int).astype(str) + "|" + p.b_dist), key, "b_dd"))
    put("pmap", _agg(p[p.b_pass.notna()], key, "b_pass"))
    put("rmap", _agg(p[p.b_run.notna() & (p.rush == 1)], key, "b_run"))

    s = _loc(d[d.posteam.notna()], key, loc)
    ok = s.play_type.isin(["pass", "run", "qb_kneel", "qb_spike"]) & (s.two_point_attempt != 1)
    sk = ok & (s.sack == 1)
    att = ok & (s.pass_attempt == 1) & ~sk
    drop = ok & (s["pass"] == 1) & (s.play_type == "pass") | ok & (s.qb_scramble == 1)
    f4 = s.down == 4
    put("off", _sum(s, key, {
        "pass_yds": s.passing_yards.where(ok, 0).fillna(0) + s.yards_gained.where(sk, 0).fillna(0),
        "rush_yds": s.rushing_yards.where(ok, 0), "att": att, "cmp": ok & (s.complete_pass == 1),
        "gross": s.passing_yards.where(ok, 0), "carries": ok & (s.rush_attempt == 1),
        "ptd": ok & (s.pass_touchdown == 1), "rtd": ok & (s.rush_touchdown == 1),
        "int": ok & (s.interception == 1), "sacks": sk, "drop": drop,
        "sack_yds": -s.yards_gained.where(sk, 0), "hits": ok & (s.qb_hit == 1),
        "tfl": ok & (s.tackled_for_loss == 1),
        "fd_p": ok & (s.first_down_pass == 1), "fd_r": ok & (s.first_down_rush == 1),
        "fd_x": s.first_down_penalty == 1,
        "c3": ok & (s.third_down_converted == 1), "f3": ok & (s.third_down_failed == 1),
        "c4": ok & (s.fourth_down_converted == 1), "f4": ok & (s.fourth_down_failed == 1),
        "go4": f4 & s.play_type.isin(["pass", "run"]), "fg4": f4 & (s.play_type == "field_goal"),
        "punt4": f4 & (s.play_type == "punt"),
        "air": s.air_yards.where(att, 0), "airn": att & s.air_yards.notna(),
        "cpoe": s.cpoe.where(att, 0), "cpoen": att & s.cpoe.notna(),
        "proe": s.pass_oe.where(ok, 0), "proen": ok & s.pass_oe.notna()}))
    put("drv", _drive_stats(_loc(drives, key, loc), key))
    tk = "team" if key == "posteam" else "opp"
    t = _loc(turnovers, tk, loc)
    put("to", _sum(t, tk, {"int": t.kind == "int", "fum": t.kind == "fum"}))
    for v in res.values():
        v.setdefault("to", {"int": 0, "fum": 0})  # teams without a turnover
    return res


def _turnovers(d: pd.DataFrame) -> pd.DataFrame:
    valid = d[(d.play_type != "no_play") & (d.two_point_attempt != 1)]
    a = valid[valid.interception == 1][["home_team", "away_team", "posteam"]].assign(kind="int")
    b = valid[valid.fumble_lost == 1][["home_team", "away_team", "fumbled_1_team"]].rename(
        columns={"fumbled_1_team": "posteam"}).assign(kind="fum")
    t = pd.concat([a, b]).rename(columns={"posteam": "team"}).reset_index(drop=True)
    t["opp"] = t.away_team.where(t.team == t.home_team, t.home_team)
    return t


def _special(d: pd.DataFrame, loc: str) -> dict:
    s = _loc(d[d.posteam.notna()], "posteam", loc)
    fg, pu = s.play_type == "field_goal", s.play_type == "punt"
    made = fg & (s.field_goal_result == "made")
    kd = s.kick_distance
    ret_tb = s.touchback == 1
    res = _sum(s, "posteam", {
        "fgm": made, "fga": fg, "fgm50": made & (kd >= 50), "fga50": fg & (kd >= 50),
        "fgm40": made & kd.between(40, 49), "fga40": fg & kd.between(40, 49),
        "fgm0": made & (kd < 40), "fga0": fg & (kd < 40),
        "xpm": s.extra_point_result == "good", "xpa": s.extra_point_result.notna(),
        "tpm": s.two_point_conv_result == "success", "tpa": s.two_point_conv_result.notna(),
        "punts": pu, "punt_yds": kd.where(pu, 0),
        "punt_net": kd.where(pu, 0).fillna(0) - s.return_yards.where(pu, 0).fillna(0) - (pu & ret_tb) * 20,
        "in20": pu & (s.punt_inside_twenty == 1)})
    k = d[(d.play_type == "kickoff") & d.posteam.notna() & (d.touchback != 1) & (d.return_team == d.posteam)]
    kr = _loc(k, "posteam", loc)
    for tm, v in _sum(kr, "posteam", {"kr": pd.Series(1, kr.index), "kr_yds": kr.return_yards}).items():
        res.setdefault(tm, {}).update(v)
    return res


def _player_rows(d: pd.DataFrame, loc: str) -> dict:
    """Additive rows by player: {kind: DataFrame(team, id, name, ...)}."""
    def m(c, v):
        return (c == v).astype(int)

    ok = d.play_type.isin(["pass", "run", "qb_kneel", "qb_spike"]) & (d.two_point_attempt != 1)
    s = _loc(d[d.posteam.notna() & ok], "posteam", loc)
    s = s.assign(_n=1, _e=s.epa.fillna(0), _en=s.epa.notna().astype(int), _c=s.cpoe.fillna(0),
                 _cn=s.cpoe.notna().astype(int), _att=m(s.pass_attempt, 1) * (1 - m(s.sack, 1)))
    out = {}
    for kind, who, cols, long in (
            ("pass", "passer", dict(att="_att", cmp="complete_pass", yds="passing_yards", td="pass_touchdown",
                                    int="interception", sacks="sack", e="_e", en="_en", c="_c", cn="_cn"), None),
            ("rush", "rusher", dict(att="rush_attempt", yds="rushing_yards", td="rush_touchdown", e="_e", en="_en"), "rushing_yards"),
            ("rec", "receiver", dict(tgt="_n", rec="complete_pass", yds="receiving_yards", td="pass_touchdown"), "receiving_yards")):
        f = s[s[f"{who}_player_id"].notna()]
        spec = {"name": (f"{who}_player_name", "last"), **{k: (c, "sum") for k, c in cols.items()}}
        if long:
            spec["long"] = (long, "max")
        out[kind] = f.groupby(["posteam", f"{who}_player_id"]).agg(**spec).reset_index().rename(
            columns={"posteam": "team", f"{who}_player_id": "id"}).fillna(0)

    v = _loc(d[d.defteam.notna() & (d.two_point_attempt != 1) & d.play_type.isin(["pass", "run"])], "defteam", loc)
    parts = []
    for pre, col, w in (("sack", "sacks", 1), ("half_sack_1", "sacks", .5), ("half_sack_2", "sacks", .5),
                        ("interception", "int", 1), ("pass_defense_1", "pd", 1), ("pass_defense_2", "pd", 1),
                        ("solo_tackle_1", "tkl", 1), ("solo_tackle_2", "tkl", 1), ("tackle_with_assist_1", "tkl", 1),
                        ("assist_tackle_1", "tkl", 1), ("assist_tackle_2", "tkl", 1), ("forced_fumble_player_1", "ff", 1)):
        x = v[v[f"{pre}_player_id"].notna()]
        if f"{pre}_team" in x:
            x = x[x[f"{pre}_team"] == x.defteam]
        parts.append(pd.DataFrame({"team": x.defteam, "id": x[f"{pre}_player_id"], "name": x[f"{pre}_player_name"],
                                   **{c: float(w) if c == col else 0.0 for c in ("tkl", "sacks", "int", "pd", "ff")}}))
    out["def"] = pd.concat(parts).groupby(["team", "id"]).agg(
        {"name": "last", "tkl": "sum", "sacks": "sum", "int": "sum", "pd": "sum", "ff": "sum"}).reset_index()
    return out


def _players(d: pd.DataFrame, loc: str) -> dict:
    out: dict = {}
    for kind, t in _player_rows(d, loc).items():
        if kind == "def":
            t["_o"] = t.tkl + 5 * t.sacks + 6 * t.int + 2 * t.pd + 4 * t.ff
        for c, tot, n in (("epa", "e", "en"), ("cpoe", "c", "cn")):
            if tot in t:
                t[c] = (t[tot] / t[n].where(t[n] > 0)).fillna(0)
        sort, top = {"pass": ("att", 3), "rush": ("yds", 5), "rec": ("yds", 8), "def": ("_o", 10)}[kind]
        t = t.sort_values(sort, ascending=False)
        for tm, grp in t.groupby("team"):
            out.setdefault(tm, {})[kind] = grp.head(top).drop(
                columns=["team", "id", "e", "en", "c", "cn", "_o"], errors="ignore").round(3).to_dict("records")
    return out


def compute(season: int, stype="REG", w1=1, w2=22, loc="all", garbage=False, scramble="pass") -> dict:
    d = pbp(season)
    d = d[d.week.between(w1, w2)]
    g = games()
    g = g[(g.season == season)]
    if stype == "REG":
        d, g = d[d.season_type == "REG"], g[g.game_type == "REG"]
    elif stype == "POST":
        d, g = d[d.season_type == "POST"], g[g.game_type != "REG"]
    # Only games that have play data -> points/game and yards/game cover the same sample.
    played = g[g.home_score.notna() & g.game_id.isin(d.game_id.unique())]
    full = d
    if garbage:
        d = d[d.wp.between(0.05, 0.95) | d.wp.isna()]

    stats: dict = {}

    def team(tm):
        return stats.setdefault(tm, {"g": 0, "weeks": [], "w": 0, "l": 0, "t": 0, "pf": 0, "pa": 0,
                                     "hw": 0, "hl": 0, "aw": 0, "al": 0, "cw": 0, "cl": 0})

    if len(played):
        plays = _plays(d, scramble == "run")
        drives, tos, pens = _drives(d), _turnovers(d), _penalties(full)
        wk = {}
        for key, nm in (("posteam", "o"), ("defteam", "d")):
            a = plays.groupby(["game_id", key])[["n", "y", "e", "p"]].sum()
            for (gid, tm), r in a.iterrows():
                wk.setdefault((gid, tm), {}).update({nm + "y": float(r.y), nm + "e": round(r.e / r.n, 3) if r.n else 0,
                                                    nm + "p": round(r.p / r.n, 3) if r.n else 0})
        pg = pens[pens.st == "enforced"].groupby(["game_id", "team"]).yds.agg(["size", "sum"])
        for r in played.sort_values(["gameday", "game_id"]).itertuples():
            for tm, op, pf, pa, home in ((r.home_team, r.away_team, r.home_score, r.away_score, True),
                                         (r.away_team, r.home_team, r.away_score, r.home_score, False)):
                if (loc == "home" and not home) or (loc == "away" and home):
                    continue
                res = "w" if pf > pa else "l" if pf < pa else "t"
                pn = pg.loc[(r.game_id, tm)] if (r.game_id, tm) in pg.index else None
                row = {"wk": int(r.week), "date": r.gameday, "opp": op, "home": home, "neutral": r.location == "Neutral",
                       "pf": int(pf), "pa": int(pa), "res": res, "pn": int(pn["size"]) if pn is not None else 0,
                       "py": int(pn["sum"]) if pn is not None else 0, **wk.get((r.game_id, tm), {})}
                for t in (team(tm), team(LG)):
                    t["g"] += 1
                    t[res] += 1
                    t["pf"] += int(pf)
                    t["pa"] += int(pa)
                    if res != "t":
                        t[("h" if home else "a") + res] += 1
                        if abs(pf - pa) <= 8:
                            t["c" + res] += 1
                team(tm)["weeks"].append(row)

        for key, nm in (("posteam", "off"), ("defteam", "def")):
            for tm, v in _unit(d, plays, drives, tos, key, loc).items():
                team(tm)[nm] = v
        for tm, v in _special(full, loc).items():
            team(tm)["st"] = v
        for tm, v in _players(full, loc).items():
            team(tm)["players"] = v

        # points by quarter
        s = full[full.posteam.notna()]
        both = []
        sc = s.assign(pts=(s.posteam_score_post - s.posteam_score).clip(0, 6))
        both.append(sc[["home_team", "posteam", "defteam", "b_qtr", "pts"]].rename(columns={"posteam": "team", "defteam": "opp"}))
        ds = s[(s.touchdown == 1) & (s.td_team == s.defteam)]
        both.append(ds.assign(pts=6)[["home_team", "posteam", "defteam", "b_qtr", "pts"]].rename(columns={"defteam": "team", "posteam": "opp"}))
        sf = s[(s.desc.str.contains("SAFETY", na=False)) & (s.touchdown != 1) & (s.play_type != "no_play")]
        both.append(sf.assign(pts=2)[["home_team", "posteam", "defteam", "b_qtr", "pts"]].rename(columns={"defteam": "team", "posteam": "opp"}))
        q = pd.concat(both)
        for key, nm in (("team", "qf"), ("opp", "qa")):
            x = _loc(q, key, loc)
            for kc in (x[key], pd.Series(LG, x.index)):
                for (tm, qt), v in x.groupby([kc, x.b_qtr]).pts.sum().items():
                    team(tm).setdefault(nm, {})[str(int(qt))] = float(v)

        # penalties
        for key, nm in (("team", "pen"), ("opp", "pen_opp")):
            x = _loc(pens, key, loc)
            acc = x[x.st == "enforced"]
            for tm in list(stats):
                a, al = (acc, x) if tm == LG else (acc[acc[key] == tm], x[x[key] == tm])
                bt = a.groupby("type").yds.agg(["size", "sum"])
                team(tm)[nm] = {
                    "n": int(len(a)), "yds": int(a.yds.sum()), "fd": int(a.fd.sum()),
                    "declined": int((al.st == "declined").sum()), "offset": int((al.st == "offsetting").sum()),
                    "phase": {k: int(v) for k, v in a.phase.value_counts().items()},
                    "types": {k: [int(r["size"]), int(r["sum"])] for k, r in bt.iterrows()}}

    # remaining games (regardless of filters)
    allg = games()
    allg = allg[(allg.season == season) & allg.home_score.isna()]
    nxt: dict = {}
    for r in allg.sort_values(["gameday", "gametime"]).itertuples():
        for tm, op, home in ((r.home_team, r.away_team, True), (r.away_team, r.home_team, False)):
            nxt.setdefault(tm, []).append({"wk": int(r.week), "date": r.gameday, "opp": op, "home": home})

    # opponents' win percentage
    def wp(t):
        return (t["w"] + t["t"] / 2) / t["g"] if t["g"] else 0
    for tm, t in stats.items():
        ops = [wp(stats[x["opp"]]) for x in t["weeks"] if x["opp"] in stats]
        t["sos"] = round(sum(ops) / len(ops), 3) if ops else 0.5

    info = teams()
    ts = data_time(season)
    return {"season": season, "stats": stats, "next": nxt, "teams": {k: v for k, v in info.items() if k in stats},
            "weeks": [int(full.week.min()), int(full.week.max())] if len(full) else [0, 0],
            "games": int(len(played)), "last_date": played.gameday.max() if len(played) else None, "updated": ts}
