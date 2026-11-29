// Street life set dressing for the CBD and South Perth streets (the "lived-in" layer the GTA VI references are
// full of): traffic signals on mast arms at every signalised junction, pedestrian push-button posts, cantilevered
// shop awnings along the ground floors of street-facing buildings (Perth CBD's continuous verandahs), bus shelters,
// and kerbside clutter: Perth-green litter bins, parking / clearway sign poles, bollards, bike hoops, Western Power
// cabinets, parking machines, planters and parked e-scooters. All instanced or merged per 400 m cell.
import { Group, InstancedMesh, Matrix4, Quaternion, Vector3, Euler, MeshStandardMaterial, Color, CanvasTexture, SRGBColorSpace } from 'three';
import { Kit as BaseKit, tube, mergeGeos } from '../../cookbook/geo/kit.js';
// street props are seen from metres away and instanced by the thousand: no face subdivision, tiny bevels, few segments
class Kit extends BaseKit {
  box(w, h, d, mat, o = {}) { return super.box(w, h, d, mat, { step: 1e9, seg: 1, ...o, r: Math.min(o.r ?? 0.004, 0.02) }); }
  cyl(r, h, mat, o = {}) { return super.cyl(r, h, mat, { ...o, seg: Math.min(o.seg || 10, 10) }); }
  bar(a, b, w, h, mat, o = {}) { return super.bar(a, b, w, h, mat, { step: 1e9, r: 0.002, ...o }); }
}
import { rngFrom } from '../../cookbook/geo/noise.js';
import { heightAt, isLand, ROADS, SIGNALS } from '../../map.js';

const M = (x, y, z, ry = 0, s = 1) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, ry, 0)), new Vector3(s, s, s));
// instanced per 250 m cell so the camera culls by frustum and distance (CELLS: hidden past ~380 m)
const CELLS = [], CS = 250, _p = new Vector3();
function instanced(kit, mats, list, name, shadow = true) {
  const g = new Group(); g.name = name; if (!list.length) return g;
  const by = new Map(); for (const m of list) { _p.setFromMatrixPosition(m); const k = Math.floor(_p.x / CS) + ',' + Math.floor(_p.z / CS); if (!by.has(k)) by.set(k, { m: [], x: (Math.floor(_p.x / CS) + 0.5) * CS, z: (Math.floor(_p.z / CS) + 0.5) * CS }); by.get(k).m.push(m); }
  const geos = [...kit.buckets].map(([key, gs]) => [key, mergeGeos(gs)]);
  for (const c of by.values()) {
    const cg = new Group(); cg.userData.cell = [c.x, c.z]; CELLS.push(cg); g.add(cg);
    for (const [key, geo] of geos) {
      const im = new InstancedMesh(geo, mats[key] || mats.default, c.m.length);
      c.m.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
      im.castShadow = shadow; im.receiveShadow = true; im.name = name + ':' + key; cg.add(im);
    }
  }
  return g;
}

