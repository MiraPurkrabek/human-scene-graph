import * as THREE from 'three';
import { OrbitControls } from '../assets/vendor/OrbitControls.js';

const P = {
  blue: 0x469ED7, blueMid: 0x25648D, blueLight: 0x90BAD5, pastel: 0xCCDBE5, mag: 0xC746D7, magMid: 0x82258D,
  orange: 0xD77F46, ink: 0x132A3A, grid: 0xD5DEE5,
};
const params = new URLSearchParams(location.search);
const EMBED = params.has('embed');
if (EMBED) document.body.classList.add('embed-mode');
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pretty = (s) => String(s).replace(/_/g, ' ');

/* ---------------------------------------------------------------- renderer */
const canvas = $('c'), stage = $('stage'), labelsEl = $('labels');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = .09; controls.screenSpacePanning = true;
controls.maxDistance = 40; controls.minDistance = .4;
scene.add(new THREE.HemisphereLight(0xffffff, 0xC9D6E0, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(3, -4, 8); scene.add(sun);

const world = new THREE.Group(); scene.add(world);
let grid = null;

function resize() {
  const r = stage.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

/* ---------------------------------------------------------------- labels (HTML, projected) */
let labels = [];
const showLabels = { on: true };
function addLabel(pos, text, cls, always = false) {
  const el = document.createElement('div'); el.className = 'lbl3d ' + cls; el.textContent = text;
  labelsEl.appendChild(el);
  labels.push({ el, pos: pos.clone(), always });
}
const v = new THREE.Vector3();
const PRIO = { meas: 0, obj: 1, hum: 2, vir: 3 };
function placeLabels() {
  const w = stage.clientWidth, h = stage.clientHeight;
  const placed = [];
  // measurements first, then objects, people and edits; later labels move down to avoid overlaps
  const order = labels.slice().sort((a, b) => (PRIO[a.el.classList[1]] ?? 9) - (PRIO[b.el.classList[1]] ?? 9));
  for (const l of order) {
    v.copy(l.pos).project(camera);
    const vis = (showLabels.on || l.always) && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    l.el.style.display = vis ? '' : 'none';
    if (!vis) continue;
    if (!l.size) l.size = [l.el.offsetWidth, l.el.offsetHeight];
    const [lw, lh] = l.size;
    const x = (v.x * .5 + .5) * w - lw / 2;
    let y = (-v.y * .5 + .5) * h - lh * 1.3;
    for (let k = 0; k < 6; k++) {
      const hit = placed.find(r => x < r[0] + r[2] + 2 && x + lw + 2 > r[0] && y < r[1] + r[3] + 2 && y + lh + 2 > r[1]);
      if (!hit) break;
      y = hit[1] + hit[3] + 3;
    }
    placed.push([x, y, lw, lh]);
    l.el.style.transform = `translate(${x}px, ${y}px)`;
  }
}

/* ---------------------------------------------------------------- geometry helpers */
const FACES = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
function boxMesh(corners, style) {
  const g = new THREE.Group();
  const pos = [];
  EDGES.forEach(([a, b]) => pos.push(...corners[a], ...corners[b]));
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: style.edge, transparent: true, opacity: style.edgeOpacity })));
  const tri = [];
  FACES.forEach(([a, b, c, d]) => tri.push(...corners[a], ...corners[b], ...corners[c], ...corners[a], ...corners[c], ...corners[d]));
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); fg.computeVertexNormals();
  const fill = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: style.fill, transparent: true, opacity: style.fillOpacity, side: THREE.DoubleSide, depthWrite: false }));
  g.add(fill);
  g.userData.pick = fill;
  return g;
}
const vec = (a) => new THREE.Vector3(a[0], a[1], a[2]);
function cylinder(a, b, r, mat) {
  const A = vec(a), B = vec(b), d = B.clone().sub(A), len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10, 1), mat);
  m.position.copy(A).addScaledVector(d, .5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}
function skeleton(sk, bones, virtual) {
  const g = new THREE.Group();
  const color = virtual ? P.orange : P.mag;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: .55, transparent: virtual, opacity: virtual ? .72 : 1 });
  bones.forEach(([a, b]) => g.add(cylinder(sk.joints[a], sk.joints[b], virtual ? .016 : .02, mat)));
  const jg = new THREE.SphereGeometry(virtual ? .026 : .03, 12, 10);
  sk.joints.forEach((j, i) => { const s = new THREE.Mesh(jg, mat); s.position.set(...j); if (i === 15) s.scale.setScalar(2.6); g.add(s); });
  return g;
}
function dashedLine(a, b, color, dashed) {
  const geo = new THREE.BufferGeometry().setFromPoints([vec(a), vec(b)]);
  const mat = dashed ? new THREE.LineDashedMaterial({ color, dashSize: .06, gapSize: .04, depthTest: false, transparent: true })
    : new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true });
  const l = new THREE.Line(geo, mat); if (dashed) l.computeLineDistances(); l.renderOrder = 10;
  // thick companion tube for visibility (lines are 1 px in WebGL)
  const g = new THREE.Group(); g.add(l);
  if (!dashed) { const t = cylinder(a, b, .008, new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: .9 })); t.renderOrder = 10; g.add(t); }
  return g;
}

