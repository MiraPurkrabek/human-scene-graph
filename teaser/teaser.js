/* Agentic workflow teaser.
   A looping, self-playing scene: a VLM agent asks the Human-Scene Graph questions through tools,
   and every answer lights up the 3D geometry it came from. The calls, IDs and numbers are the
   agent's own (ablation A6: ground-truth geometry); the agent's thoughts are paraphrased.
   Hidden controls: click or space = pause, arrow keys = seek, ?t=SECONDS starts (and with &hold freezes) there. */
import * as THREE from 'three';

const P = {
  blue: 0x469ED7, blueMid: 0x25648D, blueLight: 0x90BAD5, pastel: 0xCCDBE5, blueDark: 0x132A3A,
  mag: 0xC746D7, magMid: 0x82258D, white: 0xffffff,
};
const JOINTS = ['pelvis', 'left hip', 'right hip', 'spine 1', 'left knee', 'right knee', 'spine 2', 'left ankle', 'right ankle', 'spine 3',
  'left foot', 'right foot', 'neck', 'left collar', 'right collar', 'head', 'left shoulder', 'right shoulder', 'left elbow', 'right elbow',
  'left wrist', 'right wrist'];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const ramp = (t, t0, d) => ease((t - t0) / d);
const win = (t, a, b, f = .4) => ramp(t, a, f) * (1 - ramp(t, b, f));   // 0 → 1 → 0 window
const vec = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/* ================================================================ the script
   Scene: "Joanne White", Human-Scene QA option-set question, t = 10 s.
   Options are in the order the agent saw them; the agent answered C (correct). */
const SEQ = 'Joanne White';
const QUESTION = 'At <span class="t">10 s</span>, which of these candidates was closest to <span class="p">the person wearing a black outfit with red trim</span>?';
const OPTIONS = [
  ['A', 'the white recessed round ceiling light in the kitchen ceiling', 'ceiling light'],
  ['B', 'the light-brown wooden rocking chair with a dark blue patterned cushion', 'rocking chair'],
  ['C', 'the small vertical colorful framed artwork with a pale green circular motif', 'framed artwork'],
  ['D', 'the large white-framed sliding glass patio door', 'patio door'],
  ['E', 'the large tan upholstered armchair beside the window', 'armchair'],
];
const CORRECT = 'C';
// candidate object → option letter, as the agent matched them; time each one is highlighted
const CANDS = [
  { id: 15, letter: 'A', short: 'recessed downlight', t: 20.4, d: 2.94 },
  { id: 10, letter: 'E', short: 'upholstered armchair', t: 21.1, d: 2.72 },
  { id: 37, letter: 'C', short: 'framed graphic print', t: 21.8, d: 0.52, rel: 'within reach' },
  { id: 14, letter: 'D', short: 'multi-panel window', t: 22.5, d: 3.80 },
];
const ANSWER_ID = 37;
const T = {
  introIn: .3, introOut: 6.2, pin: 6.0,
  inspect: 8.6,                // graph summary → all boxes pulse
  profiles: 13.4,              // object profiles → class labels flash
  person: 15.2,                // person profile → skeleton label
  shortlist: 18.2,             // VLM asks for candidate profiles
  geo: 22.3,                   // the geometry of one object
  map: 25.0,                   // VLM maps options to IDs, asks for distances
  meas: [27.6, 28.5, 29.4, 30.3],
  more: 32.0, answer: 33.4, end: 42.5,
};
const MSGS = [
  { t: 6.6, who: 'vlm', text: 'First, what does the scene graph contain?', calls: [[7.8, 'inspect_graph()', 1]] },
  { t: T.inspect, who: 'hsg', rows: [[T.inspect, 'graph', '43 objects · 1 person · 22 joints'], [T.inspect + .5, 'time', 'timeline in seconds, body joints per frame']] },
  { t: 10.6, who: 'vlm', text: 'I need to know what the objects and the person look like.',
    calls: [[11.9, 'list_object_visual_profiles()', 1], [12.3, 'list_person_visual_profiles()', 1]] },
  { t: T.profiles, who: 'hsg', rows: [[T.profiles, '43', 'object profiles: id, class, description'], [T.profiles + .5, '#1', 'refrigerator'], [T.profiles + .9, '#11', 'multi-seat sofa'],
    [T.profiles + 1.3, '#37', 'framed graphic print'], [T.person, 'person 0', 'black outfit with red trim', 'p']] },
  { t: T.shortlist, who: 'vlm', text: 'Shortlist the objects that could match the five options.',
    calls: [[19.3, 'object_visual_profile(#15, #16, #10, #37, #14)', 5]] },
  { t: 20.3, who: 'hsg', rows: CANDS.map(c => [c.t, '#' + c.id, c.short])
    .concat([[T.geo, '#37', () => GEO]]) },
  { t: T.map, who: 'vlm', text: 'A ↔ #15, C ↔ #37, D ↔ #14, E ↔ #10; B is unclear. Now measure each one to the person at 10 s.',
    calls: [[26.6, 'person_object_at_time(person 0, #15 | #10 | #37 | #14, t = 10 s)', 4]] },
  { t: T.meas[0] - .1, who: 'hsg', rows: CANDS.map((c, i) => [T.meas[i], '#' + c.id, c.rel ? `<span class="tag">${c.rel}</span>` : '', null, c.d.toFixed(2) + ' m', c.id === ANSWER_ID]) },
  { t: T.more, who: 'note', text: '… 8 more calls to rule out option B' , extra: 8 },
  { t: T.answer, who: 'ans', text: '<b>Answer C</b> · the framed artwork (#37) is 0.52 m from the person’s left wrist, closer than every other matched candidate.',
    html: true, ok: T.answer + 2.2 },
];

