'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = d => { const n = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); return { format: v => { const r = +(+v).toFixed(d); return n.format(r === 0 ? 0 : r); } }; };
const N = [nf(0), nf(1), nf(2), nf(3)];
const ok = v => v !== null && v !== undefined && Number.isFinite(v);
const F = {
  i: v => N[0].format(v), d1: v => N[1].format(v), d2: v => N[2].format(v), pct: v => N[1].format(v * 100) + '%', pct0: v => N[0].format(v * 100) + '%',
  s1: v => (v >= .05 ? '+' : '') + N[1].format(v), s2: v => (v >= .005 ? '+' : '') + N[2].format(v), s3: v => (v >= .0005 ? '+' : '') + N[3].format(v),
  pp: v => (v > 0 ? '+' : '') + N[1].format(v) + ' pp', min: v => Math.floor(v / 60) + ':' + String(Math.round(v % 60)).padStart(2, '0'),
};
const fmt = (v, f) => ok(v) ? F[f](v) : '–';
const ord = n => ok(n) ? n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th') : '–';
const div = (a, b) => b ? a / b : null;
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

/* ---------------------------------------------------------------- stats
   dir: 1 = higher is better, -1 = lower is better, 0 = neutral (style) */
const per = (S, x) => div(x, S.g);
const unit = (side, D) => {
  const u = f => S => S[side] ? f(S[side], S) : null, dn = D < 0;
  return [
    ['yds', `Yards/game${dn ? ' (allowed)' : ''}`, 'd1', D, u((x, S) => per(S, x.off.pass_yds + x.off.rush_yds)), 'Official total yards, sack yards deducted'],
    ['pyds', 'Passing yards/game', 'd1', D, u((x, S) => per(S, x.off.pass_yds)), 'Net passing yards: yards lost to sacks deducted'],
    ['ryds', 'Rushing yards/game', 'd1', D, u((x, S) => per(S, x.off.rush_yds))],
    ['ypp', 'Yards/play', 'd2', D, u(x => div(x.tot.y, x.tot.n))],
    ['pypp', 'Yards/pass play', 'd2', D, u(x => div(x.tot.py, x.tot.p)), 'Including sacks'],
    ['rypp', 'Yards/rush', 'd2', D, u(x => div(x.tot.ry, x.tot.r)), 'Excluding kneel-downs'],
    ['epa', 'EPA/play', 's3', D, u(x => div(x.tot.e, x.tot.n)), 'Expected Points Added: how much an average play changed the expected points'],
    ['pepa', 'EPA/pass play', 's3', D, u(x => div(x.tot.pe, x.tot.p))],
    ['repa', 'EPA/rush', 's3', D, u(x => div(x.tot.re, x.tot.r))],
    ['suc', 'Success rate', 'pct', D, u(x => div(x.tot.s, x.tot.n)), 'Share of plays with positive EPA'],
    ['exp', 'Explosive play rate', 'pct', D, u(x => div(x.tot.x, x.tot.n)), 'Passes of 20+ yards or rushes of 10+ yards'],
    ['prate', 'Pass rate', 'pct', 0, u(x => div(x.tot.p, x.tot.n))],
    ['proe', 'Pass rate over expected', 'pp', 0, u(x => div(x.off.proe, x.off.proen)), 'Percentage points: how much more or less they passed than the game situation called for'],
    ['c3', '3rd down conversion rate', 'pct', D, u(x => div(x.off.c3, x.off.c3 + x.off.f3))],
    ['c4', '4th down conversion rate', 'pct', D, u(x => div(x.off.c4, x.off.c4 + x.off.f4))],
    ['go4', '4th down go rate', 'pct', 0, u(x => div(x.off.go4, x.off.go4 + x.off.fg4 + x.off.punt4)), 'Run or pass instead of a punt or field goal'],
    ['fd', 'First downs/game', 'd1', D, u((x, S) => per(S, x.off.fd_p + x.off.fd_r + x.off.fd_x))],
    ['ppd', 'Points/drive', 'd2', D, u(x => div(x.drv.pts, x.drv.n))],
    ['tdd', 'Drives ending in a TD', 'pct', D, u(x => div(x.drv.td, x.drv.n))],
    ['tao', 'Three-and-out rate', 'pct', -D, u(x => div(x.drv.tao, x.drv.n)), 'Punt after 3 plays or fewer without a first down'],
    ['rz', 'Red zone TD%', 'pct', D, u(x => div(x.drv.rztd, x.drv.rz)), 'Share of drives reaching the 20-yard line that ended in a touchdown'],
    ['cmp', 'Completion rate', 'pct', D, u(x => div(x.off.cmp, x.off.att))],
    ['adot', 'Average depth of target', 'd1', 0, u(x => div(x.off.air, x.off.airn)), 'Yards from the line of scrimmage to the target (aDOT)'],
    ['sack', dn ? 'Sack rate' : 'Sack rate allowed', 'pct', -D, u(x => div(x.off.sacks, x.off.drop)), 'Sacks per dropback'],
    ['to', dn ? 'Takeaways/game' : 'Giveaways/game', 'd2', -D, u((x, S) => per(S, x.to.int + x.to.fum)), 'Interceptions and lost fumbles'],
    ['start', 'Average drive start (own yard line)', 'd1', D, u(x => div(x.drv.start, x.drv.startn))],
    ['top', dn ? 'Opponent time of possession/game' : 'Time of possession/game', 'min', D, u((x, S) => per(S, x.drv.sec))],
  ].map(([k, label, f, dir, get, tip]) => ({ k: side + k, s: k, label, f, dir, get, tip, side }));
};
const mk = a => a.map(([k, label, f, dir, get, tip]) => ({ k, s: k, label, f, dir, get, tip }));
const py = S => { const a = S.pf ** 2.37, b = S.pa ** 2.37; return div(a, a + b); };
const give = S => S.off.to.int + S.off.to.fum, take = S => S.def.to.int + S.def.to.fum;
const TEAM = mk([
  ['wp', 'Win percentage', 'pct', 1, S => div(S.w + S.t / 2, S.g)],
  ['pf', 'Points scored/game', 'd1', 1, S => per(S, S.pf)],
  ['pa', 'Points allowed/game', 'd1', -1, S => per(S, S.pa)],
  ['pd', 'Point differential/game', 's1', 1, S => per(S, S.pf - S.pa)],
  ['nepa', 'Net EPA/play', 's3', 1, S => S.off && S.def ? div(S.off.tot.e, S.off.tot.n) - div(S.def.tot.e, S.def.tot.n) : null, 'Offensive EPA/play minus EPA/play allowed'],
  ['tod', 'Turnover differential/game', 's2', 1, S => per(S, take(S) - give(S)), 'Takeaways minus giveaways'],
  ['pyth', 'Expected win percentage from points', 'pct', 1, py, 'Pythagorean formula with an exponent of 2.37. A much better actual record suggests some luck'],
  ['sos', 'Opponents\' win percentage', 'pct', 0, S => S.sos, 'Average over opponents already played'],
]);
const PEN = mk([
  ['pn', 'Penalties/game', 'd1', -1, S => per(S, S.pen.n)],
  ['py', 'Penalty yards/game', 'd1', -1, S => per(S, S.pen.yds)],
  ['ppen', 'Yards/penalty', 'd1', -1, S => div(S.pen.yds, S.pen.n)],
  ['pfs', 'False starts/game', 'd2', -1, S => per(S, (S.pen.types['False Start'] || [0])[0])],
  ['pfd', 'First downs given by penalty/game', 'd2', -1, S => per(S, S.pen.fd)],
  ['pon', 'Opponent penalties/game', 'd1', 1, S => per(S, S.pen_opp.n)],
  ['pnet', 'Net penalty yards/game', 's1', 1, S => per(S, S.pen_opp.yds - S.pen.yds), 'Opponent penalty yards minus own'],
]);
const ST = mk([
  ['fg', 'Field goal %', 'pct', 1, S => div(S.st.fgm, S.st.fga)],
  ['fg50', 'Field goal % from 50+ yards', 'pct', 1, S => div(S.st.fgm50, S.st.fga50)],
  ['xp', 'Extra point %', 'pct', 1, S => div(S.st.xpm, S.st.xpa)],
  ['punt', 'Net punt yards', 'd1', 1, S => div(S.st.punt_net, S.st.punts), 'Returns and touchbacks deducted'],
  ['in20', 'Punts inside the 20', 'pct', 1, S => div(S.st.in20, S.st.punts)],
  ['kr', 'Kickoff return average', 'd1', 1, S => div(S.st.kr_yds, S.st.kr)],
]);
const OFF = unit('off', 1), DEF = unit('def', -1);


