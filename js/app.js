if (!window.FS) {
  let saved = '';
  try { saved = localStorage.getItem('frsim-me') || ''; } catch (e) { saved = ''; }
  window.FS = { me: saved, sel: saved, tsel: saved, q: '', tq: '', mode: 'overall', pmode: 1, sort: {} };
}
const FS = window.FS;
// The user chip shows your initial from the first paint, before the data loads
{ const ini = document.getElementById('fs-me-i'); if (ini && FS.me) { ini.textContent = FS.me[0].toUpperCase(); ini.classList.add('on'); } }
// '1 title', '2 titles'
FS.plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
FS.ME_DRAWS = ['me-note', 'leaders', 'lede', 'you-top', 'you-modes', 'you-highlights', 'you-partners', 'you-rivals', 'you-robots', 'lb-overall', 'lb-1v1', 'lb-2v2', 'lb-3v3', 'detail', 't-you', 't-awards', 't-body', 't-detail', 'predict', 'compare', 'alliance', 'rb-sum', 'rb-body', 'rec-body'];
FS.setMe = (typed) => {
  const lc = (typed || '').trim().toLowerCase();
  const all = [...FS.rows('players').map((p) => p.player), ...FS.rows('tournament').map((t) => t.player), ...FS.rows('excluded').map((s) => s.player)];
  const hit = all.find((n) => n.toLowerCase() === lc);
  FS.me = hit || (typed || '').trim();
  FS.sel = FS.me; FS.tsel = FS.me;
  try { if (FS.me) localStorage.setItem('frsim-me', FS.me); else localStorage.removeItem('frsim-me'); } catch (e) { /* storage blocked */ }
  { const ini = document.getElementById('fs-me-i'); if (ini) { ini.textContent = FS.me ? FS.me[0].toUpperCase() : ''; ini.classList.toggle('on', !!FS.me); } }
  document.querySelectorAll('#pa1').forEach((i) => { i.value = FS.me; });
  document.querySelectorAll('#sg-name').forEach((i) => { if (!i.value) i.value = FS.me; });
  for (const d of FS.ME_DRAWS) dash.draw(d);
  if (hit && FS.rows('players').some((p) => p.player === hit)) FS.show('profile');
};
FS.show = (v) => {
  document.querySelectorAll('#fs-nav [data-view]').forEach((x) => {
    const views = (x.getAttribute('data-views') || x.getAttribute('data-view')).split(' ');
    x.setAttribute('aria-pressed', String(views.includes(v)));
  });
  document.querySelectorAll('[data-view-panel]').forEach((s) => { s.hidden = s.getAttribute('data-view-panel') !== v; });
  FS.closeMenus();
  dash.setLink(v);
};
/* Dropdown menus in the top bar */
FS.closeMenus = () => document.querySelectorAll('.fp-dd').forEach((d) => { d.classList.remove('open'); d.querySelectorAll('.fp-ddbtn').forEach((b) => b.setAttribute('aria-expanded', 'false')); });
/* "view" or "view:sub" (rankings mode or tournaments section) */
FS.go = (target) => {
  const [v, sub] = target.split(':');
  FS.show(v);
  if (v === 'rankings' && sub) document.querySelectorAll('#fs-modes button[data-mode="' + sub + '"]').forEach((b) => b.click());
  if (v === 'tournaments' && sub) FS.tshow(sub);
  window.scrollTo({ top: 0, behavior: 'smooth' });
};
FS.tshow = (sub) => {
  document.querySelectorAll('#fs-tsub button').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-tsub') === sub)));
  document.querySelectorAll('[data-tsub-panel]').forEach((s) => { s.hidden = s.getAttribute('data-tsub-panel') !== sub; });
};
/* Colored stat badge: one hue per band, so strong numbers stand out at a glance */
/* Part scores (scoring, defense, rating) can run past the 40-99 OVR scale for the very best or weakest; they show as 99+ or <40 */
FS.scoreText = (v) => (v == null ? '—' : v > 99 ? '99+' : v < 40 ? '<40' : String(v));
/* OVR levels get a color in clean 5-point bands, like item rarity in a game: 95+ orange, 90-94 purple, 85-89 cyan,
   80-84 green, 75-79 white, under 75 grey. Blue and red stay for alliances, yellow for you. */
FS.TIER_COLORS = [[95, '#ff9a3c'], [90, '#b98cff'], [85, '#3fc8e8'], [80, '#5fd37f'], [75, '#d6d4cf'], [-1, '#7c7c7c']];
FS.tierColor = (v) => v == null ? 'var(--ink-3)' : FS.TIER_COLORS.find(([min]) => v >= min)[1];
FS.heat = (v, isOvr) => {
  const s = document.createElement('span'); s.className = 'fp-heat';
  if (v == null) { s.textContent = '—'; s.classList.add('none'); return s; }
  s.textContent = isOvr ? FS.scoreText(v) : v;
  if (isOvr) s.classList.add(v >= 95 ? 'h6' : v >= 90 ? 'h5' : v >= 85 ? 'h4' : v >= 80 ? 'h3' : v >= 75 ? 'h2' : 'h1');
  else s.classList.add(v >= 85 ? 'h5' : v >= 70 ? 'h4' : v >= 55 ? 'h3' : v >= 40 ? 'h2' : 'h1');
  return s;
};
/* Week-over-week OVR change: green up, red down */
FS.delta = (v) => {
  const s = document.createElement('span'); s.className = 'fp-delta';
  if (v == null) { s.textContent = '—'; s.classList.add('none'); return s; }
  s.textContent = v > 0 ? '▲ ' + v : v < 0 ? '▼ ' + -v : '0';
  s.classList.add(v > 0 ? 'up' : v < 0 ? 'down' : 'flat');
  return s;
};
/* Tiny OVR trend line */
FS.spark = (hist) => {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 120 32'); svg.setAttribute('class', 'fp-spark'); svg.setAttribute('aria-hidden', 'true');
  if (!hist || hist.length < 2) return svg;
  const v = hist.map((h) => h[1]); const lo = Math.min(...v) - 1, hi = Math.max(...v) + 1;
  const pts = v.map((y, i) => [(i / (v.length - 1)) * 116 + 2, 30 - ((y - lo) / (hi - lo)) * 28]);
  const line = document.createElementNS(ns, 'polyline'); line.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
  const dot = document.createElementNS(ns, 'circle'); const last = pts[pts.length - 1]; dot.setAttribute('cx', last[0]); dot.setAttribute('cy', last[1]); dot.setAttribute('r', 2.6);
  svg.append(line, dot); return svg;
};
FS.trendText = (p) => (p.ovrDelta7 != null ? (p.ovrDelta7 > 0 ? '+' : '') + p.ovrDelta7 + ' in 7 days' : 'tracking since ' + d3.utcFormat('%b %-d')(new Date((FS.histDays[0] || new Date().toISOString().slice(0, 10)) + 'T00:00:00Z')));
FS.tierOf = (r) => { if (r == null) return null; for (const [name, min] of FS.rankSet().tiers) if (r >= min) return name; return 'low'; };
dash.draw('me-note', (el) => {
  const lc = (FS.me || '').toLowerCase();
  // The user chip shows your initial in a yellow square, like FRSim's header
  const ini = document.getElementById('fs-me-i'); if (ini) { ini.textContent = FS.me ? FS.me[0].toUpperCase() : ''; ini.classList.toggle('on', !!FS.me); }
  const inP = FS.rows('players').some((p) => p.player.toLowerCase() === lc), inT = FS.rows('tournament').some((t) => t.player.toLowerCase() === lc);
  el.textContent = !FS.me ? ''
    : FS.rows('excluded').some((s) => s.player.toLowerCase() === lc) ? 'Left out as a likely smurf.'
    : inP ? ''
    : inT ? 'Not in a ranked top 100. See Tournaments.'
    : 'No top-100 or tournament driver called "' + FS.me + '".';
});
FS.fmt = d3.format(',');
FS.MODES = [['1v1', 'm1_'], ['2v2', 'm2_'], ['3v3', 'm3_']];
// Only drivers with this many ranked games in total (every season, 1v1 + 2v2 + 3v3 added together) are ranked
FS.MIN_GAMES = 100;
FS.rankText = (p) => (p.overallRank ? '#' + p.overallRank : 'not ranked');
// Why a driver has no overall rank: under 100 ranked games in total, or under 75 scored games (the games OVR is built from)
FS.shortText = (p) => (p.careerGames || 0) < FS.MIN_GAMES ? FS.fmt(p.careerGames || 0) + ' of ' + FS.MIN_GAMES + ' ranked games'
  : p.scoredGames != null && p.scoredGames < window.FP_OVR.OVERALL_MIN_GAMES ? FS.fmt(p.scoredGames) + ' of ' + window.FP_OVR.OVERALL_MIN_GAMES + ' scored games' : '';
FS.unrankedText = (p) => FS.shortText(p) ? 'Not ranked: ' + FS.shortText(p) : 'not ranked';
FS.raw =(id) => (dash.data(id).status === 'ok' ? dash.data(id).data : []);
FS.rows = (id) => { FS.prep(); return FS.raw(id); };
/* Prepare standings once. Earlier season views keep their archived scoring. */
FS.prep = () => {
  if (FS.prepped) return;
  const P = FS.raw('players'), T = FS.raw('tournament');
  if (!P.length || dash.data('tournament').status !== 'ok') return;
  FS.prepped = true;
  const OVR = window.FP_OVR;
  const modern = FS.modern = P.some((p) => p.wv === OVR.VERSION);
  const { stats: st, scale, adjust: adjustArchivedModes } = window.FP_ARCHIVED_SCORES;
  const clamp = (z) => Math.max(1, Math.min(99, Math.round(50 + 15 * z)));
  const lg = (x) => Math.sign(x) * Math.log1p(Math.abs(x));
  const MK = ['m1_', 'm2_', 'm3_'];
  const byName = {}; for (const p of P) byName[p.player] = p;
  /* Who gets a rank: 100+ ranked games in total, every season and mode added together (names merged after renames) */
  const CAREER = window.FP_CAREER || {};
  for (const p of P) {
    p.careerGames = Math.max(CAREER[p.player] || 0, MK.reduce((s, k) => s + (p[k + 'games'] || 0), 0));
    p.rankable = p.careerGames >= FS.MIN_GAMES;
  }
  const rankableName = (n) => (byName[n] ? byName[n].rankable : (CAREER[n] || 0) >= FS.MIN_GAMES);
  /* Mode weights for the original archived rankings. */
  const MODE_W = FS.MODE_W = [0.25, 0.40, 0.35];
  /* Ranked OVR = the three mode OVRs mixed with those weights. A mode with few games is pulled toward
     an "unproven" value (a below-average top-100 driver), and a mode never played counts as unproven. Checked against
     tournament results: this predicted playoffs better than averaging only the modes someone plays. */
  const UNPROVEN_GAMES = 30;
  /* Early in a season most drivers have only played one or two modes. A mode with few games this season starts from
     the driver's OVR in that mode last season (pulled a quarter of the way toward "unproven", since it is older), and
     moves to this season's numbers as games are played (about 30). Drivers new this season start at "unproven". */
  if (!modern) adjustArchivedModes(P);
  const PREV = {};
  {
    const PP = modern ? [] : (window.FP_PREV_PLAYERS || []); adjustArchivedModes(PP);
    const fns = [0, 1, 2].map((i) => scale(PP.map((p) => p[MK[i] + 'skill'])));
    for (const p of PP) PREV[p.player] = MK.map((k, i) => fns[i](p[k + 'skill']));
  }
  const ranked = (rows) => {
    // rows: { name, raw: [s1, s2, s3], games: [g1, g2, g3] } -> { name: { modes: [o1, o2, o3], combined } }
    const fns = [0, 1, 2].map((i) => scale(rows.map((r) => r.raw[i])));
    const out = {}; const all = [];
    for (const r of rows) { const o = r.raw.map((x, i) => fns[i](x)); out[r.name] = { modes: o }; o.forEach((x) => { if (x != null) all.push(x); }); }
    all.sort((a, b) => a - b); const prior = all.length ? all[Math.floor(all.length * 0.25)] : 75;
    for (const r of rows) {
      const o = out[r.name].modes; const last = PREV[r.name] || [];
      if (!o.some((x) => x != null)) { out[r.name].combined = null; continue; }
      const est = [], src = [];
      out[r.name].combined = o.reduce((s, x, i) => {
        const start = last[i] != null ? 0.75 * last[i] + 0.25 * prior : prior;
        const g = Math.min(r.games[i] || 0, 100);
        const e = x != null ? (x * g + start * UNPROVEN_GAMES) / (g + UNPROVEN_GAMES) : start;
        est.push(e); src.push(x == null ? (last[i] != null ? 'last' : 'unproven') : g < UNPROVEN_GAMES ? (last[i] != null ? 'mixLast' : 'mixUnproven') : 'season');
        return s + e * MODE_W[i];
      }, 0);
      out[r.name].est = est; out[r.name].src = src;
    }
    FS.unproven = prior;
    return out;
  };
  const gamesOf = (p) => MK.map((k) => p[k + 'games'] || 0);
  if (modern) {
    for (const p of P) p.rankedOverall = p.raw_rankedOverall = OVR.rankedOverall(p);
  } else {
    const R = ranked(P.map((p) => ({ name: p.player, raw: MK.map((k) => p[k + 'skill']), games: gamesOf(p) })));
    const rankedFn = scale(Object.values(R).map((x) => x.combined));
    for (const p of P) {
      MK.forEach((k, i) => { if (p[k + 'skill'] != null) { p['raw_' + k + 'skill'] = p[k + 'skill']; p[k + 'skill'] = R[p.player].modes[i]; } });
      p.raw_rankedOverall = R[p.player].combined; p.rankedOverall = rankedFn(p.raw_rankedOverall);
      p.modeEst = R[p.player].est || null; p.modeSrc = R[p.player].src || null;
    }
  }
  // Mode ranks only among drivers who can be ranked
  OVR.rankPositions(P.filter((p) => p.rankable));
  for (const p of P) if (!p.rankable) for (const k of MK) p[k + 'rank'] = null;
  /* Tournaments: event score from points (log-scaled), and tournament power that also counts ranked skill */
  const [m1, s1] = st(T.map((t) => lg(t.points))), [m2, s2] = st(T.map((t) => lg(t.points / (t.events + 2))));
  const [m3, s3] = st(P.map((p) => p.rankedOverall));
  const sq = (x) => Math.sign(x) * Math.sqrt(Math.abs(x));
  const q1 = st(T.map((t) => sq(t.points))), q2 = st(T.map((t) => sq(t.points / (t.events + 2)))), qt = st(T.map((t) => Math.sqrt(t.titles || 0)));
  const raw = T.map((t) => {
    const p = byName[t.player]; t.overall = p ? p.rankedOverall : null;
    const z1 = (lg(t.points) - m1) / s1, z2 = (lg(t.points / (t.events + 2)) - m2) / s2, zc = t.overall != null ? (t.overall - m3) / s3 : -0.5;
    t.raw_eventScore = 0.7 * z1 + 0.3 * z2;
    return [zc];
  }).map(([zc], i) => {
    /* Tournament power: mostly what happened at tournaments. Points are square-rooted (not logged), so twice the points is a
       real gap; titles count on their own (each one adds, the 2nd and 3rd a bit less); ranked OVR counts only a little.
       Points 40%, points per event 25%, titles 20%, ranked OVR 15%. */
    const t = T[i];
    const y1 = (sq(t.points) - q1[0]) / q1[1], y2 = (sq(t.points / (t.events + 2)) - q2[0]) / q2[1], yt = (Math.sqrt(t.titles || 0) - qt[0]) / qt[1];
    return 0.4 * y1 + 0.25 * y2 + 0.2 * yt + 0.15 * zc;
  });
  const evFn = scale(T.map((t) => t.raw_eventScore)); T.forEach((t) => { t.eventScore = modern ? (t.ovr ?? null) : evFn(t.raw_eventScore); });
  const [m4, s4] = st(raw); const tpFn = scale(raw);
  T.forEach((t, i) => { t.raw_tournamentPower = (raw[i] - m4) / s4; t.tournamentPower = modern ? t.eventScore : tpFn(raw[i]); t.tournamentRank = null; });
  T.filter((t) => t.tournamentPower != null && rankableName(t.player)).sort((a, b) => b.tournamentPower - a.tournamentPower || b.points - a.points || a.player.localeCompare(b.player))
    .forEach((t, i) => { t.tournamentRank = i + 1; });
  const tBy = new Map(T.map((t) => [t.player.toLowerCase(), t]));
  /* Earlier season snapshots retain their original tournament blend. */
  const blend = (rOvr, t) => { if (rOvr == null) return null; const wT = t ? 0.25 * Math.min(1, t.events / 3) : 0; return t && t.eventScore != null ? (1 - wT) * rOvr + wT * t.eventScore : rOvr; };
  for (const p of P) {
    const t = tBy.get(p.player.toLowerCase());
    p.tourneyScore = modern ? (t?.ovr ?? null) : (t?.eventScore ?? null);
    p.tourneyEvents = t?.events || 0;
    p.tourneyGames = modern ? (t?.ovrWeight ?? t?.ovrGames ?? null) : null;
    p.raw_overall = modern && p.rankedOverall != null ? OVR.overall(p.rankedOverall, p.tourneyScore, p.tourneyGames) : blend(p.rankedOverall, t);
  }
  const ovFn = scale(P.map((p) => p.raw_overall));
  for (const p of P) p.overall = modern ? p.raw_overall : ovFn(p.raw_overall);
  for (const p of P) p.overallRank = null;
  /* The overall board also needs OVERALL_MIN_GAMES scored games, the games OVR is built from (modern seasons only) */
  for (const p of P) p.scoredGames = modern ? OVR.scoredGames(p) : null;
  P.filter((p) => p.overall != null && p.rankable && (p.scoredGames == null || p.scoredGames >= OVR.OVERALL_MIN_GAMES)).sort((a, b) => b.raw_overall - a.raw_overall ||
    (modern ? b.rankedOverall - a.rankedOverall || a.player.localeCompare(b.player) : 0)).forEach((p, i) => { p.overallRank = i + 1; });
  FS.count = P.filter((p) => p.overallRank).length;
  FS.modeCount = Object.fromEntries(MK.map((k) => [k, P.filter((p) => p[k + 'rank']).length]));
  /* Total record across 1v1, 2v2 and 3v3; win % counts games with a result (draws as half a win) */
  for (const p of P) {
    p.tot_wins = MK.reduce((s, k) => s + (p[k + 'wins'] || 0), 0); p.tot_losses = MK.reduce((s, k) => s + (p[k + 'losses'] || 0), 0);
    p.tot_draws = MK.reduce((s, k) => s + (p[k + 'draws'] || 0), 0); p.tot_games = MK.reduce((s, k) => s + (p[k + 'games'] || 0), 0);
    const dec = p.tot_wins + p.tot_losses + p.tot_draws; p.tot_winPct = dec ? Math.round(1000 * (p.tot_wins + 0.5 * p.tot_draws) / dec) / 10 : null;
    const bm = MK.filter((k) => p[k + 'rating'] != null && p[k + 'games']).sort((a, b) => p[b + 'rating'] - p[a + 'rating'])[0];
    p.bestRating = bm ? p[bm + 'rating'] : null; p.bestRatingBoard = bm ? p[bm + 'board'] : null; p.bestRatingSeason = bm ? p[bm + 'ratingSeason'] : null;
  }
  /* OVR history: rebuild each saved day's OVR the same way (that day's mode scores, today's games and tournaments). */
  const H = (window.FP_DATA && window.FP_DATA.history) || {};
  const days = Object.keys(H).sort();
  FS.histDays = days;
  for (const p of P) p.ovrHist = [];
  for (const d of days) {
    const snap = H[d] || {};
    if (modern) {
      for (const [n, row] of Object.entries(snap)) {
        const p = byName[(window.FP_ALIASES || {})[n] || n];
        // Tournament weight: index 12 in a day's saved snapshot (index 9 there is 1v1 games), 9 in the all-seasons view
        if (p && row[7] === OVR.VERSION && row[0] != null) p.ovrHist.push([d, OVR.overall(row[0], row[8], row.length > 12 ? row[12] : row[9])]);
      }
      continue;
    }
    const rows = Object.entries(snap).filter(([n]) => byName[n]).map(([n, row]) => ({ name: n, raw: [row[1], row[2], row[3]], games: gamesOf(byName[n]) }));
    const Rd = ranked(rows); const rf = scale(Object.values(Rd).map((x) => x.combined));
    const bl = {}; for (const r of rows) bl[r.name] = blend(rf(Rd[r.name].combined), tBy.get(r.name.toLowerCase()));
    const of = scale(Object.values(bl));
    for (const r of rows) if (bl[r.name] != null) byName[r.name].ovrHist.push([d, of(bl[r.name])]);
  }
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  for (const p of P) {
    const h = p.ovrHist; if (!modern && h.length) h[h.length - 1][1] = p.overall;
    const base = h.find(([d]) => d >= weekAgo);
    p.ovrDelta7 = h.length > 1 && base && base !== h[h.length - 1] ? Math.round((p.overall - base[1]) * 10) / 10 : null;   // rounded: OVRs have one decimal
  }
};
FS.meta = () => { if (window.FP_DATA && window.FP_DATA.meta) return window.FP_DATA.meta; const d = dash.data('meta'); return d.status === 'ok' && d.data && !Array.isArray(d.data) ? d.data : null; };
FS.mark = (tag, text, field, player, cls, src) => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  e.setAttribute('data-source', src || 'players');
  e.setAttribute('data-field', field);
  e.setAttribute('data-where', 'player=' + encodeURIComponent(player));
  return e;
};
FS.bar = (v, color) => {
  const b = document.createElement('div'); b.className = 'fs-bar';
  const i = document.createElement('i'); i.style.width = Math.max(0, Math.min(100, v || 0)) + '%'; i.style.background = color;
  b.append(i); return b;
};
FS.color = (p) => (p && p.player === FS.me ? 'var(--ei-gold)' : 'var(--ink-2)');
// A bar for another driver takes the color of its OVR level; yours stays yellow
FS.barColor = (p, v) => (p && p.player === FS.me ? 'var(--ei-gold)' : FS.tierColor(v));
FS.list = (el, items) => {
  el.replaceChildren();
  if (!items.length) { el.textContent = el.closest('#you') && !FS.me ? '—' : 'Nothing recorded.'; return; }
  for (const [a, b] of items) {
    const it = document.createElement('div'); it.className = 'it';
    const x = document.createElement('span'); x.textContent = a;
    const y = document.createElement('span'); y.textContent = b;
    it.append(x, y); el.append(it);
  }
};
/* Tabs: one panel shows at a time, so extra detail is a click away instead of always on screen. Built here for drawn
   cards; static ones in the markup use the same classes. The picked tab is kept per group (data-tabs) across redraws. */
