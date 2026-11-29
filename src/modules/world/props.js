// Set dressing: trees (London planes on Barrack St, eucalypts in Kings Park and the foreshores, WA peppermints at EQ),
// street lights, benches, bollards, moored boats, black swans, Fifteen The Esplanade hoarding, the Landing carousel.
import {
  Group, InstancedMesh, Matrix4, Quaternion, Vector3, Euler, MeshStandardMaterial, DoubleSide, CanvasTexture, SRGBColorSpace,
  Color, BufferGeometry, Float32BufferAttribute, Mesh, Points, BoxGeometry, ConeGeometry, PlaneGeometry, ShaderMaterial, AdditiveBlending, DataTexture, RedFormat, UnsignedByteType, LinearFilter, Vector4,
} from 'three';
import { patchUniforms, patch, sharedUniform } from '../../cookbook/engine/patch.js';
import { lampReceive } from './lampmap.js';
import { createAttractions } from './eqattractions.js';
import { scatter, treeGeo, leafTexture, foliagePatch, poissonDisk, bushGeo } from '../../cookbook/geo/scatter.js';
import { Kit, tube, lathe, roundedBox, mergeGeos, normalizeGeo } from '../../cookbook/geo/kit.js';
import { rngFrom } from '../../cookbook/geo/noise.js';
import { PLAYER } from '../../contracts.js';
const PLAYER_SPAWN = PLAYER.spawn;
import { heightAt, isLand, ROADS, PLACES, PROMENADE_Y, distPoly, ISLAND, SHORE_N, SHORE_S, nearRoad, alongShore, mendsW, pointInPoly } from '../../map.js';

// ---------------------------------------------------------------- palm
function frondTexture() {
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  g.translate(s / 2, s); const rnd = rngFrom(9);
  for (let i = 0; i < 58; i++) { // pinnate leaflets fanning off a central rib
    const t = i / 58, y = -t * s * 0.95, L = s * 0.48 * Math.sin(Math.PI * (0.15 + 0.85 * t)) * (0.85 + 0.3 * rnd());
    for (const sd of [-1, 1]) {
      g.save(); g.translate(0, y); g.rotate(sd * (0.9 + 0.3 * t) + (rnd() - 0.5) * 0.15);
      const lv = 0.7 + 0.5 * rnd(), dry = rnd() < 0.12; g.fillStyle = dry ? `rgb(${(150 * lv) | 0},${(128 * lv) | 0},${(80 * lv) | 0})` : `rgb(${(72 * lv) | 0},${(90 * lv) | 0},${(54 * lv) | 0})`;
      g.beginPath(); g.moveTo(0, -1); g.quadraticCurveTo(L * 0.5, -8, L, -2); g.quadraticCurveTo(L * 0.5, 5, 0, 3); g.fill(); g.restore();
    }
  }
  g.strokeStyle = 'rgb(90,90,50)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -s * 0.95); g.stroke();
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}
function palmGeo(seed, H = 14, lo = false) {
  const rnd = rngFrom(seed);
  const lean = [(rnd() - 0.5) * 1.2, (rnd() - 0.5) * 1.2];
  const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([lean[0] * t * t, t * (H + 0.6) - 0.6, lean[1] * t * t]); }   // sunk 0.6 m: no floating base on uneven ground
  const trunk = tube(pts, (t) => 0.26 * (1 - 0.25 * t) + 0.08 * Math.max(0, 1 - t * 14) + 0.004 * Math.sin(t * 90), { radial: lo ? 6 : 16, curve: true, samples: lo ? 16 : 40 });
  const top = pts[12];
  const cards = { p: [], n: [], u: [], i: [], c: [] };
  const card = (a, droop, L, W, y0, col, lift = 1.1) => {
    const base = cards.p.length / 3, dir = [Math.cos(a), Math.sin(a)], segs = 4;
    for (let sgi = 0; sgi <= segs; sgi++) {
      const t = sgi / segs, r = t * L, y = y0 + Math.sin(t * 1.6) * lift - droop * t * t * 2.8;
      const cx = top[0] + dir[0] * r, cz = top[2] + dir[1] * r, cy = top[1] + y;
      const sx = -dir[1] * W * 0.5 * (1 - 0.6 * t), sz = dir[0] * W * 0.5 * (1 - 0.6 * t);
      cards.p.push(cx - sx, cy, cz - sz, cx + sx, cy, cz + sz); { const nx = cx - top[0], ny = cy - top[1] + 1.2, nz = cz - top[2], nl = Math.hypot(nx, ny, nz) || 1; cards.n.push(nx / nl, ny / nl, nz / nl, nx / nl, ny / nl, nz / nl); }   // crown-sphere normals: fronds shade as one round head
      cards.u.push(0, t, 1, t);
      cards.c.push(...col, ...col);
      if (sgi > 0) { const b = base + (sgi - 1) * 2; cards.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
  };
  const n = lo ? 14 : 28;
  for (let k = 0; k < n; k++) card((k / n) * Math.PI * 2 + rnd() * 0.3, 0.2 + rnd() * 0.9, 4.8 + rnd() * 1.4, 2.3, 0, [1, 1, 1]);
  // dead fronds hanging against the trunk (Washingtonia petticoat remnants), straw-brown
  if (!lo) for (let k = 0; k < 14; k++) card((k / 14) * Math.PI * 2 + rnd() * 0.5, 0.7 + rnd() * 0.3, 1.5, 1.7, -0.35, [0.95, 0.62, 0.34], 0.1);   // compact skirt of dead fronds under the crown
  const fg = new BufferGeometry();
  fg.setAttribute('position', new Float32BufferAttribute(cards.p, 3)); fg.setAttribute('normal', new Float32BufferAttribute(cards.n, 3));
  fg.setAttribute('uv', new Float32BufferAttribute(cards.u, 2)); fg.setAttribute('color', new Float32BufferAttribute(cards.c, 3)); fg.setIndex(cards.i); normalizeGeo(fg);
  // trimmed "boot" under the crown, ragged
  const skirt = tube([[top[0], top[1] - 1.3, top[2]], [top[0], top[1] - 0.1, top[2]]], (t) => 0.36 + 0.20 * t + 0.06 * Math.sin(t * 37 + seed), { radial: lo ? 6 : 12 });
  return { trunk: mergeGeos([trunk, skirt]), fronds: fg };
}

// ---------------------------------------------------------------- street furniture (Kit, instanced by matrix list)
function lampGeo() { // Perth CBD-style tapered pole with a slim LED head
  const k = new Kit();
  k.cyl(0.11, 7.8, 'steel', { at: [0, 3.9, 0], seg: 8 });
  k.box(0.9, 0.12, 0.3, 'steel', { at: [0.4, 7.8, 0], r: 0.03 });
  k.box(0.6, 0.04, 0.22, 'lamp', { at: [0.55, 7.72, 0], r: 0.01 });
  return k;
}
function benchGeo() {
  const k = new Kit();
  k.box(1.9, 0.08, 0.5, 'timber', { at: [0, 0.45, 0], r: 0.01 });
  k.box(1.9, 0.4, 0.06, 'timber', { at: [0, 0.75, -0.22], r: 0.01 });
  for (const x of [-0.8, 0.8]) k.box(0.08, 0.45, 0.5, 'steel', { at: [x, 0.22, 0], r: 0.01 });
  return k;
}
function instanced(G, kit, mats, list, name) {
  const g = new Group(); g.name = name;
  for (const [key, geos] of kit.buckets) {
    const geo = mergeGeos(geos); const im = new InstancedMesh(geo, mats[key] || mats.default, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
    im.castShadow = true; im.receiveShadow = true; g.add(im);
  }
  return g;
}
const _m = new Matrix4(), _q = new Quaternion(), _e = new Euler(), _v = new Vector3(), _s = new Vector3(1, 1, 1);
const M = (x, y, z, ry = 0, s = 1) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, ry, 0)), new Vector3(s, s, s));

