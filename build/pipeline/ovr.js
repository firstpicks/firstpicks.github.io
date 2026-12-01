/* Driver OVR shared by collection, rescoring and the site. */
(() => {
  // 11: seasons don't matter. One scoring pass over every game from any season; drivers from earlier seasons who are
  // not on a top board now are scored too (carriedDrivers).
  const VERSION = 11;
  const MODES = [['1v1', 'm1_'], ['2v2', 'm2_'], ['3v3', 'm3_']];
  const rankedModeWeights = { '1v1': 0.40, '2v2': 0.30, '3v3': 0.30 };
  const rankedWeight = 0.70;
  const RANKED_HALF_LIFE = 7;
  const TOURNAMENT_HALF_LIFE = 30;
  // Each driver's ranked OVR in a mode uses only their most recent games there (the owner's spec): 50 in 1v1, 70 in 2v2
  // and 3v3, counted back from now, from any season. Older games still help rate the other drivers in them, with this
  // driver's current values.
  const RANKED_WINDOW = { '1v1': 50, '2v2': 70, '3v3': 70 };
  // The owner's spec: active contribution (scoring) and inactive contribution (what a driver does while their hub is
  // inactive: defense and feeding) weigh 50/50 in 1v1 and 60/40 in 2v2 and 3v3.
  const actionShares = (mode) => mode === '1v1' ? { active: 0.50, inactive: 0.50 } : { active: 0.60, inactive: 0.40 };
  // Inside inactive, defense and feeding keep the earlier spec's ratio (35:20 in 1v1, 30:20 in team modes). Defense is
  // points prevented: how far opponents score below what they (and their robots) usually would. FRSim's block count
  // doesn't count; a block that costs the other side points is already in points prevented.
  const inactiveSplit = (mode) => mode === '1v1' ? { stops: 35 / 55, feeds: 20 / 55 } : { stops: 30 / 50, feeds: 20 / 50 };
  const actionWeights = (mode) => {
    const s = actionShares(mode), split = inactiveSplit(mode);
    return { points: s.active, stops: s.inactive * split.stops, feeds: s.inactive * split.feeds };
  };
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

  // Copies a feed match's per-driver points, blocks, passing (fed) and robots onto a game we already have, but only when
  // the lineups and the final score match exactly. Returns whether it did.
  function attachFeedStats(g, f) {
    const red = f.d.filter((x) => x[1] === 'r').map((x) => key(x[0])), blue = f.d.filter((x) => x[1] === 'b').map((x) => key(x[0]));
    const same = (side, names) => side.length === names.length && side.map(key).sort().join('\n') === [...names].sort().join('\n');
    const redIsA = same(g.A, red) && same(g.B, blue);
    if (!redIsA && !(same(g.A, blue) && same(g.B, red))) return false;
    const score = redIsA ? f.s : [f.s[1], f.s[0]];
    if (validScore(g.score) && (g.score[0] !== score[0] || g.score[1] !== score[1])) return false;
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
      if (!g.id || seen.has(g.id) || !completeGame(g, size) || !validScore(g.score)) continue;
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
  function scoringModel(rows, prior = {}) {
    const lambda = { offense: 4, defense: 6, robot: 8, ...prior };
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
    const value = { offense: new Map(), robot: new Map(), defense: new Map() };
    const update = (kind) => {
      for (const [id, list] of terms[kind]) {
        const old = value[kind].get(id) ?? 0;
        let num = 0, den = lambda[kind];
        for (const [i, [c, fit]] of list) { if (!fit) continue; const w = rows[i].w; num += w * c * (rows[i].y - pred[i] + c * old); den += w * c * c; }
        const next = num / den, step = next - old;
        if (!step) continue;
        for (const [i, [c]] of list) pred[i] += c * step;
        value[kind].set(id, next);
      }
    };
    for (let pass = 0; pass < 30; pass++) {
      let num = 0, den = 0;
      rows.forEach((r, i) => { num += r.w * r.off.length * (r.y - pred[i]); den += r.w * r.off.length ** 2; });
      const step = num / den;
      mu += step;
      rows.forEach((r, i) => { pred[i] += r.off.length * step; });
      update('offense'); update('robot'); update('defense');
    }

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
      if (!g.id || seen.has(g.id) || !Array.isArray(g.playerFed) || !completeGame(g, size)) continue;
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

  function rateMode(mode, drivers, games, timing = {}) {
    const weights = actionWeights(mode);
    const metrics = Object.keys(weights);
    // The scale (75 = average, 10 = one spread) comes from a reference group when given: tournaments use drivers with a
    // ranked rating, so a field full of newer players doesn't push the top drivers' scores far above ranked ones
    const picked = timing.reference ? drivers.filter(timing.reference) : drivers;
    const ref = picked.length >= 5 ? picked : drivers;
    const ratingField = standardize(ref.map((d) => d.rating).filter(observed), 100);
    const fields = Object.fromEntries(metrics.map((metric) => [
      metric, standardize(ref.map((d) => d.actions?.[metric]?.avg).filter(Number.isFinite), MIN_SPREAD[metric])
    ]));
    const rows = new Map();
    const strength = new Map();
    for (const d of drivers) {
      const actions = {};
      const rating = observed(d.rating) ? ratingField(d.rating) : null;
      const start = timing.shrinkToRating ? (rating ?? neutral) : neutral;
      for (const metric of metrics) {
        const sample = d.actions?.[metric];
        const weight = sample?.weight ?? sample?.n;
        actions[metric] = Number.isFinite(sample?.avg) && sample.n > 0 ? {
          avg: round(sample.avg), n: sample.n,
          raw: start + (fields[metric](sample.avg) - start) * weight / (weight + 5)
        } : null;
        // Part scores are kept off the 40-99 cap so they add up to the starting OVR; the site shows 99+ / <40
        if (actions[metric]) actions[metric].score = round(actions[metric].raw);
      }
      const action = weighted(metrics.map((m) => [actions[m]?.raw, weights[m]]));
      const priorShare = timing.fillMissing ? metrics.reduce((sum, m) => sum + (actions[m] ? 0 : weights[m]), 0) : 0;
      const prior = priorShare > 0 ? rating ?? neutral : null;
      const startingOvr = priorShare > 0 && (action != null || rating != null)
        ? weighted(metrics.map((m) => [actions[m]?.raw ?? prior, weights[m]]))
        : action ?? rating;
      // Inactive contribution: defense and feeding, whichever of them are measured, at their weights
      const inactive = weighted([[actions.stops?.raw, weights.stops], [actions.feeds?.raw, weights.feeds]]);
      const name = key(d.name);
      strength.set(name, startingOvr ?? neutral);
      // rating: the FRSim rating on the OVR scale, where every measured part starts before its games build up
      rows.set(name, { actions, action: round(action), defenseScore: actions.stops?.score ?? null, inactiveScore: round(inactive), rating: round(rating),
        startingOvr, prior: round(prior), priorShare,
        residual: 0, expected: 0, games: 0, weight: 0, atSum: 0, atN: 0 });
    }

    const seen = new Set();
    for (const game of games) {
      if (!game.id || seen.has(game.id) || !completeGame(game, Number(mode[0]))) continue;
      seen.add(game.id);
      const [a, b] = [game.A, game.B].map((side) => side.map(key));
      const weight = recency(game.at, timing.asOf, timing.halfLife ?? RANKED_HALF_LIFE);
      const averageStrength = (side) => mean(side.map((n) => strength.get(n) ?? neutral));
      const pA = timing.expected ? timing.expected(game) : 1 / (1 + Math.exp((averageStrength(b) - averageStrength(a)) / 10));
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
      row.adjustment = row.weight ? round(30 * row.residual / (row.weight + 8)) : null;
      row.expected = row.weight ? round(100 * row.expected / row.weight) : null;
      if (row.startingOvr == null && row.games) row.startingOvr = neutral;
      // A mode needs something measured: an action or a result. A rating alone isn't an OVR.
      const measured = row.action != null || row.games > 0;
      row.ovr = row.startingOvr == null || !measured ? null : round(bounded(row.startingOvr + (row.adjustment ?? 0)));
      row.startingOvr = round(row.startingOvr);
    }
    return rows;
  }

  function rankedModes(players, games, asOf) {
    return Object.fromEntries(MODES.map(([mode, k]) => {
      const size = Number(mode[0]);
      const modeGames = games.filter((g) => g.mode === mode && completeGame(g, size));
      const weightOf = (g) => recency(g.at, asOf, RANKED_HALF_LIFE);
      const windows = recentWindows(modeGames, mode, RANKED_WINDOW[mode]);
      const model = scoringModel(scoreRows(modeGames, mode, weightOf, windows));
      const feeding = feedingModel(modeGames, mode, weightOf, windows);
      const drivers = players.filter((p) => p[k + 'games'] >= 5).map((p) => {
        const id = key(p.player);
        const fit = model?.driver(id), fed = feeding?.driver(id);
        const actions = {};
        if (fit?.points) actions.points = fit.points;
        if (fit?.stops) actions.stops = fit.stops;
        if (fed) actions.feeds = { avg: fed.avg, n: fed.n, weight: fed.weight };
        return { name: p.player, rating: p[k + 'rating'], actions };
      });
      return [k, { model, feeding, rated: rateMode(mode, drivers, modeGames, {
        // Every measured part starts from the FRSim-rating stand-in and moves to the measurement as games build up, so a
        // part measured from a game or two (new passing data, say) doesn't drag a strong driver toward average
        asOf, halfLife: RANKED_HALF_LIFE, shrinkToRating: true, fillMissing: true, windows,
        expected: model ? (g) => model.winChance(g) : null
      }) }];
    }));
  }

  function applyRanked(players, games, asOf = Date.now()) {
    const modes = rankedModes(players, games, asOf);
    for (const p of players) {
      p.wv = VERSION;
      p.inactivityPenalty = null;
      for (const [mode, k] of MODES) {
        const name = key(p.player);
        const row = modes[k].rated.get(name);
        const fit = row ? modes[k].model?.driver(name) : null;
        const fed = row ? modes[k].feeding?.driver(name) : null;
        const w = actionWeights(mode);
        // Older field names are cleared so snapshots never mix versions
        for (const f of ['pointsScoreShare', 'blocksScoreShare', 'pointsN', 'blocksScore', 'blocksAvg', 'blocksN']) delete p[k + f];
        p[k + 'skill'] = row?.ovr ?? null;
        p[k + 'startingOvr'] = row?.startingOvr ?? null;
        p[k + 'baselineOvr'] = row?.ovr == null ? null : row.prior;
        p[k + 'baselineOvrShare'] = row?.ovr == null ? null : round(row.priorShare * 1000) / 1000;
        p[k + 'ratingOvr'] = row?.ovr == null ? null : row.rating;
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
        p[k + 'shares'] = row?.ovr == null ? null : {
          points: row.actions.points ? w.points : 0, stops: row.actions.stops ? w.stops : 0, feeds: row.actions.feeds ? w.feeds : 0
        };
        p[k + 'resultAdjustment'] = row?.adjustment ?? null;
        p[k + 'resultGames'] = row?.games ?? 0;
        // When this mode's games were played on average
        p[k + 'gamesAt'] = row?.atN ? Math.round(row.atSum / row.atN) : null;
        p[k + 'oppExp'] = row?.expected ?? null;
        p[k + 'oppExpGames'] = row?.games ?? 0;
      }
      p.rankedOverall = rankedOverall(p);
    }
    rankPositions(players);
  }

  function rankPositions(players) {
    for (const [, k] of MODES) {
      const ranks = players.filter((p) => p[k + 'skill'] != null).sort((a, b) =>
        b[k + 'skill'] - a[k + 'skill'] || (b[k + 'rating'] ?? 0) - (a[k + 'rating'] ?? 0) ||
        a.player.localeCompare(b.player));
      players.forEach((p) => { p[k + 'rank'] = null; });
      ranks.forEach((p, i) => { p[k + 'rank'] = i + 1; });
    }
  }

  function rankedOverall(player) {
    return round(weighted(MODES.map(([mode, k]) => [player[k + 'skill'], rankedModeWeights[mode]])));
  }

  function overall(ranked, tournament) {
    return round(weighted([[ranked, rankedWeight], [tournament, 1 - rankedWeight]]));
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

  const api = { VERSION, MODES, rankedModeWeights, rankedWeight, RANKED_HALF_LIFE, TOURNAMENT_HALF_LIFE, RANKED_WINDOW, recentWindows,
    actionShares, inactiveSplit, actionWeights, observed, validScore, completeGame, archiveGame, feedGame, attachFeedStats, robotId, scoreRows, scoringModel,
    feedingModel, rateMode, applyRanked, carriedDrivers,
    rankPositions, rankedOverall, overall, archivedScale, weighted, round, recency };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.FP_OVR = api;
})();
