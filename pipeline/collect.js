/* Adds a temporary "Copy First Pick data" button; a real click on it copies window.__FP.out to the clipboard, then the button removes itself. */
window.FP_COPY_BUTTON = function () {
  document.getElementById('__fpcopy')?.remove();
  const b = document.createElement('button'); b.id = '__fpcopy'; b.textContent = 'Copy First Pick data';
  b.style.cssText = 'position:fixed;top:80px;left:20px;z-index:2147483647;padding:12px 18px;background:#e8b100;color:#000;font:600 15px system-ui;border:0;border-radius:6px';
  b.onclick = async () => { try { await navigator.clipboard.writeText(window.__FP.out); window.__FP.copied = window.__FP.out.length; b.remove(); } catch (e) { b.textContent = 'Copy failed: ' + e.message; } };
  document.body.append(b); return 'button ready';
};

/* First Pick collector. Runs inside a signed-in rebuilt.frsim.com tab.
   Usage (as the last line of the pasted script):  FP_COLLECT('light')  or  FP_COLLECT('full')
   - light: reads the 1v1/2v2/3v3 top-100 boards and the public tournament data (about a minute).
   - full:  also opens every top-100 driver's profile and People tab and recomputes every score (5-10 minutes).
   Progress is in window.__FP.progress; the finished JSON string is in window.__FP.out. */