/* ================================================================ renderer */
const canvas = $('c'), stage = $('stage'), labelsEl = $('labels');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 200);
camera.up.set(0, 0, 1);
scene.add(new THREE.HemisphereLight(0xffffff, 0xC9D6E0, 2.3));
const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(3, -4, 8); scene.add(sun);

const veil = document.createElement('div');
Object.assign(veil.style, { position: 'absolute', inset: 0, background: '#F3F7FA', pointerEvents: 'none', zIndex: 8, opacity: 1 });
stage.appendChild(veil);

let W = 1, H = 1, portrait = false;
function resize() {
  W = stage.clientWidth; H = stage.clientHeight; portrait = W <= H;
  renderer.setSize(W, H, false);
  camera.aspect = W / Math.max(1, H);
  // keep the scene centred in the space the chat panel leaves free
  const chat = $('chat').getBoundingClientRect();
  if (portrait) camera.setViewOffset(W, H, 0, (chat.height + 10) / 2 - 10, W, H);
  else camera.setViewOffset(W, H, -(chat.width + 18) / 2, 0, W, H);
  camera.updateProjectionMatrix();
  stage.style.setProperty('--cx', portrait ? '50%' : ((chat.right + W) / 2) + 'px');
  labels.forEach(l => l.size = null);
}
new ResizeObserver(resize).observe(stage);