FS.tabPick = {};
FS.tabs = (key, label, tabs) => {
  const root = document.createElement('div'); root.className = 'fp-tabs'; root.dataset.tabs = key;
  const bar = document.createElement('div'); bar.className = 'fs-seg'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', label);
  const want = tabs.some(([n]) => n === FS.tabPick[key]) ? FS.tabPick[key] : tabs[0][0];
  root.append(bar);
  for (const [name, panel] of tabs) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.tab = name; b.textContent = name; b.setAttribute('aria-pressed', String(name === want)); bar.append(b);
    panel.classList.add('fp-tabpanel'); panel.dataset.tab = name; panel.hidden = name !== want; root.append(panel);
  }
  return root;
};
FS.showTab = (root, name) => {
  FS.tabPick[root.dataset.tabs] = name;
  root.querySelectorAll(':scope > .fs-seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === name)));
  root.querySelectorAll(':scope > .fp-tabpanel').forEach((p) => { p.hidden = p.dataset.tab !== name; });
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('.fp-tabs > .fs-seg button[data-tab]');
  if (b) FS.showTab(b.closest('.fp-tabs'), b.dataset.tab);
});
/* A short list that shows its first few rows and opens to the rest on a click */
FS.moreList = (el, items, shown, more) => {
  FS.list(el, items);
  if (items.length <= shown) return;
  const rows = [...el.children].slice(shown);
  const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-morebtn';
  const set = (open) => { rows.forEach((r) => { r.hidden = !open; }); b.setAttribute('aria-expanded', String(open)); b.textContent = open ? 'Show less' : more; };
  b.addEventListener('click', () => set(b.getAttribute('aria-expanded') !== 'true'));
  set(false); el.after(b);
};
FS.rec = (w, l) => (w + l ? w + '-' + l : '—');
FS.partners = (n) => FS.rows('teammates').filter((m) => m.player === n).sort((a, b) => a.pick - b.pick).map((m) => [m.teammate, m.wins + '-' + m.losses + ' · ' + m.winPct + '%']);
FS.rivals = (n) => FS.rows('rivals').filter((r) => r.player === n).map((r) => [r.kind + ': ' + r.opponent, r.wins + '-' + r.losses]);
FS.PARTS = [['cRating', 'Rating'], ['cWin', 'Win %'], ['cAdj', 'Team-adjusted'], ['cH2H', 'Head-to-head'], ['cMech', 'Scoring'], ['cForm', 'Form'], ['cMvp', 'MVP rate']];
// How much each part counts toward a mode's OVR (same weights as pipeline/score.js)
FS.PART_W = {
  m1_: { cRating: 0.04, cWin: 0.42, cAdj: 0, cH2H: 0.48, cMech: 0, cForm: 0.025, cMvp: 0.025 },
  team: { cRating: 0.04, cWin: 0.20, cAdj: 0.23, cH2H: 0.47, cMech: 0, cForm: 0.025, cMvp: 0.025 },
};
FS.partW = (k, f) => (k === 'm1_' ? FS.PART_W.m1_ : FS.PART_W.team)[f] || 0;
// Part bars use the recipe colors, the same as the How it works charts
FS.PART_COLOR = { Active: '#7aa2ff', Inactive: '#3fbfa8', Defense: '#3fbfa8', Feeding: '#3fbfa8', 'Win strength': '#b59cff' };
FS.parts = (p, k, color) => {
  const box = document.createElement('div'); box.className = 'fs-parts';
  if (p.wv === window.FP_OVR.VERSION) {
    const has = (f) => p[k + f] != null;
    if (p[k + 'skill'] != null && !has('pointsScore') && !has('stopsScore')) {
      const note = document.createElement('p'); note.className = 'fs-muted';
      note.textContent = 'From earlier seasons only. No games this season yet.';
      box.append(note);
      return box;
    }
    // The parts at their share of the mode OVR: active (scoring) and inactive (defense, which is points prevented, and
    // feeding, which is passing from FRSim's match feed), and in 2v2 and 3v3 win strength (25% since model 38), which
    // takes its share from the other two
    const w = p[k + 'shares'] || {}, ws = FS.modeRankingShares(p, k)[k + 'winOvr'] || 0, keep = 1 - ws;
    const head = document.createElement('div'); head.className = 'fs-part head'; head.setAttribute('aria-hidden', 'true');
    const mark = document.createElement('span'); mark.className = 'fp-avgmark'; const avg = document.createElement('small'); avg.textContent = 'avg 75'; mark.append(avg);
    head.append(document.createElement('span'), mark, document.createElement('span')); box.append(head);
    const parts = [
      ['Active', 'pointsScore', (w.points || 0) * keep],
      ['Inactive', 'inactiveScore', ((w.stops || 0) + (w.feeds || 0)) * keep]
    ];
    // Defense and feeding show under Inactive only when they add something: while feeding counts (it doesn't since model
    // 37; fuel fed is with the stats then), or when 1v1's elite bonus makes Inactive differ from defense
    if (w.feeds) parts.push(['Defense', 'defenseScore', (w.stops || 0) * keep, true], ['Feeding', 'feedsScore', w.feeds * keep, true]);
    else if (has('defenseScore') && has('inactiveScore') && FS.scoreText(p[k + 'defenseScore']) !== FS.scoreText(p[k + 'inactiveScore'])) parts.push(['Defense', 'defenseScore', (w.stops || 0) * keep, true, ' before the 95+ bonus']);
    if (ws) parts.push(['Win strength', 'winOvr', ws]);
    for (const [label, field, share, sub, say] of parts) {
      const value = share ? p[k + field] : null;
      const r = document.createElement('div'); r.className = 'fs-part' + (sub ? ' sub' : '') + (value == null ? ' off' : '');
      const a = document.createElement('span'); a.textContent = label;
      const note = document.createElement('small'); note.className = 'fs-part-w';
      note.textContent = say || (share ? ' ' + Math.round(share * 100) + '%' : ' no data');
      a.append(note);
      r.append(a, FS.avgBar(value, FS.PART_COLOR[label] || color), FS.mark('span', FS.scoreText(value), k + field, p.player, 'pv'));
      box.append(r);
    }
    return box;
  }
  for (const [f, label] of FS.PARTS) {
    const v = p[k + f], w = FS.partW(k, f);
    const r = document.createElement('div'); r.className = 'fs-part' + (w ? '' : ' off');
    r.title = w ? 'Counts ' + Math.round(w * 1000) / 10 + '% of this mode\'s OVR' : 'Shown for interest only: doesn\'t count toward OVR';
    const a = document.createElement('span'); a.textContent = label;
    const pct = document.createElement('small'); pct.className = 'fs-part-w'; pct.textContent = w ? ' ' + (Math.round(w * 1000) / 10) + '%' : ' not counted'; a.append(pct);
    const n = FS.mark('span', v == null ? '—' : String(v), k + f, p.player, 'pv');
    r.append(a, FS.bar(v, v == null ? 'transparent' : (v >= 60 ? 'var(--color-ok)' : v < 40 ? 'var(--color-bad)' : color)), n);
    box.append(r);
  }
  return box;
};
FS.sw = (p, k) => {
  if (p.wv === window.FP_OVR.VERSION) return '';
  const vals = FS.PARTS.filter(([f]) => FS.partW(k, f) >= 0.1).map(([f, label]) => [label, p[k + f]]).filter(([, v]) => v != null);
  if (!vals.length) return '';
  const hi = vals.slice().sort((a, b) => b[1] - a[1])[0], lo = vals.slice().sort((a, b) => a[1] - b[1])[0];
  return 'Strongest: ' + hi[0].toLowerCase() + ' · Weakest: ' + lo[0].toLowerCase();
};
FS.sorted = (rows, draw, defField, defDir) => {
  const s = FS.sort[draw] || { f: defField, dir: defDir || 'asc' };
  const m = s.dir === 'asc' ? 1 : -1;
  return rows.slice().sort((a, b) => {
    const x = a[s.f], y = b[s.f];
    const xn = x == null || x === '', yn = y == null || y === '';
    if (xn && yn) return 0; if (xn) return 1; if (yn) return -1;
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * m;
    if (typeof x === 'boolean') return ((x ? 1 : 0) - (y ? 1 : 0)) * m;
    return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }) * m;
  });
};
FS.modeCard = (p, m, k, color, cmp) => {
  const c = document.createElement('div'); c.className = 'fs-mode';
  const t = document.createElement('div'); t.className = 't';
  const b = document.createElement('b'); b.textContent = FS.MODE_NAMES[m] || m;
  const r = FS.medal(FS.mark('span', p[k + 'rank'] ? '#' + p[k + 'rank'] + ' of ' + FS.modeCount[k] : 'not ranked', k + 'rank', p.player, 'fs-muted'), p[k + 'rank']);
  t.append(b, r);
  const sk = document.createElement('div'); sk.className = 'sk';
  sk.append(FS.mark('span', p[k + 'skill'] == null ? '—' : String(p[k + 'skill']), k + 'skill', p.player));
  const fr = p[k + 'finalRank'];
  const tr = fr ? [fr, ((FS.rankSet().bands.find(([n]) => fr.startsWith(n)) || [, '#fac800'])[1])] : FS.rank(p[k + 'rating'], p[k + 'board'], p[k + 'ratingSeason']);
  if (tr) { const chip = document.createElement('span'); chip.className = 'fs-tier'; chip.textContent = tr[0] + (p[k + 'ratingSeason'] && String(p[k + 'ratingSeason']) !== String(window.FP_SEASONS?.current) ? ' (S' + p[k + 'ratingSeason'] + ')' : ''); chip.style.setProperty('--tc', tr[1]); sk.append(chip); }
  // In view: the record, rating and how much evidence there is. The rest sits behind "Details" in three groups: the
  // model's own numbers, other stats, and people
  const kv = () => { const d = document.createElement('dl'); d.className = 'fs-kv'; return d; };
  const dl = kv(), built = kv(), stats = kv(), people = kv();
  let into = dl;
  const row = (a, text) => { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = text; into.append(dt, dd); };
  // A rating from an earlier season says so, since rank names and rating scales change between seasons
  const ratingFrom = p[k + 'ratingSeason'] && String(p[k + 'ratingSeason']) !== String(window.FP_SEASONS?.current) ? ' · Season ' + p[k + 'ratingSeason'] : '';
  row('Record', p[k + 'wins'] + '-' + p[k + 'losses'] + (p[k + 'draws'] ? '-' + p[k + 'draws'] : '') + (p[k + 'winPct'] == null ? '' : ' · ' + p[k + 'winPct'] + '%'));
  row('Rating', p[k + 'rating'] == null ? '—' : FS.fmt(p[k + 'rating']) + (p[k + 'peak'] && p[k + 'peak'] !== p[k + 'rating'] ? ' (peak ' + FS.fmt(p[k + 'peak']) + ')' : '') + ratingFrom);
  row('Confidence', FS.conf(p[k + 'games']) + ' · ' + (p[k + 'games'] || 0) + ' games');
  if (cmp && cmp.player !== p.player && p[k + 'skill'] != null && cmp[k + 'skill'] != null) row('vs you', (p[k + 'skill'] >= cmp[k + 'skill'] ? '+' : '') + Math.round((p[k + 'skill'] - cmp[k + 'skill']) * 10) / 10 + ' OVR');
  into = stats;
  row('FRSim top 100', p[k + 'board'] ? '#' + p[k + 'board'] : '—');
  if (p[k + 'trend'] != null) row('Rating trend', (p[k + 'trend'] >= 25 ? 'Rising' : p[k + 'trend'] <= -25 ? 'Cooling' : 'Steady') + ' · ' + (p[k + 'trend'] > 0 ? '+' : '') + p[k + 'trend'] + ' in last 20 games');
  row('Best robot', FS.bestRobotOf(p, k) || '—');
  row('Head-to-head', FS.rec(p[k + 'h2hWins'], p[k + 'h2hLosses']) + (p[k + 'bestWin'] ? ' · best win ' + p[k + 'bestWin'] : ''));
  row('Win margin', p[k + 'avgMargin'] == null ? '—' : (p[k + 'avgMargin'] > 0 ? '+' : '') + p[k + 'avgMargin'] + '% of points');
  // Feeding is shown with the stats while it has no share of OVR (model 37)
  if (p.wv === window.FP_OVR.VERSION && p[k + 'feedsN'] > 0 && !p[k + 'shares']?.feeds) row('Fuel fed / game', p[k + 'feedsRaw'] + ' (' + p[k + 'feedsAvg'] + ', robot taken out) · ' + p[k + 'feedsN'] + (p[k + 'feedsN'] === 1 ? ' game' : ' games'));
  into = built;
  // The steps chart shows results, age and the other-modes lean; the rows stay as a fallback
  const wf = FS.waterfall(p, k, m, color);
  if (p.wv === window.FP_OVR.VERSION) {
    const delta = p[k + 'resultAdjustment'];
    const shares = (window.FP_DATA?.rankingSeasons || []).map((id) => [id, p[k + 'season' + id + 'Share']]).filter(([, s]) => s > 0);
    if (shares.length > 1) row('Seasons', shares.map(([id, s]) => 'Season ' + id + ' ' + Math.round(100 * s) + '%').join(' · '));
    if (!window.FP_DATA?.rankingSeasons) row('Starting OVR', p[k + 'startingOvr'] ?? '—');
    // Team modes: the driver's own share of their alliance's points, where the match feed lists each driver's points
    if (p[k + 'pointsAvg'] != null) row('Points / game', p[k + 'pointsAvg'] + ' · last ' + p[k + 'pointsAdjustedN'] + ' games' +
      (m !== '1v1' && p[k + 'pointsAdjustedN'] ? ' · ' + Math.round(100 * (p[k + 'pointsSplitN'] || 0) / p[k + 'pointsAdjustedN']) + '% with your own points' : ''));
    if (p[k + 'pointsAdjustedAvg'] != null) {
      row('Average driver, same robot', p[k + 'robotBaseline'] ?? '—');
      row('Scoring, robot taken out', p[k + 'pointsAdjustedAvg']);
    }
    // Relative to an average defender: positive means opponents score less than they usually do
    if (p[k + 'stopsN'] > 0) row('Points stopped / game', (p[k + 'stopsAvg'] > 0 ? '+' : '') + p[k + 'stopsAvg'] + ' · last ' + p[k + 'stopsN'] + ' games');
    if (p[k + 'feedsN'] > 0 && p[k + 'shares']?.feeds) row('Fuel fed / game', p[k + 'feedsRaw'] + ' (' + p[k + 'feedsAvg'] + ', robot taken out) · ' + p[k + 'feedsN'] + (p[k + 'feedsN'] === 1 ? ' game' : ' games'));
    if (!wf) row('Results', delta == null ? '—' : (delta > 0 ? '+' : '') + delta + ' OVR · last ' + p[k + 'resultGames'] + ' games');
    // 2v2 and 3v3 (off in model 37, back since 38): who wins, adjusted for opponents and teammates
    if (p[k + 'winOvr'] != null && !wf) row('Win strength', p[k + 'winOvr']);
    // Older games count against the mode: 0.5 OVR per day their average age is past the mode's usual age, up to 30 days
    if (p[k + 'ageAdjustment'] != null && !wf) {
      const m = FS.meta() || {}, now = Date.parse(m.lightAt || m.fullAt || '') || Date.now();
      const days = p[k + 'gamesAt'] ? Math.round((now - p[k + 'gamesAt']) / 864e5) : null;
      row('Age', (p[k + 'ageAdjustment'] > 0 ? '+' : '') + p[k + 'ageAdjustment'] + ' OVR' + (days == null ? '' : ' · games ' + days + (days === 1 ? ' day' : ' days') + ' old on average'));
    }
    // The mode OVR leans part of the way toward the driver's level in the modes they play (OVR.playedLevel)
    if (p[k + 'borrowAdjustment'] != null && !wf) {
      row('This mode alone', p[k + 'ownSkill'] ?? '—');
      row('Other modes', (p[k + 'borrowAdjustment'] > 0 ? '+' : '') + p[k + 'borrowAdjustment'] + ' OVR · pulled toward ' + window.FP_OVR.playedLevel(p, k) + ', your level across modes');
    }
  } else if (m !== '1v1') row('Carried check', p[k + 'carry'] ? '−' + p[k + 'carry'] + ' (wins came with strong partners)' : 'No penalty');
  into = people;
  if (m !== '1v1') row('Best with', p[k + 'bestWith'] ? p[k + 'bestWith'] + ' (' + p[k + 'bestWithRec'] + ')' : '—');
  row('Best against', p[k + 'bestVs'] ? p[k + 'bestVs'] + ' (' + p[k + 'bestVsRec'] + ')' : '—');
  row('Worst against', p[k + 'worstVs'] ? p[k + 'worstVs'] + ' (' + p[k + 'worstVsRec'] + ')' : '—');
  const sw = document.createElement('p'); sw.className = 'fs-muted'; sw.textContent = FS.sw(p, k);
  sk.firstChild.style.color = FS.tierColor(p[k + 'skill']);
  c.append(t, sk, FS.avgBar(p[k + 'skill'], p.player === FS.me ? color : FS.tierColor(p[k + 'skill'])));
  if (sw.textContent) c.append(sw);
  c.append(FS.parts(p, k, color), dl);
  const more = document.createElement('details'); more.className = 'fp-built';
  const sum = document.createElement('summary'); sum.textContent = 'Details';
  more.append(sum);
  for (const [title, list, lead] of [['How this OVR is built', built, wf], ['Stats', stats], ['People', people]]) {
    if (!list.childElementCount && !lead) continue;
    const g = document.createElement('div'); g.className = 'fp-group';
    const h = document.createElement('h4'); h.textContent = title;
    g.append(h);
    if (lead) g.append(lead);
    if (list.childElementCount) g.append(list);
    more.append(g);
  }
  c.append(more);
  return c;
};
/* ===== Pictures that explain =====
   OVR bars run on the OVR scale (40 to 99) with a tick at 75, so a bar shows above or below average at a glance. The
   waterfall shows how a mode OVR is built: from the average driver (75), each step moves it up (green) or down (red). */
FS.scaleW = (v) => v == null ? null : Math.max(0, Math.min(100, (v - 40) * 100 / 59));
FS.avgBar = (v, color) => { const b = FS.bar(FS.scaleW(v), color); b.classList.add('fp-avgbar'); return b; };
FS.signed = (d) => (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(Math.round(d * 10) / 10).toFixed(1);
// The steps add up exactly to the mode OVR: each part's share of the starting OVR, the result adjustment, win strength
// (when the mode mixes it in, what that moved; otherwise only the 40-99 bound can leave a gap here), game age and the
// lean toward the driver's other modes
FS.buildSteps = (p, k, m) => {
  const start = p[k + 'startingOvr'], final = p[k + 'skill'];
  if (p.wv !== window.FP_OVR.VERSION || start == null || final == null) return null;
  const w = p[k + 'shares'] || {};
  const scoring = p[k + 'pointsScore'] != null ? (w.points || 0) * (p[k + 'pointsScore'] - 75) : 0;
  const res = p[k + 'resultAdjustment'] || 0, age = p[k + 'ageAdjustment'] || 0, lean = p[k + 'borrowAdjustment'] || 0;
  const rest = (p[k + 'ownSkill'] ?? final - lean) - age - start - res;
  const steps = [['Active', scoring], ['Inactive', start - 75 - scoring], ['Results', res]];
  if (p[k + 'winOvr'] != null) steps.push(['Win strength', rest]); else if (Math.abs(rest) >= 0.3) steps.push(['Capped', rest]);
  steps.push(['Age', age], ['Other modes', lean]);
  return { steps: steps.filter(([, d]) => Math.abs(d) >= 0.05), final };
};
FS.waterfall = (p, k, m, color) => {
  const s = FS.buildSteps(p, k, m); if (!s) return null;
  let run = 75; const ends = [75, s.final];
  const rows = s.steps.map(([label, d]) => { const a = run; run += d; ends.push(run); return [label, a, run, d]; });
  const lo = Math.floor((Math.min(...ends) - 0.5) / 5) * 5, hi = Math.ceil((Math.max(...ends) + 0.5) / 5) * 5;
  const x = (v) => (v - lo) * 100 / (hi - lo);
  const box = document.createElement('div'); box.className = 'fp-wf'; box.style.setProperty('--avg', x(75) + '%');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'Average driver 75, ' + rows.map(([l, , , d]) => l + ' ' + FS.signed(d)).join(', ') + ', ' + m + ' OVR ' + FS.scoreText(s.final));
  const line = (label, a, b, text, cls) => {
    const r = document.createElement('div'); r.className = 'fp-wf-row ' + cls;
    const l = document.createElement('span'); l.className = 'fp-wf-l'; l.textContent = label;
    const t = document.createElement('span'); t.className = 'fp-wf-t';
    const i = document.createElement('i');
    if (cls === 'base') i.style.left = x(a) + '%';
    else { i.style.left = x(Math.min(a, b)) + '%'; i.style.width = Math.max(0.8, Math.abs(x(b) - x(a))) + '%'; }
    if (cls === 'total') i.style.background = color;
    t.append(i);
    const v = document.createElement('span'); v.className = 'fp-wf-v'; v.textContent = text;
    r.append(l, t, v); box.append(r);
  };
  line('Average driver', 75, 75, '75', 'base');
  for (const [label, a, b, d] of rows) line(label, a, b, FS.signed(d), d > 0 ? 'up' : 'down');
  line(m + ' OVR', 75, s.final, FS.scoreText(s.final), 'total');
  const ax = document.createElement('div'); ax.className = 'fp-wf-row axis'; ax.setAttribute('aria-hidden', 'true');
  const t = document.createElement('span'); t.className = 'fp-wf-t';
  for (let v = lo; v <= hi; v += (hi - lo > 30 ? 10 : 5)) { const n = document.createElement('small'); n.style.left = x(v) + '%'; n.textContent = v; t.append(n); }
  ax.append(document.createElement('span'), t, document.createElement('span'));
  box.append(ax);
  return box;
};
/* A recipe bar: what a number is made of, each part's width its share. The key sits under each part when there is
   room; on a narrow screen, or when a part is too thin for its name, it wraps as a legend with color swatches */