/* ---------------------------------------------------------------- state */
const TABS = [['league', 'League'], ['team', 'Team'], ['off', 'Offense'], ['def', 'Defense'], ['pen', 'Penalties'], ['players', 'Players'], ['compare', 'Compare']];
const DOWNS = ['1', '2', '3', '4'], DN = { 1: '1st down', 2: '2nd down', 3: '3rd down', 4: '4th down' };
const st = { tab: 'team', t: null, cmp: [], sort: ['wp', -1], split: 'zone', cside: 'off', sec: 'team', dview: 'off' };
let D = null, slots = {};   // slots: team -> color slot; removing a team does not recolor the others
const S = t => D.stats[t], LG = () => D.stats.LG, codes = () => Object.keys(D.teams).sort();
const nick = t => D.teams[t]?.nick ?? t;
const inkOn = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); return .3 * r + .59 * g + .11 * b > .55 ? '#111' : '#fff'; };
const badge = t => { const c = D.teams[t]; return c ? `<span class="badge" style="background:${esc(c.color)};color:${inkOn(c.color)}">${esc(t)}</span>` : esc(t); };

function save() {
  const q = new URLSearchParams({ tab: st.tab, t: st.t || '', c: st.cmp.join('-') });
  try { history.replaceState(null, '', '#' + q); } catch { /* not every browser allows this for local files */ }
}
function restore() {
  const q = new URLSearchParams(location.hash.slice(1));
  if (TABS.some(x => x[0] === q.get('tab'))) st.tab = q.get('tab');
  st.t = q.get('t') || null; st.cmp = (q.get('c') || '').split('-').filter(Boolean).slice(0, 6);
}

/* ---------------------------------------------------------------- helpers */
const cache = new Map();
function dist(m) {              // the stat's value for all 32 teams
  if (!cache.has(m.k)) cache.set(m.k, codes().map(t => [t, m.get(S(t))]).filter(x => ok(x[1])));
  return cache.get(m.k);
}
function rank(m, t) {
  const v = m.get(S(t)); if (!ok(v)) return null;
  const sg = m.dir || 1; return 1 + dist(m).filter(x => (x[1] - v) * sg > 1e-9).length;
}
const rk = (m, t) => { const r = rank(m, t), n = dist(m).length; if (!r) return '–'; const c = !m.dir ? '' : r <= n / 4 ? 'good' : r > n * 3 / 4 ? 'bad' : ''; return `<span class="${c}">${ord(r)}</span> <span class="muted">/ ${n}</span>`; };
const tip = s => `data-tip="${esc(s)}"`;
const seg = (id, opts, cur) => `<div class="segctl" data-seg="${id}">${opts.map(([v, l]) => `<button aria-pressed="${v === cur}" data-v="${v}">${l}</button>`).join('')}</div>`;
const card = (h, note, body, extra = '') => `<section class="card"><header><h2>${h}</h2>${extra}${note ? `<p class="muted">${note}</p>` : ''}</header>${body}</section>`;
const LEG = `<div class="legend"><span><i class="p"></i>Pass</span><span><i class="r"></i>Run</span><span><i class="ln"></i>League average</span></div>`;

function strip(m, ts) {
  const ds = dist(m), vs = ds.map(x => x[1]), lo = Math.min(...vs), hi = Math.max(...vs), fl = m.dir < 0;
  const x = v => { let p = hi > lo ? (v - lo) / (hi - lo) : .5; p = Math.max(0, Math.min(1, p)); return (fl ? 1 - p : p) * 100; };
  const lg = m.k === 'wp' || m.k === 'pyth' ? .5 : m.get(LG()), one = ts.length === 1;
  const lane = `<div class="lane" ${tip(`${m.label}\n${[...ds].sort((a, b) => (b[1] - a[1]) * (m.dir || 1)).slice(0, 3).map((q, i) => `${i + 1}. ${q[0]} ${fmt(q[1], m.f)}`).join('\n')}\nLeague average: ${fmt(lg, m.f)}${m.tip ? '\n' + m.tip : ''}`)}>`
    + ds.map(q => `<i style="left:${x(q[1])}%"></i>`).join('') + (ok(lg) ? `<u style="left:${x(lg)}%"></u>` : '')
    + ts.map(t => { const v = m.get(S(t)); return ok(v) ? `<b style="left:${x(v)}%;background:var(--c${one ? 0 : slots[t]})" ${tip(`${nick(t)}: ${fmt(v, m.f)} (${ord(rank(m, t))})\nLeague average: ${fmt(lg, m.f)}`)}></b>` : ''; }).join('') + '</div>';
  if (!one) return lane;
  return `<div class="strip"><span ${m.tip ? tip(m.tip) : ''}>${m.label}</span><span class="v">${fmt(m.get(S(ts[0])), m.f)}</span>${lane}<span class="rk">${rk(m, ts[0])}</span></div>`;
}
const STRIPNOTE = 'Each tick is a team, the dot is the selected one, the longer tick is the league average. Better values are on the right; for neutral stats, higher values are.';

function tile(m, t) {
  const v = m.get(S(t)), l = m.get(LG()), d = v - l, g = d * m.dir;
  return `<div class="tile"><div class="lab">${m.label}</div><b>${fmt(v, m.f)}</b><div class="sub"><span class="${!m.dir || Math.abs(d) < 1e-9 ? '' : g > 0 ? 'good' : 'bad'}">${ok(d) ? (d > 0 ? '▲ ' : '▼ ') + fmt(Math.abs(d), m.f).replace('+', '') : ''}</span> vs. league (${fmt(l, m.f)})</div><div class="sub">${rk(m, t)}</div></div>`;
}
function teamHead() {
  const t = st.t, s = S(t), nx = (D.next[t] || [])[0], by = {};
  codes().forEach(c => (by[D.teams[c].div] ||= []).push(c));
  const form = s.weeks.slice(-5).map(w => ({ w: 'W', l: 'L', t: 'T' }[w.res])).join(' ');
  return `<section class="card team">${badge(t)}<select id="team" aria-label="Team">${Object.keys(by).sort().map(d => `<optgroup label="${d}">${by[d].map(c => `<option value="${c}" ${c === t ? 'selected' : ''}>${esc(D.teams[c].name)}</option>`).join('')}</optgroup>`).join('')}</select>
  <div class="facts"><div><span>Record</span>${s.w}–${s.l}${s.t ? '–' + s.t : ''}</div><div><span>Home / away</span>${s.hw}–${s.hl} / ${s.aw}–${s.al}</div><div><span>Last 5</span>${form || '–'}</div>${nx ? `<div><span>Next (week ${nx.wk})</span><button class="link" data-vs="${nx.opp}">${nx.home ? 'vs' : '@'} ${nx.opp}</button></div>` : ''}</div></section>`;
}
const css = v => `var(--${v})`;

