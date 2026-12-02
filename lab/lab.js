/* First Pick Lab: the leaderboard from the FIRST picks doc, built from the snapshot in data.js (FRSim's official API:
   every ranked match with each driver's points, shots and passes, plus tournaments). Everything runs in the page,
   so changing a weight re-rates every driver instantly. Nothing here fetches or publishes anything.

   The doc's plan:
     - Driver actions: scoring (points per match), defense, feeding (passes). 1v1 45/35/20, team 50/30/20.
       The Lab uses Scoring 50 / Defense 50 in 1v1 and 60 / 40 in 2v2 and 3v3. Defense is points held down (how many
       fewer points opponents score against you than they normally do; FRSim has no "points prevented" number), and in
       2v2 and 3v3 blocks are 30% of it (not in 1v1 or tournaments). Passes are left out for now: FRSim only started
       recording them on Nov 30, and a few matches with passes pulled good defenders down.
     - Opponent OVR in 1v1 (beat a higher OVR = reward more, lose to a lower one = cost more); opponent AND teammate OVR
       in 2v2 and 3v3, same logic.
     - Ranked 70%, tournaments 30%.
   Only Season 2 ranked matches count (each driver's newest 50 per mode, or all of them if fewer), and points held down
   count more against better players (dw).
   Plus two bonuses that back up the eye-test list on list drivers they weren't tuned on, and pick more winners: win rate
   (last 50 matches in each mode) and the best Season 1 rating. The list itself doesn't count anywhere. */
