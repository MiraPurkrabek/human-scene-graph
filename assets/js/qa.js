/* Question rendering shared by the home page, dataset page and explorer. */
(function () {
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TYPE_LABEL = { static: 'Static', dynamic: 'Dynamic', virtual: 'Virtual' };
  const DATA = {};

  /** Load the question set; file defaults to all 5,000 (the home page uses a small sample). */
  function load(base, file = 'questions.json') {
    return DATA[file] || (DATA[file] = fetch((base || '') + 'assets/data/' + file).then(r => r.json()));
  }

  function text(q, roles) {
    return q.g.map(([r, t]) => {
      const role = roles[r];
      return role === 'plain' ? esc(t) : `<span class="slot r-${role}" title="${role.replace(/_/g, ' ')}">${esc(t)}</span>`;
    }).join('');
  }

  function fmtTime(t) {
    if (!t || !t.length) return '';
    const f = (s) => { const m = Math.floor(s / 60), x = (s - 60 * m).toFixed(1).padStart(4, '0'); return `${m}:${x}`; };
    return t.length === 1 ? `t = ${f(t[0])}` : `${f(t[0])}–${f(t[1])}`;
  }

  /** Render one question card, answer shown. opts: {compact, link, base} */
  function card(q, D, opts = {}) {
    const sc = D.schemas[q.c], seq = D.sequences[q.s];
    const kind = D.kinds[q.k];
    const letters = 'ABCDEFGH';
    let body = '';
    if (q.o) {
      body += '<ol class="opts">' + q.o.map(([t, ok], i) => `<li data-n="${letters[i]}" class="${ok && !q.ord ? 'ok' : ''}">${esc(t)}</li>`).join('') + '</ol>';
    }
    let ans;
    if (q.ord) ans = q.ord.map(p => letters[p - 1]).join(' → ');
    else if (q.o) ans = q.o.map((o, i) => o[1] ? letters[i] : null).filter(Boolean).join(', ');
    else ans = esc(q.a);
    const link = opts.link ? `<a class="small" href="${opts.base || ''}explorer/?q=${encodeURIComponent(q.i)}">permalink</a>` : '';
    return `<article class="qcard reveal" data-id="${esc(q.i)}">
      <div class="qmeta">
        <span class="tag ${sc.type}">${TYPE_LABEL[sc.type]}</span>
        <span class="tag">${esc(sc.family)}</span>
        <span class="tag">${esc(sc.name)}</span>
        <span class="tag mono">${esc(kind)}</span>
        <span class="tag mono" title="Sequence ${seq.n}: ${esc(seq.scenario)}">#${String(seq.n).padStart(2, '0')} ${esc(seq.name)}</span>
        ${q.t && q.t.length ? `<span class="tag mono">${fmtTime(q.t)}</span>` : ''}
      </div>
      <p class="q ${opts.compact ? 'compact' : ''} mb-0">${text(q, D.roles)}</p>
      ${body}
      <div class="ans"><span class="lbl">Answer</span><span class="val">${ans}</span><span class="tol">tolerance: ${esc(q.tol)}</span>
        ${link ? `<span style="margin-left:auto">${link}</span>` : ''}</div>
    </article>`;
  }

  const ROLE_LEGEND = [
    ['object', 'Object'], ['person', 'Person / body part'], ['timestamp', 'Time & quantity'], ['virtual_shape', 'Virtual edit'],
  ];
  function legend() {
    return `<div class="role-legend q">${ROLE_LEGEND.map(([r, l]) => `<span class="r-${r}">${l}</span>`).join('')}</div>`;
  }

  window.HSGQ = { load, card, text, legend, esc, fmtTime };
})();