/* ---------------------------------------------------------------- state */
let DATA, cur = 0, frameIdx = 0, items = [];
let objGroup, frameGroup, pickables = [], bounds = new THREE.Box3(), focus = new THREE.Box3(), personCenter = new THREE.Vector3();
const showAll = { on: true };

function clear(group) {
  if (!group) return;
  group.traverse(o => { o.geometry && o.geometry.dispose(); o.material && (Array.isArray(o.material) ? o.material.forEach(m => m.dispose()) : o.material.dispose()); });
  group.parent && group.parent.remove(group);
}
function resetLabels() { labelsEl.innerHTML = ''; labels = []; }

function buildObjects(it) {
  clear(objGroup); objGroup = new THREE.Group(); world.add(objGroup); pickables = [];
  bounds.makeEmpty(); focus.makeEmpty();
  it.objects.forEach(o => {
    const ref = o.hl || o.measured;
    const style = ref
      ? { edge: P.blueMid, edgeOpacity: 1, fill: P.blue, fillOpacity: o.measured ? .5 : .32 }
      : { edge: P.blueLight, edgeOpacity: .75, fill: P.pastel, fillOpacity: .12 };
    const m = boxMesh(o.corners, style);
    m.userData.ref = ref; m.userData.obj = o;
    m.visible = ref || showAll.on;
    m.userData.pick.userData.obj = o;
    pickables.push(m.userData.pick);
    objGroup.add(m);
    o.corners.forEach(c => { bounds.expandByPoint(vec(c)); if (ref) focus.expandByPoint(vec(c)); });
  });
}
function objectLabels(it) {
  it.objects.filter(o => o.hl || o.measured).forEach(o => {
    const top = Math.max(...o.corners.map(c => c[2]));
    addLabel(new THREE.Vector3(o.center[0], o.center[1], top + .05), shortLabel(o.label), 'obj');
  });
}
function shortLabel(s) { s = s.replace(/^the /i, ''); return s.length > 42 ? s.slice(0, 40) + '…' : s; }

function buildFrame(it, fi) {
  clear(frameGroup); frameGroup = new THREE.Group(); world.add(frameGroup);
  resetLabels(); objectLabels(it);
  const f = it.frames[fi];
  f.skeletons.forEach(sk => {
    frameGroup.add(skeleton(sk, it.bones, sk.virtual));
    const head = sk.joints[15];
    addLabel(new THREE.Vector3(head[0], head[1], head[2] + .16), sk.virtual ? `virtual · ${sk.mode || 'edit'}` : `person @ ${f.t.toFixed(2)} s`, sk.virtual ? 'vir' : 'hum');
    if (!sk.virtual) personCenter.set(...sk.joints[0]);
    sk.joints.forEach(j => { bounds.expandByPoint(vec(j)); focus.expandByPoint(vec(j)); });
  });
  f.overlays.forEach(ov => {
    if (ov.type === 'line') {
      const vir = /location|orientation|pose|shape/.test(ov.label);
      const color = ov.dashed || vir ? P.orange : P.ink;
      frameGroup.add(dashedLine(ov.points[0], ov.points[1], color, !!ov.dashed));
      const mid = vec(ov.points[0]).add(vec(ov.points[1])).multiplyScalar(.5);
      const m = ov.label.match(/:\s*([\d.]+\s*m)$/);
      addLabel(mid, m ? m[1] : pretty(ov.label), m ? 'meas' : 'vir', !!m);
    } else if (ov.type === 'marker') {
      const s = new THREE.Mesh(new THREE.SphereGeometry(.045, 16, 12), new THREE.MeshBasicMaterial({ color: P.ink, depthTest: false, transparent: true }));
      s.position.set(...ov.center); s.renderOrder = 11; frameGroup.add(s);
      const ring = new THREE.Mesh(new THREE.SphereGeometry(.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55, depthTest: false }));
      ring.position.set(...ov.center); ring.renderOrder = 10; frameGroup.add(ring);
    } else if (ov.type === 'arrow') {
      const a = vec(ov.points[0]), b = vec(ov.points[1]), d = b.clone().sub(a);
      const ar = new THREE.ArrowHelper(d.clone().normalize(), a, d.length(), P.blueMid, .12, .07);
      ar.line.material.depthTest = false; ar.renderOrder = 10; frameGroup.add(ar);
      addLabel(b, pretty(ov.label), 'obj');
    }
  });
  $('tlabel') && ($('tlabel').textContent = `${f.t.toFixed(2)} s · ${fi + 1}/${it.frames.length}`);
}