/* ---------------------------------------------------------------- down cards */
const RY = (a, k) => k === 'p' ? div(a.py, a.p) : k === 'r' ? div(a.ry, a.r) : div(a.y, a.n);
function splitBar(a, cls = '') {
  if (!a?.n) return '<span class="muted">no data</span>';
  const p = a.p / a.n, lab = (x, l) => cls ? '' : x > .3 ? `${l} ${F.pct0(x)}` : x > .13 ? F.pct0(x) : '';
  return `<div class="seg ${cls}" ${tip(`Pass: ${a.p} (${F.pct(p)})\nRun: ${a.r} (${F.pct(1 - p)})`)}>${a.p ? `<i class="p" style="flex:${p}">${lab(p, 'Pass')}</i>` : ''}${a.r ? `<i class="r" style="flex:${1 - p}">${lab(1 - p, 'Run')}</i>` : ''}</div>`;
}
function downCards(t, side) {
  const u = S(t)[side], L = LG()[side], def = side === 'def', all = [...DOWNS.map(d => u.down[d]), ...DOWNS.map(d => L.down[d])].filter(Boolean);
  const max = Math.max(8, ...all.flatMap(a => [RY(a, 'p'), RY(a, 'r')]).filter(ok)) * 1.05;
  const row = (a, l, k, nm) => { const v = RY(a, k), w = RY(l, k); return `<div class="hbar" ${tip(`${nm}: ${fmt(v, 'd2')} yards/play\nLeague average: ${fmt(w, 'd2')}`)}><span>${nm}</span><div class="trk">${ok(v) ? `<i class="${k}" style="width:${Math.max(0, v) / max * 100}%"></i>` : ''}<u style="left:${w / max * 100}%"></u></div><b>${fmt(v, 'd1')}</b></div>`; };
  return `<div class="downs">${DOWNS.map(d => {
    const a = u.down[d], l = L.down[d]; if (!a || !l) return `<div class="down"><div class="hd"><b>${DN[d]}</b></div><span class="muted">No such plays with these filters.</span></div>`;
    const mini = (nm, f, get) => { const v = get(a), w = get(l), g = (v - w) * (def ? -1 : 1); return `<span ${tip(`League average: ${fmt(w, f)}`)}>${nm}<b class="${Math.abs(v - w) < 1e-9 ? '' : g > 0 ? 'good' : 'bad'}">${fmt(v, f)}</b>league ${fmt(w, f)}</span>`; };
    return `<div class="down"><div class="hd"><b>${DN[d]}</b><span class="muted">${F.i(a.n)} plays, avg ${fmt(RY(a), 'd1')} yards</span></div>${splitBar(a)}<div class="muted" style="margin-top:4px">League: ${F.pct0(l.p / l.n)} pass, ${F.pct0(l.r / l.n)} run</div>${row(a, l, 'p', 'Pass')}${row(a, l, 'r', 'Run')}<div class="minis">${mini('First down', 'pct0', x => x.fd / x.n)}${mini('Success', 'pct0', x => x.s / x.n)}${mini('EPA/play', 's2', x => x.e / x.n)}</div></div>`;
  }).join('')}</div>`;
}
function downTable(t, side) {
  const u = S(t)[side], L = LG()[side], rows = [...DOWNS.map(d => [DN[d], u.down[d], L.down[d]]), ['Total', u.tot, L.tot]];
  return `<div class="scroll"><table><thead><tr><th>Down</th><th>Passes</th><th>Runs</th><th>Pass %</th><th>League pass %</th><th>Yards/pass</th><th>League</th><th>Yards/run</th><th>League</th><th>EPA/pass</th><th>EPA/run</th><th>First down % (pass)</th><th>First down % (run)</th><th>TD</th></tr></thead><tbody>${rows.filter(r => r[1] && r[2]).map(([n, a, l]) => `<tr><td>${n}</td><td>${a.p}</td><td>${a.r}</td><td>${F.pct(a.p / a.n)}</td><td class="muted">${F.pct(l.p / l.n)}</td><td>${fmt(RY(a, 'p'), 'd2')}</td><td class="muted">${fmt(RY(l, 'p'), 'd2')}</td><td>${fmt(RY(a, 'r'), 'd2')}</td><td class="muted">${fmt(RY(l, 'r'), 'd2')}</td><td>${fmt(div(a.pe, a.p), 's2')}</td><td>${fmt(div(a.re, a.r), 's2')}</td><td>${fmt(div(a.pfd, a.p), 'pct0')}</td><td>${fmt(div(a.rfd, a.r), 'pct0')}</td><td>${a.td}</td></tr>`).join('')}</tbody></table></div>`;
}
/* down × distance heat map */
function ddMap(t, side) {
  const u = S(t)[side].dd || {}, L = LG()[side].dd, ds = ['1-3', '4-6', '7-10', '11+'];
  return `<div class="scroll"><div class="cells" style="grid-template-columns:70px repeat(4,minmax(88px,1fr));min-width:470px"><span></span>${ds.map(x => `<span class="muted" style="text-align:center">${x} yards</span>`).join('')}${DOWNS.map(d => `<b style="align-self:center">${DN[d]}</b>` + ds.map(b => {
    const a = u[d + '|' + b], l = L[d + '|' + b]; if (!a) return '<div class="cell" style="background:var(--wash)">–</div>';
    const p = a.p / a.n;
    return `<div class="cell" style="background:rgba(var(--pos),${(.06 + p * .4).toFixed(2)})" ${tip(`${DN[d]}, ${b} yards\n${a.n} plays: ${a.p} passes, ${a.r} runs\nPass: ${fmt(RY(a, 'p'), 'd1')} yards, run: ${fmt(RY(a, 'r'), 'd1')} yards\nFirst down: ${F.pct0(a.fd / a.n)} (league ${F.pct0(l.fd / l.n)})\nLeague pass rate: ${F.pct0(l.p / l.n)}`)}><b>${F.pct0(p)}</b><span style="color:var(--ink)">${fmt(RY(a), 'd1')} yd, n=${a.n}</span></div>`;
  }).join('')).join('')}</div></div>`;
}
const SPL = {
  zone: ['Field position', [['own20', 'Own 1–20'], ['own50', 'Own 21–50'], ['opp49', 'Opponent 49–21'], ['opp20', 'Red zone 20–11'], ['opp10', 'Red zone 10–1']]],
  dist: ['Distance', [['1-3', '1–3 yards'], ['4-6', '4–6 yards'], ['7-10', '7–10 yards'], ['11+', '11+ yards']]],
  qtr: ['Quarter', [['1', '1st quarter'], ['2', '2nd quarter'], ['3', '3rd quarter'], ['4', '4th quarter'], ['5', 'Overtime']]],
  score: ['Score', [['p9', 'Leading by 9+'], ['p1', 'Leading by 1–8'], ['0', 'Tied'], ['m1', 'Trailing by 1–8'], ['m9', 'Trailing by 9+']]],
  form: ['Formation', [['shotgun', 'Shotgun'], ['center', 'Under center']]],
  tempo: ['Tempo', [['1', 'No-huddle'], ['0', 'Huddle']]],
};
function splitTable(t, side) {
  const [, rows] = SPL[st.split], u = S(t)[side][st.split] || {}, L = LG()[side][st.split] || {};
  return `<div class="scroll"><table><thead><tr><th>${SPL[st.split][0]}</th><th>Plays</th><th class="l">Pass / run</th><th>Pass %</th><th>League</th><th>Yards/play</th><th>League</th><th>EPA/play</th><th>League</th><th>Success</th><th>TD</th></tr></thead><tbody>${rows.filter(r => u[r[0]] && L[r[0]]).map(([k, n]) => { const a = u[k], l = L[k]; return `<tr><td>${n}</td><td>${a.n}</td><td class="bar">${splitBar(a, 's')}</td><td>${F.pct0(a.p / a.n)}</td><td class="muted">${F.pct0(l.p / l.n)}</td><td>${fmt(RY(a), 'd1')}</td><td class="muted">${fmt(RY(l), 'd1')}</td><td>${F.s2(a.e / a.n)}</td><td class="muted">${F.s2(l.e / l.n)}</td><td>${F.pct0(a.s / a.n)}</td><td>${a.td}</td></tr>`; }).join('')}</tbody></table></div>`;
}
/* directions: difference from the league average */
function zoneMap(t, side, kind) {
  const u = S(t)[side][kind] || {}, L = LG()[side][kind], sg = side === 'def' ? -1 : 1, tot = sum(Object.fromEntries(Object.entries(u).map(([k, v]) => [k, v.n])));
  const rows = kind === 'pmap' ? [['Deep (15+)', ['deep|left', 'deep|middle', 'deep|right']], ['Short', ['short|left', 'short|middle', 'short|right']]]
    : [['', ['left|end', 'left|tackle', 'left|guard', 'middle|middle', 'right|guard', 'right|tackle', 'right|end']]];
  const hd = kind === 'pmap' ? ['Left', 'Middle', 'Right'] : ['Left end', 'Tackle', 'Guard', 'Middle', 'Guard', 'Tackle', 'Right end'];
  const sc = kind === 'pmap' ? 4 : 2.5;
  const cell = k => { const a = u[k], l = L[k]; if (!a || !l) return '<div class="cell" style="background:var(--wash)">–</div>'; const v = a.y / a.n, w = l.y / l.n, d = (v - w) * sg; return `<div class="cell" style="background:rgba(var(--${d >= 0 ? 'pos' : 'neg'}),${(Math.min(1, Math.abs(d) / sc) * .42 + .03).toFixed(2)})" ${tip(`${a.n} plays, ${F.d2(v)} yards/play\nLeague average: ${F.d2(w)}\nEPA/play: ${F.s2(a.e / a.n)} (league ${F.s2(l.e / l.n)})`)}><b>${F.d1(v)}</b><span style="color:var(--ink)">${F.pct0(a.n / tot)}</span></div>`; };
  const lab = kind === 'pmap';
  return `<div class="scroll"><div class="cells" style="grid-template-columns:${lab ? '78px ' : ''}repeat(${hd.length},minmax(${lab ? 70 : 58}px,1fr))">${lab ? '<span></span>' : ''}${hd.map(h => `<span class="muted" style="text-align:center">${h}</span>`).join('')}${rows.map(([n, ks]) => (lab ? `<span class="muted" style="align-self:center">${n}</span>` : '') + ks.map(cell).join('')).join('')}</div></div>`;
}
function driveBox(t, side) {
  const a = S(t)[side].drv, l = LG()[side].drv, R = [['td', 'Touchdown'], ['fg', 'Field goal'], ['punt', 'Punt'], ['to', 'Turnover'], ['downs', 'Turnover on downs'], ['miss', 'Missed field goal'], ['end', 'End of half']];
  const mx = Math.max(...R.flatMap(([k]) => [a[k] / a.n, l[k] / l.n]));
  return R.map(([k, n]) => `<div class="hbar" style="grid-template-columns:140px 1fr 52px" ${tip(`${n}: ${a[k]} drives\nLeague average: ${F.pct(l[k] / l.n)}`)}><span>${n}</span><div class="trk"><i class="p" style="width:${a[k] / a.n / mx * 100}%"></i><u style="left:${l[k] / l.n / mx * 100}%"></u></div><b>${F.pct0(a[k] / a.n)}</b></div>`).join('') + `<p class="muted" style="margin-top:12px">${a.n} drives, ${F.d1(a.plays / a.n)} plays on average. The tick is the league average.</p>`;
}