/* ================================================================ geometry */
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
const FACES = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
const UP = new THREE.Vector3(0, 1, 0);
const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 10, 1);
function placeCyl(m, A, B, r) {
  const d = B.clone().sub(A), len = Math.max(1e-4, d.length());
  m.position.copy(A).addScaledVector(d, .5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  m.scale.set(r, len, r);
}
function cyl(a, b, r, mat) { const m = new THREE.Mesh(unitCyl, mat); placeCyl(m, vec(a), vec(b), r); return m; }

function boxParts(corners) {
  const pos = [];
  EDGES.forEach(([a, b]) => pos.push(...corners[a], ...corners[b]));
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const edgeMat = new THREE.LineBasicMaterial({ color: P.blueLight, transparent: true, opacity: .3, depthWrite: false });
  const edges = new THREE.LineSegments(lg, edgeMat);
  const tri = [];
  FACES.forEach(([a, b, c, d]) => tri.push(...corners[a], ...corners[b], ...corners[c], ...corners[a], ...corners[c], ...corners[d]));
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
  const fillMat = new THREE.MeshBasicMaterial({ color: P.pastel, transparent: true, opacity: .05, side: THREE.DoubleSide, depthWrite: false });
  const fill = new THREE.Mesh(fg, fillMat);
  return { edges, edgeMat, fill, fillMat };
}
// closest point on an oriented box (given by its 8 corners) to p
function closestOnBox(corners, p) {
  const o = vec(corners[0]), q = o.clone();
  for (const k of [1, 3, 4]) {
    const a = vec(corners[k]).sub(o), L = a.length(); a.divideScalar(L);
    q.addScaledVector(a, Math.max(0, Math.min(L, p.clone().sub(o).dot(a))));
  }
  return q;
}
function boxDims(c) { return [1, 3, 4].map(k => vec(c[k]).distanceTo(vec(c[0]))); }

/* ================================================================ labels */
let labels = [];
function addLabel(pos, html, cls, op) {
  const el = document.createElement('div'); el.className = 'lbl3d ' + cls;
  labelsEl.appendChild(el);
  const l = { el, pos, html, cls, op, last: null, size: null };
  labels.push(l); return l;
}
const pv = new THREE.Vector3();
const PRIO = { meas: 0, ans: 0, joint: 1, geo: 1, cand: 2, hum: 3, obj: 4 };
function placeLabels(t) {
  const placed = [];
  const order = labels.slice().sort((a, b) => (PRIO[a.cls.split(' ')[0]] ?? 9) - (PRIO[b.cls.split(' ')[0]] ?? 9));
  for (const l of order) {
    const o = l.op(t);
    const html = typeof l.html === 'function' ? l.html(t) : l.html;
    if (html !== l.last) { l.el.innerHTML = html; l.last = html; l.size = null; }
    const pos = typeof l.pos === 'function' ? l.pos(t) : l.pos;
    pv.copy(pos).project(camera);
    const vis = o > .01 && pv.z < 1 && Math.abs(pv.x) < 1.15 && Math.abs(pv.y) < 1.15;
    l.el.style.display = vis ? '' : 'none';
    if (!vis) continue;
    if (!l.size) l.size = [l.el.offsetWidth, l.el.offsetHeight];
    const [lw, lh] = l.size;
    const x = Math.max(6, Math.min(W - lw - 6, (pv.x * .5 + .5) * W - lw / 2));
    let y = (-pv.y * .5 + .5) * H - lh * 1.25;
    for (let k = 0; k < 6; k++) {
      const hit = placed.find(r => x < r[0] + r[2] + 3 && x + lw + 3 > r[0] && y < r[1] + r[3] + 3 && y + lh + 3 > r[1]);
      if (!hit) break;
      y = hit[1] + hit[3] + 3;
    }
    if (o > .3) placed.push([x, y, lw, lh]);
    l.el.style.opacity = o.toFixed(3);
    l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(.92 + .08 * o).toFixed(3)})`;
  }
}

/* ================================================================ build */
const objs = new Map();     // id → { o, parts, tubes, tubeMat, idx }
const dist = [];            // per candidate: { A (joint), B (box point), tube, mat, dot }
let skel, skelMat, jointMeshes = [], ringMat, cornerDots, cornerMat;
const center = new THREE.Vector3(), focus = new THREE.Vector3(), sceneC = new THREE.Vector3(), personC = new THREE.Vector3();
let radius = 6, sceneR = 10;

function build(it) {
  const frame = it.frames[0], sk = frame.skeletons.find(s => !s.virtual) || frame.skeletons[0];
  const J = sk.joints.map(vec);
  const cand = new Set(CANDS.map(c => c.id));
  const world = new THREE.Group(); scene.add(world);
  const bounds = new THREE.Box3();

  it.objects.forEach((o, idx) => {
    const parts = boxParts(o.corners);
    world.add(parts.fill, parts.edges);
    const rec = { o, parts, idx };
    if (cand.has(o.id)) {
      rec.tubeMat = new THREE.MeshBasicMaterial({ color: P.blueMid, transparent: true, opacity: 0, depthWrite: false });
      rec.tubes = new THREE.Group();
      EDGES.forEach(([a, b]) => rec.tubes.add(cyl(o.corners[a], o.corners[b], .011, rec.tubeMat)));
      world.add(rec.tubes);
    }
    objs.set(o.id, rec);
    o.corners.forEach(c => bounds.expandByPoint(vec(c)));
  });

  // person
  skelMat = new THREE.MeshStandardMaterial({ color: P.mag, roughness: .5, transparent: true, opacity: .45 });
  skel = new THREE.Group();
  it.bones.forEach(([a, b]) => skel.add(cyl(sk.joints[a], sk.joints[b], .022, skelMat)));
  const jg = new THREE.SphereGeometry(.032, 14, 10);
  J.forEach((j, i) => { const s = new THREE.Mesh(jg, skelMat); s.position.copy(j); if (i === 15) s.scale.setScalar(2.6); skel.add(s); jointMeshes.push(s); });
  world.add(skel);
  ringMat = new THREE.MeshBasicMaterial({ color: P.white, transparent: true, opacity: 0, depthTest: false });

  // distances: nearest joint ↔ nearest point on the box (the same geometry the tool measures)
  CANDS.forEach((c, i) => {
    const corners = objs.get(c.id).o.corners;
    let best = { d: 1e9 };
    J.forEach((j, k) => { const q = closestOnBox(corners, j), d = q.distanceTo(j); if (d < best.d) best = { d, k, q, j }; });
    const mat = new THREE.MeshBasicMaterial({ color: P.blueDark, transparent: true, opacity: 0, depthTest: false });
    const tube = new THREE.Mesh(unitCyl, mat); tube.renderOrder = 10; tube.visible = false; world.add(tube);
    const dotMat = new THREE.MeshBasicMaterial({ color: P.blueDark, transparent: true, opacity: 0, depthTest: false });
    const dA = new THREE.Mesh(new THREE.SphereGeometry(.03, 14, 10), dotMat); dA.position.copy(best.j); dA.renderOrder = 11;
    const dB = new THREE.Mesh(new THREE.SphereGeometry(.03, 14, 10), dotMat); dB.position.copy(best.q); dB.renderOrder = 11;
    const ring = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 12), ringMat); ring.position.copy(best.j); ring.renderOrder = 9;
    world.add(dA, dB, ring);
    dist.push({ ...c, A: best.j, B: best.q, joint: best.k, tube, mat, dotMat, ring, geomD: best.d, i });
  });

  // the eight corners of one box: how an object is stored
  const ans = objs.get(ANSWER_ID).o;
  cornerMat = new THREE.MeshBasicMaterial({ color: P.blueDark, transparent: true, opacity: 0, depthTest: false });
  cornerDots = new THREE.Group();
  ans.corners.forEach(c => { const s = new THREE.Mesh(new THREE.SphereGeometry(.015, 12, 8), cornerMat); s.position.copy(vec(c)); s.renderOrder = 12; cornerDots.add(s); });
  world.add(cornerDots);

  // floor grid
  const size = Math.ceil(Math.max(bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y) + 3);
  const grid = new THREE.GridHelper(size, size * 2, 0xC3D1DC, 0xE2E9EF);
  grid.rotation.x = Math.PI / 2;
  const bc = bounds.getCenter(new THREE.Vector3());
  grid.position.set(bc.x, bc.y, Math.min(0, bounds.min.z) - .002);
  grid.material.transparent = true; grid.material.opacity = .8; grid.material.depthWrite = false;
  scene.add(grid);

  // camera: orbit around the person and the candidates
  const fb = new THREE.Box3(); J.forEach(j => fb.expandByPoint(j));
  CANDS.forEach(c => fb.expandByPoint(vec(objs.get(c.id).o.center)));
  fb.getCenter(center).lerp(J[0], .45);
  const s = fb.getSize(new THREE.Vector3());
  radius = Math.max(s.x, s.y, s.z * 1.4, 3) * 1.12;
  const d37 = dist.find(d => d.id === ANSWER_ID);
  focus.copy(d37.A).add(d37.B).multiplyScalar(.5);
  // whole room, and the person alone
  bounds.getCenter(sceneC); sceneC.z = Math.min(sceneC.z, 1.0);
  const ss = bounds.getSize(new THREE.Vector3());
  sceneR = Math.max(ss.x, ss.y, 4) * 1.4;
  const pb = new THREE.Box3(); J.forEach(j => pb.expandByPoint(j)); pb.getCenter(personC);

  /* ---------- labels */
  const top = (o) => new THREE.Vector3(o.center[0], o.center[1], Math.max(...o.corners.map(c => c[2])) + .04);
  // a sample of object profiles flashes while the list comes back
  const sample = it.objects.filter(o => o.cls && !cand.has(o.id) && o.cls !== 'Anything')
    .map(o => ({ o, v: boxDims(o.corners).reduce((a, b) => a * b, 1) })).sort((a, b) => b.v - a.v).slice(0, 9).map(x => x.o);
  sample.forEach((o, i) => addLabel(top(o), `<span class="id">#${o.id}</span>${esc(o.cls.toLowerCase())}`, 'obj',
    t => win(t, T.profiles + .3 + i * .28, T.shortlist + .2)));
  CANDS.forEach(c => {
    const o = objs.get(c.id).o, isAns = c.id === ANSWER_ID;
    const text = (t) => `${t >= T.map + .6 ? `<b>${c.letter}</b> · ` : ''}<span class="id">#${c.id}</span>${esc(c.short)}`;
    addLabel(top(o), text, 'cand', t => ramp(t, c.t, .4) * (1 - (isAns ? 1 : .55) * ramp(t, T.answer, .6)) * fadeAll(t));
    if (isAns) addLabel(top(o), t => `<b>${c.letter}</b> · <span class="id">#${c.id}</span>${esc(c.short)}`, 'ans', t => ramp(t, T.answer, .6) * fadeAll(t));
  });
  const head = J[15];
  addLabel(new THREE.Vector3(head.x, head.y, head.z + .2), '<span class="id">person 0</span>black outfit, red trim', 'hum',
    t => (.0 + ramp(t, T.person, .5)) * fadeAll(t));
  GEO = `box ${boxDims(ans.corners).map(x => x.toFixed(2)).join(' × ')} m · 8 corners`;
  addLabel(top(ans).clone().add(new THREE.Vector3(0, 0, .12)), `8 corners · ${boxDims(ans.corners).map(x => x.toFixed(2)).join(' × ')} m`, 'geo',
    t => win(t, T.geo, T.map + .8));
  dist.forEach((d, i) => {
    const mid = d.A.clone().add(d.B).multiplyScalar(.5);
    addLabel(mid, `${d.d.toFixed(2)} m`, d.id === ANSWER_ID ? 'meas' : 'meas', t => ramp(t, T.meas[i] + .45, .3) * (d.id === ANSWER_ID ? 1 : 1 - .6 * ramp(t, T.answer, .6)) * fadeAll(t))
      .el.classList.toggle('win', false);
  });
  const d37l = labels[labels.length - CANDS.length + CANDS.findIndex(c => c.id === ANSWER_ID)];
  d37l.html = (t) => { d37l.el.classList.toggle('win', t >= T.answer); return '0.52 m'; };
  addLabel(d37.A.clone().add(new THREE.Vector3(0, 0, -.12)), JOINTS[d37.joint], 'joint', t => ramp(t, T.answer + .5, .5) * fadeAll(t));
}
let GEO = '';
const fadeAll = (t) => 1 - ramp(t, T.end - 1.4, 1);

