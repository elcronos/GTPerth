// KEVIN's lockdown: the visible edge of the playable area (src/zone.js). The player can see all of Perth but can only
// go where the demo is finished, and the story says why: KEVIN, the rogue BBQ AI of THE ZOO RUN, has closed the city.
//  - ROAD CLOSED barricades (water-filled barriers, a sign board, amber lamps) across every road that leaves the zone
//  - temporary mesh fencing between them over open ground, with "closed by order of KEVIN" shade-cloth banners
//  - a line of orange buoys on the river, the edge for the ferry
// Barricades and fences are solid (colliders); the game also holds the player inside (game/index.js holdInZone).
import { Group, MeshStandardMaterial, CanvasTexture, SRGBColorSpace, RepeatWrapping, DoubleSide, PlaneGeometry, Color } from 'three';
import { Kit, lathe } from '../../cookbook/geo/kit.js';
import { heightAt, isLand, nearRoad, ROADS } from '../../map.js';
import { ZONE, inZone, zoneEdge } from '../../zone.js';

function canvasTex(w, h, draw, repeat = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = RepeatWrapping; return t;
}
const closedSign = () => canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8102e'; g.lineWidth = 16; g.strokeRect(12, 12, w - 24, h - 24);
  g.fillStyle = '#c8102e'; g.font = '900 92px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ROAD', w / 2, 82); g.fillText('CLOSED', w / 2, 168);
  g.fillStyle = '#1a1a1a'; g.font = 'italic 700 22px Arial, sans-serif'; g.fillText('by order of KEVIN, your new BBQ overlord', w / 2, 224);
});
const banner = () => canvasTex(512, 128, (g, w, h) => {
  g.fillStyle = '#123a6b'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 4) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x, 0, 1, h); }
  g.fillStyle = '#ffffff'; g.font = '900 40px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CLOSED', w / 2, 44);
  g.fillStyle = '#ffb347'; g.font = '700 24px Arial, sans-serif'; g.fillText('BY ORDER OF KEVIN', w / 2, 92);
});
const mesh = () => canvasTex(64, 64, (g, w, h) => {   // welded wire mesh, alpha tested
  g.clearRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
}, true);

