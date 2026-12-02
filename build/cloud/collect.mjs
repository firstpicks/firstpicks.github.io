// Runs the First Pick collector in Node on GitHub's servers, with no browser. The top-100 boards and the event list come from
// FRSim's official API (key in FRSIM_API_KEY); profiles, People records, event details, block counts and replays come from
// FRSim's public game data, read directly. The same pipeline scripts the site publishes do the scoring. Writes the collector
// output for build/update.ps1 -From.
//   node build/cloud/collect.mjs <full|light> <output.json>
import vm from 'node:vm';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { updateFeed, readFeed } from './feed.mjs';

const mode = process.argv[2] || 'full';
const outFile = process.argv[3] || 'cloud-out.json';
const here = dirname(fileURLToPath(import.meta.url));
const pipe = join(here, '..', 'pipeline');
const season = JSON.parse(readFileSync(join(here, '..', 'season.json'), 'utf8'));
const cur = season.seasons.find((s) => String(s.id) === String(season.current)) || {};
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
let replayCache = [];
const eventReplayCache = [];
for (const kind of ['light', 'full']) {
  try {
    const prior = JSON.parse(readFileSync(join(pipe, 'last-' + kind + '.json'), 'utf8').replace(/^\uFEFF/, ''));
    if (mode === 'full' && kind === 'full') replayCache = (prior.games || []).filter((g) => g.playerBlocks);
    eventReplayCache.push(...(prior.eventScoreSamples || []));
  } catch (error) {
    log('Ranked replay cache unavailable:', error.message);
  }
}
// Every game in the permanent game archive, from any season (model 11: seasons don't matter, each driver's last 50 / 70
// games count back from now), so scoring sees far more than each profile's last 30 games. FP_ARCHIVE_DIR points elsewhere
// (the preview refresh reads the live archive that way).
const archive = [];
const archiveDir = process.env.FP_ARCHIVE_DIR || join(here, '..', 'archive', 'ranked');
if (mode === 'full' && existsSync(archiveDir)) {
  for (const f of readdirSync(archiveDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) {
    try { archive.push(...JSON.parse(readFileSync(join(archiveDir, f), 'utf8'))); } catch (error) { log('archive file skipped:', f, error.message); }
  }
}
log('archive games, all seasons:', archive.length);
// Renamed drivers and earlier seasons' drivers: drivers not on a top board now are scored too, from their archived games
const earlier = createRequire(import.meta.url)('../pipeline/earlier.js').earlierSeasons(join(here, '..'));

const key = process.env.FRSIM_API_KEY;
if (!key) {
  console.error('FRSIM_API_KEY is not set. On GitHub it comes from the secret FRSIM_API_KEY2; on this PC, from the user environment variable FRSIM_API_KEY.');
  process.exit(1);
}
const OFFICIAL = 'https://api.frsim.com/v1', GAME = 'https://reefscape-ws.frsim.com', UA = 'FirstPick (https://firstpicks.github.io)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Official API (120 requests a minute, 20,000 a day): a 429 says how long to wait, so wait and try again
let apiSlot = 0;
async function official(route) {
  for (let attempt = 0; ; attempt++) {
    // Keep well under the 120-a-minute limit
    const wait = Math.max(0, apiSlot - Date.now()); apiSlot = Math.max(Date.now(), apiSlot) + 650; if (wait) await sleep(wait);
    const r = await fetch(OFFICIAL + route, { headers: { Authorization: 'Bearer ' + key, 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
    if (r.status === 429 && attempt < 2) { const s = Number(r.headers.get('retry-after')) || 30; log('API asked to wait', s, 's'); await sleep(s * 1000); continue; }
    if (!r.ok) throw new Error('FRSim API ' + route + ' answered ' + r.status);
    return r.json();
  }
}
// FRSim's game data: every request (profiles, People, blocks, events, replays) is paced to about 8 a second in total, and a
// "too many requests" or server hiccup waits and tries again. A burst of parallel requests gets refused, so pacing matters.
let nextSlot = 0;
const pace = async () => {
  const now = Date.now(), wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + 125;
  if (wait) await sleep(wait);
};
async function gameFetch(url, options = {}) {
  for (let attempt = 0; ; attempt++) {
    await pace();
    try {
      const r = await fetch(url, { ...options, headers: { 'User-Agent': UA, ...(options.headers || {}) } });
      if ((r.status === 429 || r.status >= 500) && attempt < 3) {
        await sleep((Number(r.headers.get('retry-after')) || 2 ** attempt * 2) * 1000);
        continue;
      }
      return r;
    } catch (error) {
      if (attempt >= 3 || error.name === 'TimeoutError') throw error;
      await sleep(2 ** attempt * 1000);
    }
  }
}
async function game(route) {
  const r = await gameFetch(GAME + route, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(route + ' answered ' + r.status);
  return r.json();
}
const src = {
  boards: async () => Object.fromEntries(await Promise.all(['1v1', '2v2', '3v3'].map(async (m) => [m, ((await official('/ranked/rebuilt/' + m)).rows || [])
    .map((r) => ({ place: r.place, player: r.name, region: r.region ?? null, wins: r.wins ?? 0, losses: r.losses ?? 0, draws: r.draws ?? 0,
      games: r.games ?? 0, robot: r.robot ?? null, rank: r.rank ?? null, rating: r.rating ?? null }))]))),
  loadProfile: async (name) => (await game('/account/profile?name=' + encodeURIComponent(name))).profile ?? null,
  loadPeople: async (name) => (await game('/account/people?name=' + encodeURIComponent(name))).people ?? null,
  // The official list calls the team size teamSize; the collector reads size
  eventList: async () => {
    const all = [];
    for (let offset = 0; ; offset += 100) {
      const j = await official('/events?limit=100&offset=' + offset);
      all.push(...(j.events || []).map((e) => ({ ...e, size: e.size ?? e.teamSize })));
      if (!(j.events || []).length || all.length >= (j.total ?? all.length)) return all;
    }
  }
};

// The pipeline scripts expect a page's window; a Node context with fetch, timers and streams stands in for it
const ctx = vm.createContext({ console, setTimeout, clearTimeout, setInterval, clearInterval, AbortSignal, URLSearchParams, TextDecoder, Response, fetch: gameFetch });
ctx.window = ctx;
for (const script of ['ovr.js', 'replay-stats.js', 'ranked-stats.js', 'event-ovr.js', 'score.js', 'collect.js']) {
  vm.runInContext(readFileSync(join(pipe, script), 'utf8'), ctx, { filename: script });
}
ctx.FP_SEASON_START = cur.start || null;
ctx.FP_ALIASES = Object.fromEntries(earlier.aliases);
ctx.FP_EARLIER = earlier.players;
try {
  log('collecting (' + mode + ')');
  let last = '';
  const progress = setInterval(() => { const p = ctx.__FP && ctx.__FP.progress; if (p && p.step !== last) { log(p.step); last = p.step; } }, 10000);
  const limit = new Promise((_, reject) => setTimeout(() => reject(new Error('Collector took longer than 25 minutes')), 25 * 60000).unref());
  // Per-driver points, blocks, passing and robots for every ranked game this season, from the official match feed
  if (mode === 'full' && cur.start) {
    src.feed = await updateFeed({ dir: process.env.FP_FEED_DIR || join(here, '..', 'feed'), start: cur.start, today: new Date().toISOString().slice(0, 10),
      known: new Set(archive.map((r) => r.id)), get: official, log });
    log('match feed games this season:', src.feed.length);
    // Earlier seasons' days are saved in build/feed-earlier (filled once by feed-earlier.mjs) and only read here
    const earlier = readFeed(join(here, '..', 'feed-earlier'));
    if (earlier.length) { src.feed = readFeed(join(here, '..', 'feed-earlier'), process.env.FP_FEED_DIR || join(here, '..', 'feed')); log('match feed games from earlier seasons:', earlier.length); }
  }
  const result = await Promise.race([ctx.FP_COLLECT(mode, replayCache, eventReplayCache, archive, src), limit]).finally(() => clearInterval(progress));
  if (!result || !result.ok) throw new Error('Collector error: ' + ((result && result.error) || 'no result'));
  const out = ctx.__FP.out;
  const o = JSON.parse(out);
  // A full update needs nearly every top driver's profile; better to fail than to publish a board with drivers missing
  if (mode === 'full') {
    const wanted = new Set(Object.values(o.boards || {}).flat().map((r) => r.player)).size;
    const loaded = Object.values(ctx.__FP.profiles || {}).filter(Boolean).length;
    log('profiles read:', loaded, 'of', wanted);
    if (loaded < 0.95 * wanted) throw new Error('Only ' + loaded + ' of ' + wanted + ' top-driver profiles could be read');
  }
  // Early in a season the 2v2/3v3 boards can be short; the 1v1 board always has the top 100
  if (!o.boards || !(o.boards['1v1'] || []).length || Object.values(o.boards).flat().length < 50) throw new Error('Leaderboards look incomplete');
  log('board sizes:', Object.entries(o.boards).map(([m, b]) => m + ' ' + b.length).join(', '));
  if (mode === 'full' && !(o.players && o.players.length >= 100)) throw new Error('Too few drivers scored: ' + (o.players || []).length);
  writeFileSync(outFile, out);
  log('saved', outFile, out.length, 'bytes,', (o.players || []).length, 'drivers');

  // Preview refreshes (.github/workflows/preview.yml) set FP_SKIP_ARCHIVE: only the live updates write the game archive,
  // and the preview reads a copy of it through FP_ARCHIVE_DIR.
  if (process.env.FP_SKIP_ARCHIVE) log('game archive skipped (FP_SKIP_ARCHIVE)');
  else {
    // ---------- Game archive ----------
    // Profiles only show each driver's last 30 ranked games, so every game seen on any profile is kept for good in
    // build/archive/ranked/<day>.json (one file per UTC day, one game per line).
    const fromProfile = Object.values((ctx.__FP && ctx.__FP.profiles) || {}).filter(Boolean).map((pr) => ({ name: pr.name, lastOnline: pr.lastOnline || 0, recent: (pr.rebuiltRanked && pr.rebuiltRanked.recent) || [] }));
    const dir = join(here, '..', 'archive', 'ranked'); mkdirSync(dir, { recursive: true });
    const toGames = (name, recent) => recent.filter((g) => g.game && !g.forfeit && Array.isArray(g.score)).map((g) => ({
      // a/b: drivers on each side (a[0] is the profile's driver); ra/rb: the robot (team number) each of them used
      id: g.game, at: g.at, m: g.mode, r: g.outcome, s: g.score, a: [name, ...(g.mates || []).map((x) => x.name)], b: (g.opponents || []).map((x) => x.name),
      ra: [g.team ?? null, ...(g.mates || []).map((x) => x.team ?? null)], rb: (g.opponents || []).map((x) => x.team ?? null), mvp: g.mvp ? name : null }));
    const saveGames = (games) => {
      const byDay = {}; for (const g of games) (byDay[new Date(g.at).toISOString().slice(0, 10)] ||= []).push(g);
      let added = 0;
      for (const [day, list] of Object.entries(byDay)) {
        const f = join(dir, day + '.json'); const have = new Map();
        if (existsSync(f)) for (const g of JSON.parse(readFileSync(f, 'utf8'))) have.set(g.id, g);
        for (const g of list) { const o = have.get(g.id); if (!o) { have.set(g.id, g); added++; } else if (!o.ra && g.ra) have.set(g.id, g); }   // older rows get robots filled in
        const rows = [...have.values()].sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1));
        writeFileSync(f, '[\n' + rows.map((g) => JSON.stringify(g)).join(',\n') + '\n]\n');
      }
      return added;
    };
    const games = fromProfile.flatMap((p) => toGames(p.name, p.recent));
    log('game archive:', saveGames(games), 'new games from', games.length, 'seen on top profiles');

    // ---------- Sweep: every known driver, not just the top boards ----------
    // build/archive/names.json remembers every driver ever seen (name -> [last checked, last online]). Each run reads the
    // public profiles that are due - active drivers (online in the last 36 h) every hour, everyone else every 12 hours -
    // and adds every teammate and opponent in their games to the list, so it spreads to every ranked player. Signed out,
    // public data only. First run gets extra time to grab everything still visible before it drops off.
    const namesFile = join(dir, '..', 'names.json');
    const known = existsSync(namesFile) ? JSON.parse(readFileSync(namesFile, 'utf8')) : {};
    const first = !Object.keys(known).length;
    const addName = (n) => { if (n && typeof n === 'string' && !(n in known)) known[n] = [0, 0]; };
    for (const f of readdirSync(dir)) if (f.endsWith('.json')) for (const g of JSON.parse(readFileSync(join(dir, f), 'utf8'))) [...(g.a || []), ...(g.b || [])].forEach(addName);
    Object.values(o.boards || {}).flat().forEach((r) => addName(r.player));
    (o.playerEvents || []).forEach((r) => addName(r.player));
    const now = Date.now();
    for (const p of fromProfile) known[p.name] = [now, p.lastOnline];
    const due = (n) => { const [ls, lo] = known[n]; return ls + (now - lo < 36 * 3600e3 ? 3600e3 : 12 * 3600e3); };
    const queue = Object.keys(known).filter((n) => due(n) <= now).sort((x, y) => due(x) - due(y));
    // OFF since Nov 30, 2026: FRSim's new public API rules say "Don't use the API to ... copy everyone's profiles", so the
    // sweep of every known driver no longer runs (budget 0). The top-board profiles above are still archived every run.
    const SWEEP_ON = false;
    const budget = SWEEP_ON ? (first ? 18 : 8) * 60000 : 0, ts = Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const API = 'https://reefscape-ws.frsim.com'; let swept = 0, gone = 0; const found = [];
    const worker = async () => {
      while (queue.length && Date.now() - ts < budget) {
        const n = queue.shift();
        try {
          const r = await fetch(API + '/account/profile?name=' + encodeURIComponent(n), { headers: { 'user-agent': 'FirstPick-archive (public profiles)' } });
          if (r.status === 404) { delete known[n]; gone++; continue; }
          if (!r.ok) { await sleep(3000); continue; }
          const pr = (await r.json()).profile; if (!pr) continue;
          if (pr.name && pr.name !== n) { delete known[n]; addName(pr.name); }
          known[pr.name || n] = [Date.now(), pr.lastOnline || 0]; swept++;
          const gs = toGames(pr.name || n, (pr.rebuiltRanked && pr.rebuiltRanked.recent) || []);
          // New names found in these games join this run's queue too, so the sweep keeps spreading while time is left
          for (const g of gs) { found.push(g); for (const x of [...g.a, ...g.b]) if (x && typeof x === 'string' && !(x in known)) { addName(x); queue.push(x); } }
        } catch (e) { await sleep(1000); }
        await sleep(150);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    writeFileSync(namesFile, JSON.stringify(known));
    log('sweep:', swept, 'profiles read,', queue.length, 'still due,', gone, 'gone,', Object.keys(known).length, 'drivers known;', saveGames(found), 'new games');
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
