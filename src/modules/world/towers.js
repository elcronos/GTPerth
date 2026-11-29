// Tower builder + the Perth skyline. Each building = tiers of extruded footprints (rect / rounded rect / circle /
// polygon), roof caps, parapets, plant rooms and crowns, merged into one facade-material mesh per city chunk.
// Heights from CTBUH / Wikipedia; positions from coordinates (see map.js) and street layout.
import { OSM_BUILDINGS } from '../../osm_data.js';
import { ShapeUtils, Vector2, BufferGeometry, Float32BufferAttribute, Mesh } from 'three';
import { heightAt, isLand, ROADS } from '../../map.js';
import { rngFrom } from '../../cookbook/geo/noise.js';

// ---------------------------------------------------------------- footprints (local, CCW seen from above)
function rectPts(w, d, cr = 0, seg = 4) {
  const hw = w / 2, hd = d / 2;
  if (!cr) return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  const p = [], c = [[hw - cr, -hd + cr, -Math.PI / 2], [hw - cr, hd - cr, 0], [-hw + cr, hd - cr, Math.PI / 2], [-hw + cr, -hd + cr, Math.PI]];
  for (const [cx, cz, a0] of c) for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * Math.PI / 2; p.push([cx + Math.cos(a) * cr, cz + Math.sin(a) * cr]); }
  return p;
}
function circlePts(r, n = 28) { const p = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return p; }
const polyArea = (P) => area(P);
const area = (P) => { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return a / 2; };
function ensureCCW(P) { return area(P) < 0 ? P : [...P].reverse(); }

// ---------------------------------------------------------------- geometry accumulator
class Acc {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.col = []; this.fac = []; this.gl = []; this.idx = []; }
  v(p, n, u, c, f, g) { this.pos.push(...p); this.nrm.push(...n); this.uv.push(...u); this.col.push(...c); this.fac.push(...f); this.gl.push(...g); return this.pos.length / 3 - 1; }
  geo() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.setAttribute('aFac', new Float32BufferAttribute(this.fac, 4)); g.setAttribute('aGlass', new Float32BufferAttribute(this.gl, 3));
    g.setIndex(this.idx); g.computeBoundingSphere(); return g;
  }
}
const STYLE = { curtain: 0, punched: 1, ribbon: 2, fins: 3, resi: 4, solid: 5, roof: 6, cobble: 7 };

// walls of one extruded ring. P local CCW; xform(local) → world [x,z]; smooth: per-vertex normals (circles)
function walls(A, P, y0, y1, T, o, smooth, yTop) {
  const n = P.length; let u = 0;
  const fac = [o.pw || 1.5, o.fh || 3.6, STYLE[o.style] ?? 0, o.shop ? -(o.seed || 0) - 1 : o.seed || 0];   // negative seed = street-level shopfronts
  const W = P.map((p) => T(p));
  for (let i = 0; i < n; i++) {
    const a = W[i], b = W[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 1e-3) continue;
    const tx = (b[0] - a[0]) / len, tz = (b[1] - a[1]) / len;
    let na = [tz, 0, -tx], nb = na;                       // outward for CCW-from-above in x-east/z-south? fixed below
    if (smooth) {
      const pa = W[(i - 1 + n) % n], pb = W[(i + 2) % n];
      const n0 = nrmAt(pa, a, b), n1 = nrmAt(a, b, pb); na = n0; nb = n1;
    }
    const ya1 = yTop ? yTop(a) : y1, yb1 = yTop ? yTop(b) : y1;
    const i0 = A.v([a[0], y0, a[1]], na, [u, y0 - o.base], o.frame, fac, o.glass);
    const i1 = A.v([b[0], y0, b[1]], nb, [u + len, y0 - o.base], o.frame, fac, o.glass);
    const i2 = A.v([b[0], yb1, b[1]], nb, [u + len, yb1 - o.base], o.frame, fac, o.glass);
    const i3 = A.v([a[0], ya1, a[1]], na, [u, ya1 - o.base], o.frame, fac, o.glass);
    A.idx.push(i0, i2, i1, i0, i3, i2);
    u += len;
  }
}
function nrmAt(p, a, b) { const tx = b[0] - p[0], tz = b[1] - p[1], l = Math.hypot(tx, tz) || 1; return [tz / l, 0, -tx / l]; }
function cap(A, P, y, T, o, yTop) {
  const W = P.map((p) => T(p));
  const faces = ShapeUtils.triangulateShape(W.map((p) => new Vector2(p[0], p[1])), []);
  const fac = [4, 4, STYLE.roof, o.seed || 0];
  const base = A.pos.length / 3;
  for (const p of W) A.v([p[0], yTop ? yTop(p) : y, p[1]], [0, 1, 0], [p[0], p[1]], o.roofCol || [0.32, 0.31, 0.3], fac, [0, 0, 0]);
  for (const f of faces) {
    const a = W[f[0]], b = W[f[1]], c = W[f[2]];
    const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (cr > 0) A.idx.push(base + f[0], base + f[2], base + f[1]); else A.idx.push(base + f[0], base + f[1], base + f[2]);
  }
}