FS.mix = (parts) => {
  const d = document.createElement('div'); d.className = 'fp-mix' + (Math.min(...parts.map(([, s]) => s)) < 0.12 ? ' flow' : '');
  d.setAttribute('role', 'img'); d.setAttribute('aria-label', parts.map(([l, s]) => l + ' ' + Math.round(s * 100) + '%').join(', '));
  const bar = document.createElement('div'); bar.className = 'fp-mix-bar';
  const key = document.createElement('div'); key.className = 'fp-mix-key'; key.setAttribute('aria-hidden', 'true');
  for (const [label, share, tone, note] of parts) {
    const seg = document.createElement('i'); seg.className = 'fp-mix-' + tone; seg.style.setProperty('--s', share); bar.append(seg);
    const s = document.createElement('span'); s.className = 'fp-mix-' + tone; s.style.setProperty('--s', share);
    const b = document.createElement('b'); b.textContent = Math.round(share * 100) + '%';
    const t = document.createElement('small'); t.textContent = label;
    s.append(b, t);
    if (note) { const n = document.createElement('em'); n.textContent = note; s.append(n); }
    key.append(s);
  }
  d.append(bar, key);
  return d;
};
/* A row of labelled bars on a 0-100% scale with a dashed line at 50% (a coin flip) */
FS.pctBars = (rows) => {
  const box = document.createElement('div'); box.className = 'fp-pct';
  for (const [label, v, note, tone] of rows) {
    // A row with no value is a heading for the bars under it
    if (v == null) { const h = document.createElement('div'); h.className = 'fp-pct-h'; h.textContent = label; box.append(h); continue; }
    const r = document.createElement('div'); r.className = 'fp-pct-row' + (tone ? ' ' + tone : '');
    const l = document.createElement('span'); l.className = 'fp-pct-l'; l.textContent = label;
    if (note) { const n = document.createElement('small'); n.textContent = note; l.append(n); }
    const t = document.createElement('span'); t.className = 'fp-pct-t';
    const i = document.createElement('i'); i.style.width = Math.round(v * 100) + '%'; t.append(i);
    const val = document.createElement('b'); val.textContent = Math.round(v * 100) + '%';
    r.append(l, t, val); box.append(r);
  }
  const ax = document.createElement('div'); ax.className = 'fp-pct-row axis'; ax.setAttribute('aria-hidden', 'true');
  const t = document.createElement('span'); t.className = 'fp-pct-t';
  const c = document.createElement('small'); c.textContent = 'coin flip'; t.append(c);
  ax.append(document.createElement('span'), t, document.createElement('span'));
  box.append(ax);
  return box;
};
/* An SVG drawn in a 0-100 box that stretches to its container; labels sit in HTML on top so text stays readable */
FS.svgEl = (tag, attrs, parent) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [a, v] of Object.entries(attrs || {})) e.setAttribute(a, v);
  if (parent) parent.append(e);
  return e;
};
FS.plot = (cls, label) => {
  const box = document.createElement('div'); box.className = 'fp-plot ' + cls; box.setAttribute('role', 'img'); box.setAttribute('aria-label', label);
  const svg = FS.svgEl('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  box.append(svg);
  const tag = (text, x, y, c) => { const s = document.createElement('small'); s.className = c || ''; s.style.left = x + '%'; s.style.top = y + '%'; s.textContent = text; box.append(s); return s; };
  return { box, svg, tag };
};
/* The predictor's curve: blue's win chance (up) by blue's OVR lead (across), at this match's rating gap. The dot is
   this match. */
FS.predCurve = (el, dR, dK, size) => {
  el.replaceChildren();
  const span = size === 1 ? 20 : 12;
  const P = (g) => FS.predictP(dR, g, size);
  const { box, svg, tag } = FS.plot('fp-curve', 'Blue\'s win chance by OVR lead' + (dK == null ? '' : '. This match: ' + Math.round(P(dK) * 100) + '%'));
  const X = (g) => (g + span) * 50 / span, Y = (p) => 100 - p * 100;
  FS.svgEl('line', { x1: 0, x2: 100, y1: 50, y2: 50, class: 'mid' }, svg);
  FS.svgEl('line', { x1: 50, x2: 50, y1: 0, y2: 100, class: 'mid' }, svg);
  let d = '';
  for (let g = -span; g <= span + 1e-9; g += span / 40) d += (d ? 'L' : 'M') + X(g).toFixed(2) + ' ' + Y(P(g)).toFixed(2);
  FS.svgEl('path', { d, class: 'line' }, svg);
  tag('100%', 0, 0, 'y'); tag('50%', 0, 50, 'y'); tag('0%', 0, 100, 'y');
  tag('Red +' + span, 0, 100, 'x first'); tag('even', 50, 100, 'x'); tag('Blue +' + span, 100, 100, 'x last');
  if (dK != null) {
    const g = Math.max(-span, Math.min(span, dK));
    const dot = document.createElement('i'); dot.className = 'dot'; dot.style.left = X(g) + '%'; dot.style.top = Y(P(g)) + '%'; box.append(dot);
    tag('This match ' + Math.round(P(dK) * 100) + '%', X(g), Y(P(g)), 'val');
  }
  const cap = document.createElement('p'); cap.className = 'fp-cap'; cap.textContent = 'Blue\'s win chance by OVR lead';
  el.append(cap, box);
};
FS.big = (el, k, text, sub, field, player, src) => {
  const d = document.createElement('div'); d.className = 'fs-big';
  const a = document.createElement('span'); a.className = 'k'; a.textContent = k;
  const v = FS.mark('span', text, field, player, 'v', src);
  const s = document.createElement('span'); s.className = 's'; s.textContent = sub;
  d.append(a, v, s); el.append(d);
};
FS.trendBox = (el, p) => {
  const d = document.createElement('div'); d.className = 'fs-big fp-trend';
  const a = document.createElement('span'); a.className = 'k'; a.textContent = 'This week';
  const v = document.createElement('span'); v.className = 'v'; v.append(FS.delta(p.ovrDelta7), FS.spark(p.ovrHist));
  const s = document.createElement('span'); s.className = 's'; s.textContent = FS.trendText(p);
  d.append(a, v, s); el.append(d);
};
/* The driver's in-game FRSim rank, from current rating, using the game's bands (each 100 wide, Einstein III at 1,700+). */
/* Season 1: Wood, Polycarb, Aluminum, Titanium, Champion, Einstein. Season 2: Wood, Polycarb, Copper, Aluminum, Gold,
   Champs, and Einstein only for the top 5 in a mode at 1,800+. */
FS.seasonInfo = () => { const C = window.FP_SEASONS || {}; const sel = (window.FP_SEASON_SEL || {}).id || C.current; const id = sel === 'all' ? C.current : sel; return (C.seasons || []).find((s) => s.id === id) || { ranks: 's1' }; };
FS.RANK_SETS = {
  s1: { bands: [['Wood', '#b07a48'], ['Polycarb', '#7cc6e8'], ['Aluminum', '#9aa3ad'], ['Titanium', '#5b8db8'], ['Champion', '#8b5cf6'], ['Einstein', '#fac800']], tiers: [['Einstein', 1500], ['Champion', 1200], ['Titanium', 900]], low: 'Aluminum or lower' },
  s2: { bands: [['Wood', '#b07a48'], ['Polycarb', '#7cc6e8'], ['Copper', '#c8794a'], ['Aluminum', '#9aa3ad'], ['Gold', '#eab308'], ['Champs', '#8b5cf6']], einstein: 1800, tiers: [['Champs', 1500], ['Gold', 1200], ['Aluminum', 900]], low: 'Copper or lower' },
};
FS.rankSet = () => FS.RANK_SETS[FS.seasonInfo().ranks] || FS.RANK_SETS.s1;
FS.RANKS = FS.rankSet().bands;
FS.rank = (rating, board, seasonId) => {
  if (rating == null) return null;
  const sz = seasonId && ((window.FP_SEASONS || {}).seasons || []).find((s) => s.id === String(seasonId));
  const set = (sz && FS.RANK_SETS[sz.ranks]) || FS.rankSet();
  if (set.einstein && rating >= set.einstein && board && board <= 5) return ['Einstein', '#fac800'];
  const step = Math.max(0, Math.min(17, Math.floor(rating / 100)));
  const [name, color] = set.bands[Math.floor(step / 3)];
  return [name + ' ' + ['I', 'II', 'III'][step % 3], color];
};
FS.conf = (g) => (!g ? 'None' : g >= 150 ? 'High' : g >= 50 ? 'Medium' : 'Low');
FS.LEADERS = [
  ['Longest win streak', 'Most wins in a row, any mode.', (p) => Math.max(p.m1_bestStreak || 0, p.m2_bestStreak || 0, p.m3_bestStreak || 0), (p, v) => v + ' straight'],
  ['Highest peak rating', 'Highest rating ever, any mode.', (p) => Math.max(p.m1_peak || 0, p.m2_peak || 0, p.m3_peak || 0), (p, v) => FS.fmt(v)],
  ['Head-to-head kings', '1v1 win rate against other top drivers, 10+ games.', (p) => ((p.m1_h2hWins || 0) + (p.m1_h2hLosses || 0) >= 10 ? Math.round(1000 * p.m1_h2hWins / (p.m1_h2hWins + p.m1_h2hLosses)) / 10 : null), (p, v) => v + '% · ' + p.m1_h2hWins + '-' + p.m1_h2hLosses],
  ['Biggest margins', 'Biggest average winning margin in 1v1.', (p) => (p.m1_marginGames >= 8 ? p.m1_avgMargin : null), (p, v) => '+' + v + '% of points'],
  ['Hottest right now', '1v1 rating gained over the last 20 games.', (p) => p.m1_trend, (p, v) => (v > 0 ? '+' : '') + v],
  // Only drivers ranked on all three mode boards (rankable, MODE_MIN_GAMES in each), so a mode from a few games doesn't qualify
  ['Best all-rounders', 'Strong in every mode: sorted by their weakest mode OVR.', (p) => (p.m1_rank != null && p.m2_rank != null && p.m3_rank != null ? Math.min(p.m1_skill, p.m2_skill, p.m3_skill) : null), (p, v) => p.m1_skill + ' / ' + p.m2_skill + ' / ' + p.m3_skill],
  ['Most games', 'Ranked games across all modes.', (p) => (p.m1_games || 0) + (p.m2_games || 0) + (p.m3_games || 0), (p, v) => FS.fmt(v) + ' games']
];
FS.HIDE = new Set(['daysInactive', 'inactivityPenalty', 'eventScore', 'overall', 'points', 'finals', 'top4', 'qualWins', 'qualLosses', 'captainTitles', 'firstPickTitles', 'secondPickTitles', 'lowerBracketWins', 'lowerBracketTitles', 'avgOppStrength', 'bestQualRank', 'weight', 'game',
  ...['m1_', 'm2_', 'm3_'].flatMap((k) => [k + 'cRating', k + 'cWin', k + 'cMargin', k + 'cMech', k + 'cForm', k + 'cMvp', k + 'board', k + 'worstVs', k + 'bestVs'])]);
FS.colmark = (tb) => {
  const table = tb.closest('table'); if (!table) return;
  const hidden = [...table.querySelectorAll('thead tr:last-child th')].map((th) => th.classList.contains('x'));
  tb.querySelectorAll('tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (hidden[i]) td.classList.add('x'); }));
};
/* Rank #1, #2 and #3 in gold, silver and bronze, like FRSim's podium */
FS.medal = (e, rank) => { if (rank >= 1 && rank <= 3) e.classList.add('fp-medal', 'r' + rank); return e; };
FS.MODE_NAMES = { '1v1': '1v1 Duel', '2v2': '2v2 Doubles', '3v3': '3v3 Standard' };
/* The profile head, laid out like FRSim's title screen: the driver's name huge on the left, Overall OVR as the big
   number in the corner. Used for your own profile and for any driver you scout. */
FS.hero = (el, p, me) => {
  const l = document.createElement('div'); l.className = 'fp-hero-l';
  const sz = FS.seasonInfo(), sel = (window.FP_SEASON_SEL || {}).id;
  const kick = document.createElement('p'); kick.className = 'fp-kicker';
  kick.textContent = (me === null && p.player === FS.me ? 'You · ' : '') + (sel === 'all' ? 'All seasons' : sz.label || (sz.id ? 'Season ' + sz.id : 'This season')) + (p.region ? ' · ' + p.region : '');
  const nm = document.createElement('h2'); nm.className = 'fp-hero-name'; nm.textContent = p.player;
  const stats = document.createElement('div'); stats.className = 'fp-hero-stats';
  const tr = document.createElement('span'); tr.className = 'fp-trendchip'; tr.title = 'OVR change this week';
  const tt = document.createElement('small'); tt.textContent = p.ovrDelta7 != null ? 'this week' : FS.trendText(p);
  tr.append(FS.delta(p.ovrDelta7), FS.spark(p.ovrHist), tt);
  const rec = document.createElement('span'); rec.className = 'fp-hero-rec';
  rec.append(FS.mark('b', FS.recStr(p.tot_wins, p.tot_losses, p.tot_draws), 'tot_wins', p.player), ' ' + (p.tot_winPct != null ? p.tot_winPct + '% win' : 'no games'));
  const last = document.createElement('span'); last.className = 'fp-hero-last';
  last.append('Last played ', FS.mark('b', p.lastPlayed ? d3.utcFormat('%b %-d')(new Date(p.lastPlayed + 'T00:00:00Z')) : '—', 'lastPlayed', p.player));
  stats.append(tr, rec, last);
  l.append(kick, nm, stats);
  const r = document.createElement('div'); r.className = 'fp-hero-r';
  const big = FS.mark('span', p.overall == null ? '—' : String(p.overall), 'overall', p.player, 'fp-hero-ovr');
  const rk = document.createElement('p'); rk.className = 'fp-hero-rank';
  if (p.overallRank) rk.append('Overall ', FS.medal(FS.mark('b', '#' + p.overallRank, 'overallRank', p.player), p.overallRank), ' of ' + FS.count);
  else rk.append('Overall · ', FS.unrankedText ? FS.unrankedText(p) : FS.shortText(p) || 'not ranked');
  const mixed = p.tourneyScore != null && p.overall !== p.rankedOverall;
  const sub = document.createElement('p'); sub.className = 'fp-hero-sub';
  sub.textContent = (mixed ? 'ranked ' + p.rankedOverall + ' · tournaments ' + p.tourneyScore : 'from ranked games') +
    (me && me.player !== p.player && p.overall != null && me.overall != null ? ' · ' + (p.overall >= me.overall ? '+' : '') + Math.round((p.overall - me.overall) * 10) / 10 + ' vs you' : '');
  big.style.color = FS.tierColor(p.overall);
  r.append(big, rk, sub, FS.avgBar(p.overall, FS.barColor(p, p.overall)));
  el.append(l, r);
};
/* Partners (blue edge, they're on your alliance), matchups (red edge, the other alliance) and robots, side by side */
FS.people3 = (p) => {
  const box = document.createElement('div'); box.className = 'fp-people3';
  for (const [title, cls, items] of [['Partners', 'blue', FS.partners(p.player)], ['Matchups', 'red', FS.rivals(p.player)]]) {
    const c = document.createElement('div'); c.className = 'fp-col ' + cls;
    const h = document.createElement('h3'); h.textContent = title;
    const l = document.createElement('div'); l.className = 'fs-list'; FS.list(l, items);
    c.append(h, l); box.append(c);
  }
  return box;
};
FS.nameBlock = (tagText, name) => {
  const h = document.createElement('div'); h.className = 'fs-head fs-name';
  const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = tagText;
  const nm = document.createElement('h2'); nm.textContent = name;
  h.append(tag, nm); return h;
};

dash.draw('lede', (el) => {
  const P = FS.rows('players');
  el.replaceChildren();
  if (!P.length) { el.textContent = '—'; return; }
  const top = P.find((p) => p.overallRank === 1);
  const me = P.find((p) => p.player === FS.me);
  el.append(FS.mark('b', top.player, 'player', top.player), ' rates best overall at ', FS.mark('span', String(top.overall), 'overall', top.player), '.');
  if (me) {
    const best = FS.MODES.filter(([, k]) => me[k + 'skill'] != null).sort((a, b) => me[b[1] + 'skill'] - me[a[1] + 'skill'])[0];
    if (me.overallRank) el.append(' You are #', FS.mark('span', String(me.overallRank), 'overallRank', me.player), ' of ' + FS.count + ' at ', FS.mark('span', String(me.overall), 'overall', me.player), ', strongest in ' + (best ? best[0] : '—') + '.');
    else el.append(' You are not ranked yet' + (FS.shortText(me) ? ' (' + FS.shortText(me) + ')' : '') + '.');
  }
});

dash.draw('you-top', (el) => {
  const me = FS.rows('players').find((p) => p.player === FS.me);
  el.replaceChildren();
  if (!me) {
    el.classList.toggle('dash-skeleton', dash.data('players').status === 'loading');
    if (dash.data('players').status === 'ok') {
      const msg = document.createElement('p'); msg.className = 'fp-hero-empty';
      msg.textContent = FS.me ? FS.me + ' is not in the top 100 of any mode, so there is no ranked card. Check the Tournaments tab, or scout anyone from the rankings.' : 'Type your FRSim username at the top to see your own card here. You can still browse and scout everyone in Rankings.';
      el.append(msg);
    }
    return;
  }
  el.classList.remove('dash-skeleton');
  FS.hero(el, me, null);
  { const above = FS.rows('players').find((x) => x.overallRank === me.overallRank - 1); if (above) { const w = document.createElement('p'); w.className = 'fp-whyline'; const level = above.overall === me.overall;
      // Equal scores are ordered by the unrounded value, so a tie says so instead of calling them "ahead"
      w.append((level ? 'Level with you: ' : 'Just above you: ') + above.player + ' (' + above.overall + ' overall). '); w.append(FS.whyLink(above.player, level ? 'How do you compare?' : 'Why are they ahead?')); el.querySelector('.fp-hero-l').append(w); } }
});

dash.draw('you-modes', (el) => {
  const me = FS.rows('players').find((p) => p.player === FS.me);
  el.replaceChildren();
  el.style.minHeight = me || dash.data('players').status === 'loading' ? '' : '0';
  // The tabs under the cards only make sense with a driver picked
  const more = document.getElementById('you-more'); if (more) more.hidden = !me;
  if (!me) return;
  for (const [m, k] of FS.MODES) el.append(FS.modeCard(me, m, k, 'var(--ei-gold)', null));
});
dash.draw('you-highlights', (el) => { el.replaceChildren(); FS.quick(el, FS.rows('players').find((p) => p.player === FS.me)); });

dash.draw('you-partners', (el) => { if (dash.data('teammates').status !== 'ok') { el.replaceChildren(); return; } FS.list(el, FS.partners(FS.me)); });
dash.draw('you-rivals', (el) => { if (dash.data('rivals').status !== 'ok') { el.replaceChildren(); return; } FS.list(el, FS.rivals(FS.me)); });
dash.draw('you-robots', (el) => {
  if (dash.data('robots').status !== 'ok') { el.replaceChildren(); return; }
  const me = FS.find && FS.find(FS.me);
  FS.list(el, me ? FS.robotsOf(me).slice(0, 4).map((r) => [r.robot, r.ovr != null ? 'Robot OVR ' + r.ovr : FS.fmt(r.timesPlayed) + ' games']) : []);
});

FS.pick = (name) => {
  FS.sel = name;
  dash.draw('detail');
  for (const id of ['lb-overall', 'lb-1v1', 'lb-2v2', 'lb-3v3']) dash.draw(id);
  const s = document.getElementById('scout');
  if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

FS.rankingColumns = new Map();
FS.setupRankingColumns = () => {
  FS.prep();
  for (const section of document.querySelectorAll('[data-lb]')) {
    const mode = section.dataset.lb;
    const prefix = FS.MODES.find(([name]) => name === mode)?.[1];
    const rank = prefix ? prefix + 'rank' : 'overallRank';
    const columns = [[rank, '#', 'number'], ['player', 'Driver', 'driver']];
    // The overall board shows only what Overall is made of: Ranked and Tournament OVR while tournaments have a share
    // (rankedWeight under 1: 0.70 since model 37; it was 1 in models 26-36), and the three Mode OVRs Ranked is built from.
    // Scoring OVR is on each profile.
    const split = !FS.modern || window.FP_OVR.rankedWeight < 1;
    if (!prefix) columns.push(['overall', 'Overall OVR', 'skill'], ...(split ? [['rankedOverall', 'Ranked OVR', 'ovr'], ['tourneyScore', 'Tournament OVR', 'ovr']] : []),
      ...FS.MODES.map(([name, k]) => [k + 'skill', name, 'ovr']));
    else {
      columns.push([prefix + 'skill', FS.modern ? 'Mode OVR' : 'Archived OVR', 'skill']);
      if (FS.modern) {
        // Exactly what the Mode OVR is built from: active (scoring) and inactive (defense and feeding), each with its
        // weight for that driver, then the result adjustment (and win strength in 2v2 and 3v3: off in model 37, 25% since model 38)
        columns.push([prefix + 'pointsScore', 'Active', 'ovr'], [prefix + 'inactiveScore', 'Inactive', 'ovr'],
          [prefix + 'resultAdjustment', 'Results', 'adjustment'], ...(window.FP_OVR.WIN_WEIGHT[mode] ? [[prefix + 'winOvr', 'Win strength', 'ovr']] : []),
          [prefix + 'ageAdjustment', 'Age', 'adjustment'], [prefix + 'borrowAdjustment', 'Other modes', 'adjustment']);
      }
    }
    FS.rankingColumns.set(mode, columns);
    const header = section.querySelector('thead tr');
    for (const [field, label, kind] of columns) {
      const th = document.createElement('th'); th.scope = 'col'; th.dataset.field = field; th.textContent = label;
      if (kind !== 'driver' && kind !== 'skill') th.className = 'n';
      if (field === rank) th.setAttribute('aria-sort', 'ascending');
      header.append(th);
    }
  }
};

/* Each part's weight in a driver's Mode OVR (inactive is defense alone until feeding has data) */
FS.modeRankingShares = (p, k) => {
  const s = p[k + 'shares'];
  if (!FS.modern || !s) return {};
  // 2v2 and 3v3: win strength takes its share and the actions keep the rest
  const mode = FS.MODES.find(([, x]) => x === k)?.[0];
  const w = p[k + 'winOvr'] == null ? 0 : window.FP_OVR.WIN_WEIGHT?.[mode] || 0;
  return { [k + 'pointsScore']: s.points * (1 - w), [k + 'inactiveScore']: ((s.stops || 0) + (s.feeds || 0)) * (1 - w), ...(w ? { [k + 'winOvr']: w } : {}) };
};
FS.overallRankingShares = (p) => {
  if (!FS.modern) return {};
  const { tournamentShare, rankedModeWeights } = window.FP_OVR;
  // Every mode keeps its weight: one not played counts 30% of the way from 75 to the driver's other modes (one from few games
  // partly so, MODE_PULL; the shares shown stay the mode weights). Tournaments take tournamentShare (30% at most since
  // model 37, less with few tournament games).
  const t = p.tourneyScore == null ? 0 : tournamentShare(p.tourneyGames);
  return { rankedOverall: 1 - t, tourneyScore: t,
    ...Object.fromEntries(FS.MODES.map(([mode, k]) => [k + 'skill', rankedModeWeights[mode]])) };
};

FS.lb = (tb, mode, draw) => {
  const D = dash.data('players');
  tb.replaceChildren();
  if (D.status !== 'ok') return;
  const columns = FS.rankingColumns.get(mode);
  const k = FS.MODES.find(([name]) => name === mode)?.[1];
  const rankKey = columns[0][0];
  const q = (FS.q || '').toLowerCase();
  const rating = (p) => k ? p[k + 'rating'] : Math.max(p.m1_rating || 0, p.m2_rating || 0, p.m3_rating || 0) || null;
  const games = (p) => k ? p[k + 'games'] || 0 : (p.m1_games || 0) + (p.m2_games || 0) + (p.m3_games || 0);
  // Drivers under 100 ranked games aren't ranked, so they're left out unless searched for by name
  // Mode boards also need MODE_MIN_GAMES games in that mode, the overall board OVERALL_MIN_GAMES scored games (no rank without them)
  const filtered = D.data.filter((p) => ((p.rankable && (k ? p[k + 'rank'] != null : p.overallRank != null || p.overall == null)) || (q && p.player.toLowerCase().includes(q)))
    && (!q || [p.player, p.m1_bestRobot, p.m2_bestRobot, p.m3_bestRobot, p.bestPartner].some((v) => v && String(v).toLowerCase().includes(q)))
    && (!FS.region || p.region === FS.region) && (!FS.tier || FS.tierOf(rating(p)) === FS.tier) && games(p) >= (FS.ming || 0));
  const rows = FS.sorted(filtered, draw, rankKey, 'asc');
  const me = FS.me ? D.data.find((p) => p.player === FS.me) : null;
  for (const p of rows) {
    const tr = document.createElement('tr'); tr.dataset.key = encodeURIComponent(p.player);
    tr.classList.toggle('me', p.player === FS.me);
    tr.classList.toggle('sel', p.player === FS.sel);
    tr.classList.toggle('dim', p[rankKey] == null);
    const overallShares = k ? FS.modeRankingShares(p, k) : FS.overallRankingShares(p);
    for (const [field, , kind] of columns) {
      const cell = document.createElement('td');
      const value = p[field];
      if (kind === 'driver') {
        cell.textContent = value; cell.title = value;
        if (!k && me?.overallRank && p.overallRank && p.overallRank < me.overallRank) cell.append(' ', FS.whyLink(p.player));
      } else if (kind === 'skill') {
        const bar = document.createElement('span'); bar.className = 'fs-sk';
        bar.append(FS.heat(value, true), FS.avgBar(value, FS.barColor(p, value)));
        cell.append(bar);
      } else {
        cell.className = 'n';
        if (kind === 'number' && field === rankKey) FS.medal(cell, value);
        if (kind === 'ovr') cell.append(FS.heat(value, true));
        else cell.textContent = value == null ? '—' : kind === 'rating' ? FS.fmt(value) : kind === 'adjustment' && value > 0 ? '+' + value : value;
        const share = p[field + 'Share'] ?? overallShares[field];
        // On the overall board a mode with no score still counts in Ranked OVR: 30% of the way from 75 to the driver's
        // average in their other modes (MISSING_KEEP)
        const asAverage = value == null && !k && FS.modern && /^m[123]_skill$/.test(field) && p.rankedOverall != null;
        const counted = asAverage ? (window.FP_OVR.modeCounts(p) || []).find((c) => c.k === field.slice(0, 3))?.counted : null;
        const as = counted == null ? '75' : String(Math.round(counted * 10) / 10);
        // The weight is the same for every driver, so it sits in the tooltip; a mode with no score shows what it counts as
        if ((value != null || asAverage) && share > 0) {
          const pct = Math.round(share * 1000) / 10 + '%';
          cell.title = asAverage ? pct + ' weight. No score in this mode, so it counts as ' + as + ': 30% of the way from 75 to their average in the other modes.' : pct + ' weight';
          if (asAverage) { const weight = document.createElement('small'); weight.className = 'fs-ranking-weight'; weight.textContent = 'counts as ' + as; cell.append(weight); }
        }
      }
      tr.append(cell);
    }
    tr.addEventListener('click', () => FS.pick(p.player));
    tb.append(tr);
  }
};
dash.draw('lb-note', (el) => {
  const P = FS.rows('players');
  const out = P.filter((p) => !p.rankable).length;
  // One short line: who is on the boards (How it works has the other game counts), and that a search finds everyone else
  el.textContent = P.length ? 'Drivers with ' + FS.MIN_GAMES + '+ ranked games.' + (out ? ' Search finds the ' + out + ' others.' : '') : '';
});
dash.draw('lb-overall', (tb) => FS.lb(tb, 'overall', 'lb-overall'));
dash.draw('lb-1v1', (tb) => FS.lb(tb, '1v1', 'lb-1v1'));
dash.draw('lb-2v2', (tb) => FS.lb(tb, '2v2', 'lb-2v2'));
dash.draw('lb-3v3', (tb) => FS.lb(tb, '3v3', 'lb-3v3'));

dash.draw('detail', (el) => {
  const P = FS.rows('players');
  el.replaceChildren();
  const p = P.find((x) => x.player === FS.sel) || P.find((x) => x.overallRank === 1);
  if (!p) { el.classList.toggle('dash-skeleton', dash.data('players').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  const me = P.find((x) => x.player === FS.me);
  const head = document.createElement('div'); head.className = 'fp-hero';
  FS.hero(head, p, me || undefined);
  if (me && p.player !== me.player && p.overallRank && me.overallRank && p.overallRank < me.overallRank) { const w = document.createElement('p'); w.className = 'fp-whyline'; w.append(FS.whyLink(p.player, 'Why is ' + p.player + ' ahead of you?')); head.querySelector('.fp-hero-l').append(w); }
  const modes = document.createElement('div'); modes.className = 'fs-modes';
  for (const [m, k] of FS.MODES) modes.append(FS.modeCard(p, m, k, FS.color(p), me));
  const robotsWrap = document.createElement('div'); robotsWrap.className = 'fs-head';
  const rh = document.createElement('p'); rh.className = 'fs-muted'; rh.textContent = 'Best first, the same order as the Robots page.';
  const wrap = document.createElement('div'); wrap.className = 'fs-wrap';
  const tbl = document.createElement('table'); tbl.className = 'fs-mini';
  const thead = document.createElement('tr');
  for (const [txt, n] of [['Robot'], ['Robot OVR', 1], ['1v1', 1], ['2v2', 1], ['3v3', 1], ['1v1 record', 1], ['2v2 record', 1], ['3v3 record', 1], ['Personal best', 1], ['Picked', 1]]) { const th = document.createElement('th'); th.textContent = txt; if (n) th.className = 'n'; thead.append(th); }
  const th0 = document.createElement('thead'); th0.append(thead);
  const tb = document.createElement('tbody');
  // Same order and score as the Robots page, so the first robot here is the driver's best robot everywhere
  for (const r of FS.robotsOf(p)) {
    const tr = document.createElement('tr');
    const cell = (v, n) => { const c = document.createElement('td'); c.textContent = v == null ? '—' : v; if (n) c.className = 'n'; tr.append(c); };
    cell(r.robot); cell(r.ovr, 1); cell(r.ovr1, 1); cell(r.ovr2, 1); cell(r.ovr3, 1);
    cell(FS.rec(r.w1v1, r.l1v1), 1); cell(FS.rec(r.w2v2, r.l2v2), 1); cell(FS.rec(r.w3v3, r.l3v3), 1);
    cell(r.personalBest ? FS.fmt(r.personalBest) + (r.pbVsField ? ' (' + r.pbVsField + '% of field)' : '') : null, 1); cell(r.timesPlayed + 'x', 1);
    tb.append(tr);
  }
  tbl.append(th0, tb); wrap.append(tbl); robotsWrap.append(rh, wrap);
  // Highlights, then partners and matchups side by side, then every robot they drive
  const hl = document.createElement('div'); FS.quick(hl, p);
  const rt = document.createElement('h3'); rt.className = 'fp-subhead'; rt.textContent = 'Robots';
  robotsWrap.prepend(rt);
  el.append(head, modes, hl, FS.people3(p), robotsWrap);
});

dash.draw('leaders', (el) => {
  const P = FS.rows('players');
  el.replaceChildren();
  if (!P.length) { el.classList.toggle('dash-skeleton', dash.data('players').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  const card = (title, desc, items, id) => {
    const c = document.createElement('div'); c.className = 'fs-award'; c.id = 'lead-' + id;
    const h = document.createElement('h3'); h.textContent = title;
    const p = document.createElement('p'); p.textContent = desc;
    const l = document.createElement('div'); l.className = 'fs-list';
    c.append(h, p, l); el.append(c); FS.moreList(l, items, 3, 'Show top ' + items.length);
  };
  FS.LEADERS.forEach(([title, desc, get, fmt], i) => {
    const top = P.map((p) => [p, get(p)]).filter(([, v]) => v != null && v !== 0).sort((a, b) => b[1] - a[1]).slice(0, 10);
    card(title, desc, top.map(([p, v], j) => [(j + 1) + '. ' + p.player + (p.player === FS.me ? ' (you)' : ''), fmt(p, v)]), i);
  });
  const moved = P.filter((p) => p.ovrDelta7 != null && p.ovrDelta7 !== 0);
  const up = moved.filter((p) => p.ovrDelta7 > 0).sort((a, b) => b.ovrDelta7 - a.ovrDelta7).slice(0, 10);
  const down = moved.filter((p) => p.ovrDelta7 < 0).sort((a, b) => a.ovrDelta7 - b.ovrDelta7).slice(0, 10);
  const fmtMove = (list) => list.map((p, j) => [(j + 1) + '. ' + p.player + (p.player === FS.me ? ' (you)' : ''), (p.ovrDelta7 > 0 ? '+' : '') + p.ovrDelta7 + ' · now ' + p.overall]);
  // Movers need a week of daily updates; until then the cards stay off instead of showing an empty box
  if (up.length) card('Biggest risers', 'Most OVR gained in the last 7 days.', fmtMove(up), 'risers');
  if (down.length) card('Biggest fallers', 'Most OVR lost in the last 7 days.', fmtMove(down), 'fallers');
  const duos = FS.rows('teammates').filter((m) => m.games >= 30).sort((a, b) => b.winPct - a.winPct || b.games - a.games);
  const seen = new Set(); const best = [];
  for (const m of duos) { const key = [m.player, m.teammate].sort().join('|'); if (seen.has(key)) continue; seen.add(key); best.push(m); if (best.length === 10) break; }
  card('Best duos', 'Best win rate together, 30+ games.', best.map((m, j) => [(j + 1) + '. ' + m.player + ' + ' + m.teammate, m.wins + '-' + m.losses + ' · ' + m.winPct + '%']), 'duos');
});

/* Accuracy check, recalculated on every update: ranked skill against the last 3 official tournaments (which it never sees). */
FS.accuracy = () => {
  const P = {}; for (const p of FS.rows('players')) P[p.player] = p;
  const sk = (p) => (p ? p.raw_rankedOverall ?? p.rankedOverall : null);
  const rt = (p) => (p ? p.m3_rating : null);
  const pairs = (f) => { const by = {}; let c = 0, n = 0;
    for (const q of FS.rows('eventQuals')) { const p = P[q.player], g = q.wins + q.losses + q.ties; if (!p || g < 4 || f(p) == null) continue; (by[q.eventId] = by[q.eventId] || []).push([f(p), (q.wins + 0.5 * q.ties) / g]); }
    for (const L of Object.values(by)) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const dy = L[i][1] - L[j][1], dv = L[i][0] - L[j][0]; if (!dy || !dv) continue; n++; if (Math.sign(dy) === Math.sign(dv)) c++; }
    return n ? [c / n, n] : null; };
  let pc = 0, pn = 0;
  for (const m of FS.rows('eventPlayoffs')) {
    const side = (s) => s.split(': ').slice(1).join(': ').split(', ').map((n) => sk(P[n])).filter((v) => v != null);
    const a = side(m.sideA), b = side(m.sideB); if (a.length < 2 || b.length < 2) continue;
    const d = a.reduce((s, x) => s + x, 0) / a.length - b.reduce((s, x) => s + x, 0) / b.length; if (!d) continue;
    pn++; if ((d > 0) === (m.winner === m.sideA.split(':')[0])) pc++;
  }
  return { ovr: pairs(sk), rating: pairs(rt), po: pn ? [pc / pn, pn] : null };
};
/* Prediction check: after every update, the games played since the previous update are checked against the OVRs the
   site showed at that update. Results come from build/cloud/predict.mjs (window.FP_PRED). */
dash.draw('datadate', (el) => { const m = FS.meta(); el.textContent = m && m.fullAt ? ', updated ' + new Date(m.fullAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''; });
/* ===== How it works, drawn: each idea is a picture with a short title instead of a paragraph ===== */
// The scale: every ranked driver as a dot, stacked by OVR, over bands in the colors of the OVR badges
dash.draw('ovrscale', (el) => {
  el.replaceChildren();
  const P = FS.rows('players').filter((p) => p.overallRank != null && p.overall != null);
  if (!P.length) return;
  const x = (v) => (Math.max(40, Math.min(99, v)) - 40) * 100 / 59;
  const bins = new Map();
  for (const p of P) { const b = Math.round(p.overall); bins.set(b, [...(bins.get(b) || []), p]); }
  const box = document.createElement('div'); box.className = 'fp-strip';
  box.style.setProperty('--rows', Math.max(...[...bins.values()].map((l) => l.length)));
  const vals = P.map((p) => p.overall);
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', P.length + ' ranked drivers, Overall OVR from ' + Math.min(...vals) + ' to ' + Math.max(...vals) + '. 75 is average.');
  const bands = document.createElement('div'); bands.className = 'fp-strip-bands';
  for (const [a, b, h] of [[40, 75, 'h1'], [75, 80, 'h2'], [80, 85, 'h3'], [85, 90, 'h4'], [90, 95, 'h5'], [95, 99, 'h6']]) {
    const s = document.createElement('span'); s.className = 'fp-heat ' + h; s.style.left = x(a) + '%'; s.style.width = (x(b) - x(a)) + '%'; bands.append(s);
  }
  const avg = document.createElement('b'); avg.className = 'fp-strip-avg'; avg.style.left = x(75) + '%';
  const avgTag = document.createElement('small'); avgTag.textContent = 'average'; avg.append(avgTag);
  box.append(bands, avg);
  for (const [b, list] of bins) {
    list.sort((a, c) => (a.player === FS.me) - (c.player === FS.me)).forEach((p, i) => {
      const d = document.createElement('i'); d.style.left = x(b) + '%'; d.style.setProperty('--i', i); d.title = p.player + ' · ' + p.overall; d.style.background = FS.tierColor(p.overall);
      if (p.player === FS.me) {
        d.className = 'me';
        const t = document.createElement('small'); t.className = 'fp-strip-me'; t.textContent = 'You'; t.style.left = x(b) + '%'; t.style.setProperty('--i', i + 1); box.append(t);
      }
      box.append(d);
    });
  }
  const ticks = document.createElement('div'); ticks.className = 'fp-strip-ticks';
  for (const v of [40, 75, 80, 85, 90, 95, 99]) { const t = document.createElement('small'); t.style.left = x(v) + '%'; t.textContent = v; ticks.append(t); }
  box.append(ticks);
  el.append(box);
});
// What a mode OVR is made of: the shares, as recipe bars (60/40 is the owner's spec). Team modes mix in win strength (25%
// since model 38); with it off every mode has the same recipe, so one row shows it.
dash.draw('howmix', (el) => {
  el.replaceChildren();
  const O = window.FP_OVR, ws = O.WIN_WEIGHT['2v2'] || 0, inNote = O.inactiveSplit('1v1').feeds ? 'defense + feeding' : 'defense';
  const one = [['Active', 0.6, 'a', 'scoring'], ['Inactive', 0.4, 'b', inNote]];
  const sub = el.closest('.fp-how-row')?.querySelector('h3 small');
  if (sub) sub.textContent = ws ? '2v2 and 3v3 also count who wins.' : 'The same in 1v1, 2v2 and 3v3.';
  if (!ws) { el.append(FS.mix(one)); return; }
  for (const [label, parts] of [['1v1', one],
    ['2v2, 3v3', [['Active', 0.6 * (1 - ws), 'a', 'scoring'], ['Inactive', 0.4 * (1 - ws), 'b', inNote], ['Win strength', ws, 'c', 'who wins']]]]) {
    const r = document.createElement('div'); r.className = 'fp-mixrow';
    const l = document.createElement('span'); l.className = 'fp-mixrow-l'; l.textContent = label;
    r.append(l, FS.mix(parts)); el.append(r);
  }
});
// Who you play: a game moves OVR by how far the result is from what both sides' strength expected
dash.draw('howresults', (el) => {
  el.replaceChildren();
  const box = document.createElement('div'); box.className = 'fp-div'; box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'A win as the underdog adds the most. A loss as the favorite costs the most.');
  for (const [label, v] of [['Win as underdog', 0.75], ['Win as favorite', 0.25], ['Loss as underdog', -0.25], ['Loss as favorite', -0.75]]) {
    const r = document.createElement('div'); r.className = 'fp-div-row ' + (v > 0 ? 'up' : 'down');
    const l = document.createElement('span'); l.textContent = label;
    const t = document.createElement('span'); t.className = 'fp-div-t';
    const i = document.createElement('i'); i.style.width = Math.abs(v) / 0.75 * 48 + '%'; t.append(i);
    r.append(l, t); box.append(r);
  }
  const ax = document.createElement('div'); ax.className = 'fp-div-row axis'; ax.setAttribute('aria-hidden', 'true');
  const t = document.createElement('span'); t.className = 'fp-div-t';
  const lo = document.createElement('small'); lo.className = 'lo'; lo.textContent = 'OVR down';
  const hi = document.createElement('small'); hi.className = 'hi'; hi.textContent = 'OVR up';
  t.append(lo, hi); ax.append(document.createElement('span'), t); box.append(ax);
  el.append(box);
});
// Step by step: a real driver's 2v2 OVR as a waterfall (you, when you're ranked; otherwise the #1 driver)
dash.draw('howexample', (el) => {
  el.replaceChildren();
  const P = FS.rows('players');
  const me = P.find((p) => p.player === FS.me && p.overallRank != null);
  const top = P.filter((p) => p.overallRank != null).sort((a, b) => a.overallRank - b.overallRank)[0];
  const p = [me, top].find((d) => d && FS.buildSteps(d, 'm2_', '2v2'));
  if (!p) return;
  const cap = document.createElement('p'); cap.className = 'fp-cap';
  cap.textContent = (p === me ? 'Your' : p.player + '\'s') + ' 2v2 OVR';
  el.append(cap, FS.waterfall(p, 'm2_', '2v2', FS.color(p)));
});
// Overall: Ranked OVR and Tournament OVR (model 37: 70/30), and Ranked OVR is the three modes, equal
dash.draw('howoverall', (el) => {
  el.replaceChildren();
  const rw = window.FP_OVR.rankedWeight;
  const rows = [['Ranked', [['1v1', 1 / 3, 'm1'], ['2v2', 1 / 3, 'm2'], ['3v3', 1 / 3, 'm3']]]];
  if (rw < 1) rows.unshift(['Overall', [['Ranked', rw, 'a', 'the three modes'], ['Tournaments', 1 - rw, 'g', 'less with few games']]]);
  for (const [label, parts] of rows) {
    const r = document.createElement('div'); r.className = 'fp-mixrow';
    const l = document.createElement('span'); l.className = 'fp-mixrow-l'; l.textContent = label;
    r.append(l, FS.mix(parts)); el.append(r);
  }
});
// Newer games count more: a game's weight halves every RANKED_HALF_LIFE days; the windows are the last N games
dash.draw('howdecay', (el) => {
  el.replaceChildren();
  const H = window.FP_OVR.RANKED_HALF_LIFE, D = H * 3;
  const ago = (d) => d % 7 === 0 ? (d / 7) + ' weeks ago' : d + ' days ago';
  const { box, svg, tag } = FS.plot('fp-decay', 'A game counts half after ' + ago(H) + ' and a quarter after ' + ago(2 * H) + '.');
  const X = (d) => d * 100 / D, Y = (w) => 100 - w * 92;
  let line = '';
  for (let d = 0; d <= D + 1e-9; d += D / 60) line += (line ? 'L' : 'M') + X(d).toFixed(2) + ' ' + Y(Math.pow(0.5, d / H)).toFixed(2);
  FS.svgEl('path', { d: line + 'L100 100L0 100Z', class: 'area' }, svg);
  FS.svgEl('path', { d: line, class: 'line' }, svg);
  for (const [d, w] of [[0, 1], [H, 0.5], [2 * H, 0.25]]) {
    if (d) FS.svgEl('line', { x1: X(d), x2: X(d), y1: Y(w), y2: 100, class: 'grid' }, svg);
    const dot = document.createElement('i'); dot.className = 'dot'; dot.style.left = X(d) + '%'; dot.style.top = Y(w) + '%'; box.append(dot);
    tag(Math.round(w * 100) + '%', X(d), Y(w), 'val' + (d ? '' : ' first'));
    tag(d ? ago(d) : 'today', X(d), 100, 'x' + (d ? '' : ' first'));
  }
  const W = window.FP_OVR.RANKED_WINDOW;
  const chips = document.createElement('div'); chips.className = 'fp-chips';
  const lead = document.createElement('span'); lead.textContent = 'Counts your last'; chips.append(lead);
  for (const [n, m] of [[W['1v1'], 'in 1v1'], [W['2v2'], 'in 2v2 and 3v3']]) { const c = document.createElement('span'); c.className = 'fp-chip-n'; const b = document.createElement('b'); b.textContent = n; c.append(b, ' games ' + m); chips.append(c); }
  el.append(box, chips);
});
// To get a rank: the three game counts
dash.draw('howgates', (el) => {
  el.replaceChildren();
  const box = document.createElement('div'); box.className = 'fp-gates';
  for (const [n, text] of [[FS.MIN_GAMES, 'ranked games, to be ranked at all'], [window.FP_OVR.OVERALL_MIN_GAMES, 'of them in OVR, for the Overall board'], [window.FP_OVR.MODE_MIN_GAMES, 'in a mode, for that mode\'s board']]) {
    const g = document.createElement('div'); g.className = 'fp-gate';
    const b = document.createElement('b'); b.textContent = n + '+';
    const s = document.createElement('span'); s.textContent = text;
    g.append(b, s); box.append(g);
  }
  el.append(box);
});
// Does it pick winners? The higher OVR against FRSim's rating and a coin flip, in ranked games and tournaments
dash.draw('howcheck', (el) => {
  el.replaceChildren();
  FS.prep();
  const rows = [];
  const P = window.FP_PRED;
  const G = FS.modern && P?.version !== window.FP_OVR.VERSION ? [] : (P?.games || []);
  const share = (L, f) => { const v = L.filter((g) => g[f] != null); return v.length ? v.reduce((s, g) => s + g[f], 0) / v.length : null; };
  if (G.length >= 20) {
    rows.push(['Ranked games won (' + FS.fmt(G.length) + ' since ' + new Date(P.since || G[0].at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ')']);
    rows.push(['Higher OVR', share(G, 'ok')]);
    if (share(G, 'okR') != null) rows.push(['Higher rating', share(G, 'okR'), null, 'dim']);
  }
  const a = FS.accuracy();
  if (a.ovr) {
    rows.push(['Better tournament record (' + FS.fmt(a.ovr[1]) + ' pairs)']);
    rows.push(['Higher OVR', a.ovr[0]]);
    if (a.rating) rows.push(['Higher 3v3 rating', a.rating[0], null, 'dim']);
  }
  if (a.po) rows.push(['Playoff matches won (' + a.po[1] + ')'], ['Higher OVR', a.po[0]]);
  if (rows.length) el.append(FS.pctBars(rows));
  const note = document.createElement('p'); note.className = 'fp-cap';
  // The tournament rows use Ranked OVR, which never sees tournament games (Overall does since model 37)
  note.textContent = 'Tournament rows use Ranked OVR, which never sees tournament games.' + (G.length >= 20 ? '' : ' Ranked results show here after enough new games.');
  el.append(note);
});

/* ===== Stat explanations: one plain-words entry per stat. Used by the click-to-explain popups and by "How it works". =====
   [section, name, explanation, other labels the same stat appears under] */
FS.HELP_LIST = [
  ['Overall', 'Overall OVR', 'Ranked OVR 70%, Tournament OVR 30%. With few tournament games, tournaments count less. No tournaments: Overall is your Ranked OVR.', ['Overall', 'Overall OVR', 'Average skill']],
  ['Overall', 'Overall rank', 'Your place among ranked drivers. You need 100+ ranked games to get a rank.', ['#']],
  ['Overall', 'Ranked', 'Your three mode OVRs mixed equally. A mode with few games counts closer to average: 10 games count half. 70% of Overall.', ['Ranked OVR', 'Ranked skill']],
  ['Overall', 'Scoring OVR', 'Your scoring (Active) across the three modes, mixed equally.', ['Scoring overall']],
  ['Overall', 'Tournaments', 'OVR from official tournament games, worked out the same way as ranked. Newer tournaments count more. 30% of Overall, less with few tournament games.', ['Tournament OVR', 'Event score']],
  ['Overall', '1v1 / 2v2 / 3v3', 'Your OVR in that mode, from your last 100 games in 1v1 or your last 200 in 2v2 and 3v3.', ['1v1', '2v2', '3v3', '1v1 OVR', '2v2 OVR', '3v3 OVR', 'Skill', 'Mode OVR', 'Average Mode OVR']],
  ['Overall', 'This week', 'How much your Overall OVR moved in the last 7 days.', ['7 days', 'Change in 7 days']],
  ['Overall', 'Last played', 'The date of your last ranked game.', ['Days since played']],

  ['Mode stats', 'Rating', 'Your FRSim ranked rating. It\'s shown for reference and isn\'t part of OVR.', ['Rating score', 'Average rating', 'FRSim rating']],
  ['Mode stats', 'Active', 'Scoring: the points you add, with your robot\'s help and the defense you faced taken out. 60% of the mode OVR.', ['Active contribution']],
  ['Mode stats', 'Inactive', 'Defense: the points you stop. 40% of the mode OVR. Blocks don\'t count. In 1v1, the part above 95 counts double.', ['Inactive contribution']],
  ['Mode stats', 'Defense', 'Points you stop: how far below their usual your opponents score against you. Blocks don\'t count. All of Inactive.', ['Defense OVR']],
  ['Mode stats', 'Feeding', 'Fuel you pass per game, with your robot\'s help taken out. Shown, but it doesn\'t count yet: FRSim has only tracked passing since Dec 1.', []],
  ['Mode stats', 'Average driver', 'Every mode OVR starts at 75, the average driver. Each step moves it up or down.', []],
  ['Mode stats', 'Capped', 'OVR stays between 40 and 99, so a little was cut off here.', []],
  ['Mode stats', 'Results', 'OVR gained or lost for winning more or less than expected, up to 10 either way. Beating a stronger side earns more. Easy wins and a few games count little.', ['Result adjustment']],
  ['Mode stats', 'Win strength', '2v2 and 3v3 only. Who wins, adjusted for teammates and opponents. 75 is average. Winning with a strong teammate counts less. 25% of the mode OVR.', []],
  ['Mode stats', 'Age', 'OVR lost when your games in this mode are older than usual, or gained when they\'re newer: 0.5 a day, up to 30 days. Players keep improving, so old games say less.', []],
  ['Mode stats', 'Other modes', 'OVR added or taken off to move this mode part way toward your level in the modes you play: 40% in 1v1, 60% in 2v2 and 3v3. Good drivers are good in every mode. Overall doesn\'t use this.', []],
  ['Mode stats', 'This mode alone', 'This mode\'s OVR before your other modes are mixed in.', ['Own mode OVR']],
  ['Mode stats', 'Confidence', 'How sure the numbers are, from how many games you\'ve played: Low under 50, Medium 50-149, High 150+.', []],
  ['Mode stats', 'Points / game', 'Your average points per ranked game in this mode. Newer games count more. In 2v2 and 3v3 it\'s your own points, not your alliance\'s.', []],
  ['Mode stats', 'Average driver, same robot', 'What an average driver scores per game with the robots you used.', ['Robot baseline / game']],
  ['Mode stats', 'Scoring, robot taken out', 'Your points per game with your robot\'s help and the defense you faced taken out.', ['Robot-adjusted scoring']],
  ['Mode stats', 'Points stopped / game', 'How far below their usual your opponents score against you. Their usual already counts their robot. Below 0 means they score more than usual.', ['Points prevented / game']],
  ['Mode stats', 'Fuel fed / game', 'Fuel you passed per ranked game, from FRSim\'s match feed (since Dec 1). The number in brackets takes out your robot\'s help. Not part of OVR yet.', []],
  ['Mode stats', 'Seasons', 'How much of this mode\'s OVR comes from each season.', []],
  ['Mode stats', 'Starting OVR', 'Your actions mixed together, before results are added.', []],
  ['Mode stats', 'Scoring', 'All scored games are fitted together. In 2v2 and 3v3, FRSim\'s match feed gives each driver\'s own points, so no one gets credit for a partner\'s points.', []],
  ['Mode stats', 'Win %', 'Share of ranked games won. A draw counts as half.', ['Win % score', 'W', 'L', 'Record']],
  ['Mode stats', 'Best rating', 'Your highest current rating in any mode.', []],
  ['Mode stats', 'Peak rating', 'The highest rating you\'ve ever reached in that mode.', []],
  ['Mode stats', 'Rating trend', 'How much your FRSim rating moved over your last 20 games in that mode.', ['Form', 'Trend']],
  ['Mode stats', 'FRSim top 100', 'Your place on FRSim\'s own top-100 board for that mode.', ['Top-100 board', 'Board #']],
  ['Mode stats', 'Head-to-head', 'Wins and losses against other top drivers.', ['H2H', 'Head-to-head score', 'Head-to-head strength']],
  ['Mode stats', 'Win margin', 'How much you win or lose by on average, as a share of the points.', ['Margin']],
  ['Mode stats', 'Best win streak', 'Your longest run of wins in a row.', []],
  ['Mode stats', 'MVP rate', 'How often FRSim named you MVP.', ['MVP']],
  ['Mode stats', 'Games sampled', 'Ranked games with both lineups known.', []],
  ['Mode stats', 'Replay fuel / game', 'Your alliance\'s average score per driver.', []],
  ['Mode stats', 'Alliance points / driver', 'Your alliance\'s average score divided by its drivers.', []],
  ['Mode stats', 'Team-adjusted', 'An older score part (earlier seasons) based on teammate and opponent strength.', []],
  ['Mode stats', 'Carried check', 'An older team-mode adjustment (earlier seasons).', []],

  ['People and robots', 'Best robot', 'The robot you\'re best with compared with others who drive it (see Robots). Needs 10+ games with it.', ['Best 1v1 robot', 'Robot', 'Personal best', 'Picked']],
  ['People and robots', 'Best partner', 'The teammate you win the most with.', ['Best with', 'Best partners', 'As teammates']],
  ['People and robots', 'Best against', 'The top driver you have the best record against.', ['Matchups', 'Best win']],
  ['People and robots', 'Worst against', 'The top driver you have the worst record against.', []],
  ['People and robots', 'vs you', 'This driver\'s OVR minus yours.', []],
  ['People and robots', 'Head-to-head record', 'Wins and losses against other top drivers in recent ranked games.', []],

  ['Tournaments', 'Tournament power', 'Tournament OVR. Older seasons used a different formula.', []],
  ['Tournaments', 'Points', 'Tournament points. Wins earn points, more against stronger alliances and in stronger events. A top-4 finish adds a bonus. The captain gets the biggest share, then the 1st pick, then the 2nd.', []],
  ['Tournaments', 'Events', 'How many of the last 3 official tournaments you played.', []],
  ['Tournaments', 'Titles', 'Tournaments won. Finals: lost in the final. Top 4: finished in the top 4. Role titles: won as captain, 1st pick or 2nd pick.', ['Finals', 'Top 4', 'Captain titles', '1st pick titles', '2nd pick titles']],
  ['Tournaments', 'Roles', 'How often you were captain, 1st pick or 2nd pick.', ['As captain', 'As 1st pick', 'As 2nd pick']],
  ['Tournaments', 'Qualifications', 'Qualification wins and losses. Partners and opponents are random.', ['Qual W', 'Qual L', 'W-L-T', 'Best qual rank', 'Rank', 'Avg RP', 'Avg score']],
  ['Tournaments', 'Playoffs', 'Playoff wins and losses.', ['Playoff W', 'Playoff L', 'Playoff record']],
  ['Tournaments', 'Own points / game', 'Your own points per qualification game, from the official standings.', []],
  ['Tournaments', 'SOS', 'Strength of schedule: the average rating of your opponents. Higher means tougher.', ['Qual SOS', 'Playoff SOS', 'Avg opponent', 'Opponents']],
  ['Tournaments', 'Partners', 'The average rating of your qualification partners. Higher means more help.', []],
  ['Tournaments', 'Difficulty', 'How much stronger your opponents were than your partners. A big plus means a tough draw.', []],
  ['Tournaments', 'Event rating', 'The rating used for a driver at an event: their rating in that mode, moved toward another mode if they rarely play it.', []],
  ['Tournaments', 'Comebacks', 'Playoff series won after losing the first game.', []],
  ['Tournaments', 'Clutch / upset wins', 'Clutch: won by under 3% of the points. Upset: beat a clearly stronger alliance.', ['Clutch W', 'Upset W']],
  ['Tournaments', 'Lower bracket', 'Wins and titles from the lower bracket, after losing once.', ['Lower bracket W', 'Lower bracket titles', 'From lower bracket']],
  ['Tournaments', 'Field strength', 'How strong an event was: the average rating of its best 8 teams.', ['Value']],

  ['Records', 'Total record', 'All your ranked games in 1v1, 2v2 and 3v3 added up: wins-losses, then draws if any.', ['Total games', '1v1 record', '2v2 record', '3v3 record']],
  ['Records', 'Total win %', 'Wins divided by games across all three modes. A draw counts as half.', ['1v1 win %', '2v2 win %', '3v3 win %']],

  ['Robots', 'Robot OVR', 'How good a driver is with one robot, on the same scale for every robot. It mixes their OVR (35%), their best score with it against others on it (30%), how much they play it (25%) and recent wins with it (10%). Needs 10+ games.', ['Best driver', 'Best driver with this robot']],
  ['Robots', 'Driver OVR', 'The driver\'s own OVR, so great drivers rank above lucky ones.', []],
  ['Robots', 'Games with it', 'Games played with this robot (all game types).', ['Drivers']],
  ['Robots', 'Recent record', 'Ranked wins and losses with this robot in the last 30 ranked games, all FRSim keeps. It counts very little.', ['Recent win %', 'Ranked record', 'Ranked win %']],
  ['Robots', 'Best score', 'The driver\'s highest score with this robot.', []],
  ['Robots', 'Score vs field', 'That best score compared with top drivers on the same robot. 100% is typical.', []],

  ['Tools', '1v1 win chance', 'Who would likely win a 1v1. 1v1 OVR counts 90% and FRSim rating 10%.', []],
  ['Tools', 'Alliance OVR', 'The average OVR of the three drivers, adjusted a little for how well each pair has done together.', ['Chemistry']],
  ['Overall', 'Seasons combined', 'All seasons count as one ranking. Records add up, and each mode uses your latest games from any season.', ['All seasons', 'Season', 'Season 1', 'Season 2']],
];FS.HELP = {};
for (const [sec, name, text, alt] of FS.HELP_LIST) for (const k of [name, ...(alt || [])]) FS.HELP[k.toLowerCase()] = { sec, name, text };
FS.helpFor = (label) => FS.HELP[(label || '').replace(/\s+/g, ' ').trim().replace(/[:?]$/, '').toLowerCase()] || null;

/* Tag every stat label on the page so it can be clicked (table headers get a small ? so sorting still works) */
FS.HELP_SEL = '.fs-big .k, .fs-part > span:first-child, .fs-kv dt, .fp-facts span, .fp-slot > .fs-muted:first-child, .fp-quick dt, th, .fp-wf-l';
FS.tagHelp = () => {
  document.querySelectorAll(FS.HELP_SEL).forEach((el) => {
    if (el.dataset.helpDone) return; el.dataset.helpDone = '1';
    const label = el.tagName === 'TH' ? el.textContent : el.textContent;
    const h = FS.helpFor(label); if (!h) return;
    if (el.tagName === 'TH') {
      const q = document.createElement('button'); q.type = 'button'; q.className = 'fp-q'; q.textContent = '?'; q.setAttribute('aria-label', 'What is ' + label.trim() + '?'); q.dataset.help = label.trim();
      el.append(q);
    } else { el.classList.add('fp-help'); el.dataset.help = label.trim(); el.tabIndex = 0; el.setAttribute('role', 'button'); }
  });
};
FS.popHelp = (el) => {
  const h = FS.helpFor(el.dataset.help); if (!h) return;
  let pop = document.getElementById('fp-pop');
  if (!pop) { pop = document.createElement('div'); pop.id = 'fp-pop'; pop.className = 'fp-pop'; pop.setAttribute('role', 'dialog'); document.body.append(pop); }
  pop.replaceChildren();
  const b = document.createElement('b'); b.textContent = el.dataset.help.replace(/\s*\?$/, '');
  const p = document.createElement('p'); p.textContent = h.text;
  const more = document.createElement('a'); more.href = '#about'; more.textContent = 'All stats explained'; more.addEventListener('click', (e) => { e.preventDefault(); FS.closeHelp(); FS.go('about'); });
  pop.append(b, p, more); pop.hidden = false;
  const r = el.getBoundingClientRect(); const w = Math.min(320, window.innerWidth - 24);
  pop.style.width = w + 'px';
  pop.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
  const below = r.bottom + 8, ph = pop.offsetHeight;
  pop.style.top = (below + ph < window.innerHeight - 8 ? below : Math.max(8, r.top - ph - 8)) + 'px';
  FS.helpEl = el;
};
FS.closeHelp = () => { const pop = document.getElementById('fp-pop'); if (pop) pop.hidden = true; FS.helpEl = null; };
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-help]');
  if (t) { e.stopPropagation(); e.preventDefault(); if (FS.helpEl === t) FS.closeHelp(); else FS.popHelp(t); return; }
  if (!e.target.closest('#fp-pop')) FS.closeHelp();
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') FS.closeHelp();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.fp-help')) { e.preventDefault(); FS.popHelp(e.target); }
});
window.addEventListener('scroll', () => FS.closeHelp(), { passive: true });
new MutationObserver(() => { clearTimeout(FS.helpT); FS.helpT = setTimeout(FS.tagHelp, 30); }).observe(document.querySelector('.fs'), { childList: true, subtree: true });

/* "How it works": every stat, grouped, from the same list */
dash.draw('glossary', (el) => {
  el.replaceChildren();
  const secs = [...new Set(FS.HELP_LIST.map((x) => x[0]))];
  for (const s of secs) {
    const box = document.createElement('details'); box.className = 'fp-gloss';
    const h = document.createElement('summary'); h.textContent = s; box.append(h);
    const dl = document.createElement('dl');
    for (const [sec, name, text] of FS.HELP_LIST) { if (sec !== s) continue; const dt = document.createElement('dt'); dt.textContent = name; const dd = document.createElement('dd'); dd.textContent = text; dl.append(dt, dd); }
    box.append(dl); el.append(box);
  }
});

/* Best with each robot. Robot OVR = the driver's OVR (35%) + ranked wins with that robot, pulled toward the driver's
   usual win rate so small samples can't top the list (10%) + best score with it vs other drivers on the same robot (30%)
   + how much they play it (25%). Put on the same 99 scale for every robot, so robots can be compared. 10+ games to count. */
FS.rbMode = 'all';
FS.robotScores = (mode) => {
  FS.rbCache = FS.rbCache || {};
  if (FS.rbCache[mode]) return FS.rbCache[mode];
  const st = (a) => { const v = a.filter((x) => x != null && isFinite(x)); if (!v.length) return [0, 1]; const mu = v.reduce((s, x) => s + x, 0) / v.length; return [mu, Math.sqrt(v.reduce((s, x) => s + (x - mu) ** 2, 0) / v.length) || 1]; };
  const P = {}; for (const p of FS.rows('players')) P[p.player] = p;
  const ks = mode === 'all' ? ['1v1', '2v2', '3v3'] : [mode + 'v' + mode];
  const pk = mode === 'all' ? ['m1_', 'm2_', 'm3_'] : ['m' + mode + '_'];
  const rows = [];
  for (const r of FS.rows('robots')) {
    const p = P[r.player]; if (!p || (r.timesPlayed || 0) < 10) continue;
    const skill = mode === 'all' ? p.overall : p['m' + mode + '_skill']; if (skill == null) continue;
    let w = 0, l = 0; for (const k of ks) { w += r['w' + k] || 0; l += r['l' + k] || 0; }
    const fw = pk.map((k) => p[k + 'fairWinPct']).filter((x) => x != null); const p0 = fw.length ? fw.reduce((a, b) => a + b, 0) / fw.length / 100 : 0.5;
    rows.push({ player: p.player, robot: r.robot, games: r.timesPlayed, w, l, rankedGames: w + l, winPct: w + l ? Math.round(1000 * w / (w + l)) / 10 : null,
      personalBest: r.personalBest, pbVsField: r.pbVsField, driverOvr: skill,
      f: { skill, win: (w + 30 * p0) / (w + l + 30), scoring: r.pbVsField, usage: Math.log1p(r.timesPlayed) } });
  }
  // FRSim keeps only each driver's last 30 games, so the win record with a robot is a tiny sample: it counts 10% and is
  // pulled hard toward the driver's usual win rate. Driver skill, scores with the robot and games with it carry the rest.
  const W = { skill: 0.35, win: 0.10, scoring: 0.30, usage: 0.25 };
  const Z = {}; for (const f in W) Z[f] = st(rows.map((x) => x.f[f]));
  for (const x of rows) { let s = 0, ws = 0; for (const f in W) { const v = x.f[f]; if (v == null) continue; s += W[f] * (v - Z[f][0]) / Z[f][1]; ws += W[f]; } x.raw = s / ws; }
  const v = rows.map((x) => x.raw).sort((a, b) => b - a); const [, sd] = st(v); const anchor = v[Math.min(1, v.length - 1)];
  for (const x of rows) x.robotOvr = Math.max(40, Math.min(99, Math.round(99 - 6.5 * (anchor - x.raw) / sd)));
  FS.rbCache[mode] = rows; return rows;
};
FS.robotList = () => {
  const by = {}; for (const x of FS.robotScores('all')) (by[x.robot] = by[x.robot] || []).push(x);
  return Object.entries(by).map(([name, L]) => ({ name, drivers: L.length })).sort((a, b) => b.drivers - a.drivers || a.name.localeCompare(b.name));
};
/* One best robot everywhere: the robot with the driver's highest Robot OVR (the top of their list on the Robots page)
   for that mode ('m1_'/'m2_'/'m3_' or 'all'). Falls back to the saved pick when they have no robot with 10+ games. */
FS.bestRobotOf = (p, k) => {
  if (!p) return null; const mode = k === 'all' ? 'all' : String(k).charAt(1);
  const top = FS.robotScores(mode).filter((x) => x.player === p.player).sort((a, b) => b.robotOvr - a.robotOvr)[0];
  return top ? top.robot : (k === 'all' ? null : p[k + 'bestRobot'] || null);
};
/* A driver's robots, best first by Robot OVR (all modes), each with its Robot OVR per mode. Robots under 10 games have
   no Robot OVR and follow in the collector's order. Used by the profile's robot table and "your robots". */
FS.robotsOf = (p) => {
  const ovr = (mode, robot) => (FS.robotScores(mode).find((x) => x.player === p.player && x.robot === robot) || {}).robotOvr ?? null;
  return FS.rows('robots').filter((r) => r.player === p.player)
    .map((r) => ({ ...r, ovr: ovr('all', r.robot), ovr1: ovr('1', r.robot), ovr2: ovr('2', r.robot), ovr3: ovr('3', r.robot) }))
    .sort((a, b) => (b.ovr ?? -1) - (a.ovr ?? -1) || a.pick - b.pick);
};
FS.fillRobots = () => {
  document.querySelectorAll('#rb-pick').forEach((sel) => {
    const list = FS.robotList(); if (!list.length) return;
    if (!FS.rbSel || !list.some((r) => r.name === FS.rbSel)) {
      const me = FS.find && FS.find(FS.me); const mine = me && FS.bestRobotOf(me, 'all');
      FS.rbSel = list.some((r) => r.name === mine) ? mine : list[0].name;
    }
    sel.replaceChildren(...list.map((r) => { const o = new Option(r.name + ' · ' + r.drivers + ' drivers', r.name); o.selected = r.name === FS.rbSel; return o; }));
  });
};
/* Your robots: every robot you've played 10+ games with, your Robot OVR on it and where you rank among its drivers */
dash.draw('rb-mine', (el) => {
  el.replaceChildren(); const me = FS.find && FS.find(FS.me);
  if (!me) { el.hidden = true; return; } el.hidden = false;
  const all = FS.robotScores(FS.rbMode);
  const mine = all.filter((x) => x.player === me.player).sort((a, b) => b.robotOvr - a.robotOvr);
  const h = document.createElement('h3'); h.textContent = 'Your robots' + (FS.rbMode === 'all' ? '' : ' · ' + FS.rbMode + 'v' + FS.rbMode);
  const best = FS.bestRobotOf(me, FS.rbMode === 'all' ? 'all' : 'm' + FS.rbMode + '_');
  const p = document.createElement('p'); p.className = 'fs-muted'; p.textContent = 'Best first, by your Robot OVR on each.' + ' Click a robot to see all its drivers.';
  el.append(h, p);
  if (!mine.length) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'You need 10+ games with a robot to be ranked on it.'; el.append(m); return; }
  const list = document.createElement('div'); list.className = 'fp-board fp-myrobots';
  for (const x of mine) {
    const drivers = all.filter((y) => y.robot === x.robot).sort((a, b) => b.robotOvr - a.robotOvr);
    const rank = drivers.findIndex((y) => y.player === me.player) + 1;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-dpick' + (x.robot === FS.rbSel ? ' team' : '');
    const n = document.createElement('span'); n.className = 'nm'; n.textContent = x.robot + (x.robot === best ? ' · Your best' : '');
    const s = document.createElement('span'); s.className = 'sm'; s.textContent = '#' + rank + ' of ' + drivers.length + ' · ' + FS.fmt(x.games) + ' games';
    const who = document.createElement('span'); who.className = 'who'; who.append(n, s);
    b.append(who, FS.heat(x.robotOvr, true));
    b.addEventListener('click', () => { FS.rbSel = x.robot; document.querySelectorAll('#rb-pick').forEach((sel) => { sel.value = x.robot; }); dash.draw('rb-mine'); dash.draw('rb-sum'); dash.draw('rb-body'); });
    list.append(b);
  }
  el.append(list);
});
dash.draw('rb-sum', (el) => {
  el.replaceChildren(); if (!FS.rows('players').length) return;
  const L = FS.robotScores(FS.rbMode).filter((x) => x.robot === FS.rbSel).sort((a, b) => b.robotOvr - a.robotOvr);
  const head = document.createElement('div'); head.className = 'fs-you-top';
  const nb = FS.nameBlock(FS.rbMode === 'all' ? 'Robot · all modes' : 'Robot · ' + FS.rbMode + 'v' + FS.rbMode, FS.rbSel || '—'); head.append(nb);
  if (!L.length) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'No ranked drivers with 10+ games on this robot in this mode.'; el.append(head, m); return; }
  const top = L[0]; const games = L.reduce((s, x) => s + (x.games || 0), 0);
  FS.big(head, 'Best driver with this robot', top.player, 'Robot OVR ' + top.robotOvr, 'player', top.player);
  FS.big(head, 'Drivers', String(L.length), FS.fmt(games) + ' games played on it', 'drivers', top.player);
  const me = L.findIndex((x) => x.player === FS.me);
  if (FS.me) FS.big(head, 'You', me >= 0 ? '#' + (me + 1) : '—', me >= 0 ? 'Robot OVR ' + L[me].robotOvr + ' of ' + L.length + ' drivers' : 'not enough games on this robot', 'player', FS.me);
  el.append(head);
});
dash.draw('rb-body', (tb) => {
  tb.replaceChildren(); if (!FS.rows('players').length) return;
  const L = FS.robotScores(FS.rbMode).filter((x) => x.robot === FS.rbSel).sort((a, b) => b.robotOvr - a.robotOvr || b.raw - a.raw);
  L.forEach((x, i) => { x.rank = i + 1; });
  for (const x of FS.sorted(L, 'rb-body', 'rank', 'asc')) {
    const tr = document.createElement('tr'); if (x.player === FS.me) tr.classList.add('me');
    const td = (v, n) => { const c = document.createElement('td'); if (n) c.className = 'n'; if (v instanceof Node) c.append(v); else c.textContent = v == null || v === '' ? '—' : v; tr.append(c); };
    td(x.rank, 1); td(x.player);
    { const c = document.createElement('td'); const w = document.createElement('span'); w.className = 'fs-sk'; w.append(FS.heat(x.robotOvr, true), FS.avgBar(x.robotOvr, FS.color({ player: x.player }))); c.append(w); tr.append(c); }
    td(FS.heat(x.driverOvr, true), 1); td(FS.fmt(x.games), 1); td(x.rankedGames ? x.w + '-' + x.l : null, 1);
    td(x.winPct == null ? null : x.winPct + '%', 1); td(x.personalBest == null ? null : FS.fmt(x.personalBest), 1); td(x.pbVsField == null ? null : x.pbVsField + '%', 1);
    tb.append(tr);
  }
});

