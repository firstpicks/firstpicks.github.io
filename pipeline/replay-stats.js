/* Reads the public Rebuilt replay header without downloading the frame data, and the per-driver points of tournament games. */
(() => {
  const OVR = typeof module === 'object' && module.exports ? require('./ovr') : globalThis.FP_OVR;
  const MAX_HEADER = 6 * 1024 * 1024;
  const PREFIX = 9;
  const MAX_SKEW = 1000;
  const number = (v) => Number.isFinite(v) && v >= 0;
  const names = (list) => (list || []).map((p) => typeof p === 'string' ? p : p?.name);
  const sorted = (side) => side.map((n) => n.toLowerCase()).sort();
  function sameSide(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length ||
      ![...a, ...b].every((n) => typeof n === 'string' && n.length)) return false;
    const other = sorted(b);
    return sorted(a).every((n, i) => n === other[i]);
  }
  const validScore = (score) => Array.isArray(score) && score.length === 2 && score.every(number);
  const sameScore = (a, b) => validScore(a) && validScore(b) && a.every((n, i) => n === b[i]);
  const near = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= MAX_SKEW;

  async function readHeader(response) {
    if (!response.ok || !response.body) return null;
    const reader = response.body.getReader();
    // Read the two variable-length sections without retaining the binary game frames.
    let chunk = new Uint8Array(0), offset = 0;
    const read = async (length) => {
      const bytes = new Uint8Array(length);
      let written = 0;
      while (written < length) {
        if (offset === chunk.length) {
          const next = await reader.read();
          if (next.done) return null;
          chunk = next.value;
          offset = 0;
        }
        const count = Math.min(length - written, chunk.length - offset);
        bytes.set(chunk.subarray(offset, offset + count), written);
        written += count;
        offset += count;
      }
      return bytes;
    };
    try {
      const prefix = await read(PREFIX);
      if (!prefix || String.fromCharCode(...prefix.subarray(0, 4)) !== 'RBRP' || prefix[4] !== 2) return null;
      const length = new DataView(prefix.buffer).getUint32(5, true);
      if (!length || length > MAX_HEADER) return null;
      const bytes = await read(length);
      return bytes ? JSON.parse(new TextDecoder().decode(bytes)) : null;
    } catch {
      return null;
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  function extract(header, game, source) {
    const meta = header?.meta;
    if (meta?.id !== source.replay || meta.kind !== (game.eventId ? 'event' : 'room') || !near(meta.at, game.at) || header.overflow ||
      !Array.isArray(meta.robots) || !Array.isArray(header.metas) || meta.robots.some((p) => !number(p?.id))) return null;
    if (game.eventId && (!meta.official || meta.event?.id !== game.eventId || meta.event.sid !== game.seriesId)) return null;
    const red = meta.robots?.filter((p) => p.alliance === 'red') || [];
    const blue = meta.robots?.filter((p) => p.alliance === 'blue') || [];
    const size = Number(game.mode[0]);
    const sides = source.side === 'red' ? [red, blue] : [blue, red];
    if (!['red', 'blue'].includes(source.side) || meta.robots?.length !== size * 2 ||
      red.length !== size || blue.length !== size || !sameSide(names(sides[0]), game.A) || !sameSide(names(sides[1]), game.B)) return null;
    const final = header.metas?.findLast((frame) => frame?.[1]?.phase === 'done')?.[1];
    const score = [final?.score?.[source.side]?.total, final?.score?.[source.side === 'red' ? 'blue' : 'red']?.total];
    if (!sameScore(score, source.score) || (game.score != null && !sameScore(score, game.score))) return null;
    if (!Array.isArray(final?.drivers) || final.drivers.length !== meta.robots.length || final.drivers.some((r) => !number(r?.robot)) ||
      new Set(meta.robots.map((r) => r.id)).size !== meta.robots.length ||
      new Set(final.drivers.map((r) => r.robot)).size !== final.drivers.length) return null;
    const stats = new Map(final.drivers.map((p) => [p.robot, p.fuel]));
    if (!meta.robots.every((p) => number(stats.get(p.id)))) return null;
    const lineup = [...sides[0], ...sides[1]];
    return { score, points: lineup.map((p) => [p.name, stats.get(p.id)]),
      robots: lineup.flatMap((p) => OVR.robotId(p.team) ? [[p.name, OVR.robotId(p.team)]] : []) };
  }

  async function tournamentGame(game, loadIndex, loadHeader) {
    const index = await loadIndex(game.eventId, game.seriesId);
    const matches = [];
    for (const entry of index || []) {
      if (entry.event?.id !== game.eventId || entry.event.sid !== game.seriesId || !entry.official || !near(entry.at, game.at) ||
        typeof entry.id !== 'string' || !/^[a-z0-9]+$/i.test(entry.id)) continue;
      for (const side of ['red', 'blue']) {
        const other = side === 'red' ? 'blue' : 'red';
        if (sameScore([entry.score?.[side], entry.score?.[other]], game.score) &&
          sameSide(names(entry.robots?.filter((p) => p.alliance === side)), game.A) &&
          sameSide(names(entry.robots?.filter((p) => p.alliance === other)), game.B)) matches.push({ replay: entry.id, side, score: game.score });
      }
    }
    if (matches.length !== 1) return null;
    return extract(await loadHeader(matches[0].replay), game, matches[0]);
  }

  const api = { readHeader, tournamentGame };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.FP_REPLAY_STATS = api;
})();
