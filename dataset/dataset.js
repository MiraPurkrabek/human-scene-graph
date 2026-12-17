(async function () {
  const { C, fmt, row } = HSGC;
  const $ = (id) => document.getElementById(id);
  const esc = HSGQ.esc;
  const [st, R] = await Promise.all([HSGF.getJSON('../assets/data/stats.json'), HSGF.getJSON('../assets/data/results.json')]);
  const Q = await HSGF.getJSON('../assets/data/questions.json');
  const seqs = Q.sequences;
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

  /* composition */
  HSGF.composition($('sunburst'), '../');

  /* word cloud */
  (() => {
    const cls = st.object_classes.slice(0, 48);
    const max = cls[0][1], min = cls[cls.length - 1][1];
    const sc = d3.scaleSqrt().domain([min, max]).range([13, 32]);
    const col = d3.scaleLinear().domain([min, max]).range([C.blueLight, C.blueMid]);
    // shuffle deterministically so big words spread
    const order = cls.map((c, i) => [c, (i * 37) % cls.length]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    $('cloud').innerHTML = order.map(([n, w]) => `<span data-w="${w}" style="font-size:${sc(w).toFixed(1)}px;font-weight:${w > max * .45 ? 720 : 560};color:${d3.color(col(w)).darker(w > max * .3 ? .4 : .9)};cursor:default">${esc(n)}</span>`).join('');
    $('cloud').querySelectorAll('span').forEach(s => {
      const h = (ev) => HSGC.showTip(`<div class="tt-head">${esc(s.textContent)}</div>` + row('Mention weight', s.dataset.w), ev, $('cloud'));
      s.addEventListener('mousemove', h); s.addEventListener('touchstart', h, { passive: true }); s.addEventListener('mouseleave', HSGC.hideTip);
    });
  })();

  /* answer types */
  const KIND_NOTE = {
    Distance: 'Free-form metres', Time: 'Free-form timestamp', Orientation: 'Clock direction (1–12)', 'Body measurement': 'Free-form; metres or degrees',
    'Single choice': 'One correct option', 'Select all': 'Exact set of options', Ranking: 'Exact order of options',
  };
  const kinds = st.answer_kinds.slice().sort((a, b) => b.n - a.n);
  HSGC.hbars($('kinds'), {
    rows: kinds.map(k => ({ label: k.kind, v: k.n, note: KIND_NOTE[k.kind] + ` · ${(k.n / 50).toFixed(1)}% of questions` })),
    groups: [{ key: 'v', name: 'Questions', color: r => ['Single choice', 'Select all', 'Ranking'].includes(r.label) ? C.blueMid : C.blue }],
    labelWidth: 122, barH: 18, valueFormat: v => v.toLocaleString(), xLabel: 'Questions',
  });
  HSGC.legend($('kinds'), [{ name: 'Free response', color: C.blue }, { name: 'Options', color: C.blueMid }]);
  HSGC.table($('kinds-table'), ['Answer type', 'Questions', 'Share'], kinds.map(k => [k.kind, k.n, (k.n / 50).toFixed(1) + '%']));

  /* option counts */
  const ns = ['4', '5', '6', '7', '8'];
  const p5 = ns.map(n => +(100 * st.options_5k[n] / st.total).toFixed(1)), p1 = ns.map(n => st.options_1k_pct[n]);
  HSGC.vbars($('nopts'), {
    cats: ns, groups: [{ key: '5k', name: '5K', color: C.blueMid, values: p5 }, { key: '1k', name: '1K', color: C.blueLight, values: p1 }],
    height: 250, xLabel: 'Number of options', yLabel: 'Share of questions (%)', valueFormat: v => v + '%',
    tipTitle: c => `${c} options`, tipExtra: (c, i) => row('5K count', st.options_5k[c]),
  });
  HSGC.table($('nopts-table'), ['Options', '5K count', '5K share', '1K share'], ns.map((n, i) => [n, st.options_5k[n], p5[i] + '%', p1[i] + '%']));

  /* object mentions, grouped by sequence */
  (() => {
    const m = R.object_mentions, seqOf = [], starts = [];
    seqs.forEach((s, k) => { starts.push(seqOf.length); for (let j = 0; j < s.eligible; j++) seqOf.push(k); });
    const ok = seqOf.length === m.length;
    HSGC.vbars($('mentions'), {
      cats: m.map((_, i) => i), groups: [{ key: 'm', name: 'Mentions', values: m, color: i => ok && seqOf[i] % 2 ? C.blueLight : C.blueMid }],
      height: 240, yLabel: 'Mentions', xLabel: ok ? 'Eligible objects, grouped by sequence (alternating shades)' : 'Eligible objects',
      xTickValues: ok ? starts.filter((_, k) => k % 5 === 0) : [], tickFormat: (c, i) => ok ? `#${seqOf[i] + 1}` : '',
      tipTitle: (c, i) => ok ? `Sequence ${seqOf[i] + 1} · ${seqs[seqOf[i]].name}` : `Object ${i + 1}`,
      tipExtra: (c, i) => ok ? row('Object', `${i - starts[seqOf[i]] + 1} of ${seqs[seqOf[i]].eligible}`) : '',
    });
    const s = m.slice().sort((a, b) => a - b);
    HSGC.table($('mentions-table'), ['Statistic', 'Mentions'], [['Objects', m.length], ['Minimum', s[0]], ['Median', s[s.length >> 1]], ['Mean', fmt(d3.mean(m))], ['Maximum', s[s.length - 1]]]);
  })();

  /* schema table */
  (() => {
    const PH = { object: 'r-object', 'object 1': 'r-object', 'object 2': 'r-object', 'object 3': 'r-object', person: 'r-person', 'body part': 'r-person', 'body part 1': 'r-person', 'body part 2': 'r-person',
      timestamp: 'r-timestamp', 'time window': 'r-timestamp', quantity: 'r-timestamp', threshold: 'r-timestamp', 'virtual shape description': 'r-virtual_shape', 'named virtual pose': 'r-virtual_shape' };
    const tmpl = (t) => esc(t).replace(/&lt;([^&]+)&gt;/g, (m, k) => `<span class="slot ${PH[k] || 'r-timestamp'}">&lt;${k}&gt;</span>`);
    const max = d3.max(st.schemas, s => s.n);
    const tc = { static: C.blueLight, dynamic: C.blueMid, virtual: C.blue };
    const rows = Q.schemas.map(s => ({ ...s, n: st.schemas.find(x => x.id === s.id).n }));
    $('schema-table').innerHTML = `<table><thead><tr><th>Schema</th><th>Template</th><th>Perception</th><th class="num">Questions</th></tr></thead><tbody>${rows.map(s => `
      <tr><td><a href="../explorer/?schema=${encodeURIComponent(s.id)}"><b>${esc(s.name)}</b></a><br><span class="tag ${s.type}" style="font-size:.72rem">${HSGF.TYPE_NAME[s.type]}</span> <span class="small muted">${esc(s.family)}</span></td>
      <td class="q compact" style="font-size:.88rem">${tmpl(s.template)}</td>
      <td class="small">${s.perception === 'both' ? '<span class="c-hum">human</span> + <span class="c-obj">object</span>' : s.perception === 'human' ? '<span class="c-hum">human</span>' : '<span class="c-obj">object</span>'}</td>
      <td class="num"><div style="display:flex;align-items:center;gap:8px;justify-content:flex-end">${s.n}<span style="display:inline-block;width:60px;height:8px;border-radius:4px;background:#EAF0F4"><span style="display:block;height:8px;border-radius:4px;width:${(100 * s.n / max).toFixed(0)}%;background:${tc[s.type]}"></span></span></div></td></tr>`).join('')}</tbody></table>`;
  })();

  /* sequences */
  const SEQ_M = [
    ['duration', 'Duration (min)', s => +(s.duration_s / 60).toFixed(1), v => v + ' min'],
    ['path', 'Path (m)', s => s.path_m, v => v + ' m'],
    ['raw', 'Raw objects', s => s.raw, v => v],
    ['eligible', 'Eligible objects', s => s.eligible, v => v],
  ];
  let sk = 'duration';
  const drawSeq = () => {
    const m = SEQ_M.find(x => x[0] === sk);
    HSGC.vbars($('seq-chart'), {
      cats: seqs.map(s => s.n), groups: [{ key: 'v', name: m[1], color: C.blueMid, values: seqs.map(m[2]) }],
      height: 270, xLabel: 'Sequence (Table S1)', yLabel: m[1], valueFormat: m[3],
      tipTitle: (c, i) => `#${seqs[i].n} ${seqs[i].name}`,
      tipExtra: (c, i) => { const s = seqs[i]; return row('Scenario', s.scenario) + row('Duration', mmss(s.duration_s)) + row('Path', s.path_m + ' m') + row('Objects raw / eligible', `${s.raw} / ${s.eligible}`) + row('Questions 5K / 1K', `${s.q5k} / ${s.q1k}`); },
    });
  };
  HSGC.seg($('seq-ctl'), SEQ_M.map(m => [m[0], m[1]]), sk, k => { sk = k; drawSeq(); });
  drawSeq();
  HSGC.table($('seq-table'), ['#', 'Participant', 'ID', 'Scenario', 'Duration', 'Raw obj.', 'Eligible', 'Path (m)', '5K', '1K'],
    seqs.map(s => [s.n, s.name, s.sid, s.scenario, mmss(s.duration_s), s.raw, s.eligible, s.path_m, s.q5k, s.q1k]));

  /* object selection */
  const SEL = [['Eligible', C.blue], ['Failed eligibility', C.blueLight], ['Removed by F2', C.orange], ['Removed by F1', C.grayLight]];
  let selMode = 'count';
  const drawSel = () => {
    const tot = seqs.map((s, i) => d3.sum(SEL, ([k]) => R.object_selection[k][i]));
    HSGC.vbars($('sel-chart'), {
      cats: seqs.map(s => s.n), stack: true, showTotal: selMode === 'count', height: 300, xLabel: 'Sequence (Table S1)',
      yLabel: selMode === 'count' ? 'Objects' : 'Share of raw objects (%)', max: selMode === 'count' ? null : 100, headroom: 1,
      groups: SEL.map(([k, c]) => ({ key: k, name: k, color: c, values: R.object_selection[k].map((v, i) => selMode === 'count' ? v : +(100 * v / tot[i]).toFixed(1)) })),
      valueFormat: v => selMode === 'count' ? v : v + '%', tipTitle: (c, i) => `#${seqs[i].n} ${seqs[i].name}`,
    });
  };
  HSGC.seg($('sel-ctl'), [['count', 'Objects'], ['pct', 'Share (%)']], selMode, k => { selMode = k; drawSel(); });
  HSGC.legend($('sel-ctl'), SEL.map(([k, c]) => ({ name: k, color: c })));
  $('sel-ctl').querySelector('.legend').style.padding = '0 0 0 8px';
  drawSel();
  HSGC.table($('sel-table'), ['#', 'Participant'].concat(SEL.map(s => s[0])), seqs.map((s, i) => [s.n, s.name].concat(SEL.map(([k]) => R.object_selection[k][i]))));

  /* threshold example (Fig. S3) */
  (() => {
    const el = $('thr');
    const d = R.threshold_example, thr = 1.3, tol = Math.max(.05, .05 * thr);
    const labels = ['tall narrow framed artwork with colorful abstract markings', 'black high-back wheeled office chair', 'rectangular framed floral artwork with yellow flowers', 'tall narrow dark rectangular wall panel', 'light rectangular wall plaque with a message about home', 'large white top-loading washing machine with the open lid', 'irregular gray wall decoration with layered folds', 'large light-wood foosball table'];
    const draw = () => {
      const width = Math.max(320, el.clientWidth), height = 170, m = { l: 20, r: 20, t: 34, b: 42 };
      el.innerHTML = '';
      const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${width} ${height}`);
      const x = d3.scaleLinear().domain([0, 5]).range([m.l, width - m.r]);
      const y0 = height - m.b;
      svg.append('rect').attr('x', x(0)).attr('y', m.t - 10).attr('width', x(thr) - x(0)).attr('height', y0 - m.t + 10).attr('fill', C.bluePastel).attr('opacity', .45);
      svg.append('rect').attr('x', x(thr - tol)).attr('y', m.t - 10).attr('width', x(thr + tol) - x(thr - tol)).attr('height', y0 - m.t + 10).attr('fill', C.orange).attr('opacity', .2);
      svg.append('line').attr('x1', x(thr)).attr('x2', x(thr)).attr('y1', m.t - 14).attr('y2', y0).attr('stroke', C.ink).attr('stroke-width', 2);
      svg.append('text').attr('class', 'dlabel').attr('x', x(thr) + 6).attr('y', m.t - 4).text(`threshold 1.3 m ± ${tol.toFixed(3)} m`);
      svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${y0})`).call(d3.axisBottom(x).ticks(5).tickFormat(v => v + ' m'));
      svg.append('text').attr('class', 'axis-label').attr('x', width / 2).attr('y', height - 6).attr('text-anchor', 'middle').text('Distance to the anchor object');
      const order = d.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
      order.forEach(([v, i], k) => {
        const yy = y0 - 22 - (k % 3) * 24, inside = v <= thr;
        svg.append('line').attr('x1', x(v)).attr('x2', x(v)).attr('y1', yy).attr('y2', y0).attr('stroke', C.line);
        const c = svg.append('circle').attr('cx', x(v)).attr('cy', yy).attr('r', 11).attr('fill', inside ? C.blue : '#fff').attr('stroke', inside ? C.blueMid : C.blueLight).attr('stroke-width', 2);
        svg.append('text').attr('x', x(v)).attr('y', yy + 4).attr('text-anchor', 'middle').attr('font-size', 11.5).attr('font-weight', 760).attr('fill', inside ? '#fff' : C.blueMid).attr('pointer-events', 'none').text(i + 1);
        const h = (ev) => HSGC.showTip(`<div class="tt-head">Option ${i + 1}</div>${labels[i]}` + row('Distance', v.toFixed(2) + ' m') + row('Answer', inside ? 'within 1.3 m ✓' : 'outside'), ev, el);
        c.on('mousemove', h).on('touchstart', h, { passive: true }).on('mouseleave', HSGC.hideTip);
      });
    };
    draw();
    new ResizeObserver(() => draw()).observe(el);
  })();

  /* internal download counter: dataset/?stats=1 */
  if (new URLSearchParams(location.search).has('stats')) {
    fetch('https://api.github.com/repos/MiraPurkrabek/human-scene-graph/releases').then(r => r.json()).then(rel => {
      const rows = rel.flatMap(r => r.assets.map(a => `${r.tag_name}/${a.name}: <b>${a.download_count}</b>`));
      const tot = rel.reduce((s, r) => s + r.assets.reduce((t, a) => t + a.download_count, 0), 0);
      const p = $('dl-count'); p.hidden = false; p.innerHTML = `Downloads so far: <b>${tot}</b> (${rows.join(' · ')})`;
    }).catch(() => {});
  }
})();
