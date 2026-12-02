const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const OVR = require('./ovr');
const events = require('./event-ovr');
const replays = require('./replay-stats');
const rankedStats = require('./ranked-stats');
const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, a + ' vs ' + b);

test('overall and action weights use available sources only', () => {
  // Model 37: tournaments count 30% of Overall again (0% in models 26-36, the owner's call both times). A tournament OVR
  // from few games gives part of its share back to ranked; a driver with tournaments only keeps that OVR.
  assert.equal(OVR.rankedWeight, 0.70);
  assert.equal(OVR.overall(80, 100), 86);
  assert.equal(OVR.overall(80, null), 80);
  assert.equal(OVR.overall(80, 100, 8), 83);
  assert.equal(OVR.overall(null, 100, 5), 100);
  near(OVR.tournamentShare(20), 0.3 * 20 / 28);
  // Model 14: the three modes count the same; a mode with no score counts 30% of the way from 75 to the driver's own
  // average (model 23)
  assert.equal(OVR.rankedOverall({ m1_skill: 90, m2_skill: 80, m3_skill: 70 }), 80);
  assert.equal(OVR.rankedOverall({ m1_skill: 80, m2_skill: 93 }), OVR.round((80 + 93 + 78.45) / 3));
  // Active (scoring) vs inactive (defense + feeding): 60/40 in every mode (1v1 was 50/50 until model 33). Feeding is off since
  // model 37, so defense is all of inactive. Defense is points prevented; blocks don't count.
  assert.deepEqual(OVR.actionShares('1v1'), { active: 0.60, inactive: 0.40 });
  assert.deepEqual(OVR.actionShares('2v2'), { active: 0.60, inactive: 0.40 });
  const w1 = OVR.actionWeights('1v1'), w3 = OVR.actionWeights('3v3');
  assert.deepEqual(Object.keys(w1), ['points', 'stops', 'feeds']);
  near(w1.points, 0.60); near(w1.stops, 0.40); near(w1.feeds, 0);
  near(w3.points, 0.60); near(w3.stops, 0.40); near(w3.feeds, 0);
  for (const w of [w1, w3]) near(w.points + w.stops + w.feeds, 1);
  const drivers = [
    { name: 'A', actions: { points: { avg: 800, n: 15 }, stops: { avg: -20, n: 15 }, blocks: { avg: 9, n: 15 } } },
    { name: 'B', actions: { points: { avg: 600, n: 15 }, stops: { avg: 40, n: 15 }, blocks: { avg: 0, n: 15 } } }
  ];
  const a = OVR.rateMode('1v1', drivers, []).get('a');
  assert.equal(a.actions.blocks, undefined);
  assert.equal(a.actions.feeds, null);
  assert.equal(a.defenseScore, a.actions.stops.score);
  // Feeding not measured: inactive is the defense score alone and keeps its full 40%
  assert.equal(a.inactiveScore, a.actions.stops.score);
  assert.equal(a.action, OVR.round(0.60 * a.actions.points.raw + 0.40 * a.actions.stops.raw));
  near(a.partShares.points, 0.60); near(a.partShares.stops, 0.40); near(a.partShares.feeds, 0);
});

test('model 11: the current score covers every season; records add up across seasons', () => {
  const day = 864e5, now = Date.parse('2026-12-01T00:00:00Z');
  // Season 1 rows come from model 10. Season 2 rows are scored over every season's games, so their score stands as is.
  const s1 = [{ player: 'Burgers', m1_skill: 95, m1_pointsScore: 97, m1_pointsAvg: 700, m1_pointsAdjustedN: 50, m1_resultGames: 50,
      m1_wins: 150, m1_losses: 50, m1_games: 200, m1_rating: 1700, m2_skill: 90, m2_games: 80, m2_wins: 60, m2_losses: 20, wv: 10 },
    { player: 'Gone', m3_skill: 95, m3_games: 120, m3_wins: 90, m3_losses: 30, m3_rating: 1500, region: 'EU', wv: 10 }];
  const s2 = [{ player: 'Burgers', m1_skill: 88, m1_pointsScore: 85, m1_pointsAvg: 820, m1_pointsAdjustedN: 50, m1_resultGames: 50,
      m1_shares: { points: 0.5, stops: 0.3, feeds: 0.2 }, m1_wins: 15, m1_losses: 5, m1_games: 20, m1_rating: 1400, m1_gamesAt: now - 2 * day,
      m2_skill: 91, m2_resultGames: 70, m2_games: 0, m2_wins: 0, m2_losses: 0, wv: OVR.VERSION },
    // Not on a top board this season: carried over with no record of its own, scored from archived games
    { player: 'Gone', carried: true, m3_skill: 93, m3_resultGames: 70, m3_rating: 1350, m3_games: 0, m3_wins: 0, m3_losses: 0, lastPlayed: '2026-11-27', wv: OVR.VERSION }];
  for (let i = 0; i < 5; i++) { s1.push({ player: 'X' + i, m1_skill: 75, m1_games: 50, wv: 10 }); s2.push({ player: 'X' + i, m1_skill: 75, m1_games: 50, wv: OVR.VERSION }); }
  const window = { FP_OVR: OVR, FP_SEASON_SEL: { id: 'all', ids: ['1', '2'] }, FP_S: {
    1: { players: s1, meta: { fullAt: '2026-11-28T00:00:00Z' } }, 2: { players: s2, meta: { fullAt: '2026-12-01T00:00:00Z' } } } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'seasons.js'), 'utf8'), { window });
  const by = new Map(window.FP_DATA.players.map((p) => [p.player, p]));
  const b = by.get('Burgers'), g = by.get('Gone');
  // Scores and their parts: this season's row only, nothing blended in from Season 1
  assert.equal(b.m1_skill, 88);
  assert.equal(b.m1_pointsScore, 85);
  assert.equal(b.m1_season1, undefined);
  assert.equal(b.m1_season2Share, 1);
  assert.deepEqual(Object.keys(b.m1_shares), ['points', 'stops', 'feeds']);
  near(b.m1_shares.points, 0.5); near(b.m1_shares.stops, 0.3); near(b.m1_shares.feeds, 0.2);
  // A mode played only last season still has its score from those games
  assert.equal(b.m2_skill, 91);
  assert.equal(g.m3_skill, 93);
  // The card's per-game stats and game counts are the score's own games; records add up across seasons
  assert.equal(b.m1_pointsAvg, 820);
  assert.equal(b.m1_pointsAdjustedN, 50);
  assert.equal(b.m1_resultGames, 50);
  assert.equal(b.m1_wins, 165);
  assert.equal(b.m1_games, 220);
  assert.equal(b.m2_wins, 60);
  assert.equal(g.m3_wins, 90);
  // Ratings: the newest season the mode was played in. A carried driver has no games this season, so Season 1's.
  assert.equal(b.m1_rating, 1400);
  assert.equal(g.m3_rating, 1500);
  assert.equal(g.m3_ratingSeason, '1');
  assert.equal(g.region, 'EU');
  assert.equal(g.lastPlayed, '2026-11-27');
});

test('model 11 history snapshots are used as they are', () => {
  const s1 = [{ player: 'Matt', m2_skill: 96, m2_games: 250, m2_resultGames: 60, wv: 10 }];
  const s2 = [{ player: 'Matt', m2_skill: 84, m2_games: 38, m2_resultGames: 70, wv: OVR.VERSION }];
  for (let i = 0; i < 5; i++) { s1.push({ player: 'X' + i, m2_skill: 75, m2_games: 50, wv: 10 }); s2.push({ player: 'X' + i, m2_skill: 75, m2_games: 50, wv: OVR.VERSION }); }
  const history = { '2026-11-30': { Matt: [84, null, 84, null, null, 1200, null, OVR.VERSION, null, 0, 38, 0, 0] }, '2026-11-29': { Matt: [70, null, 70, null, null, 1200, null, 10, null, 0, 30, 0, 0] } };
  const window = { FP_OVR: OVR, FP_SEASON_SEL: { id: 'all', ids: ['1', '2'] }, FP_S: {
    1: { players: s1, meta: { fullAt: '2026-11-28T00:00:00Z' } }, 2: { players: s2, history, meta: { fullAt: '2026-12-01T00:00:00Z' } } } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'seasons.js'), 'utf8'), { window });
  assert.equal(window.FP_DATA.history['2026-11-30'].Matt[2], 84);
  // Snapshots from another model version are left out
  assert.equal(window.FP_DATA.history['2026-11-29'].Matt, undefined);
});

test('drivers from earlier seasons are carried over, with their rating on this season\'s scale', () => {
  // 12 drivers played both seasons: Season 1 ratings run 1000..1550, this season's are half as spread around 1200
  const now = [], earlier = [];
  for (let i = 0; i < 12; i++) {
    now.push({ player: 'P' + i, m1_rating: 1200 + 25 * (i - 5.5) });
    earlier.push({ player: 'p' + i, m1_rating: 1000 + 50 * i });
  }
  earlier.push({ player: 'Gone', m1_rating: 1550, m3_rating: 1400, region: 'NA', was: ['Old'], m1_wins: 70 });
  earlier.push({ player: 'Gone', m1_rating: 900 });   // an older season's row for the same driver: the newest one counts
  const carried = OVR.carriedDrivers(now, earlier);
  assert.equal(carried.length, 1);
  const g = carried[0];
  assert.equal(g.player, 'Gone');
  assert.equal(g.carried, true);
  assert.equal(g.region, 'NA');
  // Top of Season 1's spread lands at the top of this season's: 1550 -> 1337.5 (rounded)
  assert.equal(g.m1_rating, 1338);
  assert.equal(g.m3_rating, 1400);   // too few drivers to line 3v3 up: kept as it was
  assert.equal(g.m1_wins, 0);        // records come from the saved seasons on the site
  assert.equal(g.m1_games, 0);

  // Scored from games in hand even with no record this season; last played is the newest game
  const t0 = Date.parse('2026-11-20T00:00:00Z'), asOf = Date.parse('2026-12-01T00:00:00Z');
  const games = [];
  for (let i = 0; i < 12; i++) games.push({ id: 'g' + i, mode: '1v1', at: t0 + i * 36e5, A: ['Gone'], B: ['P' + (i % 12)], y: i % 3 ? 1 : 0, score: [600, 500] });
  const players = [...now.map((p) => ({ ...p, m1_games: 30 })), g];
  OVR.applyRanked(players, games, asOf);
  assert.ok(Number.isFinite(g.m1_skill));
  assert.equal(g.m1_resultGames, 12);
  assert.equal(g.lastPlayed, '2026-11-20');
  assert.equal(g.daysInactive, 11);
});