// protruding slab band (balcony edge / sill course): outer face + top + soffit, so the sun draws shadow lines
function ringBand(A, P, y, h, out, T, o) {
  const Q = insetPts(P, -out), W = P.map(T), V = Q.map(T), n = P.length;
  const fac = [o.pw || 3, 1, STYLE.solid, o.seed || 0], c = o.frame, cs = c.map((v) => v * 0.62);
  walls(A, Q, y, y + h, T, { ...o, style: 'solid', shop: false, pw: 3, fh: 1 }, false);
  for (let i = 0; i < n; i++) {
    const a = W[i], b = W[(i + 1) % n], a2 = V[i], b2 = V[(i + 1) % n];
    let k = A.v([a[0], y + h, a[1]], [0, 1, 0], [a[0], a[1]], c, fac, [0, 0, 0]); A.v([b[0], y + h, b[1]], [0, 1, 0], [b[0], b[1]], c, fac, [0, 0, 0]);
    A.v([b2[0], y + h, b2[1]], [0, 1, 0], [b2[0], b2[1]], c, fac, [0, 0, 0]); A.v([a2[0], y + h, a2[1]], [0, 1, 0], [a2[0], a2[1]], c, fac, [0, 0, 0]);
    A.idx.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 2, k + 1, k, k + 3, k + 2);   // both windings (ring orientation varies)
    k = A.v([a[0], y, a[1]], [0, -1, 0], [a[0], a[1]], cs, fac, [0, 0, 0]); A.v([b[0], y, b[1]], [0, -1, 0], [b[0], b[1]], cs, fac, [0, 0, 0]);
    A.v([b2[0], y, b2[1]], [0, -1, 0], [b2[0], b2[1]], cs, fac, [0, 0, 0]); A.v([a2[0], y, a2[1]], [0, -1, 0], [a2[0], a2[1]], cs, fac, [0, 0, 0]);
    A.idx.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 2, k + 1, k, k + 3, k + 2);
  }
}
// ---------------------------------------------------------------- one building
export function addBuilding(A, b, footprints) {
  const base = b.base ?? Math.min(heightAt(b.x, b.z), heightAt(b.x + 10, b.z + 10), heightAt(b.x - 10, b.z - 10)) - 0.3;
  const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0);
  const T = (p) => [b.x + p[0] * c - p[1] * s, b.z + p[0] * s + p[1] * c];
  let y = base;
  b.tiers.forEach((t, ti) => {
    let P = t.pts ? t.pts : t.r ? circlePts(t.r, t.seg || 32) : rectPts(t.w, t.d, t.cr || 0, t.cseg || 4);
    if (t.off) P = P.map((p) => [p[0] + t.off[0], p[1] + t.off[1]]);
    // orient so that the wall normal formula [tz,0,-tx] points outward: for x-east/z-south that needs CW order seen from above
    P = ensureCCW(P);
    const y1 = base + t.h;
    const o = { pw: t.pw ?? b.pw, fh: t.fh ?? b.fh, style: t.style ?? b.style, seed: (b.seed ?? 1) + ti, base, shop: ti === 0 && b.shop !== false && !!b.shop, frame: t.frame ?? b.frame, glass: t.glass ?? b.glass, roofCol: b.roofCol };
    const yTop = t.slope ? (p) => { const lx = (p[0] - b.x) * c + (p[1] - b.z) * s, lz = -(p[0] - b.x) * s + (p[1] - b.z) * c; const k = t.slope.axis === 'x' ? lx : lz; return y1 + (k * t.slope.k); } : null;
    walls(A, P, ti === 0 ? base - 2 : y, y1, T, o, !!t.r, yTop);
    if (!t.noCap) cap(A, P, y1, T, o, yTop);
    // floor-edge relief on residential / punched / ribbon towers (not the shopfront storey, not tiny houses)
    { const st = o.style, fh = o.fh || 3.4, h0 = ti === 0 ? base + 4.6 : y;
      const kind = st === 'resi' ? [0.5, 0.22] : st === 'ribbon' ? [0.18, 0.32] : st === 'punched' ? [0.1, 0.28] : null;
      if (kind && !t.slope && y1 - h0 > 8 && y1 - base < 260 && P.length <= 40) {
        const nF = Math.floor((y1 - h0) / fh); const every = nF > 60 ? 2 : 1;
        for (let f = 1; f < nF; f += every) ringBand(A, P, h0 + f * fh - kind[1] * 0.5, kind[1], kind[0], T, { ...o, frame: o.frame.map((v) => Math.min(0.7, v * 1.12)) });
      } }
    // parapet ring on the top of every tier that has a flat roof
    if (!t.slope && t.parapet !== 0) {
      const ph = t.parapet ?? (y1 - base > 80 ? 2.4 : 1.1);   // towers: tall screened roof edge
      walls(A, P, y1, y1 + ph, T, { ...o, shop: false, style: 'solid', frame: o.frame.map((v) => v * 0.9), fh: 4, pw: 3 }, !!t.r);
      cap(A, insetPts(P, 0.35), y1 + ph, T, { ...o, roofCol: o.frame.map((v) => v * 0.8) });
    }
    if (ti === 0 && footprints) footprints.push({ pts: P.map(T), name: b.name, g: b.g, h: t.h, base, shop: o.shop });
    y = y1;
  });
  // plant room + crown
  const top = y;
  if (b.plant !== false && !b.tiers[b.tiers.length - 1].slope) {
    const last = b.tiers[b.tiers.length - 1];
    const pw = (last.w || last.r * 1.4 || 20) * 0.45, pd = (last.d || last.r * 1.4 || 20) * 0.4;
    const P = ensureCCW(rectPts(pw, pd));
    const o = { pw: 3, fh: 4, style: 'solid', seed: 3, base, frame: [0.45, 0.45, 0.44], glass: [0, 0, 0], roofCol: [0.3, 0.3, 0.3] };
    walls(A, P, top, top + 4.5, T, o, false); cap(A, P, top + 4.5, T, o);
  }
  // roof clutter on flat roofs: plant boxes, a lift overrun, louvred AC blocks and (tall towers) a comms mast, so
  // the skyline reads as a jagged working roofscape rather than clean prisms
  { const last = b.tiers[b.tiers.length - 1];
    if (!last.slope && top - base > 9 && b.roofClutter !== false) {
      let LP = last.pts ? last.pts : last.r ? circlePts(last.r, 16) : rectPts(last.w, last.d);
      if (last.off) LP = LP.map((p) => [p[0] + last.off[0], p[1] + last.off[1]]);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of LP) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const ar = Math.abs(area(LP)), inside = (x, z) => { let c = false; for (let i = 0, j = LP.length - 1; i < LP.length; j = i++) if ((LP[i][1] > z) !== (LP[j][1] > z) && x < ((LP[j][0] - LP[i][0]) * (z - LP[i][1])) / (LP[j][1] - LP[i][1]) + LP[i][0]) c = !c; return c; };
      let sd = ((b.seed ?? 1) * 9301 + 49297) % 233280; const rnd = () => (sd = (sd * 9301 + 49297) % 233280) / 233280;
      const n = Math.min(7, Math.max(1, Math.floor(ar / 220)));
      const greys = [[0.52, 0.52, 0.5], [0.62, 0.62, 0.6], [0.4, 0.41, 0.42], [0.7, 0.69, 0.66]];
      for (let i = 0, tries = 0; i < n && tries < 40; tries++) {
        const w = 1.6 + rnd() * 3.6, d = 1.4 + rnd() * 3.0, h = 1.1 + rnd() * (top - base > 60 ? 3.2 : 1.8);
        const cx = x0 + (x1 - x0) * (0.18 + 0.64 * rnd()), cz = z0 + (z1 - z0) * (0.18 + 0.64 * rnd());
        if (!inside(cx - w / 2 - 1, cz - d / 2 - 1) || !inside(cx + w / 2 + 1, cz + d / 2 + 1) || !inside(cx - w / 2 - 1, cz + d / 2 + 1) || !inside(cx + w / 2 + 1, cz - d / 2 - 1)) continue;
        const P = ensureCCW(rectPts(w, d)).map((p) => [p[0] + cx, p[1] + cz]);
        const col = greys[Math.floor(rnd() * greys.length)];
        const o = { pw: 0.6 + rnd() * 0.6, fh: 1.2, style: 'solid', seed: 11 + i, base, frame: col, glass: [0, 0, 0], roofCol: col.map((v) => v * 0.85) };
        walls(A, P, top, top + h, T, o, false); cap(A, P, top + h, T, o); i++;
      }
      if (top - base > 80 && ar > 400) {   // tall towers: a big screened plant-room crown (6-9 m) reads at skyline distance
        const w = (x1 - x0) * 0.5, d = (z1 - z0) * 0.45, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, h = 6 + rnd() * 3;
        if (inside(cx - w / 2, cz - d / 2) && inside(cx + w / 2, cz + d / 2) && inside(cx - w / 2, cz + d / 2) && inside(cx + w / 2, cz - d / 2)) {
          const P = ensureCCW(rectPts(w, d)).map((p) => [p[0] + cx, p[1] + cz]);
          const o = { pw: 0.5, fh: 1.0, style: 'solid', seed: 31, base, frame: (b.frame || [0.4, 0.4, 0.4]).map((v) => Math.min(0.6, v * 1.05)), glass: [0, 0, 0], roofCol: [0.3, 0.3, 0.3] };
          walls(A, P, top, top + h, T, o, false); cap(A, P, top + h, T, o);
        }
      }
      if (top - base > 100 && !b.mast && ar > 300) {   // comms mast + dish frame on the tallest
        const mx = (x0 + x1) / 2 + (x1 - x0) * 0.2, mz = (z0 + z1) / 2;
        for (let i = 0; i < 4; i++) { const r0 = 0.6 * (1 - i * 0.22), y0 = top + 4.5 + i * 4; const P0 = ensureCCW(rectPts(r0 * 2, r0 * 2)).map((p) => [p[0] + mx, p[1] + mz]);
          walls(A, P0, y0, y0 + 4, T, { pw: 1, fh: 2, style: 'solid', seed: 9, base, frame: [0.62, 0.62, 0.64], glass: [0, 0, 0] }, false); }
      }
    }
  }
  if (b.mast) { // communications mast / spire: tapered square section
    const [mh, mr] = b.mast; const segs = 6;
    for (let i = 0; i < segs; i++) {
      const r0 = mr * (1 - i / segs * 0.85), r1 = mr * (1 - (i + 1) / segs * 0.85);
      const y0 = top + (mh * i) / segs, y1 = top + (mh * (i + 1)) / segs;
      const P0 = ensureCCW(rectPts(r0 * 2, r0 * 2));
      walls(A, P0, y0, y1, T, { pw: 1, fh: 2, style: 'solid', seed: 9, base, frame: [0.6, 0.6, 0.62], glass: [0, 0, 0] }, false);
    }
  }
  return top;
}
function insetPts(P, d) {
  const n = P.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = P[(i - 1 + n) % n], p = P[i], b = P[(i + 1) % n];
    const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;
    let dx = cx - p[0], dz = cz - p[1]; const l = Math.hypot(dx, dz) || 1;
    // move toward centroid direction approx
    out.push([p[0] + (dx / l) * d, p[1] + (dz / l) * d]);
  }
  return out;
}

