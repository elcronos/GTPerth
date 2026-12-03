// Mends Street, South Perth: the real places on the strip from the jetty to Mill Point Road.
//  - named shop signs on the shopfront awnings (OpenStreetMap shop / amenity nodes, 2026: The Good Grocer, Priceline,
//    Atomic, La Patisserie, Gogos, Geláre, Roj Kebabs ...). Names are set in plain lettering, not company logos.
//  - the Windsor Hotel (1898, J.J. Talbot Hobbs, Federation Filigree): a two-storey verandah on fine cast-iron posts with
//    iron lace balustrade and frieze along both street fronts (Heritage Council register entry 2392)
//  - the BP service station on the Mill Point Road corner: forecourt canopy (OSM roof outline), pump islands, console
//    shop and the price pylon
//  - three of Mikaela Castledine's meerkats on the long bench outside Southshore, 85 Mends St (the other seven are on
//    the foreshore piazza, landmarks.js)
import { Group, Mesh, BufferGeometry, Float32BufferAttribute, MeshStandardMaterial, Color, CanvasTexture, SRGBColorSpace, RepeatWrapping, DoubleSide, PlaneGeometry } from 'three';
import { Kit } from '../../cookbook/geo/kit.js';
import { heightAt, ROADS, PLACES } from '../../map.js';
import { OSM_BUILDINGS } from '../../osm_data.js';
import { meerkat } from './landmarks.js';
import { distToLine } from './towers.js';

// shops, cafes and bars on or just off Mends St (OSM nodes, projected: x = (lon - 115.85587) * 94430, z = (-31.95922 - lat) * 110950)
// [name, look, x, z]; look picks the sign style
const POIS = [
  ["Miss Chow's", 'chow', -275.6, 1385.7], ['Thai Orchard', 'food', -302.4, 1415.6], ['The Italian', 'italian', -302.0, 1418.1],
  ['THE GOOD GROCER', 'grocer', -375.9, 1418.2], ['Rambla on Swan', 'food', -221.2, 1420.5], ['La Patisserie', 'patis', -306.8, 1426.0],
  ['miso hangry', 'food2', -368.7, 1427.0], ['GOGOS', 'bar', -310.3, 1431.4], ['Priceline Pharmacy', 'priceline', -378.8, 1433.9],
  ['Post Office', 'post', -360.0, 1432.9], ['Yo-Chi', 'yochi', -272.0, 1437.2], ['Beauty On Mends', 'fashion', -348.9, 1438.7],
  ['Pretty Polish Nails', 'fashion2', -365.2, 1441.9], ['MERCHANTS', 'fashion', -341.3, 1443.3], ["Crusso's Hair", 'fashion2', -245.1, 1446.2],
  ['Hair And Soul', 'fashion', -359.1, 1446.5], ['MARIKO TOO', 'fashion', -278.2, 1446.5], ['Pronto Pilates', 'fashion2', -333.7, 1449.4],
  ['Barber Magic', 'barber', -351.7, 1450.8], ['Breeze Living', 'fashion', -249.6, 1452.7], ['BLUE ILLUSION', 'navy', -327.9, 1454.8],
  ['MARIKO', 'fashion', -343.4, 1456.1], ['DECJUBA', 'fashion', -321.9, 1458.6], ['Geláre', 'gelare', -287.3, 1460.0],
  ["Annie's Florist", 'florist', -245.9, 1461.1], ['South Perth Cycles', 'cycles', -333.5, 1462.3], ['INSURGE', 'fashion', -290.7, 1465.2],
  ['ATOMIC', 'atomic', -326.8, 1465.7], ['Qi Massage', 'fashion2', -271.6, 1468.1], ['GAZMAN', 'navy', -299.6, 1470.2],
  ['Mariko Daywear', 'fashion2', -263.6, 1472.9], ['Tommy Bahama', 'fashion', -302.5, 1474.5], ['Hey Bro', 'food2', -255.8, 1478.6],
  ['Mends St Pharmacy', 'pharm', -337.3, 1481.7], ['Mends St News', 'news', -304.6, 1485.3], ['ROJ KEBABS', 'kebab', -309.3, 1491.0],
  ['Yani Thai Spa', 'fashion2', -312.3, 1494.7], ['Mister Pizza', 'pizza', -295.1, 1503.1],
];
// sign looks: [background, text colour, font, accent]
const LOOK = {
  food: ['#1f2b25', '#f1e6cf', 'italic 600 {s}px Georgia, serif', '#c9a35a'], food2: ['#f2eee4', '#1d1d1b', '700 {s}px "Trebuchet MS", sans-serif', '#d0402b'],
  chow: ['#141414', '#e9c46a', '600 {s}px Georgia, serif', '#b8322a'], italian: ['#f4f0e6', '#1f4f33', 'italic 700 {s}px Georgia, serif', '#b8322a'],
  grocer: ['#1f5d3a', '#f4efe0', '800 {s}px "Trebuchet MS", sans-serif', '#e8c547'], patis: ['#f6efe6', '#7a4a33', 'italic 600 {s}px Georgia, serif', '#d9b38c'],
  bar: ['#111111', '#f0d9a0', '800 {s}px "Arial Black", sans-serif', '#c23b22'], priceline: ['#e4007c', '#ffffff', '700 {s}px Arial, sans-serif', '#ffffff'],
  post: ['#dc1928', '#ffffff', '700 {s}px Arial, sans-serif', '#ffffff'], yochi: ['#5b2d82', '#ffffff', '800 {s}px "Trebuchet MS", sans-serif', '#f3a6c8'],
  fashion: ['#f7f6f2', '#141414', '300 {s}px "Helvetica Neue", Arial, sans-serif', '#141414'], fashion2: ['#1c1c1c', '#f2f0ea', '400 {s}px "Helvetica Neue", Arial, sans-serif', '#c8a96a'],
  navy: ['#14233f', '#f4f2ec', '400 {s}px "Helvetica Neue", Arial, sans-serif', '#f4f2ec'], barber: ['#f2efe8', '#a3221e', '700 {s}px Georgia, serif', '#1d3f7a'],
  gelare: ['#f6d7df', '#5a2a33', 'italic 700 {s}px Georgia, serif', '#5a2a33'], florist: ['#e9efe3', '#3e5f33', 'italic 600 {s}px Georgia, serif', '#c46b8a'],
  cycles: ['#e2552b', '#ffffff', '800 {s}px "Trebuchet MS", sans-serif', '#111'], atomic: ['#121212', '#f08a24', '800 {s}px "Arial Black", sans-serif', '#f08a24'],
  pharm: ['#ffffff', '#0b7a3e', '700 {s}px Arial, sans-serif', '#0b7a3e'], news: ['#1a3a78', '#ffffff', '700 {s}px Arial, sans-serif', '#e8c547'],
  kebab: ['#f2c230', '#b2201c', '800 {s}px "Arial Black", sans-serif', '#b2201c'], pizza: ['#b8231f', '#ffffff', 'italic 800 {s}px Georgia, serif', '#f2d27a'],
};
const MENDS = ROADS.find((r) => r.street === 'Mends Street' && r.pts.length > 5)?.pts || [[-252.3, 1373.9], [-344.9, 1518]];
const MILL_PT = [[-458, 1479], [-451, 1483], [-402, 1514], [-372, 1534], [-357, 1543], [-335, 1557], [-288, 1587], [-266, 1602], [-239, 1620]];