test('ranked games add up across seasons under the current name', () => {
  // Season 1 lists both names (FRSim kept the old one for a while): the row with more games counts
  const window = { FP_OVR: OVR, FP_SEASON_SEL: { id: '2', ids: ['2'] }, FP_ALIAS_BASE: { Pongo: 'Homeless_Gamer' },
    FP_CAREER_BASE: { 1: { Pongo: 70, Homeless_Gamer: 10, Few: 40 }, 2: { Homeless_Gamer: 45, Few: 30 } },
    FP_S: { 2: { players: [{ player: 'Homeless_Gamer', was: ['Pongo'], m1_skill: 80, m1_games: 45, wv: OVR.VERSION }], meta: {} } } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'seasons.js'), 'utf8'), { window });
  assert.equal(window.FP_CAREER.Homeless_Gamer, 115);
  assert.equal(window.FP_CAREER.Pongo, undefined);
  assert.equal(window.FP_CAREER.Few, 70);   // under 100: shown, not ranked
});

test('earlier seasons keep their own order but sit on the current scale, small samples pulled to 75', () => {
  const place = OVR.archivedScale([40, 50, 60, 70, 80]);
  assert.equal(place(60, 1e9), 75);
  assert.equal(place(80, 15), OVR.round(75 + 10 * 20 / Math.sqrt(200) * 0.5));
  assert.ok(place(80, 15) < place(80, 300));
  assert.ok(place(70, 300) > place(60, 300));
  assert.equal(OVR.archivedScale([1, 2])(1, 10), null);
});

test('model 13: with no defense or feeding measured, scoring alone is the starting OVR', () => {
  const drivers = [
    { name: 'A', actions: { points: { avg: 600, n: 15 } } },
    { name: 'B', actions: { points: { avg: 800, n: 15 } } }
  ];
  const a = OVR.rateMode('1v1', drivers, []).get('a');
  assert.equal(a.actions.stops, null);
  assert.equal(a.actions.feeds, null);
  assert.equal(a.inactiveScore, null);
  assert.equal(OVR.round(a.startingOvr), a.actions.points.score);
  near(a.partShares.points, 1);
});

test('official ranked block counts are matched to their drivers and retain zeroes', async () => {
  const match = { id: 'game', at: 5000, mode: '1v1', A: ['A'], B: ['B'], y: 1, score: [874, 770] };
  const detail = {
    id: 'game', at: 4998, mode: '1v1', score: { blue: { total: 874 }, red: { total: 770 } },
    players: [{ name: 'B', alliance: 'red', blocked: 2 }, { name: 'A', alliance: 'blue', blocked: 0 }]
  };
  assert.equal(rankedStats.officialBlocks(match, { ...detail, id: 'different' }), null);
  assert.equal(rankedStats.officialBlocks(match, { ...detail, at: 2000 }), null);
  assert.equal(rankedStats.officialBlocks(match, { ...detail, players: [{ ...detail.players[0], name: 'C' }, detail.players[1]] }), null);
  assert.deepEqual(rankedStats.officialBlocks(match, { ...detail, players: [{ ...detail.players[0], blocked: null }, detail.players[1]] }).counts, [['A', 0]]);
  await rankedStats.collect([match], async () => detail);
  assert.deepEqual(match.playerBlocks, [['B', 2], ['A', 0]]);
  const players = [{ player: 'A', m1_games: 5, m1_rating: 1200 }, { player: 'B', m1_games: 5, m1_rating: 1200 }];
  // Block counts are still read, but they no longer count toward OVR: drivers alike except blocks rate alike
  const twin = { ...match, id: 'twin', at: 4000, playerBlocks: [['A', 9], ['B', 0]] };
  const alike = [{ player: 'A', m1_games: 5, m1_rating: 1200 }, { player: 'B', m1_games: 5, m1_rating: 1200 }];
  OVR.applyRanked(players, [match], 5000);
  OVR.applyRanked(alike, [twin], 5000);
  assert.equal(players[0].m1_skill, alike[0].m1_skill);
  assert.equal(players[0].m1_blocksScore, undefined);
  assert.equal(players[0].m1_shares.blocks, undefined);
  const swapped = { ...match, A: match.B, B: match.A, y: 0, score: [770, 874], playerBlocks: undefined };
  await rankedStats.collect([swapped], async () => null, [match], 0);
  assert.deepEqual(swapped.playerBlocks, match.playerBlocks);
});
test('wins over stronger opponents and with weaker teammates earn more', () => {
  const scorer = (name, avg) => ({ name, actions: { points: { avg, n: 30 } } });
  const drivers = [scorer('Driver', 700), scorer('High', 900), scorer('Low', 500), scorer('Other', 700), scorer('Mate', 700), scorer('Third', 700)];
  const adjust = (mode, A, B, y) => OVR.rateMode(mode, drivers, [{ id: 'game', A, B, y }]).get('driver').adjustment;
  assert.ok(adjust('1v1', ['Driver'], ['High'], 1) > adjust('1v1', ['Driver'], ['Low'], 1));
  assert.ok(adjust('1v1', ['Driver'], ['High'], 0) > adjust('1v1', ['Driver'], ['Low'], 0));
  assert.ok(adjust('2v2', ['Driver', 'Low'], ['High', 'Other'], 1) > adjust('2v2', ['Driver', 'High'], ['Low', 'Other'], 1));
  assert.ok(adjust('3v3', ['Driver', 'Low', 'Mate'], ['High', 'Other', 'Third'], 1) >
    adjust('3v3', ['Driver', 'High', 'Mate'], ['Low', 'Other', 'Third'], 1));
});

test('ranked scoring deduplicates games and scores team modes from alliance totals', () => {
  const players = [
    { player: 'A', m1_games: 5, m2_games: 5, m1_rating: 1100, m2_rating: 1150 },
    { player: 'B', m1_games: 5, m2_games: 5, m1_rating: 1000, m2_rating: 1050 }
  ];
  const game = { mode: '1v1', id: 'solo', A: ['A'], B: ['B'], y: 1, score: [700, 640] };
  OVR.applyRanked(players, [
    game, { ...game, A: ['b'], B: ['a'], y: 0, score: [640, 700] },
    { mode: '2v2', id: 'team', A: ['A', 'C'], B: ['B', 'D'], y: 0.5, score: [1200, 1200] },
    { mode: '2v2', id: 'partial', A: ['A'], B: ['B', 'D'], y: 1 }
  ]);
  assert.equal(players[0].m1_pointsAvg, 700);
  assert.equal(players[0].m1_pointsAdjustedN, 1);
  assert.equal(players[0].m2_pointsAvg, 600);
  assert.equal(players[0].m2_resultGames, 1);
  assert.equal(players[0].m3_skill, null);
  assert.equal(players[0].m1_resultGames, 1);
});

test('model 14: modes count the same; a mode not played counts part of the way to the driver\'s own average', () => {
  const w = OVR.rankedModeWeights;
  assert.deepEqual(w, { '1v1': 1 / 3, '2v2': 1 / 3, '3v3': 1 / 3 });
  assert.equal(OVR.MISSING_KEEP, 0.3);
  // Same 2v2 and 3v3: the driver who also plays 1v1 at that level ranks above the one who skips it
  const all = OVR.rankedOverall({ m1_skill: 85, m2_skill: 85, m3_skill: 85 });
  const skips = OVR.rankedOverall({ m2_skill: 85, m3_skill: 85 });
  assert.equal(all, 85);
  assert.equal(skips, OVR.round((78 + 85 + 85) / 3));
  assert.ok(all > skips);
  // A strong driver who skips a mode is not dragged down to an average driver's level there
  assert.ok(OVR.rankedOverall({ m2_skill: 90, m3_skill: 90 }) > OVR.rankedOverall({ m1_skill: 75, m2_skill: 90, m3_skill: 90 }));
  // A weak driver who skips a mode gets no lift above their own level
  assert.ok(OVR.rankedOverall({ m2_skill: 65, m3_skill: 65 }) <= 70);
  // A mode played well below average counts as it is
  assert.ok(OVR.rankedOverall({ m1_skill: 60, m2_skill: 85, m3_skill: 85 }) < skips);
  assert.equal(OVR.rankedOverall({}), null);
  // Scoring (overall board): each mode's active part mixed the same way; no active part anywhere, no Scoring
  assert.equal(OVR.scoringOverall({ m1_pointsScore: 90, m3_pointsScore: 80 }), OVR.round((90 + 80 + 78) / 3));
  assert.equal(OVR.scoringOverall({ m1_skill: 90 }), null);
  const players = [{ player: 'A', m1_games: 5, m1_rating: 1000 }, { player: 'B', m1_games: 5, m1_rating: 1000 }];
  OVR.applyRanked(players, [{ id: 'g', mode: '1v1', A: ['A'], B: ['B'], y: 1, score: [800, 600] }], 0);
  const one = players[0].m1_pointsScore;
  // One game in 1v1 keeps 1 / 11 of its distance from the missing-mode value (MODE_PULL)
  const miss = 75 + (one - 75) * 0.3;
  assert.equal(players[0].scoringOverall, OVR.round((miss + (one - miss) / 11 + 2 * miss) / 3));
});

test('model 29: a mode from few games counts partly as a missing mode in Ranked OVR', () => {
  assert.equal(OVR.MODE_PULL, 10);
  const full = { m1_skill: 80, m1_resultGames: 75, m2_skill: 80, m2_resultGames: 150, m3_skill: 95, m3_resultGames: 150 };
  // Each mode keeps games / (games + 10) of its distance from the missing-mode value (75 + (85 - 75) * 0.3 = 78)
  const keep = (v, g) => 78 + (v - 78) * g / (g + 10);
  assert.equal(OVR.rankedOverall(full), OVR.round((keep(80, 75) + keep(80, 150) + keep(95, 150)) / 3));
  assert.equal(OVR.rankedOverall({ ...full, m3_resultGames: 10 }), OVR.round((keep(80, 75) + keep(80, 150) + keep(95, 10)) / 3));
  assert.ok(OVR.rankedOverall({ ...full, m3_resultGames: 10 }) < OVR.rankedOverall(full));
  // A weak thin mode costs less too
  assert.ok(OVR.rankedOverall({ ...full, m3_skill: 60, m3_resultGames: 10 }) > OVR.rankedOverall({ ...full, m3_skill: 60 }));
});

