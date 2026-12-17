(async function () {
  const { C, fmt, row } = HSGC;
  const $ = (id) => document.getElementById(id);
  const R = await HSGF.getJSON('../assets/data/results.json');

  /* Table 2 + Table 3 (shared with home page) */
  HSGF.mainResults($('main-chart'), $('main-ctl'), $('main-table'), '../');
  HSGF.models($('models-chart'), $('models-table'), '../');

  /* Table 3 by type: grouped bars retrieval vs HSG */
  (() => {
    const by = {};
    R.models.forEach(m => { (by[m.model] = by[m.model] || {})[m.hsg ? 'h' : 'r'] = m; });
    let key = 'dynamic';
    const draw = () => HSGC.hbars($('mtype-chart'), {
      rows: Object.entries(by).map(([name, v]) => ({ label: name, r: v.r ? v.r[key] : null, h: v.h[key], sub: v.h.text_only ? 'text-only' : '' })).sort((a, b) => b.h - a.h),
      groups: [{ key: 'r', name: 'Frame retrieval', color: C.blue }, { key: 'h', name: 'HSG', color: C.mag }],
      max: 50, labelWidth: 132, barH: 11, unit: '%', xLabel: 'Accuracy (%)',
    });
    HSGC.seg($('mtype-ctl'), [['acc', 'Overall'], ['static', 'Static'], ['dynamic', 'Dynamic'], ['virtual', 'Virtual'], ['answ', 'Answered']], key, k => { key = k; draw(); });
    draw();
  })();

  /* Table 4 ablation matrix */
  (() => {
    const A = R.ablation;
    let key = 'acc';
    const draw = () => {
      const max = 100;
      $('abl-table').innerHTML = `<thead><tr><th>Run</th>${A.subs.map((s, i) => `<th title="${A.sub_long[i]}">${s}</th>`).join('')}<th class="num" style="text-align:left">${{ acc: 'Overall', static: 'Static', dynamic: 'Dynamic', virtual: 'Virtual', answ: 'Answered', abst: 'Abstained' }[key]} (%)</th></tr></thead><tbody>` +
        A.rows.map(r => `<tr class="${r.id === 'HSG' ? 'base' : ''}"><td><b>${r.id}</b></td>${r.gt.map((g, i) => `<td title="${A.sub_long[i]}">${g ? '<span class="tick" aria-label="ground truth">✓</span>' : '<span class="cross" aria-label="predicted">·</span>'}</td>`).join('')}
          <td class="bar"><div class="b"><span style="width:${(r[key] / max * 140).toFixed(0)}px"></span><b>${fmt(r[key])}</b></div></td></tr>`).join('') + '</tbody>';
    };
    HSGC.seg($('abl-ctl'), [['acc', 'Overall'], ['static', 'Static'], ['dynamic', 'Dynamic'], ['virtual', 'Virtual'], ['answ', 'Answered'], ['abst', 'Abstained']], key, k => { key = k; draw(); });
    draw();
    $('abl-legend').innerHTML = A.subs.map((s, i) => `<b>${s}</b>: ${A.sub_long[i]}`).join(' · ') + '. ✓ = ground truth substituted; · = predicted by the HSG perception pipeline.';
  })();

  /* Radar */
  (() => {
    const axes = R.family_axes;
    const STY = {
      'Luna retrieval': { color: C.blue, dash: true, shape: 'square' }, 'Luna HSG': { color: C.mag, shape: 'circle' },
      'Gemini retrieval': { color: C.blueMid, dash: true, shape: 'square' }, 'Gemini HSG': { color: C.magMid, shape: 'circle' },
      A3: { color: C.orange, shape: 'triangle', fill: .04 }, A5: { color: C.green, shape: 'diamond', fill: .04 }, A6: { color: C.purple, shape: 'circle', fill: .04 },
    };
    const NAME = { 'Luna retrieval': 'GPT-5.6 Luna · retrieval', 'Luna HSG': 'GPT-5.6 Luna · HSG', 'Gemini retrieval': 'Gemini 3.8 Flash · retrieval', 'Gemini HSG': 'Gemini 3.8 Flash · HSG', A3: 'A3 · GT humans', A5: 'A5 · GT objects', A6: 'A6 · all GT geometry' };
    const sectors = [{ from: 0, to: 1, color: C.blueLight }, { from: 2, to: 3, color: C.blueMid }, { from: 4, to: 7, color: C.blue }];
    let mode = 'models', series;
    const draw = () => HSGC.radar($('radar'), { axes, series, max: mode === 'models' ? 50 : 100, ticks: mode === 'models' ? [10, 20, 30, 40, 50] : [25, 50, 75, 100], sectors });
    const build = () => {
      const src = mode === 'models' ? R.family_models : R.family_ablation;
      series = Object.entries(src).map(([k, v]) => ({ name: NAME[k], values: v, ...STY[k] }));
      $('rad-tog').innerHTML = '';
      HSGC.toggles($('rad-tog'), series, draw);
      draw();
      $('rad-table').innerHTML = '';
      HSGC.table($('rad-table'), ['Family'].concat(series.map(s => s.name)), axes.map((a, i) => [a].concat(series.map(s => fmt(s.values[i])))));
    };
    HSGC.seg($('rad-ctl'), [['models', 'Models'], ['ablation', 'Ground-truth ablations']], mode, k => { mode = k; build(); });
    build();
  })();

})();