export function create(G, { footprints = [], colliders = [] }) {
  const group = new Group(); group.name = 'cordon';
  const k = new Kit();
  const fb = footprints.map((f) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of f.pts) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); } return [a, b, c, d, f.pts]; });
  const inFoot = (x, z) => fb.some(([a, b, c, d, P]) => { if (x < a - 0.6 || x > b + 0.6 || z < c - 0.6 || z > d + 0.6) return false;
    let o = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) o = !o; return o; });
  const rect = (cx, cz, ux, uz, hu, hv) => colliders.push({ poly: [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]].map(([a, b]) => [cx + ux * a - uz * b, cz + uz * a + ux * b]) });

  // ---------- 1. ROAD CLOSED barricades where a road crosses the edge
  const blocks = [];
  for (const r of ROADS) for (let i = 0; i < r.pts.length - 1; i++) {
    const a = r.pts[i], b = r.pts[i + 1], ia = inZone(a[0], a[1]); if (ia === inZone(b[0], b[1])) continue;
    let lo = 0, hi = 1; for (let it = 0; it < 24; it++) { const m = (lo + hi) / 2; if (inZone(a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m) === ia) lo = m; else hi = m; }
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); let dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L; if (!ia) { dx = -dx; dz = -dz; }   // (dx, dz) now points into the zone
    const x = a[0] + (b[0] - a[0]) * lo + dx * 2.5, z = a[1] + (b[1] - a[1]) * lo + dz * 2.5;
    if (!isLand(x, z) || blocks.some((q) => Math.hypot(q[0] - x, q[1] - z) < 7)) continue;
    blocks.push([x, z]);
    const W = r.w + 3.2, y = heightAt(x, z), yaw = Math.atan2(dx, dz), n = Math.max(2, Math.round(W / 1.9));
    k.push(x, y, z, yaw);
    for (let j = 0; j < n; j++) { const lx = -W / 2 + (j + 0.5) * (W / n);
      k.box(W / n - 0.08, 0.8, 0.5, j % 2 ? 'barrierWhite' : 'barrierRed', { at: [lx, 0.4, 0], r: 0, step: 99 });
      if (j % 2 === 0) k.box(0.16, 0.16, 0.08, 'amber', { at: [lx, 0.92, 0.0], r: 0, step: 99 }); }
    // the sign: an A-frame board in front of the middle of the line, facing back into the zone
    k.push(0, 0, 1.0, 0);
    for (const s of [-1, 1]) k.bar([s * 0.75, 0, 0.15], [s * 0.75, 1.9, 0], 0.035, 0.035, 'signSteel', { r: 0, step: 99 });
    k.box(1.62, 0.84, 0.04, 'signSteel', { at: [0, 1.42, 0.02], r: 0, step: 99 });
    k.add(new PlaneGeometry(1.56, 0.78), 'closedSign', { at: [0, 1.42, 0.075], occ: false });   // clear of the backing board (no z-fight)
    k.pop(); k.pop();
    rect(x, z, Math.cos(yaw), -Math.sin(yaw), W / 2, 0.35); colliders.push({ circle: [x + dx * 1.0, z + dz * 1.0, 0.5] });
  }

  // ---------- 2. temporary fencing over open ground (not across roads, not through buildings, not in the river)
  const edge = zoneEdge(2.5);
  let nPanel = 0;
  for (let i = 0; i < edge.length; i++) {
    const [ex, ez, tx, tz] = edge[i];
    let nx = -tz, nz = tx; if (!inZone(ex + nx * 2, ez + nz * 2)) { nx = -nx; nz = -nz; }   // inward
    const x = ex + nx * 1.0 + tx * 1.25, z = ez + nz * 1.0 + tz * 1.25;   // panel centre, 1 m inside the edge
    if (!isLand(x - tx * 1.2, z - tz * 1.2) || !isLand(x + tx * 1.2, z + tz * 1.2) || nearRoad(x, z) || inFoot(x, z) || blocks.some((q) => Math.hypot(q[0] - x, q[1] - z) < 6)) continue;
    const y = heightAt(x, z), yaw = Math.atan2(nx, nz), ban = nPanel % 5 === 2;
    k.push(x, y, z, yaw);
    k.add(new PlaneGeometry(2.4, 1.85), ban ? 'banner' : 'fenceMesh', { at: [0, 1.05, 0], occ: false });
    for (const s of [-1, 1]) { k.box(0.04, 2.0, 0.04, 'fenceSteel', { at: [s * 1.2, 1.05, 0], r: 0, step: 99 }); k.box(0.62, 0.13, 0.2, 'fenceFoot', { at: [s * 1.2, 0.065, 0], r: 0, step: 99 }); }
    k.pop(); nPanel++;
    rect(x, z, Math.cos(yaw), -Math.sin(yaw), 1.25, 0.2);
  }

  // ---------- 3. buoys on the river
  const wet = zoneEdge(9).filter(([x, z]) => !isLand(x, z) && !isLand(x + 4, z) && !isLand(x - 4, z) && !isLand(x, z + 4) && !isLand(x, z - 4));
  const buoy = lathe([[0, -0.3], [0.32, -0.25], [0.42, 0.05], [0.36, 0.3], [0.12, 0.42], [0, 0.44]], { seg: 8 });
  for (let i = 0; i < wet.length; i++) {
    const [x, z] = wet[i];
    k.push(x, 0.05, z, 0);
    k.add(buoy.clone(), i % 6 === 0 ? 'buoyYellow' : 'buoyOrange', {});
    k.box(0.045, 0.9, 0.045, 'signSteel', { at: [0, 0.85, 0], r: 0, step: 99 });
    k.box(0.3, 0.18, 0.01, 'amber', { at: [0.15, 1.15, 0], r: 0, step: 99 });
    k.pop();
    const nb = wet[i + 1]; if (nb && Math.hypot(nb[0] - x, nb[1] - z) < 10) k.bar([x, 0.12, z], [nb[0], 0.12, nb[1]], 0.02, 0.02, 'rope', { r: 0, step: 99 });
  }

  const std = (c, r, m = 0, extra = {}) => new MeshStandardMaterial({ color: c, roughness: r, metalness: m, vertexColors: true, ...extra });
  const amber = std(0x3a2400, 0.4, 0, { emissive: new Color(1.0, 0.55, 0.08), emissiveIntensity: 0.4 });
  (G.nightMats ||= []).push({ mat: amber, day: 0.4, night: 4 });
  const mats = {
    barrierRed: std(0xc8102e, 0.55), barrierWhite: std(0xf2f0ea, 0.6), amber, signSteel: std(0x8a8d90, 0.45, 0.6),
    closedSign: std(0xffffff, 0.6, 0, { map: closedSign() }), banner: std(0xffffff, 0.85, 0, { map: banner(), side: DoubleSide }),
    fenceMesh: std(0xb8bcc0, 0.45, 0.7, { map: (() => { const t = mesh(); t.repeat.set(2.4 / 0.2, 1.85 / 0.2); return t; })(), alphaTest: 0.5, side: DoubleSide }),
    fenceSteel: std(0x9a9ea2, 0.4, 0.7), fenceFoot: std(0x5c6066, 0.8), buoyOrange: std(0xff6a13, 0.5), buoyYellow: std(0xffc21a, 0.5), rope: std(0xf0e6d0, 0.8),
  };
  const built = k.build(mats); built.name = 'cordon-kit'; built.userData.noReflect = true; group.add(built);
  if (G.params?.has('dbg')) console.log('cordon', { barricades: blocks.length, panels: nPanel, buoys: wet.length });
  return { group, barricades: blocks.length, panels: nPanel, buoys: wet.length };
}