test('model 29: a player with few games is taken as a weak defender until their games say otherwise', () => {
  assert.ok(OVR.LOW_TARGET.defense < 0);
  // Scorers put up 600 against ordinary defenders over many games, and 600 against New in one game each
  const games = []; let id = 0;
  for (const scorer of ['S1', 'S2', 'S3', 'S4']) {
    for (const opp of ['D1', 'D2', 'D3']) for (let i = 0; i < 10; i++) games.push({ id: 'g' + id++, mode: '1v1', A: [scorer], B: [opp], y: 1, score: [600, 550] });
    games.push({ id: 'g' + id++, mode: '1v1', A: [scorer], B: ['New'], y: 1, score: [600, 550] });
  }
  const rows = OVR.scoreRows(games, '1v1', () => 1);
  const gap = (m) => m.driver('new').stops.avg - m.driver('d1').stops.avg;
  const plain = OVR.scoringModel(rows), low = OVR.scoringModel(rows, { low: true });
  // New (4 games) is aimed further below average than D1 (40 games)
  assert.ok(gap(low) < gap(plain) - 5);
});

test('model 30/31: a mode OVR loses 0.5 a day of its games\' average age past the mode\'s typical age, up to 30 days', () => {
  const day = 864e5, now = 100 * day;
  assert.equal(OVR.ageAdjustment(now - 4 * day, now), -2);
  assert.equal(OVR.ageAdjustment(now - 90 * day, now), -15);
  assert.equal(OVR.ageAdjustment(now, now), 0);
  assert.equal(OVR.ageAdjustment(null, now), 0);
  // Model 31: counted from the mode's typical age
  assert.equal(OVR.ageAdjustment(now - 4 * day, now, 6), 1);
  assert.equal(OVR.ageAdjustment(now - 90 * day, now, 6), -12);
  // Two drivers with the same games, one set played 10 days earlier: the older one ends 5 lower
  const games = [];
  for (let i = 0; i < 20; i++) {
    games.push({ id: 'n' + i, mode: '1v1', A: ['Now'], B: ['Opp' + (i % 4)], y: i % 3 ? 1 : 0, score: [600 + i, 590], at: now - day + i });
    games.push({ id: 'o' + i, mode: '1v1', A: ['Old'], B: ['Opp' + (i % 4)], y: i % 3 ? 1 : 0, score: [600 + i, 590], at: now - 11 * day + i });
  }
  const players = ['Now', 'Old'].map((player) => ({ player, m1_games: 20 }));
  OVR.applyRanked(players, games, now);
  const [a, b] = players;
  // The typical age is the median of the two (6 days), so the gap of 5 splits evenly and the field stays centered
  assert.equal(a.m1_ageAdjustment, 2.5);
  assert.equal(b.m1_ageAdjustment, -2.5);
  assert.ok(a.m1_ownSkill - b.m1_ownSkill > 4);
});

test('model 32: each mode OVR leans toward the driver\'s level in the modes they play, and Ranked OVR is built from the modes\' own OVRs', () => {
  assert.deepEqual(OVR.BORROW, { '1v1': 0.5, '2v2': 0.7, '3v3': 0.7 });   // 0.4 / 0.6 until model 39
  const day = 864e5, now = 100 * day, games = [];
  // Ace scores well in 1v1 and plays an even 2v2 record; the 2v2 OVR leans toward Ace's Ranked OVR
  for (let i = 0; i < 30; i++) {
    games.push({ id: 'a' + i, mode: '1v1', A: ['Ace'], B: ['Opp' + (i % 5)], y: 1, score: [800, 600], at: now - day + i });
    games.push({ id: 'b' + i, mode: '1v1', A: ['Opp' + ((i + 1) % 5)], B: ['Opp' + ((i + 2) % 5)], y: i % 2, score: [600 + i % 3, 600], at: now - day + i });
    games.push({ id: 'c' + i, mode: '2v2', A: ['Ace', 'M' + (i % 3)], B: ['M' + ((i + 1) % 3), 'M' + ((i + 2) % 3)], y: i % 2, score: [700, 700 - (i % 2 ? -5 : 5)], at: now - day + i });
  }
  const players = ['Ace', 'Opp0', 'Opp1', 'M0', 'M1'].map((player) => ({ player, m1_games: 30, m2_games: 30 }));
  OVR.applyRanked(players, games, now);
  const ace = players[0];
  for (const [mode, k] of OVR.MODES) {
    if (ace[k + 'ownSkill'] == null) continue;
    assert.equal(ace[k + 'borrowAdjustment'], OVR.round(OVR.BORROW[mode] * (OVR.playedLevel(ace, k) - ace[k + 'ownSkill'])));
    assert.ok(Math.abs(ace[k + 'skill'] - (ace[k + 'ownSkill'] + ace[k + 'borrowAdjustment'])) < 0.11);
  }
  assert.ok(ace.m1_skill < ace.m1_ownSkill && ace.m2_skill > ace.m2_ownSkill);
  // Ranked OVR is the same whether read from the stored player (borrowed skills) or rebuilt: it uses ownSkill
  assert.equal(OVR.rankedOverall(ace), ace.rankedOverall);
  // A second run on the same objects gives the same values (no stale own OVR)
  const flat = () => JSON.stringify(players.map((p) => Object.entries(p).sort(([a], [b]) => a.localeCompare(b))));
  const before = flat();
  OVR.applyRanked(players, games, now);
  assert.equal(flat(), before);
});

test('model 15: a driver does not take the defense of the teammate they queue with', () => {
  // Wall prevents 60 points a game and Rider none. They play 40 games together and 6 each apart; others fill the pool.
  const pool = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'], def = { Wall: 60 }, games = [];
  const play = (A, B) => { const at = games.length + 1, sa = 600 - B.reduce((s, n) => s + (def[n] || 0), 0), sb = 600 - A.reduce((s, n) => s + (def[n] || 0), 0);
    games.push({ id: 'g' + at, mode: '2v2', A, B, y: sa > sb ? 1 : sa < sb ? 0 : 0.5, score: [sa, sb], at }); };
  for (let k = 0; k < 40; k++) play(['Wall', 'Rider'], [pool[k % 8], pool[(k + 3) % 8]]);
  for (let k = 0; k < 6; k++) { play(['Wall', pool[k % 8]], [pool[(k + 1) % 8], pool[(k + 5) % 8]]); play(['Rider', pool[(k + 2) % 8]], [pool[(k + 4) % 8], pool[(k + 6) % 8]]); }
  for (let k = 0; k < 60; k++) play([pool[k % 8], pool[(k + 1) % 8]], [pool[(k + 2) % 8], pool[(k + 5) % 8]]);
  const m = OVR.scoringModel(OVR.scoreRows(games, '2v2', () => 1));
  // Model 14's heavier pull gave Wall 37 and Rider 7 (Rider took part of Wall's defense)
  assert.ok(m.defense.get('wall') > 45, 'Wall keeps most of their 60');
  assert.ok(Math.abs(m.defense.get('rider')) < 5, 'Rider gets about none of it');
});

test('model 13: the FRSim rating plays no part in OVR', () => {
  const names = ['A', 'B', 'C', 'D'];
  const games = []; let id = 0;
  for (let i = 0; i < 40; i++) games.push({ id: 'g' + id++, mode: '1v1', A: [names[i % 4]], B: [names[(i + 1) % 4]], y: i % 3 ? 1 : 0,
    score: [500 + 40 * (i % 4), 520], at: 1000 + i });
  const score = (ratings) => {
    const players = names.map((player, i) => ({ player, m1_games: 20, m1_rating: ratings[i] }));
    OVR.applyRanked(players, games, 2000);
    return players.map((p) => [p.m1_skill, p.m1_pointsScore, p.m1_stopsScore, p.rankedOverall]);
  };
  assert.deepEqual(score([1600, 1200, 900, 600]), score([600, 900, 1200, 1600]));
  assert.deepEqual(score([1600, 1200, 900, 600]), score([null, null, null, null]));
});

test('model 13: a part from few games sits near average, by game count, not by how old the games are', () => {
  assert.equal(OVR.PART_PULL, 3);   // 5 until model 39
  const drivers = ['A', 'B', 'C', 'D', 'E', 'F'].map((name, i) => ({ name, actions: { points: { avg: i ? 500 + 20 * i : 800, n: 5, weight: 5 } } }));
  const fresh = OVR.rateMode('1v1', drivers, []).get('a');
  // A small recency weight (from an older formula) doesn't change it: the count is what counts
  const old = OVR.rateMode('1v1', drivers.map((d) => ({ ...d, actions: { points: { ...d.actions.points, weight: 0.3 } } })), []).get('a');
  near(old.actions.points.raw, fresh.actions.points.raw);
  // 5 games keep 5 / (5 + PART_PULL) of the way from 75 to the measurement; 45 games keep 45 / (45 + PART_PULL)
  const many = OVR.rateMode('1v1', drivers.map((d) => ({ ...d, actions: { points: { ...d.actions.points, n: 45 } } })), []).get('a');
  near((fresh.actions.points.raw - 75) / (many.actions.points.raw - 75), (5 / (5 + OVR.PART_PULL)) / (45 / (45 + OVR.PART_PULL)));
});