// ---------------------------------------------------------------- boats
function boatKit(k, len, color, kind) {
  const w = len * 0.34;
  const hull = lathe([[0, 0], [w * 0.42, 0.15], [w * 0.5, 0.7], [w * 0.5, 1.0], [0, 1.0]], { seg: 16 });
  hull.scale(1, 1, len / w); k.add(hull, 'hull', { color });
  k.box(w * 0.6, 0.9, len * 0.35, 'white', { at: [0, 1.4, -len * 0.05], r: 0.15 });
  k.box(w * 0.55, 0.5, len * 0.2, 'glassDark', { at: [0, 1.75, len * 0.04], r: 0.1 });
  if (kind === 'yacht') { k.cyl(0.08, len * 1.3, 'alu', { at: [0, len * 0.65 + 1, -len * 0.1], seg: 6 }); }
}

export function create(G, { mats, roads, footprints = [], lamps = [] }) {
  const group = new Group(); group.name = 'props';
  const rng = rngFrom(31);
  const hiT = G.quality.tier === 'high' || G.quality.tier === 'ultra', lo = G.quality.tier === 'low';
  const NR = [], nr = (o) => { group.add(o); NR.push(o); return o; };   // groups the river mirror skips (street trees, bush, shrubs, benches, lamp pools): far from the water, costly to redraw
  const colliders = [];
  group.add(createAttractions(G, { mats, colliders, lamps }).group);   // Venetian carousel + BHP water park (eqattractions.js)
  // ----- trees
  const leafTex = leafTexture({ size: 512, seed: 5, kind: 'planeSprig' });
  const euTex = leafTexture({ size: 512, seed: 7, kind: 'gumSprig' });   // lanceolate gum leaves (needles read as pine)
  const leafMat = (tex, tint) => { const m = new MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: DoubleSide, vertexColors: true, roughness: 0.88, envMapIntensity: 0.35, color: new Color(tint) }); foliagePatch(m, { trans: 0.22 }); m.name = 'leaves'; return m; };
  const barkMat = () => {
    const m = new MeshStandardMaterial({ color: 0x6f655a, roughness: 0.9, vertexColors: true }); m.name = 'bark';
    patch(m, 'bark-mottle', (sh) => {   // plane-tree camouflage patches + eucalypt streaks + darker root flare, no textures
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBarkP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBarkP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBarkP;\nfloat bkH(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }\nfloat bkN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bkH(i), bkH(i + vec2(1, 0)), f.x), mix(bkH(i + vec2(0, 1)), bkH(i + vec2(1, 1)), f.x), f.y); }')
        .replace('#include <color_fragment>', `#include <color_fragment>
  { float a = atan(vBarkP.z, vBarkP.x); float n = bkN(vec2(a * 2.2, vBarkP.y * 2.0)) * 0.65 + bkN(vec2(a * 5.0, vBarkP.y * 5.0)) * 0.35;
    vec3 camo = mix(mix(vec3(1.25, 1.2, 1.02), vec3(0.86, 0.85, 0.7), smoothstep(0.41, 0.49, n)), vec3(1.0, 0.97, 0.92), smoothstep(0.58, 0.66, n)) * (0.93 + 0.14 * bkN(vec2(a * 7.0, vBarkP.y * 5.0)));
    float streak = 0.88 + 0.12 * sin(a * 14.0 + bkN(vec2(a, vBarkP.y * 0.6)) * 6.0);
    diffuseColor.rgb *= camo * streak * mix(0.75, 1.0, smoothstep(0.0, 0.6, vBarkP.y)); }`);
    });
    return lampReceive(m);
  };
  const plane = treeGeo({ seed: 3, height: 12, trunkR: 0.3, branches: 10, leafSize: 2.0, density: 1.6 });
  const euc = treeGeo({ seed: 8, height: 16, trunkR: 0.34, branches: 9, leafSize: 2.3, density: 1.1, lean: 1.1, fill: 4, tipCards: 14 });   // open, clumped eucalypt crown with sky gaps
  const euc2 = treeGeo({ seed: 12, height: 11, trunkR: 0.25, branches: 8, leafSize: 1.9, density: 1.3, lean: 0.9, fill: 5, tipCards: 13 });
  const lineTrees = (P, spacing, off, oneSide) => { const pts = []; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L; for (let d = spacing / 2; d < L; d += spacing) for (const s of (oneSide ? [1] : [-1, 1])) pts.push(a[0] + tx * d + tz * off * s, a[1] + tz * d - tx * off * s); } return pts; };
  // London planes on Barrack Street + The Esplanade, Moreton Bay fig-like big trees around One The Esplanade
  const planePts = []; for (const r of ROADS) { if ((r.cls !== 'p' && r.cls !== 's') || r.oneway && r.lanes < 2 || !r.pts.some((p) => p[1] < -150 && p[1] > -900 && p[0] > -450 && p[0] < 650)) continue; planePts.push(...lineTrees(r.pts, 18, r.w / 2 + 2.2, r.oneway)); }
  // Mends St: street trees along both kerbs between the lamps (Connect South added fairy lights to them)
  const fairyTrees = [];
  for (const r of ROADS) if (r.street === 'Mends Street' && r.pts.length > 5) { const t = lineTrees(r.pts, 21, r.w / 2 + 2.2, false); for (let i = 0; i < t.length; i += 2) if (t[i + 1] > 1384 && t[i + 1] < 1508) { planePts.push(t[i], t[i + 1]); fairyTrees.push([t[i], t[i + 1]]); } }
  // the fairy lights the City strung through the Mends St trees (2026): warm LED points wound round the limbs and through
  // the crown, on after dusk, a slow per-bulb twinkle
  if (fairyTrees.length) {
    const fr = rngFrom(77), pos = [], ph = [];
    for (const [x, z] of fairyTrees) { if (nearRoad(x, z)) continue; const y0 = heightAt(x, z);
      for (let i = 0; i < 150; i++) { const a = fr() * 6.283, h = fr(), r = (i < 40 ? 0.35 : 1.2 + 2.6 * Math.sqrt(fr())) * (1 - 0.35 * h);
        pos.push(x + Math.cos(a) * r, y0 + (i < 40 ? 0.6 + 4.2 * h : 4.2 + 3.6 * h), z + Math.sin(a) * r); ph.push(fr() * 6.283); } }
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('phase', new Float32BufferAttribute(ph, 1));
    const fm = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uNight: sharedUniform('uNight', 'float', 0), uT: { value: 0 } },
      vertexShader: 'attribute float phase; uniform float uT; varying float vA; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vA = 0.65 + 0.35 * sin(uT * 1.7 + phase * 3.0); gl_PointSize = clamp(90.0 / -mv.z, 1.5, 6.0); }',
      fragmentShader: 'uniform float uNight; varying float vA; void main() { vec2 d = gl_PointCoord - 0.5; float k = exp(-dot(d, d) * 18.0); gl_FragColor = vec4(vec3(1.0, 0.78, 0.45) * 3.0 * k * vA * uNight, 1.0); }' });
    const pts = new Points(g, fm); pts.name = 'mends-fairy-lights'; pts.frustumCulled = false; group.add(pts);
    G.on?.('update', () => { fm.uniforms.uT.value = G.t || 0; pts.visible = fm.uniforms.uNight.value > 0.05; });
  }
  { const ok = []; for (let i = 0; i < planePts.length; i += 2) if (!nearRoad(planePts[i], planePts[i + 1])) ok.push(planePts[i], planePts[i + 1]); planePts.length = 0; planePts.push(...ok); }   // never in a carriageway
  const inFoot = (x, z) => footprints.some((f) => { const P = f.pts; let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; } return c; });
  const keep = (arr, pad = 0) => { const o = []; for (let i = 0; i < arr.length; i += 2) if (!inFoot(arr[i], arr[i + 1]) && !inFoot(arr[i] + pad, arr[i + 1]) && !inFoot(arr[i] - pad, arr[i + 1]) && !inFoot(arr[i], arr[i + 1] + pad) && !inFoot(arr[i], arr[i + 1] - pad)) o.push(arr[i], arr[i + 1]); return o; };
  const pm = leafMat(leafTex, 0x868c80), pb = barkMat();   // desaturating tint: the leaf texture is lime; GTA greens are dusty
  // avenue variety: jitter along the kerb, skip ~12% of slots, two crown archetypes, wide size range
  const plane2 = treeGeo({ seed: 17, height: 10.5, trunkR: 0.27, branches: 12, leafSize: 1.9, density: 1.9, lean: 0.6 });
  const pk = keep(planePts, 1.2), pA = [], pB = [];
  for (let i = 0; i < pk.length; i += 2) { const r = rng(); if (r < 0.12) continue; const jx = (rng() - 0.5) * 2.4, jz = (rng() - 0.5) * 2.4; if (nearRoad(pk[i] + jx, pk[i + 1] + jz)) { (r < 0.56 ? pA : pB).push(pk[i], pk[i + 1]); continue; } (r < 0.56 ? pA : pB).push(pk[i] + jx, pk[i + 1] + jz); }
  nr((scatter(G, { parts: [{ geo: plane.trunk, material: pb }, { geo: plane.leaves, material: pm }], points: pA, heightAt, scale: [0.75, 1.3], tint: { color: 0xffffff, l: 0.12, h: 0.025 }, fade: [380, 520], cell: 60, seed: 4, sway: { amp: 0.06, freq: 0.9, height: 12 } }).group));
  nr((scatter(G, { parts: [{ geo: plane2.trunk, material: pb }, { geo: plane2.leaves, material: pm }], points: pB, heightAt, scale: [0.8, 1.35], tint: { color: 0xffffff, l: 0.12, h: 0.03 }, fade: [380, 520], cell: 60, seed: 14, sway: { amp: 0.06, freq: 0.8, height: 11 } }).group));
  // tree pits: cast-iron grate frame over dark mulch, with a low shrub ring on some
  { const k = new Kit(); k.box(1.6, 0.04, 1.6, 'mulch', { at: [0, 0.0, 0], r: 0.005 });
    for (const [x, z, w, d] of [[0, 0.75, 1.6, 0.1], [0, -0.75, 1.6, 0.1], [0.75, 0, 0.1, 1.6], [-0.75, 0, 0.1, 1.6]]) k.box(w, 0.05, d, 'grate', { at: [x, 0.015, z], r: 0.005 });
    const pitM = []; for (const arr of [pA, pB]) for (let i = 0; i < arr.length; i += 2) pitM.push(M(arr[i], heightAt(arr[i], arr[i + 1]) + 0.01, arr[i + 1], 0));
    nr(instanced(G, k, { ...mats, mulch: new MeshStandardMaterial({ color: 0x2f2620, roughness: 0.97, vertexColors: true }), grate: new MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.55, metalness: 0.5, vertexColors: true }) }, pitM, 'tree-pits'));
    const shrubRing = bushGeo({ seed: 41, radius: 0.75, height: 0.7, cards: 22, leafSize: 0.45 });
    const ringPts = []; for (const arr of [pA, pB]) for (let i = 0; i < arr.length; i += 2) if (rng() < 0.4) ringPts.push(arr[i], arr[i + 1]);
    nr((scatter(G, { parts: [{ geo: shrubRing, material: leafMat(leafTex, 0x4f6a32) }], points: ringPts, heightAt, scale: [0.8, 1.2], tint: { color: 0xffffff, l: 0.1 }, fade: [140, 200], cell: 60, seed: 44 }).group)); }
  // eucalypts: Kings Park bushland (dense), foreshores, Langley Park, South Perth park
  const eucPts = poissonDisk({ x0: -2000, z0: -950, w: 1350, h: 1700, r: 11, rng, accept: (x, z) => { const h = heightAt(x, z); return h > 7 && isLand(x, z) && Math.hypot(x - PLACES.warMemorial[0], z - PLACES.warMemorial[1]) > 70 && !nearRoad(x, z) && !inFoot(x, z); } });
  const parkPts = poissonDisk({ x0: -900, z0: 520, w: 2900, h: 1300, r: 24, rng, accept: (x, z) => isLand(x, z) && z > 520 && distPoly(x, z, SHORE_S) > 10 && distPoly(x, z, SHORE_S) < 170 && !nearRoad(x, z) && !inFoot(x, z) && !(x > -300 && x < -130 && z > 1250 && z < 1400) });
  const langPts = poissonDisk({ x0: 300, z0: -250, w: 1700, h: 900, r: 26, rng, accept: (x, z) => isLand(x, z) && distPoly(x, z, SHORE_N) < 140 && distPoly(x, z, SHORE_N) > 8 && !nearRoad(x, z) && !inFoot(x, z) });
  const foreshore = poissonDisk({ x0: -1400, z0: -350, w: 1300, h: 1000, r: 34, rng, accept: (x, z) => isLand(x, z) && heightAt(x, z) < 8 && distPoly(x, z, SHORE_N) < 120 && !nearRoad(x, z) && !inFoot(x, z) });
  const em = leafMat(euTex, 0x949a8a), eb = barkMat(); eb.color.set(0xb8ad98);   // grey-green crowns on pale smooth trunks   // eucalypt olive / grey-green (photo-matched)
  group.add(scatter(G, { parts: [{ geo: euc.trunk, material: eb }, { geo: euc.leaves, material: em }], points: [...eucPts, ...parkPts.slice(0, Math.floor(parkPts.length / 4) * 2)], heightAt, scale: [0.7, 1.3], tint: { color: 0xffffff, l: 0.1, h: 0.02 }, fade: hiT ? [900, 1250] : [600, 900], cell: 80, seed: 8, sway: { amp: 0.05, freq: 0.7, height: 16 } }).group);
  const em2 = leafMat(euTex, 0x8e9486), eb2 = barkMat(); eb2.color.set(0xa89c88);
  group.add(scatter(G, { parts: [{ geo: euc2.trunk, material: eb2 }, { geo: euc2.leaves, material: em2 }], points: [...langPts, ...foreshore, ...parkPts.slice(Math.floor(parkPts.length / 4) * 2)], heightAt, scale: [0.65, 1.6], tint: { color: 0xffffff, l: 0.2, h: 0.03 }, fade: [700, 1000], cell: 80, seed: 9, sway: { amp: 0.05, freq: 0.8, height: 11 } }).group);
  // Kings Park bushland as photographed from the city: a closed, lumpy olive canopy over the whole of Mount Eliza
  // and the escarpment, with a dark shrub understorey. Dense low-cost canopy clumps fill between the full trees.
  const kpAccept = (x, z) => heightAt(x, z) > 6 && isLand(x, z) && Math.hypot(x - PLACES.warMemorial[0], z - PLACES.warMemorial[1]) > 55 && !nearRoad(x, z) && !inFoot(x, z);
  const clumpPts = poissonDisk({ x0: -2000, z0: -950, w: 1350, h: 1700, r: G.quality.tier === 'high' || G.quality.tier === 'ultra' ? 7.5 : 9.5, rng, accept: kpAccept });
  const clump = bushGeo({ seed: 21, radius: 4.8, height: 6.2, cards: hiT ? 64 : lo ? 28 : 48, leafSize: hiT ? 2.5 : lo ? 4.0 : 3.3 });   // 15-20 m jarrah / marri / tuart crowns
  clump.translate(0, 5.6, 0);
  const stem = lathe([[0.26, 0], [0.12, 5.4], [0, 6.0]], { seg: 4, crease: 89 });   // ends inside the crown
  const cm = leafMat(euTex, 0x8a8c98), cb = barkMat(); cb.color.set(0x6a6050);   // olive grey-green bush canopy, paler stems
  nr((scatter(G, { parts: [{ geo: stem, material: cb }, { geo: clump, material: cm }], points: clumpPts, heightAt, scale: [0.95, 1.8], scaleY: [0.75, 1.15], tint: { color: 0xffffff, l: 0.14, h: 0.025 }, fade: hiT ? [1100, 1500] : [800, 1150], cell: 90, seed: 19, sway: { amp: 0.03, freq: 0.6, height: 8 } }).group));
  const shrubPts = poissonDisk({ x0: -2000, z0: -950, w: 1350, h: 1700, r: 8.5, rng, accept: kpAccept });
  const shrub = bushGeo({ seed: 23, radius: 2.1, height: 2.6, cards: 36, leafSize: 1.3 });
  const sm = leafMat(euTex, 0x8a8a90);
  nr((scatter(G, { parts: [{ geo: shrub, material: sm }], points: shrubPts, heightAt, scale: [0.7, 1.4], tint: { color: 0xffffff, l: 0.12 }, fade: [300, 420], cell: 70, seed: 29 }).group));
  // South Perth: street trees and garden trees through the suburbs behind Mill Point Road, plus a band of
  // shady trees along the foreshore path of Sir James Mitchell Park
  const spAccept = (x, z) => isLand(x, z) && z > 520 && !nearRoad(x, z) && !inFoot(x, z) && distPoly(x, z, SHORE_S) > 160;
  const spTrees = poissonDisk({ x0: -1000, z0: 520, w: 3100, h: 1780, r: 19, rng, accept: spAccept });
  const cb2 = barkMat(); cb2.color.set(0x6e6458);
  group.add(scatter(G, { parts: [{ geo: stem, material: cb2 }, { geo: clump, material: leafMat(euTex, 0x66744c) }], points: spTrees, heightAt, scale: [0.8, 1.6], scaleY: [0.9, 1.5], tint: { color: 0xffffff, l: 0.14, h: 0.03 }, fade: [900, 1300], cell: 120, seed: 31 }).group);
  // Washingtonia palms: Barrack Square, Riverside Drive median, Mends Street, South Perth Esplanade
  const fm = new MeshStandardMaterial({ map: frondTexture(), alphaTest: 0.4, side: DoubleSide, vertexColors: true, roughness: 0.86, envMapIntensity: 0.3 }); foliagePatch(fm, { trans: 0.05 }); fm.color.set(0x74844e); fm.name = 'fronds';
  const trunkMat = (H) => {
    const tm = new MeshStandardMaterial({ color: 0x8c7c68, roughness: 0.95, vertexColors: true }); tm.name = 'palm-trunk';
    patch(tm, 'palm-rings' + H, (sh) => {   // leaf-scar rings every ~16 cm + vertical fibre (instanced: object-space height)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPalmP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPalmP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPalmP;')
        .replace('#include <color_fragment>', `#include <color_fragment>
  { float jit = sin(vPalmP.y * 1.7) * 0.5 + sin(vPalmP.y * 4.3 + 1.3) * 0.3; float rr = fract(vPalmP.y / 0.16 + 0.35 * jit); float ring = 0.92 + 0.08 * smoothstep(0.0, 0.35, rr);
    float fib = 0.975 + 0.025 * sin(atan(vPalmP.z, vPalmP.x) * 16.0 + vPalmP.y * 2.0);
    fib *= mix(0.8, 1.0, smoothstep(0.0, 1.2, vPalmP.y));
    diffuseColor.rgb *= ring * fib * mix(1.0, 0.6, smoothstep(${(H - 1.6).toFixed(1)}, ${(H - 0.6).toFixed(1)}, vPalmP.y)); }`);
    });
    return lampReceive(tm);
  };
  const PALMS = (lo ? [[5, 14]] : [[5, 14], [9, 11], [13, 17]]).map(([sd, H]) => ({ H, g: palmGeo(sd, H, lo), tm: trunkMat(H) }));
  const palmPts = [], eqPalms = [];
  for (const p of alongShore(SHORE_N, 150, 1100, 14, 14, (x, z) => !nearRoad(x, z) && !inFoot(x, z))) palmPts.push(p[0], p[1]);
  // EQ promenade: a palm every 18 m around the inlet, set back from the lamps and benches
  for (const p of alongShore(SHORE_N, -110, 150, 17, 8, (x, z) => z > -215 && z < 80 && !nearRoad(x, z) && !inFoot(x, z) && isLand(x, z) && Math.hypot(x - PLAYER_SPAWN[0], z - PLAYER_SPAWN[2]) > 9, 8.5)) eqPalms.push(p[0], p[1]);
  for (const [x, z] of [[-232, 1352], [-196, 1360], [-250, 1372], [-170, 1378], [-140, 1362], [-268, 1350]]) if (isLand(x, z)) palmPts.push(x, z);
  for (const p of alongShore(SHORE_S, -640, 600, 46, 16, (x, z) => !nearRoad(x, z) && !inFoot(x, z) && Math.hypot(x - PLACES.numbat[0], z - PLACES.numbat[1]) > 17 && Math.hypot(x - PLACES.lizard[0], z - PLACES.lizard[1]) > 16 && Math.hypot(x - mendsW(15, 4)[0], z - mendsW(15, 4)[1]) > 26)) palmPts.push(p[0], p[1]);
  // the inlet palms frame the hero view: never thinned by the phone tier
  for (const arr of [eqPalms, palmPts]) for (let i = 0; i < arr.length; i += 2) colliders.push({ circle: [arr[i], arr[i + 1], 0.3] });   // palm trunks are solid
  // ----- Barrack Square gardens (OSM landuse=grass east of the Bell Tower) and the Supreme Court Gardens across
  // Riverside Drive (OSM natural=wood): clipped box-hedge borders, flowering beds (roses, kangaroo paw, grevillea),
  // big shade trees (Moreton Bay figs / planes) over the lawns, peppermints along the river paths
  { const LAWNS = [[[254.4, -50.8], [251.6, -44.3], [285.7, -30.4], [287.7, -35.3], [287.6, -36.9], [286.6, -38.3]],
      [[249.1, -38.7], [239.0, -12.9], [244.1, -10.9], [241.4, -4.0], [265.2, 5.3], [278.1, -27.4]],
      [[249.7, 45.0], [258.2, 22.3], [228.5, 10.6], [220.5, 31.5], [226.5, 33.8], [224.0, 40.2], [244.9, 47.7], [247.3, 47.1]]];
    const SCG = [[291.7, -104.4], [294.5, -107.5], [297.5, -119.0], [293.5, -125.2], [289.3, -130.1], [293.5, -135.4], [298.2, -135.4], [317.7, -145.5], [324.4, -153.8], [322.6, -165.5], [330.7, -173.9], [320.2, -188.8], [316.1, -195.8], [310.3, -197.4], [305.7, -204.9], [280.6, -145.0], [259.3, -88.1], [260.4, -81.6], [274.0, -89.9], [273.9, -96.2], [271.2, -100.5], [271.9, -105.6], [275.9, -109.1], [281.5, -109.6], [285.8, -106.4]];
    const RIV = [[284.4, -88.5], [288.2, -87.4], [291.3, -82.7], [295.7, -76.7], [304.8, -71.5], [313.6, -69.4], [318.8, -66.6], [324.8, -61.7], [341.2, -55.9], [347.2, -56.1], [355.2, -56.0], [362.2, -52.9], [369.1, -47.8], [376.5, -40.8], [377.6, -40.0], [371.8, -30.9], [264.3, -74.7], [279.6, -86.6]];
    const hedgePts = [], bedPts = [[], [], []];
    const cen = (P) => { let x = 0, z = 0; for (const p of P) { x += p[0]; z += p[1]; } return [x / P.length, z / P.length]; };
    for (const P of LAWNS) { const [cx, cz] = cen(P);
      for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let d = 0.7; d < L - 0.5; d += 1.25) { const t = d / L, px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t, ix = cx - px, iz = cz - pz, il = Math.hypot(ix, iz) || 1;
          const hx = px + ix / il * 1.4, hz = pz + iz / il * 1.4; if (!nearRoad(hx, hz) && !inFoot(hx, hz)) hedgePts.push(hx, hz);
          if (Math.floor(d / 1.25) % 2 === 0) { const fx = px + ix / il * 2.6, fz = pz + iz / il * 2.6; if (!nearRoad(fx, fz)) bedPts[Math.floor(rng() * 3)].push(fx, fz); } } }
      // a round feature bed in the middle of each lawn
      for (let k2 = 0; k2 < 26; k2++) { const a = (k2 / 26) * Math.PI * 2, r2 = k2 % 2 ? 2.2 : 3.4; bedPts[k2 % 3].push(cx + Math.cos(a) * r2, cz + Math.sin(a) * r2); } }
    const pbG = barkMat(), pmG = leafMat(leafTex, 0x868c80), ebG = barkMat(), emG = leafMat(euTex, 0x8e9486); ebG.color.set(0xa89c88);
    const box = bushGeo({ seed: 51, radius: 0.62, height: 0.78, cards: 18, leafSize: 0.4 });
    nr(scatter(G, { parts: [{ geo: box, material: leafMat(leafTex, 0x4e6a34) }], points: hedgePts, heightAt, scale: [0.95, 1.1], tint: { color: 0xffffff, l: 0.06 }, fade: [200, 280], cell: 80, seed: 52 }).group);
    const bloom = bushGeo({ seed: 53, radius: 0.55, height: 0.62, cards: 16, leafSize: 0.36 });
    [0xe89aae, 0xf2d27a, 0xe6e0ee].forEach((tint, bi) => nr(scatter(G, { parts: [{ geo: bloom, material: leafMat(leafTex, tint) }], points: bedPts[bi], heightAt, scale: [0.55, 0.8], tint: { color: 0xffffff, l: 0.1 }, fade: [180, 250], cell: 80, seed: 54 + bi }).group));
    // shade trees: Supreme Court Gardens (figs / planes, wide-spaced over lawn), the Riverside Drive strip (peppermints)
    const scgPts = poissonDisk({ x0: 255, z0: -210, w: 80, h: 135, r: 15, rng, accept: (x, z) => pointInPoly(x, z, SCG) && !nearRoad(x, z) && !inFoot(x, z) });
    group.add(scatter(G, { parts: [{ geo: plane.trunk, material: pbG }, { geo: plane.leaves, material: pmG }], points: scgPts, heightAt, scale: [1.3, 1.75], tint: { color: 0xffffff, l: 0.1, h: 0.02 }, fade: [700, 1000], cell: 120, seed: 61, sway: { amp: 0.04, freq: 0.7, height: 12 } }).group);
    const rivPts = poissonDisk({ x0: 260, z0: -92, w: 120, h: 64, r: 11, rng, accept: (x, z) => pointInPoly(x, z, RIV) && !nearRoad(x, z) && !inFoot(x, z) });
    const lawnTrees = []; for (const P of LAWNS) { const [cx, cz] = cen(P); for (const [ox, oz] of [[-9, -6], [8, 5], [-4, 9]]) if (pointInPoly(cx + ox, cz + oz, P)) lawnTrees.push(cx + ox, cz + oz); }
    group.add(scatter(G, { parts: [{ geo: euc.trunk, material: ebG }, { geo: euc.leaves, material: emG }], points: [...rivPts, ...lawnTrees], heightAt, scale: [0.75, 1.15], tint: { color: 0xffffff, l: 0.14, h: 0.03 }, fade: [700, 1000], cell: 120, seed: 62, sway: { amp: 0.05, freq: 0.8, height: 12 } }).group);
    // the Bell Tower forecourt north side: a few shade trees on the outer side of the curved cycle path (the tower stays in clear view from Riverside Drive)
    const bt = PLACES.bellTower, ave = [];
    { const P = [[245.6, -43.7], [233.4, -49.0], [224.4, -52.7], [220.6, -53.1], [215.1, -51.0], [211.2, -46.3], [208.0, -38.6], [202, -23]];
      for (let i = 0; i < P.length - 1; i++) { const a = P[i], b2 = P[i + 1], L = Math.hypot(b2[0] - a[0], b2[1] - a[1]);
        for (let d = 4; d < L; d += 15) { const px = a[0] + (b2[0] - a[0]) * d / L, pz = a[1] + (b2[1] - a[1]) * d / L, vx = bt[0] - px, vz = bt[1] - pz, vl = Math.hypot(vx, vz);
          const tx = px - vx / vl * 3.5, tz = pz - vz / vl * 3.5; if (Math.hypot(tx - bt[0], tz - bt[1]) > 22 && !nearRoad(tx, tz) && !inFoot(tx, tz)) ave.push(tx, tz); } } }
    group.add(scatter(G, { parts: [{ geo: plane2.trunk, material: pbG }, { geo: plane2.leaves, material: pmG }], points: ave, heightAt, scale: [0.7, 0.85], tint: { color: 0xffffff, l: 0.1, h: 0.02 }, fade: [700, 1000], cell: 120, seed: 63, sway: { amp: 0.04, freq: 0.7, height: 12 } }).group);
    for (const arr of [scgPts, rivPts, lawnTrees, ave]) for (let i = 0; i < arr.length; i += 2) colliders.push({ circle: [arr[i], arr[i + 1], 0.5] });
  }

  // Perth doesn't do palm-lined promenades: Elizabeth Quay is planted with WA natives (weeping WA peppermints and
  // gums), the Mends Street gateway has big London planes, and the South Perth Esplanade is open lawn with a few
  // peppermints. The palm slots above are re-used for those species.
  const pepper = treeGeo({ seed: 21, height: 9, trunkR: 0.3, branches: 12, leafSize: 1.45, density: 1.25, lean: 1.8, fill: 3, tipCards: 16, droop: 0.55 });   // broad, low, weeping, open (sky through the crown)
  const pepM = leafMat(euTex, 0x6c765c); const pepB = barkMat(); pepB.color.set(0x7a6a58);
  // every third slot around the inlet is a white-trunked gum instead (EQ's native planting mixes peppermints and eucalypts)
  { const gum = []; const pep = []; for (let i = 0; i < eqPalms.length; i += 2) ((i / 2) % 3 === 1 ? gum : pep).push(eqPalms[i], eqPalms[i + 1]); eqPalms.length = 0; eqPalms.push(...pep);
    const gB = barkMat(); gB.color.set(0xd8d2c4); const gL = leafMat(euTex, 0x8a9478);
    group.add(scatter(G, { parts: [{ geo: euc.trunk, material: gB }, { geo: euc.leaves, material: gL }], points: gum, heightAt, scale: [0.75, 1.0], tint: { color: 0xffffff, l: 0.12, h: 0.03 }, fade: lo ? [160, 240] : [500, 700], cell: 400, seed: 71, tiered: false, sway: { amp: 0.05, freq: 0.8, height: 12 } }).group); }
  group.add(scatter(G, { parts: [{ geo: pepper.trunk, material: pepB }, { geo: pepper.leaves, material: pepM }], points: eqPalms, heightAt, scale: [0.95, 1.4], scaleY: [0.9, 1.2], tint: { color: 0xffffff, l: 0.12, h: 0.03 }, fade: lo ? [160, 240] : [500, 700], cell: 400, seed: 7, tiered: false, sway: { amp: 0.07, freq: 0.7, height: 8, flutter: 0.5 } }).group);
  { const mends = [], esp = [], river = [];
    for (let i = 0; i < palmPts.length; i += 2) { const x = palmPts[i], z = palmPts[i + 1]; (z > 1000 ? (Math.hypot(x - mendsW(15, 4)[0], z - mendsW(15, 4)[1]) < 140 ? mends : esp) : river).push(x, z); }
    const pbM = barkMat(), pmM = leafMat(leafTex, 0x868c80), ebR = barkMat(), emR = leafMat(euTex, 0x8e9486), pepB2 = barkMat(), pepM2 = leafMat(euTex, 0x6c765c); ebR.color.set(0xa89c88); pepB2.color.set(0x7a6a58);
    group.add(scatter(G, { parts: [{ geo: plane.trunk, material: pbM }, { geo: plane.leaves, material: pmM }], points: mends, heightAt, scale: [1.1, 1.4], tint: { color: 0xffffff, l: 0.1, h: 0.02 }, fade: [700, 1000], cell: 220, seed: 31, sway: { amp: 0.05, freq: 0.8, height: 12 } }).group);
    group.add(scatter(G, { parts: [{ geo: pepper.trunk, material: pepB2 }, { geo: pepper.leaves, material: pepM2 }], points: esp, heightAt, scale: [0.85, 1.25], tint: { color: 0xffffff, l: 0.12, h: 0.03 }, fade: [700, 1000], cell: 220, seed: 32, sway: { amp: 0.07, freq: 0.7, height: 8, flutter: 0.5 } }).group);
    group.add(scatter(G, { parts: [{ geo: euc2.trunk, material: ebR }, { geo: euc2.leaves, material: emR }], points: river, heightAt, scale: [0.9, 1.4], tint: { color: 0xffffff, l: 0.16, h: 0.03 }, fade: [800, 1100], cell: 220, seed: 33, sway: { amp: 0.05, freq: 0.8, height: 11 } }).group); }

  // ----- street lights along roads + promenades, benches, bollards
  const lampM = [], benchM = [];
  for (const r of ROADS) {
    const mends = r.street === 'Mends Street';   // the shopping strip is lit along both kerbs (it was a dark canyon at night)
    if (r.cls !== 't' && r.cls !== 'p' && !mends) continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
      for (let d = mends ? 6 : 12; d < L; d += mends ? 21 : 46) for (const s of (r.oneway ? [1] : [-1, 1])) {
        const x = a[0] + tx * d + tz * (r.w / 2 + 0.8) * s, z = a[1] + tz * d - tx * (r.w / 2 + 0.8) * s;
        if (!isLand(x, z)) continue;
        lampM.push(M(x, heightAt(x, z), z, Math.atan2(-tz * s, tx * s) + Math.PI / 2 * 0));
      }
    }
  }
  // EQ promenade lights + benches around the inlet
  let bi = 0;
  // keep the spawn-to-EQ-Bridge sightline clear of lamp poles (they split the arches in the opening frame)
  const sightOK = (x, z) => { const ax = PLAYER_SPAWN[0], az = PLAYER_SPAWN[2], vx = -ax, vz = -10 - az, l2 = vx * vx + vz * vz, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)); return Math.hypot(ax + vx * t - x, az + vz * t - z) > 3 || t > 0.5; };
  const ghostLamps = [];   // lamps kept out of the sightline still light the plaza (light map only, pool pulled 2 m landward)
  for (const p of alongShore(SHORE_N, -110, 330, 17, 3.5, (x, z) => z > -215 && z < 80 && !inFoot(x, z))) { if (sightOK(p[0], p[1])) lampM.push(M(p[0], PROMENADE_Y, p[1], p[2])); else ghostLamps.push(M(p[0] + p[3] * 2, PROMENADE_Y, p[1] + p[4] * 2, p[2])); if (bi++ % 2 === 0) benchM.push(M(p[0] + Math.sin(p[2] + 1.57) * 2, PROMENADE_Y, p[1] + Math.cos(p[2] + 1.57) * 2, p[2])); }
  const lampMats = { ...mats, lamp: new MeshStandardMaterial({ color: 0x222222, emissive: new Color(1.0, 0.85, 0.6), emissiveIntensity: 0.5, roughness: 0.4 }) };
  (G.nightMats ||= []).push({ mat: lampMats.lamp, day: 0.2, night: 40 });
  group.add(instanced(G, lampGeo(), lampMats, lampM, 'lamps'));
  // night: street-lamp light map - every lamp head splatted (Gaussian, sigma ~5 m) into a 1024² ground texture that the
  // ground and road shaders multiply by their own albedo (keeps the paving texture; no extra draw call)
  {
    const N = 2048, box = [-2000, -1300, 4100, 3600], data = new Uint8Array(N * N);
    const pp = new Vector3(), qq = new Quaternion(), ss = new Vector3(), sig = 3.4;
    const tx = (x) => ((x - box[0]) / box[2]) * N, tz = (z) => ((z - box[1]) / box[3]) * N, px = box[2] / N;
    const R = Math.ceil((sig * 2.6) / px);
    for (const [x, y, z] of lamps) ghostLamps.push(M(x - 0.55, y, z, 0));   // landmark lanterns (Mends jetty) light the decks too
    for (const m of [...lampM, ...ghostLamps]) {
      m.decompose(pp, qq, ss); const off = new Vector3(0.55, 0, 0).applyQuaternion(qq);
      const cx = tx(pp.x + off.x), cz = tz(pp.z + off.z), ix = Math.round(cx), iz = Math.round(cz);
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const X = ix + i, Z = iz + j; if (X < 0 || Z < 0 || X >= N || Z >= N) continue;
        const d2 = ((X - cx) ** 2 + (Z - cz) ** 2) * px * px, v = Math.round(255 * Math.exp(-d2 / (2 * sig * sig)));
        const k = X + Z * N; if (v > data[k]) data[k] = v;
      }
    }
    const tex = new DataTexture(data, N, N, RedFormat, UnsignedByteType); tex.magFilter = LinearFilter; tex.minFilter = LinearFilter; tex.needsUpdate = true;
    sharedUniform('uLampMap', 'sampler2D', null).value = tex;
    sharedUniform('uLampBox', 'vec4', new Vector4()).value.set(box[0], box[1], box[2], box[3]);
  }
  lampReceive(mats.timber, 1.0); lampReceive(mats.steel, 0.45); lampReceive(mats.timberDeck, 1.0); lampReceive(mats.white, 0.6);
  nr((instanced(G, benchGeo(), mats, benchM, 'benches')));
  for (const m of lampM) { _v.setFromMatrixPosition(m); colliders.push({ circle: [_v.x, _v.z, 0.25] }); }
  // benches are solid (two circles along the seat), so nobody runs or lands through them
  { const ax = new Vector3(); for (const m of benchM) { _v.setFromMatrixPosition(m); ax.set(1, 0, 0).transformDirection(m); for (const s of [-0.55, 0.55]) colliders.push({ circle: [_v.x + ax.x * s, _v.z + ax.z * s, 0.38] }); } }

  // ----- The Landing furniture: limestone planter benches, bollards, a kiosk umbrella cluster
  const k0 = new Kit();
  for (const [x, z, w] of [[30, -214, 9], [82, -206, 9], [128, -186, 6], [6, -222, 6]]) { k0.box(w, 0.48, 1.6, 'limestone', { at: [x, PROMENADE_Y + 0.24, z], r: 0.06 }); k0.box(w - 0.4, 0.3, 1.2, 'soil', { at: [x, PROMENADE_Y + 0.5, z], r: 0.03 }); colliders.push({ poly: [[x - w / 2, z - 0.8], [x + w / 2, z - 0.8], [x + w / 2, z + 0.8], [x - w / 2, z + 0.8]] }); }
  for (const [x, z] of [[38, -205], [44, -205], [41, -209]]) { k0.cyl(0.05, 2.6, 'steel', { at: [x, PROMENADE_Y + 1.3, z] }); k0.add(lathe([[1.6, 0], [0.1, 0.5], [0, 0.52]], { seg: 8 }), 'canopy', { at: [x, PROMENADE_Y + 2.5, z] }); k0.cyl(0.4, 0.75, 'steel', { at: [x + 0.8, PROMENADE_Y + 0.37, z], seg: 12 }); }
  k0.bakeAO({ radius: 0.5, samples: 6, strength: 0.6, ground: PROMENADE_Y - 0.02 });
  group.add(k0.build({ ...mats, soil: new MeshStandardMaterial({ color: 0x2a3a1a, roughness: 1, vertexColors: true }) }));
  // ----- Fifteen The Esplanade hoarding, moored boats
  const k = new Kit();
  // ----- moored boats along the inlet's east shore + a few on Perth Water
  const boatCols = [0xf2f2ee, 0x1c2c44, 0xe8e2d4, 0x7a1a14, 0xf5f5f0, 0x2a4a5a];
  for (let i = 0; i < 7; i++) { const t = i / 6; k.push(134 - 30 * t - 7, -0.45, -128 + 78 * t, 0.37 + Math.PI); boatKit(k, 8 + rng() * 5, boatCols[i % 6], i % 3 === 0 ? 'yacht' : 'motor'); k.pop(); }   // along the Ritz pier
  for (const [x, z, r] of [[380, 260, 0.4], [620, 520, 1.2], [-420, 700, 2.0], [150, 900, 0.8], [-300, 280, 2.6]]) { k.push(x, -0.45, z, r); boatKit(k, 11, 0xf2f2ee, 'yacht'); k.pop(); }
  const extra = { ...mats,
    canopyRed: new MeshStandardMaterial({ color: 0x8a1a1a, roughness: 0.6, vertexColors: true }), gold: new MeshStandardMaterial({ color: 0xb08a3a, roughness: 0.35, metalness: 0.9, vertexColors: true }),
    wetPad: new MeshStandardMaterial({ color: 0x1a2a3a, roughness: 0.08, metalness: 0.1, vertexColors: true }),
    hoarding: new MeshStandardMaterial({ color: 0x2a5a4a, roughness: 0.8, vertexColors: true }),
    hull: new MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, vertexColors: true }) };
  k.bakeAO({ radius: 0.5, samples: 6, strength: 0.5, ground: PROMENADE_Y - 0.02 });
  group.add(k.build(extra));
  return { group, colliders, noReflect: NR };
}