// ---------------------------------------------------------------- kits (local: +z faces the street / traffic)
function signalKit(L) {   // pole + mast arm along +x over the road, two hanging heads facing +z (towards drivers)
  const k = new Kit();
  k.cyl(0.13, 6.4, 'sigPole', { at: [0, 3.2, 0], seg: 12 });
  k.cyl(0.2, 0.5, 'sigPole', { at: [0, 0.25, 0], seg: 12 });                                  // base collar
  k.bar([0, 6.0, 0], [L, 6.25, 0], 0.13, 0.13, 'sigPole');
  k.bar([0, 5.0, 0], [L * 0.45, 6.05, 0], 0.06, 0.06, 'sigPole');                             // strut
  for (const hx of [L * 0.55, L * 0.95]) head(k, hx, 5.35, true);
  head(k, 0.0, 3.4, false, 0.24);                                                             // pole-mounted near-side head
  // pedestrian lantern + push-button box (yellow, Australian), facing the footpath (-x side)
  k.box(0.3, 0.42, 0.22, 'sigBody', { at: [0, 2.6, -0.24], r: 0.02 });
  k.box(0.2, 0.15, 0.02, 'pedLamp', { at: [0, 2.67, -0.355] });
  k.box(0.14, 0.24, 0.1, 'yellow', { at: [-0.16, 1.1, 0], r: 0.015 });
  k.box(0.32, 0.52, 0.04, 'signFace', { at: [0, 4.6, 0.14] });                                  // street-name blade backing
  return k;
}
function head(k, x, y, hanging, dz = 0) {
  k.box(0.36, 1.02, 0.26, 'sigBody', { at: [x, y, dz], r: 0.03 });
  k.box(0.56, 1.22, 0.02, 'sigBody', { at: [x, y, dz - 0.14] });                                // black target board
  for (const [i, m] of [[0, 'lensR'], [1, 'lensA'], [2, 'lensG']]) {
    const ly = y + 0.32 - i * 0.32;
    k.cyl(0.11, 0.03, m, { at: [x, ly, dz + 0.135], rot: [Math.PI / 2, 0, 0], seg: 14 });
    k.box(0.26, 0.04, 0.16, 'sigBody', { at: [x, ly + 0.13, dz + 0.2], rot: [0.25, 0, 0] });    // visor
  }
  if (hanging) k.bar([x, y + 0.5, dz], [x, y + 0.9, dz], 0.05, 0.05, 'sigPole');
}
function binKit() { const k = new Kit();   // City of Perth pole bin: dark green barrel on a post, steel lid
  k.cyl(0.05, 1.0, 'sigPole', { at: [0, 0.5, 0] }); k.cyl(0.24, 0.72, 'binGreen', { at: [0, 0.62, 0.0], seg: 16 }); k.cyl(0.255, 0.07, 'steel', { at: [0, 1.0, 0], seg: 16 });
  k.box(0.18, 0.1, 0.02, 'steel', { at: [0, 0.86, 0.24] }); return k; }
function signKit(rng) { const k = new Kit(); k.cyl(0.04, 3.1, 'steel', { at: [0, 1.55, 0], seg: 8 });
  k.box(0.45, 0.6, 0.02, 'signP', { at: [0, 2.7, 0.04] }); k.box(0.45, 0.3, 0.02, 'signR', { at: [0, 2.2, 0.04] }); return k; }
function bollardKit() { const k = new Kit(); for (const x of [-0.7, 0.7]) { k.cyl(0.1, 0.95, 'steelDark', { at: [x, 0.47, 0], seg: 12 }); k.cyl(0.105, 0.05, 'reflect', { at: [x, 0.82, 0], seg: 12 }); } return k; }
function hoopKit() { const k = new Kit(); for (const x of [-0.5, 0.5]) k.tube([[x - 0.32, 0, 0], [x - 0.32, 0.6, 0], [x - 0.2, 0.82, 0], [x + 0.2, 0.82, 0], [x + 0.32, 0.6, 0], [x + 0.32, 0, 0]], 0.03, 'steel', { curve: true, samples: 14 }); return k; }
function cabinetKit() { const k = new Kit(); k.box(0.9, 1.25, 0.45, 'cabinet', { at: [0, 0.68, 0], r: 0.02 }); k.box(0.96, 0.06, 0.5, 'cabinet', { at: [0, 1.33, 0], r: 0.01 });
  k.box(0.4, 0.08, 0.02, 'yellow', { at: [0, 1.05, 0.235] }); k.box(0.94, 0.05, 0.48, 'concrete', { at: [0, 0.03, 0] }); return k; }
function meterKit() { const k = new Kit(); k.cyl(0.07, 1.0, 'steelDark', { at: [0, 0.5, 0] }); k.box(0.32, 0.55, 0.24, 'meterBody', { at: [0, 1.25, 0], r: 0.03 });
  k.box(0.2, 0.14, 0.01, 'screen', { at: [0, 1.36, 0.125] }); k.box(0.34, 0.06, 0.26, 'steelDark', { at: [0, 1.55, 0], r: 0.02 }); return k; }
function planterKit() { const k = new Kit(); k.box(1.6, 0.55, 0.8, 'concrete', { at: [0, 0.27, 0], r: 0.04 });
  for (let i = 0; i < 7; i++) { const a = i * 2.4; k.add(icoBlob(0.28 + (i % 3) * 0.06), 'shrub', { at: [Math.cos(a) * 0.5, 0.62 + (i % 2) * 0.08, Math.sin(a) * 0.22] }); } return k; }
