(async function () {
  const { C, fmt, row } = HSGC;
  const $ = (id) => document.getElementById(id);
  const R = await HSGF.getJSON('../assets/data/results.json');
  const Q = await HSGF.getJSON('../assets/data/questions.json');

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

  /* Table S9 scatter */
  (() => {
    let metric = 0;
    const NAMES = ['Overall accuracy (%)', 'Abstention (%)', 'Answered accuracy (%)'];
    const draw = () => {
      const pts = [], links = [];
      R.scaling_models.forEach(m => {
        const tip = (v, lbl) => `<div class="tt-head">${m.model} · ${lbl}</div>` + row('Accuracy', fmt(v[0]) + '%') + row('Abstained', fmt(v[1]) + '%') + row('Answered acc.', fmt(v[2]) + '%') + row('Cost', '$' + fmt(v[3]));
        pts.push({ x: m.retr[3], y: m.retr[metric], color: C.blue, shape: 'square', tip: tip(m.retr, 'frame retrieval') });
        pts.push({ x: m.hsg[3], y: m.hsg[metric], color: C.mag, shape: 'circle', r: 6.5, label: m.model.replace('GPT-5.6 ', '').replace('Gemini ', 'Gemini '), tip: tip(m.hsg, 'HSG') });
        links.push({ a: [m.retr[3], m.retr[metric]], b: [m.hsg[3], m.hsg[metric]] });
      });
      HSGC.scatter($('scal-chart'), { points: pts, links, xLog: true, xDomain: [2.5, 140], xTicks: [3, 10, 30, 100], xFormat: v => '$' + v, yDomain: [0, 50], xLabel: 'Answering cost on 1K (USD, log scale)', yLabel: NAMES[metric], height: 360 });
    };
    HSGC.seg($('scal-ctl'), [[0, 'Accuracy'], [1, 'Abstention'], [2, 'Answered']], 0, k => { metric = k; draw(); });
    HSGC.legend($('scal-ctl'), [{ name: 'Frame retrieval', color: C.blue, shape: 'square' }, { name: 'HSG', color: C.mag, shape: 'circle' }]);
    $('scal-ctl').querySelector('.legend').style.padding = '0 0 0 8px';
    draw();
    HSGC.table($('scal-table'), ['Model', 'Size', 'Method', 'Accuracy', 'Abstained', 'Answered', 'Cost ($)'],
      R.scaling_models.flatMap(m => [[m.model, m.size || '–', 'Frame retrieval'].concat(m.retr.map(v => fmt(v))), [m.model, m.size || '–', 'HSG'].concat(m.hsg.map(v => fmt(v)))]));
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
    HSGC.seg($('rad-ctl'), [['models', 'Models (Fig. S13)'], ['ablation', 'GT ablations (Fig. S12)']], mode, k => { mode = k; build(); });
    build();
  })();

  /* Per schema */
  (() => {
    const rows0 = R.per_schema_5k.map(r => {
      const sc = Q.schemas.find(s => s.name === r.name) || {};
      return { label: r.name, type: sc.type, fam: sc.family, f: r.fixed.acc, r: r.retrieval.acc, h: r.hsg.acc, raw: r, note: `${sc.family || ''} · ${r.n} questions<br>Abstained (count): fixed ${r.fixed.abst}, retrieval ${r.retrieval.abst}, HSG ${r.hsg.abst}<br>Answered acc.: fixed ${fmt(r.fixed.answ)}%, retrieval ${fmt(r.retrieval.answ)}%, HSG ${fmt(r.hsg.answ)}%` };
    });
    let t = 'all', showFixed = false;
    const draw = () => HSGC.hbars($('sch-chart'), {
      rows: rows0.filter(r => t === 'all' || r.type === t),
      groups: (showFixed ? [{ key: 'f', name: 'Fixed frames', color: C.gray }] : []).concat([{ key: 'r', name: 'Frame retrieval', color: C.blue }, { key: 'h', name: 'HSG', color: C.mag }]),
      max: 100, labelWidth: 250, barH: 9, unit: '%', xLabel: 'Accuracy (%)',
    });
    HSGC.seg($('sch-ctl'), [['all', 'All'], ['static', 'Static'], ['dynamic', 'Dynamic'], ['virtual', 'Virtual']], t, k => { t = k; draw(); });
    const fb = document.createElement('button'); fb.type = 'button'; fb.className = 'chip'; fb.setAttribute('aria-pressed', 'false'); fb.innerHTML = '<i class="sw" style="background:#9AA9B5"></i>Fixed frames';
    fb.onclick = () => { showFixed = !showFixed; fb.setAttribute('aria-pressed', showFixed); draw(); };
    $('sch-ctl').appendChild(fb);
    draw();
    HSGC.table($('sch-table'), ['Schema', 'n', 'Fixed acc.', 'Fixed abst.', 'Retr. acc.', 'Retr. abst.', 'HSG acc.', 'HSG abst.', 'HSG answ.'],
      R.per_schema_5k.map(r => [r.name, r.n, fmt(r.fixed.acc), r.fixed.abst, fmt(r.retrieval.acc), r.retrieval.abst, fmt(r.hsg.acc), r.hsg.abst, fmt(r.hsg.answ)]));
  })();

  /* Stability */
  const S = (o, k) => o[k];
  HSGC.line($('st-seq'), {
    series: [
      { name: 'Frame retrieval', color: C.blue, dash: true, shape: 'square', points: R.stability_sequences.retrieval.mean, band: R.stability_sequences.retrieval.band },
      { name: 'HSG', color: C.mag, shape: 'circle', points: R.stability_sequences.hsg.mean, band: R.stability_sequences.hsg.band },
    ], yDomain: [0, 50], xLabel: 'Number of sequences', yLabel: 'Accuracy (%)', xName: 'Sequences', bandName: '±1 SD', valueFormat: v => fmt(v) + '%', height: 280, xTicks: [1, 5, 10, 15, 20, 25, 30],
  });
  HSGC.line($('st-q'), {
    series: [
      { name: 'Frame retrieval', color: C.blue, dash: true, shape: 'square', points: R.stability_questions.retrieval.mean, band: R.stability_questions.retrieval.band },
      { name: 'HSG', color: C.mag, shape: 'circle', points: R.stability_questions.hsg.mean, band: R.stability_questions.hsg.band },
    ], xLog: true, yDomain: [0, 50], xLabel: 'Number of questions (log scale)', yLabel: 'Accuracy (%)', xName: 'Questions', bandName: '±1 SD', valueFormat: v => fmt(v) + '%', height: 280, xTicks: [50, 100, 200, 500, 1000, 2000, 5000], xFormat: d3.format(','),
  });
  const seqs = Q.sequences;
  HSGC.vbars($('perseq'), {
    cats: seqs.map(s => s.n), groups: [{ key: 'r', name: 'Frame retrieval', color: C.blue, values: R.per_sequence_5k.retrieval }, { key: 'h', name: 'HSG', color: C.mag, values: R.per_sequence_5k.hsg }],
    height: 280, yLabel: 'Accuracy (%)', xLabel: 'Sequence (Table S1)', valueFormat: v => fmt(v) + '%',
    tipTitle: (c, i) => `#${seqs[i].n} ${seqs[i].name} · ${seqs[i].scenario}`,
    tipExtra: (c, i) => { const d = R.per_sequence_5k.hsg[i] - R.per_sequence_5k.retrieval[i]; return row('HSG − retrieval', (d >= 0 ? '+' : '') + fmt(d) + ' pp'); },
  });
  HSGC.table($('perseq-table'), ['#', 'Participant', 'Retrieval', 'HSG'], seqs.map((s, i) => [s.n, s.name, fmt(R.per_sequence_5k.retrieval[i]), fmt(R.per_sequence_5k.hsg[i])]));
  (() => {
    const STY = { 'Luna HSG': [C.mag, 'circle', false], 'Luna retrieval': [C.blue, 'square', true], 'Gemini HSG': [C.magMid, 'circle', false], 'Gemini retrieval': [C.blueMid, 'square', true], 'GLM HSG': [C.magLight, 'circle', false], 'GLM retrieval': [C.blueLight, 'square', true] };
    const NAME = { Luna: 'GPT-5.6 Luna', Gemini: 'Gemini 3.8 Flash', GLM: 'GLM 5.3 Flash' };
    const series = Object.entries(R.stability_models_1k).map(([k, v]) => ({ name: NAME[k.split(' ')[0]] + ' · ' + k.split(' ')[1], short: k, color: STY[k][0], shape: STY[k][1], dash: STY[k][2], points: v.mean, band: v.band, bandOpacity: .1, markers: false }));
    const draw = () => HSGC.line($('st-models'), { series, yDomain: [0, 50], xLabel: 'Number of sequences', yLabel: 'Pooled accuracy (%)', xName: 'Sequences', bandName: '±1 SD', valueFormat: v => fmt(v) + '%', height: 320, xTicks: [1, 5, 10, 15, 20, 25, 30] });
    HSGC.toggles($('sm-tog'), series, draw);
    draw();
  })();

  /* Tolerance */
  (() => {
    const T = R.tolerance;
    HSGC.line($('tol'), {
      series: [
        { name: 'Frame retrieval', color: C.blue, dash: true, shape: 'square', points: T.pct.map((p, i) => [p, T.retrieval[i]]) },
        { name: 'HSG', color: C.mag, shape: 'circle', points: T.pct.map((p, i) => [p, T.hsg[i]]) },
        { name: 'A6 (all GT geometry)', short: 'A6', color: C.purple, shape: 'diamond', points: T.pct.map((p, i) => [p, T.a6[i]]) },
      ], endLabels: true, margin: { right: 70 }, yDomain: [0, 100], xTicks: T.pct, xFormat: v => T.levels[T.pct.indexOf(v)] || v, xLabel: 'Tolerance (absolute floor / relative)', yLabel: 'Accuracy (%)', xName: 'Tolerance', valueFormat: v => fmt(v) + '%', height: 300,
      annotations: [{ x: 5, text: 'default' }],
    });
    HSGC.table($('tol-table'), ['Tolerance', 'Retrieval', 'HSG', 'A6'], T.levels.map((l, i) => [l, fmt(T.retrieval[i]), fmt(T.hsg[i]), fmt(T.a6[i])]));
  })();

  /* No links */
  $('nolinks').innerHTML = `<thead><tr><th>Representation</th><th class="num">Accuracy (%)</th><th class="num">Abstained (%)</th><th class="num">Answered acc. (%)</th><th class="num">Storage</th></tr></thead><tbody>` +
    R.no_links.map(r => `<tr class="${r.name === 'HSG' ? 'ours' : ''}"><td>${r.name}</td><td class="num">${fmt(r.acc)}</td><td class="num">${fmt(r.abst)}</td><td class="num">${fmt(r.answ)}</td><td class="num">${r.storage}</td></tr>`).join('') + '</tbody>';
})();