// ---------------------------------------------------------------- the skyline
// Perth's CBD reads as deep blue/blue-grey reflective glass (photo-matched); frames are mid-grey, not white
const GL = {
  silver: [0.16, 0.18, 0.21], blue: [0.08, 0.11, 0.16], green: [0.10, 0.17, 0.15], grey: [0.14, 0.16, 0.19],
  bronze: [0.22, 0.17, 0.12], clear: [0.13, 0.19, 0.25], dark: [0.07, 0.09, 0.11], teal: [0.09, 0.17, 0.20],
};
const FR = { white: [0.34, 0.35, 0.36], alu: [0.36, 0.38, 0.4], lightAlu: [0.42, 0.44, 0.45], dark: [0.12, 0.12, 0.13], bronze: [0.33, 0.28, 0.23],
  granite: [0.36, 0.28, 0.24], sandstone: [0.50, 0.40, 0.29], cream: [0.46, 0.43, 0.38], precast: [0.34, 0.33, 0.31] };

export const NAMED = [
  // ---- Elizabeth Quay (positions from OSM; podiums are the mapped footprints, towers raked with the city grid)
  { name: 'Ritz-Carlton Perth', x: 211, z: -112, rot: 0.358, podium: 13, style: 'resi', pw: 1.6, fh: 3.5, frame: FR.white, glass: GL.clear, seed: 11, tiers: [
    { w: 34, d: 24, cr: 4, cseg: 3, h: 103, pw: 1.9 }] },
  { name: 'The Towers at Elizabeth Quay', x: 158, z: -52, rot: 0.358, podium: 12, style: 'resi', pw: 1.5, fh: 3.2, frame: FR.white, glass: GL.teal, seed: 12, tiers: [
    { r: 15.5, h: 84, seg: 36 }] },
  { name: 'One The Esplanade (Chevron)', x: 231, z: -221, rot: 0.358, podium: 12, style: 'fins', pw: 1.5, fh: 4.2, frame: FR.white, glass: GL.clear, seed: 13, tiers: [
    { w: 44, d: 34, cr: 3, h: 133 }] },
  { name: 'Nine The Esplanade', x: 100, z: -257, rot: 0.358, podium: 10, style: 'curtain', pw: 1.25, fh: 4.0, frame: FR.alu, glass: GL.grey, seed: 14, tiers: [
    { w: 44, d: 32, cr: 2, h: 82 }] },
  { name: 'EQ West South', x: -52, z: -92, rot: 0.358, podium: 16, style: 'resi', pw: 1.5, fh: 3.25, frame: FR.alu, glass: GL.grey, seed: 15, tiers: [
    { w: 32, d: 29, cr: 7, h: 182 }] },
  { name: 'EQ West North', x: -40, z: -150, rot: 0.358, podium: 16, style: 'resi', pw: 1.5, fh: 3.25, frame: FR.alu, glass: GL.teal, seed: 16, tiers: [
    { w: 30, d: 27, cr: 6, h: 100 }] },
  // ---- civic / transport
  { name: 'Elizabeth Quay Station', x: -63, z: -234, rot: 0.36, style: 'curtain', pw: 2, fh: 7, frame: FR.alu, glass: GL.clear, plant: false, seed: 17, tiers: [{ w: 22, d: 12, h: 7 }] },
  { name: 'Perth Convention and Exhibition Centre', x: -192, z: -266, osmOnly: 20, style: 'ribbon', pw: 2.5, fh: 7, frame: [0.48, 0.49, 0.5], glass: GL.dark, plant: false, seed: 18, tiers: [{ w: 10, d: 10, h: 1 }] },
  { name: 'Supreme Court', x: 300, z: -150, osmOnly: 15, style: 'punched', pw: 3.2, fh: 5, frame: FR.sandstone, glass: GL.dark, plant: false, seed: 19, tiers: [{ w: 64, d: 30, h: 15 }] },
  // ---- St Georges Terrace / CBD core
  { name: 'Brookfield Place Tower 2', x: -96, z: -438, rot: 0.358, style: 'curtain', pw: 1.5, fh: 4.2, frame: FR.alu, glass: GL.silver, seed: 20, tiers: [{ w: 54, d: 42, h: 68 }] },
  { name: 'Brookfield Place', x: -96, z: -494, rot: 0.358, style: 'fins', pw: 2.2, fh: 4.1, frame: FR.white, glass: GL.blue, seed: 21, plant: false, tiers: [
    { w: 56, d: 30, h: 190 }, { w: 50, d: 24, h: 204, style: 'fins', pw: 3.2 }] },
  { name: 'Central Park', x: -24, z: -618, rot: 0.358, style: 'curtain', pw: 1.5, fh: 3.9, frame: FR.alu, glass: GL.silver, seed: 22, mast: [36, 2.2], tiers: [
    { pts: [[-19, -19], [19, -19], [30, 0], [19, 19], [-19, 19], [-30, 0]], h: 122 },
    { pts: [[-17, -17], [17, -17], [25, 0], [17, 17], [-17, 17], [-25, 0]], h: 168 },
    { pts: [[-14, -14], [14, -14], [19, 0], [14, 14], [-14, 14], [-19, 0]], h: 205 },
    { w: 20, d: 20, h: 226, style: 'fins', pw: 2.4 }] },
  { name: '108 St Georges Terrace (Palace Tower)', x: 115, z: -534, rot: 0.358, style: 'ribbon', pw: 1.6, fh: 3.6, frame: FR.lightAlu, glass: GL.green, seed: 23, plant: false, mast: [48, 1.1], tiers: [
    { pts: [[-26, 15], [26, 15], [4, -26], [-4, -26]], h: 160 }, { pts: [[-24, 13], [24, 13], [3, -23], [-3, -23]], h: 168, slope: { axis: 'z', k: -0.35 }, noCap: false }] },
  { name: 'Allendale Square', x: 218, z: -412, rot: 0.358 + Math.PI / 4, style: 'ribbon', pw: 1.4, fh: 3.7, frame: FR.bronze, glass: GL.bronze, seed: 24, tiers: [
    { pts: [[-18, -18], [-6, -14], [6, -18], [18, -18], [14, -6], [18, 6], [18, 18], [6, 14], [-6, 18], [-18, 18], [-14, 6], [-18, -6]], h: 132 }] },
  { name: 'Exchange Plaza', x: 192, z: -300, rot: 0.358, style: 'curtain', pw: 1.5, fh: 3.6, frame: FR.alu, glass: GL.blue, seed: 25, tiers: [
    { w: 44, d: 34, h: 30, style: 'curtain', fh: 3.2 }, { w: 40, d: 32, h: 124 }, { w: 34, d: 28, h: 136 }, { w: 26, d: 22, h: 146 }] },
  { name: 'QV1', x: -330, z: -566, rot: 0.358, style: 'punched', pw: 1.8, fh: 3.8, frame: FR.granite, glass: GL.dark, seed: 26, tiers: [{ w: 42, d: 42, cr: 5, h: 163 }] },
  { name: '240 St Georges Terrace', x: -262, z: -548, rot: 0.358, style: 'curtain', pw: 1.5, fh: 3.8, frame: FR.alu, glass: GL.grey, seed: 27, tiers: [{ w: 44, d: 34, h: 137 }] },
  { name: 'Capital Square', x: -206, z: -406, rot: 0.358, style: 'fins', pw: 1.6, fh: 3.9, frame: FR.white, glass: GL.teal, seed: 28, tiers: [{ w: 44, d: 36, cr: 4, h: 150 }] },
  { name: 'St Martins Tower', x: 420, z: -478, rot: 0.358, style: 'ribbon', pw: 1.5, fh: 3.6, frame: FR.precast, glass: GL.dark, seed: 29, tiers: [{ w: 34, d: 34, h: 132 }, { r: 14, h: 140, style: 'curtain' }] },
  { name: '140 St Georges Terrace', x: 60, z: -566, rot: 0.358, style: 'punched', pw: 1.6, fh: 3.7, frame: FR.precast, glass: GL.dark, seed: 30, tiers: [{ w: 38, d: 30, h: 131 }] },
  { name: '221 St Georges Terrace', x: -190, z: -496, rot: 0.358, style: 'curtain', pw: 1.5, fh: 3.6, frame: FR.alu, glass: GL.blue, seed: 31, tiers: [{ w: 36, d: 30, h: 110 }] },
  { name: 'Governor Stirling Tower', x: -146, z: -566, rot: 0.358, style: 'ribbon', pw: 1.5, fh: 3.6, frame: FR.precast, glass: GL.dark, seed: 32, tiers: [{ w: 34, d: 30, h: 110 }] },
  { name: '100 St Georges Terrace', x: 300, z: -526, rot: 0.358, style: 'curtain', pw: 1.5, fh: 3.8, frame: FR.alu, glass: GL.clear, seed: 33, tiers: [{ w: 36, d: 30, h: 103 }] },
  { name: 'Westralia Square', x: 30, z: -470, rot: 0.358, style: 'curtain', pw: 1.5, fh: 3.8, frame: FR.alu, glass: GL.teal, seed: 34, tiers: [{ w: 40, d: 34, h: 140 }] },
  { name: 'Woodside Plaza', x: -40, z: -440, rot: 0.358, style: 'fins', pw: 1.5, fh: 3.8, frame: FR.alu, glass: GL.silver, seed: 35, tiers: [{ w: 32, d: 28, h: 96 }] },
];