/* Records: wins-losses(-draws) and win % per mode and in total, all seasons added together */
FS.recStr = (w, l, d) => (w || l || d ? (w || 0) + '-' + (l || 0) + (d ? '-' + d : '') : '—');
dash.draw('rec-body', (tb) => {
  tb.replaceChildren(); const P = FS.rows('players'); if (!P.length) return;
  const q = (FS.recQ || '').toLowerCase();
  const rows = FS.sorted(P.filter((p) => p.tot_games && (!q || p.player.toLowerCase().includes(q))), 'rec-body', 'tot_games', 'desc');
  for (const p of rows) {
    const tr = document.createElement('tr'); if (p.player === FS.me) tr.classList.add('me');
    const td = (v, n) => { const c = document.createElement('td'); if (n) c.className = 'n'; c.textContent = v == null || v === '' ? '—' : v; tr.append(c); };
    td(p.player);
    for (const k of ['m1_', 'm2_', 'm3_']) { td(p[k + 'games'] ? FS.recStr(p[k + 'wins'], p[k + 'losses'], p[k + 'draws']) : null, 1); td(p[k + 'games'] && p[k + 'winPct'] != null ? p[k + 'winPct'] + '%' : null, 1); }
    td(FS.recStr(p.tot_wins, p.tot_losses, p.tot_draws), 1); td(FS.fmt(p.tot_games), 1); td(p.tot_winPct != null ? p.tot_winPct + '%' : null, 1);
    tb.append(tr);
  }
});