/* ---------------------------------------------------------------- SVG bars by game */
function weekChart(el) {
  const kind = el.dataset.chart, w = el.clientWidth, ws = S(st.t).weeks, g = LG().g || 1, H = 230, mb = 40, ml = 34, mt = 14;
  if (!ws.length) return;
  const bw = (w - ml) / ws.length, X = i => ml + bw * i + bw / 2, b = Math.min(24, bw * .62), rd = (x, y, wd, h, up) => { const r = Math.min(4, h, wd / 2); return up ? `M${x},${y + h}v${-(h - r)}q0,${-r} ${r},${-r}h${wd - 2 * r}q${r},0 ${r},${r}v${h - r}z` : `M${x},${y}v${h - r}q0,${r} ${r},${r}h${wd - 2 * r}q${r},0 ${r},${-r}v${-(h - r)}z`; };
  let y, ser, avg = [], ticks, f;
  if (kind === 'pts') { const m = Math.max(...ws.flatMap(q => [q.pf, q.pa]), 30); ser = [['pf', 'c0', 1], ['pa', 'c1', -1]]; y = v => mt + (H - mt - mb) / 2 * (1 - v / m); ticks = [-20, 0, 20]; f = v => Math.abs(v); const a = LG().pf / g; avg = [a, -a]; }
  else if (kind === 'pen') { const m = Math.max(...ws.map(q => q.py), 60); ser = [['py', 'c0', 1]]; y = v => mt + (H - mt - mb) * (1 - v / m); ticks = [0, 40, 80, 120].filter(v => v <= m); f = v => v; avg = [LG().pen.yds / g]; }
  else { const k = kind, m = Math.max(.3, ...ws.map(q => Math.abs(q[k] || 0))); ser = [[k, 'c0', 1]]; y = v => mt + (H - mt - mb) / 2 * (1 - v / m); ticks = [-.2, 0, .2]; f = v => F.s1(v); const u = LG()[k === 'oe' ? 'off' : 'def'].tot; avg = [u.e / u.n]; }
  const res = { w: 'win', l: 'loss', t: 'tie' };
  el.innerHTML = `<svg height="${H}" viewBox="0 0 ${w} ${H}" role="img" aria-label="Bar chart by game">${ticks.map(v => `<line x1="${ml}" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="${css(v ? 'line' : 'axis')}"/><text x="${ml - 6}" y="${y(v) + 4}" text-anchor="end">${f(v)}</text>`).join('')}${ws.map((q, i) => ser.map(([k, c, s]) => { const v = (q[k] || 0) * s, a = y(Math.max(v, 0)), h = Math.abs(y(v) - y(0)); return h > .3 ? `<path d="${rd(X(i) - b / 2, a, b, h, v > 0)}" fill="${css(c)}"/>` : ''; }).join('') + `<text x="${X(i)}" y="${H - 22}" text-anchor="middle" style="font-size:${bw < 22 ? 8.5 : bw < 27 ? 9.5 : 12}px">${q.opp}</text><text class="st" x="${X(i)}" y="${H - 6}" text-anchor="middle">${{ w: 'W', l: 'L', t: 'T' }[q.res]}</text><rect x="${X(i) - bw / 2}" y="0" width="${bw}" height="${H}" fill="transparent" ${tip(`Week ${q.wk}, ${q.home ? 'vs' : '@'} ${nick(q.opp)}\n${q.pf}–${q.pa}, ${res[q.res]}\n${kind === 'pen' ? `${q.pn} penalties, ${q.py} yards` : `Offense: ${F.i(q.oy || 0)} yards, EPA ${F.s2(q.oe || 0)}\nDefense: ${F.i(q.dy || 0)} yards, EPA ${F.s2(q.de || 0)}`}`)}/>`).join('')}${avg.map(v => `<line x1="${ml}" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="${css('ink2')}" stroke-width="1.5" stroke-dasharray="6 4" pointer-events="none"/>`).join('')}</svg>`;
}
function scatter(el) {
  const w = el.clientWidth, H = Math.min(470, Math.max(340, w * .55)), m = { l: 46, r: 16, t: 20, b: 42 };
  const pt = codes().map(t => ({ t, x: OFF.find(q => q.s === 'epa').get(S(t)), y: DEF.find(q => q.s === 'epa').get(S(t)) })).filter(q => ok(q.x) && ok(q.y));
  if (!pt.length) return;
  const e = (k, s) => Math[s](...pt.map(q => q[k])), px = (e('x', 'max') - e('x', 'min')) * .06 || .1, pyy = (e('y', 'max') - e('y', 'min')) * .08 || .1;
  const x0 = e('x', 'min') - px, x1 = e('x', 'max') + px, y0 = e('y', 'min') - pyy, y1 = e('y', 'max') + pyy;
  const X = v => m.l + (v - x0) / (x1 - x0) * (w - m.l - m.r), Y = v => m.t + (v - y0) / (y1 - y0) * (H - m.t - m.b);
  const o = LG().off.tot, a = o.e / o.n, tk = (lo, hi) => { const s = hi - lo > .35 ? .1 : .05, r = []; for (let v = Math.ceil(lo / s) * s; v <= hi; v += s) r.push(v); return r; };
  const placed = []; const lab = q => { for (const [dx, dy, an] of [[8, 4, 'start'], [-8, 4, 'end'], [0, -9, 'middle'], [0, 17, 'middle']]) { const x = X(q.x) + dx, y = Y(q.y) + dy, l = an === 'start' ? x : an === 'end' ? x - 28 : x - 14, bx = [l, y - 11, l + 28, y + 2]; if (!placed.some(p => bx[0] < p[2] && bx[2] > p[0] && bx[1] < p[3] && bx[3] > p[1])) { placed.push(bx); return `<text x="${x}" y="${y}" text-anchor="${an}" ${q.t === st.t ? 'class="st"' : ''} style="pointer-events:none">${q.t}</text>`; } } return ''; };
  pt.forEach(q => placed.push([X(q.x) - 5, Y(q.y) - 5, X(q.x) + 5, Y(q.y) + 5])); pt.sort((p, q) => (q.t === st.t) - (p.t === st.t));
  el.innerHTML = `<svg height="${H}" viewBox="0 0 ${w} ${H}" role="img" aria-label="Offensive and defensive EPA by team">${tk(x0, x1).map(v => `<line x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${H - m.b}" stroke="${css('line')}"/><text x="${X(v)}" y="${H - m.b + 16}" text-anchor="middle">${F.s2(v)}</text>`).join('')}${tk(y0, y1).map(v => `<line x1="${m.l}" x2="${w - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${css('line')}"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${F.s2(v)}</text>`).join('')}<line x1="${X(a)}" x2="${X(a)}" y1="${m.t}" y2="${H - m.b}" stroke="${css('ink2')}" stroke-width="1.5" stroke-dasharray="6 4"/><line x1="${m.l}" x2="${w - m.r}" y1="${Y(a)}" y2="${Y(a)}" stroke="${css('ink2')}" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${w - m.r}" y="${H - 6}" text-anchor="end">Offensive EPA/play, better to the right →</text><text x="${m.l}" y="12">↑ EPA/play allowed, better upwards</text>${pt.map(q => `<circle cx="${X(q.x)}" cy="${Y(q.y)}" r="${q.t === st.t ? 6 : 4.5}" fill="${css(q.t === st.t ? 'run' : 'pass')}" stroke="${css('surf')}" stroke-width="2"/>`).join('')}${pt.map(lab).join('')}${pt.map(q => `<circle cx="${X(q.x)}" cy="${Y(q.y)}" r="13" fill="transparent" style="cursor:pointer" data-go="${q.t}" ${tip(`${nick(q.t)}\nOffense: ${F.s3(q.x)}\nDefense: ${F.s3(q.y)}`)}/>`).join('')}</svg>`;
}

/* ---------------------------------------------------------------- tabs */
const byS = (a, s) => a.find(m => m.s === s);
const LCOLS = () => [...TEAM.slice(0, 6), byS(OFF, 'yds'), byS(OFF, 'epa'), byS(OFF, 'c3'), byS(OFF, 'rz'), byS(DEF, 'yds'), byS(DEF, 'epa'), byS(DEF, 'c3'), byS(DEF, 'sack'), PEN[0], PEN[1], TEAM[7]];
const LSH = { offyds: 'Yards/g', offepa: 'EPA', offc3: '3rd down', offrz: 'RZ TD%', defyds: 'Yards/g allowed', defepa: 'EPA allowed', defc3: '3rd down allowed', defsack: 'Sack rate', pf: 'Pts/g', pa: 'Pts/g allowed', pd: '+/– per g', wp: 'Win %', nepa: 'Net EPA', tod: 'TO +/–', pn: 'Pen/g', py: 'Pen yds/g', sos: 'Opp win %' };
const V = {
  league() {
    const cols = LCOLS(), m = cols.find(c => c.k === st.sort[0]) || cols[0];
    const ts = codes().sort((a, b) => ((m.get(S(a)) ?? -1e9) - (m.get(S(b)) ?? -1e9)) * st.sort[1]);
    const rows = ts.map((t, i) => `<tr class="${t === st.t ? 'on' : ''}"><td><span class="muted" style="display:inline-block;width:22px">${i + 1}.</span>${badge(t)} <button class="link" data-go="${t}">${esc(nick(t))}</button></td><td>${S(t).w}–${S(t).l}${S(t).t ? '–' + S(t).t : ''}</td>${cols.map(c => { const v = c.get(S(t)), r = rank(c, t); return `<td class="${c.dir && r <= 5 ? 'good' : c.dir && r > Math.max(5, dist(c).length - 5) ? 'bad' : ''}">${fmt(v, c.f)}</td>`; }).join('')}</tr>`).join('');
    return card('Offense and defense at a glance', `<b>${span()}, ${D.games} games.</b> ` + 'The axes scale to the selected period. Teams strong on both sides are at the top right. Dashed lines show the league average. Click a team for details.', '<div data-plot="scatter"></div>')
      + card('Team rankings', `<b>${span()}, ${D.games} games.</b> ` + 'Click a column to sort. Green: top five, red: bottom five.', `<div class="scroll"><table><thead><tr><th>Team</th><th>Record</th>${cols.map(c => `<th ${c.k === st.sort[0] ? `aria-sort="${st.sort[1] < 0 ? 'descending' : 'ascending'}"` : ''}><button data-sort="${c.k}" ${tip(c.label + (c.tip ? '\n' + c.tip : ''))}>${LSH[c.k] || c.label}${c.k === st.sort[0] ? (st.sort[1] < 0 ? ' ↓' : ' ↑') : ''}</button></th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`, '<button class="btn" data-csv>Download CSV</button>');
  },
  team() {
    const t = st.t, s = S(t), L = LG(), qs = ['1', '2', '3', '4', '5'].filter(q => s.qf?.[q] !== undefined || s.qa?.[q] !== undefined);
    const mx = Math.max(...qs.flatMap(q => [s.qf[q] || 0, s.qa[q] || 0])) / s.g || 1;
    const qr = (k, q, c) => `<div class="hbar" style="margin-top:4px;grid-template-columns:62px 1fr 40px" ${tip(`League average: ${F.d1((L.qf[q] || 0) / L.g)}`)}><span class="muted">${k === 'qf' ? 'Scored' : 'Allowed'}</span><div class="trk"><i style="background:var(--${c});width:${(s[k][q] || 0) / s.g / mx * 88}%"></i><u style="left:${(L.qf[q] || 0) / L.g / mx * 88}%"></u></div><b>${F.d1((s[k][q] || 0) / s.g)}</b></div>`;
    return teamHead() + `<div class="tiles">${[TEAM[1], TEAM[2], TEAM[3], TEAM[5], PEN[0], PEN[1]].map(m => tile(m, t)).join('')}</div>`
      + card('Points by game', 'Points scored go up, points allowed go down. Dashed lines show the league average.', '<div data-chart="pts"></div>', '<div class="legend"><span><i style="background:var(--c0)"></i>Scored</span><span><i style="background:var(--c1)"></i>Allowed</span></div>')
      + `<div class="two">${card('Points by quarter', 'Average per game; the tick is the league average. Overtime is also averaged over all games.', qs.map(q => `<h3 style="margin-top:10px">${SPL.qtr[1][q - 1][1]}</h3>${qr('qf', q, 'c0')}${qr('qa', q, 'c1')}`).join(''))}
      ${card('Where do they rank?', STRIPNOTE, TEAM.map(m => strip(m, [t])).join('') + `<p class="muted" style="margin-top:10px">Record in games decided by 8 points or fewer: ${s.cw}–${s.cl}</p>`)}</div>`
      + card('Special teams', STRIPNOTE, ST.map(m => strip(m, [t])).join('') + `<p class="muted" style="margin-top:10px">Field goals: ${s.st.fgm}/${s.st.fga}. Under 40 yards ${s.st.fgm0}/${s.st.fga0}, 40–49 yards ${s.st.fgm40}/${s.st.fga40}, 50+ yards ${s.st.fgm50}/${s.st.fga50}. Two-point attempts: ${s.st.tpm}/${s.st.tpa}.</p>`)
      + card('Games', '', `<div class="scroll"><table><thead><tr><th>Week</th><th class="l">Opponent</th><th class="l">Result</th><th>Yards</th><th>Yards allowed</th><th>Pass %</th><th>EPA/play</th><th>EPA/play allowed</th><th>Penalties</th></tr></thead><tbody>${s.weeks.map(w => `<tr><td>${w.wk}</td><td class="l">${w.home ? 'vs' : '@'} <button class="link" data-vs="${w.opp}">${esc(nick(w.opp))}</button></td><td class="l"><b class="${w.res === 'w' ? 'good' : w.res === 'l' ? 'bad' : ''}">${{ w: 'W', l: 'L', t: 'T' }[w.res]}</b> ${w.pf}–${w.pa}</td><td>${fmt(w.oy, 'i')}</td><td>${fmt(w.dy, 'i')}</td><td>${fmt(w.op, 'pct0')}</td><td>${fmt(w.oe, 's2')}</td><td>${fmt(w.de, 's2')}</td><td>${w.pn} / ${w.py} yd</td></tr>`).join('')}${(D.next[t] || []).map(n => `<tr><td>${n.wk}</td><td class="l">${n.home ? 'vs' : '@'} <button class="link" data-vs="${n.opp}">${esc(nick(n.opp))}</button></td><td class="l muted">${n.date}</td><td colspan="6"></td></tr>`).join('')}</tbody></table></div>`);
  },
  side(side) {
    const t = st.t, def = side === 'def', M = def ? DEF : OFF, T = k => byS(M, k), g = M.slice(0, 14), h = M.slice(14);
    if (!S(t)[side]) return teamHead() + card('No data', 'There are no plays to show with these filters.', '');
    return teamHead() + `<div class="tiles">${(def ? [TEAM[2]] : [TEAM[1]]).concat(['yds', 'ypp', 'epa', 'c3', 'to'].map(T)).map(m => tile(m, t)).join('')}</div>`
      + card(def ? 'Opponents\' run/pass split by down' : 'Run/pass split by down', def ? 'What opponents ran against them and how much they gained on average. Colored numbers are green when the defense is better than the league average.' : 'What they ran and how much they gained on average. Colored numbers are green when the offense is better than the league average.', downCards(t, side), LEG)
      + card('Detailed down table', '', downTable(t, side))
      + `<div class="two">${card('Pass rate by down and distance', 'The stronger the blue, the more they passed. Average yards and the number of plays are below.', ddMap(t, side))}${card('How do drives end?', '', driveBox(t, side))}</div>`
      + card('By situation', '', splitTable(t, side), seg('split', Object.entries(SPL).map(([k, v]) => [k, v[0]]), st.split))
      + `<div class="two">${card('Pass direction', 'Yards per attempt and share of passes. Blue: better than the league average, red: worse.', zoneMap(t, side, 'pmap'))}${card('Run direction', 'Yards per run and share of runs. Blue: better than the league average, red: worse.', zoneMap(t, side, 'rmap'))}</div>`
      + card(def ? 'EPA/play allowed by game' : 'EPA/play by game', def ? 'Below zero is good here. The dashed line is the league average.' : 'Above zero is good. The dashed line is the league average.', `<div data-chart="${def ? 'de' : 'oe'}"></div>`)
      + card('All stats compared with the league', STRIPNOTE, `<div class="two"><div>${g.map(m => strip(m, [t])).join('')}</div><div>${h.map(m => strip(m, [t])).join('')}</div></div>`);
  },
  off() { return V.side('off'); }, def() { return V.side('def'); },
  pen() {
    const t = st.t, s = S(t), L = LG(), ty = s.pen.types;
    const keys = [...new Set([...Object.keys(ty), ...Object.keys(L.pen.types).filter(k => L.pen.types[k][0] / L.g > .15)])].sort((a, b) => (ty[b]?.[0] || 0) - (ty[a]?.[0] || 0) || L.pen.types[b][0] - L.pen.types[a][0]);
    const rows = keys.map(k => { const n = ty[k]?.[0] || 0, e = L.pen.types[k][0] / L.g * s.g; return { k, n, y: ty[k]?.[1] || 0, e, d: n - e }; }), mx = Math.max(...rows.map(r => Math.abs(r.d)), 1);
    const ph = [['off', 'Offense'], ['def', 'Defense'], ['st', 'Special teams']], pr = codes().sort((a, b) => PEN[0].get(S(a)) - PEN[0].get(S(b))), pm = Math.max(...pr.map(c => PEN[0].get(S(c)))), lg = L.pen.n / L.g;
    return teamHead() + `<div class="tiles">${PEN.filter((_, i) => i !== 2).map(m => tile(m, t)).join('')}</div>`
      + card('Penalties by type', `${s.pen.n} enforced penalties for ${s.pen.yds} yards. Another ${s.pen.declined} were declined and ${s.pen.offset} offset. The “Expected” column is what an average team would commit in ${s.g} games.`, `<div class="scroll"><table><thead><tr><th>Penalty</th><th>Count</th><th>Expected</th><th>Difference</th><th class="l">Fewer / more</th><th>Yards</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.k)}</td><td>${r.n}</td><td class="muted">${F.d1(r.e)}</td><td class="${r.d > 1 ? 'bad' : r.d < -1 ? 'good' : ''}">${F.s1(r.d)}</td><td class="bar" style="min-width:150px"><div style="position:relative;height:12px"><i style="position:absolute;top:0;bottom:0;border-radius:3px;background:rgb(var(--${r.d > 0 ? 'neg' : 'pos'}));width:${Math.abs(r.d) / mx * 50}%;${r.d > 0 ? 'left:50%' : 'right:50%'}"></i><i style="position:absolute;left:50%;top:-4px;bottom:-4px;width:1px;background:var(--axis)"></i></div></td><td>${r.y}</td></tr>`).join('')}</tbody></table></div>`)
      + card('Penalty yards by game', 'The dashed line is the league average.', '<div data-chart="pen"></div>')
      + `<div class="two">${card('Which unit commits them?', 'Penalties per game; the tick is the league average.', ph.map(([k, n]) => { const v = (s.pen.phase[k] || 0) / s.g, w = (L.pen.phase[k] || 0) / L.g; return `<div class="hbar" style="grid-template-columns:100px 1fr 44px" ${tip(`League average: ${F.d2(w)}`)}><span>${n}</span><div class="trk"><i class="p" style="width:${v / 6 * 100}%"></i><u style="left:${w / 6 * 100}%"></u></div><b>${F.d1(v)}</b></div>`; }).join('') + `<div style="margin-top:18px">${PEN.map(m => strip(m, [t])).join('')}</div>`)}
      ${card('League: penalties/game', 'Most disciplined first; the tick is the league average.', '<div class="ranks">' + pr.map(c => `<div class="hbar" style="grid-template-columns:44px 1fr 40px;margin-top:3px" ${tip(`${nick(c)}: ${S(c).pen.n} penalties, ${S(c).pen.yds} yards`)}><button class="link" data-go="${c}" style="text-align:left;${c === t ? 'font-weight:700' : ''}">${c}</button><div class="trk" style="height:11px"><i style="background:var(--${c === t ? 'pass' : 'tick'});width:${PEN[0].get(S(c)) / pm * 100}%"></i><u style="left:${lg / pm * 100}%"></u></div><b>${F.d1(PEN[0].get(S(c)))}</b></div>`).join('') + '</div>')}</div>`;
  },
  players() {
    const p = S(st.t).players || {}, tb = (h, rows) => `<div class="scroll"><table><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const a = (y, n) => fmt(div(y, n), 'd1');
    return teamHead()
      + card('Quarterbacks', 'CPOE: completion percentage over expected, given the difficulty of the throws.', tb(['Player', 'Cmp/Att', 'Cmp %', 'Yards', 'Yards/att', 'TD', 'INT', 'Sacks', 'EPA/play', 'CPOE'], (p.pass || []).filter(r => r.att > 4).map(r => [esc(r.name), `${r.cmp}/${r.att}`, fmt(div(r.cmp, r.att), 'pct'), F.i(r.yds), a(r.yds, r.att), r.td, r.int, r.sacks, F.s2(r.epa), F.s1(r.cpoe)])))
      + `<div class="two">${card('Rushers', '', tb(['Player', 'Rushes', 'Yards', 'Average', 'Longest', 'TD', 'EPA/rush'], (p.rush || []).map(r => [esc(r.name), r.att, F.i(r.yds), a(r.yds, r.att), r.long, r.td, F.s2(r.epa)])))}${card('Receivers', '', tb(['Player', 'Receptions', 'Targets', 'Yards', 'Average', 'Longest', 'TD'], (p.rec || []).map(r => [esc(r.name), r.rec, r.tgt, F.i(r.yds), a(r.yds, r.rec), r.long, r.td])))}</div>`
      + card('Defenders', 'Run and pass plays only, without special teams.', tb(['Player', 'Tackles', 'Sacks', 'INT', 'Passes defended', 'Forced fumbles'], (p.def || []).map(r => [esc(r.name), r.tkl, fmt(r.sacks, r.sacks % 1 ? 'd1' : 'i'), r.int, r.pd, r.ff])));
  },
  compare() {
    const ts = st.cmp, by = {}; codes().forEach(c => (by[D.teams[c].div] ||= []).push(c));
    let h = '<div class="noprint">' + card('Select teams', `Up to six teams. ${ts.length === 6 ? 'You have reached the maximum; remove one to add another.' : ''}`, `<div class="picker">${Object.keys(by).sort().map(d => `<div><span>${d}</span>${by[d].map(c => `<button class="chip" data-pick="${c}" aria-pressed="${ts.includes(c)}" ${ts.includes(c) ? `style="--k:var(--c${slots[c]})"` : ts.length === 6 ? 'disabled' : ''} ${tip(D.teams[c].name)}>${c}</button>`).join('')}</div>`).join('')}</div>`, ts.length ? '<button class="btn" data-clear>Clear</button>' : '') + '</div>';
    if (!ts.length) return h + '<section class="card msg"><p>Select at least one team from the list above.</p></section>';
    const th = ts.map(t => `<th><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--c${slots[t]})"></i> ${t}</th>`).join('');
    if (ts.length === 2) {
      const [a, b] = ts, ks = ['ypp', 'pypp', 'rypp', 'epa', 'pepa', 'repa', 'c3', 'rz', 'ppd', 'exp', 'sack', 'to'];
      const mt = (x, y) => `<div><h3>${esc(nick(x))} offense vs. ${esc(nick(y))} defense</h3><div class="scroll"><table><thead><tr><th>Stat</th><th>${x} offense</th><th>Rank</th><th>${y} defense</th><th>Rank</th><th class="l">Edge</th></tr></thead><tbody>${ks.map(k => { const o = byS(OFF, k), d = byS(DEF, k), r1 = rank(o, x), r2 = rank(d, y), e = r2 - r1; return `<tr><td>${o.label}</td><td>${fmt(o.get(S(x)), o.f)}</td><td class="muted">${ord(r1)}</td><td>${fmt(d.get(S(y)), d.f)}</td><td class="muted">${ord(r2)}</td><td class="l">${Math.abs(e) < 6 ? '<span class="muted">even</span>' : `<b>${e > 0 ? x : y}</b>${Math.abs(e) >= 16 ? ' (big)' : ''}`}</td></tr>`; }).join('')}</tbody></table></div></div>`;
      h += card('Matchup', 'One team\'s offense against the other\'s defense, with league ranks. An edge is shown from a gap of 6 places, a big edge from 16.', `<div class="two">${mt(a, b)}${mt(b, a)}</div>`);
    }
    const sd = st.cside, dr = DOWNS.map(d => `<div class="down"><div class="hd"><b>${DN[d]}</b></div>${[...ts, 'LG'].map(t => { const x = S(t)[sd]?.down[d]; if (!x) return ''; return `<div style="margin-top:10px"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px"><b>${t === 'LG' ? 'League' : t}</b><span>${F.pct0(x.p / x.n)} pass, ${F.pct0(x.r / x.n)} run</span></div>${splitBar(x, 's')}<div class="muted" style="margin-top:3px">Pass ${fmt(RY(x, 'p'), 'd1')} yd, run ${fmt(RY(x, 'r'), 'd1')} yd, all ${fmt(RY(x), 'd1')} yd</div></div>`; }).join('')}</div>`).join('');
    h += card(sd === 'off' ? 'Downs: offense' : 'Downs: defense', '', `<div class="legend" style="margin-bottom:10px"><span><i class="p"></i>Pass</span><span><i class="r"></i>Run</span></div><div class="downs">${dr}</div>`, seg('cside', [['off', 'Offense'], ['def', 'Defense']], sd));
    const secs = { team: ['Overall', TEAM], off: ['Offense', OFF], def: ['Defense', DEF], pen: ['Penalties', PEN], st: ['Special teams', ST] }, M = secs[st.sec][1];
    h += card('Stats side by side', '▲ marks the best of the selected teams. Each tick on the strip is a team; better values are on the right.', `<div class="scroll"><table><thead><tr><th>Stat</th>${th}<th>League</th><th class="l" style="min-width:170px">Position in the league</th></tr></thead><tbody>${M.map(m => { const vs = ts.map(t => m.get(S(t))), f = vs.filter(ok), b = m.dir > 0 ? Math.max(...f) : Math.min(...f); return `<tr><td ${m.tip ? tip(m.tip) : ''}>${m.label}</td>${vs.map((v, i) => `<td class="${m.dir && ts.length > 1 && v === b ? 'best' : ''}" ${tip(`${nick(ts[i])}: ${ord(rank(m, ts[i]))} in the league`)}>${fmt(v, m.f)}</td>`).join('')}<td class="muted">${fmt(m.k === 'wp' || m.k === 'pyth' ? .5 : m.get(LG()), m.f)}</td><td class="bar">${strip(m, ts.length > 1 ? ts : [ts[0], ts[0]])}</td></tr>`; }).join('')}</tbody></table></div>`, seg('sec', Object.entries(secs).map(([k, v]) => [k, v[0]]), st.sec));
    const L = LG(), pk = [...new Set(ts.flatMap(t => Object.keys(S(t).pen.types)))].sort((a, b) => L.pen.types[b][0] - L.pen.types[a][0]).slice(0, 15);
    return h + card('Penalty types per game', 'The 15 types most common in the league.', `<div class="scroll"><table><thead><tr><th>Penalty</th>${th}<th>League</th></tr></thead><tbody>${pk.map(k => `<tr><td>${esc(k)}</td>${ts.map(t => `<td>${F.d2((S(t).pen.types[k]?.[0] || 0) / S(t).g)}</td>`).join('')}<td class="muted">${F.d2(L.pen.types[k][0] / L.g)}</td></tr>`).join('')}</tbody></table></div>`);
  },
};

function draw() {
  $('#tabs').innerHTML = TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${k === st.tab}">${l}</button>`).join('');
  $('#tip').hidden = true;
  if (!D) return;
  if (!D.games) { $('#main').innerHTML = '<section class="card msg"><h2>No games played with these filters</h2><p class="muted">Choose another phase, week or season.</p></section>'; return; }
  if (!D.teams[st.t]) st.t = codes().sort((a, b) => TEAM[0].get(S(b)) - TEAM[0].get(S(a)) || TEAM[3].get(S(b)) - TEAM[3].get(S(a)))[0];
  st.cmp = st.cmp.filter(t => D.teams[t]); if (!st.cmp.length && !st.cleared) st.cmp = [st.t];
  for (const t in slots) if (!st.cmp.includes(t)) delete slots[t];
  st.cmp.forEach(t => { if (slots[t] === undefined) slots[t] = [0, 1, 2, 3, 4, 5].find(i => !Object.values(slots).includes(i)); });
  $('#main').innerHTML = V[st.tab](); charts(); save();
  const n = $('#tabs'), a = $('[aria-selected=true]', n); n.scrollLeft = a.offsetLeft - n.offsetLeft - (n.clientWidth - a.offsetWidth) / 2;
}
function charts() { document.querySelectorAll('[data-chart]').forEach(weekChart); document.querySelectorAll('[data-plot]').forEach(scatter); }

/* ---------------------------------------------------------------- loading */
const opt = (el, a, v) => { el.innerHTML = a.map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join(''); };
let req = 0;
const span = () => { const a = $('#f-w1').value, b = $('#f-w2').value; return a === b ? `Week ${a}` : `Weeks ${a}–${b}`; };
async function api(u, o) { if (window.NFL_OFFLINE) return window.NFL_OFFLINE(u); const r = await fetch(u, o); const j = await r.json().catch(() => ({ error: `Server error (${r.status})` })); if (!r.ok) throw new Error(j.error || 'Unknown error'); return j; }
async function load() {
  const id = ++req, m = $('#main'); m.classList.add('busy'); $('#fresh').textContent = 'Calculating…';
  if (!D) m.innerHTML = `<section class="card msg"><h2>Loading data</h2><p class="muted">${window.NFL_OFFLINE ? 'This takes a few seconds.' : 'About 20 MB is downloaded the first time a season is opened, so this can take a while.'}</p></section>`;
  try {
    const q = new URLSearchParams({ season: $('#f-season').value, type: $('#f-type').value, w1: $('#f-w1').value, w2: $('#f-w2').value, loc: $('#f-loc').value, scramble: $('#f-scr').value, garbage: $('#f-gar').checked ? 1 : 0 });
    const j = await api('/api/stats?' + q); if (id !== req) return;
    D = j; cache.clear();
    // the full range shows how far the season has got: weeks not played yet are disabled
    const a = $('#f-w1'), b = $('#f-w2');
    if (D.games && a.selectedIndex === 0 && b.selectedIndex === b.options.length - 1) {
      for (const s of [a, b]) for (const o of s.options) o.disabled = +o.value > D.weeks[1];
      b.value = D.weeks[1];
    }
    $('#fresh').textContent = D.games ? `${span()}: ${D.games} games, latest: ${D.last_date}` : 'No games played';
    draw();
  } catch (e) { if (id === req) { D = null; m.innerHTML = `<section class="card msg"><h2>Could not load the data</h2><p>${esc(e.message)}</p><button class="btn" data-retry>Retry</button></section>`; } }
  finally { if (id === req) m.classList.remove('busy'); }
}
function weeksFor() {
  const y = +$('#f-season').value, reg = y >= 2021 ? 18 : 17, end = reg + 4, ty = $('#f-type').value, a = ty === 'POST' ? reg + 1 : 1, b = ty === 'REG' ? reg : end, r = [];
  for (let i = a; i <= b; i++) r.push(i); opt($('#f-w1'), r, a); opt($('#f-w2'), r, b);
}
$('#filters').addEventListener('submit', e => e.preventDefault());
$('#filters').addEventListener('change', e => {
  if (e.target.id === 'f-season' || e.target.id === 'f-type') weeksFor();
  if (+$('#f-w1').value > +$('#f-w2').value) (e.target.id === 'f-w1' ? $('#f-w2') : $('#f-w1')).value = e.target.value;
  load();
});
$('#refresh').onclick = async e => { const b = e.target; b.disabled = true; b.textContent = 'Updating…'; try { await api('/api/refresh?season=' + $('#f-season').value, { method: 'POST' }); weeksFor(); await load(); b.textContent = 'Updated'; } catch { b.textContent = 'Update failed'; } setTimeout(() => { b.disabled = false; b.textContent = 'Update data'; }, 2000); };
const theme = t => { document.documentElement.dataset.theme = t; };
let saved; try { saved = localStorage.getItem('theme'); } catch { }
theme(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#theme').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; theme(t); try { localStorage.setItem('theme', t); } catch { } };

document.addEventListener('change', e => { if (e.target.id === 'team') { st.t = e.target.value; draw(); } });
document.addEventListener('click', e => {
  const q = s => e.target.closest(s); let x;
  if (x = q('[data-tab]')) { st.tab = x.dataset.tab; draw(); window.scrollTo(0, 0); }
  else if (x = q('[data-go]')) { st.t = x.dataset.go; if (st.tab === 'league') st.tab = 'team'; draw(); window.scrollTo(0, 0); }
  else if (x = q('[data-vs]')) { st.cmp = [st.t, x.dataset.vs]; slots = {}; st.tab = 'compare'; draw(); window.scrollTo(0, 0); }
  else if (x = q('[data-pick]')) { const t = x.dataset.pick; st.cmp = st.cmp.includes(t) ? st.cmp.filter(c => c !== t) : [...st.cmp, t]; st.cleared = !st.cmp.length; draw(); $(`[data-pick="${t}"]`)?.focus(); }
  else if (q('[data-clear]')) { st.cmp = []; st.cleared = true; draw(); }
  else if (x = q('[data-seg] button')) { st[x.parentElement.dataset.seg] = x.dataset.v; const y = scrollY; draw(); scrollTo(0, y); }
  else if (x = q('[data-sort]')) { const k = x.dataset.sort; const y = scrollY, m = LCOLS().find(c => c.k === k), l = $('table')?.parentElement.scrollLeft; st.sort = st.sort[0] === k ? [k, -st.sort[1]] : [k, m.dir < 0 ? 1 : -1]; draw(); scrollTo(0, y); $('table').parentElement.scrollLeft = l; }
  else if (q('[data-retry]')) init();
  else if (q('[data-csv]')) {
    const M = [...TEAM, ...OFF, ...DEF, ...PEN, ...ST], nm = m => (m.side === 'off' ? 'Offense: ' : m.side === 'def' ? 'Defense: ' : '') + m.label;
    const csv = [['Team', 'Code', 'Wins', 'Losses', 'Ties', ...M.map(nm)], ...codes().map(t => [D.teams[t].name, t, S(t).w, S(t).l, S(t).t, ...M.map(m => { const v = m.get(S(t)); return ok(v) ? String(+v.toFixed(4)) : ''; })])].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = `nfl_${D.season}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
});
/* shared tooltip */
const T = $('#tip');
function showTip(e) {
  const x = e.target.closest?.('[data-tip]'); if (!x) { T.hidden = true; return; }
  T.textContent = x.dataset.tip; T.hidden = false;
  const w = T.offsetWidth, h = T.offsetHeight, px = e.clientX ?? 0, y = e.clientY ?? 0;
  T.style.left = Math.max(6, Math.min(innerWidth - w - 6, px + 14)) + 'px'; T.style.top = (y + h + 22 > innerHeight ? y - h - 12 : y + 16) + 'px';
}
document.addEventListener('pointermove', showTip); document.addEventListener('pointerdown', showTip); document.addEventListener('scroll', () => { T.hidden = true; }, true);
/* PDF: the browser's print view. Ctrl/Cmd+P gives the same result. */
const root = document.documentElement; let before = null;
function printOn() {
  if (before || !D?.games) return;
  before = { theme: root.dataset.theme, title: document.title };
  const tab = TABS.find(x => x[0] === st.tab)[1], own = !['league', 'compare'].includes(st.tab), who = own ? st.t : st.tab === 'compare' ? st.cmp.join('-') : '';
  const sel = id => $(id).selectedOptions[0].textContent, a = $('#f-w1').value, b = $('#f-w2').value;
  const flt = [`${D.season}, ${sel('#f-type').toLowerCase()}`, a === b ? `Week ${a}` : `Weeks ${a}–${b}`, $('#f-loc').value !== 'all' ? `${sel('#f-loc').toLowerCase()} games only` : '', `scrambles ${sel('#f-scr')}`, $('#f-gar').checked ? 'garbage time excluded' : ''].filter(Boolean).join(', ');
  $('#ph').innerHTML = `<h1>${tab}${own ? ': ' + esc(D.teams[st.t].name) : st.tab === 'compare' ? ': ' + st.cmp.map(t => esc(nick(t))).join(', ') : ''}</h1><p>${flt}. ${D.games} games, latest: ${D.last_date}. Source: nflverse</p>`;
  document.title = ['NFL-Stat', tab, who, D.season].filter(Boolean).join('_').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  root.classList.add('printing'); theme('light'); $('#tip').hidden = true; charts();
}
function printOff() { if (!before) return; root.classList.remove('printing'); theme(before.theme); document.title = before.title; before = null; charts(); }
addEventListener('beforeprint', printOn); addEventListener('afterprint', printOff);
$('#pdf').onclick = () => { printOn(); window.print(); };
let rz, lastW = innerWidth; addEventListener('resize', () => { if (before || innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rz); rz = setTimeout(() => D?.games && charts(), 120); });

async function init() {
  try { const m = await api('/api/meta'); opt($('#f-season'), m.seasons, m.seasons[0]); weeksFor(); draw(); await load(); }
  catch (e) { $('#main').innerHTML = `<section class="card msg"><h2>Could not start</h2><p>${esc(e.message)}</p><button class="btn" data-retry>Retry</button></section>`; }
}
restore(); init();