test('model 22: older ranked games count less (half every 21 days); tournaments halve every 7 days', () => {
  const day = 864e5;
  const now = Date.UTC(2026, 10, 29);
  assert.equal(OVR.recency(now - 21 * day, now, OVR.RANKED_HALF_LIFE), 0.5);
  assert.equal(OVR.recency(now - 7 * day, now, OVR.TOURNAMENT_HALF_LIFE), 0.5);
  const players = [{ player: 'A', m1_games: 5 }, { player: 'B', m1_games: 5 }];
  const games = [
    { id: 'win', at: now, mode: '1v1', A: ['A'], B: ['B'], y: 1, score: [800, 600] },
    { id: 'loss', at: now - 21 * day, mode: '1v1', A: ['A'], B: ['B'], y: 0, score: [500, 600] }
  ];
  OVR.applyRanked(players, games, now);
  // 800 counts once, 500 counts half: (800 + 250) / 1.5 = 700
  assert.equal(players[0].m1_pointsAvg, 700);
  const recentWin = [players[0].m1_skill, players[0].m1_resultAdjustment];
  [games[0].at, games[1].at] = [games[1].at, games[0].at];
  OVR.applyRanked(players, games, now);
  // The same two games with the loss recent: lower points average and a lower OVR. (The result adjustment is not compared:
  // since model 25's lighter pull the fit already expects the recent winner to win, so that win earns little.)
  assert.equal(players[0].m1_pointsAvg, 600);
  assert.ok(players[0].m1_skill < recentWin[0]);
});

test('the points model separates driver skill from robot choice', () => {
  const games = []; let id = 0;
  const play = (driver, robot, points, count) => {
    for (let i = 0; i < count; i++) games.push({ id: 'g' + id++, mode: '1v1', A: [driver], B: ['Opp' + (id % 5)], y: 1, score: [points, 600], robots: [[driver, robot]] });
  };
  play('bridge1', 101, 500, 40); play('bridge1', 202, 620, 40);
  play('bridge2', 101, 650, 40); play('bridge2', 202, 770, 40);
  play('slowDriver', 101, 650, 10); play('fastDriver', 202, 650, 10);
  const model = OVR.scoringModel(OVR.scoreRows(games, '1v1', () => 1));
  const slow = model.driver('slowdriver'), fast = model.driver('fastdriver');
  assert.equal(slow.rawAvg, fast.rawAvg);
  assert.ok(model.robot.get('202') - model.robot.get('101') > 80);
  assert.ok(slow.points.avg > fast.points.avg + 60);
  assert.ok(fast.baseline > slow.baseline + 60);
});

test('defense counts points prevented, even with no blocks', () => {
  // Scorers put up 700 against three ordinary defenders who block often, and 500 against Wall, who never blocks
  const games = []; let id = 0;
  for (const scorer of ['S1', 'S2', 'S3', 'S4']) {
    for (const opp of ['D1', 'D2', 'D3']) for (let i = 0; i < 4; i++) games.push({ id: 'g' + id++, mode: '1v1', A: [scorer], B: [opp], y: 1, score: [700, 600], playerBlocks: [[opp, 3]] });
    for (let i = 0; i < 4; i++) games.push({ id: 'g' + id++, mode: '1v1', A: [scorer], B: ['Wall'], y: 0, score: [500, 600], playerBlocks: [['Wall', 0]] });
  }
  const players = ['Wall', 'D1', 'D2', 'D3'].map((player) => ({ player, m1_games: 16, m1_rating: 1200 }));
  OVR.applyRanked(players, games, 0);
  const [wall, d1] = players;
  assert.ok(wall.m1_stopsAvg - d1.m1_stopsAvg > 100);
  assert.ok(wall.m1_defenseScore > d1.m1_defenseScore);
  assert.ok(wall.m1_skill > d1.m1_skill);
});

test('expected results use both sides scoring and defense, including drivers outside the top 100', () => {
  const games = []; let id = 0;
  for (const opp of ['X', 'Y', 'Z']) for (let i = 0; i < 6; i++) {
    games.push({ id: 'g' + id++, mode: '1v1', A: ['Strong'], B: [opp], y: 1, score: [800, 550] });
    games.push({ id: 'g' + id++, mode: '1v1', A: ['Weak'], B: [opp], y: 0, score: [500, 550] });
  }
  const model = OVR.scoringModel(OVR.scoreRows(games, '1v1', () => 1));
  assert.ok(model.winChance({ id: 'new', A: ['Strong'], B: ['Weak'] }) > 0.8);
  assert.ok(model.winChance({ id: 'new', A: ['Weak'], B: ['Strong'] }) < 0.2);
  assert.ok(Math.abs(model.winChance({ id: 'new', A: ['X'], B: ['Y'] }) - 0.5) < 0.05);
});

test('a reference group sets the scale, so a weak field does not inflate the top', () => {
  const drivers = [
    { name: 'Top', rating: 1500, actions: { points: { avg: 900, n: 40 } } },
    ...[800, 820, 840, 860].map((avg, i) => ({ name: 'Rated' + i, rating: 1300, actions: { points: { avg, n: 40 } } })),
    ...Array.from({ length: 30 }, (_, i) => ({ name: 'Weak' + i, actions: { points: { avg: 300, n: 40 } } }))
  ];
  const all = OVR.rateMode('3v3', drivers, []).get('top');
  const rated = OVR.rateMode('3v3', drivers, [], { reference: (d) => d.rating != null }).get('top');
  assert.ok(all.actions.points.raw > 90);
  assert.ok(rated.actions.points.raw < 90);
});

test('a mode with no measured games gets no score, even with a rating', () => {
  const games = [];
  for (let i = 0; i < 6; i++) games.push({ id: 'g' + i, mode: '2v2', A: ['A', 'B'], B: ['C', 'D'], y: 1, score: [900, 800] });
  // A played 6 ranked 1v1 games that aren't in the data, so 1v1 can't be measured: only the rating is known
  const players = [{ player: 'A', m1_games: 6, m1_rating: 700, m2_games: 6, m2_rating: 1200 }, { player: 'C', m2_games: 6, m2_rating: 1100 }];
  OVR.applyRanked(players, games, 0);
  assert.equal(players[0].m1_skill, null);
  assert.ok(players[0].m2_skill != null);
  // The modes without a score count 30% of the way from 75 to the one mode played; 2v2 from 6 games keeps 6 / 16 of its
  // distance from that (MODE_PULL)
  const m2 = players[0].m2_ownSkill, miss = 75 + (m2 - 75) * 0.3;
  assert.equal(players[0].rankedOverall, OVR.round((miss + (m2 - miss) * 6 / 16 + 2 * miss) / 3));
});

test('each driver counts only their last 100 games in 1v1 and last 200 in 2v2 and 3v3', () => {
  assert.deepEqual(OVR.RANKED_WINDOW, { '1v1': 100, '2v2': 200, '3v3': 200 });   // 75 / 150 in models 23-38
  const n1 = OVR.RANKED_WINDOW['1v1'], nt = OVR.RANKED_WINDOW['2v2'];
  // Hot and Steady play the same recent games (600 against the same opponents); Hot also had 30 older games at 1000.
  // Only each driver's last n1 count, so the old streak doesn't lift Hot above Steady.
  const games = [], pool = ['P1', 'P2', 'P3', 'P4'];
  const play = (driver, points, at, opp) => games.push({ id: driver + at, mode: '1v1', A: [driver], B: [opp], y: points > 600 ? 1 : 0.5, score: [points, 600], at });
  for (let i = 0; i < 30; i++) play('Hot', 1000, 1000 + i, pool[i % 4]);
  for (let i = 0; i < n1; i++) { play('Hot', 600, 2000 + i, pool[i % 4]); play('Steady', 600, 2000 + i, pool[i % 4]); }
  const windows = OVR.recentWindows(games, '1v1', n1);
  assert.equal(windows.get('hot').size, n1);
  assert.ok([...windows.get('hot')].every((id) => games.find((g) => g.id === id).at >= 2000));
  // Without windows the old games would count
  const all = OVR.scoringModel(OVR.scoreRows(games, '1v1', () => 1));
  assert.ok(all.driver('hot').points.avg > all.driver('steady').points.avg + 50);
  const players = ['Hot', 'Steady', ...pool].map((player) => ({ player, m1_games: 105, m1_rating: 1200 }));
  OVR.applyRanked(players, games, 3000);
  const [hot, steady] = players;
  assert.equal(hot.m1_resultGames, n1);
  assert.equal(hot.m1_pointsAdjustedN, n1);
  near(hot.m1_pointsScore, steady.m1_pointsScore, 0.6);
  near(hot.m1_skill, steady.m1_skill, 0.6);
  // Team modes keep nt
  const team = [];
  for (let i = 0; i < nt + 30; i++) team.push({ id: 't' + i, mode: '2v2', A: ['T1', 'T2'], B: ['T3', 'T4'], y: 1, score: [700, 600], at: i });
  assert.equal(OVR.recentWindows(team, '2v2', nt).get('t1').size, nt);
  const four = ['T1', 'T2', 'T3', 'T4'].map((player) => ({ player, m2_games: nt + 30, m2_rating: 1200 }));
  OVR.applyRanked(four, team, 200);
  assert.equal(four[0].m2_resultGames, nt);
});

test('team points are split by each driver\'s own points when the match lists them', () => {
  const game = { id: 'g', mode: '2v2', A: ['A', 'B'], B: ['C', 'D'], y: 1, score: [1000, 800], playerPoints: [['A', 690], ['B', 230], ['C', 400], ['D', 380]] };
  const rows = OVR.scoreRows([game], '2v2', () => 1);
  assert.equal(rows.length, 4);
  const a = rows.find((r) => r.off.length === 1 && r.off[0][0] === 'a');
  near(a.y, 1000 * 690 / 920);
  near(a.defScale, 0.5);
  // A side without every driver's points stays one alliance row
  assert.equal(OVR.scoreRows([{ ...game, playerPoints: [['A', 690], ['C', 400]] }], '2v2', () => 1).length, 2);
});

test('per-driver points separate a driver from the teammate carrying them', () => {
  const games = []; let id = 0;
  for (const [x, y] of [['O1', 'O2'], ['O3', 'O4'], ['O5', 'O6']]) for (let i = 0; i < 8; i++) {
    games.push({ id: 'g' + id++, mode: '2v2', A: ['Star', 'Carried'], B: [x, y], y: 1, score: [1000, 800],
      playerPoints: [['Star', 760], ['Carried', 240], [x, 400], [y, 400]] });
  }
  const fit = (gs) => OVR.scoringModel(OVR.scoreRows(gs, '2v2', () => 1));
  const split = fit(games);
  assert.ok(split.driver('star').points.avg - split.driver('carried').points.avg > 300);
  // From alliance totals alone the two can't be told apart
  const blind = fit(games.map(({ playerPoints, ...g }) => g));
  assert.ok(Math.abs(blind.driver('star').points.avg - blind.driver('carried').points.avg) < 1);
  // Defense is counted once per game, not once per scoring teammate
  assert.equal(split.driver('o1').stops.n, 8);
});

