(async function () {
  const $ = (id) => document.getElementById(id);
  const esc = HSGQ.esc;
  $('legend').innerHTML = HSGQ.legend();
  const D = await HSGQ.load('../');
  const Qs = D.questions;
  const PERC = { object: 'Object only', human: 'Human only', both: 'Human + object' };
  const TYPES = [['static', 'Static'], ['dynamic', 'Dynamic'], ['virtual', 'Virtual']];
  const PAGE = 25;

  // precomputed search text
  const hay = Qs.map(q => (q.g.map(s => s[1]).join('') + ' ' + (q.o ? q.o.map(o => o[0]).join(' ') : '') + ' ' + (q.a || '') + ' ' + D.sequences[q.s].name + ' ' + q.i).toLowerCase());

  const state = { text: '', type: '', family: '', schema: '', kind: '', perc: '', seq: '', q: '', reveal: false, compact: false, sort: 'seq' };
  const P = new URLSearchParams(location.search);
  for (const k of Object.keys(state)) if (P.has(k)) state[k] = typeof state[k] === 'boolean' ? P.get(k) === '1' : P.get(k);
  if (state.seq) state.seq = String(state.seq);

  const schemaIdx = (id) => D.schemas.findIndex(s => s.id === id);
  function match(q, skip) {
    const sc = D.schemas[q.c];
    if (state.q && q.i !== state.q) return false;
    if (skip !== 'type' && state.type && sc.type !== state.type) return false;
    if (skip !== 'family' && state.family && sc.family !== state.family) return false;
    if (skip !== 'schema' && state.schema && sc.id !== state.schema) return false;
    if (skip !== 'kind' && state.kind !== '' && D.kinds[q.k] !== state.kind) return false;
    if (skip !== 'perc' && state.perc && sc.perception !== state.perc) return false;
    if (skip !== 'seq' && state.seq !== '' && String(D.sequences[q.s].n) !== state.seq) return false;
    return true;
  }
  let textHits = null;
  function filtered(skip) {
    const out = [];
    for (let i = 0; i < Qs.length; i++) if ((!textHits || textHits[i]) && match(Qs[i], skip)) out.push(i);
    return out;
  }
  function facet(skip, key) {
    const c = new Map();
    for (const i of filtered(skip)) { const k = key(Qs[i]); c.set(k, (c.get(k) || 0) + 1); }
    return c;
  }
  function fillSelect(el, all, label, cur, counts, valueOf = x => x, nameOf = x => x) {
    el.innerHTML = `<option value="">All ${label}</option>` + all.map(x => {
      const v = valueOf(x), n = counts.get(v) || 0;
      return `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}${n ? '' : ' disabled'}>${esc(nameOf(x))} (${n})</option>`;
    }).join('');
  }
  function controls() {
    const tc = facet('type', q => D.schemas[q.c].type);
    $('f-type').innerHTML = TYPES.map(([k, l]) => `<button type="button" class="chip" data-type="${k}" aria-pressed="${state.type === k}">${l} <span class="muted">${tc.get(k) || 0}</span></button>`).join('');
    fillSelect($('f-family'), D.families, 'families', state.family, facet('family', q => D.schemas[q.c].family));
    fillSelect($('f-schema'), D.schemas, 'schemas', state.schema, facet('schema', q => D.schemas[q.c].id), s => s.id, s => s.name);
    fillSelect($('f-kind'), D.kinds, 'answer types', state.kind, facet('kind', q => D.kinds[q.k]));
    fillSelect($('f-perc'), Object.keys(PERC), 'perception', state.perc, facet('perc', q => D.schemas[q.c].perception), x => x, x => PERC[x]);
    fillSelect($('f-seq'), D.sequences, 'sequences', state.seq, facet('seq', q => String(D.sequences[q.s].n)), s => String(s.n), s => `#${String(s.n).padStart(2, '0')} ${s.name} · ${s.scenario}`);
    $('f-text').value = state.text; $('f-reveal').checked = state.reveal; $('f-compact').checked = state.compact; $('sort').value = state.sort;
  }
  function active() {
    const chips = [];
    const add = (k, label) => chips.push(`<button type="button" class="chip" data-clear="${k}" aria-label="Remove filter ${esc(label)}">${esc(label)} ✕</button>`);
    if (state.q) add('q', 'Single question');
    if (state.text) add('text', `“${state.text}”`);
    if (state.type) add('type', TYPES.find(t => t[0] === state.type)[1]);
    if (state.family) add('family', state.family);
    if (state.schema) add('schema', D.schemas[schemaIdx(state.schema)]?.name || state.schema);
    if (state.kind) add('kind', state.kind);
    if (state.perc) add('perc', PERC[state.perc]);
    if (state.seq) add('seq', 'Sequence #' + state.seq);
    $('active').innerHTML = chips.join('');
  }
  let ids = [], shown = 0;
  function seeded(arr) { let s = 1234567; const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function render(reset = true) {
    if (reset) {
      const t = state.text.trim().toLowerCase();
      textHits = t ? hay.map(h => t.split(/\s+/).every(w => h.includes(w))) : null;
      ids = filtered();
      if (state.sort === 'shuffle') ids = seeded(ids);
      shown = 0; $('list').innerHTML = '';
      controls(); active(); sync();
      $('count').textContent = `${ids.length.toLocaleString()} question${ids.length === 1 ? '' : 's'}`;
      $('count-sub').textContent = ids.length < Qs.length ? `of ${Qs.length.toLocaleString()}` : '';
      if (!ids.length) $('list').innerHTML = '<div class="empty">No question matches these filters. <button type="button" class="chip" id="reset2">Reset filters</button></div>';
    }
    const next = ids.slice(shown, shown + PAGE);
    $('list').insertAdjacentHTML('beforeend', next.map(i => HSGQ.card(Qs[i], D, { reveal: state.reveal || !!state.q, compact: state.compact, link: true, base: '../' })).join(''));
    shown += next.length;
    $('more').hidden = shown >= ids.length;
    $('more').textContent = `Show ${Math.min(PAGE, ids.length - shown)} more (${(ids.length - shown).toLocaleString()} left)`;
  }
  function sync() {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(state)) if (v && v !== 'seq') p.set(k, v === true ? '1' : v);
    history.replaceState(null, '', p.toString() ? '?' + p : location.pathname);
  }
  const set = (k, v) => { state[k] = v; if (k !== 'q') state.q = ''; render(); };

  $('f-type').addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (b) set('type', state.type === b.dataset.type ? '' : b.dataset.type); });
  $('f-family').onchange = e => { state.schema = ''; set('family', e.target.value); };
  $('f-schema').onchange = e => set('schema', e.target.value);
  $('f-kind').onchange = e => set('kind', e.target.value);
  $('f-perc').onchange = e => set('perc', e.target.value);
  $('f-seq').onchange = e => set('seq', e.target.value);
  let tt; $('f-text').oninput = e => { clearTimeout(tt); tt = setTimeout(() => set('text', e.target.value), 180); };
  $('f-reveal').onchange = e => set('reveal', e.target.checked);
  $('f-compact').onchange = e => set('compact', e.target.checked);
  $('sort').onchange = e => set('sort', e.target.value);
  $('more').onclick = () => render(false);
  const reset = () => { Object.assign(state, { text: '', type: '', family: '', schema: '', kind: '', perc: '', seq: '', q: '' }); render(); };
  $('reset').onclick = reset;
  document.addEventListener('click', e => {
    if (e.target.id === 'reset2') reset();
    const c = e.target.closest('[data-clear]'); if (c) set(c.dataset.clear, '');
  });
  $('random').onclick = () => { const pool = filtered(); const i = pool[Math.floor(Math.random() * pool.length)] ?? Math.floor(Math.random() * Qs.length); state.q = Qs[i].i; render(); scrollTo({ top: $('list').getBoundingClientRect().top + scrollY - 140, behavior: 'smooth' }); };
  $('ftoggle').onclick = () => { const o = $('filters').classList.toggle('open'); $('ftoggle').setAttribute('aria-expanded', o); };
  render();
})();