const CW = 512, CH = 128;   // sign atlas cell (4:1)
function drawSign(g, x, y, text, look) {
  const [bg, fg, font, acc] = LOOK[look] || LOOK.fashion;
  g.fillStyle = bg; g.fillRect(x, y, CW, CH);
  g.fillStyle = acc; g.fillRect(x, y + CH - 9, CW, 4); g.fillRect(x, y + 5, CW, 2);
  let s = 76; g.font = font.replace('{s}', s); const w = g.measureText(text).width; if (w > CW - 40) { s *= (CW - 40) / w; g.font = font.replace('{s}', s.toFixed(1)); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + CW / 2, y + CH / 2 + 2);
}
function atlas(items) {   // items: [{text, look}] → canvas texture + uv rects
  const cols = 4, rows = Math.ceil(items.length / cols), c = document.createElement('canvas'); c.width = CW * cols; c.height = CH * Math.max(1, rows);
  const g = c.getContext('2d'); const uv = [];
  items.forEach((it, i) => { const x = (i % cols) * CW, y = Math.floor(i / cols) * CH; (it.draw || drawSign)(g, x, y, it.text, it.look);
    uv.push([x / c.width, 1 - (y + CH) / c.height, (x + CW) / c.width, 1 - y / c.height]); });
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return { tex: t, uv };
}
// one quad per sign: centre p, facing n (unit, xz), width w, height h, uv rect
function quads(list) {
  const pos = [], nor = [], uvs = [];
  for (const { p, n, w, h, r } of list) {
    const ex = n[1], ez = -n[0];   // the viewer's right (facing -n), so the text reads left to right from the street
    const c = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => [p[0] + ex * a, p[1] + b, p[2] + ez * a]);
    const U = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...c[i]); nor.push(n[0], 0, n[1]); uvs.push(...U[i]); }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  return g;
}
const ringOf = (id) => OSM_BUILDINGS.find((b) => b.g === id)?.p;
// minimum-area rectangle of a ring: centre, unit axis u (long side), half sizes
function obb(P) {
  let best = null;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.5) continue;
    const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const p of P) { const u = p[0] * ux + p[1] * uz, v = -p[0] * uz + p[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) best = { A, ux, uz, u0, u1, v0, v1 };
  }
  const { ux, uz, u0, u1, v0, v1 } = best, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  let o = { cx: cu * ux - cv * uz, cz: cu * uz + cv * ux, ux, uz, hu: (u1 - u0) / 2, hv: (v1 - v0) / 2 };
  if (o.hv > o.hu) o = { ...o, ux: -uz, uz: ux, hu: o.hv, hv: o.hu };
  return o;
}