(function () {
  const L = window.LAB || { boards: {}, events: [] }, MATCHES = window.LAB_MATCHES || [];
  // win: matches counted per mode for each driver (their newest); ig/ip/ic: inactivity grace days, OVR off per extra day, max
  // ss: games played (ranked + tournament) needed for full credit; fewer counts much less. eye: how much the eye-test list
  // counts for the drivers on it
  // ob: the most OVR the opponent and teammate reward or penalty can add or take away
  // big: the most OVR that wins and losses against the Lab's top 30 can add or take away
  // s1 / d1 (1v1) and sT / dT (2v2, 3v3): Scoring vs Defense: 50 / 50 in 1v1, 60 / 40 in 2v2 and 3v3.
  // bT: in 2v2 and 3v3 only, the share of Defense that is blocks (the rest is points held down)
  // fd: passes in Defense (1 = on, 0 = left out)
  // dw: points held down count more against better players: a game against a player one step better than average (about
  // the top 16%) counts dw times as much, two steps (top 2%) dw x dw; weaker players the other way (1 = all the same)
  // tr: how much of Scoring is the track record; t1 / tg / tt: its parts (Season 1 OVR 3, ranked games 2, titles 1)
  // wr: win rate bonus, OVR for every 10% a driver's win rate (last 50 matches in each mode) is above 50% (or below)
  // tb: Season 1 rating bonus, OVR for every 100 points a driver's best Season 1 rating is above the ranked average
  // anK: the 99 for points held down and for blocks is set by the anK-th best (so one extreme number can't squash everyone)
  const DEF = { s1: 50, d1: 50, sT: 60, dT: 40, bT: 30, fd: 0, dw: 2, tr: 75, t1: 3, tb: 1, tg: 2, tt: 1, wr: 0.5, anK: 3, ranked: 70, tourn: 30, ob: 10, big: 10, m1: 25, m2: 40, m3: 35, win: 50, ig: 3, ip: 1, ic: 30, ss: 100, eye: 0 };   // (eye: the list is taken out, 0)
  // (saved weights key: a new name whenever the defaults change, so old saved settings don't hide the new defaults)
  const WKEY = 'labW23';
  let W = Object.assign({}, DEF, JSON.parse(localStorage.getItem(WKEY) || '{}'));
  // The eye test: David and Chromey's "actual good ranking overall" from the FIRST picks doc (Dec 1), best first.
  // (Pongo = Homeless_Gamer, Lifesense = Larpsense12 in FRSim's names.)
  // (Homeless_Gamer is now DonBongo and Johan is now Frie on FRSim; the list uses the current names)
  const EYE = ['EinSteiner3', 'BossCamp', 'Burgers', 'David', 'Chromey1714', 'caseworth_1833', 'Jorge', 'DonBongo', 'NV_', 'dani', 'Mathew1899', 'Aszura', 'yippe_',
    'Labyrinthknight1', 'eback09005', 'Larpsense12', 'Kaiju_Jones', 'Matt', 'next', 'AntPoison', 'Jest_controller', 'eatrocks31', 'Rhys484', 'rex_kb_no_goon', 'Frie', 'dowookie', 'beemi'];
  const EYEPOS = new Map(EYE.map((n, i) => [n, i + 1]));
  const MODES = ['1v1', '2v2', '3v3'], K = { '1v1': 1, '2v2': 2, '3v3': 3 }, CTX = ['1v1', '2v2', '3v3', 'tour'];
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
  const msd = (a) => { const m = avg(a); return [m, Math.sqrt(avg(a.map((x) => (x - m) ** 2))) || 1]; };
  const num = (v) => (v == null || !isFinite(v) ? null : +v);
  document.getElementById('taken').textContent = 'snapshot taken ' + (L.taken || '?') + ' · from FRSim\'s official API';
  // Renamed drivers (First Pick's rename list): older matches carry the old name, so it becomes the current one everywhere
  const AL = Object.assign({}, window.LAB_ALIASES || L.aliases || {}); for (const k of Object.keys(AL)) { let v = AL[k], g = 0; while (AL[v] && g++ < 10) v = AL[v]; AL[k] = v; }
  const nm = (n) => AL[n] || n;

  // When FRSim's Season 2 began (from the official boards; ms). Only ranked matches from then on count for stats.
  const S2START = Math.max(0, ...MODES.map((m) => +(L.boards && L.boards[m] && L.boards[m].seasonStart) || 0));
  // FRSim's official top 100 per mode: place, rank, rating, season record, main robot
  const OFF = new Map(); for (const m of MODES) for (const r of arr(L.boards && L.boards[m] && L.boards[m].rows)) { const n = nm(r.n); if (!OFF.has(n)) OFF.set(n, {}); OFF.get(n)[m] = r; }  // Tournament titles: champions of whole events (division winners don't count as titles)
  const TITLES = new Map(); for (const e of arr(L.events)) if (!e.parent) for (const n0 of arr(e.champ)) { const n = nm(n0); TITLES.set(n, (TITLES.get(n) || 0) + 1); }
  // First Pick's saved data (index.html loads it from build/seasons/1): each driver's Season 1 OVR (First Pick's own
  // rating at the end of Season 1) and tournament titles. Used for Scoring's track record.
  // Also each driver's Season 1 ratings: their FRSim ranked rating at the end of Season 1 in each mode (FP_S1M), and the
  // best of the three (FP_S1B), for the Season 1 rating bonus.
  const FP = window.LAB_FP || {}, FP_S1 = new Map(), FP_S1B = new Map(), FP_S1M = { '1v1': new Map(), '2v2': new Map(), '3v3': new Map() }, FP_TITLES = new Map();
  const seenS1 = new Set();
  for (const x of arr(FP.s1)) { const n = nm(x.player); if (!FP_S1.has(n) && x.rankedOverall != null) FP_S1.set(n, x.rankedOverall);
    if (seenS1.has(n)) continue; seenS1.add(n);   // (ratings: a driver's first Season 1 record, like everything else here)
    for (const [m, k] of [['1v1', 'm1_rating'], ['2v2', 'm2_rating'], ['3v3', 'm3_rating']]) if (x[k] != null && isFinite(x[k])) FP_S1M[m].set(n, +x[k]);
    const rb = Math.max(...['1v1', '2v2', '3v3'].map((m) => (FP_S1M[m].has(n) ? FP_S1M[m].get(n) : -Infinity))); if (isFinite(rb)) FP_S1B.set(n, rb); }
  // A missing value counts as one standard deviation below the average of the drivers given (never below 0)
  const impOf = (MAP, el) => { const v = el.map((p) => MAP.get(p)).filter((x) => x != null), mu = avg(v); return Math.max(0, mu - Math.sqrt(avg(v.map((x) => (x - mu) ** 2)))); };
  for (const x of arr(FP.tourn)) { const n = nm(x.player); if (!FP_TITLES.has(n)) FP_TITLES.set(n, x.titles || 0); }

  // ---------- Every ranked match, each driver's own numbers ----------
  // d: [name, alliance r/b, robot, points, shots made, shots taken, blocks (in the snapshot, not used), fed (passes), launched, fouls, MVP, left]
  const ALL = [];
  for (const x of MATCHES) {
    const k = K[x.m]; if (!k || !Array.isArray(x.d) || x.d.length !== 2 * k) continue;
    const dd = x.d.map((d) => { const c = d.slice(); c[0] = nm(c[0]); return c; });
    const red = dd.filter((d) => d[1] === 'r'), blue = dd.filter((d) => d[1] === 'b'); if (red.length !== k || blue.length !== k) continue;
    const yA = num(x.r) ?? red.reduce((s, d) => s + (d[3] || 0), 0), yB = num(x.b) ?? blue.reduce((s, d) => s + (d[3] || 0), 0);
    // dead: one side scored almost nothing (under 100 points a driver), so someone wasn't really playing (AFK or gone
    // without being marked as leaving). Like a game with a leaver: the result counts, the stats don't.
    ALL.push({ id: x.id, at: x.at, m: x.m, A: red.map((d) => d[0]), B: blue.map((d) => d[0]), yA, yB, r: yA > yB ? 1 : yA < yB ? 0 : 0.5,
      TA: red.map((d) => (d[2] == null ? null : String(d[2]))), TB: blue.map((d) => (d[2] == null ? null : String(d[2]))), left: dd.some((d) => d[11]), dead: Math.min(yA, yB) < 100 * k, d: dd });
  }
  const FEDN = ALL.filter((g) => g.d.some((d) => d[7] != null)).length;
  // Drivers listed: the official boards, every tournament driver, and anyone with 15+ ranked matches here
  const cnt = new Map(); for (const g of ALL) for (const p of [...g.A, ...g.B]) cnt.set(p, (cnt.get(p) || 0) + 1);
  const LISTED = new Set([...OFF.keys(), ...arr(L.events).flatMap((e) => arr(e.drivers).map((d) => nm(d[0]))), ...[...cnt].filter(([, n]) => n >= 15).map(([p]) => p)]);

  // ---------- The model, built from matches before `cutoff` (Infinity = all; a backtest uses an earlier cutoff) ----------
  const gameW = (pf) => clamp(1 - 0.95 * (pf - 0.8) / 0.15, 0.05, 1), LAM = 1.5;
  // Defense on the 99 scale, the way Madden rates a "lower is better" number like a 40-yard dash: the best defender gets
  // 99 and everyone else is compared with them. allowed = share of an opponent's normal points they still score against
  // you (base = the points one driver normally scores in that mode); rating = 99 x best's allowed / yours. That's about 1
  // point lower for every 1% of an opponent's normal points a driver takes away less than the best.
  // Not playing: after `ig` free days, every extra day costs more than the last (the 1st extra day `ip` OVR, the 2nd
  // 2 x ip, the 3rd 3 x ip, ...), up to `ic` off in all, since the longer someone is away the less their last matches
  // say about them now. It's gone the moment they play again.
  const penOf = (days) => { if (days == null) return 0; const k = Math.max(0, Math.floor(days) - W.ig); return Math.min(W.ic, W.ip * k * (k + 1) / 2); };
  // Win rate bonus: win rate over the matches that count, pulled toward 50% for few matches (as if 5 more were split
  // evenly), worth `wr` OVR for every 10% above 50% (or taken off below it)
  const wrSm = (w, l) => (w + 2.5) / (w + l + 5), wrBonus = (s) => (W.wr || 0) * (s - 0.5) * 10;
  // Season 1 rating bonus: `tb` OVR for every 100 rating points above the average ranked driver's (or taken off below it)
  const s1Bonus = (rating, mid) => (W.tb || 0) * (rating - mid) / 100;
  const held99 = (v, top, base) => { if (!(base > 0)) return 50; const al = (x) => Math.max(0.05, 1 - x / base); return clamp(99 * al(top) / al(v), 1, 99); };
  // Points held down (Defense) and robots, worked out from every match at once. Each alliance's score = the normal level
  // + its drivers' scoring and their robots' scoring - the other side's defense and their robots' defense. So a driver's
  // defense is how many fewer points opponents score against them than those opponents (on those robots) normally do,
  // and a robot that's hard to score against doesn't make its driver look like a better defender. A driver's numbers
  // come only from the matches that count for them (use: their newest ones), but apply everywhere they played. Pulled
  // toward average for few matches. Centered, so 0 = what the average driver or robot does.
  // eqs: [{ y: alliance score, base: normal score, plus: its drivers, minus: the other side, pr / mr: their robots, use(p) }]
  function fitHeld(eqs) {
    const c = new Map(), d = new Map(), q = new Map(), qd = new Map(), P = new Map(), N = new Map(), R = new Map(), RD = new Map();
    const add = (map, p, e, own) => { let x = map.get(p); if (!x) map.set(p, (x = [[], []])); x[0].push(e); if (own) x[1].push(e); };
    const addR = (map, list, e) => { const cn = new Map(); for (const r of list || []) if (r != null) cn.set(r, (cn.get(r) || 0) + 1); for (const [r, n] of cn) { if (!map.has(r)) map.set(r, []); map.get(r).push([e, n]); } };
    for (const e of eqs) { e.res = e.y - e.base; for (const p of e.plus) add(P, p, e, e.use(p)); for (const p of e.minus) add(N, p, e, e.use(p)); addR(R, e.pr, e); addR(RD, e.mr, e); }
    for (let it = 0; it < 60; it++) {
      for (const [p, [all, own]] of P) { if (!own.length) continue; const o = c.get(p) || 0; let s = 0; for (const e of own) s += e.res + o; const v = s / (own.length + 3), dl = v - o; if (dl) { for (const e of all) e.res -= dl; c.set(p, v); } }
      for (const [r, es] of R) { const o = q.get(r) || 0; let s = 0, w = 0; for (const [e, n] of es) { s += (e.res + n * o) * n; w += n * n; } const v = s / (w + 2), dl = v - o; if (dl) { for (const [e, n] of es) e.res -= n * dl; q.set(r, v); } }
      // (defense: each game counts by its weight w, so games against better players count more; see strengthW)
      for (const [p, [all, own]] of N) { if (!own.length) continue; const o = d.get(p) || 0; let s = 0, sw = 0; for (const e of own) { const w = e.w ?? 1; s += w * (e.res - o); sw += w; } const v = -s / (sw + 6), dl = v - o; if (dl) { for (const e of all) e.res += dl; d.set(p, v); } }
      for (const [r, es] of RD) { const o = qd.get(r) || 0; let s = 0, w = 0; for (const [e, n] of es) { s += (e.res - n * o) * n; w += n * n; } const v = -s / (w + 2), dl = v - o; if (dl) { for (const [e, n] of es) e.res += n * dl; qd.set(r, v); } }
    }
    let ds = 0, dn = 0; for (const [p, [all]] of N) { ds += (d.get(p) || 0) * all.length; dn += all.length; }
    const dm = dn ? ds / dn : 0, uses = (es) => es.reduce((x, [, k2]) => x + k2, 0);
    const cen = (map, val) => { let s = 0, n = 0; for (const [r, es] of map) { const k2 = uses(es); s += (val.get(r) || 0) * k2; n += k2; } return n ? s / n : 0; }, qm = cen(R, q), qdm = cen(RD, qd);
    let cs = 0, cn = 0; for (const [p, [all]] of P) { cs += (c.get(p) || 0) * all.length; cn += all.length; } const cmid = cn ? cs / cn : 0;
    // def: points held down; off: points added (how many more points a driver's side scores with them than normal)
    const out = new Map(); for (const [p, [, own]] of N) out.set(p, { n: own.length, def: (d.get(p) || 0) - dm, off: (c.get(p) || 0) - cmid });
    out.robots = new Map([...R].map(([r, es]) => [r, { q: (q.get(r) || 0) - qm, qd: (qd.get(r) || 0) - qdm, n: uses(es) }]));
    return out;
  }
  function build(cutoff) {
    const S = { RG: { '1v1': [], '2v2': [], '3v3': [] }, SB: { '1v1': new Map(), '2v2': new Map(), '3v3': new Map() }, USE: { '1v1': new Map(), '2v2': new Map(), '3v3': new Map() } };
    // Only Season 2 matches count, and of those each driver's newest `win` in each mode (their window; fewer if they've
    // played fewer since Season 2 began), so ratings show how good they are now. A match still counts for every driver
    // who has it in their window. Also: each driver's last ranked match time, and every ranked match they have here
    // (for games played: the 100-game rule and the track record).
    S.WIN = new Map(); S.LAST = new Map(); S.asOf = 0; S.TOT = new Map();   // TOT: every ranked match a driver has here
    S.LASTM = {}; S.TOTM = {};   // the same per mode: last match in that mode, matches in that mode (for the mode tabs)
    for (const m of MODES) {
      const seen = new Map(), lastM = (S.LASTM[m] = new Map()), totM = (S.TOTM[m] = new Map());
      for (const g of ALL.filter((x) => x.m === m && x.at < cutoff).sort((a, b) => b.at - a.at)) {
        const set = new Set();
        for (const p of [...g.A, ...g.B]) { const c = seen.get(p) || 0; if (c < W.win && g.at >= S2START) { set.add(p); seen.set(p, c + 1); } if (!(S.LAST.get(p) >= g.at)) S.LAST.set(p, g.at); S.TOT.set(p, (S.TOT.get(p) || 0) + 1);
          if (!(lastM.get(p) >= g.at)) lastM.set(p, g.at); totM.set(p, (totM.get(p) || 0) + 1); }
        S.WIN.set(g, set); if (g.at > S.asOf) S.asOf = g.at;
      }
    }
    const inWin = (g, p) => { const s = S.WIN.get(g); return !!s && s.has(p); };
    for (const g of ALL) {
      if (!(g.at < cutoff)) continue;
      const set = S.WIN.get(g); if (!set || !set.size) continue;   // nobody's newest matches
      S.RG[g.m].push(g);
      if (g.left || g.dead) continue;   // someone left or wasn't really playing: the result counts, the stats don't
      for (const d of g.d) { if (!set.has(d[0])) continue;
        const s = S.SB[g.m].get(d[0]) || { n: 0, pts: 0, blk: 0, made: 0, shots: 0, nf: 0, fed: 0, launched: 0, games: [] };
        s.n++; s.pts += d[3] || 0; s.blk += d[6] || 0; s.made += d[4] || 0; s.shots += d[5] || 0; if (d[7] != null) { s.nf++; s.fed += d[7]; s.launched += d[8] || 0; }
        s.games.push([d[3] || 0, d[7], d[2] == null ? null : String(d[2]), d[1] === 'r' ? g.B : g.A, d[6] || 0]); S.SB[g.m].set(d[0], s);   // [points, passes, robot, opponents, blocks]
        if (d[2] != null) { if (!S.USE[g.m].has(d[0])) S.USE[g.m].set(d[0], new Map()); const u = S.USE[g.m].get(d[0]); u.set(String(d[2]), (u.get(String(d[2])) || 0) + 1); } }
    }
    // Wins and losses per mode (every match, leavers included)
    S.WL = { '1v1': new Map(), '2v2': new Map(), '3v3': new Map() };
    for (const m of MODES) for (const g of S.RG[m]) for (const [side, won] of [[g.A, g.r], [g.B, 1 - g.r]]) for (const p of side) { if (!inWin(g, p)) continue; const x = S.WL[m].get(p) || [0, 0]; if (won === 1) x[0]++; else if (won === 0) x[1]++; S.WL[m].set(p, x); }
    // Tournaments: points per match compared with the rest of each event, and every game's result
    S.TZ = new Map(); S.TG = []; S.TEV = new Map(); S.TP = new Map(); const TEQ = [];
    for (const e of arr(L.events)) {
      if (!(Date.parse(e.date) < cutoff)) continue;
      // Points held down in tournaments: the same fit as ranked, each event against its own normal score (no robots in
      // tournament data). Games where the two sides had different numbers of drivers (a bot filled in) are skipped.
      const tg = arr(e.games).filter((g) => arr(g[0]).length && arr(g[0]).length === arr(g[1]).length && Array.isArray(g[2]) && isFinite(g[2][0]) && isFinite(g[2][1]));
      const tmu = avg(tg.flatMap((g) => [g[2][0], g[2][1]]));
      for (const g of tg) { const A = arr(g[0]).map(nm), B = arr(g[1]).map(nm), use = () => true;
        TEQ.push({ y: g[2][0], base: tmu, plus: A, minus: B, use }, { y: g[2][1], base: tmu, plus: B, minus: A, use }); }
      const rows = arr(e.drivers).filter((r) => r[1] > 0 && r[3] != null);
      if (rows.length >= 4) {
        const [mp, sp] = msd(rows.map((r) => r[3]));
        for (const r of rows) { const n = nm(r[0]), t = S.TZ.get(n) || { zs: 0, n: 0, pts: 0 };
          t.zs += r[1] * (r[3] - mp) / sp; t.n += r[1]; t.pts += r[1] * r[3]; S.TZ.set(n, t); }
      }
      for (const g of arr(e.games)) { const A = arr(g[0]).map(nm), B = arr(g[1]).map(nm); if (!A.length || !B.length || !g[3]) continue;
        S.TG.push({ A, B, r: g[3] === 'a' ? 1 : g[3] === 'b' ? 0 : 0.5 });
        for (const n of [...A, ...B]) { if (!S.TEV.has(n)) S.TEV.set(n, new Set()); S.TEV.get(n).add(e.parent || e.id); } }
      // Each driver's points in every tournament game, compared with that event's average driver (scoring levels differ
      // between events)
      const dg = arr(e.games).flatMap((g) => arr(g[5])).filter((d) => d[2] != null), muE = avg(dg.map((d) => d[2])) || 1;
      for (const d of dg) { const n = nm(d[0]), t = S.TP.get(n) || { n: 0, rel: 0 }; t.n++; t.rel += d[2] / muE; S.TP.set(n, t); }
    }
    // Results vs opponents (the doc's opponent and teammate OVR), one rating per mode and one for tournaments. Chance a
    // side wins = 1 / (1 + e^-(difference between the two sides' average ratings)): teammates are in your side's average,
    // so a win with weak teammates over a strong team is worth the most. Sliding scale: the worse the opponents, the less a
    // game means (full weight up to 80% expected, down to 5% at 95%+), so farming weak players adds almost nothing.
    S.RRG = [];
    // (win: the drivers this match counts for - only their newest matches move their rating; tournaments count for all)
    for (const m of MODES) for (const g of S.RG[m]) if (g.r !== 0.5) S.RRG.push({ A: g.A, B: g.B, r: g.r, m, at: g.at, win: S.WIN.get(g) });
    for (const g of S.TG) if (g.r !== 0.5) S.RRG.push({ A: g.A, B: g.B, r: g.r, m: 'tour', win: null });
    const counts = (g, p) => !g.win || g.win.has(p);
    S.TH = {};
    for (const c of CTX) {
      const G = S.RRG.filter((g) => g.m === c), T = new Map(), th = (p) => T.get(p) || 0, sideS = (X) => X.reduce((s, p) => s + th(p), 0) / X.length;
      for (let rep = 0; rep < 4; rep++) {
        for (const g of G) { const pA = 1 / (1 + Math.exp(-(sideS(g.A) - sideS(g.B)))); g.w = rep ? gameW(Math.max(pA, 1 - pA)) : 1; }
        for (let it = 0; it < (rep ? 40 : 100); it++) {
          const grad = new Map(), hw = new Map();
          for (const g of G) { const e = g.w * (g.r - 1 / (1 + Math.exp(-(sideS(g.A) - sideS(g.B)))));
            for (const p of g.A) { if (!counts(g, p)) continue; grad.set(p, (grad.get(p) || 0) + e / g.A.length); hw.set(p, (hw.get(p) || 0) + g.w); }
            for (const p of g.B) { if (!counts(g, p)) continue; grad.set(p, (grad.get(p) || 0) - e / g.B.length); hw.set(p, (hw.get(p) || 0) + g.w); } }
          for (const [p, gr] of grad) T.set(p, th(p) + 0.8 * (gr - LAM * th(p)) / (hw.get(p) / 4 + LAM));
        }
      }
      for (const g of G) g.pA = 1 / (1 + Math.exp(-(sideS(g.A) - sideS(g.B))));
      S.TH[c] = T;
    }
    S.thOf = (c, p) => S.TH[c].get(p) || 0; S.sideOf = (c, X) => X.reduce((s, p) => s + S.thOf(c, p), 0) / X.length;
    // Points held down count more against better players (dw): each game's points held down counts dw^z times as much,
    // z = how far the scorers' results rating (above) is above the average driver's, in standard deviations, capped at
    // ±2. With dw = 2: a game against a much better player (about the top 2%) counts 4×, a better one (top 16%) 2×, an
    // average one 1×, a weaker one ½×, a much weaker one ¼×.
    const strengthW = (T, pool) => { const v = pool.map((p) => T.get(p) || 0), mu = avg(v), sd = Math.sqrt(avg(v.map((x) => (x - mu) ** 2))) || 1;
      return (X) => (W.dw > 0 && W.dw !== 1 && X.length ? Math.pow(W.dw, clamp((avg(X.map((p) => T.get(p) || 0)) - mu) / sd, -2, 2)) : 1); };
    // Robots and points held down (see fitHeld), per mode. Matches where someone left early are skipped here.
    S.FIT = {};
    for (const m of MODES) {
      const games = S.RG[m].filter((g) => !g.left && !g.dead), mean = avg(games.flatMap((g) => [g.yA, g.yB])), eqs = [];
      const wOf = strengthW(S.TH[m], [...S.SB[m]].filter(([, s]) => s.n >= 10).map(([p]) => p));
      for (const g of games) { const set = S.WIN.get(g), use = (p) => set.has(p);
        eqs.push({ y: g.yA, base: mean, plus: g.A, pr: g.TA, minus: g.B, mr: g.TB, use, w: wOf(g.A) }, { y: g.yB, base: mean, plus: g.B, pr: g.TB, minus: g.A, mr: g.TA, use, w: wOf(g.B) }); }
      S.FIT[m] = fitHeld(eqs); S.FIT[m].base = mean / K[m];   // base: the points one driver normally scores here
    }
    // Points held down in tournaments, the same way (against better tournament players counts more)
    const wTour = strengthW(S.TH.tour, [...S.TP].filter(([, t]) => t.n >= 5).map(([p]) => p));
    for (const e of TEQ) e.w = wTour(e.plus);
    S.TFIT = fitHeld(TEQ); S.TFIT.base = avg(TEQ.map((e) => e.y / e.plus.length));
    S.PG = new Map(); S.RRN = {}; for (const c of CTX) S.RRN[c] = new Map();
    for (const g of S.RRG) for (const [X, O, won, ex] of [[g.A, g.B, g.r, g.pA], [g.B, g.A, 1 - g.r, 1 - g.pA]]) for (const p of X) {
      if (!counts(g, p)) continue;
      S.RRN[g.m].set(p, (S.RRN[g.m].get(p) || 0) + g.w);
      if (LISTED.has(p)) { if (!S.PG.has(p)) S.PG.set(p, []); S.PG.get(p).push({ vs: O, with: X.filter((x) => x !== p), won, ex, w: g.w, m: g.m }); } }
    // Each mode's results rating on the OVR scale: 50 = average listed driver, the very best lands around 95
    S.SC = {};
    for (const c of CTX) { const pool = [...LISTED].filter((p) => (S.RRN[c].get(p) || 0) >= 10); if (!pool.length) continue;
      const [mu, sd] = msd(pool.map((p) => S.thOf(c, p))), zTop = Math.max(...pool.map((p) => (S.thOf(c, p) - mu) / sd)); S.SC[c] = { mu, sd, k: Math.min(15, 45 / Math.max(zTop, 1)) }; }
    S.rrScore = (c, p) => (S.SC[c] && (S.RRN[c].get(p) || 0) > 0 ? 50 + S.SC[c].k * (S.thOf(c, p) - S.SC[c].mu) / S.SC[c].sd : null);
    // Who gets ranked: only drivers with at least `ss` games played (every ranked match here + tournament games). Everyone
    // else isn't considered: no place, and never the "99" for a stat. Their matches still count as opponents.
    S.ELIG = new Set([...LISTED].filter((p) => (S.TOT.get(p) || 0) + (S.TP.get(p) ? S.TP.get(p).n : 0) >= W.ss));
    // The same results on the 99 scale: each driver's chance to beat an average listed driver, as a share of the best
    // ranked driver's chance (the best record against opponents in a mode = 99)
    S.RP = {};
    for (const c of CTX) { if (!S.SC[c]) continue; let pool = [...S.ELIG].filter((p) => (S.RRN[c].get(p) || 0) >= 10); if (!pool.length) pool = [...LISTED].filter((p) => (S.RRN[c].get(p) || 0) >= 10); const mu = S.SC[c].mu;
      S.RP[c] = { mu, top: Math.max(...pool.map((p) => 1 / (1 + Math.exp(-(S.thOf(c, p) - mu))))) }; }
    S.rr99 = (c, p) => (S.RP[c] && (S.RRN[c].get(p) || 0) > 0 ? clamp(99 * (1 / (1 + Math.exp(-(S.thOf(c, p) - S.RP[c].mu)))) / S.RP[c].top, 1, 99) : null);
    return S;
  }
  let M = build(Infinity);

  let MROWS = {};   // the 1v1 / 2v2 / 3v3 tabs: each mode ranked on its own
  let ROWS = [], PRED = {}; const ROBO = {}; let FEEDINFO = {};
  // Opponent and teammate OVR (the doc): every decided match compares your side's average OVR (you + your teammates) with
  // the other side's. Beat a higher side and you're rewarded more; lose to a lower side and it costs more. Sliding scale:
  // lopsided games (80%+ expected) count less and less, down to 5% at 95%+, so farming weaker players adds almost nothing.
  // The total is a reward or penalty of up to ±`ob` OVR on top of driver actions; repeated a few times so it settles.
  function oppAdjust(games, base, counts) {
    let adj = new Map(), det = new Map();
    for (let it = 0; it < 4; it++) {
      const ovr = (p) => base(p) + (adj.get(p) || 0), R = new Map(), N = new Map(), last = it === 3; if (last) det = new Map();
      for (const g of games) {
        if (g.r === 0.5) continue;
        const sA = avg(g.A.map(ovr)), sB = avg(g.B.map(ovr)), E = 1 / (1 + Math.exp(-(sA - sB) / 8)), w = gameW(Math.max(E, 1 - E));
        for (const [X, O, won, ex] of [[g.A, g.B, g.r, E], [g.B, g.A, 1 - g.r, 1 - E]]) for (const p of X) {
          if (!counts(g, p)) continue;
          R.set(p, (R.get(p) || 0) + w * (won - ex)); N.set(p, (N.get(p) || 0) + w);
          if (last && LISTED.has(p)) { if (!det.has(p)) det.set(p, []); det.get(p).push({ vs: O, with: X.filter((x) => x !== p), won, ex, w }); }
        }
      }
      const nx = new Map(); for (const [p, r] of R) nx.set(p, W.ob * clamp(2 * r / (N.get(p) + 10), -1, 1)); adj = nx;
    }
    return { adj, det };
  }

  function compute() {
    const per = new Map(); const get = (p) => { if (!per.has(p)) per.set(p, { modes: {} }); return per.get(p); };
    FEEDINFO = {};
    // Scoring's track record: the data that backs up the eye-test list best on list drivers it wasn't tuned on (and
    // leaves Defense alone). First Pick's Season 1 OVR 50%, ranked games played 33%, tournament titles 17%,
    // each out of 99 (the best ranked driver = 99). A driver with no Season 1 record counts as one standard deviation
    // below the Season 1 average. Scoring = points (W.tr% less) + track record (W.tr%).
    const TR = new Map();
    if (FP_S1.size && W.tr > 0) {
      // (a driver with no Season 1 record counts as one standard deviation below the Season 1 average)
      const el = [...M.ELIG], i1 = impOf(FP_S1, el), s1 = (p) => (FP_S1.has(p) ? FP_S1.get(p) : i1), top = (f) => Math.max(0, ...el.map(f)) || 1;
      const tS = top(s1), tG = top((p) => M.TOT.get(p) || 0), tT = top((p) => FP_TITLES.get(p) || 0);
      const a1 = W.t1 ?? 3, aG = W.tg ?? 2, aT = W.tt ?? 1, aS = (a1 + aG + aT) || 1;   // (the 50 / 33 / 17 split)
      for (const p of LISTED) TR.set(p, { v: (a1 * 99 * s1(p) / tS + aG * 99 * (M.TOT.get(p) || 0) / tG + aT * 99 * (FP_TITLES.get(p) || 0) / tT) / aS, s1: FP_S1.get(p), titles: FP_TITLES.get(p) || 0 });
    }
    const trOf = (p) => (TR.has(p) ? TR.get(p).v : null);
    for (const m of MODES) {
      const F = M.FIT[m]; if (!F || !F.size) continue;
      // Robots: points and passes are compared with what that robot normally does
      const RQ = F.robots || new Map(), rq = (t) => (t != null && RQ.has(t) ? RQ.get(t).q : 0);
      const avgBy = (idx) => { const R = new Map(); let s0 = 0, n0 = 0; for (const s of M.SB[m].values()) for (const gm of s.games) { const v = gm[idx]; if (v == null) continue; s0 += v; n0++; const t = gm[2]; if (t == null) continue; const x = R.get(t) || [0, 0]; x[0] += v; x[1]++; R.set(t, x); } const mu = n0 ? s0 / n0 : 0; return { R, mu, adj: (t) => { const x = t != null && R.get(t); return x ? (x[0] - mu * x[1]) / (x[1] + 10) : 0; } }; };
      const FD = avgBy(1);
      ROBO[m] = { pts: RQ, fed: new Map([...FD.R].map(([t, [s2, n2]]) => [t, { f: s2 / n2, n: n2 }])) };
      // Every stat is out of 99 like Madden: the best driver in this mode (10+ matches) gets 99 and everyone else is
      // compared with them. Few matches are pulled toward the mode's normal, so 2 lucky games can't make anyone the best.
      //   Scoring  = points per match, compared with what their robot normally scores and the defense they faced; share
      //              of the best
      //   Defense  = points held down per match (fitHeld), Madden-style against the best (held99)
      //   Feeding  = passes per match (FRSim's "fed", recorded since Nov 30); share of the best
      // Scoring is judged against the defense faced too: each match's points get back the opponents' points held down
      // (their share for one driver), so tough defenders don't drag a driver down and easy opponents don't lift them
      // (games: [points, passes, robot, opponents])
      const dOf = (o) => { const x = F.get(o); return x ? x.def : 0; }, adjP = (g) => g[0] - rq(g[2]) + (g[3] ? g[3].reduce((t, o) => t + dOf(o), 0) / K[m] : 0);
      let sp = 0, np = 0, sp2 = 0, sfd = 0, nfd = 0;
      for (const s of M.SB[m].values()) for (const g of s.games) { sp += g[0] - rq(g[2]); sp2 += adjP(g); np++; if (g[1] != null) { sfd += Math.max(0, g[1]); nfd++; } }
      const muP = np ? sp / np : 0, muP2 = np ? sp2 / np : 0, muF = nfd ? sfd / nfd : 0;
      const V = new Map();
      for (const [p, s] of M.SB[m]) {
        const f = F.get(p), games = s.games, n = s.n, fg = games.filter((g) => g[1] != null);
        const ptsSum = games.reduce((t, g) => t + g[0] - rq(g[2]), 0), pts2 = games.reduce((t, g) => t + adjP(g), 0), fedSum = fg.reduce((t, g) => t + Math.max(0, g[1]), 0);
        V.set(p, { n, pts: ptsSum / n, raw: s.pts / n, nf: fg.length, rawFed: fg.length ? s.fed / fg.length : null, launched: fg.length ? s.launched / fg.length : null,
          acc: s.shots ? s.made / s.shots : null, def: f ? f.def : 0, off: f ? f.off : 0,
          ptsA: pts2 / n, ptsS: (ptsSum + 3 * muP) / (n + 3), ptsS2: (pts2 + 3 * muP2) / (n + 3), fedS: fg.length ? (fedSum + 5 * muF) / (fg.length + 5) : null });
      }
      // Blocks, in 2v2 and 3v3 only (part of Defense): each match counts as a share of 35 blocks (35 or more =
      // 100%), averaged over the driver's matches and pulled toward the mode's normal for few matches (about 15). Not used in 1v1.
      const team = m !== '1v1', bp = (b) => Math.min(b || 0, 35) / 35;
      if (team) { let sb = 0, nb = 0; for (const s of M.SB[m].values()) for (const g of s.games) { sb += bp(g[4]); nb++; } const muB = nb ? sb / nb : 0;
        for (const [p, s] of M.SB[m]) { const v = V.get(p), bs = s.games.reduce((t, g) => t + bp(g[4]), 0); v.blkS = (bs + 15 * muB) / (s.n + 15); v.rawBlk = s.blk / s.n; v.blkPct = bs / s.n; } }
      // (the 99 for each stat comes from ranked drivers only: 100+ games played and 10+ matches in this mode)
      const pool = [...V].filter(([p, v]) => M.ELIG.has(p) && v.n >= 10).map(([, v]) => v), pl = pool.length ? pool : [...V.values()];
      // (the 99 for points held down and for blocks is set by the anK-th best, so one extreme number can't squash everyone)
      const kth = (f) => (W.anK > 1 ? pl.filter((v) => v.n >= (W.anN || 10)).map(f).sort((a, b) => b - a)[W.anK - 1] : null) ?? Math.max(...pl.map(f));
      const topS2 = Math.max(...pl.map((v) => v.ptsS2)), topD = kth((v) => v.def), topB = team ? kth((v) => v.blkS) : null;
      // Scoring: points per match with robots and the defense faced taken into account, as a share of the best
      // (tested against plain points, "points added" by the whole side, and shot accuracy: this one matched the eye-test
      // list best and picked winners best)
      const scOf = (v) => r99(v.ptsS2, topS2);
      const fpool = [...V].filter(([p, v]) => M.ELIG.has(p) && v.nf >= 5).map(([, v]) => v), topF = fpool.length ? Math.max(...fpool.map((v) => v.fedS)) : null;
      const feedOn = fpool.length >= 20; FEEDINFO[m] = { players: fpool.length, on: feedOn };
      const r99 = (v, top) => (v == null || !top || top <= 0 ? null : clamp(99 * v / top, 1, 99));
      // Mode OVR = driver actions (Scoring 50 / Defense 50 in 1v1, 60 / 40 in 2v2 and 3v3), then the opponent and
      // teammate reward or penalty on top. Defense = points held down; in 2v2 and 3v3, bT% of it is blocks. Passes are left
      // out (fd = 0): FRSim only started recording them on Nov 30, and a few matches with passes pulled good defenders
      // down while drivers with none recorded weren't. With fd = 1 they'd count as a driver builds up matches with passes,
      // up to the doc's feeding share (20 of 55 in 1v1, 20 of 50 in 2v2 and 3v3).
      // Every driver with stats gets an action score here, since opponents' and teammates' OVR is part of the reward or penalty.
      const [ws, wd] = m === '1v1' ? [W.s1, W.d1] : [W.sT, W.dT], ps = m === '1v1' ? 20 / 55 : 20 / 50, bs = team ? clamp((W.bT || 0) / 100, 0, 1) : 0;
      const ACT = new Map();
      for (const [p, v] of V) {
        const scP = scOf(v), tr = trOf(p), sc = tr != null ? (1 - W.tr / 100) * scP + (W.tr / 100) * tr : scP, held = held99(v.def, topD, F.base);
        const fe = feedOn && v.nf ? r99(v.fedS, topF) : null, hw = wd * (1 - ps), wfe = fe != null && W.fd ? wd * ps * v.nf / (v.nf + 5) : 0;
        const deHP = (hw * held + wfe * (fe || 0)) / ((hw + wfe) || 1), blk = team ? r99(v.blkS, topB) : null;
        const de = bs > 0 && blk != null ? (1 - bs) * deHP + bs * blk : deHP;
        ACT.set(p, { sc, scP, tr, de, deHP, held, fe, wfe, hw, blk, bs, act: (ws * sc + wd * de) / ((ws + wd) || 1) });
      }
      const actMu = avg([...ACT].filter(([p]) => M.ELIG.has(p)).map(([, a]) => a.act)) || 50;
      const OPP = oppAdjust(M.RG[m], (p) => (ACT.has(p) ? ACT.get(p).act : actMu), (g, p) => { const s = M.WIN.get(g); return !s || s.has(p); });
      for (const [p, v] of V) {
        if (!LISTED.has(p)) continue;
        const a = ACT.get(p), adj = OPP.adj.get(p) || 0, wl = M.WL[m].get(p) || [0, 0];
        // This mode's win rate bonus (for the mode tab; the overall board uses every mode's matches together): wins over
        // the matches that count (their last 50 here), pulled toward 50% for few matches, `wr` OVR per 10% above 50%
        const wrS = wrSm(wl[0], wl[1]), wrb = wrBonus(wrS);
        const u = M.USE[m].get(p), bots = u ? [...u].sort((x, y) => y[1] - x[1]).slice(0, 3) : [];
        get(p).modes[m] = { n: v.n, w: wl[0], l: wl[1], pts: v.pts, ptsA: v.ptsA, raw: v.raw, nf: v.nf, rawFed: v.rawFed, launched: v.launched, acc: v.acc, def: v.def, hb: F.base,
          bots: bots.map(([t, k2]) => [t, k2, rq(t)]), sc: a.sc, scP: a.scP, tr: a.tr, de: a.de, held: a.held, fe: a.fe, wfe: a.wfe, hw: a.hw, blk: a.blk, bs: a.bs, deHP: a.deHP, rawBlk: v.rawBlk, blkPct: v.blkPct, act: a.act, adj, wrS, wrb, opp: OPP.det.get(p) || [], ovr: clamp(a.act + adj, 1, 99) };
      }
    }
    // Tournaments, the same way: scoring = points per game compared with that event's average driver (the best
    // tournament driver with 8+ games gets 99), defense = points held down in tournament games (Madden-style, best = 99).
    // Then the opponent and teammate reward or penalty on top.
    const [ws, wd] = [W.sT, W.dT], tw = ws + wd || 1, TF = M.TFIT || new Map();
    let tr = 0, tn = 0; for (const t of M.TP.values()) { tr += t.rel; tn += t.n; }
    const muR = tn ? tr / tn : 1, TS = new Map();
    for (const [p, t] of M.TP) { const f = TF.get(p); TS.set(p, { n: t.n, relS: (t.rel + 4 * muR) / (t.n + 4), def: f ? f.def : 0 }); }
    let tpool = [...TS].filter(([p, t]) => M.ELIG.has(p) && t.n >= 8).map(([, t]) => t); if (!tpool.length) tpool = [...TS.values()];
    // (points held down: the anK-th best tournament defender sets the 99, like ranked, so one extreme number can't squash everyone)
    const topTR = Math.max(...tpool.map((t) => t.relS)), topTD = tpool.map((t) => t.def).sort((a, b) => b - a)[Math.max(0, Math.min(tpool.length, W.anK || 1) - 1)];
    const TACT = new Map();
    for (const [p, s] of TS) { const sc = clamp(99 * s.relS / topTR, 1, 99), de = held99(s.def, topTD, TF.base); TACT.set(p, { sc, de, act: (ws * sc + wd * de) / tw }); }
    const tMu = avg([...TACT].filter(([p]) => M.ELIG.has(p)).map(([, a]) => a.act)) || 50;
    const TOPP = oppAdjust(M.TG, (p) => (TACT.has(p) ? TACT.get(p).act : tMu), () => true);
    for (const p of LISTED) {
      const a = TACT.get(p), z = M.TZ.get(p); if (!a) continue;   // tournament OVR needs their points
      const adj = TOPP.adj.get(p) || 0;
      get(p).tour = { n: TS.get(p).n, events: (M.TEV.get(p) || new Set()).size, pts: z ? z.pts / z.n : null, def: TS.get(p).def, hb: TF.base, sc: a.sc, de: a.de, act: a.act, adj, opp: TOPP.det.get(p) || [], ovr: clamp(a.act + adj, 1, 99) };
    }
    // OVR = ranked x 70% + tournaments x 30% (the doc). Ranked = the modes mixed by their shares, a mode counting for less
    // until a driver has played it a few times. A driver missing a part is rated on the part they have.
    const MW = { '1v1': W.m1, '2v2': W.m2, '3v3': W.m3 };
    const pre = [];
    for (const p of LISTED) {
      const x = per.get(p) || { modes: {} };
      let sw = 0, so = 0, ssc = 0, sde = 0, sfe = 0, sfw = 0, sadj = 0, rn = 0, sbk = 0, sbw = 0, ww = 0, wlo = 0;
      for (const m of MODES) { const v = x.modes[m]; if (!v) continue; const wgt = (MW[m] || 0) * v.n / (v.n + 5); sw += wgt; so += wgt * v.ovr; ssc += wgt * v.sc; sde += wgt * v.de; if (v.fe != null) { sfe += wgt * v.fe; sfw += wgt; } if (v.blk != null) { sbk += wgt * v.blk; sbw += wgt; } sadj += wgt * v.adj; ww += v.w; wlo += v.l; rn += v.n; }
      const R = sw ? { ovr: so / sw, sc: ssc / sw, de: sde / sw, fe: sfw ? sfe / sfw : null, blk: sbw ? sbk / sbw : null, adj: sadj / sw, w: ww, l: wlo } : null, t = x.tour || null;
      if (R) pre.push({ p, x, R, t, rn });   // (on the board only with Season 2 ranked matches; tournaments alone don't count)
    }
    // Tournaments count more the more tournament games a driver has (their full 30% from 25 games; the rest stays with
    // ranked), so playing one tournament never hurts more than playing none.
    ROWS = [];
    for (const { p, x, R, t, rn } of pre) {
      const wT = t ? W.tourn * Math.min(1, (t.n || 0) / 25) : 0, wR = W.ranked + (W.tourn - wT) * (R ? 1 : 0);
      const parts = [[R && R.ovr, wR], [t && t.ovr, wT]].filter(([v, w]) => v != null && w > 0), pw = parts.reduce((s, [, w]) => s + w, 0) || 1;
      const blend = (k) => { const ps = [[R && R[k], wR], [t && t[k], wT]].filter(([v, w]) => v != null && w > 0), ww = ps.reduce((s, [, w]) => s + w, 0); return ww ? ps.reduce((s, [v, w]) => s + v * w, 0) / ww : null; };
      const off = OFF.get(p) || {}, offBest = MODES.filter((m) => off[m]).sort((a, b) => off[a].place - off[b].place)[0];
      ROWS.push({ p, raw: parts.reduce((s, [v, w]) => s + v * w, 0) / pw, rankedRaw: R ? R.ovr : null, tourRaw: t ? t.ovr : null, sc: blend('sc'), de: blend('de'), fe: R ? R.fe : null, blk: R ? R.blk : null, ob: blend('adj'), wr: R && R.w + R.l ? R.w / (R.w + R.l) : null, wrS: R ? wrSm(R.w, R.l) : null,
        off: offBest ? off[offBest].place : null, offLabel: offBest ? '#' + off[offBest].place + ' ' + offBest : null, rn, tn: t ? t.n : 0, x, titles: TITLES.get(p) || 0, trk: TR.get(p) || null });
    }
    // Only drivers with at least `ss` games played (every ranked match here + tournament games) are ranked. Everyone
    // else is not considered: no place, and they never set the 99.
    for (const r of ROWS) { r.games = (M.TOT.get(r.p) || 0); r.N = r.games + (M.TP.get(r.p) ? M.TP.get(r.p).n : 0); r.elig = M.ELIG.has(r.p); }
    // Wins against the top 30 (the doc's "beat a higher OVR and you're rewarded more", aimed at the best players): every
    // game a driver played against a side with one of the Lab's top 30 ranked drivers on it, in every mode and in
    // tournaments (only the matches that count for them). Each game compares your side (you, at most at the top-30
    // level, plus your actual teammates) with the other side: a win counts more the stronger the other side is and the
    // weaker your teammates were; a loss costs more the weaker the other side is. So a top driver's record against the
    // top 30 counts in full, and a lower driver who loses to the top 30 loses little. Up to ±`big` OVR. Worked out a few
    // times over, since it can change who is in the top 30.
    for (const r of ROWS) r.big = 0;
    if (W.big > 0) {
      const base0 = new Map(ROWS.map((r) => [r.p, r.raw])), sorted = [...base0.values()].sort((a, b) => a - b), low = sorted[Math.floor(sorted.length / 4)] || 0;
      let bonus = new Map();
      for (let it = 0; it < 3; it++) {
        const cur = (p) => (base0.has(p) ? base0.get(p) + (bonus.get(p) || 0) : low);   // drivers not listed: a low level
        const el = ROWS.filter((r) => r.elig).map((r) => cur(r.p)).sort((a, b) => b - a); if (el.length < 30) break;
        const T = el[29], top = new Set(ROWS.filter((r) => r.elig && cur(r.p) >= T).map((r) => r.p)), toRaw = el[2] / 99, nb = new Map();
        for (const r of ROWS) {
          let s = 0, n = 0; const me = Math.min(cur(r.p), T);
          for (const g of [...Object.values(r.x.modes).flatMap((v) => v.opp || []), ...((W.tourn > 0 && r.x.tour && r.x.tour.opp) || [])]) {   // (tournament games only while tournaments count)
            if (!g.vs.some((o) => top.has(o))) continue;
            const E = 1 / (1 + Math.exp(-(avg([me, ...g.with.map(cur)]) - avg(g.vs.map(cur))) / 8));
            s += g.won - E; n++;
          }
          nb.set(r.p, W.big * clamp(2 * s / (n + 10), -1, 1) * toRaw);
        }
        bonus = nb;
      }
      for (const r of ROWS) { r.big = bonus.get(r.p) || 0; r.raw += r.big; }
    }
    // The two bonuses that back up the eye-test list best on list drivers they weren't tuned on (see the How it works):
    // win rate over every mode's matches that count (against 50%), and the best Season 1 rating in any mode (against the
    // ranked drivers' average; no Season 1 rating = one standard deviation below that average).
    const elR = ROWS.filter((r) => r.elig).map((r) => r.p), s1Imp = impOf(FP_S1B, elR), s1Of = (p) => (FP_S1B.has(p) ? FP_S1B.get(p) : s1Imp), s1Mid = avg(elR.map(s1Of));
    for (const r of ROWS) { r.wrb = r.wrS == null ? 0 : wrBonus(r.wrS); r.s1r = FP_S1B.get(r.p) ?? null; r.s1bb = s1Bonus(s1Of(r.p), s1Mid); r.raw += r.wrb + r.s1bb; }
    // OVR out of 99 like every stat: the #1 ranked driver is 99 and everyone else is a share of their score.
    // Ranked and Tournaments use the same scale so they line up with OVR.
    const scaleOf = (key) => { const L2 = ROWS.filter((r) => r.elig).sort((a, b) => b[key] - a[key]); return 99 / ((L2[0] || { [key]: 99 })[key] || 99); };
    // Not playing costs OVR, for each driver on their own clock: after `ig` days without a ranked match (any mode), every
    // extra day takes `ip` OVR off, stacking up to `ic`, and it stays at that until they play again (then it's gone).
    // The eye-test list counts `eye`% for the ranked drivers on it: list spot k is worth the score of the k-th best ranked
    // driver, so #1 on the list is pulled toward the top score, #10 toward the 10th-best score. Everyone else is unchanged.
    const order = ROWS.filter((r) => r.elig).map((r) => r.raw).sort((a, b) => b - a), we = Math.max(0, Math.min(100, W.eye)) / 100;
    for (const r of ROWS) { r.eye = EYEPOS.get(r.p) || null; if (r.eye && r.elig && we && order.length) { r.eyeTarget = order[Math.min(order.length - 1, r.eye - 1)]; r.raw = (1 - we) * r.raw + we * r.eyeTarget; } }
    const k0 = scaleOf('raw');
    for (const r of ROWS) { const last = M.LAST.get(r.p); r.days = last == null ? null : (M.asOf - last) / 864e5;
      r.pen = penOf(r.days); r.score = r.raw - r.pen / k0; }
    const k99 = scaleOf('score');
    ROWS.sort((a, b) => b.score - a.score);
    let place = 0;
    // (Ranked and Tournaments columns: their own #1 = 99, everyone else a share, like OVR)
    const topOf = (k) => Math.max(...ROWS.filter((r) => r.elig && r[k] != null).map((r) => r[k]), 1), kR = 99 / topOf('rankedRaw'), kT = 99 / topOf('tourRaw');
    for (const r of ROWS) { r.ovr = clamp(r.score * k99, 1, 99); r.bg = r.big * k99; r.wrbD = r.wrb * k99; r.s1bD = r.s1bb * k99; r.ranked = r.rankedRaw == null ? null : clamp(r.rankedRaw * kR, 1, 99); r.tour = r.tourRaw == null ? null : clamp(r.tourRaw * kT, 1, 99); r.rank = r.elig ? ++place : null; }
    // The 1v1 / 2v2 / 3v3 tabs: each mode ranked on its own, the same way as the overall board but with that mode's
    // matches only: the mode's OVR (its Scoring and Defense at your weights, plus the opponents & teammates
    // bonus), plus wins against that mode's top 30, minus not playing that mode, with that mode's #1 at 99. A ranked driver
    // (100+ games played) needs 10+ matches in the mode to get a place there. Ranked matches only (tournament teams mix).
    MROWS = {};
    for (const m of MODES) {
      const L2 = ROWS.filter((r) => r.x.modes[m]).map((r) => ({ r, v: r.x.modes[m] })), okM = (o) => o.r.elig && o.v.n >= 10;
      const base = new Map(L2.map((o) => [o.r.p, o.v.ovr]));
      let bonus = new Map();
      if (W.big > 0) {
        const vals = [...base.values()].sort((a, b) => a - b), low = vals[Math.floor(vals.length / 4)] || 0;
        for (let it = 0; it < 3; it++) {
          const cur = (p) => (base.has(p) ? base.get(p) + (bonus.get(p) || 0) : low);
          const el = L2.filter(okM).map((o) => cur(o.r.p)).sort((a, b) => b - a); if (el.length < 30) break;
          const T = el[29], top = new Set(L2.filter((o) => okM(o) && cur(o.r.p) >= T).map((o) => o.r.p)), nb = new Map();
          for (const o of L2) { let s = 0, n = 0; const me = Math.min(cur(o.r.p), T);
            for (const g of o.v.opp || []) { if (!g.vs.some((x) => top.has(x))) continue; const E = 1 / (1 + Math.exp(-(avg([me, ...g.with.map(cur)]) - avg(g.vs.map(cur))) / 8)); s += g.won - E; n++; }
            nb.set(o.r.p, W.big * clamp(2 * s / (n + 10), -1, 1)); }
          bonus = nb;
        }
      }
      // This mode's win rate bonus and Season 1 rating bonus (that mode's Season 1 rating), like the overall board's
      const s1m = FP_S1M[m], elM = L2.filter(okM).map((o) => o.r.p), impM = impOf(s1m, elM), s1v = (p) => (s1m.has(p) ? s1m.get(p) : impM), midM = avg(elM.map(s1v));
      const extra = new Map(L2.map((o) => [o.r.p, (o.v.wrb || 0) + s1Bonus(s1v(o.r.p), midM)]));
      const raw = (p) => base.get(p) + (bonus.get(p) || 0) + extra.get(p), kk0 = 99 / (Math.max(...L2.filter(okM).map((o) => raw(o.r.p)), 1) || 99);
      const rows = L2.map((o) => { const p = o.r.p, last = M.LASTM[m].get(p), days = last == null ? null : (M.asOf - last) / 864e5, pen = penOf(days);
        return { p, r: o.r, v: o.v, elig: okM(o), big: bonus.get(p) || 0, days, pen, score: raw(p) - pen / kk0 }; });
      const kk = 99 / (Math.max(...rows.filter((x) => x.elig).map((x) => x.score), 1) || 99);
      rows.sort((a, b) => b.score - a.score); let pl = 0;
      for (const x of rows) { const off = (OFF.get(x.p) || {})[m];
        Object.assign(x, { ovr: clamp(x.score * kk, 1, 99), sc: x.v.sc, de: x.v.de, blk: x.v.blk, ob: x.v.adj, wrb: x.v.wrb, wrbD: x.v.wrb * kk, s1r: s1m.get(x.p) ?? null, s1bb: extra.get(x.p) - x.v.wrb, s1bD: (extra.get(x.p) - x.v.wrb) * kk, bg: x.big * kk, wl: x.v.w + x.v.l ? x.v.w / (x.v.w + x.v.l) : null, rec: x.v.w + '-' + x.v.l, off: off ? off.place : null, n: x.v.n, games: M.TOTM[m].get(x.p) || 0, titles: x.r.titles, rank: x.elig ? ++pl : null }); }
      MROWS[m] = rows;
    }
    PRED = predict(M, ROWS, ALL, -Infinity);
  }
  // How often the side with the higher average OVR won (drivers not in the list: their results rating)
  function predict(S, rows, games, after) {
    const OV = new Map(rows.map((r) => [r.p, r.score])), ov = (c, p) => (OV.has(p) ? OV.get(p) : S.rr99(c, p) ?? 40);   // unrounded, so the 99s still differ
    const P = { ok: 0, all: 0, okRR: 0, tOk: 0, tAll: 0 };
    for (const g of games) { if (!(g.at >= after) || g.r === 0.5) continue; const d = avg(g.A.map((p) => ov(g.m, p))) - avg(g.B.map((p) => ov(g.m, p))), d2 = S.sideOf(g.m, g.A) - S.sideOf(g.m, g.B); if (!d) continue;
      P.all++; if ((d > 0) === (g.r === 1)) P.ok++; if ((d2 > 0) === (g.r === 1)) P.okRR++; }
    if (after === -Infinity) for (const g of S.RRG) { if (g.m !== 'tour') continue; const d = avg(g.A.map((p) => ov('tour', p))) - avg(g.B.map((p) => ov('tour', p))); if (!d) continue; P.tAll++; if ((d > 0) === (g.r === 1)) P.tOk++; }
    return P;
  }
  // Backtest: build everything from matches before the last `hours`, then check winners of the matches after it
  function backtest(hours) {
    const lastAt = ALL.reduce((mx, g) => Math.max(mx, g.at || 0), 0), cut = lastAt - hours * 3600e3, keep = M;
    M = build(cut); compute(); const res = predict(M, ROWS, ALL, cut); M = keep; compute();   // back to the full model
    return { hours, games: res.all, full: res.all ? res.ok / res.all : null, results: res.all ? res.okRR / res.all : null };
  }

  // ---------- Page ----------
  const COLS = [['rank', '#', 1], ['p', 'Driver', 0], ['ovr', 'OVR', 1], ['ranked', 'Ranked', 1], ['tour', 'Tournaments', 1], ['sc', 'Scoring', 1], ['de', 'Defense', 1], ['ob', 'Opp. bonus', 1], ['bg', 'Vs top 30', 1], ['wrb', 'Win rate', 1], ['s1bb', 'Season 1', 1], ['off', 'FRSim place', 1], ['days', 'Last played', 1], ['games', 'Ranked games', 1], ['tn', 'Tourn. games', 1]];
  // Win rate cell: the win rate over the matches that count, and the bonus it gives. Season 1 cell: the Season 1
  // rating used (best of the three modes on the overall board, that mode's in a mode tab) and its bonus.
  const wrCell = (r) => (r.wr == null ? '' : Math.round(100 * r.wr) + '% ') + sg(r.wrbD);
  const s1Cell = (r) => (r.s1r == null ? '<span class="dim">none</span> ' : Math.round(r.s1r) + ' ') + sg(r.s1bD);
  const lastCell = (r) => (r.days == null ? '<span class="dim">—</span>' : (r.days < 1 ? 'today' : Math.floor(r.days) + 'd ago') + (r.pen ? ' <span class="neg">−' + r.pen + '</span>' : ''));
  let sortK = 'ovr', sortD = -1, sel = null;
  const f0 = (v) => (v == null ? '<span class="dim">—</span>' : Math.round(v));
  const sg = (v) => (v == null ? '—' : '<span class="' + (v > 0.5 ? 'pos' : v < -0.5 ? 'neg' : 'dim') + '">' + (v > 0 ? '+' : '') + v.toFixed(1) + '</span>');
  // Points held down, in words: +140 means opponents score 140 fewer points against this driver than they normally do
  // (and the share of a driver's normal points that is)
  const heldTxt = (v, base) => { if (v == null) return '—'; const a = Math.abs(Math.round(v)), pc = base > 0 ? Math.round(100 * Math.abs(v) / base) : null;
    return (v >= 0 ? '+' : '−') + a + ' <span class="dim">(opponents score ' + (pc != null ? pc + '%' : a) + (v >= 0 ? ' less' : ' more') + ' than normal)</span>'; };
  // Which tab the rankings show: 'all' (overall) or one mode, and the columns of a mode tab
  let view = 'all';
  const COLSM = [['rank', '#', 1], ['p', 'Driver', 0], ['ovr', 'OVR', 1], ['sc', 'Scoring', 1], ['de', 'Defense', 1], ['ob', 'Opp. bonus', 1], ['bg', 'Vs top 30', 1], ['wrb', 'Win rate', 1], ['s1bb', 'Season 1', 1], ['wl', 'Record', 1], ['off', 'FRSim place', 1], ['days', 'Last played', 1], ['n', 'Matches counted', 1], ['games', 'Matches in mode', 1]];
  function table() {
    const q = document.getElementById('q').value.trim().toLowerCase(), few = document.getElementById('few').checked;
    const src = view === 'all' ? ROWS : (MROWS[view] || []), cols = view === 'all' ? COLS : COLSM;
    const rows = src.filter((r) => (few || r.elig) && (!q || r.p.toLowerCase().includes(q)))
      .sort((a, b) => { const x = a[sortK], y = b[sortK]; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sortD; });
    document.querySelector('#tbl thead').innerHTML = '<tr>' + cols.map(([k, l, n]) => '<th tabindex="0" data-k="' + k + '"' + (n ? ' class="n"' : '') + (k === sortK ? ' aria-sort="' + (sortD < 0 ? 'descending' : 'ascending') + '"' : '') + '>' + l + '</th>').join('') + '</tr>';
    // Scoring and Defense: each driver's place among ranked drivers (#1 = best) next to the number (one
    // decimal), and the cell shaded from green (best) to red (worst), so close numbers are easy to tell apart
    const placeOf = (k) => { const L2 = src.filter((r) => r.elig && r[k] != null).sort((a, b) => b[k] - a[k]); return new Map(L2.map((r, i) => [r.p, [i + 1, L2.length]])); };
    const PS = placeOf('sc'), PD = placeOf('de');
    const statCell = (r, k, P) => { const v = r[k]; if (v == null) return '<td class="n"><span class="dim">—</span></td>'; const x = P.get(r.p); if (!x) return '<td class="n">' + v.toFixed(1) + '</td>';
      const hue = Math.round(120 * (1 - (x[0] - 1) / Math.max(1, x[1] - 1))); return '<td class="n" style="background:hsla(' + hue + ',65%,45%,.24)" title="#' + x[0] + ' of ' + x[1] + ' ranked drivers">' + v.toFixed(1) + ' <span class="dim">#' + x[0] + '</span></td>'; };
    const name = (r) => '<tr data-p="' + esc(r.p) + '"' + (r.p === sel ? ' class="sel"' : '') + '><td class="n">' + (r.rank ?? '<span class="dim">—</span>') + '</td><td>' + esc(r.p) + (r.titles ? ' <span class="dim" title="Tournament titles">🏆' + (r.titles > 1 ? r.titles : '') + '</span>' : '') + '</td>';
    // a mode tab's row
    const rowMode = (r) => name(r) + '<td class="n ovr">' + f0(r.ovr) + '</td>' + statCell(r, 'sc', PS) + statCell(r, 'de', PD) + '<td class="n">' + sg(r.ob) + '</td><td class="n">' + sg(r.bg) + '</td><td class="n">' + sg(r.wrbD) + '</td><td class="n">' + s1Cell(r) + '</td><td class="n">' + r.rec + ' <span class="dim">' + (r.wl == null ? '' : Math.round(100 * r.wl) + '%') + '</span></td><td class="n">' + (r.off ? '#' + r.off : '<span class="dim">—</span>') + '</td><td class="n">' + lastCell(r) + '</td><td class="n">' + r.n + '</td><td class="n">' + r.games + '</td></tr>';
    document.querySelector('#tbl tbody').innerHTML = view !== 'all' ? rows.map(rowMode).join('') : rows.map((r) => '<tr data-p="' + esc(r.p) + '"' + (r.p === sel ? ' class="sel"' : '') + '><td class="n">' + (r.rank ?? '<span class="dim">—</span>') + '</td><td>' + esc(r.p) + (r.titles ? ' <span class="dim" title="Tournament titles">🏆' + (r.titles > 1 ? r.titles : '') + '</span>' : '') + '</td><td class="n ovr">' + f0(r.ovr) + '</td><td class="n">' + f0(r.ranked) + '</td><td class="n">' + f0(r.tour) + '</td>' + statCell(r, 'sc', PS) + statCell(r, 'de', PD) + '<td class="n">' + sg(r.ob) + '</td><td class="n">' + sg(r.bg) + '</td><td class="n">' + wrCell(r) + '</td><td class="n">' + s1Cell(r) + '</td><td class="n">' + (r.offLabel ? esc(r.offLabel) : '<span class="dim">—</span>') + '</td><td class="n">' + lastCell(r) + '</td><td class="n">' + r.games + (!r.elig ? ' <span class="dim" title="' + r.N + ' games played (ranked + tournament): under ' + W.ss + ', so not ranked">(' + r.N + ' played)</span>' : '') + '</td><td class="n">' + r.tn + '</td></tr>').join('');
    document.getElementById('count').textContent = view === 'all'
      ? rows.length + ' drivers shown' + (few ? '' : ' (drivers with under ' + W.ss + ' games played are not ranked and hidden)') + ' · ' + ROWS.length + ' in the snapshot.'
      : rows.length + ' drivers shown in ' + view + (few ? '' : ' (a place needs ' + W.ss + '+ games played and 10+ ' + view + ' matches; the rest are hidden)') + ' · Season 2 ranked ' + view + ' matches only, each driver\'s last ' + W.win + ' (or all of them if fewer).';
  }
  const bar = (label, v, w, off) => '<div class="part' + (off ? ' off' : '') + '"><span>' + label + (w != null && !off ? ' <span class="dim">· ' + w + '%</span>' : off ? ' <span class="dim">· 0%</span>' : '') + '</span><span class="bar"><i style="width:' + clamp(v ?? 0, 0, 99) + '%"></i></span><span class="pv">' + (off ? '—' : f0(v)) + '</span></div>';
  function detail() {
    const box = document.getElementById('detail'), r = ROWS.find((x) => x.p === sel);
    if (!r) { box.hidden = true; return; }
    const tw = (W.ranked + W.tourn) || 1, sh = (x) => Math.round(100 * x / tw) + '%';
    const off = OFF.get(r.p) || {};
    // Results card: record grouped by the best opponent's current rank, and the biggest wins (all modes)
    // (every match that counted for this driver, from the opponent and teammate reward or penalty: all modes + tournaments)
    const rank = new Map(ROWS.map((x) => [x.p, x.rank])), G2 = [...Object.values(r.x.modes).flatMap((v) => v.opp || []), ...((W.tourn > 0 && r.x.tour && r.x.tour.opp) || [])];
    const grp = [['top 30', 1, 30], ['#31-100', 31, 100], ['#101-300', 101, 300], ['everyone else', 301, 1e9]].map(([lab, lo, hi]) => { const L2 = G2.filter((g) => { const b = Math.min(...g.vs.map((p) => rank.get(p) || 1e6)); return b >= lo && b <= hi; }); return [lab, L2.filter((g) => g.won === 1).length, L2.filter((g) => g.won === 0).length]; });
    const easy = G2.filter((g) => g.ex >= 0.9), seenVs = new Set();
    const upsets = G2.filter((g) => g.won === 1).sort((a, b) => a.ex - b.ex).filter((g) => { const k = g.vs.slice().sort().join(','); if (seenVs.has(k)) return false; seenVs.add(k); return true; }).slice(0, 3);
    const resCard = '<div class="mode"><div class="t"><b>OPPONENTS & TEAMMATES</b><span class="muted">' + G2.length + ' games</span></div><div class="sk">' + sg(r.ob) + '</div>'
      + '<p class="note">Reward or penalty on top of driver actions (up to ±' + W.ob + '): beating a stronger side is worth more, losing to a weaker one costs more; teammates count in 2v2 and 3v3.</p>'
      + '<p class="note">Wins against the top 30: <b>' + sg(r.bg) + '</b> OVR (up to ±' + W.big + ')</p>'      + '<dl class="kv">' + grp.map(([lab, w, l]) => '<dt>vs ' + lab + '</dt><dd>' + (w + l ? w + '-' + l + ' <span class="dim">(' + Math.round(100 * w / (w + l)) + '%)</span>' : '—') + '</dd>').join('')
      + '<dt>Easy games <span class="dim">(90%+ expected, count very little)</span></dt><dd>' + easy.length + '</dd></dl>'
      + (upsets.length ? '<div><h3>Biggest wins</h3><dl class="kv">' + upsets.map((g) => '<dt>vs ' + esc(g.vs.join(', ')) + (g.with.length ? ' <span class="dim">with ' + esc(g.with.join(', ')) + '</span>' : '') + '</dt><dd>' + Math.round(g.ex * 100) + '% chance</dd>').join('') + '</dl></div>' : '') + '</div>';
    const modeCard = (m) => { const v = r.x.modes[m]; if (!v) return ''; const o = off[m];
      const [ws, wd] = m === '1v1' ? [W.s1, W.d1] : [W.sT, W.dT], t3 = ws + wd || 1;
      // Defense's parts and their shares: points held down, blocks (2v2 and 3v3 only), and passes (only if fd is on)
      const bsE = v.bs > 0 && v.blk != null ? v.bs : 0, hp = (v.hw + v.wfe) || 1;
      const dParts = [['points held down', v.held, (1 - bsE) * v.hw / hp], ['passes', v.fe, (1 - bsE) * v.wfe / hp], ['blocks', v.blk, bsE]].filter(([, x, s]) => x != null && s > 0);
      return '<div class="mode"><div class="t"><b>' + m + '</b><span class="muted">' + v.n + ' games · ' + v.w + '-' + v.l + '</span></div><div class="sk">' + f0(v.ovr) + '</div>'
        + (o ? '<p class="note">FRSim: <b>#' + o.place + '</b> · ' + esc(o.rank || '') + ' · ' + o.rating + ' · season ' + o.w + '-' + o.l + (o.d ? '-' + o.d : '') + '</p>' : '')
        + '<div class="parts">' + bar('Driver actions', v.act, null) + '</div><p class="note">Opponents & teammates: ' + sg(v.adj) + '</p>'
        + '<div class="parts">' + bar('Scoring', v.sc, Math.round(100 * ws / t3)) + bar('Defense',v.de, Math.round(100 * wd / t3)) + '</div>'
        + (v.tr != null ? '<p class="note">Scoring = points ' + f0(v.scP) + ' and track record ' + f0(v.tr) + ' (track record is ' + W.tr + '% of it)</p>' : '')
        + (dParts.length > 1 ? '<p class="note">Defense = ' + dParts.map(([lab, x, s]) => lab + ' ' + f0(x) + ' <span class="dim">(' + Math.round(100 * s) + '%)</span>').join(', ') + '</p>' : '')
        + '<dl class="kv"><dt>Points / match</dt><dd>' + Math.round(v.raw) + ' <span class="dim">(' + Math.round(v.ptsA) + ' on an average robot against average defense)</span></dd>'
        + '<dt>Points held down / match</dt><dd>' + heldTxt(v.def, v.hb) + '</dd>'
        + (v.rawBlk != null ? '<dt>Blocks / match</dt><dd>' + v.rawBlk.toFixed(1) + ' <span class="dim">(' + Math.round(100 * v.blkPct) + '% of 35 on average)</span></dd>' : '')
        + '<dt>Passes (fed) / match</dt><dd>' + (v.nf ? v.rawFed.toFixed(1) + ' <span class="dim">(' + v.nf + ' match' + (v.nf === 1 ? '' : 'es') + ')</span>' : '<span class="dim">none recorded yet</span>') + '</dd>'
        + (v.nf ? '<dt>Fuel launched / match</dt><dd>' + Math.round(v.launched) + '</dd>' : '')
        + '<dt>Shot accuracy</dt><dd>' + (v.acc == null ? '—' : Math.round(100 * v.acc) + '%') + '</dd>'        + '<dt>Robots used</dt><dd>' + (v.bots.length ? v.bots.map(([t, k2, qq]) => esc(t) + ' ×' + k2 + ' <span class="dim">(' + (qq >= 0 ? '+' : '') + Math.round(qq) + ')</span>').join(', ') : '—') + '</dd></dl></div>'; };
    const t = r.x.tour;
    const tourCard = t ? '<div class="mode"><div class="t"><b>TOURNAMENTS</b><span class="muted">' + t.events + (t.events === 1 ? ' event ' : ' events ') + '· ' + t.n + ' games</span></div><div class="sk">' + f0(t.ovr) + '</div>'
      + '<div class="parts">' + bar('Driver actions', t.act, null) + '</div><p class="note">Opponents & teammates: ' + sg(t.adj) + '</p>'
      + '<div class="parts">' + bar('Scoring', t.sc, Math.round(100 * W.sT / (W.sT + W.dT))) + bar('Defense',t.de, Math.round(100 * W.dT / (W.sT + W.dT))) + '</div>'
      + '<dl class="kv"><dt>Points / match</dt><dd>' + (t.pts == null ? '—' : Math.round(t.pts)) + '</dd><dt>Points held down / match</dt><dd>' + heldTxt(t.def, t.hb) + '</dd>'
      + '<dt>Titles</dt><dd>' + r.titles + '</dd></dl></div>'
      : '<div class="mode"><div class="t"><b>TOURNAMENTS</b></div><p class="muted">No official tournaments, so this driver is rated on ranked only.</p></div>';
    box.hidden = false;
    box.innerHTML = '<h2>' + esc(r.p) + '</h2><div class="card"><div class="big"><div><span class="k">OVR' + (r.rank ? ' · #' + r.rank : ' · not ranked') + '</span><span class="v">' + f0(r.ovr) + '</span></div><div><span class="k">Ranked · ' + sh(W.ranked) + '</span><span class="v sm">' + f0(r.ranked) + '</span></div><div><span class="k">Tournaments · ' + sh(W.tourn) + '</span><span class="v sm">' + f0(r.tour) + '</span></div>' + (r.offLabel ? '<div><span class="k">Best FRSim place</span><span class="v sm">' + esc(r.offLabel) + '</span></div>' : '')
      + '<div><span class="k">Last ranked match</span><span class="v sm">' + lastCell(r) + '</span></div>'
      + (W.wr ? '<div><span class="k">Win rate · last ' + W.win + ' in each mode</span><span class="v sm">' + (r.wr == null ? '—' : Math.round(100 * r.wr) + '%') + '</span><span class="k">' + sg(r.wrbD) + ' OVR</span></div>' : '')
      + (W.tb ? '<div><span class="k">Best Season 1 rating</span><span class="v sm">' + (r.s1r == null ? 'none' : Math.round(r.s1r)) + '</span><span class="k">' + sg(r.s1bD) + ' OVR</span></div>' : '')
      + (r.trk ? '<div><span class="k">Track record · ' + W.tr + '% of Scoring</span><span class="v sm">' + f0(r.trk.v) + '</span><span class="k">Season 1 OVR ' + (r.trk.s1 == null ? 'none' : Math.round(r.trk.s1)) + ' · ' + r.trk.titles + ' title' + (r.trk.titles === 1 ? '' : 's') + ' · ' + r.games + ' ranked games</span></div>' : '')
      + (!r.elig ? '<div><span class="k">Not ranked: under ' + W.ss + ' games played</span><span class="v sm">' + r.N + '</span></div>' : '') + '<div><button class="btn" id="close">Close</button></div></div>'
      + '<div class="modes">' + MODES.map(modeCard).join('') + tourCard + resCard + '</div></div>';
    document.getElementById('close').onclick = () => { sel = null; detail(); table(); };
  }
  let BT = null;
  function pred() {
    const pc = (a, b) => (b ? Math.round(100 * a / b) + '%' : '—');
    const feed = MODES.map((m) => FEEDINFO[m] && FEEDINFO[m].on ? m + ' on (' + FEEDINFO[m].players + ' drivers)' : m + ' not yet').join(', ');
    document.getElementById('pred').innerHTML = '<div><span class="v">' + (BT ? Math.round(100 * BT.full) + '%' : '…') + '</span><span class="k">New games it never saw' + (BT ? ' (last ' + BT.hours + ' h, ' + BT.games + ' games)' : ' (checking…)') + '</span></div>'
      + '<div><span class="v">' + pc(PRED.ok, PRED.all) + '</span><span class="k">All ranked games used to build it (' + PRED.all + ')</span></div>'
      + '<div><span class="v">' + pc(PRED.tOk, PRED.tAll) + '</span><span class="k">Tournament games (' + PRED.tAll + ')</span></div>'
      + '<div><span class="v">' + ALL.length + '</span><span class="k">Ranked matches from FRSim\'s API</span></div>'
      + '<div><span class="v">' + FEDN + '</span><span class="k">Matches with passes recorded · ' + (W.fd ? 'passes in Defense: ' + feed : 'passes are left out of Defense') + '</span></div>';
  }
  function robots() {
    document.getElementById('robots').innerHTML = MODES.map((m) => { const R = ROBO[m]; if (!R) return '';
      const list = [...R.pts].filter(([, x]) => x.n >= 15).sort((a, b) => b[1].q - a[1].q);
      return '<div class="mode"><div class="t"><b>' + m + '</b><span class="muted">scores · holds down</span></div><dl class="kv">'
        + list.map(([t, x]) => '<dt>' + esc(t) + ' <span class="dim">×' + x.n + '</span></dt><dd>' + sg(x.q).replace(/(\.\d)/, '') + ' <span class="dim">·</span> ' + sg(x.qd).replace(/(\.\d)/, '') + '</dd>').join('') + '</dl></div>'; }).join('');
  }
  function all() { compute(); table(); detail(); pred(); robots(); }
  // Which weights make the board closest to the eye-test list? Tries each weight at a few values while keeping the others,
  // keeps whatever brings the listed drivers closest to their spots (average places off; ties go to more drivers within 3
  // spots), and goes round again. The list itself is switched off while searching, so only the data decides. `only`
  // (optional) limits the check to some of the listed drivers, to test the result on the others. One try at a time with
  // a pause in between, so the page stays usable; progress is in window.LAB_FIT.
  // Only the weights the list may tune: Scoring's track record and its parts, the win rate, opponents & teammates and
  // top-30 bonuses, and the mode mix. Your Scoring / Defense split, Defense itself, tournaments 30%,
  // not playing, last 50 matches and 100 games played stay as set.
  const FIT_GRID = { tr: [25, 50, 75, 90, 100], t1: [0, 1, 2, 3, 4], tb: [0, 0.5, 1, 1.5, 2, 3], tg: [0, 1, 2, 3], tt: [0, 1, 2], wr: [0, 1, 1.5, 2, 2.5, 3, 4],
    ob: [0, 5, 10, 15, 20], big: [0, 5, 10, 15, 20, 30], m1: [10, 25, 40, 60], m2: [20, 40, 60], m3: [15, 35, 55] };
  function listFit(only) { const L2 = ROWS.filter((r) => r.rank && EYEPOS.has(r.p) && (!only || only.has(r.p))); if (!L2.length) return null;
    let off = 0, w3 = 0; for (const r of L2) { const d = Math.abs(r.rank - EYEPOS.get(r.p)); off += d; if (d <= 3) w3++; } return { off: Math.round(100 * off / L2.length) / 100, within3: w3, n: L2.length }; }
  async function fitList(rounds = 2, only = null, grid = FIT_GRID, start = null) {
    const keep = W, st = { done: false, tried: 0, best: null, steps: [] }; window.LAB_FIT = st;
    const pick = (o) => Object.fromEntries(Object.keys(grid).map((k) => [k, o[k]]));
    const score = async (o) => { W = o; compute(); st.tried++; const f = listFit(only); await new Promise((res) => setTimeout(res, 0)); return f; };
    let cur = Object.assign({}, keep, start || {}, { eye: 0 }), best = await score(cur); st.start = best; st.best = { w: pick(cur), fit: best };
    for (let rd = 0; rd < rounds; rd++) for (const [k, vals] of Object.entries(grid)) for (const v of vals) {
      if (v === cur[k]) continue;
      const o = Object.assign({}, cur, { [k]: v }), f = await score(o);
      if (f.off < best.off || (f.off === best.off && f.within3 > best.within3)) { best = f; cur = o; st.best = { w: pick(cur), fit: best }; st.steps.push(k + ' ' + v + ' → ' + f.off); }
    }
    W = keep; compute(); st.done = true; return st.best;
  }
  window.LAB_DEBUG = { ALL, M: () => M, rows: () => ROWS, pred: () => PRED, W: () => W, backtest, fitList,
    // how close the current board is to the list for some listed drivers (or all): average places off, within 3 spots
    listFit: (names) => listFit(names ? new Set(names) : null),
    // How close the board is to the eye-test list: rank correlation among the ranked drivers on it (1 = same order) and
    // the average number of places between a driver's Lab place and their spot on the list
    eye: () => { const L2 = ROWS.filter((r) => r.elig && r.eye).sort((a, b) => a.rank - b.rank), n = L2.length; if (n < 3) return null;
      const er = new Map(L2.slice().sort((a, b) => a.eye - b.eye).map((r, i) => [r.p, i + 1]));
      let d2 = 0, off = 0; L2.forEach((r, i) => { d2 += (i + 1 - er.get(r.p)) ** 2; off += Math.abs(r.rank - r.eye); });
      return { n, rho: Math.round(1000 * (1 - 6 * d2 / (n * (n * n - 1)))) / 1000, placesOff: Math.round(10 * off / n) / 10 }; },
    // Honest check of several weight settings at once: build from older matches, score the newest `hours` of them
    sweep: (hours, variants) => { const lastAt = ALL.reduce((mx, g) => Math.max(mx, g.at || 0), 0), cut = lastAt - hours * 3600e3, keepM = M, keepW = W; M = build(cut);
      const out = variants.map((o) => { W = Object.assign({}, keepW, o); compute(); const r = predict(M, ROWS, ALL, cut);
        // (also: just the games with one of that model's top 30 in them)
        const top = new Set(ROWS.filter((x) => x.rank && x.rank <= 30).map((x) => x.p)), rt = predict(M, ROWS, ALL.filter((g) => [...g.A, ...g.B].some((p) => top.has(p))), cut);
        return { o: JSON.stringify(o), games: r.all, full: Math.round(1000 * r.ok / r.all) / 10, resultsOnly: Math.round(1000 * r.okRR / r.all) / 10, topGames: rt.all, top30: rt.all ? Math.round(1000 * rt.ok / rt.all) / 10 : null }; });
      M = keepM; W = keepW; compute(); return out; },
    // For testing many weight settings fast: ranks({ wr: 2, ... }) re-rates everyone once and returns [driver, place] for
    // the ranked drivers (the page is left on that setting until the next re-rate; call ranks({}) to go back)
    ranks: (o) => { const keep = W; W = Object.assign({}, keep, o); compute(); const out = ROWS.filter((r) => r.rank).map((r) => [r.p, r.rank]); W = keep; return out; },
    // For testing weight settings: try({ rs: 40, ... }) re-rates everyone without saving and returns the rows
    try: (o) => { const keep = W; W = Object.assign({}, keep, o); compute(); const out = { rows: ROWS.map((r) => ({ p: r.p, rank: r.rank, ovr: r.ovr, sc: r.sc, de: r.de })), pred: Object.assign({}, PRED) }; W = keep; compute(); return out; } };

  for (const i of document.querySelectorAll('[data-w]')) {
    i.value = W[i.dataset.w];
    i.addEventListener('input', () => { const v = Number(i.value); if (!isFinite(v) || v < 0) return; const key = i.dataset.w; W[key] = key === 'win' ? Math.max(1, Math.round(v)) : v; localStorage.setItem(WKEY, JSON.stringify(W)); BT = null; clearTimeout(all.t);
      const re = key === 'win' || key === 'ss' || key === 'dw';   // these change which matches and drivers count, or points held down: full rebuild
      all.t = setTimeout(() => { if (re) M = build(Infinity); all(); setTimeout(() => { BT = backtest(48); pred(); }, 50); }, re ? 500 : 150); });
  }
  document.getElementById('reset').onclick = () => { const rebuild = W.win !== DEF.win || W.ss !== DEF.ss || W.dw !== DEF.dw; W = Object.assign({}, DEF); localStorage.removeItem(WKEY); for (const i of document.querySelectorAll('[data-w]')) i.value = W[i.dataset.w]; BT = null; if (rebuild) M = build(Infinity); all(); setTimeout(() => { BT = backtest(48); pred(); }, 50); };
  document.getElementById('q').oninput = table; document.getElementById('few').onchange = table;
  // Tabs: Overall, 1v1, 2v2, 3v3
  document.getElementById('views').onclick = (e) => { const b = e.target.closest('[data-view]'); if (!b) return; view = b.dataset.view;
    for (const x of document.querySelectorAll('#views [data-view]')) x.setAttribute('aria-selected', x === b ? 'true' : 'false');
    if (!(view === 'all' ? COLS : COLSM).some((c) => c[0] === sortK)) { sortK = 'ovr'; sortD = -1; } table(); };
  document.querySelector('#tbl thead').onclick = (e) => { const th = e.target.closest('th'); if (!th) return; const k = th.dataset.k; if (k === sortK) sortD = -sortD; else { sortK = k; sortD = k === 'p' || k === 'rank' || k === 'off' || k === 'days' ? 1 : -1; } table(); };
  document.querySelector('#tbl thead').onkeydown = (e) => { if (e.key === 'Enter') e.target.click(); };
  document.querySelector('#tbl tbody').onclick = (e) => { const tr = e.target.closest('tr'); if (!tr) return; sel = tr.dataset.p; detail(); table(); document.getElementById('detail').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  all();
  setTimeout(() => { BT = backtest(48); pred(); }, 50);   // the honest check runs right after the page shows
})();