test('feeding counts fuel fed per game, with the robot\'s effect taken out', () => {
  const games = []; let id = 0;
  const play = (driver, robot, fed, count) => {
    for (let i = 0; i < count; i++) games.push({ id: 'g' + id++, mode: '1v1', A: [driver], B: ['Opp' + (id % 4)], y: 1, score: [700, 600],
      robots: [[driver, robot]], playerFed: [[driver, fed]] });
  };
  // Drivers who switch robots show robot 2 adds about 100 fed per game
  play('bridge1', 1, 50, 20); play('bridge1', 2, 150, 20); play('bridge2', 1, 80, 20); play('bridge2', 2, 180, 20);
  play('onSlow', 1, 120, 12); play('onFast', 2, 120, 12);
  const players = ['onSlow', 'onFast', 'bridge1', 'bridge2'].map((player) => ({ player, m1_games: 20, m1_rating: 1200 }));
  OVR.applyRanked(players, games, 0);
  const [slow, fast] = players;
  assert.equal(slow.m1_feedsRaw, 120);
  assert.equal(fast.m1_feedsRaw, 120);
  assert.ok(slow.m1_feedsAvg > fast.m1_feedsAvg + 50);
  assert.ok(slow.m1_feedsScore > fast.m1_feedsScore);
  assert.equal(slow.m1_feedsN, 12);
});

test('feeding is measured and shown but has no share of inactive since model 37', () => {
  const full = { points: { avg: 700, n: 20 }, stops: { avg: 10, n: 20 }, blocks: { avg: 3, n: 20 }, feeds: { avg: 120, n: 20 } };
  const drivers = [
    { name: 'A', actions: full },
    { name: 'B', actions: { ...full, feeds: undefined } },
    { name: 'C', actions: { points: { avg: 600, n: 20 }, stops: { avg: -5, n: 20 }, blocks: { avg: 2, n: 20 }, feeds: { avg: 60, n: 20 } } }
  ];
  const rows = OVR.rateMode('1v1', drivers, []);
  const w = OVR.actionWeights('1v1'), a = rows.get('a'), b = rows.get('b');
  // Feeding is still scored, so the page can show it
  assert.ok(a.actions.feeds.score > rows.get('c').actions.feeds.score);
  // With or without passing data, defense carries all of inactive (the owner's call: no test can see feeding yet)
  near(w.feeds, 0);
  for (const r of [a, b]) { near(r.partShares.stops, 0.40); near(r.partShares.feeds, 0); }
  near(a.inactiveScore, a.actions.stops.score, 0.051);
  near(a.partShares.points + a.partShares.stops + a.partShares.feeds, 1);
});

test('feeding from a game or two doesn\'t move OVR', () => {
  // A strong 1v1 driver with plenty of games, but passing data from only one of them
  const names = ['Top', 'P1', 'P2', 'P3', 'P4'];
  const games = []; let id = 0;
  for (let i = 0; i < 40; i++) {
    const opp = names[1 + (i % 4)];
    games.push({ id: 'g' + id++, mode: '1v1', A: ['Top'], B: [opp], y: 1, score: [800, 600], at: 1000 + i,
      ...(i === 0 ? { playerFed: [['Top', 10], [opp, 10]] } : {}) });
  }
  const players = names.map((player) => ({ player, m1_games: 40 }));
  OVR.applyRanked(players, games, 2000);
  const top = players[0];
  assert.equal(top.m1_feedsN, 1);
  assert.equal(top.m1_shares.feeds, 0);
  near(top.m1_shares.points + top.m1_shares.stops + top.m1_shares.feeds, 1, 0.002);
});

test('the official match feed fills in per-driver stats for a known game, whichever side is listed first', () => {
  const feed = { id: 'x', at: 5, m: '2v2', k: 'ranked', s: [800, 1000],
    d: [['C', 'r', 101, 400, 2, 30], ['D', 'r', 102, 380, 1, null], ['A', 'b', 254, 690, 0, 120], ['B', 'b', 2910, 230, 5, 0]] };
  const fromFeed = OVR.feedGame(feed);
  assert.deepEqual([fromFeed.A, fromFeed.B, fromFeed.y, fromFeed.score], [['C', 'D'], ['A', 'B'], 0, [800, 1000]]);
  const known = { id: 'x', mode: '2v2', A: ['a', 'b'], B: ['c', 'd'], y: 1, score: [1000, 800], at: 5 };
  assert.equal(OVR.attachFeedStats(known, feed), true);
  assert.deepEqual(known.playerPoints, [['C', 400], ['D', 380], ['A', 690], ['B', 230]]);
  assert.deepEqual(known.playerBlocks, [['C', 2], ['D', 1], ['A', 0], ['B', 5]]);
  assert.deepEqual(known.playerFed, [['C', 30], ['A', 120], ['B', 0]]);
  assert.deepEqual(known.robots, [['C', '101'], ['D', '102'], ['A', '254'], ['B', '2910']]);
  // A different lineup or score is never merged in
  assert.equal(OVR.attachFeedStats({ ...known, playerPoints: undefined, B: ['c', 'e'] }, feed), false);
  assert.equal(OVR.attachFeedStats({ ...known, playerPoints: undefined, score: [1000, 799] }, feed), false);
});

test('the feed cache keeps ranked and unmarked complete matches, resumes where it stopped, and drops earlier seasons', async () => {
  const { updateFeed } = await import('../cloud/feed.mjs');
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-feed-'));
  fs.writeFileSync(path.join(dir, '2026-11-20.json'), '[]');   // a day from before this season
  const driver = (name, alliance, extra = {}) => ({ name, alliance, robot: 254, points: 500, blocked: 2, fed: null, guest: false, left: false, ...extra });
  const match = (id, kind, mode, drivers, at) => ({ id, at, game: 'rebuilt', kind, mode, event: null, drivers,
    score: { red: { total: 900 }, blue: { total: 800 } } });
  const t = (iso) => Date.parse(iso);
  const pages = {
    '/matches?day=2026-11-30&limit=100': { matches: [
      match('k1', null, '1v1', [driver('A', 'red'), driver('B', 'blue')], t('2026-11-30T10:00:00Z')),
      match('c1', null, '1v1', [driver('C', 'red'), driver('D', 'blue')], t('2026-11-30T11:00:00Z')),
      match('s1', null, '2v0', [driver('E', 'red'), driver('F', 'red')], t('2026-11-30T12:00:00Z'))], next: '2026-11-30.9' },
    // The cursor runs on into the next day; those matches belong to that day's file, and the past day is finished
    '/matches?after=2026-11-30.9&limit=100': { matches: [
      match('k2', null, '1v1', [driver('A', 'red'), driver('C', 'blue')], t('2026-11-30T23:59:00Z')),
      match('r0', 'ranked', '1v1', [driver('B', 'red'), driver('C', 'blue')], t('2026-12-01T00:00:05Z'))], next: '2026-12-01.3' },
    '/matches?day=2026-12-01&limit=100': { matches: [
      match('r1', 'ranked', '1v1', [driver('A', 'red', { fed: 40 }), driver('C', 'blue', { fed: 0 })], t('2026-12-01T02:10:00Z')),
      match('room1', 'room', '1v1', [driver('A', 'red'), driver('D', 'blue')], t('2026-12-01T02:11:00Z')),
      match('left1', 'ranked', '1v1', [driver('B', 'red'), driver('D', 'blue', { left: true })], t('2026-12-01T02:12:00Z'))], next: '2026-12-01.7' },
    '/matches?after=2026-12-01.7&limit=100': { matches: [], next: '2026-12-01.7' }
  };
  const calls = [];
  const get = async (route) => { calls.push(route); if (!pages[route]) throw new Error('unexpected ' + route); return pages[route]; };
  const first = await updateFeed({ dir, start: '2026-11-30', today: '2026-12-01', known: new Set(['k1', 'k2']), get });
  // Unmarked complete matches are all kept (the scoring judges them); the 2v0, the room and the early leaver are not
  assert.deepEqual(first.map((m) => m.id), ['k1', 'c1', 'k2', 'r1']);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, '2026-11-30.json'), 'utf8')).map((m) => m.id), ['k1', 'c1', 'k2']);
  assert.deepEqual(first[3], { id: 'r1', at: t('2026-12-01T02:10:00Z'), m: '1v1', k: 'ranked', s: [900, 800], d: [['A', 'r', 254, 500, 2, 40], ['C', 'b', 254, 500, 2, 0]] });
  assert.equal(fs.existsSync(path.join(dir, '2026-11-20.json')), false);
  // Next run: the finished day isn't asked for again; today continues from its saved cursor
  pages['/matches?after=2026-12-01.7&limit=100'] = { matches: [match('r2', 'ranked', '1v1', [driver('B', 'red'), driver('C', 'blue')], t('2026-12-01T02:20:00Z'))], next: '2026-12-01.8' };
  pages['/matches?after=2026-12-01.8&limit=100'] = { matches: [], next: '2026-12-01.8' };
  calls.length = 0;
  const second = await updateFeed({ dir, start: '2026-11-30', today: '2026-12-01', known: new Set(['k1', 'k2']), get });
  assert.deepEqual(calls, ['/matches?after=2026-12-01.7&limit=100', '/matches?after=2026-12-01.8&limit=100']);
  assert.deepEqual(second.map((m) => m.id), ['k1', 'c1', 'k2', 'r1', 'r2']);
});

test('archive rows become games with the robot each driver used', () => {
  const row = { id: 'x', at: 5, m: '2v2', r: 'loss', s: [700, 800], a: ['A', 'B'], b: ['C', 'D'], ra: [101, null], rb: [202, 303] };
  const g = OVR.archiveGame(row);
  assert.equal(g.y, 0);
  assert.deepEqual(g.score, [700, 800]);
  assert.deepEqual(g.robots, [['A', 101], ['C', 202], ['D', 303]]);
  assert.equal(OVR.archiveGame({ ...row, b: ['C'] }), null);
  assert.equal(OVR.archiveGame({ ...row, r: 'forfeit' }), null);
});