export function create(G, { awnings = [], footprints = [], colliders = [], lamps = [] }) {
  const group = new Group(); group.name = 'mends-street';
  const std = (c, r, m = 0, extra = {}) => new MeshStandardMaterial({ color: c, roughness: r, metalness: m, vertexColors: true, ...extra });
  const night = (mat, day, nt) => { (G.nightMats ||= []).push({ mat, day, night: nt }); return mat; };
  const k = new Kit();
  const signs = [], items = [], covers = [];   // covers: [cx, cz, ux, uz, hu, hv] rectangles a helicopter cannot see under
  const addSign = (text, look, p, n, w, h, draw) => { items.push({ text, look, draw }); signs.push({ p, n, w, h, i: items.length - 1 }); };

  // ---------- 1. named signs on the awning fascias
  const mendsAwn = awnings.filter((a) => distToLine(a.mx, a.mz, MENDS) < 26 && a.mz > 1360 && a.mz < 1560);
  const slots = new Map();   // awning → taken positions along it
  for (const [name, look, x, z] of POIS) {
    let best = null;
    for (const a of mendsAwn) {
      const ex = -a.nz, ez = a.nx, fx = a.mx + a.nx * a.depth, fz = a.mz + a.nz * a.depth;   // fascia line
      const t = Math.max(-a.W / 2 + 1.0, Math.min(a.W / 2 - 1.0, (x - fx) * ex + (z - fz) * ez));
      const d = Math.hypot(fx + ex * t - x, fz + ez * t - z); if (d < 34 && (!best || d < best.d)) best = { a, t, d };
    }
    if (!best) continue;
    const { a } = best, taken = slots.get(a) || [];
    let t = best.t; const free = (u) => u >= -a.W / 2 + 0.95 && u <= a.W / 2 - 0.95 && taken.every((v) => Math.abs(v - u) > 1.95);
    if (!free(t)) { let found = null; for (let s = 0.4; s < a.W; s += 0.4) { if (free(t + s)) { found = t + s; break; } if (free(t - s)) { found = t - s; break; } } if (found == null) continue; t = found; }
    taken.push(t); slots.set(a, taken);
    const ex = -a.nz, ez = a.nx, D = a.depth + 0.052;
    addSign(name, look, [a.mx + a.nx * D + ex * t, a.ay - 0.02, a.mz + a.nz * D + ez * t], [a.nx, a.nz], 1.68, 0.42);
  }

  // ---------- 2. Windsor Hotel: two-storey cast-iron verandah along both street fronts
  const lace = (() => {   // iron lace panel: frame rails, a row of quatrefoil circles and S-scrolls (alpha tested)
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 122); g.lineWidth = 3.2;
    for (let i = 0; i < 4; i++) { const cx = 32 + i * 64; g.beginPath(); g.arc(cx, 64, 22, 0, 6.283); g.stroke(); g.beginPath(); g.arc(cx, 64, 9, 0, 6.283); g.stroke();
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { g.beginPath(); g.arc(cx + dx * 15, 64 + dy * 15, 6, 0, 6.283); g.stroke(); }
      g.beginPath(); g.moveTo(cx + 32, 8); g.bezierCurveTo(cx + 12, 30, cx + 52, 98, cx + 32, 120); g.stroke(); }
    const t = new CanvasTexture(c); t.wrapS = RepeatWrapping; t.colorSpace = SRGBColorSpace; return t; })();
  const W = footprints.find((f) => f.g === 'w167089595');
  if (W) {
    const P = W.pts, base = W.base + 0.3; let cx = 0, cz = 0; for (const p of P) { cx += p[0]; cz += p[1]; } cx /= P.length; cz /= P.length;
    const fronts = [];
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 5) continue;
      const tx = (q[0] - p[0]) / len, tz = (q[1] - p[1]) / len, mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; let nx = tz, nz = -tx;
      if ((mx - cx) * nx + (mz - cz) * nz < 0) { nx = -nx; nz = -nz; }
      if (Math.min(distToLine(mx + nx * 3, mz + nz * 3, MENDS), distToLine(mx + nx * 3, mz + nz * 3, MILL_PT)) > 14) continue;
      fronts.push({ mx, mz, nx, nz, len }); covers.push([mx + nx * 1.35, mz + nz * 1.35, -nz, nx, len / 2, 1.35]);
    }
    const D = 2.7, Y1 = 4.15, Y2 = 7.75;   // verandah depth, balcony floor, roof eave
    for (const f of fronts) {
      k.push(f.mx, base, f.mz, Math.atan2(f.nx, f.nz)); const L = f.len + 0.4;
      // balcony floor + timber deck, bull-nosed roof (a curved sheet), posts, lace balustrade and friezes
      k.box(L, 0.22, D, 'windsorTrim', { at: [0, Y1, D / 2], r: 0.01 });
      k.box(L, 0.06, D - 0.05, 'windsorDeck', { at: [0, Y1 + 0.14, D / 2], r: 0 });
      for (let j = 0; j < 4; j++) { const a0 = (j / 4) * Math.PI / 2, a1 = ((j + 1) / 4) * Math.PI / 2, R = 0.7;
        const y0 = Y2 + Math.sin(a0) * R * 0.5, y1 = Y2 + Math.sin(a1) * R * 0.5, z0 = D - R + Math.cos(a0) * R, z1 = D - R + Math.cos(a1) * R;
        k.bar([-L / 2, y0, z0], [-L / 2, y1, z1], 0.03, 0.03, 'windsorRoof', {}); k.push(0, (y0 + y1) / 2, (z0 + z1) / 2, 0, -Math.atan2(y1 - y0, z0 - z1));
        k.box(L, 0.03, Math.hypot(y1 - y0, z1 - z0) + 0.02, 'windsorRoof', { r: 0 }); k.pop(); }
      k.push(0, Y2 + 0.35, (D - 0.7) / 2, 0, -Math.atan2(0.5, D - 0.7)); k.box(L, 0.03, Math.hypot(0.5, D - 0.7) + 0.05, 'windsorRoof', { at: [0, 0, 0], r: 0 }); k.pop();
      const n = Math.max(2, Math.round(L / 2.9));
      for (let j = 0; j <= n; j++) { const t = -L / 2 + 0.2 + (j / n) * (L - 0.4);
        k.cyl(0.075, Y1, 'windsorIron', { at: [t, Y1 / 2, D - 0.12], seg: 8 }); k.cyl(0.065, Y2 - Y1, 'windsorIron', { at: [t, Y1 + (Y2 - Y1) / 2, D - 0.12], seg: 8 });
        k.box(0.16, 0.12, 0.16, 'windsorIron', { at: [t, Y1 - 0.05, D - 0.12], r: 0.01 }); colliders.push({ circle: [f.mx + f.nx * (D - 0.12) - f.nz * t, f.mz + f.nz * (D - 0.12) + f.nx * t, 0.12] }); }
      const panel = (y, h) => { const g = new PlaneGeometry(L - 0.2, h); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (L - 0.2) / (h * 2)); k.add(g, 'lace', { at: [0, y, D - 0.1], occ: false }); };
      panel(Y1 + 0.62, 0.95); panel(Y2 - 0.25, 0.42); panel(Y1 - 0.32, 0.4);
      k.box(L, 0.08, 0.1, 'windsorIron', { at: [0, Y1 + 1.12, D - 0.1], r: 0.01 });   // balcony hand rail
      k.box(L, 0.1, 0.12, 'windsorIron', { at: [0, Y2 - 0.02, D - 0.12], r: 0.01 });   // eaves beam
      // a gable breaks the verandah roof over the entrance on each street front (register entry): a rendered pediment
      { const gw = 3.6, gh = 1.25, z0 = D - 0.02, z1 = D - 0.2, y0 = Y2 + 0.05, P = [];
        for (const z of [z0, z1]) P.push([-gw / 2, y0, z], [gw / 2, y0, z], [0, y0 + gh, z]);
        const tri = [0, 1, 2, 5, 4, 3, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0], pos = [];
        for (const i of tri) pos.push(...P[i]);
        const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); k.add(g, 'windsorTrim', { occ: false });
        k.box(gw + 0.3, 0.16, 0.3, 'windsorTrim', { at: [0, y0 + 0.02, (z0 + z1) / 2], r: 0.02 }); }
      for (let j = 0; j <= n; j++) { const t = -L / 2 + 0.2 + (j / n) * (L - 0.4); k.box(0.2, 0.14, 0.2, 'windsorIron', { at: [t, Y2 - 0.12, D - 0.12], r: 0.02 }); }   // post capitals
      k.pop();
    }
    // the name on the parapet of the longest street front, and the bar sign under the verandah
    const f0 = fronts.sort((a, b) => b.len - a.len)[0];
    if (f0) {
      const nameDraw = (g, x, y) => { g.fillStyle = '#2b3a2e'; g.fillRect(x, y, CW, CH); g.strokeStyle = '#d8c48a'; g.lineWidth = 5; g.strokeRect(x + 6, y + 8, CW - 12, CH - 16);
        g.fillStyle = '#f0e2b8'; g.font = '700 60px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('WINDSOR HOTEL', x + CW / 2, y + CH / 2 + 2); };
      addSign('WINDSOR HOTEL', null, [f0.mx + f0.nx * 0.08, base + 9.25, f0.mz + f0.nz * 0.08], [f0.nx, f0.nz], 5.6, 1.4, nameDraw);
      addSign('Mends Street Bar', 'bar', [f0.mx + f0.nx * 0.1, base + 3.2, f0.mz + f0.nz * 0.1], [f0.nx, f0.nz], 2.4, 0.6);
      k.push(f0.mx, base, f0.mz, Math.atan2(f0.nx, f0.nz)); k.box(f0.len - 1, 0.5, 0.25, 'windsorTrim', { at: [0, 8.55, 0.12], r: 0.02 }); k.pop();   // parapet cornice
    }
  }

  // ---------- 3. BP Mends St: forecourt canopy, pump islands, console shop sign, price pylon
  const canopy = ringOf('w167089599');
  if (canopy) {
    const o = obb(canopy), y = heightAt(o.cx, o.cz), yaw = Math.atan2(o.ux, o.uz);   // local +z along the long side
    const L = o.hu * 2, Wd = o.hv * 2, H = 5.3, F = 0.95; covers.push([o.cx, o.cz, o.ux, o.uz, o.hu, o.hv]);
    k.push(o.cx, y, o.cz, yaw);
    k.box(Wd, 0.35, L, 'bpSoffit', { at: [0, H, 0], r: 0 });
    for (const s of [-1, 1]) { k.box(0.12, F, L + 0.24, 'bpGreen', { at: [s * (Wd / 2 + 0.06), H + 0.1, 0], r: 0.01 }); k.box(Wd + 0.24, F, 0.12, 'bpGreen', { at: [0, H + 0.1, s * (L / 2 + 0.06)], r: 0.01 });
      k.box(0.13, 0.09, L + 0.26, 'bpYellow', { at: [s * (Wd / 2 + 0.065), H - 0.3, 0], r: 0 }); k.box(Wd + 0.26, 0.09, 0.13, 'bpYellow', { at: [0, H - 0.3, s * (L / 2 + 0.065)], r: 0 }); }
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.box(1.4, 0.03, 0.7, 'bpLight', { at: [s * Wd * 0.22, H - 0.19, (i - 1) * L * 0.3], r: 0 });
    const cols = [[-Wd * 0.22, -L * 0.3], [Wd * 0.22, -L * 0.3], [-Wd * 0.22, L * 0.3], [Wd * 0.22, L * 0.3]];
    for (const [cx2, cz2] of cols) { k.box(0.45, H - 0.15, 0.45, 'bpWhite', { at: [cx2, (H - 0.15) / 2, cz2], r: 0.02 }); k.box(0.5, 1.1, 0.5, 'bpGreen', { at: [cx2, 0.55, cz2], r: 0.02 });
      colliders.push({ circle: [o.cx + cx2 * Math.cos(yaw) + cz2 * Math.sin(yaw), o.cz - cx2 * Math.sin(yaw) + cz2 * Math.cos(yaw), 0.4] }); }
    // two pump islands down the long axis, two dispensers each, kerbed, with crash bollards
    for (const s of [-1, 1]) {
      const ix = s * Wd * 0.22; k.box(1.1, 0.16, L * 0.78, 'concrete', { at: [ix, 0.08, 0], r: 0.03, color: 0xcfcac0 });
      for (const pz of [-L * 0.17, L * 0.17]) {
        k.box(0.62, 1.75, 0.95, 'bpWhite', { at: [ix, 0.16 + 0.875, pz], r: 0.03 }); k.box(0.64, 0.32, 0.97, 'bpGreen', { at: [ix, 0.16 + 1.62, pz], r: 0.02 });
        for (const f of [-1, 1]) { k.box(0.02, 0.32, 0.5, 'bpScreen', { at: [ix + f * 0.32, 1.25, pz], r: 0 }); k.box(0.06, 0.24, 0.08, 'rubberK', { at: [ix + f * 0.33, 0.95, pz + 0.3], r: 0.01 });
          k.tube([[ix + f * 0.33, 0.95, pz + 0.32], [ix + f * 0.6, 0.6, pz + 0.4], [ix + f * 0.38, 0.4, pz + 0.38]], 0.014, 'rubberK', { radial: 5 }); }
        colliders.push({ circle: [o.cx + ix * Math.cos(yaw) + pz * Math.sin(yaw), o.cz - ix * Math.sin(yaw) + pz * Math.cos(yaw), 0.6] });
      }
      for (const e of [-1, 1]) k.cyl(0.09, 1.0, 'bpYellow', { at: [ix, 0.66, e * L * 0.39], seg: 10 });
    }
    k.pop();
    lamps.push([o.cx, y, o.cz]);
    // fascia names on all four sides
    const fasc = (lx, lz, nx, nz, w) => addSign('bp', null, [o.cx + (lx * Math.cos(yaw) + lz * Math.sin(yaw)), y + H + 0.12, o.cz + (-lx * Math.sin(yaw) + lz * Math.cos(yaw))],
      [nx * Math.cos(yaw) + nz * Math.sin(yaw), -nx * Math.sin(yaw) + nz * Math.cos(yaw)], w, w / 4, bpDraw);
    const bpDraw = (g, x, y0) => { g.fillStyle = '#0b7a3e'; g.fillRect(x, y0, CW, CH); g.fillStyle = '#ffffff'; g.font = '800 92px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('bp', x + CW / 2, y0 + CH / 2 + 4); };
    fasc(Wd / 2 + 0.13, 0, 1, 0, 2.6); fasc(-Wd / 2 - 0.13, 0, -1, 0, 2.6); fasc(0, L / 2 + 0.13, 0, 1, 2.6); fasc(0, -L / 2 - 0.13, 0, -1, 2.6);
    // price pylon toward the Mends St / Mill Point Rd corner, set back from both kerbs
    let px = o.cx, pz = o.cz; const tx = -344.9 - o.cx, tz = 1518 - o.cz, tl = Math.hypot(tx, tz);
    for (let d = 0; d < tl; d += 0.5) { const qx = o.cx + tx / tl * d, qz = o.cz + tz / tl * d; if (Math.min(distToLine(qx, qz, MENDS), distToLine(qx, qz, MILL_PT)) < 7.2) break; px = qx; pz = qz; }
    const py = heightAt(px, pz), pyaw = Math.atan2(-tz, tx);   // panel faces along the corner diagonal
    // a tall slim pylon: two legs, a green blade with the name at the top and four lit price rows under it
    k.push(px, py, pz, pyaw); for (const s of [-1, 1]) k.box(0.16, 7.2, 0.16, 'bpWhite', { at: [s * 0.62, 3.6, 0], r: 0.02 });
    k.box(1.55, 5.0, 0.34, 'bpGreen', { at: [0, 4.6, 0], r: 0.03 }); k.box(1.6, 0.12, 0.38, 'bpYellow', { at: [0, 7.15, 0], r: 0.01 }); k.pop(); colliders.push({ circle: [px, pz, 0.9] });
    const nX = Math.sin(pyaw), nZ = Math.cos(pyaw);
    const nameDraw = (g, x, y0) => { g.fillStyle = '#0b7a3e'; g.fillRect(x, y0, CW, CH); g.fillStyle = '#fff'; g.font = '800 96px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('bp', x + CW / 2, y0 + CH / 2 + 4); };
    const row = (label, price) => (g, x, y0) => { g.fillStyle = '#0b7a3e'; g.fillRect(x, y0, CW, CH); g.fillStyle = '#0d0d0d'; g.fillRect(x + 12, y0 + 12, CW - 24, CH - 24);
      g.fillStyle = '#f2f2ee'; g.font = '700 34px Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(label, x + 30, y0 + CH / 2 + 2);
      g.fillStyle = '#ff4a2a'; g.font = '700 58px "Courier New", monospace'; g.textAlign = 'right'; g.fillText(price, x + CW - 30, y0 + CH / 2 + 4); };
    const ROWS = [['bp', null], ['ULP 91', '189.9'], ['E10', '187.9'], ['PULP 98', '209.9'], ['DIESEL', '199.9']];
    for (const s of [-1, 1]) ROWS.forEach(([l, pr], ri) => addSign('bp ' + l, null, [px + nX * 0.18 * s, py + 6.45 - ri * 0.42 - (ri ? 0.12 : 0), pz + nZ * 0.18 * s], [nX * s, nZ * s],
      ri ? 1.36 : 1.4, ri ? 0.34 : 0.35, ri ? row(l, pr) : nameDraw));
  }
  const kiosk = footprints.find((f) => f.g === 'w167089603');
  if (kiosk && canopy) {   // the console shop's sign faces the forecourt
    const P = kiosk.pts; let cx = 0, cz = 0; for (const p of P) { cx += p[0]; cz += p[1]; } cx /= P.length; cz /= P.length;
    const o = obb(canopy); let best = null;
    for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 3) continue;
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; let nx = (q[1] - p[1]) / len, nz = -(q[0] - p[0]) / len; if ((mx - cx) * nx + (mz - cz) * nz < 0) { nx = -nx; nz = -nz; }
      const score = ((o.cx - mx) * nx + (o.cz - mz) * nz) / Math.hypot(o.cx - mx, o.cz - mz); if (!best || score > best.score) best = { mx, mz, nx, nz, len, score }; }
    if (best) { const b = kiosk.base + 0.3;
      k.push(best.mx, b, best.mz, Math.atan2(best.nx, best.nz)); k.box(best.len, 0.7, 0.3, 'bpGreen', { at: [0, 4.15, 0.15], r: 0.02 }); k.pop();
      addSign('bp connect', null, [best.mx + best.nx * 0.32, b + 4.15, best.mz + best.nz * 0.32], [best.nx, best.nz], 2.2, 0.55,
        (g, x, y0) => { g.fillStyle = '#0b7a3e'; g.fillRect(x, y0, CW, CH); g.fillStyle = '#fff'; g.font = '800 84px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('bp', x + CW / 2, y0 + CH / 2 + 4); }); }
  }

  // ---------- 4. the long bench outside Southshore (85 Mends St) with three meerkats on it
  {
    const zc = 1452, i = MENDS.findIndex((p, j) => j < MENDS.length - 1 && (p[1] - zc) * (MENDS[j + 1][1] - zc) <= 0);
    if (i >= 0) {
      const p = MENDS[i], q = MENDS[i + 1], t = (zc - p[1]) / (q[1] - p[1]), x0 = p[0] + (q[0] - p[0]) * t, l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l; let ex = -dz, ez = dx; if (ex < 0) { ex = -ex; ez = -ez; }   // east side
      const inFoot = (x, z) => footprints.some((f) => { const P = f.pts; let c = false; for (let a = 0, b = P.length - 1; a < P.length; b = a++) if ((P[a][1] > z) !== (P[b][1] > z) && x < ((P[b][0] - P[a][0]) * (z - P[a][1])) / (P[b][1] - P[a][1]) + P[a][0]) c = !c; return c; });
      let off = 6.4; while (off > 5.0 && inFoot(x0 + ex * (off + 0.6), zc + ez * (off + 0.6))) off -= 0.2;
      const bx = x0 + ex * off, bz = zc + ez * off, by = heightAt(bx, bz), yaw = Math.atan2(dx, dz);
      k.push(bx, by, bz, yaw); k.box(0.55, 0.42, 4.6, 'concrete', { at: [0, 0.21, 0], r: 0.03, color: 0xd9d4ca });
      for (let j = 0; j < 9; j++) k.box(0.5, 0.05, 0.42, 'windsorDeck', { at: [0, 0.445, -2.0 + j * 0.5], r: 0.01 }); k.pop();
      colliders.push({ poly: [[-0.3, -2.3], [0.3, -2.3], [0.3, 2.3], [-0.3, 2.3]].map(([a, b]) => [bx + a * Math.cos(yaw) + b * Math.sin(yaw), bz - a * Math.sin(yaw) + b * Math.cos(yaw)]) });
      for (const [b, s, look, turn] of [[-1.5, 0.9, 0.3, -0.9], [0.1, 1.1, -0.2, -1.3], [1.4, 0.75, 0.5, -1.8]]) meerkat(k, bx + dx * b, bz + dz * b, yaw + turn, s, look, by + 0.47);
    }
  }

  // ---------- 5. the Perth Zoo entry court on Labouchere Rd: the finish line of THE ZOO RUN. An arch across the mouth
  // of the court (two rendered pillars, a green steel beam with the name), facing the road
  {
    const x = -371, z0 = 1811.5, z1 = 1829, zc = (z0 + z1) / 2, y = heightAt(x, zc), span = z1 - z0;
    k.push(x, y, zc, -Math.PI / 2);   // local +z faces west, out to the road; local x runs along the court mouth
    for (const s of [-1, 1]) { k.box(1.1, 5.2, 1.1, 'zooPillar', { at: [s * span / 2, 2.6, 0], r: 0.03 }); k.box(1.3, 0.25, 1.3, 'zooTrim', { at: [s * span / 2, 5.25, 0], r: 0.02 });
      colliders.push({ circle: [x, zc - s * span / 2, 0.75] }); }
    k.box(span + 1.4, 1.0, 0.5, 'zooGreen', { at: [0, 4.55, 0], r: 0.03 });
    k.pop();
    const n = [-1, 0], draw = (g, X, Y) => { g.fillStyle = '#1f4d2b'; g.fillRect(X, Y, CW, CH); g.fillStyle = '#f3e9c6'; g.font = '800 78px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PERTH ZOO', X + CW / 2, Y + CH / 2 + 4); };
    addSign('PERTH ZOO', null, [x - 0.27, y + 4.55, zc], n, 3.8, 0.95, draw);
  }

  // ---------- build
  const mats = {
    concrete: std(0xffffff, 0.86, 0), meerkat: std(0x2a2724, 0.98, 0), granite: std(0x6b6b6b, 0.4, 0),
    windsorTrim: std(0xd8ccae, 0.8, 0), windsorDeck: std(0x6a4a30, 0.85, 0), windsorRoof: std(0x7f8a86, 0.45, 0.6, { side: DoubleSide }), windsorIron: std(0x1d2a22, 0.45, 0.4),
    lace: std(0x1d2a22, 0.5, 0.4, { map: lace, alphaTest: 0.5, side: DoubleSide }),
    bpGreen: std(0x0b7a3e, 0.4, 0.2), bpYellow: std(0xf2c400, 0.45, 0.1), bpWhite: std(0xeef0ee, 0.5, 0.1), bpSoffit: std(0xe9ebe8, 0.6, 0.05),
    bpLight: night(std(0x222222, 0.3, 0, { emissive: new Color(1.0, 0.97, 0.92), emissiveIntensity: 0.6 }), 0.6, 7), bpScreen: night(std(0x0a0a0a, 0.2, 0, { emissive: new Color(0.3, 0.8, 1.0), emissiveIntensity: 0.3 }), 0.3, 1.2),
    rubberK: std(0x161616, 0.7, 0), zooPillar: std(0xd9cdb4, 0.85, 0), zooTrim: std(0xb8ab90, 0.8, 0), zooGreen: std(0x1f4d2b, 0.5, 0.3),
  };
  k.bakeAO({ radius: 0.5, samples: 6, strength: 0.5 });
  const built = k.build(mats); built.name = 'mends-kit'; group.add(built);
  if (signs.length) {
    const A = atlas(items);
    const sm = night(new MeshStandardMaterial({ map: A.tex, emissive: new Color(1, 1, 1), emissiveMap: A.tex, emissiveIntensity: 0.12, roughness: 0.5, metalness: 0 }), 0.12, 1.6);
    const mesh = new Mesh(quads(signs.map((s) => ({ ...s, r: A.uv[s.i] }))), sm); mesh.name = 'mends-signs'; mesh.receiveShadow = true; group.add(mesh);
  }
  if (G.params?.has('dbg')) console.log('mends', { awnings: mendsAwn.length, signs: signs.length, windsor: !!W, bp: !!canopy });
  // Connect South canopies on the piazza: the lizard (21 x 9.2 m) and the numbat (23.5 x 5.6 m)
  { const [x, z] = PLACES.lizard, d = [0.676, -0.737]; covers.push([x, z, d[0], d[1], 9.5, 3.6]); }
  { const [x, z] = PLACES.numbat, d = [-0.354, 0.935]; covers.push([x, z, d[0], d[1], 10.5, 2.4]); }
  return { group, signs: signs.length, awnings: mendsAwn.length, covers };
}