// South Perth (Mill Point Road): 1960s-2020s residential towers, white render + balconies; Civic Heart (37 fl, 147.5 m)
export const SOUTH_PERTH = [
  { name: 'Civic Heart', x: -440, z: 1515, style: 'resi', pw: 1.6, fh: 3.2, frame: FR.white, glass: GL.grey, seed: 50, tiers: [{ w: 44, d: 36, h: 12, style: 'curtain' }, { w: 30, d: 26, cr: 6, h: 147 }] },
];
// Every building comes from the OpenStreetMap API: footprint (or building:part rings for stepped towers), height /
// min_height, levels, type, colour. Missing heights: levels × 3.3 m, else a guess from the building type and place.
const NAMED_STYLE = [
  [/Central Park/, { glass: [0.06, 0.08, 0.11], frame: FR.alu, style: 'curtain', mast: [36, 2.2] }],
  [/Palace Tower|108 St Georges/, { glass: GL.green, frame: FR.lightAlu, style: 'ribbon', mast: [48, 1.1] }],
  [/BHP|Brookfield/, { glass: GL.blue, frame: [0.20, 0.21, 0.22], style: 'fins' }],
  [/QV1/, { style: 'punched', frame: FR.granite, glass: GL.dark }],
  [/Exchange Tower/, { glass: GL.blue, frame: FR.alu, style: 'curtain' }],
  [/Martin/, { style: 'ribbon', frame: FR.precast, glass: GL.dark }],
  [/Allendale/, { style: 'ribbon', frame: FR.bronze, glass: GL.bronze }],
  [/Ritz-Carlton/, { style: 'resi', frame: FR.white, glass: GL.clear }],
  [/Towers @ Elizabeth/, { style: 'resi', frame: FR.white, glass: GL.teal }],
  [/Chevron/, { style: 'fins', frame: FR.white, glass: GL.clear }],
  [/EQ West/, { style: 'resi', frame: FR.alu, glass: GL.grey }],
  [/Mia Yellagonga/, { style: 'fins', frame: FR.white, glass: GL.teal }],
  [/Justice Centre/, { style: 'fins', frame: FR.white, glass: GL.clear }],
  [/Westin|Parmelia|Quadrant/, { style: 'curtain', frame: FR.alu, glass: GL.grey }],
  [/240 St Georges/, { style: 'curtain', frame: FR.alu, glass: GL.grey }],
  [/140 St Georges/, { style: 'punched', frame: FR.precast, glass: GL.dark }],
  [/Bankwest/, { style: 'curtain', frame: FR.alu, glass: GL.green }],
];
// Elizabeth Quay, photo/text-matched (2026): the Ritz-Carlton (28 fl, 103 m) and The Towers (28 fl, 93 m) are curved
// "sibling" towers in pink / rose-gold mirrored glass over a Kimberley-sandstone podium; One The Esplanade (Chevron,
// 29 fl, 133 m) is a glass curtain wall on a light GRC podium; Nine The Esplanade (19 fl) has fluted external aluminium
// mullions; EQ West (52 + 25 fl) is still being finished. Keyed by OSM building id; tower parts carry a height.
const SANDSTONE = [0.52, 0.29, 0.17];
const RITZ_OUTLINE = [[251.0, -135.1], [226.6, -81.2], [190.3, -97.5], [176.3, -100.5], [178.0, -108.8], [179.5, -108.4], [183.6, -128.2], [185.8, -127.7], [189.6, -145.8], [196.0, -159.9]];   // OSM 'The Ritz-Carlton' (its podium parts carry no name)   // Kimberley sandstone (warm ochre-red)
const OSM_FIX = {
  // Ritz-Carlton: highly reflective dark glass (reads deep sky-blue from the river, bronze at sunset) on a podium of dark
  // bronze framing with timber screens (photo: Commons 'Ritz-Carlton Perth from the river')
  w843411863: (b) => (b.h ? { h: 103, fh: 3.65, pw: 1.3, style: 'curtain', glass: [0.11, 0.14, 0.2], frame: [0.2, 0.2, 0.22] } : { style: 'fins', frame: [0.05, 0.036, 0.026], glass: GL.bronze, pw: 1.2, fh: 4.4 }),
  w1122262507: (b) => (b.h ? { h: 93, fh: 3.3, pw: 1.3, style: 'curtain', glass: [0.12, 0.15, 0.2], frame: [0.22, 0.22, 0.24] } : { style: 'punched', frame: SANDSTONE, glass: GL.dark, pw: 5.5, fh: 4.2 }),
  w1134731944: () => ({ style: 'curtain', glass: [0.10, 0.14, 0.19], frame: [0.46, 0.48, 0.50], pw: 1.5, fh: 4.4 }),
  w1134731945: () => ({ h: 15, style: 'punched', frame: [0.58, 0.56, 0.52], glass: GL.dark, pw: 3.0, fh: 4.6 }),
  w1566514457: () => ({ h: 82, name: 'Nine The Esplanade', style: 'fins', frame: [0.56, 0.57, 0.58], glass: [0.12, 0.17, 0.22], pw: 1.5, fh: 4.1 }),
  w1446272993: () => ({ h: 110.5, name: 'Equus', style: 'resi', frame: [0.50, 0.50, 0.49], glass: [0.12, 0.16, 0.20], pw: 1.5, fh: 3.4 }),   // 580 Hay St, 27 floors (CTBUH); untagged in OSM
  w1460944447: (b) => (b.h ? { style: 'resi', frame: [0.44, 0.45, 0.46], glass: [0.11, 0.15, 0.19], pw: 1.5, fh: b.h / b.lv } : null),
  // South Perth, Mends St / Mill Point Rd. Civic Heart (Finbar): the tall tower is 37 storeys, 147.5 m, white frame and glass
  // balconies; its 20-storey sibling (OSM 'Mends Tower') rises beside it
  w1178701732: () => ({ h: 147.5, style: 'resi', frame: FR.white, glass: GL.grey, pw: 1.6, fh: 3.85 }),
  w1178701731: () => ({ h: 74, style: 'resi', frame: FR.white, glass: GL.teal, pw: 1.6, fh: 3.5 }),
  // Windsor Hotel (1898, J.J. Talbot Hobbs, Federation Filigree): two storeys of tuck-pointed red brick (Flemish bond); its cast-iron
  // verandah wraps both street fronts (mends.js). The parapet stands clear of the verandah roof for the name
  w167089595: () => ({ h: 10.4, style: 'punched', frame: [0.22, 0.075, 0.042], glass: [0.05, 0.05, 0.05], pw: 2.6, fh: 5.2, shop: false }),   // two 5.2 m storeys: no half row of windows in the parapet
  // BP Mends St: the console shop beside the forecourt (the canopy itself is built in mends.js)
  w167089603: () => ({ h: 4.6, style: 'curtain', frame: [0.62, 0.64, 0.62], glass: GL.clear, pw: 2.2, fh: 4.6, shop: false }),
  // Old South Perth Post Office (1900) and the Historical Society: single-storey brick
  w167089596: () => ({ h: 6.2, style: 'punched', frame: [0.38, 0.17, 0.1], glass: GL.dark, pw: 2.4, fh: 4.0, shop: false }),
};
// Mends Street, the jetty to Mill Point Rd: a strip of one- and two-storey shops (OSM leaves most untagged), painted render in
// whites, greys, sand and charcoal; every one has a shopfront and awning (streetlife.js) and a named sign (mends.js)
const MENDS_ST = [[-252.3, 1373.9], [-257.5, 1382.9], [-281.5, 1420.2], [-315.6, 1473.2], [-328, 1492.3], [-342.4, 1514.1], [-344.9, 1518]];
export function distToLine(x, z, P) { let d = 1e9; for (let i = 0; i < P.length - 1; i++) { const p = P[i], q = P[i + 1], vx = q[0] - p[0], vz = q[1] - p[1], l2 = vx * vx + vz * vz || 1,
  t = Math.max(0, Math.min(1, ((x - p[0]) * vx + (z - p[1]) * vz) / l2)); d = Math.min(d, Math.hypot(p[0] + vx * t - x, p[1] + vz * t - z)); } return d; }