function setGrid() {
  if (grid) { scene.remove(grid); grid.geometry.dispose(); }
  const size = Math.ceil(Math.max(bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y) + 4);
  grid = new THREE.GridHelper(size, size * 2, 0xC3D1DC, 0xE2E9EF);
  grid.rotation.x = Math.PI / 2;
  const c = bounds.getCenter(new THREE.Vector3());
  grid.position.set(c.x, c.y, Math.min(0, bounds.min.z) - .002);
  grid.material.transparent = true; grid.material.opacity = .9;
  scene.add(grid);
}

/* ---------------------------------------------------------------- camera */
let tween = null;
function flyTo(pos, target, ms = 650) {
  const p0 = camera.position.clone(), t0 = controls.target.clone(), start = performance.now();
  tween = (now) => {
    let k = Math.min(1, (now - start) / ms); k = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(p0, pos, k); controls.target.lerpVectors(t0, target, k);
    if (k >= 1) tween = null;
  };
}
function view(kind, instant) {
  const B = kind === 'focus' ? focus.clone().expandByScalar(.6) : bounds;
  const c = B.getCenter(new THREE.Vector3()), s = B.getSize(new THREE.Vector3());
  const R = Math.max(s.x, s.y, s.z * 1.5, 2.5) / Math.min(1, camera.aspect * 1.1);
  let pos, tgt;
  if (kind === 'top') { tgt = c; pos = c.clone().add(new THREE.Vector3(0, -.01, R * 1.35)); }
  else if (kind === 'person') { tgt = personCenter.clone(); tgt.z = Math.max(.6, tgt.z); pos = tgt.clone().add(new THREE.Vector3(1.6, -2.4, 1.5)); }
  else { tgt = c; pos = c.clone().add(new THREE.Vector3(R * .55, -R * .85, R * .7)); }
  if (instant) { camera.position.copy(pos); controls.target.copy(tgt); controls.update(); }
  else flyTo(pos, tgt);
}

/* ---------------------------------------------------------------- panel */
const LET = 'ABCDEFGH';
function fmtA7(a) {
  if (Array.isArray(a)) return a.map(x => esc(pretty(x.text))).join(', ');
  if (typeof a === 'number') return Number.isInteger(a) ? String(a) : String(+a.toFixed(3));
  return esc(a);
}
function unitFor(it) {
  if (/direction/.test(it.schema)) return ' o\'clock';
  if (/closest_time/.test(it.schema)) return ' s';
  return /distance|height|position/.test(it.schema) ? ' m' : '';
}
function schemaName(id) { return id.replace(/\./g, ' · ').replace(/_/g, ' '); }
const HOW = `<details class="how"><summary>How does the agent answer?</summary>
  <p>The agent is a frozen VLM (GPT-5.6 Luna) that never sees an image. It gets the question and read-only tools over the Human-Scene Graph: inspect the graph, read object and person descriptions, measure distances, directions and joint positions at an instant or over a time window, and create virtual humans for “what if?” questions. Tools return measurements, never answers. The agent decides what to call, often several tools per turn, and writes the answer with a short justification.</p>
  <p>Here the graph holds ground-truth geometry, so perception errors are removed (ablation A6, 72.9% on the 1K subset): what remains is matching the question's descriptions to objects and reasoning over the measurements. A7 also gives the agent the intended object IDs (92.6%).</p></details>`;