test('ranked team replay stats require matching rosters and scores', async () => {
  const game = { id: 'g', at: 5000, mode: '2v2', A: ['C', 'D'], B: ['A', 'B'], y: 0, score: [900, 1000] };
  const profiles = { A: {
    rebuiltRanked: { recent: [{ game: 'g', at: 5000, mode: '2v2', outcome: 'win', alliance: 'red',
      score: [1000, 900], mates: [{ name: 'B' }], opponents: [{ name: 'C' }, { name: 'D' }] }] },
    matches: { rebuilt: [{ ranked: true, at: 4990, replay: 'r1', alliance: 'red', scored: 1000, against: 900, mates: ['B'], foes: ['C', 'D'] }] }
  } };
  const header = {
    meta: { id: 'r1', kind: 'room', at: 4980, robots: [['A', 'red'], ['B', 'red'], ['C', 'blue'], ['D', 'blue']]
      .map(([name, alliance], i) => ({ id: i + 1, team: 100 + i, name, alliance })) },
    metas: [[1, { phase: 'done', score: { red: { total: 1000 }, blue: { total: 900 } },
      drivers: [700, 300, 850, 0].map((fuel, i) => ({ robot: i + 1, fuel })) }]]
  };
  await replays.collect([game], profiles, async () => header);
  assert.deepEqual(game.teamPoints, [['C', 850], ['D', 0], ['A', 700], ['B', 300]]);
  assert.deepEqual(game.robots, [['C', '102'], ['D', '103'], ['A', '100'], ['B', '101']]);
  const p = { player: 'A', m2_games: 5, m2_rating: 1200 };
  OVR.applyRanked([p], [game], 5000);
  assert.equal(p.m2_pointsAvg, 500);
  assert.equal(p.m2_pointsAdjustedN, 1);
  const swapped = { ...game, A: game.B, B: game.A, score: [1000, 900], teamPoints: undefined };
  await replays.collect([swapped], {}, async () => { throw new Error('cache should be reused'); }, [game]);
  assert.deepEqual(swapped.teamPoints, game.teamPoints);
  const rejected = { ...game, teamPoints: undefined };
  header.meta.robots[0].name = 'Substitute';
  await replays.collect([rejected], profiles, async () => header);
  assert.equal(rejected.teamPoints, undefined);
  header.meta.robots[0].name = 'A';
  header.metas[0][1].score.red.total++;
  await replays.collect([rejected], profiles, async () => header);
  assert.equal(rejected.teamPoints, undefined);

  const tournament = { ...game, eventId: 'event', seriesId: 'q1' };
  header.meta.kind = 'event';
  header.meta.official = true;
  header.meta.event = { id: 'event', sid: 'q1' };
  header.metas[0][1].score.red.total = 1000;
  const index = [{ ...header.meta, score: { red: 1000, blue: 900 } }];
  const replay = await replays.tournamentGame(tournament, async () => index, async () => header);
  assert.deepEqual(replay.robots, game.robots);
  assert.deepEqual(replay.points, game.teamPoints);
});

test('replay decoder stops reading after the public metadata header', async () => {
  const metadata = { meta: { id: 'fixture' } };
  const json = Buffer.from(JSON.stringify(metadata));
  const prefix = Buffer.alloc(9);
  prefix.write('RBRP');
  prefix[4] = 2;
  prefix.writeUInt32LE(json.length, 5);
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(prefix.subarray(0, 7));
      controller.enqueue(Buffer.concat([prefix.subarray(7), json]));
    },
    cancel() { cancelled = true; }
  });
  assert.deepEqual(await replays.readHeader(new Response(stream)), metadata);
  assert.equal(cancelled, true);
  assert.equal(await replays.readHeader(new Response(prefix)), null);
});

test('tournaments use verified rosters and keep opaque stat keys unattributed', async () => {
  const game = { at: 123, score: [500, 450], winner: 'a', points: { 'opaque:1': 999, 'player-b': 250 }, blocked: { 'player-b': 0 } };
  const event = {
    rankings: [{ name: 'A', played: 2, avgOwn: 450, avgBlocked: 0 }],
    quals: [{ id: 'q1', result: 'b', red: [{ name: 'Absent' }], blue: [{ name: 'B' }],
      absent: ['Absent'], subs: [{ out: 'Absent', in: 'A' }] }],
    bracket: { series: [{ id: 'gf1', games: [game, game] }] }
  };
  const match = { id: 'gf1', a: { members: ['A'] }, b: { members: [{ name: 'B', playerKey: 'player-b' }] }, games: [{
    ...game, n: 1, breakdown: [
      { autoFuel: 45, towerAuto: 15, teleFuel: 420, towerTele: 10, total: 500 },
      { autoFuel: 35, towerAuto: 0, teleFuel: 400, towerTele: 0, total: 450 }
    ]
  }] };
  const entries = [{ id: 'event', mode: '1v1', event }];
  const data = await events.collect(entries, async () => match, 123);
  assert.equal(data.ratings.has('absent'), false);
  assert.equal(data.ratings.get('a').ovrGames, 2);
  assert.deepEqual(data.qualifications.get('event/a'), { ownPoints: 450, frsimBlocks: 0 });
  assert.equal(data.playerEvents.get('event/a').playoffOwnPoints, null);
  assert.equal(data.playerEvents.get('event/b').playoffPointGames, 1);
  assert.equal(data.playerEvents.get('event/b').playoffBlocks, 0);
  assert.equal(data.playerEvents.get('event/b').playoffScoringShare, 55.6);
  assert.deepEqual(data.playoffs.get('event/gf1'), { autoA: 60, teleA: 430, autoB: 35, teleB: 400, breakdownGames: 1 });
  const degraded = await events.collect(entries, async () => { throw new Error('match details unavailable'); });
  assert.equal(degraded.ratings.get('a').ovrGames, 1);
  assert.equal(degraded.playoffs.size, 0);
});

test('tournament qualification point averages without robot IDs stay out of OVR', async () => {
  const now = Date.UTC(2026, 10, 29);
  const entry = (id, ended, records) => ({ id, mode: '3v3', event: {
    ended, rankings: records.map(([name, avgOwn]) => ({ name, avgOwn, avgBlocked: 1, played: 8 }))
  } });
  const earlier = entry('older', now - 30 * 864e5, [['A', 700], ['B', 500]]);
  const recent = entry('recent', now, [['A', 500], ['B', 700]]);
  const data = await events.collect([earlier, recent], async () => null, now);
  // Standings averages alone (own points without robots, blocks) measure nothing that counts, so no tournament OVR
  assert.equal(data.ratings.has('a'), false);
  assert.equal(data.ratings.has('b'), false);
  assert.equal(data.qualifications.get('older/a').ownPoints, 700);
});

test('every tournament counts toward tournament OVR, recent ones more', async () => {
  const now = Date.UTC(2026, 10, 29);
  // Every pair meets four times; `order` lists drivers strongest first, and the stronger side always wins
  const entry = (id, at, order) => {
    const quals = [];
    for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) for (let k = 0; k < 4; k++) {
      const n = quals.length;
      quals.push({ id: 'q' + n, at: at + n * 6e4, score: [900 - 20 * i, 500 + 20 * j], red: [order[i]], blue: [order[j]], result: 'a' });
    }
    return { id, mode: '1v1', event: { ended: new Date(at + 864e5).toISOString(), quals } };
  };
  const rate = async (daysApart) => {
    const older = entry('older', now - (daysApart + 1) * 864e5, ['A', 'B', 'C', 'D', 'E', 'F']);
    const recent = entry('recent', now - 864e5, ['B', 'C', 'D', 'F', 'G', 'A']);
    return events.collect([older, recent], async () => null, now, {}, () => 1500);
  };
  const far = await rate(30), near = await rate(2);
  const a = far.ratings.get('a'), e = far.ratings.get('e');
  // A won everything in the older event and lost everything in the latest one. Both events count (all 40 games), but
  // the older one 30 days back has little weight left, so A rates low; two days back it still pulls A up.
  assert.equal(a.ovrEventId, 'recent');
  assert.equal(a.ovrGames, 40);
  // ovrWeight counts each game by recency from the latest tournament: ~18 from the recent event, under 1 from the old one
  assert.ok(a.ovrWeight > 17 && a.ovrWeight < 21, 'weighted games ' + a.ovrWeight);
  assert.ok(e.ovrWeight < 2, 'E drove only a month before the latest tournament: ' + e.ovrWeight);
  assert.ok(a.ovr < 70, 'A leans on the latest event: ' + a.ovr);
  assert.ok(near.ratings.get('a').ovr > a.ovr + 3, 'a close older event counts more: ' + near.ratings.get('a').ovr + ' vs ' + a.ovr);
  // E only drove in the older event, so that one is their latest
  assert.equal(e.ovrEventId, 'older');
  assert.ok(Number.isFinite(e.ovr));
  // Weights count back from the latest tournament, not today: rating the same events later changes nothing
  const later = await events.collect([entry('older', now - 31 * 864e5, ['A', 'B', 'C', 'D', 'E', 'F']), entry('recent', now - 864e5, ['B', 'C', 'D', 'F', 'G', 'A'])],
    async () => null, now + 60 * 864e5, {}, () => 1500);
  assert.equal(later.ratings.get('a').ovr, a.ovr);
});

test('tournament OVRs rated apart are joined by recency-weighted games, aged to the newest tournament', () => {
  const day = 864e5, t0 = Date.UTC(2026, 11, 20);
  // Same time: a plain weighted mean
  assert.deepEqual(OVR.tournamentBlend([{ ovr: 80, ovrWeight: 10, ovrAt: t0 }, { ovr: 90, ovrWeight: 30, ovrAt: t0 }], t0), { ovr: 87.5, ovrWeight: 40, ovrAt: t0 });
  // 14 days older: a quarter of its weight
  const j = OVR.tournamentBlend([{ ovr: 80, ovrWeight: 40, ovrAt: t0 - 14 * day }, { ovr: 90, ovrWeight: 10, ovrAt: t0 }], t0);
  assert.equal(j.ovr, 85);
  assert.equal(j.ovrWeight, 20);
  // A driver whose only tournaments are old keeps their OVR but loses weight, so ranked takes more of Overall
  const old = OVR.tournamentBlend([{ ovr: 88, ovrWeight: 20, ovrAt: t0 - 21 * day }], t0);
  assert.equal(old.ovr, 88);
  assert.equal(old.ovrWeight, 2.5);
  // Its share of Overall falls with that weight
  assert.ok(old.ovrWeight / (old.ovrWeight + OVR.TOURNAMENT_PULL) < 20 / (20 + OVR.TOURNAMENT_PULL) / 2);
  // Rows from before model 20 have no ovrAt: the latest one is used
  assert.equal(OVR.tournamentBlend([{ ovr: 70, ovrGames: 9 }, { ovr: 75, ovrGames: 12 }], t0).ovr, 75);
  assert.equal(OVR.tournamentBlend([{ ovr: null }], t0), null);
});