function scooterKit() { const k = new Kit();   // shared e-scooter, purple, on its kickstand (leans 7°)
  k.push(0, 0, 0, 0, 0, 0.12);
  k.box(0.16, 0.06, 0.9, 'scooter', { at: [0, 0.12, 0], r: 0.02 });
  for (const z of [-0.42, 0.42]) k.cyl(0.1, 0.06, 'rubber', { at: [0, 0.1, z], rot: [0, 0, Math.PI / 2], seg: 14 });
  k.bar([0, 0.12, 0.42], [0, 1.05, 0.36], 0.05, 0.05, 'scooter'); k.bar([-0.26, 1.07, 0.36], [0.26, 1.07, 0.36], 0.035, 0.035, 'rubber');
  k.pop(); return k; }
function shelterKit() { const k = new Kit();   // Transperth shelter: steel frame, glass back + end, flat roof, ad panel, bench
  for (const x of [-1.9, 1.9]) for (const z of [-0.7]) k.box(0.1, 2.5, 0.1, 'steelDark', { at: [x, 1.25, z] });
  k.box(4.1, 0.12, 1.7, 'steelDark', { at: [0, 2.55, 0.05], r: 0.02 });
  k.box(3.7, 1.9, 0.02, 'glassClear', { at: [0, 1.25, -0.7] });
  k.box(0.02, 1.9, 1.1, 'glassClear', { at: [1.88, 1.25, -0.15] });
  k.box(0.1, 2.0, 1.2, 'adPanel', { at: [-1.95, 1.2, -0.12] });
  k.box(2.0, 0.06, 0.4, 'timber', { at: [0.2, 0.5, -0.45] }); for (const x of [-0.6, 1.0]) k.box(0.05, 0.5, 0.35, 'steelDark', { at: [x, 0.25, -0.45] });
  k.cyl(0.04, 2.9, 'steelDark', { at: [2.3, 1.45, 0.4] }); k.box(0.42, 0.5, 0.03, 'busSign', { at: [2.3, 2.6, 0.42] });
  return k; }
function cafeKit() { const k = new Kit();   // outdoor dining set: round bistro table + 2 chairs + A-frame menu board
  k.cyl(0.035, 0.72, 'steelDark', { at: [0, 0.36, 0] }); k.cyl(0.3, 0.03, 'tableTop', { at: [0, 0.73, 0], seg: 18 }); k.cyl(0.22, 0.02, 'steelDark', { at: [0, 0.01, 0], seg: 12 });
  for (const s of [-1, 1]) { k.push(s * 0.55, 0, 0.05 * s, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    k.box(0.42, 0.04, 0.4, 'chair', { at: [0, 0.45, 0], r: 0.01 }); k.box(0.42, 0.38, 0.03, 'chair', { at: [0, 0.66, -0.19], r: 0.01 });
    for (const [x, z] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) k.box(0.025, 0.45, 0.025, 'steelDark', { at: [x, 0.22, z] }); k.pop(); }
  return k; }
function frontPlanterKit(flowers) { const k = new Kit();   // raised planter along a building frontage: hedge + strappy plants (+ bougainvillea)
  k.box(2.8, 0.62, 0.9, 'concrete', { at: [0, 0.31, 0], r: 0.04 }); k.box(2.84, 0.05, 0.94, 'concrete', { at: [0, 0.64, 0], r: 0.02 });
  for (let i = 0; i < 9; i++) { const x = -1.15 + i * 0.29, f = flowers && i % 3 === 1; k.add(icoBlob(0.24 + (i % 3) * 0.05), f ? 'bloom' : 'shrub', { at: [x, 0.78 + (i % 2) * 0.1, (i % 2 ? 0.12 : -0.1)] }); }
  return k; }
function icoBlob(r) { const g = new BaseKit(); g.box(r * 2, r * 1.6, r * 2, 'x', { r: r * 0.7, seg: 1, step: 1e9 }); return g.buckets.get('x')[0]; }

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t; }

