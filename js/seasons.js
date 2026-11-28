/* Picks which season's data the page shows (from ?season=1, ?season=2 or ?season=all; default = the current season)
   and, for "All seasons", combines every season into one data set. Runs before js/runtime.js. */
(function () {
  const sel = window.FP_SEASON_SEL || { id: '1', ids: ['1'] };
  const S = window.FP_S || {};
  const parts = sel.ids.map((i) => S[i]).filter((p) => p && p.players && p.players.length);
  window.FP_SEASON_EMPTY = !parts.length;
  if (parts.length <= 1) { window.FP_DATA = parts[0] || {}; return; }

  const last = parts[parts.length - 1];
  const D = {};
  for (const k of ['events', 'playerEvents', 'eventQuals', 'eventPlayoffs', 'excluded']) D[k] = parts.flatMap((p) => p[k] || []);
  // Robots, partners and matchups: the newest season's lists, plus anyone who only played in an earlier season
  for (const k of ['robots', 'teammates', 'rivals']) {
    const out = [], have = new Set();
    for (const p of parts.slice().reverse()) { const rows = (p[k] || []).filter((r) => !have.has(r.player)); rows.forEach((r) => out.push(r)); rows.forEach((r) => have.add(r.player)); }
    D[k] = out;
  }
  // Drivers: records add up across seasons; skill and its parts are averaged by games played; rating is the newest one
  const SUM = /^m[123]_(wins|losses|draws|games|h2hGames|h2hWins|h2hLosses|marginGames)$/;
  const AVG = /^m[123]_(skill|c[A-Z][A-Za-z0-9]*|fairWinPct|avgMargin|mvpRate|strength|bestRobotScore)$/;
  const MAX = /^(m[123]_(peak|bestStreak)|hoursPlayed|playersMet|highScore)$/;
  const by = {}; parts.forEach((p) => (p.players || []).forEach((r) => (by[r.player] = by[r.player] || []).push(r)));
  D.players = Object.values(by).map((rows) => {
    if (rows.length === 1) return rows[0];
    const o = Object.assign({}, rows[rows.length - 1]);
    const keys = new Set(rows.flatMap((r) => Object.keys(r)));
    for (const f of keys) {
      const vals = rows.map((r) => r[f]);
      if (SUM.test(f)) o[f] = vals.reduce((s, v) => s + (v || 0), 0);
      else if (MAX.test(f)) { const v = vals.filter((x) => x != null); o[f] = v.length ? Math.max(...v) : null; }
      else if (AVG.test(f)) {
        const g = f.slice(0, 3) + 'games'; let a = 0, w = 0;
        rows.forEach((r) => { if (r[f] != null && r[g]) { a += r[f] * r[g]; w += r[g]; } });
        o[f] = w ? Math.round(a / w * 10) / 10 : null;
      } else if (o[f] == null) { const v = vals.filter((x) => x != null); o[f] = v.length ? v[v.length - 1] : null; }
    }
    for (const k of ['m1_', 'm2_', 'm3_']) { const g = o[k + 'games']; o[k + 'winPct'] = g ? Math.round(1000 * ((o[k + 'wins'] || 0) + 0.5 * (o[k + 'draws'] || 0)) / g) / 10 : null; }
    return o;
  });
  // Tournaments: counts add up; schedule strength is averaged by games
  const tby = {}; parts.forEach((p) => (p.tournament || []).forEach((r) => (tby[r.player] = tby[r.player] || []).push(r)));
  const TW = { qualSos: ['qualWins', 'qualLosses'], playoffSos: ['playoffWins', 'playoffLosses'], avgOppStrength: ['qualWins', 'qualLosses', 'playoffWins', 'playoffLosses'] };
  D.tournament = Object.values(tby).map((rows) => {
    if (rows.length === 1) return rows[0];
    const o = Object.assign({}, rows[rows.length - 1]);
    for (const f of Object.keys(o)) {
      if (f === 'pointsPerEvent' || TW[f]) continue;
      if (typeof o[f] === 'number') o[f] = rows.reduce((s, r) => s + (r[f] || 0), 0);
    }
    for (const [f, ws] of Object.entries(TW)) { let a = 0, w = 0; rows.forEach((r) => { const n = ws.reduce((s, k) => s + (r[k] || 0), 0); if (r[f] != null && n) { a += r[f] * n; w += n; } }); o[f] = w ? Math.round(a / w) : null; }
    o.pointsPerEvent = o.events ? Math.round(o.points / o.events) : 0;
    return o;
  });
  D.history = Object.assign({}, ...parts.map((p) => p.history || {}));
  D.meta = Object.assign({}, last.meta || {}, { lastEvents: parts.flatMap((p) => (p.meta || {}).lastEvents || []) });
  window.FP_DATA = D;
})();