test('model 38: team modes mix in 25% win strength, adjusted for opponents and teammates; 1v1 does not', () => {
  assert.deepEqual(OVR.WIN_WEIGHT, { '1v1': 0, '2v2': 0.25, '3v3': 0.25 });
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const others = names.slice(1);
  const games = [];
  // A wins every game, with a different teammate each time; the other drivers split their games without A evenly
  for (let i = 0; i < 28; i++) {
    const [t, o1, o2] = [others[i % 7], others[(i + 2) % 7], others[(i + 4) % 7]];
    games.push({ id: 'a' + i, mode: '2v2', A: ['A', t], B: [o1, o2], y: 1, at: 1000 + i });
  }
  for (let i = 0; i < 42; i++) {
    const [p1, p2, p3, p4] = [0, 1, 3, 5].map((s) => others[(i + s) % 7]);
    games.push({ id: 'o' + i, mode: '2v2', A: [p1, p2], B: [p3, p4], y: i % 2, at: 2000 + i });
  }
  for (let i = 0; i < 10; i++) games.push({ id: 's' + i, mode: '1v1', A: ['A'], B: ['B'], y: 1, at: 3000 + i });
  const players = names.map((player) => ({ player, m1_games: 10, m2_games: 30, m3_games: 0 }));
  OVR.applyRanked(players, games, 5000);
  const by = Object.fromEntries(players.map((p) => [p.player, p]));
  // A wins every game with every teammate, so A's win strength is well above everyone's
  assert.ok(by.A.m2_winOvr > 85, 'A wins every game: ' + by.A.m2_winOvr);
  for (const n of others) assert.ok(by[n].m2_winOvr < 78 && by[n].m2_winOvr > 68, n + ' ' + by[n].m2_winOvr);
  // 1v1 has no win strength (its result adjustment already sees the only opponent)
  for (const n of names) assert.equal(by[n].m1_winOvr, null, n);
  assert.ok(by.A.m2_skill > by.B.m2_skill);
});

test('model 37: expected results are not sharpened (model 24 squared the odds)', () => {
  assert.equal(OVR.EXPECT_SHARP, 1);
  for (const p of [0.1, 0.3, 0.5, 0.7, 0.9]) near(OVR.sharpen(p), p);
  // An upset (30% expected) earns 0.7 / 0.3 = 2.3 times a routine win (70% expected), as the scoring fit predicts
  near((1 - OVR.sharpen(0.3)) / (1 - OVR.sharpen(0.7)), 0.7 / 0.3);
});

test('model 25: team-mode defense starts from the driver\'s defense in their other modes', () => {
  assert.equal(OVR.XDEF_RHO, 0.5);
  assert.equal(OVR.XDEF_PULL, 40);
  const now = Date.UTC(2026, 10, 29), hr = 36e5;
  const run = (with1v1) => {
    const games = []; let id = 0, t = now - 400 * hr;
    const g = (mode, A, B, a, b) => games.push({ id: 'g' + id++, at: t += hr, mode, A, B, y: a > b ? 1 : 0, score: [a, b] });
    const pool = ['P', 'Q', 'R', 'S'];
    for (let i = 0; i < 12; i++) for (const o of pool) {
      // In 1v1, C holds every opponent about 200 under their usual
      if (with1v1) g('1v1', ['C'], [o], 600, 400 + (i % 3) * 10);
      g('1v1', [o], [pool[(pool.indexOf(o) + 1) % 4]], 600 + (i % 3) * 10, 590);
    }
    // In 3v3, C always plays with D and E, so the fit can't tell whose defense held the other side down
    for (let i = 0; i < 10; i++) {
      g('3v3', ['C', 'D', 'E'], ['F', 'G', 'H'], 900, 700);
      g('3v3', ['D', 'E', 'I'], ['F', 'G', 'H'], 850, 800);
      g('3v3', ['F', 'G', 'I'], ['P', 'Q', 'H'], 800, 780);
    }
    const players = [...new Set(games.flatMap((x) => [...x.A, ...x.B]))].map((p) => ({ player: p }));
    OVR.applyRanked(players, games, now);
    return Object.fromEntries(players.map((p) => [p.player, p]));
  };
  const known = run(true), unknown = run(false);
  // His 1v1 defense gives his 3v3 defense a higher starting point, and his regular teammates keep less of the credit
  assert.ok(known.C.m1_stopsAvg > 100);
  assert.ok(known.C.m3_stopsAvg > unknown.C.m3_stopsAvg + 10);
  assert.ok(known.D.m3_stopsAvg < unknown.D.m3_stopsAvg);
  // 1v1 itself has no starting point from other modes
  const rows = [{ game: 'a', side: 0, w: 1, y: 500, off: ['x'], def: ['y'] }, { game: 'a', side: 1, w: 1, y: 500, off: ['y'], def: ['x'] }];
  const plain = OVR.scoringModel(rows), pulled = OVR.scoringModel(rows, {}, new Map([['y', 80]]));
  assert.ok(Math.abs(plain.driver('y').stops.avg) < 1e-6);
  assert.ok(pulled.driver('y').stops.avg > 50 && pulled.driver('y').stops.avg < 80);
});

test('model 27: one freak game is tamed, and a short lucky run moves results little', () => {
  assert.equal(OVR.CLIP, 2);
  assert.equal(OVR.RESULT_PULL, 40);
  const now = Date.UTC(2026, 10, 29), hr = 36e5;
  const run = (freak) => {
    const games = []; let id = 0, t = now - 300 * hr;
    const g = (A, B, a, b) => games.push({ id: 'g' + id++, at: t += hr, mode: '1v1', A: [A], B: [B], y: a > b ? 1 : 0, score: [a, b] });
    const pool = ['P', 'Q', 'R', 'S', 'T'];
    for (let i = 0; i < 15; i++) pool.forEach((o, j) => g(o, pool[(j + 1) % 5], 600 + ((i + j) % 4) * 20, 590 + ((i * j) % 3) * 15));
    // N plays six normal games; in one of them the opponent nearly doesn't score
    for (let i = 0; i < 6; i++) g('N', pool[i % 5], 620, freak && i === 0 ? 100 : 590);
    const players = [...new Set(games.flatMap((x) => [...x.A, ...x.B]))].map((p) => ({ player: p }));
    OVR.applyRanked(players, games, now);
    return players.find((p) => p.player === 'N');
  };
  const normal = run(false), freak = run(true);
  // The freak game still helps, but far less than its 490 points: without taming it would add about 80 a game
  assert.ok(freak.m1_stopsAvg > normal.m1_stopsAvg);
  assert.ok(freak.m1_stopsAvg - normal.m1_stopsAvg < 50, freak.m1_stopsAvg + ' vs ' + normal.m1_stopsAvg);
});

test('mode boards rank only drivers with 20+ games in that mode', () => {
  assert.equal(OVR.MODE_MIN_GAMES, 20);
  const players = [
    { player: 'Few', m1_skill: 90, m1_resultGames: 6, m2_skill: 80, m2_resultGames: 40 },
    { player: 'Many', m1_skill: 85, m1_resultGames: 75 },
    { player: 'Edge', m1_skill: 84, m1_resultGames: 20 },
    { player: 'Old', m1_skill: 83, m1_games: 30 }
  ];
  OVR.rankPositions(players);
  assert.deepEqual(players.map((p) => p.m1_rank), [null, 1, 2, 3]);
  assert.equal(players[0].m2_rank, 1);
});

test('the overall board counts scored games across the three modes, 75 needed', () => {
  assert.equal(OVR.OVERALL_MIN_GAMES, 75);
  assert.equal(OVR.scoredGames({ m1_resultGames: 18, m2_resultGames: 5, m3_resultGames: 21 }), 44);
  assert.equal(OVR.scoredGames({ m1_resultGames: 75, m2_games: 30 }), 105);
  assert.equal(OVR.scoredGames({}), 0);
});

test('unmarked feed matches count as ranked unless the lineup plays again within minutes (a private room)', () => {
  const m = (id, at, names, k = null) => ({ id, at, m: '1v1', k, s: [600, 500], d: [[names[0], 'r'], [names[1], 'b']] });
  const min = 60000;
  const feed = [
    m('a', 0, ['X', 'Y']), m('b', 5 * min, ['Y', 'X']),        // same pair 5 minutes apart: a room, both left out
    m('c', 0, ['P', 'Q']), m('d', 40 * min, ['P', 'Q']),       // a rematch 40 minutes later: both count
    m('e', 0, ['R', 'S']),                                     // alone: counts
    m('f', 0, ['T', 'U'], 'ranked'), m('g', 2 * min, ['T', 'U'], 'ranked') // marked: never judged here
  ];
  assert.deepEqual([...OVR.likelyRanked(feed)].sort(), ['c', 'd', 'e']);
});

test('model 34: 1v1 Inactive above 95 counts double; team modes and lower scores are unchanged', () => {
  assert.deepEqual(OVR.ELITE_DEF['1v1'], [95, 1]);
  assert.equal(OVR.eliteInactive('1v1', 90), 90);
  assert.equal(OVR.eliteInactive('1v1', 95), 95);
  assert.equal(OVR.eliteInactive('1v1', 105), 115);
  assert.equal(OVR.eliteInactive('1v1', null), null);
  assert.equal(OVR.eliteInactive('2v2', 105), 105);
  assert.equal(OVR.eliteInactive('3v3', 105), 105);
});