/* Quick stats strip on profile cards */
FS.quick = (el, p) => {
  if (!p) return;
  const MKs = ['m1_', 'm2_', 'm3_'];
  const most = MKs.filter((k) => p[k + 'games']).sort((a, b) => (p[b + 'games'] || 0) - (p[a + 'games'] || 0))[0];
  const t = FS.rows('tournament').find((x) => x.player === p.player);
  const h2hW = MKs.reduce((s, k) => s + (p[k + 'h2hWins'] || 0), 0), h2hL = MKs.reduce((s, k) => s + (p[k + 'h2hLosses'] || 0), 0);
  const streak = Math.max(0, ...MKs.map((k) => p[k + 'bestStreak'] || 0));
  const br = p.bestRating ? FS.rank(p.bestRating, p.bestRatingBoard, p.bestRatingSeason) : null;
  const items = [
    ['Best rating', p.bestRating ? FS.fmt(p.bestRating) + (br ? ' · ' + br[0] : '') + (p.bestRatingSeason && (window.FP_SEASON_SEL || {}).id === 'all' ? ' (Season ' + p.bestRatingSeason + ')' : '') : '—'],
    ['Peak rating', (() => { const v = Math.max(0, ...MKs.map((k) => p[k + 'peak'] || 0)); return v ? FS.fmt(v) : '—'; })()],
    ['Best win streak', streak ? streak + ' in a row' : '—'],
    ['Head-to-head', h2hW + h2hL ? h2hW + '-' + h2hL + ' vs top drivers' : '—'],
    ['Best robot', FS.bestRobotOf(p, 'all') || (most && p[most + 'bestRobot']) || '—'],
    ['Best partner', p.bestPartner || '—'],
    ['Titles', t ? t.titles + (t.titles === 1 ? ' title' : ' titles') + ' · ' + t.events + (t.events === 1 ? ' event' : ' events') : 'no recent events'],
  ];
  if (p.was && p.was.length) items.unshift(['Previously', p.was.join(', ')]);
  const dl = document.createElement('dl'); dl.className = 'fp-quick';
  for (const [k, v] of items) { const d = document.createElement('div'); const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; d.append(dt, dd); dl.append(d); }
  el.append(dl);
};

/* "Why is X ahead of you?" - plain-words explanation of the gap between two drivers' Overall OVR */
FS.PART_WORDS = { cRating: ['have a higher rating', 'rating score'], cWin: ['win a bigger share of their games', 'win score'], cAdj: ['win more than their partners and opponents would predict', 'team-adjusted score'], cH2H: ['beat stronger drivers more often', 'head-to-head score'], cForm: ['are in better recent form', 'form score'], cMvp: ['get MVP more often', 'MVP score'] };
FS.whyReasons = (a, b) => {
  const reasons = [], youAhead = [];
  if (FS.modern) {
    const OVR = window.FP_OVR, r1 = (v) => Math.round(v * 10) / 10;
    const ca = OVR.modeCounts(a), cb = OVR.modeCounts(b);
    if (ca && cb) {
      const total = ca.reduce((t, c) => t + c.weight, 0) || 1;
      // The parts of a Mode OVR, roughly what each adds: the two action parts at their shares (less win strength's
      // share while a mode mixes it in), then results, win strength, age
      const parts = (k, mode) => {
        const sh = (p) => p[k + 'shares'] || {}, ww = OVR.WIN_WEIGHT[mode] || 0;
        const act = (p) => (sh(p).points || 0), ina = (p) => (sh(p).stops || 0) + (sh(p).feeds || 0);
        const both = (f, w) => a[k + f] == null || b[k + f] == null ? null : w * (a[k + f] - b[k + f]);
        return [
          ['scoring (Active)', both('pointsScore', (1 - ww) * (act(a) + act(b)) / 2), 'pointsScore'],
          [(OVR.inactiveSplit(mode).feeds ? 'defense and feeding' : 'defense') + ' (Inactive)', both('inactiveScore', (1 - ww) * (ina(a) + ina(b)) / 2), 'inactiveScore'],
          ['results for the level of their opponents (Results)', both('resultAdjustment', 1), 'resultAdjustment'],
          ['win strength', ww ? both('winOvr', ww) : null, 'winOvr'],
          ['newer games (Age)', both('ageAdjustment', 1), 'ageAdjustment']
        ].filter(([, d]) => d != null && d >= 0.5).sort((x, y) => y[1] - x[1]).slice(0, 2);
      };
      ca.forEach((x, i) => {
        const y = cb[i], d = (x.counted - y.counted) * x.weight / total, m = x.mode, k = x.k;
        if (Math.abs(d) < 0.3) return;
        if (d < 0) { youAhead.push(m + ' (you ' + r1(y.own ?? y.counted) + ', them ' + r1(x.own ?? x.counted) + ')'); return; }
        let text;
        const gb = OVR.modeGames(b, k);
        if (y.own == null) text = m + ': you have no ' + m + ' OVR, so it counts as ' + r1(y.counted) + ' (30% of the way from 75 to your average in your other modes). ' + a.player + ' counts ' + r1(x.counted) + '.';
        else {
          text = m + ': ' + a.player + ' is ' + r1(x.own) + ' and you are ' + r1(y.own) + '.';
          const why = x.own > y.own ? parts(k, m) : [];
          if (why.length) text += ' The biggest differences: ' + why.map(([w, v, f]) => w + ' (' + (v > 0 ? '+' : '') + r1(v) + ': ' + r1(a[k + f]) + ' vs your ' + r1(b[k + f]) + ')').join(' and ') + '.';
          if (gb < 30 && y.counted < y.own) text += ' You have only ' + gb + ' ' + m + ' games, so yours counts partly like a missing mode (' + r1(y.counted) + ').';
        }
        // Overall = Ranked + the tournament impact below (share x (Tournament - Ranked)), so a mode's part of the gap is d itself
        reasons.push({ impact: d, text: text + ' Each mode is a third of Ranked OVR, so this is ' + r1(d) + ' of the gap.' });
      });
    } else {
      const match = (text, av, bv) => {
        if (av == null || bv == null || av === bv) return;
        if (av > bv) reasons.push({ impact: av - bv, text: a.player + ' has ' + av + ' ' + text + '. You have ' + bv + '.' });
        else youAhead.push(text + ' (you ' + bv + ', them ' + av + ')');
      };
      match('ranked OVR', a.rankedOverall, b.rankedOverall);
    }
    const impact = (p) => OVR.overall(p.rankedOverall, p.tourneyScore, p.tourneyGames) - p.rankedOverall;
    const d = impact(a) - impact(b);
    if (d > 0.05) reasons.push({ impact: d, text: 'Tournament OVR changes the gap by ' + OVR.round(d) + ' points. ' +
      a.player + ' has ' + (a.tourneyScore ?? 'no recorded') + ' tournament OVR. You have ' + (b.tourneyScore ?? 'no recorded') + '.' });
    if (d < -0.05) youAhead.push('tournament adjustment');
    if (!reasons.length && a.overall === b.overall) reasons.push({ impact: 0, text: 'The overall scores are tied. Ranked OVR and driver name break ties.' });
    return { reasons: reasons.sort((x, y) => y.impact - x.impact), youAhead };
  }
  const MODES = [['1v1', 'm1_'], ['2v2', 'm2_'], ['3v3', 'm3_']];
  const word = { last: "your last-season level in it", unproven: 'as "unproven" (a below-average top driver)', mixLast: 'partly your last-season level', mixUnproven: 'partly "unproven"' };
  MODES.forEach(([m, k], i) => {
    const ea = a.modeEst && a.modeEst[i], eb = b.modeEst && b.modeEst[i]; if (ea == null || eb == null) return;
    const d = (ea - eb) * FS.MODE_W[i]; const sa = a[k + 'skill'], sb = b[k + 'skill'], gb = b[k + 'games'] || 0, srcB = b.modeSrc && b.modeSrc[i];
    if (d <= 0.3) { if (d < -0.3 && (sa == null || (sb != null && sb > sa))) youAhead.push(m + ' (you ' + (sb ?? '—') + ', them ' + (sa ?? '—') + ')'); return; }
    let text;
    if (sb == null) text = m + ": you haven't played enough " + m + ' (' + gb + ' games), so it counts ' + (word[srcB] || 'as unproven') + ' until you play about 30 games. ' + a.player + (sa != null ? ' is ' + sa + ' in ' + m + '.' : " hasn't either, but their starting point is higher.");
    else if (sa != null && sa > sb) {
      // Only parts that really count (10%+ of this mode's OVR), biggest effect first
      const diffs = Object.keys(FS.PART_WORDS).filter((f) => FS.partW(k, f) >= 0.1).map((f) => [f, (a[k + f] ?? null), (b[k + f] ?? null)]).filter(([, x, y]) => x != null && y != null && x > y).sort((p, q) => FS.partW(k, q[0]) * (q[1] - q[2]) - FS.partW(k, p[0]) * (p[1] - p[2])).slice(0, 2);
      text = m + ': ' + a.player + ' is ' + sa + ' and you are ' + sb + '.' + (diffs.length ? ' They ' + diffs.map(([f, x, y]) => FS.PART_WORDS[f][0] + ' (' + FS.PART_WORDS[f][1] + ' ' + Math.round(x) + ' vs your ' + Math.round(y) + ')').join(', and ') + '.' : '');
      if ((b[k + 'carry'] || 0) > (a[k + 'carry'] || 0)) text += ' A lot of your ' + m + ' wins came with strong partners, so ' + b[k + 'carry'] + ' points were taken off yours' + (a[k + 'carry'] ? ' (' + a[k + 'carry'] + ' off theirs)' : '') + '.';
      if ((srcB === 'mixLast' || srcB === 'mixUnproven') && gb < 30) text += ' You also only have ' + gb + ' ' + m + ' games, so yours still leans on ' + word[srcB] + '.';
    } else text = m + ': you\'re close (' + (sb ?? '—') + ' vs ' + (sa ?? '—') + '), but ' + (srcB && srcB !== 'season' ? 'with only ' + gb + ' games yours still counts ' + (word[srcB] || 'partly as unproven') : 'their score counts more games') + '.';
    reasons.push({ impact: d, text });
  });
  const ta = a.tourneyScore, tb = b.tourneyScore;
  if ((ta || 0) !== (tb || 0) && (ta != null || tb != null)) {
    const d = 0.25 * (Math.min(1, (a.tourneyEvents || 0) / 3) * (ta || 0) - Math.min(1, (b.tourneyEvents || 0) / 3) * (tb || 0)) / 3;
    const ev = (x) => (x || 0) + ' recent official event' + (x === 1 ? '' : 's');
    if (d > 0.3) reasons.push({ impact: d, text: tb == null ? 'Tournaments: ' + a.player + ' has a tournament score of ' + ta + ' from ' + ev(a.tourneyEvents) + ", and you haven't played any of them. Tournaments count for up to 25% of overall." : (ta >= tb ? 'Tournaments: ' + a.player + ' scores ' + ta + ' in tournaments and you score ' + tb + '. Tournaments count for up to 25% of overall.' : 'Tournaments: you score higher (' + tb + ' vs ' + ta + '), but ' + a.player + ' played ' + ev(a.tourneyEvents) + ' and you played ' + ev(b.tourneyEvents) + '. Tournaments count for up to 25% of overall with 3 events, and only about 8% with 1, so theirs counts for more.') });
    else if (d < -0.3) youAhead.push('tournaments (you ' + tb + ', them ' + (ta ?? 'none') + ')');
  }
  if ((b.inactivityPenalty || 0) > (a.inactivityPenalty || 0)) reasons.push({ impact: (b.inactivityPenalty - (a.inactivityPenalty || 0)) / 3, text: "You haven't played ranked in " + b.daysInactive + ' days, which costs ' + b.inactivityPenalty + ' points until you play again.' });
  reasons.sort((x, y) => y.impact - x.impact);
  return { reasons: reasons.slice(0, 3), youAhead };
};
FS.showWhy = (name) => {
  const a = FS.find(name), b = FS.find(FS.me); if (!a || !b) return;
  let box = document.getElementById('fp-why');
  if (!box) { box = document.createElement('div'); box.id = 'fp-why'; box.className = 'fp-why'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); document.body.append(box); box.addEventListener('click', (e) => { if (e.target === box) box.hidden = true; }); }
  const card = document.createElement('div'); card.className = 'fp-why-card';
  const close = document.createElement('button'); close.type = 'button'; close.className = 'fp-why-x'; close.textContent = '×'; close.setAttribute('aria-label', 'Close'); close.addEventListener('click', () => { box.hidden = true; });
  const h = document.createElement('h3'); h.textContent = 'Why is ' + a.player + ' ahead of you?';
  const sum = document.createElement('p'); sum.className = 'fp-why-sum'; sum.textContent = a.player + ' is ' + a.overall + ' overall (' + FS.rankText(a) + '). You are ' + b.overall + ' (' + FS.rankText(b) + '). ' +
    (FS.modern ? 'Overall is Ranked OVR. Tournaments don\'t count toward it.' : 'This season uses the archived ranking formula.');
  const { reasons, youAhead } = FS.whyReasons(a, b);
  const ul = document.createElement('ul');
  for (const r of reasons) { const li = document.createElement('li'); li.textContent = r.text; ul.append(li); }
  if (!reasons.length) { const li = document.createElement('li'); li.textContent = 'It\'s very close: you\'re within a point or two in every mode, so small differences in rating or wins decide it.'; ul.append(li); }
  card.append(close, h, sum, ul);
  if (youAhead.length) { const p = document.createElement('p'); p.className = 'fp-why-good'; p.textContent = 'Where you\'re ahead: ' + youAhead.join(', ') + '.'; card.append(p); }
  const tip = document.createElement('p'); tip.className = 'fs-muted'; tip.textContent = 'Click any stat name to see what it means.'; card.append(tip);
  box.replaceChildren(card); box.hidden = false; close.focus();
};
FS.whyLink = (name, text) => { const a = document.createElement('button'); a.type = 'button'; a.className = 'fp-whylink'; a.textContent = text || 'why?'; a.title = 'Why is ' + name + ' ahead of you?'; a.addEventListener('click', (e) => { e.stopPropagation(); FS.showWhy(name); }); return a; };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const w = document.getElementById('fp-why'); if (w) w.hidden = true; } });