function objRef(id) {
  return `<button type="button" class="oid" data-obj="${id}">#${id}</button>`;
}
function argsHTML(c) {
  return esc(c.args).replace(/#(\d+)/g, (m, id) => objRef(id));
}
function agentBox(it) {
  const t = it.trace;
  if (!t) {
    return `<div class="abox"><span class="k">Agent on ground-truth geometry and IDs (A7)</span><span class="v">${fmtA7(it.a7.answer)}${typeof it.a7.answer === 'number' ? unitFor(it) : ''}</span> <span class="t">· ${it.a7.correct ? '✓ correct' : '✗ wrong'} · ${it.a7.tools} tool call${it.a7.tools === 1 ? '' : 's'}</span>
      <p>“${esc(it.a7.justification)}”</p><p class="small">The tool calls of this run were not saved; examples 1–3 show them.</p></div>${HOW}`;
  }
  const unit = /^[0-9.]+$/.test(t.answer) ? unitFor(it) : '';
  const steps = t.steps.map((st, i) => `<li><span class="turn">Turn ${i + 1}</span>${st.map(c => `<div class="call"><code>${esc(c.tool)}</code>${c.args ? ` <span class="args">(${argsHTML(c)})</span>` : ''}<div class="out">→ ${esc(c.out)}</div></div>`).join('')}</li>`).join('');
  return `<div class="abox"><span class="k">Agent on ground-truth geometry (A6)</span><span class="v">${esc(t.answer)}${unit}</span> <span class="t">· ${t.correct ? '✓ correct' : '✗ wrong'} · ${t.calls} tool calls in ${t.steps.length} turns</span>
      <p>“${esc(t.justification)}”</p>${t.note ? `<p class="note">${esc(t.note).replace(/#(\d+)/g, (m, id) => objRef(id))}${t.correct ? ' The selected answer is still correct, but matching descriptions to objects is one of the remaining bottlenecks.' : ''}</p>` : ''}</div>
    ${HOW}
    <h2 style="font-size:.95rem">Tool calls</h2>
    <ol class="trace">${steps}</ol>`;
}
function panel(it) {
  const typ = it.schema.startsWith('virtual') ? 'virtual' : 'dynamic';
  const q = it.question.map(([r, t]) => r === 'plain' ? esc(t) : `<span class="slot r-${r}">${esc(t)}</span>`).join('');
  const opts = it.options.length ? `<ol class="opts">${it.options.map(([t, ok], i) => `<li data-n="${LET[i]}" class="${ok ? 'ok' : ''}">${esc(t)}</li>`).join('')}</ol>` : '';
  const ref = it.reference ?? it.options.filter(o => o[1]).map(o => o[0]).join(', ');
  const tm = it.time.kind === 'window' ? `${it.time.start_time_s.toFixed(2)}–${it.time.end_time_s_exclusive.toFixed(2)} s · ${it.frames.length} frames` : `${it.time.time_s.toFixed(2)} s`;
  const refObjs = it.objects.filter(o => o.hl || o.measured);
  $('panel-body').innerHTML = `
    <div class="qmeta"><span class="tag ${typ}">${typ === 'virtual' ? 'Virtual' : 'Dynamic'}</span><span class="tag">${esc(schemaName(it.schema))}</span><span class="tag mono">${esc(it.seq)}</span><span class="tag mono">${tm}</span></div>
    <p class="q reveal">${q}</p>
    <div class="reveal">${opts}</div>
    <div class="answers">
      <div class="abox ref"><span class="k">Reference answer</span><span class="v">${esc(ref)}</span> <span class="t">· tolerance ${esc(it.tolerance)}</span></div>
      ${agentBox(it)}
    </div>
    <h2 style="font-size:.95rem">Referenced objects</h2>
    <ul class="objlist">${refObjs.map(o => `<li><button type="button" data-obj="${o.id}"><span class="id">#${o.id}</span><span>${esc(o.label)}</span></button></li>`).join('')}</ul>
    <p class="panel-foot">Scene: ground-truth 3D object boxes and body poses from NymeriaPlus. ${it.objects.length} objects in this scene. <a href="../explorer/?q=${encodeURIComponent(it.instance)}" target="_top">Open in the question explorer</a>.</p>`;
}
function showObj(o) {
  const el = $('objinfo');
  if (!o) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<button class="x" type="button" aria-label="Close">×</button><h4>#${o.id} ${esc(o.label)}</h4><div class="small muted">${esc(o.about)}</div>
    <dl class="kv"><dt>Class</dt><dd>${esc(o.cls) || '–'}</dd>${o.anchor ? `<dt>Where</dt><dd>${esc(o.anchor)}</dd>` : ''}${o.color ? `<dt>Color</dt><dd>${esc(o.color)}</dd>` : ''}${o.material ? `<dt>Material</dt><dd>${esc(o.material)}</dd>` : ''}<dt>Role</dt><dd>${o.measured ? 'measured in the answer' : o.hl ? 'referenced by the question' : 'scene context'}</dd></dl>`;
  el.querySelector('.x').onclick = () => { el.hidden = true; highlightPick(null); };
  highlightPick(o.id);
}
let picked = null;
function highlightPick(id) {
  objGroup.children.forEach(g => {
    const on = g.userData.obj.id === id;
    g.children[1].material.color.setHex(on ? P.mag : (g.userData.ref ? P.blue : P.pastel));
    g.children[1].material.opacity = on ? .45 : (g.userData.ref ? (g.userData.obj.measured ? .5 : .32) : .12);
    if (on) g.visible = true; else g.visible = g.userData.ref || showAll.on;
  });
  picked = id;
}

/* ---------------------------------------------------------------- select */
function select(i, first) {
  cur = (i + items.length) % items.length; frameIdx = 0; stopPlay();
  const it = items[cur];
  document.querySelectorAll('#chips button').forEach((b, k) => { b.setAttribute('aria-selected', k === cur); if (k === cur) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  buildObjects(it); buildFrame(it, 0); setGrid(); panel(it); showObj(null);
  const tb = $('timebar');
  tb.hidden = it.frames.length < 2;
  $('slider').max = it.frames.length - 1; $('slider').value = 0;
  view('focus', first);
  if (!first) history.replaceState(null, '', `?${EMBED ? 'embed=1&' : ''}ex=${cur + 1}`);
  $('fullscreen').href = `./?ex=${cur + 1}`;
}
let timer = null;
function stopPlay() { if (timer) clearInterval(timer); timer = null; $('play').textContent = '▶'; $('play').setAttribute('aria-label', 'Play'); }
$('play').onclick = () => {
  if (timer) return stopPlay();
  $('play').textContent = '❚❚'; $('play').setAttribute('aria-label', 'Pause');
  timer = setInterval(() => { const it = items[cur]; frameIdx = (frameIdx + 1) % it.frames.length; $('slider').value = frameIdx; buildFrame(it, frameIdx); }, 280);
};
$('slider').oninput = (e) => { stopPlay(); frameIdx = +e.target.value; buildFrame(items[cur], frameIdx); };

/* ---------------------------------------------------------------- interaction */
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => view(b.dataset.view));
$('t-labels').onclick = (e) => { showLabels.on = !showLabels.on; e.currentTarget.setAttribute('aria-pressed', showLabels.on); };
$('t-all').onclick = (e) => { showAll.on = !showAll.on; e.currentTarget.setAttribute('aria-pressed', showAll.on); highlightPick(picked); };
$('prev').onclick = () => select(cur - 1);
$('next').onclick = () => select(cur + 1);
$('handle').onclick = () => { const p = $('panel'); const c = p.classList.toggle('collapsed'); $('handle').setAttribute('aria-expanded', !c); };
$('panel-body').addEventListener('click', (e) => {
  const b = e.target.closest('[data-obj]'); if (!b) return;
  const o = items[cur].objects.find(x => x.id === +b.dataset.obj); if (!o) return; showObj(o);
  const c = vec(o.center); flyTo(c.clone().add(new THREE.Vector3(1.4, -2, 1.4)), c);
});
addEventListener('keydown', (e) => {
  if (e.target.closest('input')) return;
  if (e.key === 'ArrowRight') select(cur + 1);
  if (e.key === 'ArrowLeft') select(cur - 1);
});
// tap / click picking (ignore drags)
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let down = null;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const vis = pickables.filter(p => p.parent.visible);
  const hits = ray.intersectObjects(vis, false);
  // prefer referenced objects, then the smallest box hit
  hits.sort((a, b) => (b.object.parent.userData.ref - a.object.parent.userData.ref) || (a.distance - b.distance));
  showObj(hits.length ? hits[0].object.userData.obj : null);
  if (!hits.length) highlightPick(null);
});

/* ---------------------------------------------------------------- go */
function loop(now) {
  if (tween) tween(now);
  controls.update();
  renderer.render(scene, camera);
  placeLabels();
  requestAnimationFrame(loop);
}
fetch('../assets/data/scenes.json').then(r => r.json()).then(d => {
  DATA = d; items = d.items;
  $('chips').innerHTML = items.map((it, i) => `<button type="button" role="tab" aria-selected="false">${i + 1}. ${esc(it.seq.split(' ')[0])} ${esc((it.seq.split(' ')[1] || '')[0] || '')}.${it.schema.startsWith('virtual') ? '<span class="v">virtual</span>' : ''}${it.frames.length > 1 ? `<span class="v" style="color:inherit;opacity:.7">${it.frames.length}f</span>` : ''}</button>`).join('');
  $('chips').querySelectorAll('button').forEach((b, i) => b.onclick = () => select(i));
  resize();
  const ex = Math.max(1, Math.min(items.length, +(params.get('ex') || 1)));
  select(ex - 1, true);
  if (EMBED && innerWidth < 820) $('panel').classList.add('collapsed');
  requestAnimationFrame(loop);
});