test('model 35: a mode doesn\'t lean toward missing modes, and thin other modes count little', () => {
  const p = { player: 'Solo', m2_ownSkill: 88, m2_resultGames: 150 };
  assert.equal(OVR.playedLevel(p, 'm2_'), 88);
  // A 5-game 1v1 counts a third as much as a full one (5 / (5 + MODE_PULL 10))
  const q = { player: 'Two', m1_ownSkill: 70, m1_resultGames: 5, m2_ownSkill: 88, m2_resultGames: 150 };
  assert.equal(OVR.playedLevel(q, 'm2_'), OVR.round((88 + 70 / 3) / (1 + 1 / 3)));
  // Seen from 1v1, its own mode counts in full and 2v2 almost in full
  assert.equal(OVR.playedLevel(q, 'm1_'), OVR.round((70 + 88 * 150 / 160) / (1 + 150 / 160)));
});

test('model 35: the few-game defense pull counts games, not rows', () => {
  // In 2v2 with each driver's points known, a game gives two rows per side: the defender appears in both
  const at = 1e12, games = [{ id: 'g', mode: '2v2', A: ['A1', 'A2'], B: ['B1', 'B2'], y: 1, score: [600, 500], at,
    playerPoints: [['A1', 300], ['A2', 300], ['B1', 250], ['B2', 250]] }];
  const rows = OVR.scoreRows(games, '2v2', () => 1);
  assert.equal(rows.filter((r) => r.def.includes('a1')).length, 2);
  // Two rows, one game: the low target fades as one game. Counting rows made it fade as if two games were played, so
  // the same game with points known pulled the defenders less below average than without them
  const split = OVR.scoringModel(rows, { low: true }).defense.get('a1');
  const whole = OVR.scoringModel(OVR.scoreRows(games.map(({ playerPoints, ...g }) => g), '2v2', () => 1), { low: true }).defense.get('a1');
  assert.ok(split < 0 && whole < 0);
});

test('head-to-head records count profile games only, not the archive and feed games scoring pools', () => {
  const ctx = { FP_OVR: OVR, FP_ALIASES: {} }; ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'score.js'), 'utf8'), ctx);
  const now = Date.parse('2026-12-02T00:00:00Z');
  const prof = (recent) => ({ region: 'NA', stats: {}, rebuiltRanked: { season: { n: 2, start: 0 }, modes: { '1v1': { rating: 1500, games: 10, wins: 6, losses: 4 } }, recent } });
  const profiles = { A: prof([{ game: 'g1', mode: '1v1', outcome: 'win', score: [500, 400], team: 1, opponents: [{ name: 'B', team: 2 }], at: now - 1000 }]), B: prof([]) };
  const archive = Array.from({ length: 5 }, (_, i) => ({ id: 'a' + i, m: '1v1', a: ['A'], b: ['B'], s: [300, 400], r: 'loss', at: now - 864e5 * (i + 2) }));
  const out = ctx.FP_SCORE_RANKED(['A', 'B'], profiles, {}, {}, now, archive, []);
  const a = out.players.find((p) => p.player === 'A');
  assert.deepEqual([a.m1_h2hGames, a.m1_h2hWins, a.m1_h2hLosses], [1, 1, 0]);
  assert.equal(out.games.length, 6);   // scoring still gets every game
});

test('a game saved without a score takes it from the archive or the feed, lined up by side, so the points model sees it', () => {
  // main's collector saves profile games with no score; scoreRows skips a game without one
  const bare = () => ({ id: 'g1', mode: '2v2', at: 1, A: ['a', 'b'], B: ['c', 'd'], y: 1 });
  const g = bare();
  assert.equal(OVR.scoreRows([g], '2v2', () => 1).length, 0);
  assert.equal(OVR.fillScore(g, { A: ['D', 'c'], B: ['b', 'a'], score: [500, 900] }), true);
  assert.deepEqual(g.score, [900, 500]);
  assert.equal(OVR.scoreRows([g], '2v2', () => 1).length, 2);
  // a score that contradicts the recorded result is not taken
  const lost = bare();
  assert.equal(OVR.fillScore(lost, { A: ['a', 'b'], B: ['c', 'd'], score: [500, 900] }), false);
  assert.equal(lost.score, undefined);
  // the feed fills it too, whichever side it lists first
  const f = bare();
  assert.equal(OVR.attachFeedStats(f, { id: 'g1', m: '2v2', s: [400, 800],
    d: [['c', 'r', 254, 200, 1, null], ['d', 'r', 254, 200, 1, null], ['a', 'b', 254, 500, 1, null], ['b', 'b', 254, 300, 1, null]] }), true);
  assert.deepEqual(f.score, [800, 400]);
});

test('model 39: the opponent and teammate bonus pays more for beating a stronger lineup, is capped, and skips ties', () => {
  assert.equal(OVR.OPP_BONUS, 10);
  // Starting OVRs come from points: Strong 900, Weak 400, Up and Down 650, and a field around them for the scale
  const pts = { Strong: 900, Weak: 400, Up: 650, Down: 650, F1: 600, F2: 620, F3: 640, F4: 660, F5: 680 };
  const drivers = Object.entries(pts).map(([name, avg]) => ({ name, actions: { points: { avg, n: 50, weight: 50 } } }));
  const games = [];
  for (let i = 0; i < 10; i++) { games.push({ id: 'u' + i, A: ['Up'], B: ['Strong'], y: 1, at: 1 }); games.push({ id: 'd' + i, A: ['Down'], B: ['Weak'], y: 1, at: 1 }); }
  const rows = OVR.rateMode('1v1', drivers, games, { oppBonus: true });
  assert.ok(rows.get('up').adjustment > rows.get('down').adjustment && rows.get('down').adjustment > 0, rows.get('up').adjustment + ' vs ' + rows.get('down').adjustment);
  assert.ok(rows.get('strong').adjustment < 0);
  // 200 straight wins are worth no more than OPP_BONUS
  const streak = [];
  for (let i = 0; i < 200; i++) streak.push({ id: 's' + i, A: ['F1'], B: ['F2'], y: 1, at: 1 });
  const capped = OVR.rateMode('1v1', drivers, streak, { oppBonus: true });
  assert.ok(capped.get('f1').adjustment > 0 && capped.get('f1').adjustment <= OVR.OPP_BONUS && capped.get('f2').adjustment >= -OVR.OPP_BONUS);
  // A tie earns nothing
  assert.equal(OVR.rateMode('1v1', drivers, [{ id: 't', A: ['F1'], B: ['F2'], y: 0.5, at: 1 }], { oppBonus: true }).get('f1').adjustment, 0);
  // Lopsided games count less: full weight up to 80% expected, 5% at 95% and above
  assert.equal(OVR.gameWeight(0.6), 1); assert.equal(OVR.gameWeight(0.8), 1); assert.equal(OVR.gameWeight(0.99), 0.05);
});

test('model 39: a game where one side scored almost nothing counts for the result, not for scoring', () => {
  assert.equal(OVR.DEAD_POINTS, 100);
  const dead = { id: 'dead', mode: '2v2', A: ['a', 'b'], B: ['c', 'd'], y: 1, score: [700, 150], at: 1 };
  const live = { id: 'live', mode: '2v2', A: ['a', 'b'], B: ['c', 'd'], y: 1, score: [700, 500], at: 1 };
  assert.equal(OVR.deadGame(dead, 2), true);
  assert.equal(OVR.deadGame(live, 2), false);
  assert.equal(OVR.scoreRows([dead], '2v2', () => 1).length, 0);
  assert.equal(OVR.scoreRows([live], '2v2', () => 1).length, 2);
  // The result still counts
  const rows = OVR.rateMode('2v2', ['a', 'b', 'c', 'd'].map((name) => ({ name, actions: {} })), [dead], { oppBonus: true });
  assert.equal(rows.get('a').games, 1);
  assert.ok(rows.get('a').adjustment > 0 && rows.get('c').adjustment < 0);
});

test('model 39: every driver in the games is rated, so a driver\'s values don\'t depend on who else is asked for', () => {
  const names = ['A', 'B', 'C', 'D', 'E', 'F'], games = [];
  for (let i = 0; i < 60; i++) games.push({ id: 'g' + i, mode: '1v1', A: [names[i % 6]], B: [names[(i + 1 + (i % 4)) % 6]], y: i % 3 ? 1 : 0, score: [520 + 30 * (i % 6), 560], at: 1000 + i });
  const one = [{ player: 'A' }], all = names.map((player) => ({ player }));
  OVR.applyRanked(one, games, 5000);
  OVR.applyRanked(all, games, 5000);
  for (const f of ['m1_skill', 'm1_pointsScore', 'm1_stopsScore', 'rankedOverall']) assert.equal(one[0][f], all[0][f], f);
  // A single game in a mode gives a mode OVR
  assert.equal(OVR.RATE_MIN_GAMES, 1);
  const withNew = [...names, 'New'].map((player) => ({ player }));
  OVR.applyRanked(withNew, [...games, { id: 'solo', mode: '1v1', A: ['New'], B: ['A'], y: 0, score: [300, 700], at: 4000 }], 5000);
  assert.ok(withNew[6].m1_skill != null);
  // A driver with no Mode OVR counts as UNRATED in the site's predictor
  assert.equal(OVR.UNRATED, 72);
});

test('model 39: win strength\'s scale comes from drivers with a mode board\'s games, so one-off drivers don\'t squeeze it', () => {
  const regulars = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8'], games = [];
  for (let i = 0; i < 120; i++) { const r = (k) => regulars[(i * 3 + k) % 8];
    games.push({ id: 'r' + i, mode: '2v2', A: [r(0), r(1)], B: [r(2), r(5)], y: (i % 5) < 3 ? 1 : 0, score: [650, 600], at: 1000 + i }); }
  // Thirty one-game drivers who never meet the regulars
  const oneOffs = Array.from({ length: 30 }, (_, i) => ({ id: 'o' + i, mode: '2v2', A: ['N' + 4 * i, 'N' + (4 * i + 1)], B: ['N' + (4 * i + 2), 'N' + (4 * i + 3)], y: i % 2, score: [600, 590], at: 900 + i }));
  const winOvr = (list) => { const players = [...new Set(list.flatMap((g) => [...g.A, ...g.B]))].map((player) => ({ player }));
    OVR.applyRanked(players, list, 5000); return players.find((p) => p.player === 'R1').m2_winOvr; };
  const alone = winOvr(games);
  assert.ok(alone != null);
  assert.equal(winOvr([...games, ...oneOffs]), alone);
});