/* ================================================================ per-frame state */
function update3D(t) {
  const listed = ramp(t, T.inspect, .3);
  const shortlisted = ramp(t, T.shortlist + 1.5, 1);
  const answered = ramp(t, T.answer, .8);
  objs.forEach(r => {
    const s = ramp(t, T.inspect + r.idx * .045, .35);                  // staggered draw-in
    const pulse = win(t, T.inspect + r.idx * .045, T.inspect + 1.4 + r.idx * .045, .35);
    const cand = r.tubes ? ramp(t, CANDS.find(c => c.id === r.o.id).t, .45) : 0;
    const isAns = r.o.id === ANSWER_ID;
    let eo = .18 + .5 * s + .3 * pulse;                                   // edge opacity
    eo *= 1 - .55 * shortlisted * (1 - cand);
    r.parts.edgeMat.opacity = eo * fadeAll(t);
    r.parts.edgeMat.color.setHex(pulse > .3 ? P.blue : P.blueLight);
    let fo = .03 + .06 * s + .14 * pulse;
    if (r.tubes) {
      fo = fo * (1 - cand) + cand * (isAns ? .3 + .35 * answered : .14 * (1 - .6 * answered));
      r.tubeMat.opacity = cand * (isAns ? 1 : 1 - .55 * answered) * fadeAll(t);
      r.tubeMat.color.setHex(isAns && answered > .5 ? P.blue : P.blueMid);
      const k = isAns ? 1 + .9 * answered : 1;
      r.tubes.children.forEach(m => { m.scale.x = m.scale.z = .011 * k; });
      r.parts.fillMat.color.setHex(cand > .2 ? P.blue : P.pastel);
    } else fo *= 1 - .6 * shortlisted;
    r.parts.fillMat.opacity = fo * fadeAll(t);
  });
  skelMat.opacity = (.35 + .65 * ramp(t, T.inspect + .4, .8)) * fadeAll(t);
  skelMat.emissive = skelMat.emissive || new THREE.Color();
  skelMat.emissive.setHex(P.magMid).multiplyScalar(.35 * win(t, T.person, T.person + 1.6, .4));
  dist.forEach((d, i) => {
    const p = ramp(t, T.meas[i], .55);
    d.tube.visible = p > .001;
    if (d.tube.visible) {
      const isAns = d.id === ANSWER_ID;
      placeCyl(d.tube, d.A, d.A.clone().lerp(d.B, p), isAns ? .009 + .008 * answered : .009);
      d.mat.color.setHex(isAns && answered > .5 ? P.blue : P.blueDark);
      d.mat.opacity = (isAns ? 1 : 1 - .65 * answered) * fadeAll(t);
    }
    d.dotMat.opacity = ramp(t, T.meas[i], .2) * (d.id === ANSWER_ID ? 1 : 1 - .65 * answered) * fadeAll(t);
    d.dotMat.color.copy(d.mat.color);
  });
  ringMat.opacity = .6 * ramp(t, T.meas[0], .4) * fadeAll(t);
  cornerMat.opacity = Math.max(win(t, T.geo, T.map + .8), .9 * answered) * fadeAll(t);
  const cp = .8 + .25 * Math.sin(t * 5);
  cornerDots.children.forEach(m => m.scale.setScalar(win(t, T.geo, T.map + .8) > .05 ? cp : 1));
}