/* Shared lookups for Compare and Alliance builder */
FS.find = (name) => {
  let lc = (name || '').trim().toLowerCase(); if (!lc) return null;
  // Old names (renamed drivers) find the current one
  const AL = window.FP_ALIASES || {}; const old = Object.keys(AL).find((k) => k.toLowerCase() === lc); if (old) lc = AL[old].toLowerCase();
  return FS.rows('players').find((p) => p.player.toLowerCase() === lc) || null;
};
FS.together = (a, b) => FS.rows('teammates').find((x) => (x.player === a && x.teammate === b) || (x.player === b && x.teammate === a)) || null;
FS.versus = (a, b) => {
  const r = FS.rows('rivals').find((x) => x.player === a && x.opponent === b); if (r) return [r.wins, r.losses];
  const s = FS.rows('rivals').find((x) => x.player === b && x.opponent === a); return s ? [s.losses, s.wins] : null;
};
/* The match predictor's blend: Mode OVR gap 90%, FRSim rating gap 10% (Elo: 400 points is 10 to 1). An OVR gap of
   5.25 in 1v1 or 3.5 in 2v2 and 3v3 is one unit of log-odds, fitted on the 10-day holdout (model 32). On 90 archive games
   after the scoring time this called 72 right; the old blend (rating 45%, head-to-head strength 35%, OVR 20%) 62. The
   head-to-head strength from sampled profile games added nothing (61 right on its own) and is left out. */
FS.PRED_W = { rating: 0.1, ovr: 0.9 };
FS.OVR_LOGIT = { 1: 5.25, 2: 3.5, 3: 3.5 };
FS.predictP = (dRating, dOvr, size) => 1 / (1 + Math.exp(-(FS.PRED_W.rating * dRating * Math.LN10 / 400 + FS.PRED_W.ovr * dOvr / FS.OVR_LOGIT[size])));
/* What a driver with no Mode OVR and no Overall counts as: the model's UNRATED (72 since model 39; most such drivers are
   new or rare players, and 72 predicted best on the 10-day holdout), 75 with an older model */
FS.unrated = () => window.FP_OVR?.UNRATED ?? 75;
/* One driver against one driver in a mode: same blend as the match predictor */
FS.duel = (a, b, k) => {
  const ra = a[k + 'rating'], rb = b[k + 'rating']; if (ra == null || rb == null) return null;
  const dR = (ra - 8 * (a.inactivityPenalty || 0)) - (rb - 8 * (b.inactivityPenalty || 0));
  return FS.predictP(dR, (a[k + 'skill'] ?? a.overall ?? FS.unrated()) - (b[k + 'skill'] ?? b.overall ?? FS.unrated()), Number(k[1]));
};

dash.draw('compare', (el) => {
  el.replaceChildren();
  const P = FS.rows('players'); if (!P.length) return;
  const A = FS.find(FS.cmpA), B = FS.find(FS.cmpB);
  if (!A || !B) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'Pick two drivers from the list.'; el.append(m); return; }
  const T = {}; for (const t of FS.rows('tournament')) T[t.player] = t;
  const ta = T[A.player] || {}, tb = T[B.player] || {};
  const vs = document.createElement('div'); vs.className = 'fp-vs';
  const side = (p, cls) => {
    const c = document.createElement('div'); c.className = 'fp-vs-card ' + cls + (p.player === FS.me ? ' me' : '');
    const n = document.createElement('b'); n.textContent = p.player;
    const o = document.createElement('div'); o.className = 'fp-vs-ovr'; o.append(FS.heat(p.overall, true));
    const s = document.createElement('span'); s.className = 'fs-muted'; s.textContent = (p.overallRank ? '#' + p.overallRank + ' of ' + FS.count : 'not ranked') + ' · ' + p.region;
    c.append(n, o, s); return c;
  };
  const mid = document.createElement('div'); mid.className = 'fp-vs-mid'; mid.textContent = 'VS';
  vs.append(side(A, 'blue'), mid, side(B, 'red'));
  el.append(vs);
  /* Who wins a 1v1 / and head-to-head facts */
  const facts = document.createElement('div'); facts.className = 'fp-facts';
  const fact = (k, v) => { const d = document.createElement('div'); const a = document.createElement('span'); a.textContent = k; const b = document.createElement('b'); b.textContent = v; d.append(a, b); facts.append(d); };
  const odds = FS.duel(A, B, 'm1_');
  fact('1v1 win chance', odds == null ? 'Not enough 1v1 data' : A.player + ' ' + Math.round(odds * 100) + '% · ' + B.player + ' ' + (100 - Math.round(odds * 100)) + '%');
  const h = FS.versus(A.player, B.player);
  fact('Head-to-head', h ? A.player + ' ' + h[0] + '-' + h[1] : 'No recorded games against each other');
  const tg = FS.together(A.player, B.player);
  fact('As teammates', tg ? tg.wins + '-' + tg.losses + ' together (' + tg.winPct + '%)' : 'No recorded games together');
  el.append(facts);
  /* Stat table */
  const rows = [];
  const sec = (t) => rows.push({ sec: t });
  const row = (label, a, b, better, fmt) => rows.push({ label, a, b, better, fmt: fmt || ((v) => (v == null ? '—' : typeof v === 'number' ? FS.fmt(v) : v)) });
  sec('Overall');
  row('Overall OVR', A.overall, B.overall, 1);
  // Overall is Ranked OVR while tournaments don't count toward it: one row then, so the tally doesn't count it twice
  if (A.overall !== A.rankedOverall || B.overall !== B.rankedOverall) row('Ranked OVR', A.rankedOverall, B.rankedOverall, 1);
  row('Tournament OVR', A.tourneyScore, B.tourneyScore, 1);
  row('Change in 7 days', A.ovrDelta7, B.ovrDelta7, 1, (v) => (v == null ? '—' : (v > 0 ? '+' : '') + v));
  row('Days since played', A.daysInactive, B.daysInactive, -1);
  row('Total record', FS.recStr(A.tot_wins, A.tot_losses, A.tot_draws), FS.recStr(B.tot_wins, B.tot_losses, B.tot_draws), 0);
  row('Total win %', A.tot_winPct, B.tot_winPct, 1, (v) => (v == null ? '—' : v + '%'));
  for (const [m, k] of FS.MODES) {
    sec(m);
    row(m + ' OVR', A[k + 'skill'], B[k + 'skill'], 1);
    row('Rating', A[k + 'rating'], B[k + 'rating'], 1);
    row('Peak rating', A[k + 'peak'], B[k + 'peak'], 1);
    row('Win %', A[k + 'winPct'], B[k + 'winPct'], 1, (v) => (v == null ? '—' : v + '%'));
    row('Record', A[k + 'games'] ? A[k + 'wins'] + '-' + A[k + 'losses'] : null, B[k + 'games'] ? B[k + 'wins'] + '-' + B[k + 'losses'] : null, 0);
    if (!FS.modern) row('Head-to-head score', A[k + 'cH2H'], B[k + 'cH2H'], 1);   // a part of the archived formula only
    row('Best win streak', A[k + 'bestStreak'], B[k + 'bestStreak'], 1);
    row('Best robot', FS.bestRobotOf(A, k), FS.bestRobotOf(B, k), 0);
  }
  sec('Tournaments (last 3 official)');
  if (!FS.modern) row('Tournament power', ta.tournamentPower, tb.tournamentPower, 1);   // modern: the Tournament OVR row above
  row('Titles', ta.titles, tb.titles, 1);
  row('Points', ta.points, tb.points, 1);
  row('Playoff record', ta.events ? ta.playoffWins + '-' + ta.playoffLosses : null, tb.events ? tb.playoffWins + '-' + tb.playoffLosses : null, 0);
  sec('People');
  row('Best partner', A.bestPartner, B.bestPartner, 0);
  const wrap = document.createElement('div'); wrap.className = 'fs-wrap';
  const tbl = document.createElement('table'); tbl.className = 'fs-mini fp-cmp';
  const th = document.createElement('thead'); th.innerHTML = '<tr><th></th><th class="n blue"></th><th class="n red"></th></tr>';
  th.querySelectorAll('th')[1].textContent = A.player; th.querySelectorAll('th')[2].textContent = B.player;
  const tbody = document.createElement('tbody');
  let aw = 0, bw = 0;
  for (const r of rows) {
    const tr = document.createElement('tr');
    if (r.sec) { tr.className = 'sec'; const td = document.createElement('td'); td.colSpan = 3; td.textContent = r.sec; tr.append(td); tbody.append(tr); continue; }
    const l = document.createElement('td'); l.textContent = r.label;
    const ca = document.createElement('td'); ca.className = 'n'; ca.textContent = r.fmt(r.a);
    const cb = document.createElement('td'); cb.className = 'n'; cb.textContent = r.fmt(r.b);
    if (r.better && typeof r.a === 'number' && typeof r.b === 'number' && r.a !== r.b) {
      const aWins = (r.a - r.b) * r.better > 0;
      (aWins ? ca : cb).classList.add('win'); if (aWins) aw++; else bw++;
    }
    tr.append(l, ca, cb); tbody.append(tr);
  }
  tbl.append(th, tbody); wrap.append(tbl);
  const tally = document.createElement('p'); tally.className = 'fp-tally';
  tally.textContent = A.player + ' leads ' + aw + ' stats · ' + B.player + ' leads ' + bw;
  el.append(tally, wrap);
});

/* Alliance builder: 3v3 OVR plus chemistry (record together), with a small bonus or penalty per pair */
// No 3v3 OVR: their Overall, like the predictor (3v3 OVR averages within 0.1 of Overall for drivers with both);
// not on the site: the model's value for an unrated driver (FS.unrated)
FS.ovr3 = (p) => (p.m3_skill != null ? p.m3_skill : p.overall ?? FS.unrated());
FS.chem = (a, b) => {
  const m = FS.together(a, b);
  if (!m || m.games < 5) return { bonus: 0, text: 'no games together' };
  const bonus = Math.max(-4, Math.min(4, ((m.winPct - 60) / 8) * Math.min(1, m.games / 20)));
  return { bonus, text: m.wins + '-' + m.losses + ' together' };
};
/* Event pool and crossed-out drivers, shared by the builder, the draft board and the past-picks review */
FS.ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
FS.evClean = (s) => String(s || '').replace(/Â/g, '').replace(/\s+/g, ' ').trim();
FS.alEvents = () => { const has = new Set(FS.rows('eventQuals').map((q) => q.eventId)); return FS.rows('events').filter((e) => has.has(e.eventId)).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(a.event).localeCompare(String(b.event))); };
FS.alPoolSet = () => (FS.alPool && FS.alPool !== 'all' ? new Set(FS.rows('eventQuals').filter((q) => q.eventId === FS.alPool).map((q) => q.player)) : null);
/* 8-alliance draft: FS.draft[i] = [captain, 1st pick, 2nd pick]; pick order = captains 1-8, round 1 (1-8), round 2 (8-1) */
FS.draft = FS.draft || Array.from({ length: 8 }, () => ['', '', '', '']);
FS.draftOrder = () => [...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i, 0]), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i, 1]), ...[7, 6, 5, 4, 3, 2, 1, 0].map((i) => [i, 2])];
FS.draftNames = () => new Set(FS.draft.flat().map((s) => s.trim().toLowerCase()).filter(Boolean));
FS.draftNext = () => FS.draftOrder().find(([i, s]) => !FS.draft[i][s].trim() && (s === 0 || FS.draft[i][0].trim())) || null;
FS.eventAlliances = (id) => {
  const A = {};
  for (const r of FS.rows('eventPlayoffs').filter((x) => x.eventId === id)) for (const s of [r.sideA, r.sideB]) {
    const m = /Alliance (\d+):\s*(.*)/.exec(s || ''); if (m && !A[m[1]]) A[m[1]] = m[2].split(',').map((x) => x.trim()).filter(Boolean);
  }
  return A;
};
FS.redrawDraft = () => { dash.draw('al-draft'); dash.draw('alliance'); };
FS.boardClick = (name) => {
  const lc = name.toLowerCase();
  for (const row of FS.draft) for (let s = 0; s < 4; s++) if (row[s].trim().toLowerCase() === lc) { row[s] = ''; FS.redrawDraft(); return; }
  if (FS.takenSet(true).has(lc)) { FS.toggleTaken(name); return; }
  const nx = FS.draftNext(); if (nx) { FS.draft[nx[0]][nx[1]] = name; FS.redrawDraft(); return; }
  FS.toggleTaken(name);
};
// Best driver still free for a slot, with the alliance's current members as partners
FS.draftBest = (i, s, n) => {
  const pool = FS.alPoolSet(), taken = FS.takenSet();
  const partners = FS.draft[i].slice(0, s).map(FS.find).filter(Boolean);
  return FS.rows('players').filter((p) => p.overall != null && (!pool || pool.has(p.player)) && !taken.has(p.player.toLowerCase()))
    .map((p) => { const sc = FS.pickScore(p, partners); return { p, ovr: sc.ovr, score: sc.ovr + sc.bonus }; }).sort((a, b) => b.score - a.score).slice(0, n || 1);
};
FS.takenSet = (manualOnly) => { const t = new Set((FS.alTaken || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)); if (!manualOnly) for (const n of FS.draftNames()) t.add(n); return t; };
FS.toggleTaken = (name) => {
  const names = (FS.alTaken || '').split(',').map((s) => s.trim()).filter(Boolean);
  const i = names.findIndex((n) => n.toLowerCase() === name.toLowerCase());
  if (i >= 0) names.splice(i, 1); else names.push(name);
  FS.alTaken = names.join(', '); document.querySelectorAll('#al-taken').forEach((inp) => { inp.value = FS.alTaken; });
  dash.draw('alliance'); dash.draw('al-board');
};
FS.pickScore = (p, partners) => { const ch = partners.map((q) => FS.chem(q.player, p.player)); return { ovr: FS.ovr3(p), bonus: ch.length ? ch.reduce((s, c) => s + c.bonus, 0) / ch.length : 0, ch }; };
dash.draw('alliance', (el) => {
  el.replaceChildren();
  const pool = FS.alPoolSet();
  const P = FS.rows('players').filter((p) => p.overall != null && (!pool || pool.has(p.player))); if (!P.length) return;
  const cap = FS.find(FS.alCap);
  if (!cap) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'Type a captain from the list to see suggested picks.'; el.append(m); return; }
  const taken = FS.takenSet();
  const free = (p, used) => !used.includes(p.player) && !taken.has(p.player.toLowerCase());
  const rank = (used, partners) => P.filter((p) => free(p, used)).map((p) => {
    const ch = partners.map((q) => FS.chem(q.player, p.player));
    const bonus = ch.reduce((s, c) => s + c.bonus, 0) / ch.length;
    return { p, ovr: FS.ovr3(p), bonus, text: ch.map((c, i) => (partners.length > 1 ? partners[i].player + ': ' : '') + c.text).join(' · '), score: FS.ovr3(p) + bonus };
  }).sort((a, b) => b.score - a.score);
  const firstList = rank([cap.player], [cap]);
  const p1 = FS.find(FS.alP1) || (firstList[0] && firstList[0].p);
  const secondList = p1 ? rank([cap.player, p1.player], [cap, p1]) : [];
  const p2 = FS.find(FS.alP2) || (secondList[0] && secondList[0].p);
  FS.alTeam = [cap, p1, p2].filter(Boolean).map((p) => p.player);
  /* Alliance summary */
  const team = [cap, p1, p2].filter(Boolean);
  const pairs = []; for (let i = 0; i < team.length; i++) for (let j = i + 1; j < team.length; j++) pairs.push(FS.chem(team[i].player, team[j].player).bonus);
  const avg = team.reduce((s, p) => s + FS.ovr3(p), 0) / team.length;
  const chemAvg = pairs.length ? pairs.reduce((s, x) => s + x, 0) / pairs.length : 0;
  const allianceOvr = Math.min(99, Math.round(avg + chemAvg));
  const sum = document.createElement('div'); sum.className = 'fp-alliance';
  [['Captain', cap], ['1st pick', p1], ['2nd pick', p2]].forEach(([role, p]) => {
    const c = document.createElement('div'); c.className = 'fp-slot' + (p && p.player === FS.me ? ' me' : '');
    const r = document.createElement('span'); r.className = 'fs-muted'; r.textContent = role;
    const n = document.createElement('b'); n.textContent = p ? p.player : '—';
    c.append(r, n); if (p) c.append(FS.heat(FS.ovr3(p), true)); sum.append(c);
  });
  const tot = document.createElement('div'); tot.className = 'fp-slot total';
  const tl = document.createElement('span'); tl.className = 'fs-muted'; tl.textContent = 'Alliance OVR';
  const tv = document.createElement('b'); tv.className = 'big'; tv.textContent = allianceOvr;
  const tc = document.createElement('span'); tc.className = 'fs-muted'; tc.textContent = 'chemistry ' + (chemAvg >= 0 ? '+' : '') + chemAvg.toFixed(1);
  tot.append(tl, tv, tc); sum.append(tot);
  el.append(sum);
  /* Suggestion lists */
  const lists = document.createElement('div'); lists.className = 'fp-picklists';
  const list = (title, items, slot, chosen) => {
    const box = document.createElement('div'); box.className = 'fp-picks';
    const h = document.createElement('h3'); h.textContent = title; box.append(h);
    for (const it of items.slice(0, 6)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-pick' + (chosen && it.p.player === chosen.player ? ' on' : '');
      const n = document.createElement('b'); n.textContent = it.p.player + (it.p.player === FS.me ? ' (you)' : '');
      const t = document.createElement('span'); t.className = 'fs-muted'; t.textContent = it.text + (it.bonus ? ' · chemistry ' + (it.bonus > 0 ? '+' : '') + it.bonus.toFixed(1) : '');
      const w = document.createElement('span'); w.className = 'who'; w.append(n, t);
      b.append(w, FS.heat(it.ovr, true));
      b.addEventListener('click', () => {
        const inp = document.getElementById(slot); if (inp) inp.value = it.p.player;
        if (slot === 'al-p1') { FS.alP1 = it.p.player; FS.alP2 = ''; const i2 = document.getElementById('al-p2'); if (i2) i2.value = ''; } else FS.alP2 = it.p.player;
        dash.draw('alliance');
      });
      box.append(b);
    }
    lists.append(box);
  };
  list('Best 1st picks for ' + cap.player, firstList, 'al-p1', p1);
  if (p1) list('Best 2nd picks with ' + p1.player, secondList, 'al-p2', p2);
  el.append(lists);
  dash.draw('al-board');
});

/* Alliance cards (8 alliances: captain, pick 1, pick 2, sub), used for the custom draft and for real past events.
   rows[i] = [captain, pick1, pick2, sub]; opts.edit: slots are text boxes; opts.next: [i, slot] on the clock;
   opts.note(i, s): small text under a name (e.g. a pick verdict); opts.place(i): how the alliance finished. */
FS.SLOTS = ['Captain', 'Pick 1', 'Pick 2', 'Sub'];
FS.allianceOvr = (names) => {
  const team = names.map(FS.find).filter(Boolean); if (!team.length) return null;
  const pairs = []; for (let a = 0; a < team.length; a++) for (let c = a + 1; c < team.length; c++) pairs.push(FS.chem(team[a].player, team[c].player).bonus);
  return Math.min(99, Math.round(team.reduce((x, p) => x + FS.ovr3(p), 0) / team.length + (pairs.length ? pairs.reduce((x, y) => x + y, 0) / pairs.length : 0)));
};
FS.allianceGrid = (rows, opts) => {
  const o = opts || {};
  const grid = document.createElement('div'); grid.className = 'fp-draft';
  rows.forEach((row, i) => {
    const card = document.createElement('div'); card.className = 'fp-dcard' + (row.some((x) => (x || '').trim().toLowerCase() === (FS.me || '').toLowerCase()) ? ' me' : '') + (o.place && o.place(i) === 1 ? ' champ' : '');
    const h = document.createElement('div'); h.className = 'fp-dcard-h';
    const t = document.createElement('b'); t.textContent = 'Alliance ' + (i + 1); h.append(t);
    const pl = o.place ? o.place(i) : null; if (pl) { const s = document.createElement('span'); s.className = 'fp-dplace'; s.textContent = pl === 1 ? '🏆 Champions' : FS.ord(pl); h.append(s); }
    const ov = FS.allianceOvr(row.slice(0, 3)); if (ov != null) h.append(FS.heat(ov, true));
    card.append(h);
    FS.SLOTS.forEach((lab, s) => {
      const name = (row[s] || '').trim(); if (!o.edit && !name && s === 3) return;
      const r = document.createElement(o.edit ? 'label' : 'div'); r.className = 'fp-arow' + (o.next && o.next[0] === i && o.next[1] === s ? ' next' : '') + (s === 3 ? ' sub' : '');
      const sp = document.createElement('span'); sp.className = 'lab'; sp.textContent = lab; r.append(sp);
      const p = FS.find(name);
      if (o.edit) {
        const inp = document.createElement('input'); inp.type = 'text'; inp.value = name; inp.setAttribute('list', 'fs-names'); inp.autocomplete = 'off'; inp.spellcheck = false; inp.placeholder = o.next && o.next[0] === i && o.next[1] === s ? 'on the clock' : '';
        inp.setAttribute('aria-label', 'Alliance ' + (i + 1) + ' ' + lab);
        inp.addEventListener('change', () => { const q = FS.find(inp.value); FS.draft[i][s] = q ? q.player : inp.value.trim(); FS.redrawDraft(); });
        r.append(inp);
      } else {
        const n = document.createElement('span'); n.className = 'nm'; n.textContent = name || '—'; r.append(n);
      }
      if (p) { const v = document.createElement('span'); v.className = 'ov'; v.textContent = Math.round(FS.ovr3(p)); v.title = p.m3_skill != null ? '3v3 OVR' : 'Overall (no 3v3 OVR)'; r.append(v); }
      const note = o.note ? o.note(i, s) : null;
      if (note) { const nt = document.createElement('span'); nt.className = 'fp-verdict dot ' + note.cls; nt.textContent = note.text; nt.title = note.title || ''; r.append(nt); }
      card.append(r);
    });
    grid.append(card);
  });
  return grid;
};

/* Available: every driver in the pool not placed yet, best 3v3 OVR first; click to put them in the next open slot */
dash.draw('al-board', (el) => {
  el.replaceChildren();
  const pool = FS.alPoolSet(), taken = FS.takenSet(), placed = FS.draftNames(), manual = FS.takenSet(true);
  const q = (FS.alBoardQ || '').trim().toLowerCase();
  const all = FS.rows('players').filter((p) => p.overall != null && (!pool || pool.has(p.player))).sort((a, b) => FS.ovr3(b) - FS.ovr3(a) || (b.overall || 0) - (a.overall || 0));
  const rankOf = new Map(all.map((p, i) => [p.player, i + 1]));
  const free = all.filter((p) => !taken.has(p.player.toLowerCase()));
  document.querySelectorAll('#al-avail-n').forEach((x) => { x.textContent = free.length; });
  const list = document.createElement('div'); list.className = 'fp-board';
  const item = (p, out) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-dpick' + (out ? ' out' : '') + (p.player === FS.me ? ' me' : '');
    b.title = out ? 'Crossed out: click to put back' : 'Put ' + p.player + ' in the next open slot';
    const r = document.createElement('span'); r.className = 'rk'; r.textContent = rankOf.get(p.player);
    const n = document.createElement('span'); n.className = 'nm'; n.textContent = p.player;
    const s = document.createElement('span'); s.className = 'sm'; s.textContent = p.overall + ' overall';
    b.append(r, n, s, FS.heat(FS.ovr3(p), true));
    b.addEventListener('click', () => FS.boardClick(p.player));
    return b;
  };
  const shown = free.filter((p) => !q || p.player.toLowerCase().includes(q));
  shown.forEach((p) => list.append(item(p, false)));
  if (!shown.length) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = q ? 'No available driver matches.' : 'Nobody left.'; list.append(m); }
  const crossed = all.filter((p) => manual.has(p.player.toLowerCase()) && !placed.has(p.player.toLowerCase()) && (!q || p.player.toLowerCase().includes(q)));
  if (crossed.length) { const h = document.createElement('p'); h.className = 'fp-avail-sub'; h.textContent = 'Crossed out (' + crossed.length + ')'; list.append(h); crossed.forEach((p) => list.append(item(p, true))); }
  el.append(list);
  if (pool) { const miss = [...pool].filter((n) => !rankOf.has(n)).length; if (miss) { const m = document.createElement('p'); m.className = 'fs-muted sm'; m.textContent = miss + ' more drivers at this event have no ranked data, so they aren\'t listed.'; el.append(m); } }
});