window.FP_COLLECT = async function (MODE) {
  const API = 'https://reefscape-ws.frsim.com';
  const ME_MODES = [['1v1', 'm1_', 1], ['2v2', 'm2_', 2], ['3v3', 'm3_', 3]];
  const RANKS = { 'Wood I': 50, 'Wood II': 150, 'Wood III': 250, 'Polycarb I': 350, 'Polycarb II': 450, 'Polycarb III': 550, 'Aluminum I': 650, 'Aluminum II': 750, 'Aluminum III': 850, 'Titanium I': 950, 'Titanium II': 1050, 'Titanium III': 1150, 'Champion I': 1250, 'Champion II': 1350, 'Champion III': 1450, 'Einstein I': 1550, 'Einstein II': 1650, 'Einstein III': 1750 };
  const sl = (ms) => new Promise((r) => setTimeout(r, ms));
  const wait = async (f, t = 8000) => { const s = Date.now(); while (Date.now() - s < t) { if (f()) return true; await sl(120); } return false; };
  const FP = window.__FP = window.__FP || { profiles: {}, people: {} };
  FP.progress = { mode: MODE, step: 'starting', done: false, error: null };
  const step = (s) => { FP.progress.step = s; };

  // Capture profile/people responses the site itself loads (it adds the sign-in header).
  if (!FP.patched) {
    FP.patched = true;
    const grab = (u, t) => {
      const m = (u || '').match(/account\/(profile|people)\?name=([^&]+)/); if (!m) return;
      try { const j = JSON.parse(t); const n = decodeURIComponent(m[2]); if (m[1] === 'profile') FP.profiles[n] = j.profile; else FP.people[n] = j.people; } catch (e) { /* ignore */ }
    };
    const f0 = window.fetch;
    window.fetch = async function (i, o) { const r = await f0.apply(this, arguments); try { const u = typeof i === 'string' ? i : i.url; if (/account\/(profile|people)/.test(u)) r.clone().text().then((t) => grab(u, t)); } catch (e) { } return r; };
    const o0 = XMLHttpRequest.prototype.open, s0 = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (m, u) { this.__u = u; return o0.apply(this, arguments); };
    XMLHttpRequest.prototype.send = function () { this.addEventListener('load', () => grab(this.__u, this.responseText)); return s0.apply(this, arguments); };
  }

  try {
    // ---------- 1. Leaderboards ----------
    step('opening ranked boards');
    const boardBtns = () => [...document.querySelectorAll("button[title$=\"'s profile\"]")].filter((b) => !b.closest('[role=dialog]'));
    if (!boardBtns().length) {
      const r = [...document.querySelectorAll('button,a')].find((e) => /^Ranked/.test((e.innerText || '').trim()));
      if (r) r.click();
      if (!(await wait(() => boardBtns().length, 15000))) throw new Error('Could not open the Ranked page. Make sure this tab is rebuilt.frsim.com and you are signed in.');
    }
    const tabBtn = (m) => [...document.querySelectorAll('[role=tab]')].find((t) => t.innerText.includes(m) && !t.closest('[role=dialog]'));
    const boards = {};
    for (const [m] of ME_MODES) {
      step('reading ' + m + ' board');
      const tb = tabBtn(m); if (tb) tb.click(); await sl(1800);
      boards[m] = boardBtns().map((b, i) => {
        const name = b.title.replace(/'s profile$/, '');
        const li = b.closest('li') || b.parentElement;
        const lines = (li ? li.innerText : '').split('\n').map((s) => s.trim()).filter(Boolean);
        const rec = lines.find((l) => /\d+-\d+.*games/.test(l)) || '';
        const mm = rec.match(/(\d+)-(\d+)(?:-(\d+))?\s*·\s*(\d+)\s*games(?:\s*·\s*(.+))?/) || [];
        const rating = Number((lines[lines.length - 1] || '').replace(/,/g, ''));
        const rank = lines.find((l) => /^(Wood|Polycarb|Aluminum|Titanium|Champion|Einstein) I{1,3}$/.test(l)) || null;
        const region = lines.find((l) => /^[A-Z]{2}$/.test(l)) || null;
        return { place: i + 1, player: name, region, wins: Number(mm[1] || 0), losses: Number(mm[2] || 0), draws: Number(mm[3] || 0), games: Number(mm[4] || 0), robot: mm[5] || null, rank, rating: isFinite(rating) ? rating : null };
      });
    }

    // ---------- 2. Profiles (full only) ----------
    const names = [...new Set(Object.values(boards).flat().map((r) => r.player))];
    if (MODE === 'full') {
      FP.profiles = {}; FP.people = {};
      for (const [m] of ME_MODES) {
        const tb = tabBtn(m); if (tb) tb.click(); await sl(1500);
        for (const n of boards[m].map((r) => r.player)) {
          if (FP.profiles[n] && FP.people[n]) continue;
          step('profile ' + (Object.keys(FP.people).length + 1) + ' of ' + names.length + ': ' + n);
          const b = boardBtns().find((x) => x.title === n + "'s profile"); if (!b) continue;
          b.click(); await wait(() => FP.profiles[n]); await sl(250);
          const pt = [...document.querySelectorAll('[role=dialog] [role=tab]')].find((t) => t.innerText.trim().toUpperCase() === 'PEOPLE'); if (pt) pt.click();
          await wait(() => FP.people[n]); await sl(200);
          const c = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'Close'); if (c) c.click(); await sl(400);
        }
      }
    }

    // ---------- 3. Tournaments (public) ----------
    step('reading tournaments');
    const EV = {};
    const getEv = async (id) => EV[id] || (EV[id] = (await (await fetch(API + '/events/' + id)).json()).event);
    const list = (await (await fetch(API + '/events')).json()).events;
    const official = [];
    for (const e of list.filter((e) => e.status === 'done' && e.official && !/test/i.test(e.name) && e.teams >= 4)) {
      const d = await getEv(e.id); official.push({ id: e.id, name: e.name, game: e.game, size: e.size, date: new Date(d.started || d.ended).toISOString().slice(0, 10), ended: d.ended || d.started });
    }
    official.sort((a, b) => b.date.localeCompare(a.date));
    const last3 = official.slice(0, 3);
    for (const e of last3) for (const dv of EV[e.id].divisions || []) await getEv(dv.id);
    const upcoming = list.filter((e) => e.official && e.status === 'open').map((e) => ({ name: e.name, startsAt: e.startsAt })).sort((a, b) => a.startsAt - b.startsAt);

    // ---------- 4. Ratings used as strength ----------
    const peak = {};
    for (const e of Object.values(EV)) {
      for (const r of e.rankings || []) if (r.peak && RANKS[r.peak]) peak[r.name.toLowerCase()] = RANKS[r.peak];
      for (const k in e.reps || {}) { const p = e.reps[k] && e.reps[k].peak; if (p && RANKS[p]) peak[k.toLowerCase()] = Math.max(peak[k.toLowerCase()] || 0, RANKS[p]); }
    }
    const boardRating = {};
    for (const [m, , s] of ME_MODES) for (const r of boards[m]) (boardRating[r.player] = boardRating[r.player] || {})[s] = r;
    const profRating = (n, s) => { const pr = FP.profiles[n]; if (!pr) return null; const md = pr.rebuiltRanked && pr.rebuiltRanked.modes; const x = md && md[s + 'v' + s]; return x && x.games >= 5 ? x.rating : null; };
    const maxRating = (n) => { const pr = FP.profiles[n]; if (pr && pr.rebuiltRanked) return Math.max(0, ...Object.values(pr.rebuiltRanked.modes || {}).map((x) => x.rating || 0)); const b = boardRating[n]; return b ? Math.max(...Object.values(b).map((r) => r.rating || 0)) : 0; };
    // A driver's event strength: their rating in the event's mode. If they rarely play that mode, it is blended toward
    // their rating in another mode (converted to this mode's scale), so a star who mostly plays 2v2 isn't treated as weak in 3v3.
    const MS = {};
    for (const [m, , s] of ME_MODES) { const v = boards[m].map((r) => r.rating).filter((x) => x); const mu = v.reduce((a, b) => a + b, 0) / Math.max(1, v.length); MS[s] = [mu, Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, v.length)) || 150]; }
    const modeInfo = (n, s) => {
      const pr = FP.profiles[n]; const x = pr && pr.rebuiltRanked && pr.rebuiltRanked.modes && pr.rebuiltRanked.modes[s + 'v' + s];
      if (x && x.rating) return [x.rating, x.games || 0];
      const b = boardRating[n] && boardRating[n][s]; return b && b.rating ? [b.rating, b.games || 0] : null;
    };
    const strength = (n, size) => {
      const own = modeInfo(n, size); let best = null;
      for (const s of [1, 2, 3]) { if (s === size) continue; const o = modeInfo(n, s); if (!o || o[1] < 20) continue; const c = MS[size][0] + (o[0] - MS[s][0]) / MS[s][1] * MS[size][1]; if (best == null || c > best) best = c; }
      if (own && own[1] >= 5) { const w = best != null && best > own[0] ? Math.max(0, 1 - own[1] / 100) * 0.5 : 0; return own[0] * (1 - w) + (best || 0) * w; }
      if (best != null) return best;
      return maxRating(n) || peak[n.toLowerCase()] || 900;
    };

    // ---------- 5. Tournament scoring ----------
    step('scoring tournaments');
    const E = (a, b) => 1 / (1 + Math.pow(10, (b - a) / 400));
    const S = {}; const evRows = [], peRows = [], qualRows = [], poRows = [];
    const pl = (n) => S[n] = S[n] || { player: n, events: 0, titles: 0, finals: 0, top4: 0, points: 0, playoffW: 0, playoffL: 0, qualW: 0, qualL: 0, qualOpp: 0, qualOppN: 0, poOpp: 0, poOppN: 0, comebackSeries: 0, lowerWins: 0, lowerTitles: 0, clutchWins: 0, upsetWins: 0, bestWin: null, bestWinStr: 0, captain: 0, first: 0, second: 0, backup: 0, member: 0, capTitles: 0, firstTitles: 0, secondTitles: 0, capW: 0, firstW: 0, secondW: 0, bestQual: null, with: {}, vs: {} };
    const proc = (e, meta, isParent) => {
      const size = meta.size, label = meta.name + (meta.div ? ' · ' + meta.div : '');
      const teams = {}; for (const t of e.teams || []) teams[t.id] = { ...t, names: t.members.map((m) => m.name).filter((n) => n !== t.bench || t.members.length <= size) };
      const role = {};
      if (e.selection && e.selection.alliances && e.selection.alliances.length) { for (const a of e.selection.alliances) { role[a.captain] = 'captain'; (a.picks || []).forEach((p, i) => role[p] = i === 0 ? 'first' : i === 1 ? 'second' : 'backup'); } }
      else for (const t of Object.values(teams)) t.names.forEach((n) => role[n] = n === t.captain ? 'captain' : 'member');
      const avgStr = (arr) => arr.length ? arr.reduce((s, n) => s + strength(n, size), 0) / arr.length : 900;
      const tstr = (id) => avgStr((teams[id] || { names: [] }).names);
      const field = Object.keys(teams).map(tstr).sort((a, b) => b - a).slice(0, 8);
      const fieldStr = field.length ? field.reduce((a, b) => a + b, 0) / field.length : 900;
      // Event value: stronger fields count more, and older events fade (newest 100%, then 85%, then 70%).
      const w = 1.5 * Math.max(0.4, fieldStr / 1300) * (meta.recency || 1);
      const per = {}; const P = (n) => per[n] = per[n] || { w: 0, l: 0, pts: 0, qw: 0, ql: 0, pw: 0, pl: 0, opp: 0, oppN: 0 };
      // Draft role share of playoff and placement credit: picks are often carried by their captain, so they get less.
      const roleMul = (n) => ({ captain: 1, first: 0.8, second: 0.55, backup: 0.4 })[role[n]] ?? 1;
      const award = (win, lose, ws, ls, mult, margin, lower, kind) => {
        const ex = E(ws, ls);
        for (const n of win) { const s = pl(n), p = P(n); const g = 20 * (1 - ex) * w * mult * (kind === 'p' ? roleMul(n) : 1); s.points += g; p.pts += g; p.w++; p.opp += ls; p.oppN++;
          if (kind === 'q') { s.qualW++; p.qw++; s.qualOpp += ls; s.qualOppN++; } else { s.playoffW++; p.pw++; s.poOpp += ls; s.poOppN++; }
          if (ls > s.bestWinStr) { s.bestWinStr = ls; s.bestWin = lose.join(', ') + ' (' + meta.name + ')'; }
          if (ex < 0.4) s.upsetWins++; if (margin < 0.03) s.clutchWins++; if (lower) s.lowerWins++;
          for (const m of win) if (m !== n) { s.with[m] = s.with[m] || [0, 0]; s.with[m][0]++; } for (const o of lose) { s.vs[o] = s.vs[o] || [0, 0]; s.vs[o][0]++; } }
        for (const n of lose) { const s = pl(n), p = P(n); const g = -8 * (1 - ex) * w * mult; s.points += g; p.pts += g; p.l++; p.opp += ws; p.oppN++;
          if (kind === 'q') { s.qualL++; p.ql++; s.qualOpp += ws; s.qualOppN++; } else { s.playoffL++; p.pl++; s.poOpp += ws; s.poOppN++; }
          for (const m of lose) if (m !== n) { s.with[m] = s.with[m] || [0, 0]; s.with[m][1]++; } for (const o of win) { s.vs[o] = s.vs[o] || [0, 0]; s.vs[o][1]++; } }
      };
      for (const se of (e.bracket && e.bracket.series) || []) {
        const A = teams[se.teamA], B = teams[se.teamB]; if (!A || !B) continue;
        const sa = tstr(se.teamA), sb = tstr(se.teamB); let first = null; const scores = [];
        for (const g of se.games || []) {
          if (!g.winner || g.by) continue; const [x, y] = g.score || [0, 0]; scores.push(x + '-' + y);
          const margin = Math.abs(x - y) / Math.max(1, x + y), aw = g.winner === 'a'; if (first == null) first = g.winner;
          award(aw ? A.names : B.names, aw ? B.names : A.names, aw ? sa : sb, aw ? sb : sa, 1, margin, se.bracket === 'l', 'p');
          for (const n of aw ? A.names : B.names) { const r = role[n]; if (r === 'captain') pl(n).capW++; else if (r === 'first') pl(n).firstW++; else if (r === 'second') pl(n).secondW++; }
        }
        if (se.result && first && first !== se.result && (se.games || []).length > 1) (se.result === 'a' ? A : B).names.forEach((n) => pl(n).comebackSeries++);
        if (se.result) poRows.push({ eventId: meta.id, event: label, date: meta.date, round: se.label || se.id, bracket: se.bracket === 'l' ? 'Lower' : se.bracket === 'w' ? 'Upper' : 'Finals',
          sideA: (A.name || '') + ': ' + A.names.join(', '), sideB: (B.name || '') + ': ' + B.names.join(', '), strengthA: Math.round(sa), strengthB: Math.round(sb),
          score: scores.join(' / '), winner: se.result === 'a' ? (A.name || 'A') : (B.name || 'B'), upset: (se.result === 'a' ? sa : sb) < (se.result === 'a' ? sb : sa) - 50 });
      }
      const qualSeen = {}, qualMates = {};
      for (const q of e.quals || []) {
        if (!q.result || q.forfeit) continue;
        const R = q.red.map((x) => x.name), Bl = q.blue.map((x) => x.name), sr = avgStr(R), sbl = avgStr(Bl);
        const [x, y] = q.score || [0, 0]; const margin = Math.abs(x - y) / Math.max(1, x + y);
        for (const n of R) { (qualSeen[n] = qualSeen[n] || []).push(sbl); } for (const n of Bl) { (qualSeen[n] = qualSeen[n] || []).push(sr); }
        const mates = (side, n) => { const o = side.filter((x) => x !== n); return o.length ? avgStr(o) : null; };
        for (const n of R) { const v = mates(R, n); if (v != null) (qualMates[n] = qualMates[n] || []).push(v); }
        for (const n of Bl) { const v = mates(Bl, n); if (v != null) (qualMates[n] = qualMates[n] || []).push(v); }
        if (q.result === 'a') award(R, Bl, sr, sbl, 0.5, margin, false, 'q'); else if (q.result === 'b') award(Bl, R, sbl, sr, 0.5, margin, false, 'q');
      }
      for (const r of e.rankings || []) {
        const s = pl(r.name); if (s.bestQual == null || r.rank < s.bestQual.rank) s.bestQual = { rank: r.rank, of: e.rankings.length };
        const opp = qualSeen[r.name] || [], mt = qualMates[r.name] || [];
        const avgOf = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
        const sos = avgOf(opp), partners = avgOf(mt);
        qualRows.push({ eventId: meta.id, event: label, date: meta.date, rank: r.rank, of: e.rankings.length, player: r.name, wins: r.wins, losses: r.losses, ties: r.ties || 0,
          avgRp: Math.round((r.avgRp || 0) * 100) / 100, avgScore: Math.round(r.avgScore || 0), strength: Math.round(strength(r.name, size)), sos, partners,
          difficulty: sos != null && partners != null ? sos - partners : null });
      }
      const placeOf = {}; for (const p of e.placings || []) for (const id of p.teams) placeOf[id] = p.place;
      const lowerTeams = new Set(((e.bracket && e.bracket.series) || []).filter((s) => s.bracket === 'l').flatMap((s) => [s.teamA, s.teamB]));
      const champId = Object.keys(placeOf).find((id) => placeOf[id] === 1);
      for (const t of Object.values(teams)) {
        const place = placeOf[t.id] ?? null; const bonus = place === 1 ? 40 : place === 2 ? 25 : place === 3 ? 15 : place === 4 ? 10 : 0;
        for (const n of t.names.concat(t.bench && !t.names.includes(t.bench) ? [t.bench] : [])) {
          const s = pl(n), p = P(n), r = role[n] || 'member';
          if (!isParent) { s.events++; s[r] = (s[r] || 0) + 1; }
          const b = bonus * w * (isParent ? 0.75 : 1) * roleMul(n); s.points += b; p.pts += b;
          if (place === 1 && !isParent) { s.titles++; if (r === 'captain') s.capTitles++; else if (r === 'first') s.firstTitles++; else if (r === 'second') s.secondTitles++; if (lowerTeams.has(t.id)) s.lowerTitles++; }
          if (place === 2 && !isParent) s.finals++; if (place && place <= 4 && !isParent) s.top4++;
          const qr = (e.rankings || []).find((x) => x.name === n);
          peRows.push({ player: n, event: label, eventId: meta.id, date: meta.date, game: meta.game, mode: size + 'v' + size, official: true, role: isParent ? 'super finals' : r, place, teams: Object.keys(teams).length,
            qualRank: qr ? qr.rank : null, qualWins: p.qw, qualLosses: p.ql, playoffWins: p.pw, playoffLosses: p.pl, wins: p.w, losses: p.l, sos: p.oppN ? Math.round(p.opp / p.oppN) : null, points: Math.round(p.pts * 10) / 10 });
        }
      }
      const champ = champId && teams[champId];
      evRows.push({ event: label, eventId: meta.id, date: meta.date, game: meta.game, mode: size + 'v' + size, official: true, teams: Object.keys(teams).length, quals: (e.quals || []).length,
        fieldStrength: Math.round(fieldStr), weight: Math.round(w * 100) / 100, champion: champ ? champ.names.join(', ') : null, championFromLower: champId ? lowerTeams.has(champId) : false });
    };
    for (const [i, m0] of last3.entries()) { const m = { ...m0, recency: [1, 0.85, 0.7][i] || 0.7 }; const e = EV[m.id]; if (e.divisions && e.divisions.length) { for (const dv of e.divisions) { const de = EV[dv.id]; if (de) proc(de, { ...m, id: dv.id, div: dv.name }, false); } proc(e, { ...m, div: 'Super finals' }, true); } else proc(e, m, false); }

    const top = (o, best) => { const c = Object.entries(o).filter(([, r]) => r[0] + r[1] >= 2).map(([x, r]) => [x, r, (r[0] + 1) / (r[0] + r[1] + 2)]).sort((a, b) => best ? b[2] - a[2] || b[1][0] - a[1][0] : a[2] - b[2] || b[1][1] - a[1][1]); return c[0]; };
    const tournament = Object.values(S).filter((s) => s.events > 0).map((s) => {
      const bw = top(s.with, true), bv = top(s.vs, true), wv = top(s.vs, false);
      return { player: s.player, events: s.events, titles: s.titles, finals: s.finals, top4: s.top4, points: Math.round(s.points), pointsPerEvent: Math.round(s.points / s.events),
        qualWins: s.qualW, qualLosses: s.qualL, qualSos: s.qualOppN ? Math.round(s.qualOpp / s.qualOppN) : null,
        playoffWins: s.playoffW, playoffLosses: s.playoffL, playoffSos: s.poOppN ? Math.round(s.poOpp / s.poOppN) : null,
        avgOppStrength: (s.qualOppN + s.poOppN) ? Math.round((s.qualOpp + s.poOpp) / (s.qualOppN + s.poOppN)) : null,
        captain: s.captain || 0, firstPick: s.first || 0, secondPick: s.second || 0, backup: s.backup || 0, captainTitles: s.capTitles, firstPickTitles: s.firstTitles, secondPickTitles: s.secondTitles,
        captainWins: s.capW, firstPickWins: s.firstW, secondPickWins: s.secondW, comebackSeries: s.comebackSeries, lowerBracketWins: s.lowerWins, lowerBracketTitles: s.lowerTitles,
        clutchWins: s.clutchWins, upsetWins: s.upsetWins, bestWin: s.bestWin, bestQualRank: s.bestQual ? s.bestQual.rank + ' of ' + s.bestQual.of : null,
        bestEventTeammate: bw ? bw[0] : null, bestEventTeammateRec: bw ? bw[1].join('-') : null, bestEventMatchup: bv ? bv[0] : null, bestEventMatchupRec: bv ? bv[1].join('-') : null,
        toughestEventMatchup: wv && wv[0] !== (bv && bv[0]) ? wv[0] : null, toughestEventMatchupRec: wv && wv[0] !== (bv && bv[0]) ? wv[1].join('-') : null };
    });
    const out = { mode: MODE, generatedAt: new Date().toISOString(), boards, upcoming, lastEvents: last3.map((e) => ({ name: e.name, date: e.date })), tournament, events: evRows, playerEvents: peRows, eventQuals: qualRows, eventPlayoffs: poRows };

    // ---------- 6. Ranked scoring (full only) ----------
    if (MODE === 'full') { step('scoring ranked'); Object.assign(out, window.FP_SCORE_RANKED(names, FP.profiles, FP.people, boards)); }

    // Tournament rows need ranked overall (full: fresh; light: merged later in PowerShell)
    FP.out = JSON.stringify(out);
    step('done'); FP.progress.done = true; FP.progress.size = FP.out.length;
    return { ok: true, size: FP.out.length, drivers: names.length, events: evRows.length };
  } catch (err) { FP.progress.error = String(err && err.message || err); FP.progress.done = true; return { ok: false, error: FP.progress.error }; }
};