const camTarget = new THREE.Vector3();
const AZ0 = parseFloat(new URLSearchParams(location.search).get('az') || '-0.05');
// shots: the whole room → the person → the person and the candidates → the measured detail
const SHOTS = {
  wide: () => ({ c: sceneC, R: sceneR, el: .85 }),
  person: () => ({ c: personC, R: 3.8, el: .38 }),
  mid: () => ({ c: center, R: radius, el: .6 }),
  detail: () => ({ c: focus, R: radius * .58, el: .5 }),
};
const CUTS = [[0, 'wide'], [14.6, 'wide'], [16.6, 'person'], [18.6, 'person'], [21.0, 'mid'], [33.6, 'mid'], [37.0, 'detail']];
const tmpC = new THREE.Vector3();
function shotAt(t) {
  let i = CUTS.length - 1;
  for (let k = 0; k < CUTS.length - 1; k++) if (t < CUTS[k + 1][0]) { i = k; break; }
  const a = SHOTS[CUTS[i][1]](), nx = CUTS[i + 1];
  if (!nx) return a;
  const b = SHOTS[nx[1]](), k = ease((t - CUTS[i][0]) / (nx[0] - CUTS[i][0]));
  return { c: tmpC.copy(a.c).lerp(b.c, k), R: a.R * Math.pow(b.R / a.R, k), el: a.el + (b.el - a.el) * k };
}
function updateCamera(t, clock) {
  const sh = shotAt(t);
  const az = AZ0 + (t - 31) * (2 * Math.PI / 110);                     // a slow half turn per loop
  const el = sh.el;
  const R = sh.R * (portrait ? 1.05 / Math.min(1, camera.aspect * 1.35) : 1);
  camTarget.copy(sh.c);
  camera.position.set(camTarget.x + R * Math.cos(el) * Math.cos(az), camTarget.y + R * Math.cos(el) * Math.sin(az), camTarget.z + R * Math.sin(el));
  camera.lookAt(camTarget);
}

