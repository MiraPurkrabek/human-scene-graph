/* Small chart toolkit for the Human-Scene Graph site (d3 v7).
 * Colors follow the paper palette; every chart gets hover/tap tooltips and a table view. */
(function () {
  const C = {
    blue: '#469ED7', blueDark: '#132A3A', blueMid: '#25648D', blueLight: '#90BAD5', bluePastel: '#CCDBE5',
    mag: '#C746D7', magDark: '#36133A', magMid: '#82258D', magLight: '#CD90D5', magPastel: '#E2CCE5',
    orange: '#D77F46', green: '#1F8C47', purple: '#6E39BD', gray: '#9AA9B5', grayLight: '#D5DEE5',
    ink: '#132A3A', muted: '#4E6272', line: '#DCE5EC',
  };
  const fmt = (v, d = 1) => (v == null || Number.isNaN(v)) ? '–' : (+v).toFixed(d);

  /* ---------------- tooltip (mouse + touch) */
  const tip = document.createElement('div');
  tip.className = 'tooltip'; tip.setAttribute('role', 'status');
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(tip));
  let tipOwner = null;
  function showTip(html, ev, owner) {
    tip.innerHTML = html; tip.classList.add('on'); tipOwner = owner || null;
    const p = ev.touches ? ev.touches[0] : ev;
    const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
    let x = p.clientX + pad, y = p.clientY + pad;
    if (x + w > innerWidth - 8) x = p.clientX - w - pad;
    if (y + h > innerHeight - 8) y = p.clientY - h - pad;
    tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
  }
  function hideTip() { tip.classList.remove('on'); tipOwner = null; }
  document.addEventListener('touchstart', (e) => { if (tipOwner && !tipOwner.contains(e.target)) hideTip(); }, { passive: true });
  addEventListener('scroll', hideTip, { passive: true });
  const swatch = (color, style) => `<i class="sw${style === 'dash' ? ' dash' : style === 'line' ? ' line' : ''}" style="background:${color};color:${color}"></i>`;
  const row = (label, value, color, style) => `<div class="tt-row"><span>${color ? swatch(color, style) : ''}${label}</span><b>${value}</b></div>`;

  /* ---------------- helpers */
  function frame(el, { height = 320, margin = {} } = {}) {
    const m = Object.assign({ top: 14, right: 18, bottom: 40, left: 48 }, margin);
    const width = Math.max(280, el.clientWidth || 600);
    el.innerHTML = '';
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${width} ${height}`).attr('role', 'img');
    const g = svg.append('g').attr('transform', `translate(${m.left},${m.top})`);
    return { svg, g, w: width - m.left - m.right, h: height - m.top - m.bottom, m, width, height };
  }
  function responsive(el, draw) {
    draw();
    let last = el.clientWidth, t;
    new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - last) < 4) return;
      last = el.clientWidth; clearTimeout(t); t = setTimeout(draw, 80);
    }).observe(el);
  }
  function table(container, headers, rows, caption) {
    if (!container) return;
    const d = document.createElement('details');
    d.className = 'table-toggle';
    d.innerHTML = `<summary>Show data table</summary><div class="tbl-wrap"><table>${caption ? `<caption class="sr-only">${caption}</caption>` : ''}<thead><tr>${headers.map((h, i) => `<th${i ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${i ? ' class="num"' : ''}>${c ?? '–'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    container.appendChild(d);
  }
  function axisLabel(f, text, which) {
    if (!text) return;
    if (which === 'x') f.g.append('text').attr('class', 'axis-label').attr('x', f.w / 2).attr('y', f.h + 34).attr('text-anchor', 'middle').text(text);
    else f.g.append('text').attr('class', 'axis-label').attr('transform', 'rotate(-90)').attr('x', -f.h / 2).attr('y', -f.m.left + 13).attr('text-anchor', 'middle').text(text);
  }
  function marker(sel, shape, x, y, color, r = 4.5) {
    if (shape === 'square') return sel.append('rect').attr('x', x - r).attr('y', y - r).attr('width', 2 * r).attr('height', 2 * r).attr('rx', 1.5).attr('fill', color).attr('stroke', '#fff').attr('stroke-width', 1.5);
    if (shape === 'diamond') return sel.append('path').attr('d', `M${x},${y - r * 1.3}L${x + r * 1.3},${y}L${x},${y + r * 1.3}L${x - r * 1.3},${y}Z`).attr('fill', color).attr('stroke', '#fff').attr('stroke-width', 1.5);
    if (shape === 'triangle') return sel.append('path').attr('d', `M${x},${y - r * 1.3}L${x + r * 1.2},${y + r}L${x - r * 1.2},${y + r}Z`).attr('fill', color).attr('stroke', '#fff').attr('stroke-width', 1.5);
    return sel.append('circle').attr('cx', x).attr('cy', y).attr('r', r).attr('fill', color).attr('stroke', '#fff').attr('stroke-width', 1.5);
  }

  /* ---------------- line chart with optional bands, crosshair tooltip */
  function line(el, o) {
    const draw = () => {
      const f = frame(el, { height: o.height || 300, margin: o.margin });
      const all = o.series.filter(s => !s.hidden);
      const xs = all.flatMap(s => s.points.map(p => p[0]));
      const x = (o.xLog ? d3.scaleLog() : d3.scaleLinear()).domain(o.xDomain || d3.extent(xs)).range([0, f.w]);
      const yMax = d3.max(all.flatMap(s => s.points.map(p => p[1]).concat((s.band || []).map(b => b[2]))));
      const y = d3.scaleLinear().domain(o.yDomain || [0, yMax * 1.08]).nice().range([f.h, 0]);
      f.g.append('g').attr('class', 'grid').call(d3.axisLeft(y).ticks(5).tickSize(-f.w).tickFormat(''));
      const xa = d3.axisBottom(x).tickSizeOuter(0);
      if (o.xTicks) xa.tickValues(o.xTicks);
      if (o.xFormat) xa.tickFormat(o.xFormat); else if (o.xLog) xa.tickFormat(d3.format('~s'));
      f.g.append('g').attr('class', 'axis').attr('transform', `translate(0,${f.h})`).call(xa);
      f.g.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(5).tickSizeOuter(0).tickFormat(o.yFormat || (v => v)));
      axisLabel(f, o.xLabel, 'x'); axisLabel(f, o.yLabel, 'y');
      for (const s of all) {
        if (s.band) f.g.append('path').datum(s.band).attr('fill', s.color).attr('opacity', s.bandOpacity || .14)
          .attr('d', d3.area().x(d => x(d[0])).y0(d => y(d[1])).y1(d => y(d[2])).curve(s.step ? d3.curveStepAfter : d3.curveMonotoneX));
      }
      for (const s of all) {
        f.g.append('path').datum(s.points).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', s.width || 2.2)
          .attr('stroke-dasharray', s.dash ? '6 4' : null).attr('stroke-linecap', 'round')
          .attr('d', d3.line().x(d => x(d[0])).y(d => y(d[1])).curve(s.step ? d3.curveStepAfter : d3.curveMonotoneX));
        if (s.markers !== false && s.points.length <= 40) s.points.forEach(p => marker(f.g, s.shape, x(p[0]), y(p[1]), s.color, s.points.length > 20 ? 2.8 : 4));
        if (s.extra) s.extra.forEach(p => f.g.append('circle').attr('cx', x(p[0])).attr('cy', y(p[1])).attr('r', 3).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', 1.2).attr('opacity', .8));
        if (o.endLabels) {
          const p = s.points[s.points.length - 1];
          f.g.append('text').attr('class', 'dlabel').attr('x', x(p[0]) + 8).attr('y', y(p[1]) + 4).attr('fill', s.color).text(s.short || s.name);
        }
      }
      (o.annotations || []).forEach(a => {
        f.g.append('line').attr('x1', x(a.x)).attr('x2', x(a.x)).attr('y1', 0).attr('y2', f.h).attr('stroke', C.muted).attr('stroke-dasharray', '3 3').attr('opacity', .6);
        f.g.append('text').attr('class', 'dlabel muted').attr('x', x(a.x) + 5).attr('y', 12).text(a.text);
      });
      // crosshair
      const xsAll = [...new Set(xs)].sort((a, b) => a - b);
      const cross = f.g.append('line').attr('y1', 0).attr('y2', f.h).attr('stroke', C.ink).attr('stroke-width', 1).attr('opacity', 0);
      const dots = f.g.append('g');
      const overlay = f.g.append('rect').attr('width', f.w).attr('height', f.h).attr('fill', 'transparent');
      const move = (ev) => {
        const [mx] = d3.pointer(ev.touches ? ev.touches[0] : ev, overlay.node());
        const xv = x.invert(mx);
        const near = xsAll.reduce((a, b) => Math.abs(b - xv) < Math.abs(a - xv) ? b : a, xsAll[0]);
        cross.attr('x1', x(near)).attr('x2', x(near)).attr('opacity', .25);
        dots.selectAll('*').remove();
        let html = `<div class="tt-head">${o.xName ? o.xName + ': ' : ''}${o.xFormat ? o.xFormat(near) : near}</div>`;
        for (const s of all) {
          const p = s.points.find(q => q[0] === near);
          if (!p) continue;
          marker(dots, s.shape, x(p[0]), y(p[1]), s.color, 5);
          const b = s.band && s.band.find(q => q[0] === near);
          html += row(s.name, (o.valueFormat || (v => fmt(v)))(p[1]) + (b && o.bandName ? ` <span style="opacity:.7;font-weight:400">(${o.bandName} ${fmt(b[1])}–${fmt(b[2])})</span>` : ''), s.color, s.dash ? 'dash' : 'line');
        }
        if (o.note) html += `<div class="tt-note">${o.note}</div>`;
        showTip(html, ev, el);
      };
      overlay.on('mousemove', move).on('touchstart touchmove', move, { passive: true })
        .on('mouseleave', () => { cross.attr('opacity', 0); dots.selectAll('*').remove(); hideTip(); });
    };
    responsive(el, draw);
    return { redraw: draw };
  }

  /* ---------------- grouped horizontal bars: rows × groups */
  function hbars(el, o) {
    const draw = () => {
      const groups = o.groups.filter(g => !g.hidden);
      const bandH = groups.length * (o.barH || 13) + 14;
      const height = o.rows.length * bandH + 46;
      const f = frame(el, { height, margin: Object.assign({ left: o.labelWidth || 150, right: 48, bottom: 34, top: 6 }, o.margin) });
      const maxV = o.max || d3.max(o.rows.flatMap(r => groups.map(g => r[g.key] || 0)));
      const x = d3.scaleLinear().domain([0, maxV]).nice().range([0, f.w]);
      const y0 = d3.scaleBand().domain(o.rows.map((r, i) => i)).range([0, f.h]).paddingInner(.18);
      const y1 = d3.scaleBand().domain(groups.map(g => g.key)).range([0, y0.bandwidth()]).padding(.12);
      f.g.append('g').attr('class', 'grid').attr('transform', `translate(0,${f.h})`).call(d3.axisBottom(x).ticks(5).tickSize(-f.h).tickFormat(''));
      f.g.append('g').attr('class', 'axis').attr('transform', `translate(0,${f.h})`).call(d3.axisBottom(x).ticks(5).tickSizeOuter(0).tickFormat(o.xFormat || (v => v)));
      axisLabel(f, o.xLabel, 'x');
      o.rows.forEach((r, i) => {
        const gy = y0(i);
        const lab = f.g.append('text').attr('x', -10).attr('y', gy + y0.bandwidth() / 2 + 4).attr('text-anchor', 'end')
          .attr('font-size', 12.5).attr('fill', r.emph ? C.ink : C.muted).attr('font-weight', r.emph ? 700 : 560).text(r.label);
        if (r.sub) lab.attr('y', gy + y0.bandwidth() / 2 - 2), f.g.append('text').attr('x', -10).attr('y', gy + y0.bandwidth() / 2 + 12).attr('text-anchor', 'end').attr('font-size', 11).attr('fill', C.muted).text(r.sub);
        groups.forEach(g => {
          const v = r[g.key];
          if (v == null) return;
          const yy = gy + y1(g.key), hh = y1.bandwidth();
          const color = typeof g.color === 'function' ? g.color(r) : g.color;
          const bar = f.g.append('rect').attr('x', 0).attr('y', yy).attr('height', hh).attr('width', Math.max(1, x(v))).attr('rx', Math.min(4, hh / 2)).attr('fill', color);
          if (g.pattern) bar.attr('fill', `url(#${g.pattern})`);
          f.g.append('text').attr('class', 'dlabel').attr('x', x(v) + 5).attr('y', yy + hh / 2 + 4).text((o.valueFormat || fmt)(v));
          const hit = f.g.append('rect').attr('x', 0).attr('y', yy - 2).attr('width', f.w).attr('height', hh + 4).attr('fill', 'transparent');
          const h = (ev) => { bar.attr('opacity', .8); showTip(`<div class="tt-head">${r.label}${r.sub ? ' · ' + r.sub : ''}</div>` + groups.map(gg => r[gg.key] == null ? '' : row(gg.name, (o.valueFormat || fmt)(r[gg.key]) + (o.unit || ''), typeof gg.color === 'function' ? gg.color(r) : gg.color)).join('') + (r.note ? `<div class="tt-note">${r.note}</div>` : ''), ev, el); };
          hit.on('mousemove', h).on('touchstart', h, { passive: true }).on('mouseleave', () => { bar.attr('opacity', 1); hideTip(); });
        });
      });
      if (o.refLine != null) {
        f.g.append('line').attr('x1', x(o.refLine.v)).attr('x2', x(o.refLine.v)).attr('y1', -4).attr('y2', f.h).attr('stroke', C.muted).attr('stroke-dasharray', '4 3');
        f.g.append('text').attr('class', 'dlabel muted').attr('x', x(o.refLine.v) + 4).attr('y', f.h - 4).text(o.refLine.label);
      }
    };
    responsive(el, draw);
    return { redraw: draw };
  }

  /* ---------------- vertical grouped bars over a categorical x (e.g. sequences) */
  function vbars(el, o) {
    const draw = () => {
      const groups = o.groups.filter(g => !g.hidden);
      const f = frame(el, { height: o.height || 280, margin: Object.assign({ left: 48, bottom: 40 }, o.margin) });
      const x0 = d3.scaleBand().domain(o.cats.map((c, i) => i)).range([0, f.w]).paddingInner(o.stack ? .22 : .2);
      const x1 = d3.scaleBand().domain(groups.map(g => g.key)).range([0, x0.bandwidth()]).padding(.06);
      const maxV = o.max || d3.max(o.cats.map((c, i) => o.stack ? d3.sum(groups, g => g.values[i]) : d3.max(groups, g => g.values[i])));
      const y = d3.scaleLinear().domain([0, maxV * (o.headroom || 1.06)]).nice().range([f.h, 0]);
      f.g.append('g').attr('class', 'grid').call(d3.axisLeft(y).ticks(5).tickSize(-f.w).tickFormat(''));
      const xa = d3.axisBottom(x0).tickSizeOuter(0).tickFormat(i => o.tickFormat ? o.tickFormat(o.cats[i], i) : o.cats[i]);
      const every = Math.ceil(o.cats.length / Math.max(6, Math.floor(f.w / 26)));
      if (every > 1) xa.tickValues(o.cats.map((c, i) => i).filter(i => i % every === 0 || i === o.cats.length - 1));
      if (o.xTickValues) xa.tickValues(o.xTickValues);
      f.g.append('g').attr('class', 'axis').attr('transform', `translate(0,${f.h})`).call(xa);
      f.g.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(5).tickSizeOuter(0).tickFormat(o.yFormat || (v => v)));
      axisLabel(f, o.xLabel, 'x'); axisLabel(f, o.yLabel, 'y');
      o.cats.forEach((c, i) => {
        let acc = 0;
        const bars = [];
        groups.forEach(g => {
          const v = g.values[i];
          if (v == null) return;
          let bx, bw, by, bh;
          if (o.stack) { bx = x0(i); bw = x0.bandwidth(); by = y(acc + v); bh = y(acc) - y(acc + v); acc += v; }
          else { bx = x0(i) + x1(g.key); bw = x1.bandwidth(); by = y(v); bh = f.h - y(v); }
          const gap = o.stack && acc - v > 0 ? 1 : 0;
          bars.push(f.g.append('rect').attr('x', bx).attr('y', by).attr('width', Math.max(1, bw)).attr('height', Math.max(0, bh - gap)).attr('rx', o.stack ? 1.5 : Math.min(3, bw / 2)).attr('fill', typeof g.color === 'function' ? g.color(i) : g.color));
        });
        const hit = f.g.append('rect').attr('x', x0(i) - x0.step() * x0.paddingInner() / 2).attr('y', 0).attr('width', x0.step()).attr('height', f.h).attr('fill', 'transparent');
        const h = (ev) => {
          bars.forEach(b => b.attr('opacity', .78));
          let html = `<div class="tt-head">${o.tipTitle ? o.tipTitle(c, i) : c}</div>` + groups.map(g => g.values[i] == null ? '' : row(g.name, (o.valueFormat || (v => v))(g.values[i]), typeof g.color === 'function' ? g.color(i) : g.color)).join('');
          if (o.stack && o.showTotal) html += row('Total', (o.valueFormat || (v => v))(d3.sum(groups, g => g.values[i] || 0)));
          if (o.tipExtra) html += o.tipExtra(c, i);
          showTip(html, ev, el);
        };
        hit.on('mousemove', h).on('touchstart', h, { passive: true }).on('mouseleave', () => { bars.forEach(b => b.attr('opacity', 1)); hideTip(); });
      });
      if (o.refLine) {
        f.g.append('line').attr('x1', 0).attr('x2', f.w).attr('y1', y(o.refLine.v)).attr('y2', y(o.refLine.v)).attr('stroke', C.muted).attr('stroke-dasharray', '4 3');
        f.g.append('text').attr('class', 'dlabel muted').attr('x', f.w).attr('y', y(o.refLine.v) - 5).attr('text-anchor', 'end').text(o.refLine.label);
      }
    };
    responsive(el, draw);
    return { redraw: draw };
  }

  /* ---------------- dumbbell: retrieval → HSG per row */
  function dumbbell(el, o) {
    const draw = () => {
      const rowH = 40;
      const f = frame(el, { height: o.rows.length * rowH + 50, margin: { left: o.labelWidth || 150, right: 60, top: 6, bottom: 34 } });
      const x = d3.scaleLinear().domain(o.domain || [0, d3.max(o.rows, r => Math.max(r.a ?? 0, r.b)) * 1.1]).nice().range([0, f.w]);
      f.g.append('g').attr('class', 'grid').attr('transform', `translate(0,${f.h})`).call(d3.axisBottom(x).ticks(6).tickSize(-f.h).tickFormat(''));
      f.g.append('g').attr('class', 'axis').attr('transform', `translate(0,${f.h})`).call(d3.axisBottom(x).ticks(6).tickSizeOuter(0));
      axisLabel(f, o.xLabel, 'x');
      o.rows.forEach((r, i) => {
        const cy = i * rowH + rowH / 2;
        f.g.append('text').attr('x', -10).attr('y', cy + (r.sub ? -1 : 4)).attr('text-anchor', 'end').attr('font-size', 12.5).attr('font-weight', 640).attr('fill', C.ink).text(r.label);
        if (r.sub) f.g.append('text').attr('x', -10).attr('y', cy + 13).attr('text-anchor', 'end').attr('font-size', 11).attr('fill', C.muted).text(r.sub);
        if (r.a != null) {
          f.g.append('line').attr('x1', x(r.a)).attr('x2', x(r.b)).attr('y1', cy).attr('y2', cy).attr('stroke', C.grayLight).attr('stroke-width', 5).attr('stroke-linecap', 'round');
          marker(f.g, 'square', x(r.a), cy, o.colorA || C.blue, 5.5);
        }
        marker(f.g, 'circle', x(r.b), cy, o.colorB || C.mag, 6.5);
        const gain = r.a != null ? r.b - r.a : null;
        f.g.append('text').attr('class', 'dlabel').attr('x', x(Math.max(r.b, r.a ?? 0)) + 11).attr('y', cy + 4)
          .text(fmt(r.b) + (gain != null ? `  (+${fmt(gain)})` : ''));
        const hit = f.g.append('rect').attr('x', -f.m.left).attr('y', cy - rowH / 2).attr('width', f.w + f.m.left + f.m.right).attr('height', rowH).attr('fill', 'transparent');
        const h = (ev) => showTip(`<div class="tt-head">${r.label}</div>` + (r.a != null ? row(o.nameA, fmt(r.a) + '%', o.colorA || C.blue) : '') + row(o.nameB, fmt(r.b) + '%', o.colorB || C.mag) + (gain != null ? row('Gain', '+' + fmt(gain) + ' pp') : '') + (r.note ? `<div class="tt-note">${r.note}</div>` : ''), ev, el);
        hit.on('mousemove', h).on('touchstart', h, { passive: true }).on('mouseleave', hideTip);
      });
    };
    responsive(el, draw);
  }

  /* ---------------- radar */
  function radar(el, o) {
    const draw = () => {
      const size = Math.min(el.clientWidth || 420, 520);
      el.innerHTML = '';
      const pad = size < 400 ? 62 : 84, R = size / 2 - pad;
      const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${size} ${size}`).style('max-width', size + 'px').style('margin', '0 auto');
      const g = svg.append('g').attr('transform', `translate(${size / 2},${size / 2})`);
      const n = o.axes.length, max = o.max;
      const ang = i => -Math.PI / 2 + i * 2 * Math.PI / n;
      const r = d3.scaleLinear().domain([0, max]).range([0, R]);
      // family sectors
      (o.sectors || []).forEach(s => {
        const a0 = ang(s.from) - Math.PI / n * .82, a1 = ang(s.to) + Math.PI / n * .82;
        g.append('path').attr('d', d3.arc().innerRadius(R + 6).outerRadius(R + 13).startAngle(a0 + Math.PI / 2).endAngle(a1 + Math.PI / 2)()).attr('fill', s.color).attr('opacity', .5);
      });
      const ticks = o.ticks || r.ticks(4).filter(t => t > 0);
      ticks.forEach(t => {
        g.append('polygon').attr('points', o.axes.map((a, i) => [r(t) * Math.cos(ang(i)), r(t) * Math.sin(ang(i))].join(',')).join(' ')).attr('fill', 'none').attr('stroke', C.line);
        g.append('text').attr('x', 3).attr('y', -r(t) - 2).attr('font-size', 10).attr('fill', C.muted).text(t + '%');
      });
      o.axes.forEach((a, i) => {
        g.append('line').attr('x2', R * Math.cos(ang(i))).attr('y2', R * Math.sin(ang(i))).attr('stroke', C.line);
        const lx = (R + 26) * Math.cos(ang(i)), ly = (R + 26) * Math.sin(ang(i));
        const t = g.append('text').attr('x', lx).attr('y', ly).attr('font-size', size < 400 ? 10.5 : 12).attr('font-weight', 620).attr('fill', C.ink)
          .attr('text-anchor', Math.abs(lx) < 8 ? 'middle' : lx > 0 ? 'start' : 'end').attr('dominant-baseline', 'middle');
        const words = a.split(' ');
        if (words.length > 1 && a.length > 10) { t.append('tspan').attr('x', lx).attr('dy', '-.55em').text(words[0]); t.append('tspan').attr('x', lx).attr('dy', '1.15em').text(words.slice(1).join(' ')); }
        else t.text(a);
      });
      const series = o.series.filter(s => !s.hidden);
      series.forEach(s => {
        const pts = s.values.map((v, i) => [r(v) * Math.cos(ang(i)), r(v) * Math.sin(ang(i))]);
        g.append('polygon').attr('points', pts.map(p => p.join(',')).join(' ')).attr('fill', s.color).attr('fill-opacity', s.fill ?? .07)
          .attr('stroke', s.color).attr('stroke-width', 2.2).attr('stroke-dasharray', s.dash ? '6 4' : null).attr('stroke-linejoin', 'round');
        pts.forEach(p => marker(g, s.shape, p[0], p[1], s.color, 3.4));
      });
      // hover per axis
      o.axes.forEach((a, i) => {
        const a0 = ang(i) - Math.PI / n, a1 = ang(i) + Math.PI / n;
        const wedge = g.append('path').attr('d', d3.arc().innerRadius(0).outerRadius(R + 40).startAngle(a0 + Math.PI / 2).endAngle(a1 + Math.PI / 2)()).attr('fill', 'transparent');
        const h = (ev) => { wedge.attr('fill', 'rgba(19,42,58,.04)'); showTip(`<div class="tt-head">${a}</div>` + series.map(s => row(s.name, fmt(s.values[i]) + '%', s.color, s.dash ? 'dash' : 'line')).join(''), ev, el); };
        wedge.on('mousemove', h).on('touchstart', h, { passive: true }).on('mouseleave', () => { wedge.attr('fill', 'transparent'); hideTip(); });
      });
    };
    responsive(el, draw);
    return { redraw: draw };
  }

  /* ---------------- sunburst: type → family → schema (+ outer perception ring) */
  function sunburst(el, o) {
    const draw = () => {
      const size = Math.min(el.clientWidth || 460, o.maxSize || 520);
      el.innerHTML = '';
      const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${size} ${size}`).style('max-width', size + 'px').style('margin', '0 auto');
      const g = svg.append('g').attr('transform', `translate(${size / 2},${size / 2})`);
      const R = size / 2 - 6;
      const root = d3.hierarchy(o.data).sum(d => d.n || 0);
      d3.partition().size([2 * Math.PI, 1])(root);
      const radii = [[0, 0], [.34, .56], [.57, .8], [.81, 1], [1, 1]];
      const arc = d3.arc().startAngle(d => d.x0).endAngle(d => d.x1).padAngle(.006).padRadius(R / 2)
        .innerRadius(d => radii[d.depth][0] * R).outerRadius(d => radii[d.depth][1] * R).cornerRadius(2);
      const nodes = root.descendants().filter(d => d.depth > 0);
      const center = g.append('g');
      const setCenter = (d) => {
        center.selectAll('*').remove();
        const fs = size < 400 ? .82 : 1;
        if (!d) {
          center.append('text').attr('text-anchor', 'middle').attr('y', -2).attr('font-size', 30 * fs).attr('font-weight', 780).attr('fill', C.ink).text(root.value.toLocaleString());
          center.append('text').attr('text-anchor', 'middle').attr('y', 18 * fs).attr('font-size', 12 * fs).attr('fill', C.muted).text(o.centerLabel || 'questions');
          return;
        }
        const words = d.data.name.split(' '), lines = [];
        words.forEach(w => { if (lines.length && (lines[lines.length - 1] + ' ' + w).length < 16) lines[lines.length - 1] += ' ' + w; else lines.push(w); });
        const L = lines.slice(0, 3), y0 = -((L.length - 1) * 15 * fs) / 2 - 12 * fs;
        L.forEach((l, i) => center.append('text').attr('text-anchor', 'middle').attr('y', y0 + i * 15 * fs).attr('font-size', 12.5 * fs).attr('font-weight', 720).attr('fill', C.ink).text(l));
        const yb = y0 + (L.length - 1) * 15 * fs;
        center.append('text').attr('text-anchor', 'middle').attr('y', yb + 22 * fs).attr('font-size', 18 * fs).attr('font-weight', 760).attr('fill', C.ink).text(d.value.toLocaleString());
        center.append('text').attr('text-anchor', 'middle').attr('y', yb + 37 * fs).attr('font-size', 11 * fs).attr('fill', C.muted).text(`${(100 * d.value / root.value).toFixed(1)}% of questions`);
      };
      const paths = g.selectAll('path').data(nodes).join('path').attr('d', arc).attr('fill', d => o.color(d)).attr('stroke', '#fff').attr('stroke-width', 1)
        .style('cursor', o.onClick ? 'pointer' : 'default');
      // labels on depth 1-2 when wide enough
      g.selectAll('text.lab').data(nodes.filter(d => d.depth <= 2 && (d.x1 - d.x0) * R * (radii[d.depth][0] + radii[d.depth][1]) / 2 > (d.depth === 1 ? 50 : 62))).join('text')
        .attr('class', 'lab').attr('pointer-events', 'none').attr('font-size', d => d.depth === 1 ? (size < 400 ? 10 : 12) : (size < 400 ? 9 : 10.5)).attr('font-weight', 680)
        .attr('fill', d => o.labelColor ? o.labelColor(d) : '#fff')
        .attr('transform', d => {
          const a = (d.x0 + d.x1) / 2 * 180 / Math.PI, rr = (radii[d.depth][0] + radii[d.depth][1]) / 2 * R;
          return `rotate(${a}) translate(0,${-rr}) rotate(${a > 90 && a < 270 ? 180 : 0})`;
        }).attr('text-anchor', 'middle').attr('dy', '.35em')
        .text(d => d.data.short || d.data.name);
      const focus = (d) => {
        const anc = new Set(d.ancestors());
        paths.attr('opacity', p => anc.has(p) || p.ancestors().includes(d) ? 1 : .28);
        setCenter(d);
      };
      const reset = () => { paths.attr('opacity', 1); setCenter(null); hideTip(); };
      paths.on('mousemove', (ev, d) => { focus(d); showTip(o.tip(d, root), ev, el); })
        .on('touchstart', (ev, d) => { focus(d); showTip(o.tip(d, root), ev, el); }, { passive: true })
        .on('mouseleave', reset)
        .on('click', (ev, d) => o.onClick && o.onClick(d));
      setCenter(null);
    };
    responsive(el, draw);
  }

  /* ---------------- scatter (cost vs accuracy) */
  function scatter(el, o) {
    const draw = () => {
      const f = frame(el, { height: o.height || 340, margin: { left: 50, right: 24, bottom: 42, top: 14 } });
      const x = (o.xLog ? d3.scaleLog() : d3.scaleLinear()).domain(o.xDomain).range([0, f.w]);
      const y = d3.scaleLinear().domain(o.yDomain).nice().range([f.h, 0]);
      f.g.append('g').attr('class', 'grid').call(d3.axisLeft(y).ticks(5).tickSize(-f.w).tickFormat(''));
      f.g.append('g').attr('class', 'axis').attr('transform', `translate(0,${f.h})`).call(d3.axisBottom(x).tickValues(o.xTicks).tickFormat(o.xFormat).tickSizeOuter(0));
      f.g.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(5).tickSizeOuter(0));
      axisLabel(f, o.xLabel, 'x'); axisLabel(f, o.yLabel, 'y');
      (o.links || []).forEach(l => {
        f.g.append('line').attr('x1', x(l.a[0])).attr('y1', y(l.a[1])).attr('x2', x(l.b[0])).attr('y2', y(l.b[1])).attr('stroke', l.color || C.grayLight).attr('stroke-width', 1.6).attr('stroke-dasharray', '3 3');
      });
      o.points.forEach(p => {
        const m = marker(f.g, p.shape, x(p.x), y(p.y), p.color, p.r || 6);
        if (p.label) f.g.append('text').attr('class', 'dlabel').attr('font-size', 11).attr('x', x(p.x) + (p.lx ?? 9)).attr('y', y(p.y) + (p.ly ?? 4)).attr('text-anchor', p.anchor || 'start').text(p.label);
        const hit = f.g.append('circle').attr('cx', x(p.x)).attr('cy', y(p.y)).attr('r', 16).attr('fill', 'transparent');
        const h = (ev) => { m.attr('stroke', C.ink); showTip(p.tip, ev, el); };
        hit.on('mousemove', h).on('touchstart', h, { passive: true }).on('mouseleave', () => { m.attr('stroke', '#fff'); hideTip(); });
      });
    };
    responsive(el, draw);
  }

  /* ---------------- controls */
  function seg(container, options, active, onChange) {
    const wrap = document.createElement('div'); wrap.className = 'seg'; wrap.setAttribute('role', 'group');
    options.forEach(([key, label]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', key === active);
      b.onclick = () => { wrap.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); onChange(key); };
      wrap.appendChild(b);
    });
    container.appendChild(wrap);
    return wrap;
  }
  function legend(container, items) {
    const d = document.createElement('div'); d.className = 'legend';
    d.innerHTML = items.map(i => `<span>${i.shape === 'square' ? `<i class="sw" style="background:${i.color};border-radius:2px"></i>` : i.shape === 'circle' ? `<i class="sw" style="background:${i.color};border-radius:50%"></i>` : swatch(i.color, i.style)}${i.name}</span>`).join('');
    container.appendChild(d);
  }
  function toggles(container, series, onChange) {
    const d = document.createElement('div'); d.className = 'legend'; d.style.padding = '0';
    series.forEach(s => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.setAttribute('aria-pressed', !s.hidden);
      b.innerHTML = `${swatch(s.color, s.dash ? 'dash' : (s.style || 'line'))}${s.name}`;
      b.onclick = () => { s.hidden = !s.hidden; b.setAttribute('aria-pressed', !s.hidden); onChange(); };
      d.appendChild(b);
    });
    container.appendChild(d);
  }

  window.HSGC = { C, fmt, line, hbars, vbars, dumbbell, radar, sunburst, scatter, seg, legend, toggles, table, showTip, hideTip, row, swatch };
})();