export function create(G, { mats, footprints = [], colliders = [] }) {
  const group = new Group(); group.name = 'streetlife';
  const rng = rngFrom(777);
  const lo = G.quality.tier === 'low';
  const std = (c, r, m = 0, extra = {}) => new MeshStandardMaterial({ color: c, roughness: r, metalness: m, vertexColors: true, ...extra });
  const signP = canvasTex(128, 170, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1a3f9a'; g.lineWidth = 8; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = '#1a3f9a'; g.font = 'bold 74px sans-serif'; g.textAlign = 'center'; g.fillText('P', w / 2, 80); g.font = 'bold 26px sans-serif'; g.fillText('2P', w / 2, 118); g.font = '17px sans-serif'; g.fillText('8am-6pm', w / 2, 148); });
  const signR = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8202a'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#c8202a'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText('NO STOPPING', w / 2, 40); });
  const ad = canvasTex(128, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff3e8a'); gr.addColorStop(0.55, '#ff9a3c'); gr.addColorStop(1, '#2a1a5a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText('VICE', w / 2, 70); g.fillText('PERTH', w / 2, 104); g.font = '15px sans-serif'; g.fillText('FM 101.7', w / 2, 220); });
  const bus = canvasTex(64, 80, (g, w, h) => { g.fillStyle = '#0a5c3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText('🚌', w / 2, 40); g.font = 'bold 13px sans-serif'; g.fillText('BUS STOP', w / 2, 66); });
  const lens = (c, e) => { const m = std(c, 0.15, 0, { emissive: new Color(...e), emissiveIntensity: 1 }); return m; };
  const LM = { ...mats,
    sigPole: std(0xd2a21c, 0.5, 0.2),   // Perth signal posts are painted yellow (photo: Riverside Dr at the Bell Tower)
    sigBody: std(0x121314, 0.6, 0.1), yellow: std(0xe6b416, 0.5),
    lensR: lens(0x200404, [1.0, 0.06, 0.03]), lensA: lens(0x1a1004, [0.0, 0.0, 0.0]), lensG: lens(0x041a10, [0.02, 1.0, 0.45]),
    pedLamp: lens(0x080808, [1.0, 0.2, 0.1]), signFace: std(0x1d4f8c, 0.4, 0.2),
    binGreen: std(0x1f3a2a, 0.45, 0.25), steelDark: std(0x2a2c2e, 0.45, 0.7), reflect: std(0xd8d8d0, 0.2, 0.3, { emissive: new Color(0.25, 0.25, 0.22), emissiveIntensity: 0.3 }),
    cabinet: std(0x8c9590, 0.55, 0.3), concrete: mats.concrete || std(0x9a9890, 0.9), meterBody: std(0x2c4a7a, 0.4, 0.3),
    screen: std(0x0a1418, 0.1, 0, { emissive: new Color(0.1, 0.4, 0.5), emissiveIntensity: 0.6 }), shrub: std(0x3a5a26, 0.85),
    scooter: std(0x6a3cc8, 0.35, 0.2), rubber: std(0x151515, 0.85), glassClear: std(0x9ab0b8, 0.05, 0.1, { transparent: true, opacity: 0.28, depthWrite: false }),
    adPanel: std(0xffffff, 0.3, 0, { map: ad, emissive: new Color(1, 1, 1), emissiveMap: ad, emissiveIntensity: 0.25 }),
    busSign: std(0xffffff, 0.4, 0, { map: bus }), signP: std(0xffffff, 0.5, 0, { map: signP }), signR: std(0xffffff, 0.5, 0, { map: signR }),
    timber: mats.timber, steel: mats.steel };
  (G.nightMats ||= []).push({ mat: LM.lensR, day: 0.08, night: 0.25 }, { mat: LM.lensG, day: 2.2, night: 6 }, { mat: LM.pedLamp, day: 1.2, night: 4 }, { mat: LM.adPanel, day: 0.25, night: 2.2 });

  // ---------------- footprint grid (point-in-building test)
  const FC = 60, fgrid = new Map(), fk = (i, j) => i * 7919 + j;
  footprints.forEach((f, fi) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of f.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let i = Math.floor(x0 / FC); i <= Math.floor(x1 / FC); i++) for (let j = Math.floor(z0 / FC); j <= Math.floor(z1 / FC); j++) { const k = fk(i, j); if (!fgrid.has(k)) fgrid.set(k, []); fgrid.get(k).push(fi); } });
  const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const inFoot = (x, z, pad = 0) => { const L = fgrid.get(fk(Math.floor(x / FC), Math.floor(z / FC))); if (!L) return false;
    for (const fi of L) { const P = footprints[fi].pts; if (inPoly(x, z, P) || (pad && (inPoly(x + pad, z, P) || inPoly(x - pad, z, P) || inPoly(x, z + pad, P) || inPoly(x, z - pad, P)))) return true; } return false; };

  // ---------------- where: the CBD grid and South Perth's Mends Street / Mill Point Road strip
  const zone = (x, z) => (x > -720 && x < 980 && z > -1000 && z < -95) || (x > -700 && x < 420 && z > 1150 && z < 1700);
  const streets = ROADS.filter((r) => r.cls !== 'm' && r.w >= 6 && r.pts.some((p) => zone(p[0], p[1])));
  const occupied = [];   // spacing grid of placed things
  const OC = 6, ogrid = new Set(), ok = (x, z) => ogrid.has(Math.floor(x / OC) * 9973 + Math.floor(z / OC));
  const take = (x, z) => ogrid.add(Math.floor(x / OC) * 9973 + Math.floor(z / OC));

  // ---------------- junctions: OSM ways share nodes; a node on 2+ named streets (or 3+ ways) is a junction
  const nodes = new Map(), nk = (p) => Math.round(p[0] * 2) + ',' + Math.round(p[1] * 2);
  streets.forEach((r, ri) => r.pts.forEach((p, pi) => { const k = nk(p); if (!nodes.has(k)) nodes.set(k, { p, legs: [] });
    const n = nodes.get(k);
    for (const d of [-1, 1]) { const q = r.pts[pi + d]; if (!q) continue; const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1; n.legs.push({ d: [dx / L, dz / L], w: r.w, ri, oneway: r.oneway, dir: d }); } }));
  const junctions = [];
  for (const n of nodes.values()) { const roadsAt = new Set(n.legs.map((l) => l.ri)); if (roadsAt.size >= 2 && n.legs.length >= 3 && zone(n.p[0], n.p[1]) && isLand(n.p[0], n.p[1])) junctions.push(n); }
  const nearJ = (x, z, r) => junctions.some((j) => Math.abs(j.p[0] - x) < r && Math.abs(j.p[1] - z) < r && Math.hypot(j.p[0] - x, j.p[1] - z) < r);

  // ---------------- traffic signals
  const sigShort = [], sigLong = [];
  for (const j of junctions) {
    const maxW = Math.max(...j.legs.map((l) => l.w));
    const big = j.legs.filter((l) => l.w >= 7).length >= 3 || SIGNALS.some(([sx, sz]) => Math.hypot(sx - j.p[0], sz - j.p[1]) < 12);
    if (!big) continue;
    for (const l of j.legs) {
      if (l.oneway && l.dir === 1) continue;   // traffic leaves the junction along this one-way leg
      const [dx, dz] = l.d, left = [-dz, dx];   // approaching traffic travels along -d; its kerb (LHT) is on left of -d
      const clear = maxW / 2 + 3.2, off = l.w / 2 + 0.9;
      const x = j.p[0] + dx * clear + left[0] * off, z = j.p[1] + dz * clear + left[1] * off;
      if (!isLand(x, z) || inFoot(x, z, 0.4)) continue;
      const yaw = Math.atan2(dx, dz);
      (l.w > 10 ? sigLong : sigShort).push(M(x, heightAt(x, z), z, yaw)); take(x, z);
      colliders.push({ circle: [x, z, 0.22] });
    }
  }
  // signalised crossings away from junctions (OSM traffic_signals nodes): a post on each kerb facing its traffic
  for (const [sx, sz] of SIGNALS) {
    if (junctions.some((j) => Math.hypot(j.p[0] - sx, j.p[1] - sz) < 12)) continue;
    let best = null, bd = 9; for (const r of streets) for (let i = 0; i < r.pts.length - 1; i++) { const a = r.pts[i], b = r.pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const t = Math.max(0, Math.min(1, ((sx - a[0]) * (b[0] - a[0]) + (sz - a[1]) * (b[1] - a[1])) / (L * L))), px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t, d = Math.hypot(px - sx, pz - sz);
      if (d < bd) { bd = d; best = { px, pz, tx: (b[0] - a[0]) / L, tz: (b[1] - a[1]) / L, r }; } }
    if (!best) continue;
    for (const s of (best.r.oneway ? [1] : [1, -1])) {   // traffic along s*t keeps left: its kerb is on the left of s*t
      const tx = best.tx * s, tz = best.tz * s, lx = tz, lz = -tx, off = best.r.w / 2 + 0.9;
      const x = best.px - tx * 3 + lx * off, z = best.pz - tz * 3 + lz * off;
      if (!isLand(x, z) || inFoot(x, z, 0.4)) continue;
      (best.r.w > 10 ? sigLong : sigShort).push(M(x, heightAt(x, z), z, Math.atan2(-tx, -tz))); take(x, z); colliders.push({ circle: [x, z, 0.22] });
    }
  }
  group.add(instanced(signalKit(4.6), LM, sigShort, 'signals-s'), instanced(signalKit(7.2), LM, sigLong, 'signals-l'));

  // ---------------- kerbside clutter + bus shelters
  const L = { bin: [], sign: [], bollard: [], hoop: [], cab: [], meter: [], planter: [], scooter: [], shelter: [], cafe: [], fplant: [], fplantF: [] };
  const lampAt = (d) => { const m = (d - 12) % 46; return m < 3 || m > 43; };
  for (const r of streets) {
    let along = 0, nextShelter = 60 + rng() * 120;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 1) continue;
      const tx = (b[0] - a[0]) / len, tz = (b[1] - a[1]) / len;
      for (let d = 4 + rng() * 5; d < len; d += 7 + rng() * 7) {
        const gd = along + d;
        for (const s of (r.oneway ? [1, -1] : [-1, 1])) {
          if (lampAt(d)) continue;
          const nx = tz * s, nz = -tx * s, off = r.w / 2 + 0.75;
          const x = a[0] + tx * d + nx * off, z = a[1] + tz * d + nz * off;
          if (!zone(x, z) || !isLand(x, z) || ok(x, z) || nearJ(x, z, 13) || inFoot(x, z, 0.8)) continue;
          const y = heightAt(x, z), face = Math.atan2(-nx, -nz);   // +z of the kit faces the road
          const pick = rng();
          if (r.w >= 9 && gd > nextShelter && !inFoot(x + nx * 2.2, z + nz * 2.2, 0.6)) {
            L.shelter.push(M(x + nx * 0.9, y, z + nz * 0.9, face)); nextShelter = gd + 160 + rng() * 140; take(x, z); take(x + tx * 4, z + tz * 4); take(x - tx * 4, z - tz * 4);
            const c = Math.cos(face), sn = Math.sin(face), cx = x + nx * 0.9, cz = z + nz * 0.9; colliders.push({ poly: [[-2, -0.8], [2, -0.8], [2, -0.6], [-2, -0.6]].map(([u, v]) => [cx + u * c + v * sn, cz - u * sn + v * c]) });
            continue;
          }
          take(x, z);
          if (pick < 0.16) { L.bin.push(M(x, y, z, face)); colliders.push({ circle: [x, z, 0.28] }); }
          else if (pick < 0.36) { L.sign.push(M(x, y, z, face + (s > 0 ? 0 : Math.PI))); colliders.push({ circle: [x, z, 0.08] }); }
          else if (pick < 0.44) { L.meter.push(M(x, y, z, face)); colliders.push({ circle: [x, z, 0.2] }); }
          else if (pick < 0.51) { L.hoop.push(M(x + nx * 0.4, y, z + nz * 0.4, face + Math.PI / 2)); }
          else if (pick < 0.57) { L.cab.push(M(x + nx * 0.6, y, z + nz * 0.6, face)); colliders.push({ circle: [x + nx * 0.6, z + nz * 0.6, 0.5] }); }
          else if (pick < 0.64 && r.w >= 9) { L.planter.push(M(x + nx * 0.3, y, z + nz * 0.3, face + Math.PI / 2)); colliders.push({ circle: [x + nx * 0.3, z + nz * 0.3, 0.7] }); }
          else if (pick < 0.71) { L.scooter.push(M(x + nx * 0.6, y, z + nz * 0.6, face + Math.PI / 2 + (rng() - 0.5) * 0.6)); }
          else if (pick < 0.76) { L.bollard.push(M(x, y, z, face + Math.PI / 2)); }
        }
      }
      along += len;
    }
  }
  const NB = [];   // groups the river mirror can skip
  const add = (kit, list, name, shadow) => { const g = instanced(kit, LM, list, name, shadow); group.add(g); NB.push(g); };
  add(binKit(), L.bin, 'bins'); add(signKit(), L.sign, 'signs'); add(bollardKit(), L.bollard, 'bollards'); add(hoopKit(), L.hoop, 'hoops');
  add(cabinetKit(), L.cab, 'cabinets'); add(meterKit(), L.meter, 'meters'); add(planterKit(), L.planter, 'planters'); add(scooterKit(), L.scooter, 'scooters');
  add(shelterKit(), L.shelter, 'shelters');

  // ---------------- shop awnings: cantilevered steel verandahs on street-facing ground floors
  const AC = 400, cells = new Map();
  const shopStreets = [...streets, ...ROADS.filter((r) => r.street === 'Mends Street')];   // Mends St is a minor road but the main shopping strip
  const roadNear = (x, z, r) => { for (const rd of shopStreets) for (let i = 0; i < rd.pts.length - 1; i++) { const p = rd.pts[i], q = rd.pts[i + 1];
    if (Math.min(p[0], q[0]) - r - rd.w > x || Math.max(p[0], q[0]) + r + rd.w < x || Math.min(p[1], q[1]) - r - rd.w > z || Math.max(p[1], q[1]) + r + rd.w < z) continue;
    const vx = q[0] - p[0], vz = q[1] - p[1], l2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - p[0]) * vx + (z - p[1]) * vz) / l2));
    const dd = Math.hypot(p[0] + vx * t - x, p[1] + vz * t - z) - rd.w / 2; if (dd < r) return dd; } return null; };
  const looks = [{ deck: 'awnDark', fascia: 'awnDark' }, { deck: 'awnWhite', fascia: 'awnWhite' }, { deck: 'awnDark', fascia: 'awnBronze' }, { deck: 'awnWhite', fascia: 'awnDark' }];
  let nAwn = 0; const awnings = [];
  for (const f of footprints) {
    if (!f.shop || !f.pts || f.h < 5) continue;
    const P = f.pts, look = looks[(Math.abs(Math.round(P[0][0] * 7 + P[0][1] * 3))) % looks.length];
    let cx = 0, cz = 0; for (const p of P) { cx += p[0]; cz += p[1]; } cx /= P.length; cz /= P.length;
    if (!zone(cx, cz)) continue;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 6) continue;
      const tx = (q[0] - p[0]) / len, tz = (q[1] - p[1]) / len; let nx = tz, nz = -tx;
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      if (inPoly(mx + nx * 0.6, mz + nz * 0.6, P)) { nx = -nx; nz = -nz; }        // outward normal
      const dRoad = roadNear(mx + nx * 1.5, mz + nz * 1.5, 15);
      if (dRoad == null || dRoad < 1.5) continue;
      const depth = Math.min(2.8, Math.max(1.6, dRoad + 1.5 - 1.2));
      if (inFoot(mx + nx * (depth + 0.4), mz + nz * (depth + 0.4))) continue;
      const base = f.base ?? Math.min(heightAt(p[0], p[1]), heightAt(q[0], q[1]));
      const key = Math.floor(mx / AC) + ',' + Math.floor(mz / AC); if (!cells.has(key)) cells.set(key, new Kit()); const k = cells.get(key);
      const yaw = Math.atan2(nx, nz), ay = base + 3.85;
      k.push(mx + nx * (depth / 2), ay, mz + nz * (depth / 2), yaw);
      const W = len - 0.6;
      awnings.push({ mx, mz, nx, nz, W, depth, ay, name: f.name, g: f.g });   // named shop signs go on the fascia (mends.js)
      k.box(W, 0.2, depth, look.deck, { r: 0.02 });
      k.box(W, 0.42, 0.08, look.fascia, { at: [0, -0.02, depth / 2], r: 0.015 });
      k.box(W - 0.2, 0.03, 0.12, 'awnLed', { at: [0, -0.115, depth / 2 - 0.25] });
      for (let t = -W / 2 + 1; t <= W / 2 - 1; t += 4.5) k.bar([t, 0.08, -depth / 2], [t, 1.6, -depth / 2 - 0.02], 0.035, 0.035, 'steelDark');   // hangers
      for (let t = -W / 2 + 1; t <= W / 2 - 1; t += 4.5) k.bar([t, 0.1, depth / 2 - 0.1], [t, 1.55, -depth / 2], 0.03, 0.03, 'steelDark');
      // shopfront piers (stand proud of the glazing so the low sun draws vertical shadow lines) and blade signs
      for (let t = -W / 2; t <= W / 2 + 0.01; t += W / Math.max(1, Math.round(W / 6))) k.box(0.34, 3.7, 0.18, look.fascia === 'awnBronze' ? 'awnBronze' : 'pier', { at: [t, -1.95, -depth / 2 + 0.06] });
      for (let t = -W / 2 + 3; t < W / 2 - 2; t += 12) if (rng() < 0.6) { k.box(0.06, 0.55, 0.9, 'blade' + Math.floor(rng() * 4), { at: [t, -1.1, -depth / 2 + 0.55] }); k.box(0.03, 0.04, 0.5, 'steelDark', { at: [t, -0.78, -depth / 2 + 0.3] }); }
      k.pop(); nAwn++;
      // frontage planters between the doors
      for (let t = -W / 2 + 3; t < W / 2 - 3; t += 9 + rng() * 8) { if (rng() < 0.45) continue; const px = mx + tx * t + nx * 0.75, pz = mz + tz * t + nz * 0.75;
        if (inFoot(px, pz, 0.4)) continue; (rng() < 0.3 ? L.fplantF : L.fplant).push(M(px, base + 0.3, pz, Math.atan2(-tz, tx))); colliders.push({ circle: [px, pz, 0.7] }); }
      // a third of awnings shade outdoor dining: 2-4 bistro sets along the frontage
      if (rng() < 0.33 && depth > 1.9) { const nT = 2 + Math.floor(rng() * 3); for (let j = 0; j < nT; j++) { const t = ((j + 0.5) / nT - 0.5) * (W - 1.5), px = mx + tx * t + nx * (depth * 0.55), pz = mz + tz * t + nz * (depth * 0.55);
        if (inFoot(px, pz, 0.6) || ok(px, pz)) continue; L.cafe.push(M(px, base + 0.3, pz, rng() * 6.28)); colliders.push({ circle: [px, pz, 0.45] }); } }
    }
  }
  const awnMats = { ...LM, awnDark: std(0x2e3134, 0.5, 0.5), awnWhite: std(0xd9dbd8, 0.45, 0.2), awnBronze: std(0x5a4632, 0.45, 0.6),
    awnLed: std(0x111111, 0.3, 0, { emissive: new Color(1.0, 0.86, 0.66), emissiveIntensity: 0.0 }), pier: std(0x8c877e, 0.8, 0) };
  ['#c8202a', '#1d4f8c', '#e6b416', '#1a1a1a'].forEach((c, i) => { const tex = canvasTex(64, 40, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = i === 2 ? '#111' : '#fff'; g.fillRect(8, 14, w - 16, 4); g.fillRect(12, 22, w - 24, 4); });
    awnMats['blade' + i] = std(0xffffff, 0.45, 0, { map: tex, emissive: new Color(1, 1, 1), emissiveMap: tex, emissiveIntensity: 0.15 }); G.nightMats.push({ mat: awnMats['blade' + i], day: 0.15, night: 2.5 }); });
  (G.nightMats ||= []).push({ mat: awnMats.awnLed, day: 0.0, night: 6 });
  for (const [key, k] of cells) { const gg = k.build(awnMats); const [i, j] = key.split(',').map(Number); gg.userData.cell = [(i + 0.5) * AC, (j + 0.5) * AC]; CELLS.push(gg); group.add(gg); }
  LM.tableTop = std(0xd8d4cc, 0.35, 0.1); LM.chair = std(0x2a2c30, 0.5, 0.3);
  add(cafeKit(), L.cafe, 'cafe');
  LM.bloom = std(0xc8417a, 0.8); add(frontPlanterKit(false), L.fplant, 'fplanters'); add(frontPlanterKit(true), L.fplantF, 'fplantersF');
  G.on?.('update', () => { const c = G.camera.position, far = G.quality.tier === 'low' ? 220 : 380; for (const cg of CELLS) { const [x, z] = cg.userData.cell; cg.visible = Math.hypot(x - c.x, z - c.z) < far + CS * 0.7; } });
  if (G.params.has('dbg')) console.log('streetlife', { junctions: junctions.length, signals: sigShort.length + sigLong.length, awnings: nAwn, ...Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.length])) });
  return { group, noReflect: NB, junctions, awnings };
}