/* ================================================================ chat */
const msgsEl = $('msgs');
let built = [];       // per message: { el, textEl, calls: [], rows: [] }
let lastT = -1;
function resetChat() { msgsEl.innerHTML = ''; built = []; }
function updateChat(t) {
  if (t < lastT) resetChat();
  lastT = t;
  let calls = 0;
  MSGS.forEach((m, i) => {
    (m.calls || []).forEach(([ct, , n]) => { if (t >= ct) calls += n; });
    if (m.extra && t >= m.t) calls += m.extra;
    if (t < m.t) return;
    let b = built[i];
    if (!b) {
      const el = document.createElement('div'); el.className = 'm ' + m.who;
      const who = { vlm: 'VLM agent', hsg: 'Human-Scene Graph', ans: 'VLM agent · final answer', note: '' }[m.who];
      if (who) el.innerHTML = `<span class="who">${who}</span>`;
      const textEl = document.createElement('span'); el.appendChild(textEl);
      msgsEl.appendChild(el);
      b = built[i] = { el, textEl, calls: [], rows: [], ok: null };
    }
    if (m.text) {
      if (m.html || m.who === 'note') { if (!b.textEl.innerHTML) b.textEl.innerHTML = m.text; }
      else {
        const n = Math.min(m.text.length, Math.floor((t - m.t) * 48));
        b.textEl.textContent = m.text.slice(0, n);
        b.textEl.classList.toggle('caret', n < m.text.length);
      }
    }
    (m.calls || []).forEach(([ct, s], k) => {
      if (t >= ct && !b.calls[k]) { const c = document.createElement('code'); c.className = 'call'; c.textContent = s; b.el.appendChild(c); b.calls[k] = c; }
    });
    (m.rows || []).forEach(([rt, id, txt, kind, val, isWin], k) => {
      if (t >= rt && !b.rows[k]) {
        const r = document.createElement('div'); r.className = 'row';
        r.innerHTML = `<span class="id${kind === 'p' ? ' p' : ''}">${esc(id)}</span><span class="t">${typeof txt === 'function' ? txt() : txt}</span>${val ? `<span class="v${isWin ? ' win-pending' : ''}">${val}</span>` : ''}`;
        b.el.appendChild(r); b.rows[k] = r;
      }
      const v = b.rows[k] && b.rows[k].querySelector('.win-pending');
      if (v) v.classList.toggle('win', t >= T.answer);
    });
    if (m.ok && t >= m.ok && !b.ok) { b.ok = document.createElement('div'); b.ok.innerHTML = '<span class="ok">✓ matches the ground truth</span>'; b.el.appendChild(b.ok); }
  });
  $('calls').textContent = `${calls} tool call${calls === 1 ? '' : 's'}`;
  $('prog').style.width = (100 * t / T.end).toFixed(2) + '%';
  $('chat').style.opacity = (fadeAll(t) * (1 - .0)).toFixed(3);
}

