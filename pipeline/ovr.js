/* Driver OVR shared by collection, rescoring and the site. */
(() => {
  // 11: seasons don't matter. One scoring pass over every game from any season; drivers from earlier seasons who are
  // not on a top board now are scored too (carriedDrivers).
  // 12: settings picked to agree with a ranking of the best drivers made by top drivers, as long as predicting game
  // winners got no worse: 2v2 and 3v3 count more, a mode a driver has no score in counts as an average driver, and in
  // ranked a part measured from few games leans more on the FRSim rating. The structure (active / inactive split,
  // windows, opponents, teammates, robots, recency, results) is unchanged.
  // 13: the FRSim rating is no longer part of OVR, and recent games no longer count more (the owner's calls). OVR comes
  // only from scoring, defense, feeding and results. A part measured from few games sits near average (75); missing
  // feeding leaves inactive to defense. Every game in a driver's last 50 / 70 counts the same; results count a bit more.
  // 25: team-mode defense starts from half the driver's defense in their other modes (XDEF_RHO, XDEF_PULL), and the
  // scoring fit's pull toward average is halved (SCORING_PRIOR 2/1).
  // 26: tournaments no longer count toward Overall (the owner's call): Overall is Ranked OVR. Tournament OVR is still
  // rated and shown on its own.
  // 27: one freak game can't make a driver (outlier games are pulled in before the fit is final, CLIP), and the result
  // adjustment needs about 40 games, not 8, to reach full size (RESULT_PULL), so a short lucky run doesn't lift a mode.
  // 28: ranked games from FRSim's match feed before Dec 1 are used even when they never showed up on a top driver's
  // profile (likelyRanked). The game archive only had about half of them, so drivers outside the top profiles were
  // scored on far fewer games than they played.
  // 29: thin evidence counts less (the owner's ask). A mode from few games counts partly as a missing mode in Ranked OVR
  // (MODE_PULL), and players with few games are taken as weak defenders until their games say otherwise (LOW_TARGET), so
  // big scores against random lobbies earn less.
  // 30: old evidence counts against a mode (the owner: inactivity should cost, since everyone keeps improving). A mode
  // OVR loses AGE_PENALTY per day between its games' average time and now, up to AGE_CAP days. Beating a driver a week
  // ago credited you with beating who they are now; next-day predictions were best at 0.5 a day.
  // 31 (logic fix): model 30's age cost pulled every mode about 3-4 under 75, while a missing mode (and the pull on a
  // few-game mode) still aimed near 75, so skipping a mode or playing few games in it helped. The age now counts from the
  // mode's typical age (the median over its board drivers): the field stays near 75 and gaps between drivers are unchanged.
  // 32: each mode OVR leans toward the driver's Ranked OVR (BORROW 0.4 in 1v1, 0.6 in team modes). Holdout checks found
  // a driver's other modes still predicted results after the mode's own OVR (1v1 z +4.7, team +2.3); the modes still
  // average to the same Ranked OVR, so Overall stays put and mode boards and predictions improve.
  // 33: active/inactive 60/40 in 1v1 too. 34: in 1v1 the part of Inactive above 95 counts double (ELITE_DEF).
  // 35 (audit): a mode leans toward the driver's level in the modes they play, not Ranked OVR, which holds missing modes
  // near 75: a 2v2-only driver lost up to 2.6 on the 2v2 board for skipping 1v1 and 3v3. The few-game defense pull
  // fades by games, not rows (team games gave a defender one row per opposing driver, so it faded 2-3 times too fast).
  // 37 (the owner's answers after the David + Tommy merge): tournaments count 30% of Overall again; win strength, the
  // sharpened expected result and feeding are off. Each tied on every test, so the simpler model wins. Each is one
  // setting here (rankedWeight, WIN_WEIGHT, EXPECT_SHARP, inactiveSplit) and can come back by changing it.
  // 38 (the owner: David shouldn't be #1): win strength is back in 2v2 and 3v3 at 25% (WIN_WEIGHT). David's ranked lead
  // came from team-mode points and defense, while BossCamp and EinSteiner3 win more often against the same lineups.
  // 39 (the David + Tommy council, on top of model 38's owner calls): every driver in the games is rated, from 1 game, so
  // the 75 scale is set by all rated drivers, not just the board (a driver the model hadn't rated counted as an average
  // board driver, though most are far weaker). Tommy's capped opponent and teammate bonus replaces the result adjustment
  // in ranked play. A game where one side scored almost nothing counts for the result only. Windows 100 / 200, borrowing
  // 0.5 / 0.7, the few-game pull 3 games, and win strength's scale comes from drivers with a mode board's 20 games.
  const VERSION = 39;
  const MODES = [['1v1', 'm1_'], ['2v2', 'm2_'], ['3v3', 'm3_']];
  const rankedModeWeights = { '1v1': 1 / 3, '2v2': 1 / 3, '3v3': 1 / 3 };
  // Ranked share of Overall; tournaments get the rest. 0.70 until model 26, 1 (no tournaments) in models 26-36, 0.70 again
  // since model 37 (the owner's call: at 30% they agree better with top drivers' list, 80.9% vs 77.4%, and can't change a
  // game prediction).
  const rankedWeight = 0.70;
  // Older ranked games count less (the owner's call, model 22): a game's weight halves every 21 days, counted back from now.
  // This weights the scoring and defense fit, feeding, the result adjustment and win strength. The windows below still keep
  // each driver's most recent games only. 14 and 30 days did no better in the backtest; 7 did worse.
  const RANKED_HALF_LIFE = 21;
  // Tournaments are the exception (model 19): every tournament counts, and its weight halves every 7 days, so the latest
  // one leads without the others dropping out.
  const TOURNAMENT_HALF_LIFE = 7;
  // How many games a measured part needs before it counts as much as the average (75) it starts from. 5 until model 39;
  // 3 since (the council's joint re-tune, with every driver rated: holdout -0.0020 together with the windows, borrowing and
  // win strength settings, the same on odd and even days)
  const PART_PULL = 3;
  // A mode is rated from this many games in the driver's window (5 until model 39). Rating everyone from 1 game puts the
  // 75 scale on all rated drivers and gives new drivers a value instead of the board average: holdout -0.0021, 8 of 10 days.
  const RATE_MIN_GAMES = 1;
  // Results: OVR points for winning more than expected against those opponents with those teammates
  const RESULT_SCALE = 35;
  // Games of results needed before the result adjustment reaches half its full size. 8 until model 27; at 8 a 14-6 run
  // over two days (Sumone, 1v1) was worth +5.9 and put drivers with 11-20 games in the 1v1 top 5. 40 (with CLIP) improved
  // next-day predictions (0.5811 -> 0.5752) and the backtest (3349 -> 3358).
  // Since model 39 RESULT_SCALE and RESULT_PULL are used by tournaments only; ranked play uses OPP_BONUS below.
  const RESULT_PULL = 40;
  // Opponents and teammates in ranked play (model 39, Tommy's way): a game's expected result comes from the two lineups'
  // average OVR (OPP_SPREAD OVR points per logit), each driver earns won - expected, lopsided games count less (full
  // weight up to 80% expected, 5% at 95%+), and the total is worth up to +-OPP_BONUS: OPP_BONUS x (2 x earned /
  // (weight + OPP_PULL)), capped at +-1. Worked out OPP_PASSES times so OVRs and expected results settle together. Beat
  // the sharpened result adjustment alone (holdout -0.0055) and again on the all-driver scale (-0.0015, 7 of 10 days;
  // board-vs-board games -0.0050); sizes 5-15 tie, 20 does worse.
  const OPP_BONUS = 10;
  const OPP_SPREAD = 8;
  const OPP_PULL = 10;
  const OPP_PASSES = 4;
  const gameWeight = (expected) => Math.max(0.05, Math.min(1, 1 - 0.95 * (expected - 0.8) / 0.15));
  // A game where one side scored under this many points a driver (someone AFK or gone) counts for the result, not for
  // scoring, defense or feeding (model 39, Tommy's rule): holdout -0.0013 on the all-driver scale, 8 of 10 days.
  const DEAD_POINTS = 100;
  const deadGame = (g, size) => validScore(g.score) && Math.min(g.score[0], g.score[1]) < DEAD_POINTS * size;
  // What a driver with no Mode OVR counts as in a game prediction (the site's predictor). 75 until model 39; most such
  // drivers are new or rare players, and 72 predicted best on the 10-day holdout (68: +0.0062, 76: +0.0052).
  const UNRATED = 72;
  // How hard the scoring and defense fit pulls a driver toward average (in games), and the robot effects. Scoring: with
  // each driver's own points known in nearly every team game (model 16), a firmer pull costs nothing in a test that
  // replays every real lineup with known values (teammate leak stays about 0) and agrees better with top drivers' list.
  // Defense has no per-driver data, so its pull is a trade: firmer reads defense more accurately overall (2v2 .81 -> .84,
  // 3v3 .69 -> .73 at 2) but shares more of it with regular teammates. 2 is the middle (model 18). Few-game drivers are
  // pulled toward 75 one by one afterwards (PART_PULL), which shares nothing with teammates. Model 25 halved it to 2/1:
  // with team defense starting from each driver's other modes (XDEF_PULL), the light pull no longer leaks defense to
  // regular teammates as much, and predictions and the owner's list both improved.
  const SCORING_PRIOR = { offense: 2, defense: 1, robot: 8 };
  // Ranked fit: for players with few games the pull toward average aims below it, at this share of the average points
  // (offense and defense), fading with their games. Players with few games score well under average, so a random
  // opponent counts as weak until their games say otherwise.
  const LOW_TARGET = { offense: 0, defense: -0.2 };
  const LOW_GAMES = 10;
  // Tournaments: a driver's tournament games are few, so the fit there keeps a light pull
  const TOURNAMENT_PRIOR = { offense: 1, defense: 1 };
  // A tournament OVR from little recent evidence counts less in Overall: its share (none since model 26) is scaled by w / (w + this), where w
  // is the driver's tournament games weighted by recency (ovrWeight: a game 7 days before the latest tournament counts half)
  const TOURNAMENT_PULL = 8;
  // A mode with no score counts this far from average (75) toward the driver's own average in the modes they play
  // (0: counts as 75; 1: counts as their own average). Used in Ranked OVR and Scoring OVR.
  const MISSING_KEEP = 0.3;
  // A mode from few games counts partly as a missing mode in Ranked OVR: its score keeps games / (games + this) of its
  // distance from the missing-mode value (0: every mode counts in full)
  const MODE_PULL = 10;
  // A mode OVR loses this much per day of its games' average age (days from their mean time to now), counting up to
  // AGE_CAP days: the field keeps improving, so older results overstate where a driver stands now
  // A mode OVR leans this share of the way toward the driver's level in the modes they play (playedLevel): one mode's
  // games are a noisy read of a driver, and their level in the other modes predicts that mode's results too. Ranked OVR
  // is built from each mode's own OVR (ownSkill), so Overall doesn't move. Since model 35 a missing mode doesn't pull
  // (Ranked OVR, the target until then, holds missing modes near 75) and a mode from few games pulls little.
  // 0.4 / 0.6 until model 39; 0.5 / 0.7 since (the council's joint re-tune).
  const BORROW = { '1v1': 0.5, '2v2': 0.7, '3v3': 0.7 };
  const AGE_PENALTY = 0.5;
  const AGE_CAP = 30;
  // Since model 31 the age counts from the mode's typical age (center, the median over the mode's board drivers), so the
  // field stays centered near 75 like a missing mode's value: fresher games than usual earn a little, older ones cost
  const ageDays = (gamesAt, asOf) => gamesAt > 0 && asOf > 0 ? Math.min(AGE_CAP, Math.max(0, asOf - gamesAt) / 864e5) : null;
  const ageAdjustment = (gamesAt, asOf, center = 0) => { const d = ageDays(gamesAt, asOf);
    return d == null ? 0 : 0 - round(AGE_PENALTY * (d - Math.min(AGE_CAP, center))) || 0; };
  // How many games of passing data feeding needs to carry half its weight inside inactive
  const FEED_PULL = 10;
  // Each driver's ranked OVR in a mode uses only their most recent games there: 75 in 1v1, 150 in 2v2
  // and 3v3 (model 23, tuned with the backtest; the owner's spec was 50 / 70), counted back from now, from any season. Older games still help rate the other drivers in them, with this
  // driver's current values. 100 / 200 since model 39 (the council's joint re-tune; 50 everywhere did worse).
  const RANKED_WINDOW = { '1v1': 100, '2v2': 200, '3v3': 200 };
  // The owner's spec: active contribution (scoring) and inactive contribution (what a driver does while their hub is
  // inactive: defense and feeding) weigh 50/50 in 1v1 and 60/40 in 2v2 and 3v3. Model 33 (the owner: "change what u see
  // fit"): 1v1 is 60/40 too. Holdout (10 days) 1v1 error 0.5977 -> 0.5941; 70/30 0.6025 and 80/20 0.6172 did worse.
  const actionShares = (mode) => mode === '1v1' ? { active: 0.60, inactive: 0.40 } : { active: 0.60, inactive: 0.40 };
  // Inside inactive, defense and feeding kept the earlier spec's ratio (35:20 in 1v1, 30:20 in team modes) until model 37,
  // which turned feeding off (below). Defense is points prevented: how far opponents score below what they (and their robots) usually would. FRSim's block count
  // doesn't count; a block that costs the other side points is already in points prevented.
  // Elite defense (model 34, the owner: "low level of defense doesn't affect a match that much, but a high level defense
  // really does"): the part of an Inactive score above ELITE_DEF[mode][0] counts ELITE_DEF[mode][1] extra. At 60/40
  // Chromey1714 (1v1 Inactive 116, next best 96.5) won 137 of 201 holdout games against 122 expected. 1v1 above 95 counted
  // double: expected 135, drivers with Inactive 90+ still calibrated (543 won, 548 expected), 1v1 error unchanged (0.5941).
  // Low defense showed no matching softness (drivers under 65 lose more than expected, not less). The same in team modes
  // gained nothing there and put David #1 overall, so it is 1v1 only.
  // Feeding is off since model 37 (the owner's call): passing data only starts Dec 1, so no test can see it yet, and with
  // it off the 10-day holdout is unchanged. Defense is all of inactive. Feeding is still measured and shown. To bring it
  // back: { stops: 35 / 55, feeds: 20 / 55 } in 1v1 and { stops: 30 / 50, feeds: 20 / 50 } in team modes.
  const ELITE_DEF = { '1v1': [95, 1], '2v2': [90, 0], '3v3': [90, 0] };
  const eliteInactive = (mode, v) => v == null ? v : v + ELITE_DEF[mode][1] * Math.max(0, v - ELITE_DEF[mode][0]);
  const inactiveSplit = () => ({ stops: 1, feeds: 0 });
  const actionWeights = (mode) => {
    const s = actionShares(mode), split = inactiveSplit(mode);
    return { points: s.active, stops: s.inactive * split.stops, feeds: s.inactive * split.feeds };
  };
  // Win strength (team modes only, model 21): who wins, adjusted for opponents and teammates. Each driver gets one strength,
  // a team's is its drivers' average, and the gap sets the chance of winning (Bradley-Terry), fit over the games in the
  // drivers' windows. It is put on the OVR scale (75 average, 10 one spread) and mixed into the mode's OVR with this weight.
  // 1v1 keeps its result adjustment alone: there the opponent is the only other driver, which that adjustment already uses.
  // 0.15 in models 23-36, off in model 37 (it tied on every test). 0.25 since model 38 (the owner: David shouldn't be #1;
  // the owner chose more than 15%). Holdout (10 days) error 0.5691 -> 0.5696, team right 77.3% -> 77.2% (15%: 0.5693,
  // 78.0%; 35%: 0.5703, 76.6%); backtest 15 of 17 for all. At 0 the fit doesn't run.
  const WIN_WEIGHT = { '1v1': 0, '2v2': 0.25, '3v3': 0.25 };
  // How hard the win-strength fit pulls a driver toward average (as a prior on the logit scale), so few games stay modest
  const WIN_PRIOR = 1;
  // How sharply the expected result of a game follows the gap between the lineups (1: as the scoring fit predicts). Above 1
  // the level of opponents and teammates counts more: beating a stronger lineup earns more, beating a weaker one less.
  // 2 (model 24, the owner's ask to strengthen it), with RESULT_SCALE 35 so game predictions hold: an upset of a lineup
  // you'd beat 30% of the time earns about 5.5 times what beating one you'd beat 70% of the time does (was 2.3).
  // Off (1) since model 37 (the owner's call: it tied on every test). RESULT_SCALE stays 35, as tested.
  const EXPECT_SHARP = 1;
  // Team-mode defense starting point (model 25). Team defense has no per-driver data, so a driver who always plays with
  // the same strong teammates got a small share of the stops their side made (Chromey1714: 5 points in 3v3 while his
  // opponents scored about 56 under their usual). In 2v2 and 3v3 each driver's defense now starts from XDEF_RHO of their
  // defense in their other modes (fit plainly, weighted by games), worth XDEF_PULL games, and the team games move it from
  // there. A driver with no other-mode defense starts from 0 as before. Tested over 10 days of next-day games: error
  // 0.5860 -> 0.5811, team-mode error 0.5339 -> 0.5128, list agreement 77.2 -> 80.5, backtest 3337 -> 3349. Splitting the
  // side's defense by blocks was tried on top and gained nothing.
  const XDEF_RHO = 0.5;
  const XDEF_PULL = 40;
  const sharpen = (p) => EXPECT_SHARP === 1 || p <= 0 || p >= 1 ? p : 1 / (1 + ((1 - p) / p) ** EXPECT_SHARP);
  const MIN_SPREAD = { points: 50, stops: 25, feeds: 10 };
  const neutral = 75;
  const bounded = (v) => Math.max(40, Math.min(99, v));
  const round = (v) => v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10;
  const observed = (v) => Number.isFinite(v) && v >= 0;
  const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const key = (name) => name.toLowerCase();
  const recency = (at, asOf, halfLife) => Number.isFinite(at) && at > 0 && Number.isFinite(asOf)
    ? 2 ** (-Math.max(0, asOf - at) / (864e5 * halfLife)) : 1;
  const validScore = (score) => Array.isArray(score) && score.length === 2 && score.every(observed);

  function weighted(values) {
    let sum = 0, weight = 0;
    for (const [value, w] of values) {
      if (!Number.isFinite(value) || !Number.isFinite(w) || !(w > 0)) continue;
      sum += value * w;
      weight += w;
    }
    return weight ? sum / weight : null;
  }

  // Places a value among the rated drivers: 75 is their average and 10 points is one spread. Not capped here, so the
  // best drivers stay apart; only the final OVR is held to 40-99.
  function standardize(values, minSpread) {
    if (!values.length) return () => neutral;
    const center = mean(values);
    const spread = Math.max(minSpread, Math.sqrt(mean(values.map((v) => (v - center) ** 2))));
    return (v) => neutral + 10 * (v - center) / spread;
  }

  const robotId = (v) => (typeof v === 'number' || typeof v === 'string' && /^\d+$/.test(v)) &&
    Number.isSafeInteger(Number(v)) && Number(v) > 0 ? String(Number(v)) : null;

  function completeGame(game, size) {
    const { A, B, y } = game;
    return [0, 0.5, 1].includes(y) && Array.isArray(A) && Array.isArray(B) &&
      A.length === size && B.length === size && [...A, ...B].every((n) => typeof n === 'string' && n.trim()) &&
      new Set([...A, ...B].map(key)).size === 2 * size;
  }

  // For each driver, the ids of their last "size" games in this mode (newest first)
  function recentWindows(games, mode, size) {
    const n = Number(mode[0]), byDriver = new Map(), seen = new Set();
    for (const g of games) {
      if (!g.id || seen.has(g.id) || !completeGame(g, n)) continue;
      seen.add(g.id);
      for (const name of [...g.A, ...g.B]) {
        const d = key(name);
        if (!byDriver.has(d)) byDriver.set(d, []);
        byDriver.get(d).push(g);
      }
    }
    const out = new Map();
    for (const [d, list] of byDriver) {
      list.sort((a, b) => (b.at || 0) - (a.at || 0) || String(b.id).localeCompare(String(a.id)));
      out.set(d, new Set(list.slice(0, size).map((g) => g.id)));
    }
    return out;
  }
  // Whether a game counts for this driver (always, when no windows are given)
  const inWindow = (windows, name, id) => !windows || (windows.get(key(name))?.has(id) ?? false);

  // A game from the permanent archive (build/archive/ranked): a/b sides, s score, r result for side a, ra/rb robots
  function archiveGame(r) {
    if (!r || !r.id || !['1v1', '2v2', '3v3'].includes(r.m) || !['win', 'loss', 'draw'].includes(r.r) || !Array.isArray(r.a) || !Array.isArray(r.b)) return null;
    const game = { mode: r.m, A: r.a, B: r.b, y: r.r === 'win' ? 1 : r.r === 'draw' ? 0.5 : 0, at: r.at, id: r.id, score: r.s, archived: true,
      robots: [...r.a.map((x, i) => [x, r.ra?.[i]]), ...r.b.map((x, i) => [x, r.rb?.[i]])].filter(([, t]) => t != null) };
    return completeGame(game, Number(r.m[0])) ? game : null;
  }

  // A match from FRSim's official match feed, stored compactly in build/feed: s = [red total, blue total] and d = drivers as
  // [name, side ('r' or 'b'), robot, points, blocks, fed]. k is 'ranked' for ranked matches (the feed marks them from Dec 1, 2026).
  function feedGame(f) {
    if (!f || !f.id || !['1v1', '2v2', '3v3'].includes(f.m) || !validScore(f.s) || !Array.isArray(f.d)) return null;
    const A = f.d.filter((x) => x[1] === 'r').map((x) => x[0]), B = f.d.filter((x) => x[1] === 'b').map((x) => x[0]);
    const game = { mode: f.m, id: f.id, at: f.at, A, B, score: f.s.slice(), y: f.s[0] > f.s[1] ? 1 : f.s[0] < f.s[1] ? 0 : 0.5, fromFeed: true };
    if (!completeGame(game, Number(f.m[0]))) return null;
    attachFeedStats(game, f);
    return game;
  }

  // Before Dec 1, 2026 the feed doesn't mark ranked matches (k is null). Ranked and private-room matches look the same,
  // except that a room plays the same lineup again within minutes; ranked matchmaking rarely does. On Dec 1 (marked) this
  // kept 94% of ranked matches and let in 60 of 309 room matches; games already in the archive count as ranked anyway.
  // Returns the ids of unmarked matches to treat as ranked.
  const REMATCH_MINUTES = 8;
  function likelyRanked(feed) {
    const lineup = (f) => f.d.map((x) => key(x[0])).sort().join('\n');
    const by = new Map();
    for (const f of feed || []) if (f && f.k == null && Array.isArray(f.d)) {
      const l = f.m + '\n' + lineup(f); if (!by.has(l)) by.set(l, []); by.get(l).push(f);
    }
    const ids = new Set();
    for (const list of by.values()) {
      list.sort((a, b) => a.at - b.at);
      list.forEach((f, i) => {
        const near = (j) => j >= 0 && j < list.length && Math.abs(list[j].at - f.at) < REMATCH_MINUTES * 60000;
        if (!near(i - 1) && !near(i + 1)) ids.add(f.id);
      });
    }
    return ids;
  }

  // Gives game g the score of `other`, the same game from another source (the archive), when g has none: main's
  // collector saves profile games without a score, and the points model skips a game without one. The sides are matched
  // by lineup, and a score that contradicts g's result is not taken. Returns whether it did.
  function fillScore(g, other) {
    if (!g || validScore(g.score) || !other || !validScore(other.score)) return false;
    const names = (side) => (side || []).map(key).sort().join('\n');
    const score = names(g.A) === names(other.A) && names(g.B) === names(other.B) ? other.score
      : names(g.A) === names(other.B) && names(g.B) === names(other.A) ? [other.score[1], other.score[0]] : null;
    if (!score || (g.y === 1 && score[0] < score[1]) || (g.y === 0 && score[0] > score[1])) return false;
    g.score = score;
    return true;
  }

  // Copies a feed match's per-driver points, blocks, passing (fed) and robots onto a game we already have, but only when
  // the lineups and the final score match exactly. Returns whether it did.
  function attachFeedStats(g, f) {
    const red = f.d.filter((x) => x[1] === 'r').map((x) => key(x[0])), blue = f.d.filter((x) => x[1] === 'b').map((x) => key(x[0]));
    const same = (side, names) => side.length === names.length && side.map(key).sort().join('\n') === [...names].sort().join('\n');
    const redIsA = same(g.A, red) && same(g.B, blue);
    if (!redIsA && !(same(g.A, blue) && same(g.B, red))) return false;
    const score = redIsA ? f.s : [f.s[1], f.s[0]];
    if (validScore(g.score) && (g.score[0] !== score[0] || g.score[1] !== score[1])) return false;
    // A game without a score (main's collector saves profile games without one) takes the feed's, unless it contradicts
    // the recorded result; without a score the points model skips the game
    if (!validScore(g.score) && !(g.y === 1 && score[0] < score[1]) && !(g.y === 0 && score[0] > score[1])) g.score = score;
    const list = (i, ok) => f.d.filter((x) => ok(x[i])).map((x) => [x[0], x[i]]);
    g.playerPoints = list(3, observed);
    g.playerBlocks = list(4, (v) => Number.isSafeInteger(v) && v >= 0);
    const fed = list(5, observed);
    if (fed.length) g.playerFed = fed;
    const robots = f.d.filter((x) => robotId(x[2])).map((x) => [x[0], robotId(x[2])]);
    if (robots.length) g.robots = robots;
    return true;
  }

  // Rows of every scored game. A side whose drivers' own points are all known gets one row per driver (the side's total
  // split by those points, each facing the opposing defense shared out); otherwise the side is one row. weightOf(game)
  // gives the game's weight (recency), or 0 to leave it out. With windows, offFit/defFit mark which drivers the game
  // counts for: the others are held at their values from their own recent games.
  function scoreRows(games, mode, weightOf, windows) {
    const size = Number(mode[0]), rows = [], seen = new Set();
    for (const g of games) {
      if (!g.id || seen.has(g.id) || !completeGame(g, size) || !validScore(g.score) || deadGame(g, size)) continue;
      const w = weightOf(g);
      if (!(w > 0)) continue;
      seen.add(g.id);
      const robots = new Map((g.robots || []).map(([n, t]) => [key(n), robotId(t)]));
      const points = new Map((g.playerPoints || []).filter(([, v]) => observed(v)).map(([n, v]) => [key(n), v]));
      const scorer = (n) => [key(n), robots.get(key(n)) || null];
      const fits = (n) => inWindow(windows, n, g.id);
      [[g.A, g.B, g.score[0], 0], [g.B, g.A, g.score[1], 1]].forEach(([own, other, total, side]) => {
        const def = other.map(key), defFit = other.map(fits), split = own.map((n) => points.get(key(n)));
        const sum = split.reduce((a, v) => a + (v ?? 0), 0);
        if (size > 1 && split.every((v) => v != null) && sum > 0) {
          own.forEach((n, i) => rows.push({ game: g.id, side, w, y: total * split[i] / sum, off: [scorer(n)], offFit: [fits(n)], def, defFit, defScale: 1 / size }));
        } else rows.push({ game: g.id, side, w, y: total, off: own.map(scorer), offFit: own.map(fits), def, defFit, defScale: 1 });
      });
    }
    return rows;
  }

  /* Points model fitted on every scored game, teammates and opponents included:
       side total = drivers x average + each driver's scoring + each robot's effect - the opposing drivers' defense.
     A driver's scoring is what they add with an average robot against average defense; their defense is how many points
     opponents score below what those opponents (and their robots) usually would. Ridge priors pull drivers and robots with
     few games toward average. The same fit gives every driver who appears in a game a strength, top 100 or not. */
  // Outlier games (model 27): the ranked fit runs once, then every side's points are pulled to within CLIP spreads of what
  // that fit predicted, and it runs again. One game where an opponent scored 128 against a usual 572 (likely a disconnect)
  // made ben2783's 1v1 defense 155 from 6 games; now such a game counts as a strong game, not a freak one.
  const CLIP = 2;
  function clippedModel(rows, prior = {}, targets = null) {
    const m = scoringModel(rows, prior, targets);
    if (!(CLIP > 0) || !m) return m;
    const yhat = (r) => r.off.length * m.mu + r.off.reduce((s, [d, t]) => s + (m.offense.get(d) ?? 0) + (t ? m.robot.get(t) ?? 0 : 0), 0)
      - (r.defScale ?? 1) * r.def.reduce((s, d) => s + (m.defense.get(d) ?? 0), 0);
    let sq = 0, sw = 0; const p = rows.map((r) => { const h = yhat(r); sq += r.w * (r.y - h) ** 2; sw += r.w; return h; });
    const lim = CLIP * Math.sqrt(sq / sw);
    return scoringModel(rows.map((r, i) => ({ ...r, y: Math.min(p[i] + lim, Math.max(p[i] - lim, r.y)) })), prior, targets);
  }
  function scoringModel(rows, prior = {}, targets = null) {
    const lambda = { ...SCORING_PRIOR, ...prior };
    if (!rows.length) return null;
    const W = rows.reduce((s, r) => s + r.w, 0);
    let mu = rows.reduce((s, r) => s + r.w * r.y / r.off.length, 0) / W;
    const pred = rows.map((r) => r.off.length * mu);
    const terms = { offense: new Map(), robot: new Map(), defense: new Map() };
    // Each term lists its rows as [coefficient, fit]: every row moves the prediction, but a driver's value is fitted only
    // from the rows inside their window (fit). Robots and the average use every row.
    const addTerm = (kind, id, i, c, fit = true) => {
      const list = terms[kind].get(id) ?? new Map();
      const [old] = list.get(i) ?? [0];
      list.set(i, [old + c, fit]);
      terms[kind].set(id, list);
    };
    rows.forEach((r, i) => {
      r.off.forEach(([driver, team], j) => { addTerm('offense', driver, i, 1, r.offFit?.[j] ?? true); if (team) addTerm('robot', team, i, 1); });
      r.def.forEach((driver, j) => addTerm('defense', driver, i, -(r.defScale ?? 1), r.defFit?.[j] ?? true));
    });
    // Every value at once (BiCGSTAB with a diagonal preconditioner): the average, then each driver's scoring, each robot's
    // effect and each driver's defense. Each value's equation uses only the rows it is fitted from (its driver's window),
    // so the system is not symmetric. Solving it fully matters: drivers who always play together settle slowly when solved
    // one at a time, and stopping early leaves more of their shared credit with whoever happens to be solved first.
    const kinds = ['offense', 'robot', 'defense'], ids = [], index = new Map();
    for (const kind of kinds) for (const id of terms[kind].keys()) { index.set(kind + '|' + id, ids.length + 1); ids.push([kind, id]); }
    const size = ids.length + 1, entries = rows.map((r) => [[0, r.off.length, true]]);
    ids.forEach(([kind, id], j) => { for (const [i, [c, fit]] of terms[kind].get(id)) entries[i].push([j + 1, c, fit]); });
    const ridge = new Float64Array(size), diag = new Float64Array(size), b = new Float64Array(size);
    ids.forEach(([kind, id], j) => { ridge[j + 1] = lambda[kind] + (kind === 'defense' && targets?.has(id) ? XDEF_PULL : 0); });
    rows.forEach((r, i) => { for (const [v, c, fit] of entries[i]) if (fit) { diag[v] += r.w * c * c; b[v] += r.w * c * r.y; } });
    ids.forEach(([kind, id], j) => { if (kind === 'defense' && targets?.has(id)) b[j + 1] += XDEF_PULL * targets.get(id); });
    // Low-game target: full for a player with no games in their window, fading as games / (games + LOW_GAMES) grows
    if (prior.low) ids.forEach(([kind, id], j) => { if (!LOW_TARGET[kind]) return;
      // Games, not rows: in team games with each driver's points known, a defender is in one row per opposing driver
      const counted = new Set(); for (const [i, [, fit]] of terms[kind].get(id)) if (fit) counted.add(rows[i].game);
      const n = counted.size;
      b[j + 1] += lambda[kind] * LOW_TARGET[kind] * mu * LOW_GAMES / (n + LOW_GAMES); });
    for (let v = 0; v < size; v++) diag[v] = diag[v] + ridge[v] || 1;
    const predict = (x) => rows.map((r, i) => entries[i].reduce((sum, [v, c]) => sum + c * x[v], 0));
    const apply = (x) => {
      const out = new Float64Array(size), p = predict(x);
      for (let v = 1; v < size; v++) out[v] = ridge[v] * x[v];
      rows.forEach((r, i) => { for (const [v, c, fit] of entries[i]) if (fit) out[v] += r.w * c * p[i]; });
      return out;
    };
    const dot = (a, c) => { let t = 0; for (let v = 0; v < size; v++) t += a[v] * c[v]; return t; };
    const precond = (a) => a.map((t, v) => t / diag[v]);
    // Converged when no value's equation is off by more than 0.001 points
    const done = (res) => res.every((t, v) => Math.abs(t / diag[v]) < 1e-3);
    let x = new Float64Array(size); x[0] = mu;
    const ax = apply(x);
    let r = b.map((t, v) => t - ax[v]);
    const r0 = r.slice();
    let rho = 1, alpha = 1, omega = 1, vv = new Float64Array(size), pp = new Float64Array(size);
    for (let it = 0; it < 2000 && !done(r); it++) {
      const rhoNext = dot(r0, r);
      if (!rhoNext) break;
      const beta = (rhoNext / rho) * (alpha / omega);
      rho = rhoNext;
      pp = pp.map((t, v) => r[v] + beta * (t - omega * vv[v]));
      const y = precond(pp);
      vv = apply(y);
      alpha = rho / dot(r0, vv);
      const h = x.map((t, v) => t + alpha * y[v]), sres = r.map((t, v) => t - alpha * vv[v]);
      if (done(sres)) { x = h; r = sres; break; }
      const z = precond(sres), t = apply(z);
      omega = dot(t, sres) / dot(t, t);
      x = h.map((u, v) => u + omega * z[v]);
      r = sres.map((u, v) => u - omega * t[v]);
      if (!omega) break;
    }
    mu = x[0];
    const value = { offense: new Map(), robot: new Map(), defense: new Map() };
    ids.forEach(([kind, id], j) => value[kind].set(id, x[j + 1]));
    predict(x).forEach((v, i) => { pred[i] = v; });

    // Spread of game margins the model can't explain, used to turn a predicted margin into a win chance. A side can be one
    // row or one row per driver, so margins are side totals.
    const byGame = new Map();
    rows.forEach((r, i) => { if (!byGame.has(r.game)) byGame.set(r.game, [[], []]); byGame.get(r.game)[r.side ?? 0].push(i); });
    const total = (list, f) => list.reduce((s, i) => s + f(i), 0);
    let sq = 0, sw = 0;
    for (const [a, b] of byGame.values()) {
      if (!a.length || !b.length) continue;
      const miss = (total(a, (i) => rows[i].y) - total(b, (i) => rows[i].y)) - (total(a, (i) => pred[i]) - total(b, (i) => pred[i]));
      sq += rows[a[0]].w * miss * miss; sw += rows[a[0]].w;
    }
    const sigma = Math.max(1, Math.sqrt(sw ? sq / sw : 1));
    const logisticScale = sigma * Math.sqrt(3) / Math.PI;

    const drivers = new Map(), defended = new Set();
    const stat = (id) => { if (!drivers.has(id)) drivers.set(id, { pts: 0, base: 0, w: 0, n: 0, dw: 0, dn: 0, split: 0 }); return drivers.get(id); };
    // Each driver's sample: only the games inside their window
    for (const r of rows) {
      r.off.forEach(([driver, team], j) => {
        if (r.offFit && !r.offFit[j]) return;
        const s = stat(driver);
        s.pts += r.w * r.y / r.off.length; s.base += r.w * (mu + (team ? value.robot.get(team) ?? 0 : 0)); s.w += r.w; s.n++;
        if ((r.defScale ?? 1) < 1) s.split++;
      });
      // Defense counts once per game, even when the other side is one row per driver
      r.def.forEach((driver, j) => {
        if (r.defFit && !r.defFit[j] || defended.has(r.game + '|' + driver)) return;
        defended.add(r.game + '|' + driver); const s = stat(driver); s.dw += r.w; s.dn++;
      });
    }
    const strength = (names) => names.reduce((sum, n) => sum + (value.offense.get(key(n)) ?? 0) + (value.defense.get(key(n)) ?? 0), 0);
    return {
      mu, sigma, offense: value.offense, defense: value.defense, robot: value.robot,
      driver(id) {
        const s = drivers.get(id);
        if (!s) return null;
        return {
          rawAvg: s.w ? s.pts / s.w : null, baseline: s.w ? s.base / s.w : null, splitGames: s.split,
          points: s.n ? { avg: mu + (value.offense.get(id) ?? 0), n: s.n, weight: s.w } : null,
          stops: s.dn ? { avg: value.defense.get(id) ?? 0, n: s.dn, weight: s.dw } : null
        };
      },
      // Chance side A wins, from both sides' scoring, robots and defense
      winChance(game) {
        const sides = byGame.get(game.id);
        let margin;
        if (sides && sides[0].length && sides[1].length) margin = total(sides[0], (i) => pred[i]) - total(sides[1], (i) => pred[i]);
        else margin = strength(game.A) - strength(game.B);
        return 1 / (1 + Math.exp(-margin / logisticScale));
      }
    };
  }

  /* Feeding: fuel passed per game ("fed", in FRSim's official match feed from Dec 1, 2026), with each robot's effect taken
     out the same way as scoring: fed = average + driver effect + robot effect, priors pulling small samples toward average. */
  function feedingModel(games, mode, weightOf, windows) {
    const size = Number(mode[0]), rows = [], seen = new Set();
    for (const g of games) {
      if (!g.id || seen.has(g.id) || !Array.isArray(g.playerFed) || !completeGame(g, size) || deadGame(g, size)) continue;
      const w = weightOf(g);
      if (!(w > 0)) continue;
      seen.add(g.id);
      const robots = new Map((g.robots || []).map(([n, t]) => [key(n), robotId(t)]));
      const roster = new Set([...g.A, ...g.B].map(key)), counted = new Set();
      for (const [name, fed] of g.playerFed) {
        const driver = key(name);
        if (!roster.has(driver) || counted.has(driver) || !observed(fed) || !inWindow(windows, driver, g.id)) continue;
        counted.add(driver);
        rows.push({ driver, robot: robots.get(driver) || null, y: fed, w });
      }
    }
    if (!rows.length) return null;
    const lambda = { driver: 4, robot: 8 };
    const group = (f) => { const m = new Map(); for (const r of rows) { const id = r[f]; if (id == null) continue; if (!m.has(id)) m.set(id, []); m.get(id).push(r); } return m; };
    const byDriver = group('driver'), byRobot = group('robot'), a = new Map(), b = new Map();
    const W = rows.reduce((s, r) => s + r.w, 0);
    let mu = rows.reduce((s, r) => s + r.w * r.y, 0) / W;
    const fit = (list, own, other, otherKey, prior) => {
      let num = 0, den = prior;
      for (const r of list) { num += r.w * (r.y - mu - (r[otherKey] == null ? 0 : other.get(r[otherKey]) ?? 0)); den += r.w; }
      return num / den;
    };
    for (let pass = 0; pass < 30; pass++) {
      mu = rows.reduce((s, r) => s + r.w * (r.y - (a.get(r.driver) ?? 0) - (r.robot == null ? 0 : b.get(r.robot) ?? 0)), 0) / W;
      for (const [d, list] of byDriver) a.set(d, fit(list, a, b, 'robot', lambda.driver));
      for (const [t, list] of byRobot) b.set(t, fit(list, b, a, 'driver', lambda.robot));
    }
    return {
      driver(id) {
        const list = byDriver.get(id);
        if (!list) return null;
        const w = list.reduce((s, r) => s + r.w, 0);
        return { avg: mu + (a.get(id) ?? 0), raw: list.reduce((s, r) => s + r.w * r.y, 0) / w, n: list.length, weight: w };
      }
    };
  }

  // Bradley-Terry fit: strengths (logit units) for every driver in the games, with a pull of WIN_PRIOR toward 0. Full-batch
  // Adam steps, so the result is the same every run.
  function winStrength(games, mode, windows, weightOf = () => 1) {
    const size = Number(mode[0]), idx = new Map(), rows = [], seen = new Set();
    const id = (n) => { const k = key(n); if (!idx.has(k)) idx.set(k, idx.size); return idx.get(k); };
    for (const g of games) {
      if (!g.id || seen.has(g.id) || !completeGame(g, size)) continue;
      seen.add(g.id);
      if (![...g.A, ...g.B].some((n) => inWindow(windows, n, g.id))) continue;
      rows.push({ A: g.A.map(id), B: g.B.map(id), y: g.y, w: weightOf(g) });
    }
    const n = idx.size;
    if (!rows.length) return null;
    const th = new Float64Array(n), m = new Float64Array(n), v = new Float64Array(n), grad = new Float64Array(n), count = new Float64Array(n);
    for (const r of rows) for (const i of [...r.A, ...r.B]) count[i]++;
    const b1 = 0.9, b2 = 0.999, rate = 0.05;
    for (let step = 1; step <= 500; step++) {
      grad.fill(0);
      for (const r of rows) {
        let d = 0;
        for (const i of r.A) d += th[i] / r.A.length;
        for (const i of r.B) d -= th[i] / r.B.length;
        const e = r.w * (r.y - 1 / (1 + Math.exp(-d)));
        for (const i of r.A) grad[i] += e / r.A.length;
        for (const i of r.B) grad[i] -= e / r.B.length;
      }
      for (let i = 0; i < n; i++) {
        const g = grad[i] - WIN_PRIOR * th[i];
        m[i] = b1 * m[i] + (1 - b1) * g;
        v[i] = b2 * v[i] + (1 - b2) * g * g;
        th[i] += rate * (m[i] / (1 - b1 ** step)) / (Math.sqrt(v[i] / (1 - b2 ** step)) + 1e-8);
      }
    }
    const out = new Map();
    for (const [k, i] of idx) out.set(k, { theta: th[i], games: count[i] });
    return out;
  }

  function rateMode(mode, drivers, games, timing = {}) {
    const weights = actionWeights(mode);
    const shares = actionShares(mode);
    const metrics = Object.keys(weights);
    // The scale (75 = average, 10 = one spread) comes from a reference group when given: tournaments use drivers who
    // also play ranked, so a field full of newer players doesn't push the top drivers' scores far above ranked ones
    const picked = timing.reference ? drivers.filter(timing.reference) : drivers;
    const ref = picked.length >= 5 ? picked : drivers;
    const fields = Object.fromEntries(metrics.map((metric) => [
      metric, standardize(ref.map((d) => d.actions?.[metric]?.avg).filter(Number.isFinite), MIN_SPREAD[metric])
    ]));
    const rows = new Map();
    const strength = new Map();
    const pull = timing.pull ?? PART_PULL;
    for (const d of drivers) {
      const actions = {};
      for (const metric of metrics) {
        const sample = d.actions?.[metric];
        // A part measured from few games sits near average (75) and moves to the measurement as games build up
        actions[metric] = Number.isFinite(sample?.avg) && sample.n > 0 ? {
          avg: round(sample.avg), n: sample.n,
          raw: neutral + (fields[metric](sample.avg) - neutral) * sample.n / (sample.n + pull)
        } : null;
        // Part scores are kept off the 40-99 cap so they add up to the starting OVR; the site shows 99+ / <40
        if (actions[metric]) actions[metric].score = round(actions[metric].raw);
      }
      // Inactive is defense and feeding, whichever are measured. Feeding gains its full weight as passing data builds up
      // (FRSim records passing from Dec 1, 2026). Its weight is 0 since model 37, so defense carries inactive.
      const inStops = actions.stops ? weights.stops : 0;
      const inFeeds = actions.feeds ? weights.feeds * actions.feeds.n / (actions.feeds.n + FEED_PULL) : 0;
      const inactive = eliteInactive(mode, inStops + inFeeds > 0
        ? (inStops * (actions.stops?.raw ?? 0) + inFeeds * (actions.feeds?.raw ?? 0)) / (inStops + inFeeds) : null);
      const active = actions.points?.raw ?? null;
      const used = active != null && inactive != null ? shares : { active: active != null ? 1 : 0, inactive: inactive != null ? 1 : 0 };
      const startingOvr = active == null && inactive == null ? null : (active ?? 0) * used.active + (inactive ?? 0) * used.inactive;
      // Each part's share of the starting OVR, as used for this driver
      const inSum = inStops + inFeeds || 1;
      const partShares = { points: used.active, stops: used.inactive * inStops / inSum, feeds: used.inactive * inFeeds / inSum };
      const name = key(d.name);
      strength.set(name, startingOvr ?? neutral);
      rows.set(name, { actions, action: round(startingOvr), defenseScore: actions.stops?.score ?? null, inactiveScore: round(inactive), partShares,
        startingOvr, residual: 0, expected: 0, games: 0, weight: 0, atSum: 0, atN: 0 });
    }

    const seen = new Set(), counted = [];
    for (const game of games) {
      if (!game.id || seen.has(game.id) || !completeGame(game, Number(mode[0]))) continue;
      seen.add(game.id);
      const [a, b] = [game.A, game.B].map((side) => side.map(key));
      const weight = recency(game.at, timing.asOf, timing.halfLife ?? RANKED_HALF_LIFE);
      const averageStrength = (side) => mean(side.map((n) => strength.get(n) ?? neutral));
      const pA = timing.expected ? timing.expected(game) : 1 / (1 + Math.exp((averageStrength(b) - averageStrength(a)) / 10));
      // (the opponent bonus needs each game's lineups and whose window it is in)
      if (timing.oppBonus) counted.push({ a, b, y: game.y, wa: a.map((n) => inWindow(timing.windows, n, game.id)), wb: b.map((n) => inWindow(timing.windows, n, game.id)) });
      for (const [side, result, expected] of [[a, game.y, pA], [b, 1 - game.y, 1 - pA]]) {
        for (const name of side) {
          const row = rows.get(name);
          if (!row || !inWindow(timing.windows, name, game.id)) continue;
          row.games++;
          if (game.at > 0) { row.atSum += game.at; row.atN++; }
          row.weight += weight;
          row.residual += (result - expected) * weight;
          row.expected += expected * weight;
        }
      }
    }
    for (const row of rows.values()) {
      row.adjustment = row.weight ? round(RESULT_SCALE * row.residual / (row.weight + RESULT_PULL)) : null;
      row.expected = row.weight ? round(100 * row.expected / row.weight) : null;
    }
    // Ranked play since model 39: the opponent and teammate bonus (OPP_BONUS) replaces the result adjustment. Each game
    // counts for the drivers whose window holds it; a driver with no starting OVR counts as 75 in the lineups.
    if (timing.oppBonus) {
      const base = (n) => { const r = rows.get(n); return r && r.startingOvr != null ? r.startingOvr : neutral; };
      let adj = new Map();
      for (let pass = 0; pass < OPP_PASSES; pass++) {
        const level = (n) => base(n) + (adj.get(n) || 0), earned = new Map(), weight = new Map();
        for (const g of counted) {
          if (g.y === 0.5) continue;
          const e = 1 / (1 + Math.exp(-(mean(g.a.map(level)) - mean(g.b.map(level))) / OPP_SPREAD)), w = gameWeight(Math.max(e, 1 - e));
          for (const [side, inWin, won, expected] of [[g.a, g.wa, g.y, e], [g.b, g.wb, 1 - g.y, 1 - e]]) side.forEach((n, i) => {
            if (!inWin[i] || !rows.has(n)) return;
            earned.set(n, (earned.get(n) || 0) + w * (won - expected)); weight.set(n, (weight.get(n) || 0) + w);
          });
        }
        const next = new Map();
        for (const [n, s] of earned) next.set(n, OPP_BONUS * Math.max(-1, Math.min(1, 2 * s / (weight.get(n) + OPP_PULL))));
        adj = next;
      }
      for (const [n, row] of rows) row.adjustment = row.weight ? round(adj.get(n) || 0) : null;
    }
    for (const row of rows.values()) {
      if (row.startingOvr == null && row.games) row.startingOvr = neutral;
      // A mode needs something measured: an action or a result
      const measured = row.action != null || row.games > 0;
      row.ovr = row.startingOvr == null || !measured ? null : round(bounded(row.startingOvr + (row.adjustment ?? 0)));
      row.startingOvr = round(row.startingOvr);
    }
    // Team modes: mix in win strength, on the OVR scale. Since model 39 the scale comes from drivers with a mode board's
    // MODE_MIN_GAMES games in the fit: with everyone rated, drivers with few games sit near 0 (the fit's pull) and would
    // squeeze the spread, so the best drivers' win strength ran far above 99 (Jest_controller was #1, list 72%; with the
    // 20-game scale the list is back to 79% and the holdout is 0.5405 vs 0.5418).
    const share = timing.win ? WIN_WEIGHT[mode] || 0 : 0;
    if (share > 0) {
      const named = drivers.map((d) => [key(d.name), timing.win.get(key(d.name)), d]).filter(([, w]) => w);
      const refNamed = timing.reference ? named.filter(([, , d]) => timing.reference(d)) : named;
      const pool = refNamed.length >= 5 ? refNamed : named, played = pool.filter(([, w]) => w.games >= MODE_MIN_GAMES);
      const scale = standardize((played.length >= 5 ? played : pool).map(([, w]) => w.theta), 0.05);
      for (const [name, w] of named) {
        const row = rows.get(name);
        row.winOvr = round(scale(w.theta));
        if (row.ovr != null) row.ovr = round(bounded((1 - share) * (row.startingOvr + (row.adjustment ?? 0)) + share * scale(w.theta)));
      }
    }
    return rows;
  }

  function rankedModes(players, games, asOf) {
    const plain = {};
    // Since model 39 every driver in the games is rated (not only the drivers asked for), so the 75 / 10 scale is set by
    // all rated drivers; players only says whose values are written out
    const everyone = [];
    { const seenIds = new Set(); const add = (id) => { if (!seenIds.has(id)) { seenIds.add(id); everyone.push(id); } };
      for (const p of players) add(key(p.player));
      for (const g of games) for (const n of [...(g.A || []), ...(g.B || [])]) if (typeof n === 'string') add(key(n)); }
    for (const [mode] of MODES) {
      const size = Number(mode[0]);
      const modeGames = games.filter((g) => g.mode === mode && completeGame(g, size));
      const weightOf = (g) => recency(g.at, asOf, RANKED_HALF_LIFE);
      const windows = recentWindows(modeGames, mode, RANKED_WINDOW[mode]);
      const rows = scoreRows(modeGames, mode, weightOf, windows);
      plain[mode] = { modeGames, weightOf, windows, rows, model: clippedModel(rows, { low: true }) };
    }
    const targetsFor = (mode) => {
      if (mode === '1v1' || !(XDEF_PULL > 0)) return null;
      const t = new Map(), acc = new Map();
      for (const [other] of MODES) { if (other === mode) continue; const m = plain[other].model; if (!m) continue;
        for (const id of everyone) { const d = m.driver(id)?.stops; if (!d || !d.n) continue;
          const a = acc.get(id) ?? [0, 0]; a[0] += d.avg * d.n; a[1] += d.n; acc.set(id, a); } }
      for (const [id, [s, n]] of acc) t.set(id, XDEF_RHO * s / n);
      return t;
    };
    return Object.fromEntries(MODES.map(([mode, k]) => {
      const size = Number(mode[0]);
      const { modeGames, weightOf, windows, rows } = plain[mode];
      const targets = targetsFor(mode);
      const model = targets ? clippedModel(rows, { low: true }, targets) : plain[mode].model;
      const feeding = feedingModel(modeGames, mode, weightOf, windows);
      // Every driver with RATE_MIN_GAMES games in their window here (any season), and every asked-for driver with 5+ games
      // in this season's record; the asked-for drivers first, then everyone else in the games
      const drivers = [], taken = new Set();
      const add = (id, name) => {
        if (taken.has(id)) return; taken.add(id);
        const fit = model?.driver(id), fed = feeding?.driver(id);
        const actions = {};
        if (fit?.points) actions.points = fit.points;
        if (fit?.stops) actions.stops = fit.stops;
        if (fed) actions.feeds = { avg: fed.avg, n: fed.n, weight: fed.weight };
        drivers.push({ name, actions });
      };
      for (const p of players) { const id = key(p.player); if (p[k + 'games'] >= 5 || (windows.get(id)?.size || 0) >= RATE_MIN_GAMES) add(id, p.player); }
      for (const [id, ids] of windows) if (ids.size >= RATE_MIN_GAMES) add(id, id);
      return [k, { model, feeding, rated: rateMode(mode, drivers, modeGames, {
        asOf, halfLife: RANKED_HALF_LIFE, windows, oppBonus: OPP_BONUS > 0,
        expected: model ? (g) => sharpen(model.winChance(g)) : null,
        win: WIN_WEIGHT[mode] > 0 ? winStrength(modeGames, mode, windows, weightOf) : null
      }) }];
    }));
  }

  function applyRanked(players, games, asOf = Date.now()) {
    const modes = rankedModes(players, games, asOf);
    // Each mode's typical age: the median over drivers with a board's worth of games (all rated drivers if none)
    const ageCenter = Object.fromEntries(MODES.map(([, k]) => {
      const rated = [...modes[k].rated.values()].filter((r) => r.ovr != null && r.atN);
      const board = rated.filter((r) => r.games >= MODE_MIN_GAMES);
      const ages = (board.length ? board : rated).map((r) => ageDays(r.atSum / r.atN, asOf)).filter((d) => d != null).sort((a, b) => a - b);
      return [k, ages.length ? (ages[(ages.length - 1) >> 1] + ages[ages.length >> 1]) / 2 : 0];
    }));
    for (const p of players) {
      p.wv = VERSION;
      p.inactivityPenalty = null;
      for (const [mode, k] of MODES) {
        const name = key(p.player);
        const row = modes[k].rated.get(name);
        const fit = row ? modes[k].model?.driver(name) : null;
        const fed = row ? modes[k].feeding?.driver(name) : null;
        // Older field names are cleared so snapshots never mix versions
        for (const f of ['baselineOvr', 'baselineOvrShare', 'ratingOvr', 'pointsScoreShare', 'blocksScoreShare', 'pointsN', 'blocksScore', 'blocksAvg', 'blocksN', 'ownSkill']) delete p[k + f];
        // Age: the mode OVR loses AGE_PENALTY per day its games' average age (gamesAt below) is past the mode's typical age
        const at = row?.atN ? row.atSum / row.atN : null;
        p[k + 'ageAdjustment'] = row?.ovr == null ? null : ageAdjustment(at, asOf, ageCenter[k]);
        p[k + 'skill'] = row?.ovr == null ? null : round(bounded(row.ovr + p[k + 'ageAdjustment']));
        p[k + 'startingOvr'] = row?.startingOvr ?? null;
        p[k + 'action'] = row?.action ?? null;
        // Active contribution is scoring; inactive is defense and feeding together
        p[k + 'pointsScore'] = row?.actions.points?.score ?? null;
        p[k + 'inactiveScore'] = row?.inactiveScore ?? null;
        p[k + 'pointsAvg'] = round(fit?.rawAvg);
        p[k + 'pointsAdjustedAvg'] = row?.actions.points?.avg ?? null;
        p[k + 'pointsAdjustedN'] = row?.actions.points?.n ?? 0;
        // Team games where the match listed this driver's own points, so their share of the alliance score is known
        p[k + 'pointsSplitN'] = fit?.splitGames ?? 0;
        p[k + 'robotBaseline'] = round(fit?.baseline);
        p[k + 'defenseScore'] = row?.defenseScore ?? null;
        p[k + 'stopsScore'] = row?.actions.stops?.score ?? null;
        p[k + 'stopsAvg'] = row?.actions.stops?.avg ?? null;
        p[k + 'stopsN'] = row?.actions.stops?.n ?? 0;
        p[k + 'feedsScore'] = row?.actions.feeds?.score ?? null;
        p[k + 'feedsAvg'] = row?.actions.feeds?.avg ?? null;
        p[k + 'feedsRaw'] = round(fed?.raw);
        p[k + 'feedsN'] = row?.actions.feeds?.n ?? 0;
        // Each part's share of the starting OVR for this driver: they add up to 1 (feeding's grows with passing data)
        p[k + 'shares'] = row?.ovr == null ? null : Object.fromEntries(['points', 'stops', 'feeds'].map((f) => [f, round(row.partShares[f] * 1000) / 1000]));
        p[k + 'resultAdjustment'] = row?.adjustment ?? null;
        // Win strength on the OVR scale (2v2 and 3v3 only): who wins, adjusted for opponents and teammates
        p[k + 'winOvr'] = row?.winOvr ?? null;
        p[k + 'resultGames'] = row?.games ?? 0;
        // When this mode's games were played on average
        p[k + 'gamesAt'] = row?.atN ? Math.round(row.atSum / row.atN) : null;
        p[k + 'oppExp'] = row?.expected ?? null;
        p[k + 'oppExpGames'] = row?.games ?? 0;
      }
      p.rankedOverall = rankedOverall(p);
      p.scoringOverall = scoringOverall(p);
      // Each mode leans toward the driver's level in the modes they play (BORROW, playedLevel); ownSkill keeps the mode's
      // own OVR, borrowAdjustment the change
      for (const [, k] of MODES) p[k + 'ownSkill'] = p[k + 'skill'];
      for (const [mode, k] of MODES) {
        const own = p[k + 'ownSkill'];
        const toward = playedLevel(p, k);
        p[k + 'borrowAdjustment'] = own == null || toward == null ? null : round(BORROW[mode] * (toward - own));
        if (own != null && toward != null) p[k + 'skill'] = round(bounded(own + BORROW[mode] * (toward - own)));
      }
    }
    // Drivers from earlier seasons (carriedDrivers): last played is their newest game in hand, which can be this season's
    const carried = new Map(players.filter((p) => p.carried).map((p) => [key(p.player), p]));
    if (carried.size) {
      for (const g of games) for (const n of [...(g.A || []), ...(g.B || [])]) {
        const p = carried.get(key(n));
        if (p && g.at > 0 && g.at <= asOf && !(p._last >= g.at)) p._last = g.at;
      }
      for (const p of carried.values()) {
        if (p._last) { p.lastPlayed = new Date(p._last).toISOString().slice(0, 10); p.daysInactive = Math.round(Math.max(0, asOf - p._last) / 864e5); }
        delete p._last;
      }
    }
    rankPositions(players);
  }

  // A mode board ranks only drivers with this many games in that mode (the owner's call): the games the mode OVR is built
  // from (resultGames, inside the window, any season), or the season's games where that isn't recorded. Display only: a
  // mode from fewer games still counts toward Ranked OVR.
  const MODE_MIN_GAMES = 20;
  const modeGames = (p, k) => p[k + 'resultGames'] ?? p[k + 'games'] ?? 0;
  // The overall board ranks only drivers with this many scored games across the three modes (the owner's call): the
  // 100-game rule counts every FRSim game, but OVR is built only from the games in each mode's window. Display only.
  const OVERALL_MIN_GAMES = 75;
  const scoredGames = (p) => MODES.reduce((s, [, k]) => s + modeGames(p, k), 0);
  function rankPositions(players) {
    for (const [, k] of MODES) {
      const ranks = players.filter((p) => p[k + 'skill'] != null && modeGames(p, k) >= MODE_MIN_GAMES).sort((a, b) =>
        b[k + 'skill'] - a[k + 'skill'] || modeGames(b, k) - modeGames(a, k) ||
        a.player.localeCompare(b.player));
      players.forEach((p) => { p[k + 'rank'] = null; });
      ranks.forEach((p, i) => { p[k + 'rank'] = i + 1; });
    }
  }

  // The three modes with rankedModeWeights. A mode the driver has no score in counts 30% of the way from average (75) toward
  // their own average in the modes they play (a mode from few games keeps games / (games + MODE_PULL) of its distance from that), so playing every mode well still ranks above skipping one; with no score
  // in any mode there is none.
  // What each mode counts as in that mix: { mode, k, own (the mode's value, null if missing), counted, weight }. The page's
  // "why is X ahead" box reads it too.
  function modeCounts(player, field = 'skill') {
    // Ranked OVR is built from each mode's own OVR (before BORROW leans it toward Ranked OVR)
    const read = (k) => field === 'skill' && Number.isFinite(player[k + 'ownSkill']) ? player[k + 'ownSkill'] : player[k + field];
    const played = MODES.map(([, k]) => read(k)).filter(Number.isFinite);
    if (!played.length) return null;
    const missing = 75 + (played.reduce((a, b) => a + b, 0) / played.length - 75) * MISSING_KEEP;
    const value = (k) => { const v = read(k), g = player[k + 'resultGames'];
      if (!Number.isFinite(v)) return missing;
      return MODE_PULL > 0 && Number.isFinite(g) ? missing + (v - missing) * g / (g + MODE_PULL) : v; };
    return MODES.map(([mode, k]) => ({ mode, k, own: Number.isFinite(read(k)) ? read(k) : null, counted: value(k), weight: rankedModeWeights[mode] }));
  }
  // The level a mode leans toward (BORROW): the driver's own OVRs in the modes they play, this mode in full and each
  // other mode by games / (games + MODE_PULL). With one mode played it is that mode, so nothing moves.
  function playedLevel(player, k) {
    const parts = [];
    for (const [mode, j] of MODES) { const v = player[j + 'ownSkill'], g = player[j + 'resultGames'];
      if (!Number.isFinite(v)) continue;
      parts.push([v, rankedModeWeights[mode] * (j === k || !(MODE_PULL > 0) ? 1 : (Number.isFinite(g) ? g : 0) / ((Number.isFinite(g) ? g : 0) + MODE_PULL))]); }
    return round(weighted(parts));
  }
  function acrossModes(player, field) {
    const counts = modeCounts(player, field);
    return counts ? round(weighted(counts.map((c) => [c.counted, c.weight]))) : null;
  }
  const rankedOverall = (player) => acrossModes(player, 'skill');
  // Scoring across modes (the overall board's Scoring column): each mode's active part, mixed the same way
  const scoringOverall = (player) => acrossModes(player, 'pointsScore');

  // Ranked rankedWeight, tournaments the rest (0% in models 26-36, 30% since 37). A tournament OVR from few games gives part of its share back to ranked; with no game
  // count given it counts in full.
  const tournamentShare = (games) => (1 - rankedWeight) * (Number.isFinite(games) ? games / (games + TOURNAMENT_PULL) : 1);
  // Joins tournament OVRs rated apart (each season rates its own tournaments). Each one weighs its recency-weighted games,
  // aged by the time from its latest tournament (ovrAt) to the newest tournament anywhere (newest), the same 7-day halving
  // as inside a season. Rows from before model 20 (no ovrAt) fall back to the latest one.
  function tournamentBlend(rows, newest) {
    const rated = rows.filter((r) => r && Number.isFinite(r.ovr));
    if (!rated.length) return null;
    const last = rated[rated.length - 1];
    if (!Number.isFinite(newest) || !rated.every((r) => Number.isFinite(r.ovrAt) && Number.isFinite(r.ovrWeight))) {
      return { ovr: last.ovr, ovrWeight: Number.isFinite(last.ovrWeight) ? last.ovrWeight : last.ovrGames ?? null, ovrAt: last.ovrAt ?? null };
    }
    const w = rated.map((r) => r.ovrWeight * recency(r.ovrAt, newest, TOURNAMENT_HALF_LIFE));
    const total = w.reduce((s, x) => s + x, 0);
    return {
      ovr: total > 0 ? round(rated.reduce((s, r, i) => s + r.ovr * w[i], 0) / total) : last.ovr,
      ovrWeight: Math.round(10 * total) / 10,
      ovrAt: Math.max(...rated.map((r) => r.ovrAt))
    };
  }
  function overall(ranked, tournament, games) {
    if (!Number.isFinite(tournament)) return round(ranked);
    if (!Number.isFinite(ranked)) return round(tournament);
    const share = tournamentShare(games);
    return round(ranked * (1 - share) + tournament * share);
  }

  // Scores from an earlier season (any formula) placed on this scale: that season's average driver in a mode is 75 and one
  // spread is 10 points, and a mode with few games is pulled toward 75 (as if 15 average games were added).
  function archivedScale(values) {
    const v = values.filter(Number.isFinite);
    if (v.length < 5) return () => null;
    const center = mean(v), spread = Math.max(1, Math.sqrt(mean(v.map((x) => (x - center) ** 2))));
    return (x, games) => Number.isFinite(x)
      ? round(bounded(neutral + 10 * (x - center) / spread * (games > 0 ? games / (games + 15) : 1))) : null;
  }

  // Drivers from earlier seasons who are not in this collection (not on a top board now) are scored too, from their games
  // in the game archive and the match feed. earlier: their saved rows, newest season first, under current names. Records
  // start at 0 here; the site adds the saved seasons' records. FRSim resets ratings each season, so an earlier rating is
  // put on this season's scale: drivers who played both seasons show how the two line up (same place in the spread).
  function carriedDrivers(players, earlier) {
    const now = new Map(players.map((p) => [key(p.player), p]));
    const last = new Map();
    for (const r of earlier || []) if (r && r.player && !last.has(key(r.player))) last.set(key(r.player), r);
    const spread = (v) => { const c = mean(v); return [c, Math.sqrt(mean(v.map((x) => (x - c) ** 2)))]; };
    const scale = Object.fromEntries(MODES.map(([, k]) => {
      const pairs = [...last.values()].map((r) => [r[k + 'rating'], now.get(key(r.player))?.[k + 'rating']]).filter(([a, b]) => observed(a) && observed(b));
      if (pairs.length < 10) return [k, (v) => v];
      const [c1, s1] = spread(pairs.map((x) => x[0])), [c2, s2] = spread(pairs.map((x) => x[1]));
      return [k, (v) => Math.round(c2 + (v - c1) * (s1 > 0 ? s2 / s1 : 1))];
    }));
    const out = [];
    for (const r of last.values()) {
      if (now.has(key(r.player))) continue;
      const row = { player: r.player, was: r.was ?? null, region: r.region ?? null, lastPlayed: r.lastPlayed ?? null, carried: true };
      for (const [, k] of MODES) {
        row[k + 'rating'] = observed(r[k + 'rating']) ? scale[k](r[k + 'rating']) : null;
        for (const f of ['wins', 'losses', 'draws', 'games']) row[k + f] = 0;
      }
      out.push(row);
    }
    return out;
  }

  const api = { VERSION, MODES, rankedModeWeights, MISSING_KEEP, MODE_PULL, BORROW, LOW_TARGET, AGE_PENALTY, AGE_CAP, ageAdjustment, rankedWeight, TOURNAMENT_PRIOR, TOURNAMENT_PULL, tournamentShare, RANKED_HALF_LIFE, TOURNAMENT_HALF_LIFE, RANKED_WINDOW,
    PART_PULL, FEED_PULL, RESULT_PULL, CLIP, MODE_MIN_GAMES, modeGames, OVERALL_MIN_GAMES, scoredGames, recentWindows, scoringOverall,
    actionShares, inactiveSplit, actionWeights, observed, validScore, completeGame, archiveGame, feedGame, fillScore, attachFeedStats, likelyRanked, REMATCH_MINUTES, robotId, scoreRows, scoringModel,
    feedingModel, rateMode, applyRanked, carriedDrivers, WIN_WEIGHT, EXPECT_SHARP, sharpen, XDEF_RHO, XDEF_PULL, ELITE_DEF, eliteInactive,
    rankPositions, rankedOverall, modeCounts, playedLevel, overall, tournamentBlend, archivedScale, weighted, round, recency,
    RATE_MIN_GAMES, OPP_BONUS, OPP_SPREAD, OPP_PULL, OPP_PASSES, gameWeight, DEAD_POINTS, deadGame, UNRATED };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.FP_OVR = api;
})();
