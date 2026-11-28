if (!window.FS) {
  let saved = '';
  try { saved = localStorage.getItem('frsim-me') || ''; } catch (e) { saved = ''; }
  window.FS = { me: saved, sel: saved, tsel: saved, q: '', tq: '', mode: 'overall', pmode: 1, sort: {} };
}
const FS = window.FS;
FS.ME_DRAWS = ['me-note', 'leaders', 'lede', 'you-top', 'you-modes', 'you-partners', 'you-rivals', 'you-robots', 'lb-overall', 'lb-1v1', 'lb-2v2', 'lb-3v3', 'detail', 't-you', 't-awards', 't-body', 't-detail', 'predict', 'compare', 'alliance'];
FS.setMe = (typed) => {
  const lc = (typed || '').trim().toLowerCase();
  const all = [...FS.rows('players').map((p) => p.player), ...FS.rows('tournament').map((t) => t.player), ...FS.rows('excluded').map((s) => s.player)];
  const hit = all.find((n) => n.toLowerCase() === lc);
  FS.me = hit || (typed || '').trim();
  FS.sel = FS.me; FS.tsel = FS.me;
  try { if (FS.me) localStorage.setItem('frsim-me', FS.me); else localStorage.removeItem('frsim-me'); } catch (e) { /* storage blocked */ }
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
FS.heat = (v, isOvr) => {
  const s = document.createElement('span'); s.className = 'fp-heat';
  if (v == null) { s.textContent = '—'; s.classList.add('none'); return s; }
  s.textContent = v;
  if (isOvr) s.classList.add(v >= 94 ? 'h5' : v >= 88 ? 'h4' : v >= 82 ? 'h3' : v >= 75 ? 'h2' : 'h1');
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
FS.tierOf = (r) => (r == null ? null : r >= 1500 ? 'Einstein' : r >= 1200 ? 'Champion' : r >= 900 ? 'Titanium' : 'low');
dash.draw('me-note', (el) => {
  const lc = (FS.me || '').toLowerCase();
  const inP = FS.rows('players').some((p) => p.player.toLowerCase() === lc), inT = FS.rows('tournament').some((t) => t.player.toLowerCase() === lc);
  el.textContent = !FS.me ? ''
    : FS.rows('excluded').some((s) => s.player.toLowerCase() === lc) ? 'Left out as a likely smurf.'
    : inP ? ''
    : inT ? 'Not in a ranked top 100. See Tournaments.'
    : 'No top-100 or tournament driver called "' + FS.me + '".';
});
FS.fmt = d3.format(',');
FS.MODES = [['1v1', 'm1_'], ['2v2', 'm2_'], ['3v3', 'm3_']];
FS.raw = (id) => (dash.data(id).status === 'ok' ? dash.data(id).data : []);
FS.rows = (id) => { FS.prep(); return FS.raw(id); };
/* Derived scores, worked out once when the data arrives:
   - tournament event score (points, log-scaled) and tournament power (points, points per event, ranked skill)
   - overall = ranked skill blended with tournament results, weighted by how many events a driver has played */
FS.prep = () => {
  if (FS.prepped) return;
  const P = FS.raw('players'), T = FS.raw('tournament');
  if (!P.length || dash.data('tournament').status !== 'ok') return;
  FS.prepped = true;
  const st = (a) => { const v = a.filter((x) => x != null && isFinite(x)); if (!v.length) return [0, 1]; const mu = v.reduce((s, x) => s + x, 0) / v.length; const sd = Math.sqrt(v.reduce((s, x) => s + (x - mu) ** 2, 0) / v.length) || 1; return [mu, sd]; };
  const clamp = (z) => Math.max(1, Math.min(99, Math.round(50 + 15 * z)));
  const lg = (x) => Math.sign(x) * Math.log1p(Math.abs(x));
  /* Madden-style OVR: anyone level with the 2nd-best score is 99; everyone else loses
     6.5 points per standard deviation behind that mark (top 20 ~ high 80s, average ~ high 70s). */
  const scale = (vals) => {
    const v = vals.filter((x) => x != null && isFinite(x)).sort((a, b) => b - a);
    if (!v.length) return () => null;
    const [, sd] = st(v), anchor = v[Math.min(1, v.length - 1)];
    return (x) => (x == null || !isFinite(x) ? null : Math.max(40, Math.min(99, Math.round(99 - 6.5 * (anchor - x) / sd))));
  };
  const MK = ['m1_', 'm2_', 'm3_'];
  const byName = {}; for (const p of P) byName[p.player] = p;
  /* Ranked OVR = the three mode OVRs averaged, every mode counting equally. A mode with few games is pulled toward
     an "unproven" value (a below-average top-100 driver), and a mode never played counts as unproven. Checked against
     tournament results: this predicted playoffs better than averaging only the modes someone plays. */
  const UNPROVEN_GAMES = 30;
  const ranked = (rows) => {
    // rows: { name, raw: [s1, s2, s3], games: [g1, g2, g3] } -> { name: { modes: [o1, o2, o3], combined } }
    const fns = [0, 1, 2].map((i) => scale(rows.map((r) => r.raw[i])));
    const out = {}; const all = [];
    for (const r of rows) { const o = r.raw.map((x, i) => fns[i](x)); out[r.name] = { modes: o }; o.forEach((x) => { if (x != null) all.push(x); }); }
    all.sort((a, b) => a - b); const prior = all.length ? all[Math.floor(all.length * 0.25)] : 75;
    for (const r of rows) {
      const o = out[r.name].modes;
      if (!o.some((x) => x != null)) { out[r.name].combined = null; continue; }
      out[r.name].combined = o.reduce((s, x, i) => { const g = Math.min(r.games[i] || 0, 100); return s + (x != null ? (x * g + prior * UNPROVEN_GAMES) / (g + UNPROVEN_GAMES) : prior); }, 0) / 3;
    }
    FS.unproven = prior;
    return out;
  };
  const gamesOf = (p) => MK.map((k) => p[k + 'games'] || 0);
  const R = ranked(P.map((p) => ({ name: p.player, raw: MK.map((k) => p[k + 'skill']), games: gamesOf(p) })));
  const rankedFn = scale(Object.values(R).map((x) => x.combined));
  for (const p of P) {
    MK.forEach((k, i) => { if (p[k + 'skill'] != null) { p['raw_' + k + 'skill'] = p[k + 'skill']; p[k + 'skill'] = R[p.player].modes[i]; } });
    p.raw_rankedOverall = R[p.player].combined; p.rankedOverall = rankedFn(p.raw_rankedOverall);
  }
  /* Tournaments: event score from points (log-scaled), and tournament power that also counts ranked skill */
  const [m1, s1] = st(T.map((t) => lg(t.points))), [m2, s2] = st(T.map((t) => lg(t.points / (t.events + 2))));
  const [m3, s3] = st(P.map((p) => p.rankedOverall));
  const raw = T.map((t) => {
    const p = byName[t.player]; t.overall = p ? p.rankedOverall : null;
    const z1 = (lg(t.points) - m1) / s1, z2 = (lg(t.points / (t.events + 2)) - m2) / s2, zc = t.overall != null ? (t.overall - m3) / s3 : -0.5;
    t.raw_eventScore = 0.7 * z1 + 0.3 * z2;
    return 0.4 * z1 + 0.25 * z2 + 0.35 * zc;
  });
  const evFn = scale(T.map((t) => t.raw_eventScore)); T.forEach((t) => { t.eventScore = evFn(t.raw_eventScore); });
  const [m4, s4] = st(raw); const tpFn = scale(raw); T.forEach((t, i) => { t.raw_tournamentPower = (raw[i] - m4) / s4; t.tournamentPower = tpFn(raw[i]); });
  T.slice().sort((a, b) => b.tournamentPower - a.tournamentPower || b.points - a.points).forEach((t, i) => { t.tournamentRank = i + 1; });
  const tBy = {}; for (const t of T) tBy[t.player] = t;
  /* Overall = ranked OVR blended with tournament OVR (up to 25%, scaled by events played in the last 3) */
  const blend = (rOvr, t) => { if (rOvr == null) return null; const wT = t ? 0.25 * Math.min(1, t.events / 3) : 0; return t && t.eventScore != null ? (1 - wT) * rOvr + wT * t.eventScore : rOvr; };
  for (const p of P) { const t = tBy[p.player]; p.tourneyScore = t ? t.eventScore : null; p.tourneyEvents = t ? t.events : 0; p.raw_overall = blend(p.rankedOverall, t); }
  const ovFn = scale(P.map((p) => p.raw_overall));
  for (const p of P) p.overall = ovFn(p.raw_overall);
  P.filter((p) => p.overall != null).sort((a, b) => b.raw_overall - a.raw_overall).forEach((p, i) => { p.overallRank = i + 1; });
  FS.count = P.length;
  /* OVR history: rebuild each saved day's OVR the same way (that day's mode scores, today's games and tournaments). */
  const H = (window.FP_DATA && window.FP_DATA.history) || {};
  const days = Object.keys(H).sort();
  FS.histDays = days;
  for (const p of P) p.ovrHist = [];
  for (const d of days) {
    const snap = H[d] || {};
    const rows = Object.entries(snap).filter(([n]) => byName[n]).map(([n, row]) => ({ name: n, raw: [row[1], row[2], row[3]], games: gamesOf(byName[n]) }));
    const Rd = ranked(rows); const rf = scale(Object.values(Rd).map((x) => x.combined));
    const bl = {}; for (const r of rows) bl[r.name] = blend(rf(Rd[r.name].combined), tBy[r.name]);
    const of = scale(Object.values(bl));
    for (const r of rows) if (bl[r.name] != null) byName[r.name].ovrHist.push([d, of(bl[r.name])]);
  }
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  for (const p of P) {
    const h = p.ovrHist; if (h.length) h[h.length - 1][1] = p.overall;
    const base = h.find(([d]) => d >= weekAgo);
    p.ovrDelta7 = h.length > 1 && base && base !== h[h.length - 1] ? p.overall - base[1] : null;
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
FS.color = (p) => (p && p.player === FS.me ? 'var(--ei-gold)' : dash.colors[0]);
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
FS.rec = (w, l) => (w + l ? w + '-' + l : '—');
FS.partners = (n) => FS.rows('teammates').filter((m) => m.player === n).sort((a, b) => a.pick - b.pick).map((m) => [m.teammate, m.wins + '-' + m.losses + ' · ' + m.winPct + '%']);
FS.rivals = (n) => FS.rows('rivals').filter((r) => r.player === n).map((r) => [r.kind + ': ' + r.opponent, r.wins + '-' + r.losses]);
FS.PARTS = [['cRating', 'Rating'], ['cWin', 'Win %'], ['cAdj', 'Team-adjusted'], ['cH2H', 'Head-to-head'], ['cMargin', 'Win margin'], ['cMech', 'Scoring'], ['cForm', 'Form'], ['cMvp', 'MVP rate']];
FS.parts = (p, k, color) => {
  const box = document.createElement('div'); box.className = 'fs-parts';
  for (const [f, label] of FS.PARTS) {
    const v = p[k + f];
    const r = document.createElement('div'); r.className = 'fs-part';
    const a = document.createElement('span'); a.textContent = label;
    const n = FS.mark('span', v == null ? '—' : String(v), k + f, p.player, 'pv');
    r.append(a, FS.bar(v, v == null ? 'transparent' : (v >= 60 ? 'var(--color-ok)' : v < 40 ? 'var(--color-bad)' : color)), n);
    box.append(r);
  }
  return box;
};
FS.sw = (p, k) => {
  const vals = FS.PARTS.map(([f, label]) => [label, p[k + f]]).filter(([, v]) => v != null);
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
  const b = document.createElement('b'); b.textContent = m;
  const r = FS.mark('span', p[k + 'rank'] ? '#' + p[k + 'rank'] + ' of ' + FS.count : 'not ranked', k + 'rank', p.player, 'fs-muted');
  t.append(b, r);
  const sk = document.createElement('div'); sk.className = 'sk';
  sk.append(FS.mark('span', p[k + 'skill'] == null ? '—' : String(p[k + 'skill']), k + 'skill', p.player));
  const tr = FS.rank(p[k + 'rating']);
  if (tr) { const chip = document.createElement('span'); chip.className = 'fs-tier'; chip.textContent = tr[0]; chip.style.setProperty('--tc', tr[1]); sk.append(chip); }
  const dl = document.createElement('dl'); dl.className = 'fs-kv';
  const row = (a, text) => { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = text; dl.append(dt, dd); };
  row('Rating', p[k + 'rating'] == null ? '—' : FS.fmt(p[k + 'rating']) + (p[k + 'peak'] && p[k + 'peak'] !== p[k + 'rating'] ? ' (peak ' + FS.fmt(p[k + 'peak']) + ')' : ''));
  row('Record', p[k + 'wins'] + '-' + p[k + 'losses'] + (p[k + 'draws'] ? '-' + p[k + 'draws'] : '') + (p[k + 'winPct'] == null ? '' : ' · ' + p[k + 'winPct'] + '%'));
  row('Top-100 board', p[k + 'board'] ? '#' + p[k + 'board'] : '—');
  row('Confidence', FS.conf(p[k + 'games']) + ' · ' + (p[k + 'games'] || 0) + ' games');
  if (p[k + 'trend'] != null) row('Trend', (p[k + 'trend'] >= 25 ? 'Rising ' : p[k + 'trend'] <= -25 ? 'Cooling ' : 'Steady ') + '(' + (p[k + 'trend'] > 0 ? '+' : '') + p[k + 'trend'] + ' in last 20)');
  row('Best robot', p[k + 'bestRobot'] || '—');
  row('Head-to-head', FS.rec(p[k + 'h2hWins'], p[k + 'h2hLosses']) + (p[k + 'bestWin'] ? ' · best win ' + p[k + 'bestWin'] : ''));
  row('Win margin', p[k + 'avgMargin'] == null ? '—' : (p[k + 'avgMargin'] > 0 ? '+' : '') + p[k + 'avgMargin'] + '% of points');
  if (m !== '1v1') row('Best with', p[k + 'bestWith'] ? p[k + 'bestWith'] + ' (' + p[k + 'bestWithRec'] + ')' : '—');
  row('Best against', p[k + 'bestVs'] ? p[k + 'bestVs'] + ' (' + p[k + 'bestVsRec'] + ')' : '—');
  row('Worst against', p[k + 'worstVs'] ? p[k + 'worstVs'] + ' (' + p[k + 'worstVsRec'] + ')' : '—');
  if (cmp && cmp.player !== p.player && p[k + 'skill'] != null && cmp[k + 'skill'] != null) row('vs you', (p[k + 'skill'] >= cmp[k + 'skill'] ? '+' : '') + (p[k + 'skill'] - cmp[k + 'skill']) + ' skill');
  const sw = document.createElement('p'); sw.className = 'fs-muted'; sw.textContent = FS.sw(p, k);
  c.append(t, sk, FS.bar(p[k + 'skill'], color), sw, FS.parts(p, k, color), dl);
  return c;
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
FS.RANKS = [['Wood', '#b07a48'], ['Polycarb', '#7cc6e8'], ['Aluminum', '#9aa3ad'], ['Titanium', '#5b8db8'], ['Champion', '#8b5cf6'], ['Einstein', '#e8b100']];
FS.rank = (rating) => {
  if (rating == null) return null;
  const step = Math.max(0, Math.min(17, Math.floor(rating / 100)));
  const [name, color] = FS.RANKS[Math.floor(step / 3)];
  return [name + ' ' + ['I', 'II', 'III'][step % 3], color];
};
FS.conf = (g) => (!g ? 'None' : g >= 150 ? 'High' : g >= 50 ? 'Medium' : 'Low');
FS.LEADERS = [
  ['Longest win streak', 'Best streak in any mode.', (p) => Math.max(p.m1_bestStreak || 0, p.m2_bestStreak || 0, p.m3_bestStreak || 0), (p, v) => v + ' straight'],
  ['Highest peak rating', 'Best rating ever reached in any mode.', (p) => Math.max(p.m1_peak || 0, p.m2_peak || 0, p.m3_peak || 0), (p, v) => FS.fmt(v)],
  ['Head-to-head kings', 'Strongest results against the people they actually played (1v1).', (p) => (p.m1_h2hGames >= 10 ? p.m1_cH2H : null), (p, v) => v + ' · ' + p.m1_h2hWins + '-' + p.m1_h2hLosses],
  ['Biggest margins', 'Win by the most, on average (1v1).', (p) => (p.m1_marginGames >= 8 ? p.m1_avgMargin : null), (p, v) => '+' + v + '% of points'],
  ['Hottest right now', 'Most rating gained over the last 20 games (1v1).', (p) => p.m1_trend, (p, v) => (v > 0 ? '+' : '') + v],
  ['Best all-rounders', 'Highest lowest-mode skill across 1v1, 2v2 and 3v3.', (p) => (p.m1_skill != null && p.m2_skill != null && p.m3_skill != null ? Math.min(p.m1_skill, p.m2_skill, p.m3_skill) : null), (p, v) => p.m1_skill + ' / ' + p.m2_skill + ' / ' + p.m3_skill],
  ['Most games', 'Ranked games across all modes.', (p) => (p.m1_games || 0) + (p.m2_games || 0) + (p.m3_games || 0), (p, v) => FS.fmt(v) + ' games']
];
FS.HIDE = new Set(['daysInactive', 'inactivityPenalty', 'eventScore', 'overall', 'points', 'finals', 'top4', 'qualWins', 'qualLosses', 'captainTitles', 'firstPickTitles', 'secondPickTitles', 'lowerBracketWins', 'lowerBracketTitles', 'avgOppStrength', 'bestQualRank', 'weight', 'game',
  ...['m1_', 'm2_', 'm3_'].flatMap((k) => [k + 'cRating', k + 'cWin', k + 'cMargin', k + 'cMech', k + 'cForm', k + 'cMvp', k + 'board', k + 'worstVs', k + 'bestVs'])]);
FS.colmark = (tb) => {
  const table = tb.closest('table'); if (!table) return;
  const hidden = [...table.querySelectorAll('thead th')].map((th) => th.classList.contains('x'));
  tb.querySelectorAll('tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (hidden[i]) td.classList.add('x'); }));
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
    el.append(' You are #', FS.mark('span', String(me.overallRank), 'overallRank', me.player), ' of ' + FS.count + ' at ', FS.mark('span', String(me.overall), 'overall', me.player), ', strongest in ' + (best ? best[0] : '—') + '.');
  }
});

dash.draw('you-top', (el) => {
  const me = FS.rows('players').find((p) => p.player === FS.me);
  el.replaceChildren();
  if (!me) {
    el.classList.toggle('dash-skeleton', dash.data('players').status === 'loading');
    if (dash.data('players').status === 'ok') {
      const msg = document.createElement('p');
      msg.textContent = FS.me ? FS.me + ' is not in the top 100 of any mode, so there is no ranked card. Check the Tournaments tab, or scout anyone from the rankings below.' : 'Type your FRSim username at the top to see your own card here. You can still browse and scout everyone below.';
      el.append(msg);
    }
    return;
  }
  el.classList.remove('dash-skeleton');
  el.append(FS.nameBlock('You', me.player));
  FS.big(el, 'Overall skill', String(me.overall), me.tourneyScore != null ? 'ranked ' + me.rankedOverall + ' · tournaments ' + me.tourneyScore : 'ranked only · no recent events', 'overall', me.player);
  FS.big(el, 'Overall rank', '#' + me.overallRank, 'of ' + FS.count + ' drivers', 'overallRank', me.player);
  FS.trendBox(el, me);
  FS.big(el, 'Last played', me.lastPlayed ? d3.utcFormat('%b %-d')(new Date(me.lastPlayed + 'T00:00:00Z')) : '—', me.inactivityPenalty ? '-' + me.inactivityPenalty + ' inactivity' : 'no inactivity penalty', 'lastPlayed', me.player);
});

dash.draw('you-modes', (el) => {
  const me = FS.rows('players').find((p) => p.player === FS.me);
  el.replaceChildren();
  el.style.minHeight = me || dash.data('players').status === 'loading' ? '' : '0';
  if (!me) return;
  for (const [m, k] of FS.MODES) el.append(FS.modeCard(me, m, k, 'var(--ei-gold)', null));
});

dash.draw('you-partners', (el) => { if (dash.data('teammates').status !== 'ok') { el.replaceChildren(); return; } FS.list(el, FS.partners(FS.me)); });
dash.draw('you-rivals', (el) => { if (dash.data('rivals').status !== 'ok') { el.replaceChildren(); return; } FS.list(el, FS.rivals(FS.me)); });
dash.draw('you-robots', (el) => {
  if (dash.data('robots').status !== 'ok') { el.replaceChildren(); return; }
  FS.list(el, FS.rows('robots').filter((r) => r.player === FS.me).sort((a, b) => a.pick - b.pick).slice(0, 4).map((r) => [r.robot, 'score ' + r.score]));
});

FS.pick = (name) => {
  FS.sel = name;
  dash.draw('detail');
  for (const id of ['lb-overall', 'lb-1v1', 'lb-2v2', 'lb-3v3']) dash.draw(id);
  const s = document.getElementById('scout');
  if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

FS.lb = (tb, mode, draw) => {
  const D = dash.data('players');
  tb.replaceChildren();
  if (D.status !== 'ok') return;
  const k = mode === 'overall' ? null : FS.MODES.find(([m]) => m === mode)[1];
  const rankKey = k ? k + 'rank' : 'overallRank';
  const q = (FS.q || '').toLowerCase();
  const rating = (p) => (k ? p[k + 'rating'] : Math.max(p.m1_rating || 0, p.m2_rating || 0, p.m3_rating || 0) || null);
  const games = (p) => (k ? p[k + 'games'] || 0 : (p.m1_games || 0) + (p.m2_games || 0) + (p.m3_games || 0));
  const filtered = D.data.filter((p) => (!q || [p.player, p.m1_bestRobot, p.m2_bestRobot, p.m3_bestRobot, p.bestPartner].some((v) => v && String(v).toLowerCase().includes(q)))
    && (!FS.region || p.region === FS.region) && (!FS.tier || FS.tierOf(rating(p)) === FS.tier) && games(p) >= (FS.ming || 0));
  const rows = FS.sorted(filtered, draw, rankKey, 'asc');
  for (const p of rows) {
    const tr = document.createElement('tr');
    tr.setAttribute('data-key', encodeURIComponent(p.player));
    if (p.player === FS.me) tr.classList.add('me');
    if (p.player === FS.sel) tr.classList.add('sel');
    if (p[rankKey] == null) tr.classList.add('dim');
    const td = (v, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = v == null || v === '' ? '—' : v; tr.append(c); return c; };
    const skillTd = (v) => { const c = document.createElement('td'); const w = document.createElement('span'); w.className = 'fs-sk'; w.append(FS.heat(v, true), FS.bar(v == null ? v : Math.max(0, (v - 40) * 100 / 59), FS.color(p))); c.append(w); tr.append(c); };
    const heatTd = (v, isOvr) => { const c = document.createElement('td'); c.className = 'n'; c.append(FS.heat(v, isOvr)); tr.append(c); };
    td(p[rankKey], 'n'); td(p.player);
    if (!k) {
      skillTd(p.overall); { const c = document.createElement('td'); c.className = 'n'; c.append(FS.delta(p.ovrDelta7)); tr.append(c); } heatTd(p.rankedOverall, true); heatTd(p.tourneyScore, true); heatTd(p.m1_skill, true); heatTd(p.m2_skill, true); heatTd(p.m3_skill, true); td(p.daysInactive, 'n'); td(p.inactivityPenalty, 'n'); td(p.m1_bestRobot); td(p.bestPartner);
    } else {
      skillTd(p[k + 'skill']); td(p[k + 'rating'] == null ? null : FS.fmt(p[k + 'rating']), 'n'); td(p[k + 'wins'], 'n'); td(p[k + 'losses'], 'n');
      td(p[k + 'winPct'] == null ? null : p[k + 'winPct'] + '%', 'n');
      for (const [f] of FS.PARTS) heatTd(p[k + f]);
      td(p[k + 'board'], 'n'); td(p[k + 'bestRobot']);
      if (mode === '1v1') { td(p[k + 'bestVs'] ? p[k + 'bestVs'] + ' (' + p[k + 'bestVsRec'] + ')' : null); td(p[k + 'worstVs'] ? p[k + 'worstVs'] + ' (' + p[k + 'worstVsRec'] + ')' : null); }
      else { td(p[k + 'bestWith'] ? p[k + 'bestWith'] + ' (' + p[k + 'bestWithRec'] + ')' : null); td(p[k + 'bestVs'] ? p[k + 'bestVs'] + ' (' + p[k + 'bestVsRec'] + ')' : null); }
    }
    tr.addEventListener('click', () => FS.pick(p.player));
    tb.append(tr);
  }
  FS.colmark(tb);
};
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
  const head = document.createElement('div'); head.className = 'fs-you-top';
  head.append(FS.nameBlock(p.player === FS.me ? 'Driver profile · you' : 'Driver profile', p.player + ' · ' + p.region));
  FS.big(head, 'Overall', p.overall == null ? '—' : String(p.overall), (p.overallRank ? '#' + p.overallRank + ' of ' + FS.count : 'not ranked') + (me && p.player !== FS.me && p.overall != null ? ' · ' + (p.overall >= me.overall ? '+' : '') + (p.overall - me.overall) + ' vs you' : ''), 'overall', p.player);
  FS.trendBox(head, p);
  FS.big(head, 'Last played', p.lastPlayed ? d3.utcFormat('%b %-d')(new Date(p.lastPlayed + 'T00:00:00Z')) : '—', p.inactivityPenalty ? '-' + p.inactivityPenalty + ' inactivity' : 'active', 'lastPlayed', p.player);
  const modes = document.createElement('div'); modes.className = 'fs-modes';
  for (const [m, k] of FS.MODES) modes.append(FS.modeCard(p, m, k, FS.color(p), me));
  const robotsWrap = document.createElement('div'); robotsWrap.className = 'fs-head';
  const rh = document.createElement('h3'); rh.textContent = 'Robots, best first';
  const wrap = document.createElement('div'); wrap.className = 'fs-wrap';
  const tbl = document.createElement('table'); tbl.className = 'fs-mini';
  const thead = document.createElement('tr');
  for (const [txt, n] of [['Robot'], ['Score', 1], ['1v1 score', 1], ['2v2 score', 1], ['3v3 score', 1], ['1v1', 1], ['2v2', 1], ['3v3', 1], ['Personal best', 1], ['Picked', 1]]) { const th = document.createElement('th'); th.textContent = txt; if (n) th.className = 'n'; thead.append(th); }
  const th0 = document.createElement('thead'); th0.append(thead);
  const tb = document.createElement('tbody');
  for (const r of FS.rows('robots').filter((x) => x.player === p.player).sort((a, b) => a.pick - b.pick)) {
    const tr = document.createElement('tr');
    const cell = (v, n) => { const c = document.createElement('td'); c.textContent = v == null ? '—' : v; if (n) c.className = 'n'; tr.append(c); };
    cell(r.robot); cell(r.score, 1); cell(r.score1v1, 1); cell(r.score2v2, 1); cell(r.score3v3, 1);
    cell(FS.rec(r.w1v1, r.l1v1), 1); cell(FS.rec(r.w2v2, r.l2v2), 1); cell(FS.rec(r.w3v3, r.l3v3), 1);
    cell(r.personalBest ? FS.fmt(r.personalBest) + (r.pbVsField ? ' (' + r.pbVsField + '% of field)' : '') : null, 1); cell(r.timesPlayed + 'x', 1);
    tb.append(tr);
  }
  tbl.append(th0, tb); wrap.append(tbl); robotsWrap.append(rh, wrap);
  const people = document.createElement('div'); people.className = 'fs-people';
  const a = document.createElement('div'); const ah = document.createElement('h3'); ah.textContent = 'Best partners'; const al = document.createElement('div'); al.className = 'fs-list'; a.append(ah, al);
  const b = document.createElement('div'); const bh = document.createElement('h3'); bh.textContent = 'Matchups'; const bl = document.createElement('div'); bl.className = 'fs-list'; b.append(bh, bl);
  people.append(a, b);
  el.append(head, modes, robotsWrap, people);
  FS.list(al, FS.partners(p.player));
  FS.list(bl, FS.rivals(p.player));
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
    c.append(h, p, l); el.append(c); FS.list(l, items);
  };
  FS.LEADERS.forEach(([title, desc, get, fmt], i) => {
    const top = P.map((p) => [p, get(p)]).filter(([, v]) => v != null && v !== 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
    card(title, desc, top.map(([p, v], j) => [(j + 1) + '. ' + p.player + (p.player === FS.me ? ' (you)' : ''), fmt(p, v)]), i);
  });
  const moved = P.filter((p) => p.ovrDelta7 != null && p.ovrDelta7 !== 0);
  const waiting = [['Movers appear after a few daily updates.', '']];
  const up = moved.filter((p) => p.ovrDelta7 > 0).sort((a, b) => b.ovrDelta7 - a.ovrDelta7).slice(0, 5);
  const down = moved.filter((p) => p.ovrDelta7 < 0).sort((a, b) => a.ovrDelta7 - b.ovrDelta7).slice(0, 5);
  const fmtMove = (list) => (list.length ? list.map((p, j) => [(j + 1) + '. ' + p.player + (p.player === FS.me ? ' (you)' : ''), (p.ovrDelta7 > 0 ? '+' : '') + p.ovrDelta7 + ' · now ' + p.overall]) : waiting);
  card('Biggest risers', 'Most OVR gained in the last 7 days.', fmtMove(up), 'risers');
  card('Biggest fallers', 'Most OVR lost in the last 7 days.', fmtMove(down), 'fallers');
  const duos = FS.rows('teammates').filter((m) => m.games >= 30).sort((a, b) => b.winPct - a.winPct || b.games - a.games);
  const seen = new Set(); const best = [];
  for (const m of duos) { const key = [m.player, m.teammate].sort().join('|'); if (seen.has(key)) continue; seen.add(key); best.push(m); if (best.length === 5) break; }
  card('Best duos', 'Highest win rate together, 30+ games.', best.map((m, j) => [(j + 1) + '. ' + m.player + ' + ' + m.teammate, m.wins + '-' + m.losses + ' · ' + m.winPct + '%']), 'duos');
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
dash.draw('accuracy', (el) => {
  const a = FS.accuracy(); const pct = (x) => Math.round(x * 100) + '%';
  if (!a.ovr) { el.textContent = 'Not enough tournament data yet.'; return; }
  el.textContent = 'Every update, ranked skill is checked against the last 3 official tournaments, which it never sees when scoring. Right now the higher-skill driver had the better qualification record ' + pct(a.ovr[0]) + ' of the time (' + FS.fmt(a.ovr[1]) + ' pairs)'
    + (a.rating ? ', against ' + pct(a.rating[0]) + ' for 3v3 rating alone' : '') + '.'
    + (a.po ? ' The alliance with the higher average skill won ' + pct(a.po[0]) + ' of ' + a.po[1] + ' playoff matches.' : '') + ' A coin flip would be 50%.';
});

/* ===== Stat explanations: one plain-words entry per stat. Used by the click-to-explain popups and by "How it works". =====
   [section, name, explanation, other labels the same stat appears under] */
FS.HELP_LIST = [
  ['Overall', 'Overall skill', 'Your OVR, like in sports games. The best drivers are 99 (more than one can be). It mixes your 1v1, 2v2 and 3v3 OVR equally, plus up to 25% from tournaments.', ['Overall', 'Overall OVR', 'Average skill']],
  ['Overall', 'Overall rank', 'Where your Overall skill places you among every top driver on First Pick.', ['#']],
  ['Overall', 'Ranked', 'Your OVR from ranked games only: your 1v1, 2v2 and 3v3 OVR combined, each mode counting the same, then put on the same scale where the best are 99. A mode you barely play counts as "unproven" (a below-average top-100 driver) until you play about 30 games in it.', ['Ranked OVR', 'Ranked skill']],
  ['Overall', 'Tournaments', 'Your OVR from the last 3 official tournaments: wins, placings and titles, with wins over stronger alliances worth more.', ['Tournament OVR', 'Event score']],
  ['Overall', '1v1 / 2v2 / 3v3', 'Your OVR in that one mode, from all the stats below.', ['1v1', '2v2', '3v3', 'Skill']],
  ['Overall', 'This week', 'How much your Overall skill went up or down in the last 7 days. The line shows your OVR day by day.', ['7 days', 'Change in 7 days']],
  ['Overall', 'Last played', 'Your last ranked game. After 3 days without playing you slowly lose a few points, up to 4.', ['Days since played', 'Points lost to inactivity']],

  ['Mode stats', 'Rating', 'Your FRSim ranked rating in that mode, the number the game shows you. In the score bars it is shown as a score where 50 is average for a top driver.', ['Rating score', 'Average rating', 'Best rating']],
  ['Mode stats', 'Peak rating', 'The highest rating you have ever reached in that mode.', []],
  ['Mode stats', 'Win %', 'How many of your games you win. Small samples are pulled toward 50%, so 9-1 doesn\'t beat 90-10. In 1v1 it counts toward OVR. In 2v2 and 3v3 it doesn\'t (Team-adjusted is used instead), so winning with strong partners against weak opponents doesn\'t pump your OVR.', ['Win % score', 'W', 'L', 'Record']],
  ['Mode stats', 'Head-to-head', 'Who you actually beat. Beating a strong driver counts a lot, beating a weak one counts a little, and losing to a weak one hurts. In 2v2 and 3v3 your partners get their own share of the credit, so being carried doesn\'t help. It uses ranked games only (no multiplayer). This is the best predictor of who wins.', ['H2H', 'Head-to-head score', 'Head-to-head strength']],
  ['Mode stats', 'Team-adjusted', 'Your 2v2 and 3v3 wins judged fairly: how often your side won compared with what your partners\' and opponents\' ratings predicted. Winning with strong partners against weak opponents earns almost nothing; winning with weaker partners against strong opponents earns a lot. It replaces plain Win % in 2v2 and 3v3 OVR.', []],
  ['Mode stats', 'Win margin', 'How much you win (or lose) by, on average, as a share of the points scored.', ['Margin']],
  ['Mode stats', 'Scoring', 'How many points you score in ranked 1v1 games compared with other top drivers using the same robot.', []],
  ['Mode stats', 'Form', 'Are you hot right now? It\'s how much your rating changed over your last 20 games in that mode. High = climbing, low = slumping. It counts very little toward OVR.', ['Trend']],
  ['Mode stats', 'MVP rate', 'How often you get MVP in your games.', ['MVP']],
  ['Mode stats', 'Confidence', 'How sure the numbers are, from how many games you have played: Low under 50, Medium 50-149, High 150+.', []],
  ['Mode stats', 'Top-100 board', 'Your place on FRSim\'s own top-100 leaderboard for that mode.', ['Board #']],
  ['Mode stats', 'Best win streak', 'Your longest run of wins in a row.', []],

  ['People and robots', 'Best robot', 'Your best robot, from three things: how much you win with it (40%), how much you play it (35%) and your best scores with it (25%). It needs at least 10 games to count, so a robot you tried twice can\'t be your best.', ['Best 1v1 robot', 'Robot', 'Score', '1v1 score', '2v2 score', '3v3 score', 'Personal best', 'Picked']],
  ['People and robots', 'Best partner', 'The teammate you win the most with.', ['Best with', 'Best partners', 'As teammates']],
  ['People and robots', 'Best against', 'The top driver you have the best record against.', ['Matchups', 'Best win']],
  ['People and robots', 'Worst against', 'The top driver you have the worst record against.', []],
  ['People and robots', 'vs you', 'How this driver\'s OVR compares with yours.', []],

  ['Tournaments', 'Tournament power', 'Your overall tournament strength: points from the last 3 official events plus your ranked skill.', []],
  ['Tournaments', 'Points', 'Tournament points. Winning earns points, more against stronger alliances and in stronger events; losing costs a few. Placing top 4 adds a bonus. Newer events count more. Captains get full credit; 1st picks get 80% and 2nd picks 55% of playoff and placing points, since picks are often carried.', []],
  ['Tournaments', 'Events', 'How many of the last 3 official tournaments you played.', []],
  ['Tournaments', 'Titles', 'Tournaments won. Finals = reached the final and lost. Top 4 = finished in the top 4. Captain / 1st pick / 2nd pick titles = titles won in that role.', ['Finals', 'Top 4', 'Captain titles', '1st pick titles', '2nd pick titles']],
  ['Tournaments', 'Roles', 'How often you were captain, 1st pick or 2nd pick in alliance selection.', ['As captain', 'As 1st pick', 'As 2nd pick']],
  ['Tournaments', 'Qualifications', 'Qual wins and losses. In quals your partners and opponents are random.', ['Qual W', 'Qual L', 'W-L-T', 'Best qual rank', 'Rank', 'Avg RP', 'Avg score']],
  ['Tournaments', 'Playoffs', 'Playoff wins and losses (best-of series games).', ['Playoff W', 'Playoff L', 'Playoff record']],
  ['Tournaments', 'SOS', 'Strength of schedule: the average rating of the opponents you faced. Higher = tougher opponents.', ['Qual SOS', 'Playoff SOS', 'Avg opponent', 'Opponents']],
  ['Tournaments', 'Partners', 'The average rating of the partners you got in quals. Higher = stronger help.', []],
  ['Tournaments', 'Difficulty', 'How much stronger your opponents were than your partners. Big plus = you faced tough opponents with weak partners. Minus = easy draw.', []],
  ['Tournaments', 'Event rating', 'The rating used for a driver in events: their rating in that mode. If they rarely play that mode, it is blended toward their rating in another mode, so a 2v2 star isn\'t treated as weak in 3v3.', []],
  ['Tournaments', 'Comebacks', 'Playoff series won after losing the first game.', []],
  ['Tournaments', 'Clutch / upset wins', 'Clutch: won by under 3% of the points. Upset: beat an alliance clearly stronger on paper.', ['Clutch W', 'Upset W']],
  ['Tournaments', 'Lower bracket', 'Wins (and titles) from the lower bracket, after already losing once.', ['Lower bracket W', 'Lower bracket titles', 'From lower bracket']],
  ['Tournaments', 'Field strength', 'How strong an event was: the average rating of its best 8 teams. Stronger events give more points.', ['Value']],

  ['Tools', '1v1 win chance', 'Who would likely win a 1v1, from rating (45%), head-to-head (35%) and OVR (20%).', []],
  ['Overall', 'Season', 'Pick a season in the gold menu at the top. Season 1 is live and updates every hour until the new season starts, then its final results are kept. All seasons adds every season together: records add up, OVR uses games from every season, and tournaments from every season count.', ['All seasons', 'Season 1', 'Season 2']],
  ['Tools', 'Alliance OVR', 'The average OVR of the three drivers, plus or minus a little for how well each pair has done together.', ['Chemistry']],
];
FS.HELP = {};
for (const [sec, name, text, alt] of FS.HELP_LIST) for (const k of [name, ...(alt || [])]) FS.HELP[k.toLowerCase()] = { sec, name, text };
FS.helpFor = (label) => FS.HELP[(label || '').replace(/\s+/g, ' ').trim().replace(/[:?]$/, '').toLowerCase()] || null;

/* Tag every stat label on the page so it can be clicked (table headers get a small ? so sorting still works) */
FS.HELP_SEL = '.fs-big .k, .fs-part > span:first-child, .fs-kv dt, .fp-facts span, .fp-slot > .fs-muted:first-child, th';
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
    const box = document.createElement('div'); box.className = 'fp-gloss';
    const h = document.createElement('h3'); h.textContent = s; box.append(h);
    const dl = document.createElement('dl');
    for (const [sec, name, text] of FS.HELP_LIST) { if (sec !== s) continue; const dt = document.createElement('dt'); dt.textContent = name; const dd = document.createElement('dd'); dd.textContent = text; dl.append(dt, dd); }
    box.append(dl); el.append(box);
  }
});

/* Shared lookups for Compare and Alliance builder */
FS.find = (name) => { const lc = (name || '').trim().toLowerCase(); return lc ? FS.rows('players').find((p) => p.player.toLowerCase() === lc) || null : null; };
FS.together = (a, b) => FS.rows('teammates').find((x) => (x.player === a && x.teammate === b) || (x.player === b && x.teammate === a)) || null;
FS.versus = (a, b) => {
  const r = FS.rows('rivals').find((x) => x.player === a && x.opponent === b); if (r) return [r.wins, r.losses];
  const s = FS.rows('rivals').find((x) => x.player === b && x.opponent === a); return s ? [s.losses, s.wins] : null;
};
/* One driver against one driver in a mode: same blend as the match predictor */
FS.duel = (a, b, k) => {
  const ra = a[k + 'rating'], rb = b[k + 'rating']; if (ra == null || rb == null) return null;
  const dR = (ra - 8 * (a.inactivityPenalty || 0)) - (rb - 8 * (b.inactivityPenalty || 0));
  const dS = (a[k + 'strength'] ?? (ra - 1350) / 300) - (b[k + 'strength'] ?? (rb - 1350) / 300);
  const dK = ((a[k + 'skill'] ?? a.overall ?? 75) - (b[k + 'skill'] ?? b.overall ?? 75)) / 6.5;
  return 1 / (1 + Math.exp(-(0.45 * dR * Math.LN10 / 400 + 0.35 * dS + 0.2 * dK)));
};

dash.draw('compare', (el) => {
  el.replaceChildren();
  const P = FS.rows('players'); if (!P.length) return;
  const A = FS.find(FS.cmpA), B = FS.find(FS.cmpB);
  if (!A || !B) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'Type two drivers from the list (top-100 ranked drivers).'; el.append(m); return; }
  const T = {}; for (const t of FS.rows('tournament')) T[t.player] = t;
  const ta = T[A.player] || {}, tb = T[B.player] || {};
  const vs = document.createElement('div'); vs.className = 'fp-vs';
  const side = (p, cls) => {
    const c = document.createElement('div'); c.className = 'fp-vs-card ' + cls + (p.player === FS.me ? ' me' : '');
    const n = document.createElement('b'); n.textContent = p.player;
    const o = document.createElement('div'); o.className = 'fp-vs-ovr'; o.append(FS.heat(p.overall, true));
    const s = document.createElement('span'); s.className = 'fs-muted'; s.textContent = '#' + p.overallRank + ' of ' + FS.count + ' · ' + p.region;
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
  row('Ranked OVR', A.rankedOverall, B.rankedOverall, 1);
  row('Tournament OVR', A.tourneyScore, B.tourneyScore, 1);
  row('Change in 7 days', A.ovrDelta7, B.ovrDelta7, 1, (v) => (v == null ? '—' : (v > 0 ? '+' : '') + v));
  row('Days since played', A.daysInactive, B.daysInactive, -1);
  for (const [m, k] of FS.MODES) {
    sec(m);
    row(m + ' OVR', A[k + 'skill'], B[k + 'skill'], 1);
    row('Rating', A[k + 'rating'], B[k + 'rating'], 1);
    row('Peak rating', A[k + 'peak'], B[k + 'peak'], 1);
    row('Win %', A[k + 'winPct'], B[k + 'winPct'], 1, (v) => (v == null ? '—' : v + '%'));
    row('Record', A[k + 'games'] ? A[k + 'wins'] + '-' + A[k + 'losses'] : null, B[k + 'games'] ? B[k + 'wins'] + '-' + B[k + 'losses'] : null, 0);
    row('Head-to-head score', A[k + 'cH2H'], B[k + 'cH2H'], 1);
    row('Best win streak', A[k + 'bestStreak'], B[k + 'bestStreak'], 1);
    row('Best robot', A[k + 'bestRobot'], B[k + 'bestRobot'], 0);
  }
  sec('Tournaments (last 3 official)');
  row('Tournament power', ta.tournamentPower, tb.tournamentPower, 1);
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
FS.ovr3 = (p) => (p.m3_skill != null ? p.m3_skill : Math.max(40, (p.overall ?? 70) - 4));
FS.chem = (a, b) => {
  const m = FS.together(a, b);
  if (!m || m.games < 5) return { bonus: 0, text: 'no games together' };
  const bonus = Math.max(-4, Math.min(4, ((m.winPct - 60) / 8) * Math.min(1, m.games / 20)));
  return { bonus, text: m.wins + '-' + m.losses + ' together' };
};
dash.draw('alliance', (el) => {
  el.replaceChildren();
  const P = FS.rows('players').filter((p) => p.overall != null); if (!P.length) return;
  const cap = FS.find(FS.alCap);
  if (!cap) { const m = document.createElement('p'); m.className = 'fs-muted'; m.textContent = 'Type a captain from the list to see suggested picks.'; el.append(m); return; }
  const taken = new Set((FS.alTaken || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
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
  FS.big(el, 'Tournament power', String(t.tournamentPower), '#' + t.tournamentRank + ' of ' + FS.rows('tournament').length, 'tournamentPower', t.player, 'tournament');
  FS.big(el, 'Titles', String(t.titles), t.events + (t.events === 1 ? ' event' : ' events') + ' · ' + t.points + ' points', 'titles', t.player, 'tournament');
  FS.big(el, 'Playoffs', t.playoffWins + '-' + t.playoffLosses, 'quals ' + t.qualWins + '-' + t.qualLosses, 'playoffWins', t.player, 'tournament');
  FS.big(el, 'Roles', t.captain + '/' + t.firstPick + '/' + t.secondPick, 'captain / 1st / 2nd pick', 'captain', t.player, 'tournament');
  const dl = document.createElement('dl'); dl.className = 'fs-kv'; dl.style.minWidth = '260px';
  const row = (a, b) => { const dt = document.createElement('dt'); dt.textContent = a; const dd = document.createElement('dd'); dd.textContent = b; dl.append(dt, dd); };
  row('Best win', t.bestWin || '—'); row('Clutch / upset wins', t.clutchWins + ' / ' + t.upsetWins); row('Comebacks', String(t.comebackSeries)); row('Best qual rank', t.bestQualRank || '—');
  el.append(dl);
});

FS.AWARDS = [
  ['titles', 'Most titles', 'Events won.', (r) => r.titles + ' titles · ' + r.events + ' events'],
  ['captainTitles', 'Best captains', 'Titles won as alliance captain.', (r) => r.captainTitles + ' as captain'],
  ['firstPickTitles', 'Best 1st picks', 'Titles won as the first pick.', (r) => r.firstPickTitles + ' as 1st pick'],
  ['secondPickTitles', 'Best 2nd picks', 'Titles won as the second pick.', (r) => r.secondPickTitles + ' as 2nd pick'],
  ['comebackSeries', 'Comeback kings', 'Series won after losing game 1.', (r) => r.comebackSeries + ' comebacks'],
  ['lowerBracketWins', 'Lower bracket runs', 'Wins after dropping to the lower bracket.', (r) => r.lowerBracketWins + ' wins · ' + r.lowerBracketTitles + ' titles'],
  ['clutchWins', 'Clutch', 'Wins decided by under 3% of the score.', (r) => r.clutchWins + ' clutch wins'],
  ['upsetWins', 'Giant slayers', 'Wins as the underdog.', (r) => r.upsetWins + ' upsets'],
  ['playoffWins', 'Playoff machines', 'Most playoff match wins.', (r) => r.playoffWins + '-' + r.playoffLosses],
  ['avgOppStrength', 'Toughest schedule', 'Strongest average opponents (3+ events).', (r) => FS.fmt(r.avgOppStrength) + ' avg opponent'],
  ['pointsPerEvent', 'Best per event', 'Most points per event (3+ events).', (r) => r.pointsPerEvent + ' per event']
];
dash.draw('t-awards', (el) => {
  const T = FS.rows('tournament');
  el.replaceChildren();
  if (!T.length) { el.classList.toggle('dash-skeleton', dash.data('tournament').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  for (const [f, title, desc, fmt] of FS.AWARDS) {
    const pool = (f === 'avgOppStrength' || f === 'pointsPerEvent') ? T.filter((r) => r.events >= 3) : T;
    const top = pool.filter((r) => r[f] != null && r[f] > 0).sort((a, b) => b[f] - a[f] || b.points - a.points).slice(0, 5);
    const c = document.createElement('div'); c.className = 'fs-award'; c.id = 'award-' + f;
    const h = document.createElement('h3'); h.textContent = title;
    const p = document.createElement('p'); p.textContent = desc;
    const l = document.createElement('div'); l.className = 'fs-list';
    c.append(h, p, l); el.append(c);
    FS.list(l, top.map((r, i) => [(i + 1) + '. ' + r.player + (r.player === FS.me ? ' (you)' : ''), fmt(r)]));
  }
});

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
    const td = (v, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = v == null || v === '' ? '—' : v; tr.append(c); };
    td(r.tournamentRank, 'n'); td(r.player);
    const c = document.createElement('td'); const w = document.createElement('span'); w.className = 'fs-sk'; w.append(FS.bar(r.tournamentPower, FS.color(r))); const n = document.createElement('span'); n.textContent = r.tournamentPower; w.append(n); c.append(w); tr.append(c);
    for (const f of ['eventScore', 'overall', 'points', 'events', 'titles', 'finals', 'top4', 'qualWins', 'qualLosses', 'qualSos', 'playoffWins', 'playoffLosses', 'playoffSos', 'captain', 'firstPick', 'secondPick', 'captainTitles', 'firstPickTitles', 'secondPickTitles', 'comebackSeries', 'lowerBracketWins', 'lowerBracketTitles', 'clutchWins', 'upsetWins']) td(r[f], 'n');
    td(r.avgOppStrength == null ? null : FS.fmt(r.avgOppStrength), 'n'); td(r.bestQualRank);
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
  FS.big(head, 'Tournament power', String(t.tournamentPower), '#' + t.tournamentRank + ' · event score ' + t.eventScore, 'tournamentPower', t.player, 'tournament');
  FS.big(head, 'Titles', String(t.titles), t.finals + ' finals · ' + t.top4 + ' top 4', 'titles', t.player, 'tournament');
  FS.big(head, 'Playoffs', t.playoffWins + '-' + t.playoffLosses, 'quals ' + t.qualWins + '-' + t.qualLosses, 'playoffWins', t.player, 'tournament');
  const two = document.createElement('div'); two.className = 'fs-people';
  const a = document.createElement('div'); const ah = document.createElement('h3'); ah.textContent = 'Roles'; const al = document.createElement('div'); al.className = 'fs-list'; a.append(ah, al);
  const b = document.createElement('div'); const bh = document.createElement('h3'); bh.textContent = 'Highlights'; const bl = document.createElement('div'); bl.className = 'fs-list'; b.append(bh, bl);
  const c = document.createElement('div'); const ch = document.createElement('h3'); ch.textContent = 'People'; const cl = document.createElement('div'); cl.className = 'fs-list'; c.append(ch, cl);
  two.append(a, b, c);
  const evWrap = document.createElement('div'); evWrap.className = 'fs-head';
  const eh = document.createElement('h3'); eh.textContent = 'Events';
  const wrap = document.createElement('div'); wrap.className = 'fs-wrap';
  const tbl = document.createElement('table'); tbl.className = 'fs-mini';
  const hr = document.createElement('tr');
  for (const [txt, n] of [['Date'], ['Event'], ['Role'], ['Qual rank', 1], ['Quals', 1], ['Playoffs', 1], ['Place', 1], ['SOS', 1], ['Points', 1]]) { const th = document.createElement('th'); th.textContent = txt; if (n) th.className = 'n'; hr.append(th); }
  const thd = document.createElement('thead'); thd.append(hr);
  const tb = document.createElement('tbody');
  const ROLE = { captain: 'Captain', first: '1st pick', second: '2nd pick', backup: 'Backup', member: 'Member', 'super finals': 'Super finals' };
  for (const e of FS.rows('playerEvents').filter((x) => x.player === t.player).sort((x, y) => String(y.date).localeCompare(String(x.date)))) {
    const tr = document.createElement('tr');
    const cell = (v, n) => { const cc = document.createElement('td'); cc.textContent = v == null ? '—' : v; if (n) cc.className = 'n'; tr.append(cc); };
    cell(e.date); cell(e.event); cell(ROLE[e.role] || e.role); cell(e.qualRank ? '#' + e.qualRank : null, 1);
    cell(e.qualWins != null && (e.qualWins + e.qualLosses) ? e.qualWins + '-' + e.qualLosses : null, 1); cell(e.playoffWins != null && (e.playoffWins + e.playoffLosses) ? e.playoffWins + '-' + e.playoffLosses : null, 1);
    cell(e.place ? '#' + e.place + ' of ' + e.teams : null, 1); cell(e.sos ? FS.fmt(e.sos) : null, 1); cell(e.points, 1);
    tb.append(tr);
  }
  tbl.append(thd, tb); wrap.append(tbl);
  const note = document.createElement('p'); note.className = 'fs-muted'; note.textContent = '★ marks an official event.';
  evWrap.append(eh, wrap, note);
  el.append(head, two, evWrap);
  FS.list(al, [['Captain', t.captain + ' events · ' + t.captainTitles + ' titles · ' + t.captainWins + ' wins'], ['1st pick', t.firstPick + ' events · ' + t.firstPickTitles + ' titles · ' + t.firstPickWins + ' wins'], ['2nd pick', t.secondPick + ' events · ' + t.secondPickTitles + ' titles · ' + t.secondPickWins + ' wins'], ['Backup', t.backup + ' events']]);
  FS.list(bl, [['Best win', t.bestWin || '—'], ['Comebacks', String(t.comebackSeries)], ['Lower bracket', t.lowerBracketWins + ' wins · ' + t.lowerBracketTitles + ' titles'], ['Clutch wins', String(t.clutchWins)], ['Upset wins', String(t.upsetWins)], ['Avg opponent', t.avgOppStrength == null ? '—' : FS.fmt(t.avgOppStrength)], ['Best qual rank', t.bestQualRank || '—']]);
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
  if (!rows.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 9; td.className = 'fs-muted'; td.textContent = 'No qualification matches in this event.'; tr.append(td); tb.append(tr); return; }
  const dif = rows.map((r) => r.difficulty).filter((x) => x != null).sort((a, b) => a - b); const dhi = dif[Math.floor(dif.length * 0.75)], dlo = dif[Math.floor(dif.length * 0.25)];
  for (const r of rows) {
    const tr = document.createElement('tr'); tr.setAttribute('data-key', encodeURIComponent(r.player)); if (r.player === FS.me) tr.classList.add('me');
    const td = (v, n) => { const c = document.createElement('td'); c.textContent = v == null ? '—' : v; if (n) c.className = 'n'; tr.append(c); return c; };
    td(r.rank, 1); td(r.player); td(r.wins + '-' + r.losses + (r.ties ? '-' + r.ties : ''), 1); td(r.avgRp, 1); td(FS.fmt(r.avgScore), 1); td(FS.fmt(r.strength), 1);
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
  n.textContent = left > 0 ? ' · next update in ' + Math.floor(left / 6e4) + ':' + pad(Math.floor((left % 6e4) / 1000)) : ' · update due now';
  el.append(n);
  if (m.fullAt) el.append(' · full refresh daily at ' + (m.fullDailyAtHour ?? 4) + ':00');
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
  let rating = null, src = '', skill = 50, strength = null, pen = 0;
  if (p) {
    pen = p.inactivityPenalty || 0;
    if (p[k + 'rating'] != null && p[k + 'games'] >= 5) { rating = p[k + 'rating']; src = FS.pmode + 'v' + FS.pmode + ' rating'; }
    else { rating = Math.max(p.m1_rating || 0, p.m2_rating || 0, p.m3_rating || 0); src = 'best rating in another mode'; }
    skill = p[k + 'skill'] ?? p.overall ?? 50;
    strength = p[k + 'strength'];
  }
  if (manual) { rating = manual; src = 'your rating'; }
  if (rating == null) { rating = 1000; src = t ? 'tournament driver, assumed 1,000' : 'not found, assumed 1,000'; }
  rating -= 8 * pen;
  if (strength == null) strength = (rating - 1350) / 300;
  return { name: p ? p.player : (t ? t.player : name.trim()), found: !!(p || t), rating, skill, strength, src, pen };
};
dash.draw('predict', (el) => {
  el.replaceChildren();
  if (dash.data('players').status !== 'ok') { el.classList.toggle('dash-skeleton', dash.data('players').status === 'loading'); return; }
  el.classList.remove('dash-skeleton');
  const side = (s) => { const out = []; for (let i = 1; i <= FS.pmode; i++) { const n = (document.getElementById('p' + s + i) || {}).value || ''; const r = Number((document.getElementById('r' + s + i) || {}).value) || null; if (n.trim() || r) out.push(FS.lookup(n || 'Unnamed', r)); } return out; };
  const A = side('a'), B = side('b');
  if (A.length < FS.pmode || B.length < FS.pmode) { const p = document.createElement('p'); p.className = 'fs-muted'; p.textContent = 'Fill in ' + FS.pmode + (FS.pmode === 1 ? ' driver' : ' drivers') + ' on each side to see a prediction.'; el.append(p); return; }
  const avg = (a, f) => a.reduce((s, x) => s + x[f], 0) / a.length;
  const sum = (a, f) => a.reduce((s, x) => s + x[f], 0);
  const dR = avg(A, 'rating') - avg(B, 'rating');
  const dS = (sum(A, 'strength') - sum(B, 'strength')) / Math.sqrt(FS.pmode);
  const dK = (avg(A, 'skill') - avg(B, 'skill')) / 6.5;
  const logit = 0.45 * dR * Math.LN10 / 400 + 0.35 * dS + 0.2 * dK;
  const pa = 1 / (1 + Math.exp(-logit));
  const pct = Math.round(pa * 100);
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
  row('Average rating', FS.fmt(Math.round(avg(A, 'rating'))) + ' vs ' + FS.fmt(Math.round(avg(B, 'rating'))) + ' (' + (dR >= 0 ? '+' : '') + Math.round(dR) + ' blue)');
  row('Head-to-head strength', (dS >= 0 ? 'Blue ' : 'Red ') + 'ahead by ' + Math.abs(dS).toFixed(2));
  row('Average skill', Math.round(avg(A, 'skill')) + ' vs ' + Math.round(avg(B, 'skill')));
  const who = document.createElement('div'); who.className = 'fs-list';
  FS.list(who, [...A.map((x) => ['Blue · ' + x.name, FS.fmt(Math.round(x.rating)) + ' (' + x.src + (x.pen ? ', -' + x.pen + ' inactive' : '') + ')']), ...B.map((x) => ['Red · ' + x.name, FS.fmt(Math.round(x.rating)) + ' (' + x.src + (x.pen ? ', -' + x.pen + ' inactive' : '') + ')'])]);
  el.append(odds, split, verdict, dl, who);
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
  th.addEventListener('click', go);
  th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
});
document.querySelectorAll('table th[data-field]').forEach((th) => {
  const f = th.getAttribute('data-field');
  const src = th.closest('table').getAttribute('data-source');
  if (FS.HIDE.has(f) && !(f === 'overall' && src === 'players')) th.classList.add('x');
});
document.querySelectorAll('.fs-allbtn').forEach((btn) => btn.addEventListener('click', () => {
  FS.all = !FS.all;
  document.querySelectorAll('.fs').forEach((r) => r.classList.toggle('fs-all', FS.all));
  document.querySelectorAll('.fs-allbtn').forEach((b) => b.setAttribute('aria-pressed', String(FS.all)));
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
/* Season menu: switching loads that season's data (?season=1, 2 or all) */
{
  const C = window.FP_SEASONS || { current: '1', seasons: [{ id: '1', name: 'Season 1', status: 'live' }], withData: ['1'] };
  const sel = (window.FP_SEASON_SEL || {}).id || C.current;
  const nameOf = (id) => (id === 'all' ? 'All seasons' : ((C.seasons.find((s) => s.id === id) || {}).name || 'Season ' + id));
  const go = (id) => { const u = new URL(location.href); if (id === C.current) u.searchParams.delete('season'); else u.searchParams.set('season', id); location.href = u.toString(); };
  FS.seasonName = nameOf(sel);
  document.querySelectorAll('#fp-season-name').forEach((e) => { e.textContent = nameOf(sel); });
  document.querySelectorAll('#fp-season-menu').forEach((menu) => {
    const item = (id, sub) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); if (id === sel) b.classList.add('on');
      const t = document.createElement('b'); t.textContent = nameOf(id); const s = document.createElement('span'); s.textContent = sub;
      b.append(t, s); b.addEventListener('click', () => go(id)); menu.append(b);
    };
    for (const s of C.seasons) item(s.id, s.status === 'live' ? 'Live · updates every hour' : s.status === 'ended' ? 'Final results' : 'Not started yet');
    menu.append(document.createElement('hr'));
    item('all', 'Every season combined');
  });
  document.querySelectorAll('#fp-season-btn').forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation(); const dd = btn.closest('.fp-dd'); const open = !dd.classList.contains('open');
    FS.closeMenus(); dd.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open));
  }));
  if (window.FP_SEASON_EMPTY) {
    document.querySelectorAll('.fs').forEach((r) => r.classList.add('fp-empty'));
    const note = document.getElementById('fp-empty-note');
    if (note) {
      note.hidden = false;
      document.getElementById('fp-empty-title').textContent = nameOf(sel) + " hasn't started yet";
      const live = C.seasons.find((s) => s.status === 'live');
      document.getElementById('fp-empty-text').textContent = (live ? live.name + ' is still being updated. ' : '') + 'Stats for ' + nameOf(sel) + ' will show up here as soon as it begins.';
      const acts = document.getElementById('fp-empty-actions');
      for (const id of [...C.withData, 'all']) { const b = document.createElement('button'); b.type = 'button'; b.className = 'fs-plain-btn'; b.textContent = 'See ' + nameOf(id); b.addEventListener('click', () => go(id)); acts.append(b); }
    }
  }
}
{
  const views = [...document.querySelectorAll('[data-view-panel]')].map((s) => s.getAttribute('data-view-panel'));
  const fromLink = (location.hash || '').slice(1);
  FS.show(views.includes(fromLink) ? fromLink : (FS.me ? 'profile' : 'rankings'));
  window.addEventListener('hashchange', () => { const v = (location.hash || '').slice(1); if (views.includes(v)) FS.show(v); });
}
