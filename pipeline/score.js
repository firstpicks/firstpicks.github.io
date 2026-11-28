/* First Pick ranked scoring. Pure functions over the profiles/people the collector captured.
   FP_SCORE_RANKED(names, profiles, people, boards) -> { players, robots, teammates, rivals, excluded } */
window.FP_SCORE_RANKED = function (names, PRall, PEall, boards) {
  const MODES = [['1v1', 'm1_'], ['2v2', 'm2_'], ['3v3', 'm3_']];
  const K = 20;
  const N0 = names.filter((n) => PRall[n] && PEall[n]);
  const PR = {}, PE = {}; for (const n of N0) { PR[n] = PRall[n]; PE[n] = PEall[n]; }
  const st = (a) => { const v = a.filter((x) => x != null && isFinite(x)); if (!v.length) return [0, 1]; const mu = v.reduce((s, x) => s + x, 0) / v.length; const sd = Math.sqrt(v.reduce((s, x) => s + (x - mu) ** 2, 0) / v.length) || 1; return [mu, sd]; };
  const clamp = (z) => Math.max(1, Math.min(99, Math.round(50 + 15 * z)));
  const boardPlace = {}; for (const [m] of MODES) (boards[m] || []).forEach((r) => { (boardPlace[r.player] = boardPlace[r.player] || {})[m] = r.place; });

  // Robot names
  const botNames = {};
  for (const n of N0) { const s = PR[n].stats.rebuilt || {}; for (const r of [...(s.robots || []), ...(s.bests || [])]) if (r.name) botNames[r.team] = r.name; }
  const bot = (t) => (t == null ? null : (botNames[t] ? t + ' ' + botNames[t] : String(t)));

  // Pooled recent ranked games
  const G = {}; for (const [m] of MODES) G[m] = new Map();
  const app = {}; const seen = new Set(); const mar = {}, mvp = {}; for (const [m] of MODES) { mar[m] = {}; mvp[m] = {}; }
  const addApp = (name, mode, game, team, won, margin, draw) => { if (!name || team == null) return; const k = game + '|' + name; if (seen.has(k)) return; seen.add(k); (app[name] = app[name] || []).push({ mode, team: String(team), won, draw, margin }); };
  const seenM = new Set(); const addM = (m, n, g, v) => { const k = m + g + n; if (seenM.has(k)) return; seenM.add(k); (mar[m][n] = mar[m][n] || []).push(v); };
  for (const n of N0) for (const r of (PR[n].rebuiltRanked && PR[n].rebuiltRanked.recent) || []) {
    if (r.forfeit || !G[r.mode]) continue;
    const [a, b] = r.score || [0, 0]; const w = r.outcome === 'win', d = r.outcome === 'draw'; const v = (a - b) / Math.max(1, a + b);
    addApp(n, r.mode, r.game, r.team, w, a - b, d); (r.mates || []).forEach((x) => addApp(x.name, r.mode, r.game, x.team, w, a - b, d)); (r.opponents || []).forEach((x) => addApp(x.name, r.mode, r.game, x.team, r.outcome === 'loss', b - a, d));
    addM(r.mode, n, r.game, v); (r.mates || []).forEach((x) => addM(r.mode, x.name, r.game, v)); (r.opponents || []).forEach((x) => addM(r.mode, x.name, r.game, -v));
    const o = mvp[r.mode][n] = mvp[r.mode][n] || [0, 0]; o[1]++; if (r.mvp) o[0]++;
    if (!G[r.mode].has(r.game)) { const B = (r.opponents || []).map((o2) => o2.name); if (B.length) G[r.mode].set(r.game, { A: [n, ...(r.mates || []).map((x) => x.name)], B, y: w ? 1 : r.outcome === 'loss' ? 0 : 0.5 }); }
  }

  // OVR uses ranked games only. The People tab's all-time records include multiplayer games, so they are not used
  // for head-to-head (they still feed the "best partner" and matchup lists, which are not part of OVR).
  const AGG = [], aggN = {}, AGG_W = 0;

  // Head-to-head (Bradley-Terry) per mode
  const BT = {};
  for (const [m] of MODES) {
    const games = [...G[m].values()]; const s = {}; games.forEach((g) => { g.A.forEach((n) => s[n] ??= 0); g.B.forEach((n) => s[n] ??= 0); });
    for (const r of AGG) { s[r.a] ??= 0; s[r.b] ??= 0; }
    for (let it = 0; it < 800; it++) {
      const grad = {}; for (const k in s) grad[k] = -0.3 * s[k];
      for (const g of games) { const d = g.A.reduce((x, n) => x + s[n], 0) - g.B.reduce((x, n) => x + s[n], 0); const e = g.y - 1 / (1 + Math.exp(-d)); g.A.forEach((n) => grad[n] += e); g.B.forEach((n) => grad[n] -= e); }
      for (const r of AGG) { const p = 1 / (1 + Math.exp(-(s[r.a] - s[r.b]))); const e = AGG_W * (r.w - (r.w + r.l) * p) / Math.sqrt(r.w + r.l); grad[r.a] += e; grad[r.b] -= e; }
      for (const k in s) s[k] += 0.08 * grad[k];
    }
    const cnt = {}, w = {}, l = {}, bestWin = {};
    for (const g of games) {
      for (const n of g.A) { cnt[n] = (cnt[n] || 0) + 1; if (g.y === 1) w[n] = (w[n] || 0) + 1; else if (g.y === 0) l[n] = (l[n] || 0) + 1; }
      for (const n of g.B) { cnt[n] = (cnt[n] || 0) + 1; if (g.y === 0) w[n] = (w[n] || 0) + 1; else if (g.y === 1) l[n] = (l[n] || 0) + 1; }
      const win = g.y === 1 ? g.A : g.y === 0 ? g.B : null, lose = g.y === 1 ? g.B : g.y === 0 ? g.A : null; if (!win) continue;
      const top = lose.filter((x) => PR[x]).sort((a, b) => s[b] - s[a])[0]; if (!top) continue;
      for (const n of win) if (!bestWin[n] || s[top] > s[bestWin[n]]) bestWin[n] = top;
    }
    BT[m] = { s, cnt, w, l, bestWin, games };
  }

  // Scoring ability: best scores vs the group's median on the same robot
  const pbs = {}; for (const n of N0) for (const r of (PR[n].stats.rebuilt || {}).bests || []) (pbs[r.team] = pbs[r.team] || []).push(r.points);
  const med = {}; for (const t in pbs) { const s = pbs[t].slice().sort((a, b) => a - b); med[t] = s.length >= 5 ? s[Math.floor(s.length / 2)] : null; }
  // Scoring ability for OVR comes from ranked 1v1 games only (personal bests can come from multiplayer or practice):
  // each ranked 1v1 score compared with the median ranked 1v1 score on the same robot, averaged (needs 5+ games).
  const r1 = {}, own1 = {};
  for (const n of N0) for (const r of (PR[n].rebuiltRanked && PR[n].rebuiltRanked.recent) || []) {
    if (r.mode !== '1v1' || r.forfeit || !r.score || r.team == null) continue;
    const pts = r.score[0]; if (!(pts > 0)) continue;
    (r1[r.team] = r1[r.team] || []).push(pts); (own1[n] = own1[n] || []).push([String(r.team), pts]);
  }
  const allR1 = Object.values(r1).flat().sort((a, b) => a - b); const gmed = allR1.length ? allR1[Math.floor(allR1.length / 2)] : null;
  const med1 = {}; for (const t in r1) { const s = r1[t].slice().sort((a, b) => a - b); med1[t] = s.length >= 5 ? s[Math.floor(s.length / 2)] : gmed; }
  const mech = {};
  for (const n of N0) { const L = (own1[n] || []).filter(([t]) => med1[t]); mech[n] = L.length >= 5 ? L.reduce((s, [t, p]) => s + p / med1[t], 0) / L.length : null; }

  // Per-mode basics
  const M = {};
  for (const n of N0) { M[n] = {}; for (const [m] of MODES) { const x = (PR[n].rebuiltRanked.modes || {})[m] || {}; const g = x.games || 0, w = x.wins || 0, l = x.losses || 0, d = x.draws || 0;
    const elo = x.elo || []; let form = null; if (elo.length >= 15) form = elo[elo.length - 1][1] - elo[Math.max(0, elo.length - 21)][1];
    const ms = mar[m][n] || [], mv = mvp[m][n] || [0, 0];
    M[n][m] = { rating: x.rating ?? null, peak: x.peakRating ?? null, w, l, d, g, winPct: g ? Math.round(1000 * (w + 0.5 * d) / g) / 10 : null, fair: (w + 0.5 * d + K * 0.5) / (g + K), fav: x.favourite ? x.favourite.team : null, streak: x.bestStreak ?? null, form,
      margin: ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : null, marginN: ms.length, mvp: mv[1] ? (mv[0] + 0.9) / (mv[1] + 3) : null, mvpN: mv[1], mvpRate: mv[1] ? Math.round(100 * mv[0] / mv[1]) : null }; } }

  /* Weights checked against the last 3 official tournaments (qual records and playoff winners, which this formula never sees).
     Form and MVP rate predicted results about as well as a coin flip, so they were halved; head-to-head and scoring were
     the strongest parts and got that weight. Bigger changes did not hold up across events, so the rest stays as it was. */
  // Teammate- and opponent-adjusted results: how much more often a driver's side won than the other players' ratings
  // predict, with the driver themself counted as an average top driver. A strong partner raises the expectation, so being
  // carried earns nothing; winning with weak partners or against strong opponents earns a lot. Shrunk toward 0 for few games.
  const ADJ = {};
  for (const [m] of MODES) {
    const rs = N0.map((n) => M[n][m].rating).filter((x) => x != null);
    const avg = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : 1300;
    const rt = (n) => (M[n] && M[n][m].rating != null ? M[n][m].rating : 1000);
    const acc = {};
    for (const g of BT[m].games) for (const [mine, opp, y] of [[g.A, g.B, g.y], [g.B, g.A, 1 - g.y]]) for (const n of mine) {
      if (!PR[n]) continue;
      const ms = mine.reduce((s, x) => s + (x === n ? avg : rt(x)), 0) / mine.length, os = opp.reduce((s, x) => s + rt(x), 0) / opp.length;
      const e = 1 / (1 + Math.pow(10, (os - ms) / 400)); const a = acc[n] = acc[n] || [0, 0]; a[0] += y - e; a[1]++;
    }
    ADJ[m] = {}; for (const n in acc) ADJ[m][n] = { v: acc[n][0] / (acc[n][1] + 10), n: acc[n][1] };
  }

  /* Weights checked against the last 3 official tournaments (qual records and playoff winners, which this formula never sees).
     Form and MVP rate predicted results about as well as a coin flip, so they carry little weight. Head-to-head (which already
     credits each driver separately from their teammates, and now also uses all-time records) predicted best.
     "adj" (teammate-adjusted wins) is shown as a stat but given no weight: adding it made predictions slightly worse. */
  const W1 = { rating: 0.22, peak: 0.05, win: 0.25, adj: 0, h2h: 0.25, margin: 0.08, form: 0.025, mech: 0.12, mvp: 0.025 };
  /* 2v2 and 3v3: plain win % and margin reward being carried (strong partners against weak opponents), and so does rating,
     which rises with every team win. So team modes judge wins against what partners' and opponents' ratings predicted
     ("adj"), lean on head-to-head (which splits credit between partners), and give plain win %, margin and rating less. */
  // Checked against tournaments: judging team wins only by expectations cost accuracy (playoffs 64% -> 59%), so plain
  // win % keeps a smaller share next to the carry-proof part. Carried drivers still gain far less than before.
  const WT = { rating: 0.20, peak: 0.05, win: 0.15, adj: 0.10, h2h: 0.30, margin: 0.05, form: 0.025, mech: 0.12, mvp: 0.025 };
  const score = (pool) => {
    const R = {};
    for (const [m, k] of MODES) {
      const W = m === '1v1' ? W1 : WT;
      const b = BT[m]; const q = pool.filter((n) => M[n][m].g >= 10 && M[n][m].rating != null);
      const hn = (n) => (b.cnt[n] || 0) + AGG_W * (aggN[n] || 0);
      const raw = (n) => ({ rating: M[n][m].rating, peak: M[n][m].peak, win: M[n][m].fair, adj: ADJ[m][n] ? ADJ[m][n].v : null, h2h: hn(n) >= 5 ? b.s[n] : null, margin: M[n][m].margin, form: M[n][m].form, mech: mech[n], mvp: M[n][m].mvp });
      const conf = (n) => { const c = hn(n), an = ADJ[m][n] ? ADJ[m][n].n : 0; return { rating: 1, peak: 1, win: 1, adj: an / (an + 5), h2h: c / (c + 10), margin: M[n][m].marginN / (M[n][m].marginN + 8), form: M[n][m].form == null ? 0 : 1, mech: mech[n] == null ? 0 : 1, mvp: M[n][m].mvpN / (M[n][m].mvpN + 8) }; };
      const Z = {}; for (const f in W) Z[f] = st(q.map((n) => raw(n)[f]));
      const rows = {}; const raws = [];
      for (const n of q) { const r = raw(n), c = conf(n); let s = 0, ws = 0; const comp = {};
        for (const f in W) { if (r[f] == null || !c[f]) continue; const z = (r[f] - Z[f][0]) / Z[f][1]; comp[f] = z; const w = W[f] * c[f]; s += w * z; ws += w; }
        rows[n] = { raw: s / ws, comp }; raws.push(s / ws); }
      const [rm, rs] = st(raws);
      for (const n of q) { rows[n].skill = clamp((rows[n].raw - rm) / rs); }
      R[m] = rows;
    }
    return R;
  };

  // Smurf check on a first pass, then score without them
  const now = Date.now();
  const hours = (n) => Object.values(PR[n].stats || {}).reduce((a, s) => a + (s.seconds || 0), 0) / 3600;
  const first = score(N0);
  const overallOf = (R, n) => { let ws = 0, wt = 0; for (const [m] of MODES) { const r = R[m][n]; if (r) { const w = Math.min(M[n][m].g, 100); ws += r.skill * w; wt += w; } } return wt ? Math.round(ws / wt) : null; };
  const excluded = [];
  for (const n of N0) { const h = hours(n); const maxR = Math.max(0, ...MODES.map(([m]) => M[n][m].rating || 0)); const ov = overallOf(first, n);
    if (h < 15 && (maxR >= 1250 || (ov != null && ov >= 60))) excluded.push({ player: n, hoursPlayed: Math.round(h * 10) / 10, accountAgeDays: Math.round((now - PR[n].created) / 864e5), bestRating: maxR, rankedGames: MODES.reduce((a, [m]) => a + M[n][m].g, 0), overallBefore: ov,
      reason: maxR >= 1250 ? 'Only ' + Math.round(h * 10) / 10 + ' hours played (account ' + Math.round((now - PR[n].created) / 864e5) + ' days old), but rated up to ' + maxR : 'Only ' + Math.round(h * 10) / 10 + ' hours played, but scored ' + ov + ' skill' }); }
  const exSet = new Set(excluded.map((x) => x.player));
  const N = N0.filter((n) => !exSet.has(n));
  const R = score(N);

  // Robots
  const robots = []; const bestBot = {};
  for (const n of N) {
    const sr = PR[n].stats.rebuilt || {}; const cand = {}; const g = (t) => cand[t] = cand[t] || { team: String(t), use: 0, pb: null, r: { '1v1': [0, 0], '2v2': [0, 0], '3v3': [0, 0] } };
    for (const r of sr.robots || []) g(r.team).use = r.games; for (const r of sr.bests || []) g(r.team).pb = r.points;
    for (const a of app[n] || []) { const c = g(a.team); if (!c.r[a.mode]) continue; if (a.won) c.r[a.mode][0]++; else if (!a.draw) c.r[a.mode][1]++; }
    const L = Object.values(cand).filter((c) => c.pb || Object.values(c.r).some((x) => x[0] + x[1]));
    for (const c of L) c.rel = c.pb && med[c.team] && c.use >= 10 ? c.pb / med[c.team] : null;
    const maxRel = Math.max(1e-4, ...L.map((c) => c.rel || 0));
    /* Best robot = wins with it (40%, small samples pulled toward your usual win rate) + how much you play it
       (35%, compared with your most-played robot) + your best scores with it vs other drivers (25%).
       A robot needs 10+ games to be picked as best when any robot has that many. */
    const maxUse = Math.max(1, ...L.map((c) => c.use || 0));
    const sc = (c, m) => { const pbN = c.rel ? c.rel / maxRel : 0.4; let ww = 0, gg = 0; for (const [mm] of MODES) { const wt = m == null ? 1 : (mm === m ? 2 : 1); ww += wt * c.r[mm][0]; gg += wt * (c.r[mm][0] + c.r[mm][1]); }
      const p0 = m ? M[n][m].fair : MODES.reduce((s, [mm]) => s + M[n][mm].fair, 0) / 3; const win = (ww + 6 * p0) / (gg + 6);
      const usage = Math.log1p(c.use || 0) / Math.log1p(maxUse);
      return Math.round(100 * (0.4 * win + 0.35 * usage + 0.25 * pbN)); };
    for (const c of L) { c.s = sc(c, null); c.sm = MODES.map(([m]) => sc(c, m)); }
    const eligible = L.some((c) => (c.use || 0) >= 10) ? L.filter((c) => (c.use || 0) >= 10) : L;
    bestBot[n] = {}; MODES.forEach(([m], i) => { const b = eligible.slice().sort((a, b2) => b2.sm[i] - a.sm[i] || b2.use - a.use)[0]; bestBot[n][m] = b ? { bot: bot(b.team), score: b.sm[i] } : null; });
    L.sort((a, b) => b.s - a.s || b.use - a.use).slice(0, 5).forEach((c, j) => robots.push({ player: n, pick: j + 1, robot: bot(c.team), timesPlayed: c.use, personalBest: c.pb, pbVsField: c.rel ? Math.round(c.rel * 100) : null,
      w1v1: c.r['1v1'][0], l1v1: c.r['1v1'][1], w2v2: c.r['2v2'][0], l2v2: c.r['2v2'][1], w3v3: c.r['3v3'][0], l3v3: c.r['3v3'][1], score: c.s, score1v1: c.sm[0], score2v2: c.sm[1], score3v3: c.sm[2] }));
  }

  // Players, partners, matchups
  const players = [], teammates = [], rivals = [];
  for (const n of N) {
    const pr = PR[n], pe = PE[n];
    const rec = (pr.rebuiltRanked && pr.rebuiltRanked.recent) || []; const last = rec.reduce((a, r) => Math.max(a, r.at || 0), 0) || pr.lastOnline || 0;
    const days = last ? (now - last) / 864e5 : 99; const pen = days <= 3 ? 0 : Math.min(4, Math.round((days - 3) * 0.5));
    const row = { player: n, region: pr.region, lastPlayed: last ? new Date(last).toISOString().slice(0, 10) : null, daysInactive: Math.round(days), inactivityPenalty: pen, hoursPlayed: Math.round(hours(n)), playersMet: pe.players, highScore: (pr.stats.rebuilt || {}).high };
    for (const [m, k] of MODES) {
      const s = M[n][m], r = R[m][n], b = BT[m], c = b.cnt[n] || 0;
      Object.assign(row, { [k + 'board']: (boardPlace[n] || {})[m] ?? null, [k + 'rating']: s.rating, [k + 'peak']: s.peak, [k + 'wins']: s.w, [k + 'losses']: s.l, [k + 'draws']: s.d, [k + 'games']: s.g, [k + 'winPct']: s.winPct,
        [k + 'fairWinPct']: Math.round(1000 * s.fair) / 10, [k + 'bestRobot']: (bestBot[n][m] || {}).bot ?? null, [k + 'bestRobotScore']: (bestBot[n][m] || {}).score ?? null, [k + 'mostPlayed']: bot(s.fav), [k + 'bestStreak']: s.streak,
        [k + 'skill']: r ? Math.max(1, r.skill - pen) : null, [k + 'avgMargin']: s.margin == null ? null : Math.round(1000 * s.margin) / 10, [k + 'marginGames']: s.marginN, [k + 'mvpRate']: s.mvpRate, [k + 'trend']: s.form,
        [k + 'h2hGames']: c, [k + 'h2hWins']: b.w[n] || 0, [k + 'h2hLosses']: b.l[n] || 0, [k + 'bestWin']: b.bestWin[n] || null, [k + 'strength']: c >= 3 ? Math.round(b.s[n] * 100) / 100 : null });
      const sc = (f) => (r && r.comp[f] != null ? clamp(r.comp[f]) : null);
      Object.assign(row, { [k + 'cRating']: sc('rating'), [k + 'cPeak']: sc('peak'), [k + 'cWin']: sc('win'), [k + 'cAdj']: sc('adj'), [k + 'cH2H']: sc('h2h'), [k + 'cMargin']: sc('margin'), [k + 'cForm']: sc('form'), [k + 'cMech']: sc('mech'), [k + 'cMvp']: sc('mvp') });
      const vs = {}, wi = {};
      for (const g of b.games) { const side = g.A.includes(n) ? 'A' : g.B.includes(n) ? 'B' : null; if (!side) continue; const mine = side === 'A' ? g.A : g.B, opp = side === 'A' ? g.B : g.A;
        const won = side === 'A' ? g.y === 1 : g.y === 0, lost = side === 'A' ? g.y === 0 : g.y === 1;
        for (const o of opp) { vs[o] = vs[o] || [0, 0]; if (won) vs[o][0]++; if (lost) vs[o][1]++; } for (const t of mine) if (t !== n) { wi[t] = wi[t] || [0, 0]; if (won) wi[t][0]++; if (lost) wi[t][1]++; } }
      const pick = (o, best) => { const cc = Object.entries(o).filter(([, x]) => x[0] + x[1] >= 3).map(([x, y]) => [x, y, (y[0] + 1) / (y[0] + y[1] + 2)]); cc.sort((a, z) => best ? z[2] - a[2] || z[1][0] - a[1][0] : a[2] - z[2] || z[1][1] - a[1][1]); return cc[0]; };
      const bv = pick(vs, true), wv = pick(vs, false), bw = pick(wi, true);
      Object.assign(row, { [k + 'bestVs']: bv ? bv[0] : null, [k + 'bestVsRec']: bv ? bv[1].join('-') : null, [k + 'worstVs']: wv && wv[0] !== (bv && bv[0]) ? wv[0] : null, [k + 'worstVsRec']: wv && wv[0] !== (bv && bv[0]) ? wv[1].join('-') : null,
        [k + 'bestWith']: bw ? bw[0] : null, [k + 'bestWithRec']: bw ? bw[1].join('-') : null });
    }
    const all = new Map(); for (const Lk of ['playedWith', 'wonWith', 'playedAgainst', 'beat', 'lostTo']) for (const x of pe[Lk] || []) all.set(x.name, x);
    const withs = [...all.values()].filter((x) => x.with.games >= 8).map((x) => ({ ...x, s: (x.with.w + 3) / (x.with.games + 5) })).sort((a, b) => b.s - a.s);
    withs.slice(0, 3).forEach((x, j) => teammates.push({ player: n, pick: j + 1, teammate: x.name, wins: x.with.w, losses: x.with.l, draws: x.with.t, games: x.with.games, winPct: Math.round(1000 * x.with.w / Math.max(1, x.with.games)) / 10 }));
    const vsl = [...all.values()].filter((x) => x.vs.games >= 8);
    const tough = vsl.slice().sort((a, b) => (b.vs.l / b.vs.games) - (a.vs.l / a.vs.games) || b.vs.l - a.vs.l)[0];
    const easy = vsl.slice().sort((a, b) => (b.vs.w / b.vs.games) - (a.vs.w / a.vs.games) || b.vs.w - a.vs.w)[0];
    if (easy) rivals.push({ player: n, kind: 'Best matchup', opponent: easy.name, wins: easy.vs.w, losses: easy.vs.l });
    if (tough) rivals.push({ player: n, kind: 'Toughest matchup', opponent: tough.name, wins: tough.vs.w, losses: tough.vs.l });
    const lt = (pe.lostTo || [])[0]; if (lt && lt.name !== (tough && tough.name)) rivals.push({ player: n, kind: 'Loses to most', opponent: lt.name, wins: lt.vs.w, losses: lt.vs.l });
    Object.assign(row, { bestPartner: withs[0] ? withs[0].name : null, bestPartnerRecord: withs[0] ? withs[0].with.w + '-' + withs[0].with.l : null, toughest: tough ? tough.name : null, toughestRecord: tough ? tough.vs.w + '-' + tough.vs.l : null });
    players.push(row);
  }
  for (const [m, k] of MODES) { const q = players.filter((p) => p[k + 'skill'] != null).sort((a, b) => b[k + 'skill'] - a[k + 'skill'] || b[k + 'rating'] - a[k + 'rating']); players.forEach((p) => p[k + 'rank'] = null); q.forEach((p, i) => p[k + 'rank'] = i + 1); }
  for (const p of players) { let ws = 0, wt = 0; for (const [, k] of MODES) if (p[k + 'skill'] != null) { const w = Math.min(p[k + 'games'], 100); ws += p[k + 'skill'] * w; wt += w; } p.rankedOverall = wt ? Math.round(ws / wt) : null; }
  return { players, robots, teammates, rivals, excluded };
};
