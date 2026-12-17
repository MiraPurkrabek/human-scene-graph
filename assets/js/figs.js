/* Paper figures reused on several pages. Requires charts.js (HSGC). */
(function () {
  const { C, fmt, row } = HSGC;
  const TYPE_COLOR = { static: C.blueLight, dynamic: C.blueMid, virtual: C.blue };
  const TYPE_NAME = { static: 'Static', dynamic: 'Dynamic', virtual: 'Virtual' };
  const PERC = { object: 'Object perception', human: 'Human perception', both: 'Human + object perception' };
  const cache = {};
  const getJSON = (url) => cache[url] || (cache[url] = fetch(url).then(r => r.json()));

  /** Sunburst of type → family → schema. base = relative path to the site root. */
  async function composition(el, base, opts = {}) {
    const st = await getJSON(base + 'assets/data/stats.json');
    const types = ['static', 'dynamic', 'virtual'];
    const data = { name: 'all', children: types.map(t => {
      const fams = [...new Set(st.schemas.filter(s => s.type === t).map(s => s.family))];
      return { name: TYPE_NAME[t], type: t, children: fams.map(f => ({
        name: f, type: t, short: f.replace('Virtual ', 'V. ').replace('Human kinematics', 'Kinematics').replace('Object properties', 'Obj. props'),
        children: st.schemas.filter(s => s.type === t && s.family === f).map(s => ({ name: s.name, id: s.id, n: s.n, type: t, perception: s.perception })),
      })) };
    }) };
    const tint = (c, k) => d3.interpolateRgb(c, '#ffffff')(k);
    HSGC.sunburst(el, {
      data, maxSize: opts.maxSize || 480,
      color: d => {
        const base = TYPE_COLOR[d.data.type];
        if (d.depth === 1) return base;
        if (d.depth === 2) return tint(base, .22 + .12 * (d.parent.children.indexOf(d) % 3));
        return tint(base, .5 + .1 * (d.parent.children.indexOf(d) % 3));
      },
      labelColor: d => (d.data.type === 'static' || d.depth > 1) ? C.ink : '#fff',
      tip: (d, root) => {
        const pct = (100 * d.value / root.value).toFixed(1);
        let h = `<div class="tt-head">${d.data.name}</div>` + row('Questions', d.value.toLocaleString()) + row('Share', pct + '%');
        if (d.depth === 3) h += row('Needs', PERC[d.data.perception]) + `<div class="tt-note">${d.data.id}<br>Click to browse these questions</div>`;
        else h += row('Schemas', d.leaves().length);
        return h;
      },
      onClick: d => {
        if (d.depth === 3) location.href = base + 'explorer/?schema=' + encodeURIComponent(d.data.id);
        else if (d.depth === 2) location.href = base + 'explorer/?family=' + encodeURIComponent(d.data.name);
        else if (d.depth === 1) location.href = base + 'explorer/?type=' + d.data.type;
      },
    });
  }

  const METRICS = [['acc', 'Overall'], ['static', 'Static'], ['dynamic', 'Dynamic'], ['virtual', 'Virtual'], ['answ', 'Answered']];
  const METRIC_NOTE = { answ: 'Accuracy on questions the agent did not abstain from', acc: 'Abstentions count as wrong' };

  /** Table 2: main results on 5K. */
  async function mainResults(el, ctl, tbl, base) {
    const R = await getJSON(base + 'assets/data/results.json');
    const rows = R.main.rows.map(r => ({ ...r, label: r.name.replace('Frame-retrieval agent', 'Frame retrieval').replace('HSG agent', 'HSG (ours)'), emph: /HSG/.test(r.name) }));
    const color = r => /HSG/.test(r.name) ? C.mag : /retrieval/.test(r.name) ? C.blue : C.gray;
    let key = 'acc';
    const draw = () => HSGC.hbars(el, {
      rows: rows.map(r => ({ ...r, v: r[key], note: (r.cost != null ? `Answering cost: $${fmt(r.cost)}` : '') + (r.abst != null ? ` · abstained ${fmt(r.abst)}%` : '') })),
      groups: [{ key: 'v', name: METRICS.find(m => m[0] === key)[1] + ' accuracy', color }],
      max: 50, barH: 22, labelWidth: 118, unit: '%', xLabel: 'Accuracy (%)',
    });
    HSGC.seg(ctl, METRICS, key, k => { key = k; draw(); });
    draw();
    HSGC.table(tbl, ['Method', 'Overall', 'Abstained', 'Answered', 'Cost ($)', 'Static', 'Dynamic', 'Virtual'],
      R.main.rows.map(r => [r.name, fmt(r.acc), fmt(r.abst), fmt(r.answ), fmt(r.cost), fmt(r.static), fmt(r.dynamic), fmt(r.virtual)]), 'Table 2');
  }

  /** Table 3: cross-model comparison on 1K, as a dumbbell. */
  async function models(el, tbl, base) {
    const R = await getJSON(base + 'assets/data/results.json');
    const by = {};
    R.models.forEach(m => { (by[m.model] = by[m.model] || {})[m.hsg ? 'h' : 'r'] = m; });
    const rows = Object.entries(by).map(([name, v]) => ({
      label: name, sub: v.h.text_only ? 'text-only, HSG only' : '', a: v.r ? v.r.acc : null, b: v.h.acc,
      note: `HSG: answered ${fmt(v.h.answ)}% · cost $${fmt(v.h.cost)}` + (v.r ? `<br>Retrieval: answered ${fmt(v.r.answ)}% · cost $${fmt(v.r.cost)}` : ''),
    })).sort((x, y) => y.b - x.b);
    HSGC.dumbbell(el, { rows, nameA: 'Frame retrieval', nameB: 'HSG', domain: [0, 40], xLabel: 'Accuracy (%)', labelWidth: 132 });
    HSGC.table(tbl, ['Model', 'Method', 'Overall', 'Abstained', 'Answered', 'Cost ($)', 'Static', 'Dynamic', 'Virtual'],
      R.models.map(m => [m.model, m.hsg ? 'HSG' : 'Frame retrieval', fmt(m.acc), fmt(m.abst), fmt(m.answ), fmt(m.cost), fmt(m.static), fmt(m.dynamic), fmt(m.virtual)]), 'Table 3');
  }

  window.HSGF = { composition, mainResults, models, getJSON, TYPE_COLOR, TYPE_NAME, PERC };
})();
