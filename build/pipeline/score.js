/* First Pick ranked scoring. Pure functions over the profiles/people the collector captured.
   FP_SCORE_RANKED(names, profiles, people, boards) -> { players, robots, teammates, rivals, excluded } */
window.FP_SCORE_RANKED = function (names, PRall, PEall, boards, now = Date.now(), archive = [], feed = []) {
  const MODES = [['1v1', 'm1_'], ['2v2', 'm2_'], ['3v3', 'm3_']];
  const K = 20;
  const N0 = names.filter((n) => PRall[n]?.rebuiltRanked);
  const PR = {}, PE = {}; for (const n of N0) { PR[n] = PRall[n]; PE[n] = PEall[n] || {}; }
  // Seasons: FRSim resets ratings each season but profile records (games, W-L) are lifetime. Earlier seasons' official
  // final records are in rebuiltRanked.history, so they are subtracted to get this season's numbers, and recent games /
  // rating history from before this season's start are ignored.
  const SEA = {};
  for (const n of N0) {
    const rr = PRall[n].rebuiltRanked || {}; const cur = rr.season && rr.season.n; const start = (rr.season && rr.season.start) || 0;
    const base = {}; for (const h of rr.history || []) { if (cur && h.season >= cur) continue; for (const [m, v] of Object.entries(h.modes || {})) { const b = base[m] = base[m] || { g: 0, w: 0, l: 0, d: 0 }; b.g += v.games || 0; b.w += v.wins || 0; b.l += v.losses || 0; b.d += v.draws || 0; } }
    SEA[n] = { start, base, history: rr.history || [], cur };
  }
  const inSeason = (n, at) => !SEA[n] || !SEA[n].start || !at || at >= SEA[n].start;
  // Renamed drivers: games keep the name used at the time, so old names become the current one before scoring (e.g.
  // Pongo -> Homeless_Gamer). Saved "was" lists come in as window.FP_ALIASES (old name -> current); profiles add new ones.
  const ALIAS = new Map(Object.entries(window.FP_ALIASES || {}).map(([a, b]) => [a.toLowerCase(), b]));
  for (const n of N0) for (const w of [].concat(PRall[n].was || [])) { const old = typeof w === 'string' ? w : w && w.name; if (old && old !== n) ALIAS.set(old.toLowerCase(), n); }
  for (const n of N0) ALIAS.delete(n.toLowerCase());
  const cur = (name) => { let x = name; for (let i = 0; i < 10 && x && ALIAS.has(String(x).toLowerCase()); i++) x = ALIAS.get(String(x).toLowerCase()); return x; };
  const renamed = (list) => (list || []).map((x) => ({ ...x, name: cur(x.name) }));
  const boardPlace = {}; for (const [m] of MODES) (boards[m] || []).forEach((r) => { (boardPlace[r.player] = boardPlace[r.player] || {})[m] = r.place; });

  // Robot names
  const botNames = {};
  for (const n of N0) { const s = PR[n].stats?.rebuilt || {}; for (const r of [...(s.robots || []), ...(s.bests || [])]) if (r.name) botNames[r.team] = r.name; }
  const bot = (t) => (t == null ? null : (botNames[t] ? t + ' ' + botNames[t] : String(t)));

  // Pooled ranked games from every season: seasons don't matter, each driver's last 50 / 70 games count back from now
  const G = {}; for (const [m] of MODES) G[m] = new Map();
  const app = {}; const seen = new Set(); const mar = {}, mvp = {}; for (const [m] of MODES) { mar[m] = {}; mvp[m] = {}; }
  const addApp = (name, mode, game, team, won, margin, draw) => { if (!name || team == null) return; const k = game + '|' + name; if (seen.has(k)) return; seen.add(k); (app[name] = app[name] || []).push({ mode, team: String(team), won, draw, margin }); };
  const seenM = new Set(); const addM = (m, n, g, v) => { const k = m + g + n; if (seenM.has(k)) return; seenM.add(k); (mar[m][n] = mar[m][n] || []).push(v); };
  for (const n of N0) for (const r0 of (PR[n].rebuiltRanked && PR[n].rebuiltRanked.recent) || []) {
    if (r0.forfeit || !r0.game || !G[r0.mode] || !['win', 'loss', 'draw'].includes(r0.outcome)) continue;
    const r = { ...r0, mates: renamed(r0.mates), opponents: renamed(r0.opponents) };
    const [a, b] = r.score || [0, 0]; const w = r.outcome === 'win', d = r.outcome === 'draw'; const v = (a - b) / Math.max(1, a + b);
    addApp(n, r.mode, r.game, r.team, w, a - b, d); (r.mates || []).forEach((x) => addApp(x.name, r.mode, r.game, x.team, w, a - b, d)); (r.opponents || []).forEach((x) => addApp(x.name, r.mode, r.game, x.team, r.outcome === 'loss', b - a, d));
    addM(r.mode, n, r.game, v); (r.mates || []).forEach((x) => addM(r.mode, x.name, r.game, v)); (r.opponents || []).forEach((x) => addM(r.mode, x.name, r.game, -v));
    const o = mvp[r.mode][n] = mvp[r.mode][n] || [0, 0]; o[1]++; if (r.mvp) o[0]++;
    const game = { mode: r.mode, A: [n, ...(r.mates || []).map((x) => x.name)], B: (r.opponents || []).map((x) => x.name),
      y: w ? 1 : d ? 0.5 : 0, at: r.at || 0, id: r.game, score: r.score,
      robots: [[n, r.team], ...(r.mates || []).map((x) => [x.name, x.team]), ...(r.opponents || []).map((x) => [x.name, x.team])].filter(([, t]) => t != null) };
    const prior = G[r.mode].get(r.game);
    if (window.FP_OVR.completeGame(game, Number(r.mode[0])) && (!prior || (!prior.score && game.score))) G[r.mode].set(r.game, game);
  }
  // Every other game in the permanent game archive (build/archive/ranked), from any season: profiles only show each
  // driver's last 30, so without it scoring would see about a day of games.
  for (const r0 of archive || []) {
    const r = Array.isArray(r0?.a) && Array.isArray(r0?.b) ? { ...r0, a: r0.a.map(cur), b: r0.b.map(cur) } : r0;
    const game = window.FP_OVR.archiveGame(r);
    if (game && G[game.mode] && !G[game.mode].has(game.id)) G[game.mode].set(game.id, game);
  }

  // FRSim's official match feed (build/feed): each driver's points, blocks, passing and robot are added to the games above
  // when the lineups and score match, and ranked feed matches not seen yet become games of their own.
  for (const f0 of feed || []) {
    if (!G[f0.m]) continue;
    const f = Array.isArray(f0.d) ? { ...f0, d: f0.d.map((x) => [cur(x[0]), ...x.slice(1)]) } : f0;
    const have = G[f.m].get(f.id);
    if (have) window.FP_OVR.attachFeedStats(have, f);
    else if (f.k === 'ranked') { const g = window.FP_OVR.feedGame(f); if (g) G[f.m].set(g.id, g); }
  }

  const games = Object.values(G).flatMap((g) => [...g.values()]);
  const BT = {};
  for (const [m] of MODES) {
    const games = [...G[m].values()];
    const cnt = {}, w = {}, l = {}, bestWin = {};
    const rating = (n) => PR[n]?.rebuiltRanked?.modes?.[m]?.rating ?? 0;
    for (const g of games) {
      for (const [side, opp, result] of [[g.A, g.B, g.y], [g.B, g.A, 1 - g.y]]) {
        for (const n of side) {
          cnt[n] = (cnt[n] || 0) + 1;
          if (result === 1) w[n] = (w[n] || 0) + 1;
          if (result === 0) l[n] = (l[n] || 0) + 1;
        }
        if (result !== 1) continue;
        const top = opp.filter((n) => rating(n) > 0).sort((a, b) => rating(b) - rating(a))[0];
        if (top) for (const n of side) if (rating(top) > rating(bestWin[n])) bestWin[n] = top;
      }
    }
    BT[m] = { cnt, w, l, bestWin, games };
  }

  // Robot scouting uses personal bests separately from Driver OVR.
  const pbs = {};
  for (const n of N0) for (const r of PR[n].stats?.rebuilt?.bests || []) (pbs[r.team] = pbs[r.team] || []).push(r.points);
  const med = {};
  for (const t in pbs) {
    const scores = pbs[t].slice().sort((a, b) => a - b);
    med[t] = scores.length >= 5 ? scores[Math.floor(scores.length / 2)] : null;
  }

  // Per-mode basics
  const M = {};
  // Longest win streak this season. Each recent game carries FRSim's own streak count (forfeit wins included), which can
  // carry over from last season, so it is capped at this season's wins; unbeaten drivers' streak is all their wins.
  const seasonStreak = (n, m, w, l, cur) => {
    let best = 0; for (const r of ((PR[n].rebuiltRanked || {}).recent || [])) if (r.mode === m && r.outcome === 'win' && inSeason(n, r.at)) best = Math.max(best, r.streak || 0);
    best = Math.max(best, cur || 0); if (!l) best = Math.max(best, w); return Math.min(best, w);
  };
  for (const n of N0) { M[n] = {}; for (const [m] of MODES) { const x = (PR[n].rebuiltRanked.modes || {})[m] || {}; const b = (SEA[n] && SEA[n].base[m]) || { g: 0, w: 0, l: 0, d: 0 };
    // This season's record: FRSim's own season totals when the profile has them, otherwise lifetime minus past seasons
    const sx = x.season && typeof x.season === 'object' && x.season.games != null ? x.season : null;
    const g = sx ? sx.games || 0 : Math.max(0, (x.games || 0) - b.g), w = sx ? sx.wins || 0 : Math.max(0, (x.wins || 0) - b.w), l = sx ? sx.losses || 0 : Math.max(0, (x.losses || 0) - b.l), d = sx ? sx.draws || 0 : Math.max(0, (x.draws || 0) - b.d);
    const elo = (x.elo || []).filter((e) => !b.g || e[0] > b.g); let form = null; if (elo.length >= 15) form = elo[elo.length - 1][1] - elo[Math.max(0, elo.length - 21)][1];
    const hasBase = b.g > 0; const seasonPeak = hasBase ? Math.max(x.rating || 0, ...elo.map((e) => e[1])) || null : null;
    const ms = mar[m][n] || [], mv = mvp[m][n] || [0, 0];
    M[n][m] = { rating: g ? (x.rating ?? null) : null, peak: hasBase ? seasonPeak : (x.peakRating ?? null), w, l, d, g, winPct: (w + l + d) ? Math.round(1000 * (w + 0.5 * d) / (w + l + d)) / 10 : null, fair: (w + 0.5 * d + K * 0.5) / (g + K), fav: x.favourite ? x.favourite.team : null, streak: hasBase || sx ? seasonStreak(n, m, w, l, x.streak) : (x.bestStreak ?? null), form,
      margin: ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : null, marginN: ms.length, mvp: mv[1] ? (mv[0] + 0.9) / (mv[1] + 3) : null, mvpN: mv[1], mvpRate: mv[1] ? Math.round(100 * mv[0] / mv[1]) : null }; } }

  // Ratings and recorded play time still drive the existing low-hours account filter.
  const hours = (n) => Object.values(PR[n].stats || {}).reduce((a, s) => a + (s.seconds || 0), 0) / 3600;
  const excluded = [];
  for (const n of N0) {
    const h = hours(n), bestRating = Math.max(0, ...MODES.map(([m]) => M[n][m].rating || 0));
    if (!(h > 0 && h < 15 && bestRating >= 1250)) continue;
    const accountAgeDays = PR[n].created ? Math.round((now - PR[n].created) / 864e5) : null;
    excluded.push({ player: n, hoursPlayed: Math.round(h * 10) / 10, accountAgeDays, bestRating,
      rankedGames: MODES.reduce((a, [m]) => a + M[n][m].g, 0),
      reason: 'Only ' + Math.round(h * 10) / 10 + ' hours played, but rated up to ' + bestRating });
  }
  const exSet = new Set(excluded.map((x) => x.player));
  const N = N0.filter((n) => !exSet.has(n));

  // Robots
  const robots = []; const bestBot = {};
  for (const n of N) {
    const sr = PR[n].stats?.rebuilt || {}; const cand = {}; const g = (t) => cand[t] = cand[t] || { team: String(t), use: 0, pb: null, r: { '1v1': [0, 0], '2v2': [0, 0], '3v3': [0, 0] } };
    for (const r of sr.robots || []) g(r.team).use = r.games; for (const r of sr.bests || []) g(r.team).pb = r.points;
    for (const a of app[n] || []) { const c = g(a.team); if (!c.r[a.mode]) continue; if (a.won) c.r[a.mode][0]++; else if (!a.draw) c.r[a.mode][1]++; }
    const L = Object.values(cand).filter((c) => c.pb || Object.values(c.r).some((x) => x[0] + x[1]));
    for (const c of L) c.rel = c.pb && med[c.team] && c.use >= 10 ? c.pb / med[c.team] : null;
    const maxRel = Math.max(1e-4, ...L.map((c) => c.rel || 0));
    /* Best robot. FRSim profiles keep only the last 30 games, so per-robot win records are tiny samples; they count
       only 25% and are pulled hard toward the driver's usual win rate (as if 30 games at that rate were added).
       How much you play it counts 45%: overall games with it, plus a boost for the robot you play most in that ranked
       mode. Your best scores with it vs other top drivers count 30%. A robot needs 10+ games to be picked as best when
       any robot has that many, and a mode you haven't played this season gets no best robot. */
    const maxUse = Math.max(1, ...L.map((c) => c.use || 0));
    const favOf = (m) => { const f = ((PR[n].rebuiltRanked || {}).modes || {})[m]; return f && f.favourite ? String(f.favourite.team) : null; };
    const sc = (c, m) => { const pbN = c.rel ? c.rel / maxRel : 0.4; let ww = 0, gg = 0; for (const [mm] of MODES) { const wt = m == null ? 1 : (mm === m ? 2 : 1); ww += wt * c.r[mm][0]; gg += wt * (c.r[mm][0] + c.r[mm][1]); }
      const p0 = m ? M[n][m].fair : MODES.reduce((s, [mm]) => s + M[n][mm].fair, 0) / 3; const win = (ww + 30 * p0) / (gg + 30);
      let usage = Math.log1p(c.use || 0) / Math.log1p(maxUse);
      const favs = m ? [favOf(m)] : MODES.map(([mm]) => favOf(mm)); if (favs.includes(c.team)) usage = Math.min(1, usage * 0.6 + 0.5);
      return Math.round(100 * (0.25 * win + 0.45 * usage + 0.3 * pbN)); };
    for (const c of L) { c.s = sc(c, null); c.sm = MODES.map(([m]) => sc(c, m)); }
    const eligible = L.some((c) => (c.use || 0) >= 10) ? L.filter((c) => (c.use || 0) >= 10) : L;
    bestBot[n] = {}; MODES.forEach(([m], i) => { if (!M[n][m].g) { bestBot[n][m] = null; return; } const b = eligible.slice().sort((a, b2) => b2.sm[i] - a.sm[i] || b2.use - a.use)[0]; bestBot[n][m] = b ? { bot: bot(b.team), score: b.sm[i] } : null; });
    L.sort((a, b) => b.s - a.s || b.use - a.use).slice(0, 5).forEach((c, j) => robots.push({ player: n, pick: j + 1, robot: bot(c.team), timesPlayed: c.use, personalBest: c.pb, pbVsField: c.rel ? Math.round(c.rel * 100) : null,
      w1v1: c.r['1v1'][0], l1v1: c.r['1v1'][1], w2v2: c.r['2v2'][0], l2v2: c.r['2v2'][1], w3v3: c.r['3v3'][0], l3v3: c.r['3v3'][1], score: c.s, score1v1: c.sm[0], score2v2: c.sm[1], score3v3: c.sm[2] }));
  }

  // Players, partners, matchups
  const players = [], teammates = [], rivals = [];
  for (const n of N) {
    const pr = PR[n], pe = PE[n];
    const rec = (pr.rebuiltRanked && pr.rebuiltRanked.recent) || []; const last = rec.reduce((a, r) => Math.max(a, r.at || 0), 0) || pr.lastOnline || 0;
    const days = last ? Math.max(0, (now - last) / 864e5) : null;
    // Previous names (FRSim profile "was": one {name, until} or a list), so renamed drivers can be merged across seasons
    const was = [].concat(pr.was || []).map((w) => (typeof w === 'string' ? w : w && w.name)).filter((x) => x && x !== n);
    const row = { player: n, was: was.length ? was : null, region: pr.region, lastPlayed: last ? new Date(last).toISOString().slice(0, 10) : null, daysInactive: days == null ? null : Math.round(days), hoursPlayed: Math.round(hours(n)), playersMet: pe.players, highScore: pr.stats?.rebuilt?.high };
    for (const [m, k] of MODES) {
      const s = M[n][m], b = BT[m], c = b.cnt[n] || 0;
      Object.assign(row, { [k + 'board']: (boardPlace[n] || {})[m] ?? null, [k + 'rating']: s.rating, [k + 'peak']: s.peak, [k + 'wins']: s.w, [k + 'losses']: s.l, [k + 'draws']: s.d, [k + 'games']: s.g, [k + 'winPct']: s.winPct,
        [k + 'fairWinPct']: Math.round(1000 * s.fair) / 10, [k + 'bestRobot']: (bestBot[n][m] || {}).bot ?? null, [k + 'bestRobotScore']: (bestBot[n][m] || {}).score ?? null, [k + 'mostPlayed']: bot(s.fav), [k + 'bestStreak']: s.streak,
        [k + 'avgMargin']: s.margin == null ? null : Math.round(1000 * s.margin) / 10, [k + 'marginGames']: s.marginN, [k + 'mvpRate']: s.mvpRate, [k + 'trend']: s.form,
        [k + 'h2hGames']: c, [k + 'h2hWins']: b.w[n] || 0, [k + 'h2hLosses']: b.l[n] || 0, [k + 'bestWin']: b.bestWin[n] || null });
      const vs = {}, wi = {};
      for (const g of b.games) { const side = g.A.includes(n) ? 'A' : g.B.includes(n) ? 'B' : null; if (!side) continue; const mine = side === 'A' ? g.A : g.B, opp = side === 'A' ? g.B : g.A;
        const won = side === 'A' ? g.y === 1 : g.y === 0, lost = side === 'A' ? g.y === 0 : g.y === 1;
        for (const o of opp) { vs[o] = vs[o] || [0, 0]; if (won) vs[o][0]++; if (lost) vs[o][1]++; } for (const t of mine) if (t !== n) { wi[t] = wi[t] || [0, 0]; if (won) wi[t][0]++; if (lost) wi[t][1]++; } }
      const pick = (o, best) => { const cc = Object.entries(o).filter(([, x]) => x[0] + x[1] >= 3).map(([x, y]) => [x, y, (y[0] + 1) / (y[0] + y[1] + 2)]); cc.sort((a, z) => best ? z[2] - a[2] || z[1][0] - a[1][0] : a[2] - z[2] || z[1][1] - a[1][1]); return cc[0]; };
      const bv = pick(vs, true), bw = pick(wi, true);
      // A "worst" matchup needs at least one loss; someone you've never lost to isn't a bad matchup
      const wv0 = pick(vs, false), wv = wv0 && wv0[1][1] > 0 ? wv0 : null;
      Object.assign(row, { [k + 'bestVs']: bv ? bv[0] : null, [k + 'bestVsRec']: bv ? bv[1].join('-') : null, [k + 'worstVs']: wv && wv[0] !== (bv && bv[0]) ? wv[0] : null, [k + 'worstVsRec']: wv && wv[0] !== (bv && bv[0]) ? wv[1].join('-') : null,
        [k + 'bestWith']: bw ? bw[0] : null, [k + 'bestWithRec']: bw ? bw[1].join('-') : null });
    }
    const all = new Map(); for (const Lk of ['playedWith', 'wonWith', 'playedAgainst', 'beat', 'lostTo']) for (const x of pe[Lk] || []) all.set(x.name, x);
    const withs = [...all.values()].filter((x) => x.with.games >= 8).map((x) => ({ ...x, s: (x.with.w + 3) / (x.with.games + 5) })).sort((a, b) => b.s - a.s);
    withs.slice(0, 3).forEach((x, j) => teammates.push({ player: n, pick: j + 1, teammate: x.name, wins: x.with.w, losses: x.with.l, draws: x.with.t, games: x.with.games, winPct: Math.round(1000 * x.with.w / Math.max(1, x.with.games)) / 10 }));
    const vsl = [...all.values()].filter((x) => x.vs.games >= 8);
    const tough = vsl.filter((x) => x.vs.l > 0).sort((a, b) => (b.vs.l / b.vs.games) - (a.vs.l / a.vs.games) || b.vs.l - a.vs.l)[0];
    const easy = vsl.slice().sort((a, b) => (b.vs.w / b.vs.games) - (a.vs.w / a.vs.games) || b.vs.w - a.vs.w)[0];
    if (easy) rivals.push({ player: n, kind: 'Best matchup', opponent: easy.name, wins: easy.vs.w, losses: easy.vs.l });
    if (tough) rivals.push({ player: n, kind: 'Toughest matchup', opponent: tough.name, wins: tough.vs.w, losses: tough.vs.l });
    const lt = (pe.lostTo || [])[0]; if (lt && lt.name !== (tough && tough.name)) rivals.push({ player: n, kind: 'Loses to most', opponent: lt.name, wins: lt.vs.w, losses: lt.vs.l });
    Object.assign(row, { bestPartner: withs[0] ? withs[0].name : null, bestPartnerRecord: withs[0] ? withs[0].with.w + '-' + withs[0].with.l : null, toughest: tough ? tough.name : null, toughestRecord: tough ? tough.vs.w + '-' + tough.vs.l : null });
    players.push(row);
  }
  // Driver OVR (FP_OVR.applyRanked) runs in collect.js once block counts are read.
  // Official results of earlier seasons (from FRSim) and the records subtracted for this season, per driver
  const seasons = N0.map((n) => ({ player: n, current: SEA[n].cur, base: SEA[n].base, history: SEA[n].history }));
  return { players, robots, teammates, rivals, excluded, seasons, games };
};