/* Custom alliance selection: who's on the clock, then the 8 editable alliances */
dash.draw('al-draft', (el) => {
  el.replaceChildren();
  const nx = FS.draftNext();
  const clock = document.createElement('div'); clock.className = 'fp-clock';
  if (nx) {
    const [i, s] = nx; const lab = document.createElement('b'); lab.textContent = 'On the clock: Alliance ' + (i + 1) + ' · ' + FS.SLOTS[s].toLowerCase();
    clock.append(lab);
    const best = FS.draftBest(i, s, 4);
    if (best.length) { const t = document.createElement('span'); t.className = 'fs-muted'; t.textContent = 'Best available:'; clock.append(t); }
    for (const o of best) { const b = document.createElement('button'); b.type = 'button'; b.className = 'fp-chip'; b.textContent = o.p.player + ' ' + Math.round(o.ovr); b.title = 'Put ' + o.p.player + ' here'; b.addEventListener('click', () => { FS.draft[i][s] = o.p.player; FS.redrawDraft(); }); clock.append(b); }
  } else { const lab = document.createElement('b'); lab.textContent = 'Every captain and pick is filled.'; clock.append(lab); }
  el.append(clock, FS.allianceGrid(FS.draft, { edit: true, next: nx }));
});
/* Past events: each alliance pick vs the best driver still available at that moment */
dash.draw('al-review', (el) => {
  el.replaceChildren();
  const ev = FS.rows('events').find((e) => e.eventId === FS.alEv);
  if (!ev) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'No past events with alliances yet.'; el.append(m); return; }
  const A = {};
  for (const r of FS.rows('eventPlayoffs').filter((x) => x.eventId === ev.eventId)) for (const s of [r.sideA, r.sideB]) {
    const m = /Alliance (\d+):\s*(.*)/.exec(s || ''); if (m && !A[m[1]]) A[m[1]] = m[2].split(',').map((x) => x.trim()).filter(Boolean);
  }
  const nums = Object.keys(A).map(Number).sort((a, b) => a - b);
  if (!nums.length) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'This event has no playoff alliances recorded.'; el.append(m); return; }
  const there = new Set(FS.rows('eventQuals').filter((q) => q.eventId === ev.eventId).map((q) => q.player));
  nums.forEach((n) => A[n].forEach((x) => there.add(x)));
  const used = new Set(nums.map((n) => A[n][0]));
  const place = {}; for (const r of FS.rows('playerEvents').filter((x) => x.eventId === ev.eventId)) place[r.player] = r.place;
  const steps = [...nums.map((n) => [n, 1]), ...nums.slice().reverse().map((n) => [n, 2])].filter(([n, s]) => A[n][s]);
  const rows = []; let best = 0, known = 0, miss = null;
  for (const [n, s] of steps) {
    const al = A[n], chosen = al[s], partners = al.slice(0, s).map(FS.find).filter(Boolean);
    const opts = [...there].filter((x) => !used.has(x)).map(FS.find).filter(Boolean).map((p) => { const sc = FS.pickScore(p, partners); return { p, ovr: sc.ovr, score: sc.ovr + sc.bonus }; }).sort((a, b) => b.score - a.score);
    const c = opts.find((o) => o.p.player === chosen); const top = opts[0];
    let verdict, cls, better = '';
    if (!c) { verdict = 'No data'; cls = ''; }
    else {
      known++; const gap = top.score - c.score;
      if (top.p.player === chosen || gap <= 1.5) { verdict = 'Best pick'; cls = 'good'; best++; }
      else if (gap <= 4) { verdict = 'Good pick'; cls = 'ok'; }
      else { verdict = 'Better available'; cls = 'bad'; if (!miss || gap > miss.gap) miss = { gap, n, chosen, alt: top.p.player }; }
      if (top.p.player !== chosen) better = top.p.player + ' (' + Math.round(top.ovr) + ')';
    }
    rows.push({ n, s, chosen, ovr: c ? Math.round(c.ovr) : null, verdict, cls, better, rank: c ? opts.indexOf(c) + 1 : null });
    used.add(chosen);
  }
  const champ = nums.find((n) => place[A[n][0]] === 1);
  const sum = document.createElement('p');
  sum.textContent = (known ? best + ' of ' + known + ' picks were the best driver still available.' : '') + (miss ? ' Biggest miss: alliance ' + miss.n + ' took ' + miss.chosen + ' while ' + miss.alt + ' was still there.' : '') + (champ ? ' Champions: alliance ' + champ + ' (' + A[champ].join(', ') + ').' : ev.champion ? ' Champions: ' + ev.champion + '.' : '');
  const redo = document.createElement('button'); redo.type = 'button'; redo.className = 'fs-plain-btn'; redo.textContent = 'Redo this draft with the real captains';
  redo.addEventListener('click', () => { const sel = document.getElementById('al-pool'); if (sel) { sel.value = ev.eventId; sel.dispatchEvent(new Event('change')); } const d = document.querySelector('[data-draw="al-draft"]'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  el.append(sum, redo);
  /* Alliances and how they finished */
  // Subs (backups) aren't in the playoff line-ups; match each to the alliance that finished in the same place, when that's unique
  const maxN = Math.max(8, ...nums);
  const real = Array.from({ length: maxN }, (_, i) => (A[i + 1] || []).slice(0, 3).concat(['', '', '']).slice(0, 3).concat(['']));
  for (const r of FS.rows('playerEvents').filter((x) => x.eventId === ev.eventId && x.role === 'backup' && x.place)) {
    const same = nums.filter((n) => place[A[n][0]] === r.place); if (same.length === 1) real[same[0] - 1][3] = r.player;
  }
  const verdictAt = {}; rows.forEach((r) => { verdictAt[(r.n - 1) + '|' + r.s] = r; });
  el.append(FS.allianceGrid(real, {
    place: (i) => (A[i + 1] ? place[A[i + 1][0]] || null : null),
    note: (i, s) => { const r = verdictAt[i + '|' + s]; if (!r || !r.cls) return null; return { cls: r.cls, text: r.cls === 'good' ? '✓' : r.cls === 'ok' ? '~' : '!', title: r.verdict + (r.better ? ' · best still available: ' + r.better : '') }; }
  }));
  const key = document.createElement('p'); key.className = 'fs-muted sm'; key.innerHTML = '<span class="fp-verdict dot good">✓</span> best pick &nbsp; <span class="fp-verdict dot ok">~</span> good pick &nbsp; <span class="fp-verdict dot bad">!</span> a better driver was still available (details in the table)';
  el.append(key);
  const wrap = document.createElement('div'); wrap.className = 'fs-wrap';
  const tbl = document.createElement('table'); tbl.className = 'fs-mini';
  tbl.innerHTML = '<thead><tr><th class="n">Pick</th><th>Alliance</th><th>Picked</th><th class="n">3v3 OVR</th><th>Verdict</th><th>Best still available</th></tr></thead>';
  const tb = document.createElement('tbody');
  rows.forEach((r, i) => {
    const tr = document.createElement('tr');
    const td = (v, c) => { const x = document.createElement('td'); if (c) x.className = c; if (v instanceof Node) x.append(v); else x.textContent = v == null ? '—' : v; tr.append(x); };
    td(i + 1, 'n'); td(r.n + ' · ' + (r.s === 1 ? '1st pick' : '2nd pick')); td(r.chosen); td(r.ovr, 'n');
    const v = document.createElement('span'); v.className = 'fp-verdict ' + r.cls; v.textContent = r.verdict + (r.rank && r.rank > 1 ? ' (#' + r.rank + ')' : ''); td(v);
    td(r.better || (r.cls === 'good' ? 'They were' : '—'));
    tb.append(tr);
  });
  tbl.append(tb); wrap.append(tbl); el.append(wrap);
});

/* Suggestions: sent to the form inbox set in js/config.js on the website. */
FS.SITE = window.FP_SITE || 'https://firstpicks.netlify.app/';
FS.sg = FS.sg || { state: 'idle' };
dash.draw('suggest-status', (el) => {
  el.replaceChildren();
  const s = FS.sg.state;
  if (!window.FP_CONFIG) {
    el.append('Suggestions are sent from the First Pick website: ');
    const a = document.createElement('a'); a.href = FS.SITE + '#suggestions'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = FS.SITE.replace(/^https:\/\//, '').replace(/\/$/, '');
    el.append(a);
    return;
  }
  el.textContent = s === 'sending' ? 'Sending…'
    : s === 'sent' ? 'Thanks, your suggestion was sent.'
    : s === 'empty' ? 'Write a suggestion first.'
    : s === 'setup' ? 'Suggestions aren\'t switched on yet. Check back soon.'
    : s === 'error' ? 'That didn\'t send. Check your connection and try again.'
    : '';
});
FS.sendSuggestion = async (form) => {
  const val = (id) => ((form.querySelector('#' + id) || {}).value || '').trim();
  if (val('sg-trap')) { FS.sg.state = 'sent'; dash.draw('suggest-status'); return; }
  if (!window.FP_CONFIG) return;
  if (!val('sg-msg')) { FS.sg.state = 'empty'; dash.draw('suggest-status'); return; }
  const endpoint = (window.FP_CONFIG.suggestionsEndpoint || '').trim();
  const netlify = endpoint === 'netlify';
  if (!netlify && !/^https:\/\//.test(endpoint)) { FS.sg.state = 'setup'; dash.draw('suggest-status'); return; }
  FS.sg.state = 'sending'; dash.draw('suggest-status');
  form.querySelectorAll('#sg-send').forEach((b) => { b.disabled = true; });
  try {
    const fields = { username: val('sg-name'), type: val('sg-type'), message: val('sg-msg') };
    // Suggestions go to the Netlify Forms inbox. On the Netlify site itself that's "/"; from GitHub Pages the form is
    // posted across to the Netlify site (the reply can't be read cross-site, so a sent request counts as sent).
    const onNetlify = /netlify\.app$/.test(location.hostname);
    const res = netlify
      ? await fetch(onNetlify ? '/' : 'https://firstpicks.netlify.app/', { method: 'POST', mode: onNetlify ? 'same-origin' : 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ 'form-name': 'suggestions', ...fields }).toString() }).then((r) => (r.type === 'opaque' ? { ok: true } : r))
      : await fetch(endpoint, { method: 'POST', headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, _subject: 'First Pick suggestion: ' + fields.type }) });
    FS.sg.state = res.ok ? 'sent' : 'error';
    if (res.ok) form.querySelectorAll('#sg-msg').forEach((t) => { t.value = ''; });
  } catch (e) { FS.sg.state = 'error'; }
  form.querySelectorAll('#sg-send').forEach((b) => { b.disabled = false; });
  dash.draw('suggest-status');
};

dash.draw('smurfs', (tb) => {
  tb.replaceChildren();
  for (const s of FS.rows('excluded')) {
    const tr = document.createElement('tr'); tr.setAttribute('data-key', encodeURIComponent(s.player));
    const td = (v, n) => { const c = document.createElement('td'); c.textContent = v == null ? '—' : v; if (n) c.className = 'n'; tr.append(c); };
    td(s.player); td(s.hoursPlayed, 1); td(s.accountAgeDays, 1); td(s.bestRating == null ? null : FS.fmt(s.bestRating), 1); td(s.rankedGames, 1); td(s.reason);
    tb.append(tr);
  }
});

/* Tournaments */
dash.draw('t-you', (el) => {
  const t = FS.rows('tournament').find((r) => r.player === FS.me);
  el.replaceChildren();
  if (!t) { el.classList.toggle('dash-skeleton', dash.data('tournament').status === 'loading'); if (dash.data('tournament').status === 'ok') el.textContent = FS.me ? FS.me + ' did not play in the last 3 official tournaments.' : 'Type your FRSim username at the top to see your tournament card here.'; return; }
  el.classList.remove('dash-skeleton');
  el.append(FS.nameBlock('Your tournaments', t.player));
  FS.big(el, FS.modern ? 'Tournament OVR' : 'Tournament power', t.tournamentPower == null ? '—' : String(t.tournamentPower),
    t.tournamentRank == null ? '' : '#' + t.tournamentRank, 'tournamentPower', t.player, 'tournament');
  FS.big(el, 'Titles', String(t.titles), t.events + (t.events === 1 ? ' event' : ' events') + ' · ' + t.points + ' points', 'titles', t.player, 'tournament');
  FS.big(el, 'Playoffs', t.playoffWins + '-' + t.playoffLosses, 'quals ' + t.qualWins + '-' + t.qualLosses, 'playoffWins', t.player, 'tournament');
  const dl = document.createElement('dl'); dl.className = 'fs-kv';
  const row = (a, b) => { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; dl.append(dt, dd); };
  row('Roles', t.captain + ' captain · ' + t.firstPick + ' 1st pick · ' + t.secondPick + ' 2nd pick');
  row('Best win', t.bestWin || '—'); row('Clutch / upset wins', t.clutchWins + ' / ' + t.upsetWins); row('Comebacks', String(t.comebackSeries)); row('Best qual rank', t.bestQualRank || '—');
  const more = document.createElement('details'); more.className = 'fp-built fp-wide';
  const sum = document.createElement('summary'); sum.textContent = 'Roles and highlights';
  more.append(sum, dl); el.append(more);
});