/* ================================================================ intro */
function setupCards() {
  $('qtext').innerHTML = QUESTION;
  $('qopts').innerHTML = OPTIONS.map(([l, s]) => `<li><b>${l}</b><span>${esc(s)}</span></li>`).join('');
  $('pinned').innerHTML = `<span class="k">Question · t = 10 s</span>${QUESTION.replace(/<[^>]+>/g, '')}<div class="opts">${OPTIONS.map(([l, , s]) => `<span data-l="${l}">${l} · ${s}</span>`).join('')}</div>`;
}
function updateCards(t) {
  const io = win(t, T.introIn, T.introOut, .6);
  const intro = $('intro'); intro.style.opacity = io.toFixed(3);
  intro.style.transform = `translate(-50%, -50%) translateY(${(-12 * ramp(t, T.introOut, .6)).toFixed(1)}px)`;
  intro.querySelectorAll('li').forEach((li, i) => li.classList.toggle('on', t >= 1.6 + i * .45));
  $('pinned').classList.toggle('on', t >= T.pin);
  $('pinned').querySelectorAll('.opts span').forEach(s => s.classList.toggle('ok', t >= T.answer && s.dataset.l === CORRECT));
  veil.style.opacity = Math.max(1 - ramp(t, 0, .9), ramp(t, T.end - .7, .7)).toFixed(3);
}