const MENDS_RENDER = [[0.6, 0.58, 0.54], [0.5, 0.5, 0.49], [0.54, 0.47, 0.37], [0.15, 0.15, 0.16], [0.62, 0.6, 0.57], [0.34, 0.37, 0.33], [0.44, 0.24, 0.15]];
const MENDS_SKIP = new Set(['w167089599']);   // BP forecourt canopy (an open roof on columns, built in mends.js)
const NAMED_COL = { white: [0.46, 0.46, 0.45], grey: [0.45, 0.45, 0.45], gray: [0.45, 0.45, 0.45], silver: [0.6, 0.62, 0.64], brown: [0.32, 0.22, 0.15], beige: [0.66, 0.58, 0.45], tan: [0.62, 0.5, 0.36],
  red: [0.5, 0.16, 0.1], yellow: [0.72, 0.6, 0.3], cream: [0.6, 0.56, 0.47], black: [0.08, 0.08, 0.08], blue: [0.15, 0.25, 0.45], green: [0.2, 0.32, 0.22], orange: [0.7, 0.35, 0.15], sandstone: FR.sandstone };
function osmColour(c) {
  if (!c) return null; c = c.trim().toLowerCase();
  if (NAMED_COL[c]) return NAMED_COL[c];
  const m = c.match(/^#?([0-9a-f]{6})$/); if (!m) return null;
  const v = parseInt(m[1], 16), lin = (x) => Math.min(0.48, Math.pow(x / 255, 2.2));   // no paper-white cladding
  return [lin((v >> 16) & 255), lin((v >> 8) & 255), lin(v & 255)];
}
const HOUSE = /^(house|detached|semidetached_house|terrace|bungalow|garage|garages|shed|hut|carport|roof)$/;
export function osmBuildings(rng) {
  const out = [];
  const CBD = [20, -540];
  // tallest part per OSM building group gets the named crown / mast
  const tallest = new Map();
  for (const b of OSM_BUILDINGS) { const h = b.h || (b.lv || 0) * 3.1; const t = tallest.get(b.g); if (!t || h > t) tallest.set(b.g, h); }
  // drop geometry that would z-fight: (1) a building outline whose area is covered by building:parts (OSM renders the
  // parts instead), (2) exact duplicate footprints
  const cen = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
  const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const partC = OSM_BUILDINGS.filter((b) => b.part).map((b) => cen(b.p));
  const seenRing = new Set();
  const LIST = OSM_BUILDINGS.filter((b) => {
    const key = b.p.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).sort().join(';') + '|' + (b.mh || 0);
    if (seenRing.has(key)) return false; seenRing.add(key);
    if (/^Mister Walker$/.test(b.n || '')) return false;   // modelled by hand in landmarks.js (Mends Street Jetty)
    if (MENDS_SKIP.has(b.g)) return false;
    if (b.part || b.keep) return true;   // keep: outlines restored because their parts cover only a sliver (tools/osm/restore_outlines.py)
    let xa = 1e9, xb = -1e9, za = 1e9, zb = -1e9; for (const q of b.p) { xa = Math.min(xa, q[0]); xb = Math.max(xb, q[0]); za = Math.min(za, q[1]); zb = Math.max(zb, q[1]); }
    return !partC.some(([x, z]) => x > xa && x < xb && z > za && z < zb && inPoly(x, z, b.p));
  });
  for (const b of LIST) {
    const ring = b.p; let cx = 0, cz = 0; for (const p of ring) { cx += p[0]; cz += p[1]; } cx /= ring.length; cz /= ring.length;
    let area = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) area += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]); area = Math.abs(area) / 2;
    const r = () => rng();
    const sp = cz > 450, type = b.b || 'yes';
    // levels → height: offices ~3.7 m floor-to-floor (QV1 163 m / 44, Exchange Plaza 146 m / 40), apartments and hotels ~3.1 m
    const flr = /apartments|residential|hotel|dormitory|house|terrace/.test(type) ? 3.1 : 3.6;
    let h = b.h || (b.lv ? b.lv * flr + (b.lv > 3 ? 1.5 : 0.6) : 0);
    if (!h) {
      if (HOUSE.test(type) || (sp && area < 330)) h = type === 'garage' || type === 'shed' || type === 'carport' ? 2.6 : 4.5 + r() * 2.5;
      else if (sp) h = 7 + r() * 8;
      else { const d = Math.hypot((cx - CBD[0]) * 0.8, cz - CBD[1]); h = area < 160 ? 7 + r() * 6 : 9 + r() * 14 + Math.exp(-d / 300) * r() * 40; }
    }
    // buildings standing over the river are jetty kiosks, cafes and ticket offices on the piers (Barrack Street
    // jetties): one storey, two at most, never 4-5 storey blocks rising out of the water
    if (!b.h) { let wet = 0; for (const p of ring) if (!isLand(p[0], p[1])) wet++; if (!isLand(cx, cz)) wet += 2; const wf = wet / (ring.length + 2); if (wf > 0.5) h = Math.min(h, 5.2 + r() * 1.2); else if (wf > 0.25) h = Math.min(h, 8.5); }
    const mh = Math.min(b.mh || 0, h - 1);
    let style, frame, glass, pw = 1.5, fh = 3.4;
    const tallish = h > 28;
    if (HOUSE.test(type) || (h < 8 && sp)) { style = 'punched'; frame = [0.72 + r() * 0.1, 0.6 + r() * 0.1, 0.5]; glass = GL.dark; pw = 2.4; fh = 3.0; }
    else if (/apartments|residential|hotel|dormitory/.test(type)) { style = tallish ? 'resi' : 'punched'; const tn = 0.36 + r() * 0.12; frame = [tn, tn * 0.98, tn * 0.93]; glass = [GL.grey, GL.teal, GL.clear][(r() * 3) | 0]; fh = 3.1; }
    else if (/church|cathedral|chapel|civic|public|government|courthouse/.test(type)) { style = 'punched'; frame = FR.sandstone; glass = GL.dark; pw = 3; fh = 4.5; }
    else if (/train_station|transportation|retail|supermarket/.test(type)) { style = 'curtain'; frame = FR.alu; glass = GL.clear; pw = 2; fh = 4.5; }
    else if (tallish) { style = ['curtain', 'curtain', 'fins', 'ribbon', 'punched', 'ribbon'][(r() * 6) | 0]; frame = [FR.alu, FR.dark, FR.lightAlu, FR.white, FR.precast, FR.cream, FR.sandstone][(r() * 7) | 0]; glass = [GL.blue, GL.blue, GL.silver, GL.grey, GL.teal, GL.bronze, GL.green, GL.dark][(r() * 8) | 0]; pw = 1.3 + r() * 1.0; fh = 3.6 + r() * 0.5; }
    else { style = ['punched', 'ribbon', 'curtain'][(r() * 3) | 0]; frame = [FR.cream, FR.sandstone, FR.precast, FR.alu][(r() * 4) | 0]; glass = GL.dark; pw = 1.8 + r(); fh = 3.6; }
    const nm = b.n && NAMED_STYLE.find(([re]) => re.test(b.n));
    let mast = null;
    if (nm) { style = nm[1].style || style; frame = nm[1].frame || frame; glass = nm[1].glass || glass; if (nm[1].mast && h >= (tallest.get(b.g) || 0) - 0.1) mast = nm[1].mast; }
    const col = osmColour(b.col); if (col) frame = col;
    const fx = OSM_FIX[b.g]?.(b); let name = b.n || 'osm';
    if ((/Ritz-Carlton/.test(b.n || '') || inPoly(cx, cz, RITZ_OUTLINE)) && h < 30) { style = 'fins'; frame = [0.05, 0.036, 0.026]; glass = GL.bronze; pw = 1.2; fh = 4.4; }   // dark bronze + timber-screened podium (photos)
    const mendsShop = sp && !b.part && !b.h && !mh && cz > 1365 && cz < 1560 && distToLine(cx, cz, MENDS_ST) < 46 && !HOUSE.test(type) && !/apartments|residential|construction/.test(type) && area > 60;
    if (mendsShop) {
      h = b.lv ? b.lv * 3.7 + 0.8 : area > 1400 ? 8.6 : area > 500 ? (r() < 0.5 ? 8.4 : 5.4) : 5.0 + r() * 0.8;
      style = 'punched'; frame = MENDS_RENDER[(r() * MENDS_RENDER.length) | 0]; glass = GL.dark; pw = 2.0 + r() * 0.8; fh = 3.7;
    }
    if (fx) { if (fx.h) h = fx.h; style = fx.style || style; frame = fx.frame || frame; glass = fx.glass || glass; pw = fx.pw || pw; fh = fx.fh || fh; if (fx.name) name = fx.name; }
    let pts = ring.map((p) => [p[0] - cx, p[1] - cz]);
    // a building drawn inside another (tower on its podium, tagged as two buildings): pull its walls 0.25 m in so the
    // shared edges don't z-fight
    const insD = b.ins || 0;
    if (insD) pts = pts.map(([x, z]) => { const l = Math.hypot(x, z) || 1, k = Math.max(0.2, 1 - insD / l); return [x * k, z * k]; });
    let ground = 1e9; for (const p of ring) ground = Math.min(ground, heightAt(p[0], p[1]));
    const shop = fx && fx.shop === false ? false : mendsShop || (!inPoly(cx, cz, RITZ_OUTLINE) && !mh && !(HOUSE.test(type) || (h < 8 && sp) || /church|cathedral|chapel|civic|public|government|courthouse|parking|garage|shed|roof|service|industrial/.test(type)) && area > 120);
    let tiers = [{ pts, h: h - mh, parapet: h > 12 ? undefined : 0 }];
    // podium + set-back tower: big-footprint towers get a 3-5 storey podium on the full plot and the shaft inset
    // 3.5-6 m (simple, near-convex outlines only); a third of the tallest also step in again near the top
    if (!mh && !b.part && h > 45 && area > 900 && pts.length <= 10) {
      const ins = Math.min(6, 3.5 + area / 2000), inner = insetPts(ensureCCW(pts), ins), ai = Math.abs(polyArea(inner));
      if (ai > area * 0.42) {
        const podH = Math.round((12 + (Math.abs(cx * 7 + cz * 3) % 9)) * 10) / 10;
        tiers = [{ pts, h: podH, parapet: 1.1, style: style === 'resi' ? 'punched' : style === 'curtain' ? 'ribbon' : style }, { pts: inner, h: h - mh }];
        if (h > 110 && (Math.abs(cx + cz) % 3) < 1) { const top = insetPts(inner, 3); if (Math.abs(polyArea(top)) > ai * 0.5) { tiers[1].h = Math.round((h - mh) * 0.78); tiers.push({ pts: top, h: h - mh }); } }
      }
    }
    out.push({ name, g: b.g, x: cx, z: cz, base: ground - 0.3 + mh, style, pw, fh, frame, glass, seed: 200 + out.length, shop,
      plant: h > 40 && !mast && !b.part, mast, tiers });
  }
  return out;
}
// Mends Street infill: OSM maps only some of the strip's buildings, but both sides are a continuous row of shops from the
// Esplanade to Mill Point Rd. Free frontage (no mapped building within 9.4-22 m of the centreline, clear of side streets)
// gets one- and two-storey shops on 7-13 m lots, 14-17 m deep, built on the same 9.4 m building line as the mapped ones.
export function mendsInfill(all, rng) {
  const polys = all.filter((b) => b.z > 1300 && b.z < 1620).map((b) => b.tiers[0].pts.map((p) => [p[0] + b.x, p[1] + b.z]));
  const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const others = ROADS.filter((r) => r.street !== 'Mends Street' && r.pts.some((p) => Math.hypot(p[0] + 300, p[1] - 1450) < 200));
  const roadClear = (x, z) => others.every((r) => distToLine(x, z, r.pts) > r.w / 2 + 3.5);
  const out = [], LINE = 9.4;
  for (let si = 1; si < MENDS_ST.length - 2; si++) {
    const a = MENDS_ST[si], b = MENDS_ST[si + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    for (const side of [-1, 1]) {
      const nx = dz * side, nz = -dx * side;
      const blocked = (t, o) => { const x = a[0] + dx * t + nx * o, z = a[1] + dz * t + nz * o; return !isLand(x, z) || !roadClear(x, z) || polys.some((P) => inPoly(x, z, P)); };
      const free = (t) => !blocked(t, LINE + 0.6) && !blocked(t, LINE + 6);
      const depthAt = (t) => { for (let o = LINE + 1; o <= LINE + 17; o += 1) if (blocked(t, o)) return o - LINE - 1; return 17; };
      let t = 1;
      while (t < L - 1) {
        if (!free(t)) { t += 1; continue; }
        let t1 = t; while (t1 < L - 1 && free(t1 + 1)) t1 += 1;
        // split the free run into lots
        let u = t; while (t1 - u >= 6) {
          const w = Math.min(t1 - u, t1 - u - (7 + rng() * 6) < 6 ? t1 - u : 7 + rng() * 6), u1 = u + w;
          let D = 17; for (let tt = u; tt <= u1; tt += 1) D = Math.min(D, depthAt(tt)); D = Math.min(D, 13 + rng() * 4);
          if (D < 5.5) { u = u1; continue; }
          const P = [[u, LINE], [u1, LINE], [u1, LINE + D], [u, LINE + D]].map(([tt, o]) => [a[0] + dx * tt + nx * o, a[1] + dz * tt + nz * o]);
          let cx = 0, cz = 0; for (const p of P) { cx += p[0]; cz += p[1]; } cx /= 4; cz /= 4;
          const two = rng() < 0.4, h = two ? 8.2 + rng() * 0.6 : 5.0 + rng() * 0.9;
          let ground = 1e9; for (const p of P) ground = Math.min(ground, heightAt(p[0], p[1]));
          out.push({ name: 'Mends St shops', g: 'mends-infill-' + out.length, x: cx, z: cz, base: ground - 0.3, style: 'punched', pw: 2.0 + rng() * 0.8, fh: 3.7,
            frame: MENDS_RENDER[(rng() * MENDS_RENDER.length) | 0], glass: GL.dark, seed: 900 + out.length, shop: true, plant: false, mast: null,
            tiers: [{ pts: P.map((p) => [p[0] - cx, p[1] - cz]), h, parapet: 0.9 }] });
          polys.push(P); u = u1;
        }
        t = t1 + 1;
      }
    }
  }
  return out;
}
export function create(G, { material }) {
  const rng = rngFrom(4207);
  const footprints = [];
  const chunks = new Map();
  let all = osmBuildings(rng);
  all.push(...mendsInfill(all, rngFrom(615)));
  if (G.params.has('bldmax')) all = all.slice(0, +G.params.get('bldmax'));
  for (const b of all) {
    const key = Math.floor(b.x / 400) + ',' + Math.floor(b.z / 400);
    if (!chunks.has(key)) chunks.set(key, new Acc());
    addBuilding(chunks.get(key), b, footprints);
  }
  const meshes = [];
  for (const [k, A] of chunks) {
    const m = new Mesh(A.geo(), material); m.name = 'towers-' + k; m.castShadow = true; m.receiveShadow = true; meshes.push(m);
  }
  return { meshes, footprints, buildings: all };
}
export { Acc, rectPts, circlePts, walls, cap, ensureCCW, GL, FR, STYLE };