FS.AWARDS = [
  ['titles', 'Most titles', 'Events won.', (r) => FS.plural(r.titles, 'title') + ' · ' + FS.plural(r.events, 'event')],
  ['captainTitles', 'Best captains', 'Titles won as alliance captain.', (r) => r.captainTitles + ' as captain'],
  ['firstPickTitles', 'Best 1st picks', 'Titles won as the first pick.', (r) => r.firstPickTitles + ' as 1st pick'],
  ['secondPickTitles', 'Best 2nd picks', 'Titles won as the second pick.', (r) => r.secondPickTitles + ' as 2nd pick'],
  ['comebackSeries', 'Comeback kings', 'Series won after losing game 1.', (r) => FS.plural(r.comebackSeries, 'comeback')],
  ['lowerBracketWins', 'Lower bracket runs', 'Wins after dropping to the lower bracket.', (r) => FS.plural(r.lowerBracketWins, 'win') + ' · ' + FS.plural(r.lowerBracketTitles, 'title')],
  ['clutchWins', 'Clutch', 'Wins decided by under 3% of the score.', (r) => FS.plural(r.clutchWins, 'clutch win')],
  ['upsetWins', 'Giant slayers', 'Wins as the underdog.', (r) => FS.plural(r.upsetWins, 'upset')],
  ['playoffWins', 'Playoff machines', 'Most playoff match wins.', (r) => r.playoffWins + '-' + r.playoffLosses],
  ['avgOppStrength', 'Toughest schedule', 'Strongest average opponents (3+ events).', (r) => FS.fmt(r.avgOppStrength) + ' avg opponent'],
  ['pointsPerEvent', 'Best per event', 'Most points per event (3+ events).', (r) => r.pointsPerEvent + ' per event']
];
dash.draw('t-awards', (el) => {
  const T = FS.rows('tournament');
  el.replaceChildren();
  if (!T.length) { el.classList.toggle('dash-skeleton', dash.data('tournament').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  const cards = [];
  for (const [f, title, desc, fmt] of FS.AWARDS) {
    const pool = (f === 'avgOppStrength' || f === 'pointsPerEvent') ? T.filter((r) => r.events >= 3) : T;
    const top = pool.filter((r) => r[f] != null && r[f] > 0).sort((a, b) => b[f] - a[f] || b.points - a.points).slice(0, 10);
    const c = document.createElement('div'); c.className = 'fs-award'; c.id = 'award-' + f;
    const h = document.createElement('h3'); h.textContent = title;
    const p = document.createElement('p'); p.textContent = desc;
    const l = document.createElement('div'); l.className = 'fs-list';
    c.append(h, p, l); el.append(c); cards.push(c);
    FS.moreList(l, top.map((r, i) => [(i + 1) + '. ' + r.player + (r.player === FS.me ? ' (you)' : ''), fmt(r)]), 3, 'Show top ' + top.length);
  }
  // Four cards in view; the rest open with one button and stay open across redraws
  if (cards.length > 4) {
    cards.slice(4).forEach((c) => { c.hidden = !FS.allAwards; });
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fs-plain-btn fp-allawards';
    const label = () => { b.textContent = FS.allAwards ? 'Show fewer standouts' : 'Show all ' + cards.length + ' standouts'; b.setAttribute('aria-expanded', String(!!FS.allAwards)); };
    b.addEventListener('click', () => { FS.allAwards = !FS.allAwards; cards.slice(4).forEach((c) => { c.hidden = !FS.allAwards; }); label(); });
    label(); el.append(b);
  }
});

/* Tournament board columns. Only the Tournament OVR shows at first (the rest don't count toward it); "Show all stats"
   opens the others in labeled groups. [field, label, kind]: kind 'text' is shown as is, 'fmt' with thousands. */
FS.TCOLS = () => [
  [null, [['tournamentRank', '#'], ['player', 'Driver', 'text'], ['tournamentPower', 'Tournament OVR', 'skill']]],
  ['Events', [...(FS.modern ? [] : [['eventScore', 'Event score']]), ['events', 'Events'], ['titles', 'Titles'], ['finals', 'Finals'], ['top4', 'Top 4'], ['points', 'Points']]],
  ['Qualifications', [['qualWins', 'Qual W'], ['qualLosses', 'Qual L'], ['qualSos', 'Qual SOS'], ['bestQualRank', 'Best qual rank', 'text']]],
  ['Playoffs', [['playoffWins', 'Playoff W'], ['playoffLosses', 'Playoff L'], ['playoffSos', 'Playoff SOS']]],
  ['Roles', [['captain', 'As captain'], ['firstPick', 'As 1st pick'], ['secondPick', 'As 2nd pick'], ['captainTitles', 'Captain titles'], ['firstPickTitles', '1st pick titles'], ['secondPickTitles', '2nd pick titles']]],
  ['Highlights', [['comebackSeries', 'Comebacks'], ['lowerBracketWins', 'Lower bracket W'], ['lowerBracketTitles', 'Lower bracket titles'], ['clutchWins', 'Clutch W'], ['upsetWins', 'Upset W'], ['avgOppStrength', 'Avg opponent', 'fmt']]],
  ['Ranked', [['overall', 'Ranked OVR']]]
];
FS.setupTournamentColumns = () => {
  const table = document.querySelector('table[data-sort-draw="t-body"]'); if (!table) return;
  const [groups, cols] = table.querySelectorAll('thead tr');
  FS.tcols = [];
  FS.TCOLS().forEach(([group, list], gi) => {
    const g = document.createElement('th'); g.colSpan = list.length; g.textContent = group || ''; g.dataset.helpDone = '1';
    if (gi) g.className = 'gs'; groups.append(g);
    list.forEach(([field, label, kind], i) => {
      const th = document.createElement('th'); th.scope = 'col'; th.dataset.field = field; th.textContent = label;
      th.className = [kind === 'text' || kind === 'skill' ? '' : 'n', gi ? 'x' : '', gi && !i ? 'gs' : ''].filter(Boolean).join(' ');
      if (field === 'tournamentRank') th.setAttribute('aria-sort', 'ascending');
      cols.append(th); FS.tcols.push([field, kind, gi && !i]);
    });
  });
};
FS.tpick = (name) => {
  FS.tsel = name; dash.draw('t-detail'); dash.draw('t-body');
  const s = document.getElementById('t-scout'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
dash.draw('t-body', (tb) => {
  const D = dash.data('tournament');
  tb.replaceChildren();
  if (D.status !== 'ok') return;
  const q = (FS.tq || '').toLowerCase();
  const rows = FS.sorted(D.data.filter((r) => !q || r.player.toLowerCase().includes(q)), 't-body', 'tournamentRank', 'asc');
  for (const r of rows) {
    const tr = document.createElement('tr');
    tr.setAttribute('data-key', encodeURIComponent(r.player));
    if (r.player === FS.me) tr.classList.add('me');
    if (r.player === FS.tsel) tr.classList.add('sel');
    for (const [f, kind, start] of FS.tcols) {
      const c = document.createElement('td'); const v = r[f];
      if (kind === 'skill') { const w = document.createElement('span'); w.className = 'fs-sk'; w.append(FS.heat(v, true), FS.avgBar(v, FS.color(r))); c.append(w); }
      else c.textContent = v == null || v === '' ? '—' : kind === 'fmt' ? FS.fmt(v) : v;
      c.className = [kind === 'text' || kind === 'skill' ? '' : 'n', start ? 'gs' : ''].filter(Boolean).join(' ');
      tr.append(c);
    }
    tr.addEventListener('click', () => FS.tpick(r.player));
    tb.append(tr);
  }
  FS.colmark(tb);
});

dash.draw('t-detail', (el) => {
  const t = FS.rows('tournament').find((r) => r.player === FS.tsel) || FS.rows('tournament').find((r) => r.tournamentRank === 1);
  el.replaceChildren();
  if (!t) { el.classList.toggle('dash-skeleton', dash.data('tournament').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  const head = document.createElement('div'); head.className = 'fs-you-top';
  head.append(FS.nameBlock(t.player === FS.me ? 'Tournament profile · you' : 'Tournament profile', t.player));
  const sample = FS.modern ? (t.ovrGames ? ' · ' + t.ovrGames + ' results' : '') +
    (t.ovrScoringGames ? ' · ' + t.ovrScoringGames + ' games with robot-adjusted scoring' : '') : ' · event score ' + t.eventScore;
  FS.big(head, FS.modern ? 'Tournament OVR' : 'Tournament power', t.tournamentPower == null ? '—' : String(t.tournamentPower),
    t.tournamentRank == null ? '' : '#' + t.tournamentRank + sample, 'tournamentPower', t.player, 'tournament');
  FS.big(head, 'Titles', String(t.titles), t.finals + ' finals · ' + t.top4 + ' top 4', 'titles', t.player, 'tournament');
  FS.big(head, 'Playoffs', t.playoffWins + '-' + t.playoffLosses, 'quals ' + t.qualWins + '-' + t.qualLosses, 'playoffWins', t.player, 'tournament');
  const al = document.createElement('div'); al.className = 'fs-list';
  const bl = document.createElement('div'); bl.className = 'fs-list';
  const cl = document.createElement('div'); cl.className = 'fs-list';
  const evWrap = document.createElement('div'); evWrap.className = 'fs-head';
  const wrap = document.createElement('div'); wrap.className = 'fs-wrap';
  const tbl = document.createElement('table'); tbl.className = 'fs-mini';
  const events = FS.rows('playerEvents').filter((x) => x.player === t.player).sort((x, y) => String(y.date).localeCompare(String(x.date)));
  const stats = [
    ['playoffOwnPoints', 'Playoff points / game'],
    ['playoffScoringShare', 'Share of final alliance score']
  ].filter(([field]) => events.some((row) => row[field] != null));
  const hr = document.createElement('tr');
  const columns = [['Date'], ['Event'], ['Role'], ['Qual rank', 1], ['Quals', 1], ['Playoffs', 1], ['Place', 1], ['SOS', 1], ['Points', 1]];
  columns.push(...stats.map(([, label]) => [label, 1]));
  for (const [txt, n] of columns) { const th = document.createElement('th'); th.textContent = txt; if (n) th.className = 'n'; hr.append(th); }
  const thd = document.createElement('thead'); thd.append(hr);
  const tb = document.createElement('tbody');
  const ROLE = { captain: 'Captain', first: '1st pick', second: '2nd pick', backup: 'Backup', member: 'Member', 'super finals': 'Super finals' };
  for (const e of events) {
    const tr = document.createElement('tr');
    const cell = (v, n) => { const cc = document.createElement('td'); cc.textContent = v == null ? '—' : v; if (n) cc.className = 'n'; tr.append(cc); };
    cell(e.date); cell(e.event); cell(ROLE[e.role] || e.role); cell(e.qualRank ? '#' + e.qualRank : null, 1);
    cell(e.qualWins != null && (e.qualWins + e.qualLosses) ? e.qualWins + '-' + e.qualLosses : null, 1); cell(e.playoffWins != null && (e.playoffWins + e.playoffLosses) ? e.playoffWins + '-' + e.playoffLosses : null, 1);
    cell(e.place ? '#' + e.place + ' of ' + e.teams : null, 1); cell(e.sos ? FS.fmt(e.sos) : null, 1); cell(e.points, 1);
    for (const [field] of stats) cell(e[field] != null && field === 'playoffScoringShare' ? e[field] + '%' : e[field], 1);
    tb.append(tr);
  }
  tbl.append(thd, tb); wrap.append(tbl);
  const note = document.createElement('p'); note.className = 'fs-muted'; note.textContent = '★ marks an official event.';
  evWrap.append(wrap, note);
  // Events first; roles, highlights and people are one click away
  el.append(head, FS.tabs('t-scout', 'More about ' + t.player, [['Events', evWrap], ['Roles', al], ['Highlights', bl], ['People', cl]]));
  const role = (events, titles, wins) => FS.plural(events, 'event') + ' · ' + FS.plural(titles, 'title') + ' · ' + FS.plural(wins, 'win');
  FS.list(al, [['Captain', role(t.captain, t.captainTitles, t.captainWins)], ['1st pick', role(t.firstPick, t.firstPickTitles, t.firstPickWins)], ['2nd pick', role(t.secondPick, t.secondPickTitles, t.secondPickWins)], ['Backup', FS.plural(t.backup, 'event')]]);
  FS.list(bl, [['Best win', t.bestWin || '—'], ['Comebacks', String(t.comebackSeries)], ['Lower bracket', FS.plural(t.lowerBracketWins, 'win') + ' · ' + FS.plural(t.lowerBracketTitles, 'title')], ['Clutch wins', String(t.clutchWins)], ['Upset wins', String(t.upsetWins)], ['Avg opponent', t.avgOppStrength == null ? '—' : FS.fmt(t.avgOppStrength)], ['Best qual rank', t.bestQualRank || '—']]);
  FS.list(cl, [['Best teammate', t.bestEventTeammate ? t.bestEventTeammate + ' (' + t.bestEventTeammateRec + ')' : '—'], ['Best matchup', t.bestEventMatchup ? t.bestEventMatchup + ' (' + t.bestEventMatchupRec + ')' : '—'], ['Toughest matchup', t.toughestEventMatchup ? t.toughestEventMatchup + ' (' + t.toughestEventMatchupRec + ')' : '—']]);
});

/* Event results: pick an event, see its qualification standings and playoff series */
dash.draw('ev-pick', (sel) => {
  const E = FS.rows('events').slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(a.event).localeCompare(String(b.event)));
  sel.replaceChildren(...E.map((e) => new Option(e.event + ' (' + e.date + ')', e.eventId)));
  if (!FS.evSel || !E.some((e) => e.eventId === FS.evSel)) FS.evSel = (E.find((e) => e.quals > 0) || E[0] || {}).eventId;
  sel.value = FS.evSel || '';
  sel.onchange = () => { FS.evSel = sel.value; dash.draw('ev-quals'); dash.draw('ev-playoffs'); };
});
dash.draw('ev-quals', (tb) => {
  tb.replaceChildren();
  const rows = FS.rows('eventQuals').filter((r) => r.eventId === FS.evSel).sort((a, b) => a.rank - b.rank);
  if (!rows.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 10; td.className = 'fs-muted'; td.textContent = 'No qualification matches in this event.'; tr.append(td); tb.append(tr); return; }
  const dif = rows.map((r) => r.difficulty).filter((x) => x != null).sort((a, b) => a - b); const dhi = dif[Math.floor(dif.length * 0.75)], dlo = dif[Math.floor(dif.length * 0.25)];
  for (const r of rows) {
    const tr = document.createElement('tr'); tr.setAttribute('data-key', encodeURIComponent(r.player)); if (r.player === FS.me) tr.classList.add('me');
    const td = (v, n) => { const c = document.createElement('td'); c.textContent = v == null ? '—' : v; if (n) c.className = 'n'; tr.append(c); return c; };
    td(r.rank, 1); td(r.player); td(r.wins + '-' + r.losses + (r.ties ? '-' + r.ties : ''), 1); td(r.avgRp, 1); td(FS.fmt(r.avgScore), 1);
    td(r.ownPoints, 1); td(FS.fmt(r.strength), 1);
    td(r.sos == null ? null : FS.fmt(r.sos), 1); td(r.partners == null ? null : FS.fmt(r.partners), 1);
    const s = td(r.difficulty == null ? null : (r.difficulty > 0 ? '+' : '') + r.difficulty, 1);
    if (r.difficulty != null) s.classList.add(r.difficulty >= dhi ? 'fs-hard' : r.difficulty <= dlo ? 'fs-easy' : 'fs-mid');
    tb.append(tr);
  }
});
dash.draw('ev-playoffs', (tb) => {
  tb.replaceChildren();
  /* Bracket view: one column per bracket (upper, lower, finals), one card per series.
     The winning alliance's row is lit; blue/red edges follow FRC alliance colors. */
  const rows = FS.rows('eventPlayoffs').filter((r) => r.eventId === FS.evSel);
  if (!rows.length) { const p = document.createElement('p'); p.className = 'fs-muted'; p.textContent = 'No playoff results for this event.'; tb.append(p); return; }
  const cols = [['Upper', 'Upper bracket'], ['Lower', 'Lower bracket'], ['Finals', 'Finals']];
  for (const [key, title] of cols) {
    const list = rows.filter((r) => r.bracket === key); if (!list.length) continue;
    const col = document.createElement('div'); col.className = 'fp-bcol';
    const h = document.createElement('h4'); h.textContent = title; col.append(h);
    for (const r of list) {
      const card = document.createElement('article'); card.className = 'fp-match';
      const head = document.createElement('div'); head.className = 'fp-mhead';
      const rd = document.createElement('span'); rd.textContent = r.round; head.append(rd);
      if (r.upset) { const u = document.createElement('span'); u.className = 'fs-badge'; u.textContent = 'Upset'; head.append(u); }
      card.append(head);
      const games = String(r.score || '').split(' / ').map((g) => g.split('-').map(Number));
      const side = (txt, strength, idx, color) => {
        const [name, members] = txt.split(/:\s*/);
        const won = r.winner === name;
        const row = document.createElement('div'); row.className = 'fp-side ' + color + (won ? ' won' : '');
        if ((members || '').split(/,\s*/).includes(FS.me)) row.classList.add('me');
        const who = document.createElement('div'); who.className = 'fp-who';
        const nm = document.createElement('b'); nm.textContent = name;
        const mem = document.createElement('span'); mem.textContent = members || '';
        who.append(nm, mem);
        if (r.breakdownGames) {
          const phase = document.createElement('span');
          const [auto, tele] = idx === 0 ? [r.autoA, r.teleA] : [r.autoB, r.teleB];
          phase.textContent = 'Avg alliance points · ' + auto + ' auto · ' + tele + ' teleop';
          who.append(phase);
        }
        const sc = document.createElement('div'); sc.className = 'fp-score';
        sc.textContent = games.map((g) => (g[idx] == null || isNaN(g[idx]) ? '' : FS.fmt(g[idx]))).join('  ');
        const st = document.createElement('div'); st.className = 'fp-str'; st.textContent = FS.fmt(strength); st.title = 'Average rating';
        row.append(who, st, sc); return row;
      };
      card.append(side(r.sideA, r.strengthA, 0, 'blue'), side(r.sideB, r.strengthB, 1, 'red'));
      col.append(card);
    }
    tb.append(col);
  }
});
dash.draw('t-events-note', (el) => {
  const m = FS.meta();
  const ev = m && m.lastEvents ? m.lastEvents.map((e) => e.name.replace(/^FRS (PRESENTS|OFFICAL|OFFICIAL):\s*/i, '')).join(' · ') : '';
  el.textContent = ev ? 'Last 3 official events: ' + ev : 'Last 3 official events';
});

/* Update timer: last refresh and countdown to the next one */
dash.draw('update-timer', (el) => {
  const m = FS.meta();
  const si = FS.seasonInfo(), selId = (window.FP_SEASON_SEL || {}).id;
  if (si.status === 'ended' && selId !== 'all') { el.replaceChildren(); el.append('Final standings · ' + (si.name || 'This season') + ' ended' + (si.ended ? ' ' + d3.utcFormat('%b %-d')(new Date(si.ended + 'T00:00:00Z')) : '')); return; }
  if (!m || !m.lightAt) { el.textContent = 'Stats snapshot'; return; }
  const last = new Date(m.lightAt), every = (m.lightEveryMinutes || 60) * 6e4;
  const next = new Date(last.getTime() + every), now = Date.now();
  const ago = Math.max(0, Math.round((now - last) / 6e4));
  const left = next - now;
  const pad = (n) => String(n).padStart(2, '0');
  el.replaceChildren();
  const dot = document.createElement('span'); dot.className = 'fs-live' + (left < -15 * 6e4 ? ' late' : ''); el.append(dot);
  el.append('Updated ' + (ago < 1 ? 'just now' : ago < 60 ? ago + ' min ago' : Math.round(ago / 60) + ' h ago'));
  const n = document.createElement('b');
  const mins = Math.floor(left / 6e4);
  n.textContent = left <= 0 ? ' · update due now' : ' · next update in ' + (mins >= 60 ? Math.floor(mins / 60) + ' h ' + pad(mins % 60) + ' min' : mins + ':' + pad(Math.floor((left % 6e4) / 1000)));
  el.append(n);
  if (si.ends && si.status === 'live') el.append(' · ' + (si.name || 'season') + ' ends ' + d3.utcFormat('%b %-d')(new Date(si.ends + 'T00:00:00Z')));
});
if (!FS.timer) FS.timer = setInterval(() => dash.draw('update-timer'), 1000);

dash.draw('ev-body', (tb) => {
  const D = dash.data('events');
  tb.replaceChildren();
  if (D.status !== 'ok') return;
  for (const e of FS.sorted(D.data, 'ev-body', 'date', 'desc')) {
    const tr = document.createElement('tr');
    tr.setAttribute('data-key', encodeURIComponent(e.eventId));
    const td = (v, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = v == null || v === '' ? '—' : v; tr.append(c); };
    td(e.date); td(e.event); td(e.game); td(e.mode); td(e.official ? 'Yes' : 'No'); td(e.teams, 'n'); td(FS.fmt(e.fieldStrength), 'n'); td(e.weight + 'x', 'n'); td(e.champion); td(e.championFromLower ? 'Yes' : 'No');
    tb.append(tr);
  }
  FS.colmark(tb);
});

/* Predictor */
dash.draw('names', (dl) => {
  const names = new Set([...FS.rows('players').map((p) => p.player), ...FS.rows('tournament').map((t) => t.player)]);
  dl.replaceChildren(...[...names].sort((a, b) => a.localeCompare(b)).map((n) => new Option(n)));
});
FS.lookup = (name, manual) => {
  const P = FS.rows('players'), T = FS.rows('tournament');
  const k = 'm' + FS.pmode + '_';
  const lc = name.trim().toLowerCase();
  const p = P.find((x) => x.player.toLowerCase() === lc);
  const t = T.find((x) => x.player.toLowerCase() === lc);
  let rating = null, src = '', skill = FS.unrated(), strength = null, pen = 0;
  if (p) {
    pen = p.inactivityPenalty || 0;
    if (p[k + 'rating'] != null && p[k + 'games'] >= 5) { rating = p[k + 'rating']; src = FS.pmode + 'v' + FS.pmode + ' rating'; }
    else { rating = Math.max(p.m1_rating || 0, p.m2_rating || 0, p.m3_rating || 0); src = 'best rating in another mode'; }
    skill = p[k + 'skill'] ?? p.overall ?? FS.unrated();
    strength = p[k + 'strength'];
  }
  if (manual) { rating = manual; src = 'your rating'; }
  if (rating == null) { rating = 1000; src = t ? 'tournament driver, assumed 1,000' : 'not found, assumed 1,000'; }
  rating -= 8 * pen;
  if (strength == null) strength = (rating - 1350) / 300;
  return { name: p ? p.player : (t ? t.player : name.trim()), found: !!(p || t), rating, skill, strength, src, pen };
};
// What the predictor mixes: OVR and FRSim rating, as a recipe bar
dash.draw('predmix', (el) => { el.replaceChildren(FS.mix([['Mode OVR', FS.PRED_W.ovr, 'a'], ['FRSim rating', FS.PRED_W.rating, 'g']])); });
dash.draw('predict', (el) => {
  el.replaceChildren();
  if (dash.data('players').status !== 'ok') { el.classList.toggle('dash-skeleton', dash.data('players').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  const side = (s) => { const out = []; for (let i = 1; i <= FS.pmode; i++) { const n = (document.getElementById('p' + s + i) || {}).value || ''; const r = Number((document.getElementById('r' + s + i) || {}).value) || null; if (n.trim() || r) out.push(FS.lookup(n || 'Unnamed', r)); } return out; };
  const A = side('a'), B = side('b');
  const pc = document.getElementById('pred-curve');
  if (A.length < FS.pmode || B.length < FS.pmode) { if (pc) FS.predCurve(pc, 0, null, FS.pmode); const p = document.createElement('p'); p.className = 'fs-muted'; p.textContent = 'Fill in ' + FS.pmode + (FS.pmode === 1 ? ' driver' : ' drivers') + ' on each side to see a prediction.'; el.append(p); return; }
  const avg = (a, f) => a.reduce((s, x) => s + x[f], 0) / a.length;
  const dR = avg(A, 'rating') - avg(B, 'rating');
  const dK = avg(A, 'skill') - avg(B, 'skill');
  const pa = FS.predictP(dR, dK, FS.pmode);
  const pct = Math.round(pa * 100);
  if (pc) FS.predCurve(pc, dR, dK, FS.pmode);
  const names = (a) => a.map((x) => x.name).join(' + ');
  const odds = document.createElement('div'); odds.className = 'fs-odds';
  const mk = (label, v, color, align) => { const d = document.createElement('div'); d.className = 'fs-big'; d.style.textAlign = align; const k = document.createElement('span'); k.className = 'k'; k.textContent = label; const vv = document.createElement('span'); vv.className = 'v'; vv.textContent = v + '%'; vv.style.color = color; const s = document.createElement('span'); s.className = 's'; s.textContent = label === 'Blue' ? names(A) : names(B); d.append(k, vv, s); return d; };
  odds.append(mk('Blue', pct, 'var(--ei-blue)', 'left'), mk('Red', 100 - pct, 'var(--ei-red)', 'right'));
  const split = document.createElement('div'); split.className = 'fs-split'; split.setAttribute('role', 'img'); split.setAttribute('aria-label', 'Blue ' + pct + '%, Red ' + (100 - pct) + '%');
  const ba = document.createElement('div'); ba.style.width = pct + '%'; ba.style.background = 'var(--ei-blue)'; ba.textContent = pct >= 12 ? 'Blue ' + pct + '%' : '';
  const bb = document.createElement('div'); bb.style.width = (100 - pct) + '%'; bb.style.background = 'var(--ei-red)'; bb.style.justifyContent = 'flex-end'; bb.textContent = 100 - pct >= 12 ? 'Red ' + (100 - pct) + '%' : '';
  split.append(ba, bb);
  const verdict = document.createElement('p'); verdict.className = 'fs-verdict';
  const fav = pa >= 0.5 ? names(A) : names(B), fp = Math.max(pct, 100 - pct);
  const one = FS.pmode === 1;
  verdict.textContent = fp < 55 ? 'Coin flip. Either side can take it.' : fp < 65 ? fav + (one ? ' is a slight favorite.' : ' are slight favorites.') : fp < 80 ? fav + (one ? ' is a clear favorite.' : ' are clear favorites.') : fav + ' should win this most of the time.';
  const dl = document.createElement('dl'); dl.className = 'fs-kv';
  const row = (a, b) => { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; dl.append(dt, dd); };
  const r1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  row(one ? 'Mode OVR' : 'Average Mode OVR', 'Blue ' + r1(avg(A, 'skill')) + ', Red ' + r1(avg(B, 'skill')));
  row(one ? 'Rating' : 'Average rating', 'Blue ' + FS.fmt(Math.round(avg(A, 'rating'))) + ', Red ' + FS.fmt(Math.round(avg(B, 'rating'))));
  const who = document.createElement('div'); who.className = 'fs-list';
  const plain = FS.pmode + 'v' + FS.pmode + ' rating';
  const line = (x) => 'OVR ' + r1(x.skill) + ', rating ' + FS.fmt(Math.round(x.rating)) + (x.src && x.src !== plain ? ' (' + x.src + ')' : '') + (x.pen ? ', lowered for time off' : '');
  FS.list(who, [...A.map((x) => ['Blue · ' + x.name, line(x)]), ...B.map((x) => ['Red · ' + x.name, line(x)])]);
  // In 1v1 the two rows above already say it all, unless a driver's rating needs a note
  const noted = [...A, ...B].some((x) => (x.src && x.src !== plain) || x.pen);
  el.append(odds, split, verdict, dl, ...(one && !noted ? [] : [who]));
});

/* Controls */
/* Top bar: plain buttons switch views; dropdown buttons open their menu; menu items jump to a view or sub-view */
document.querySelectorAll('#fs-nav [data-view]:not(.fp-ddbtn)').forEach((btn) => btn.addEventListener('click', () => FS.go(btn.getAttribute('data-view'))));
document.querySelectorAll('#fs-nav .fp-ddbtn').forEach((btn) => btn.addEventListener('click', (e) => {
  e.stopPropagation();
  const dd = btn.closest('.fp-dd'); const open = !dd.classList.contains('open');
  FS.closeMenus(); dd.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open));
  if (open) { const first = dd.querySelector('[data-go]'); if (first) first.focus(); }
}));
document.querySelectorAll('#fs-nav [data-go]').forEach((b) => b.addEventListener('click', () => FS.go(b.getAttribute('data-go'))));
document.addEventListener('click', (e) => { if (!e.target.closest('.fp-dd')) FS.closeMenus(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') FS.closeMenus(); });
document.querySelectorAll('#fs-tsub button').forEach((b) => b.addEventListener('click', () => FS.tshow(b.getAttribute('data-tsub'))));
for (const [id, key, num] of [['fs-region', 'region'], ['fs-tier', 'tier'], ['fs-ming', 'ming', true]]) {
  document.querySelectorAll('#' + id).forEach((sel) => sel.addEventListener('change', () => {
    FS[key] = num ? Number(sel.value) : sel.value;
    for (const d of ['lb-overall', 'lb-1v1', 'lb-2v2', 'lb-3v3']) dash.draw(d);
  }));
}
document.querySelectorAll('#fs-modes button').forEach((btn) => btn.addEventListener('click', () => {
  FS.mode = btn.getAttribute('data-mode');
  document.querySelectorAll('#fs-modes button').forEach((x) => x.setAttribute('aria-pressed', String(x === btn)));
  document.querySelectorAll('[data-lb]').forEach((s) => { s.hidden = s.getAttribute('data-lb') !== FS.mode; });
}));
document.querySelectorAll('#fs-pmode button').forEach((btn) => btn.addEventListener('click', () => {
  FS.pmode = Number(btn.getAttribute('data-pmode'));
  document.querySelectorAll('#fs-pmode button').forEach((x) => x.setAttribute('aria-pressed', String(x === btn)));
  document.querySelectorAll('[data-slot]').forEach((s) => { s.hidden = Number(s.getAttribute('data-slot').slice(1)) > FS.pmode; });
  dash.draw('predict');
}));
document.querySelectorAll('#fs-swap').forEach((btn) => btn.addEventListener('click', () => {
  for (let i = 1; i <= 3; i++) for (const f of ['p', 'r']) { const a = document.getElementById(f + 'a' + i), b = document.getElementById(f + 'b' + i); if (a && b) { const t = a.value; a.value = b.value; b.value = t; } }
  dash.draw('predict');
}));
document.querySelectorAll('#predictor input').forEach((inp) => inp.addEventListener('input', () => dash.draw('predict')));
document.querySelectorAll('#fs-search').forEach((inp) => inp.addEventListener('input', () => { FS.q = inp.value; for (const id of ['lb-overall', 'lb-1v1', 'lb-2v2', 'lb-3v3']) dash.draw(id); }));
document.querySelectorAll('#fs-tsearch').forEach((inp) => inp.addEventListener('input', () => { FS.tq = inp.value; dash.draw('t-body'); }));
FS.setupRankingColumns();
FS.setupTournamentColumns();
document.querySelectorAll('table[data-sort-draw] th[data-field]').forEach((th) => {
  th.tabIndex = 0;
  const go = () => {
    const table = th.closest('table'); const draw = table.getAttribute('data-sort-draw'); const f = th.getAttribute('data-field');
    const cur = FS.sort[draw];
    const numeric = th.classList.contains('n') || /skill|Power|Score|overall|points/.test(f);
    const dir = cur && cur.f === f ? (cur.dir === 'asc' ? 'desc' : 'asc') : (/rank|Rank|^date$/.test(f) || !numeric ? 'asc' : 'desc');
    FS.sort[draw] = { f, dir };
    table.querySelectorAll('th').forEach((x) => x.removeAttribute('aria-sort'));
    th.setAttribute('aria-sort', dir === 'asc' ? 'ascending' : 'descending');
    dash.draw(draw);
  };
  th.addEventListener('click', (e) => { if (e.target === th) go(); });
  th.addEventListener('keydown', (e) => { if (e.target === th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(); } });
});
document.querySelectorAll('table th[data-field]').forEach((th) => {
  const f = th.getAttribute('data-field');
  const src = th.closest('table').getAttribute('data-source');
  if (FS.HIDE.has(f) && !(f === 'overall' && src === 'players')) th.classList.add('x');
});
document.querySelectorAll('.fs-allbtn').forEach((btn) => btn.addEventListener('click', () => {
  FS.all = !FS.all;
  document.querySelectorAll('.fs').forEach((r) => r.classList.toggle('fs-all', FS.all));
  document.querySelectorAll('.fs-allbtn').forEach((b) => { b.setAttribute('aria-pressed', String(FS.all)); b.textContent = FS.all ? 'Show fewer stats' : 'Show all stats'; });
}));
document.querySelectorAll('#fs-me').forEach((inp) => {
  inp.value = FS.me || '';
  inp.addEventListener('change', () => FS.setMe(inp.value));
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') FS.setMe(inp.value); });
  inp.addEventListener('search', () => { if (!inp.value) FS.setMe(''); });
});
{
  /* Compare and Alliance builder inputs */
  const P = FS.rows('players');
  const top = P.slice().sort((a, b) => (a.overallRank || 999) - (b.overallRank || 999));
  FS.cmpA = FS.me && FS.find(FS.me) ? FS.find(FS.me).player : (top[1] || {}).player || '';
  FS.cmpB = (top[0] || {}).player === FS.cmpA ? (top[1] || {}).player : (top[0] || {}).player || '';
  FS.alCap = FS.me && FS.find(FS.me) ? FS.find(FS.me).player : (top[0] || {}).player || '';
  FS.alP1 = ''; FS.alP2 = ''; FS.alTaken = '';
  const bind = (id, key, draw, after) => document.querySelectorAll('#' + id).forEach((inp) => {
    inp.value = FS[key] || '';
    inp.addEventListener('input', () => { FS[key] = inp.value; if (after) after(); dash.draw(draw); });
  });
  bind('cmp-a', 'cmpA', 'compare'); bind('cmp-b', 'cmpB', 'compare');
  bind('al-cap', 'alCap', 'alliance', () => { FS.alP1 = ''; FS.alP2 = ''; document.querySelectorAll('#al-p1, #al-p2').forEach((i) => { i.value = ''; }); });
  bind('al-p1', 'alP1', 'alliance', () => { FS.alP2 = ''; document.querySelectorAll('#al-p2').forEach((i) => { i.value = ''; }); });
  bind('al-p2', 'alP2', 'alliance'); bind('al-taken', 'alTaken', 'alliance');
  bind('al-board-q', 'alBoardQ', 'al-board');
  /* Event pool (everyone for now; a linked event can be picked here) and the past-event review */
  const EV = FS.alEvents(); FS.alPool = 'all'; FS.alEv = (EV.find((e) => FS.rows('eventPlayoffs').some((r) => r.eventId === e.eventId)) || {}).eventId;
  document.querySelectorAll('#al-pool').forEach((sel) => {
    sel.replaceChildren(new Option('Everyone', 'all'), ...EV.map((e) => new Option(FS.evClean(e.event) + ' (' + e.date + ')', e.eventId)));
    sel.value = 'all';
    sel.addEventListener('change', () => {
      FS.alPool = sel.value;
      // A past event: its real captains go in the 8 alliances (picks left open to redo); Everyone: keep what's there
      if (FS.alPool !== 'all') { const A = FS.eventAlliances(FS.alPool); FS.draft = Array.from({ length: 8 }, (_, i) => [A[i + 1] ? A[i + 1][0] : '', '', '', '']); }
      FS.redrawDraft();
    });
  });
  const poolTop = () => { const pool = FS.alPoolSet(); return FS.rows('players').filter((p) => p.overall != null && (!pool || pool.has(p.player))).sort((a, b) => FS.ovr3(b) - FS.ovr3(a)); };
  document.querySelectorAll('#al-auto-cap').forEach((b) => b.addEventListener('click', () => {
    // Empty captain slots get the best drivers not already placed
    const used = FS.takenSet(); const free = poolTop().filter((p) => !used.has(p.player.toLowerCase()));
    FS.draft.forEach((row) => { if (!row[0].trim() && free.length) row[0] = free.shift().player; }); FS.redrawDraft();
  }));
  document.querySelectorAll('#al-auto').forEach((b) => b.addEventListener('click', () => {
    let nx; while ((nx = FS.draftNext())) { const best = FS.draftBest(nx[0], nx[1], 1)[0]; if (!best) break; FS.draft[nx[0]][nx[1]] = best.p.player; }
    FS.redrawDraft();
  }));
  document.querySelectorAll('#al-clear').forEach((b) => b.addEventListener('click', () => { FS.draft.forEach((row) => { row[1] = ''; row[2] = ''; row[3] = ''; }); FS.redrawDraft(); }));
  dash.draw('al-draft');
  document.querySelectorAll('#al-ev').forEach((sel) => {
    const withAl = EV.filter((e) => FS.rows('eventPlayoffs').some((r) => r.eventId === e.eventId));
    sel.replaceChildren(...withAl.map((e) => new Option(FS.evClean(e.event) + ' (' + e.date + ')', e.eventId)));
    if (FS.alEv) sel.value = FS.alEv; sel.addEventListener('change', () => { FS.alEv = sel.value; dash.draw('al-review'); });
  });
  document.querySelectorAll('#al-reset').forEach((b) => b.addEventListener('click', () => { FS.alTaken = ''; document.querySelectorAll('#al-taken').forEach((i) => { i.value = ''; }); dash.draw('alliance'); }));
  dash.draw('al-review');
  document.querySelectorAll('#cmp-swap').forEach((b) => b.addEventListener('click', () => {
    [FS.cmpA, FS.cmpB] = [FS.cmpB, FS.cmpA];
    document.querySelectorAll('#cmp-a').forEach((i) => { i.value = FS.cmpA; }); document.querySelectorAll('#cmp-b').forEach((i) => { i.value = FS.cmpB; });
    dash.draw('compare');
  }));
  dash.draw('compare'); dash.draw('alliance');
}
document.querySelectorAll('#pa1').forEach((i) => { i.value = FS.me || ''; });
document.querySelectorAll('#sg-name').forEach((i) => { i.value = FS.me || ''; });
document.querySelectorAll('#fs-suggest-form').forEach((f) => {
  f.addEventListener('submit', (e) => { e.preventDefault(); FS.sendSuggestion(f); });
  if (!window.FP_CONFIG) f.querySelectorAll('#sg-send').forEach((b) => { b.disabled = true; });
});
setTimeout(FS.tagHelp, 0);
/* Rank filter options follow the season's rank names */
document.querySelectorAll('#fs-tier').forEach((sel) => { const set = FS.rankSet(); for (const [name] of set.tiers) sel.append(new Option(name, name)); sel.append(new Option(set.low, 'low')); });
/* Records search */
document.querySelectorAll('#rec-search').forEach((inp) => inp.addEventListener('input', () => { FS.recQ = inp.value; dash.draw('rec-body'); }));
/* Robots tab controls */
FS.fillRobots();
document.querySelectorAll('#rb-pick').forEach((sel) => sel.addEventListener('change', () => { FS.rbSel = sel.value; dash.draw('rb-mine'); dash.draw('rb-sum'); dash.draw('rb-body'); }));
document.querySelectorAll('#rb-mode button').forEach((b) => b.addEventListener('click', () => {
  FS.rbMode = b.getAttribute('data-rbmode');
  document.querySelectorAll('#rb-mode button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  dash.draw('rb-mine'); dash.draw('rb-sum'); dash.draw('rb-body');
}));
/* Seasons are combined into one ranking; with no data at all yet, say so */
if (window.FP_SEASON_EMPTY) {
  document.querySelectorAll('.fs').forEach((r) => r.classList.add('fp-empty'));
  const note = document.getElementById('fp-empty-note');
  if (note) note.hidden = false;
}
{
  const views = [...document.querySelectorAll('[data-view-panel]')].map((s) => s.getAttribute('data-view-panel'));
  const fromLink = (location.hash || '').slice(1);
  FS.show(views.includes(fromLink) ? fromLink : (FS.me ? 'profile' : 'rankings'));
  window.addEventListener('hashchange', () => { const v = (location.hash || '').slice(1); if (views.includes(v)) FS.show(v); });
  let keep = null; try { keep = JSON.parse(sessionStorage.getItem('fp-keep') || 'null'); sessionStorage.removeItem('fp-keep'); } catch (e) { /* ignore */ }
  if (keep) {
    if (keep.mode) { const b = document.querySelector('#fs-modes button[data-mode="' + keep.mode + '"]'); if (b) b.click(); }
    if (keep.y) setTimeout(() => window.scrollTo(0, keep.y), 50);
  }
}
