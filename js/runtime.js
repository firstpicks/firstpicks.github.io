/* First Pick standalone runtime.
   Stands in for the dashboard runtime the page was first built on: loads the data files,
   runs each data-draw renderer, and re-runs them on demand. */
(function () {
  const DATA = window.FP_DATA || {};
  const drawers = new Map();
  const listeners = [];

  window.d3 = {
    format: () => (n) => Number(n).toLocaleString('en-US'),
    utcFormat: () => (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  };

  function runDraw(name) {
    const fn = drawers.get(name);
    if (!fn) return;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
      try { fn(el); } catch (err) { console.error('Draw failed:', name, err); }
    });
  }

  window.dash = {
    colors: ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)'],
    data(id) {
      const rows = DATA[id];
      return rows ? { status: 'ok', data: rows } : { status: 'error', data: [] };
    },
    draw(name, fn) {
      if (typeof fn === 'function') { drawers.set(name, fn); return; }
      runDraw(name);
    },
    onData(fn) { listeners.push(fn); },
    setLink(v) { try { history.replaceState(null, '', v && v !== 'rankings' ? '#' + v : location.pathname); } catch (e) { /* file:// may refuse */ } },
    calc() {}, loader() {}, params: () => ({}), setParams() {}, resetParams() {}, refresh() {}
  };

  window.FP_START = function () {
    listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    for (const name of drawers.keys()) runDraw(name);
  };
})();
