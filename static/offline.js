'use strict';
/* Data layer of the single-file version: from weekly home/away subtotals it builds, in the browser,
   the same response that the /api/stats endpoint of app.py would give. */
(() => {
  const memo = {};
  const chunk = id => memo[id] ||= (async () => {
    const el = document.getElementById('d-' + id);
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old. Open the file in an up-to-date Chrome, Edge, Firefox or Safari.');
    const b = atob(el.textContent.trim()), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    el.textContent = '';
    return JSON.parse(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  })();
  const NAMES = window.NFL_AGG;
  const open = v => {
    if (!Array.isArray(v)) return v;
    const o = Object.fromEntries(NAMES.map((k, i) => [k, v[i] || 0]));
    o.n = o.p + o.r; for (const k of ['y', 'e', 's', 'x']) o[k] = o['p' + k] + o['r' + k]; o.fd = o.pfd + o.rfd;
    return o;
  };
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function patch(a, d) {           // base + difference, without changing the base
    const o = { ...a };
    for (const k in d) if (d[k] === '~') delete o[k]; else o[k] = isObj(d[k]) && isObj(a[k]) ? patch(a[k], d[k]) : d[k];
    return o;
  }
  const FROM = { '0run': '0pass', '1pass': '0pass', '1run': '1pass' }, made = {};
  const units = (y, v) => made[y + v] ||= (async () => {
    const [d, a] = await Promise.all([chunk(`${y}-${v}`), FROM[v] && units(y, FROM[v])]);
    return a ? patch(a, d) : d;
  })();
  function add(a, b) {             // recursive sum
    for (const k in b) {
      const v = b[k];
      if (typeof v === 'number') a[k] = (a[k] || 0) + v;
      else if (Array.isArray(v) && v.length === 2) { const t = a[k] ||= [0, 0]; t[0] += v[0]; t[1] += v[1]; }   // penalty type: [count, yards]
      else add(a[k] ||= {}, open(v));
    }
    return a;
  }
  function players(acc) {
    const top = { pass: ['att', 3], rush: ['yds', 5], rec: ['yds', 8], def: ['_o', 10] }, out = {};
    for (const kind in acc) {
      const [s, n] = top[kind];
      out[kind] = Object.values(acc[kind]).map(r => ({ ...r, epa: r.en ? r.e / r.en : 0, cpoe: r.cn ? r.c / r.cn : 0, _o: r.tkl + 5 * r.sacks + 6 * r.int + 2 * r.pd + 4 * r.ff })).sort((a, b) => b[s] - a[s]).slice(0, n);
    }
    return out;
  }
  window.NFL_OFFLINE = async url => {
    const { pathname: p, searchParams: q } = new URL(url, 'http://x');
    if (p === '/api/meta') return { seasons: window.NFL_SEASONS };
    const y = q.get('season'), ty = q.get('type'), loc = q.get('loc'), w1 = +q.get('w1'), w2 = +q.get('w2');
    const [B, U] = await Promise.all([chunk(y), units(y, `${q.get('garbage') === '1' ? 1 : 0}${q.get('scramble')}`)]);
    const S = {}, pl = {}; let lo = 99, hi = 0, last = null; const ids = new Set();
    for (const w in B.atoms) {
      if (+w < w1 || +w > w2 || (ty === 'REG' && +w > B.reg) || (ty === 'POST' && +w <= B.reg)) continue;
      for (const h of loc === 'all' ? ['home', 'away'] : [loc]) for (const t in B.atoms[w][h] || {}) {
        const { weeks, players: P, ...nums } = B.atoms[w][h][t], x = U[w][h][t] || {}, s = S[t] ||= { weeks: [] };
        add(s, nums); if (x.off) add(s.off ||= {}, x.off); if (x.def) add(s.def ||= {}, x.def);
        for (const r of weeks) { s.weeks.push({ ...r, ...x.wk }); lo = Math.min(lo, +w); hi = Math.max(hi, +w); if (!last || r.date > last) last = r.date; ids.add(w + [t, r.opp].sort().join()); }
        for (const kind in P) for (const [id, name, ...v] of P[kind]) {
          const c = B.cols[kind], r = ((pl[t] ||= {})[kind] ||= {})[id] ||= { name };
          c.forEach((k, i) => { r[k] = k === 'long' ? Math.max(r[k] ?? -99, v[i]) : (r[k] || 0) + v[i]; });
        }
      }
    }
    const LG = {};
    for (const t in S) { const { weeks, ...n } = S[t]; add(LG, n); weeks.sort((a, b) => a.wk - b.wk); S[t].players = players(pl[t] || {}); }
    const wp = s => (s.w + s.t / 2) / s.g;
    for (const t in S) { const o = S[t].weeks.map(r => S[r.opp]).filter(Boolean).map(wp); S[t].sos = o.length ? o.reduce((a, b) => a + b, 0) / o.length : .5; }
    if (ids.size) S.LG = { ...LG, weeks: [], sos: .5 };
    return { season: +y, stats: S, next: B.next, teams: Object.fromEntries(Object.entries(B.teams).filter(([t]) => S[t])), weeks: [lo, hi], games: ids.size, last_date: last };
  };
})();