/* ================================================================ loop */
const params = new URLSearchParams(location.search);
let offset = parseFloat(params.get('t') || '0') || 0;
let paused = params.has('hold');
let base = performance.now(), pausedAt = 0;
function now() { return paused ? pausedAt : offset + (performance.now() - base) / 1000; }
function setPaused(p) {
  if (p === paused) return;
  if (p) pausedAt = now(); else { offset = pausedAt; base = performance.now(); }
  paused = p; stage.classList.toggle('paused', p && !params.has('hold'));
}
function seek(dt) { const c = now() + dt; offset = c; base = performance.now(); pausedAt = c; lastT = 1e9; }
canvas.addEventListener('click', () => setPaused(!paused));
addEventListener('keydown', e => {
  if (e.code === 'Space') { e.preventDefault(); setPaused(!paused); }
  if (e.code === 'ArrowRight') seek(2);
  if (e.code === 'ArrowLeft') seek(-2);
});
if (paused) pausedAt = offset;
// for frame-exact video export: hold the clock at a given time
window.__setTime = (t) => { paused = true; pausedAt = t; };

function frame() {
  const clock = Math.max(0, now());
  const t = clock % T.end;
  updateCards(t); updateChat(t); update3D(t); updateCamera(t, clock);
  renderer.render(scene, camera);
  placeLabels(t);
  requestAnimationFrame(frame);
}

fetch('../assets/data/scenes.json').then(r => r.json()).then(data => {
  const it = data.items.find(x => x.seq === SEQ) || data.items[2];
  setupCards(); build(it); resize();
  document.body.dataset.ready = '1';
  requestAnimationFrame(frame);
});
