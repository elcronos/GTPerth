// Roads: asphalt strips draped on the terrain with procedural Australian line marking (left-hand traffic: broken
// white lane lines, double centre lines on multi-lane roads, no markings through junctions), concrete kerbs and
// zebra crossings. Also exposes the lane graph used by traffic AI.
import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three';
import { ROADS, heightAt } from '../../map.js';
import './lampmap.js';
import { patch } from '../../cookbook/engine/patch.js';
import { ensureWorldVaryings } from '../../cookbook/materials/weathering.js';

const STEP = 3;
function densify(pts, step = STEP) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * (k / n), a[1] + (b[1] - a[1]) * (k / n)]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function distToRoad(x, z, r) {
  let best = 1e9; const P = r.pts;
  for (let i = 0; i < P.length - 1; i++) {
    const ax = P[i][0], az = P[i][1], vx = P[i + 1][0] - ax, vz = P[i + 1][1] - az, l2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
    best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z));
  }
  return best;
}

export const CROSSINGS = [[125, -60, 0], [60, -198, 1], [-36, -215, 0], [125, -230, 0], [-193, 1345, 1], [-100, -232, 1]];

export function markRoadMaterial(mat) {
  patch(mat, 'road-marks', (shader) => {
    ensureWorldVaryings(shader);   // before any code below mentions vWthPos (it checks by substring)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRoad;\nvarying vec4 vRoad;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRoad = aRoad;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vRoad; float rmPaint; float rmPolish;
float rmH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rmVN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rmH(i), rmH(i + vec2(1, 0)), f.x), mix(rmH(i + vec2(0, 1)), rmH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  // (anchored after color_fragment: the material library's PBR tint runs after map_fragment and erased the paint)
  // vRoad: x = along (m), y = across (m, 0 = centre), z = width, w = lanes + 10 * junctionFade
  float along = vRoad.x, ac = vRoad.y, W = vRoad.z;
  float lanes = mod(vRoad.w, 10.0), jf = clamp(floor(vRoad.w / 10.0) / 9.0, 0.0, 1.0);
  float aaw = fwidth(ac) * 0.75 + 0.002;
  float line = 0.0;
  float dash = step(fract(along / 12.0), 0.25);
  if (lanes < 2.5) {
    line = max(line, (1.0 - smoothstep(0.05, 0.05 + aaw, abs(ac))) * dash);
  } else {
    line = max(line, 1.0 - smoothstep(0.05, 0.05 + aaw, abs(abs(ac) - 0.16)));       // double centre line
    float lw = (W * 0.5 - 0.4) / (lanes * 0.5);
    for (int k = 1; k < 3; k++) { float off = lw * float(k); if (off < W * 0.5 - 0.6) line = max(line, (1.0 - smoothstep(0.05, 0.05 + aaw, abs(abs(ac) - off))) * step(fract(along / 9.0), 0.33)); }
  }
  line = max(line, (1.0 - smoothstep(0.05, 0.05 + aaw, abs(abs(ac) - (W * 0.5 - 0.35)))) * 0.85);   // edge line
  // zebra crossing flag in vRoad (along encoded crossing distance in uv.y slot is not available): handled by separate decals
  line *= jf;
  { // ladder crossing + stop line on every junction approach (the interpolated junction distance gives a 2-4 m band)
    float jc = (vRoad.w - lanes) / 10.0;
    float zb = smoothstep(0.7, 0.9, jc) * (1.0 - smoothstep(4.2, 4.4, jc)) * step(4.5, W);
    float bars = 1.0 - smoothstep(0.5 - aaw, 0.5 + aaw, abs(fract(ac / 1.1) - 0.5) * 2.0);
    line = max(line, zb * bars * step(abs(ac), W * 0.5 - 0.3));
    float stopL = smoothstep(4.9, 5.0, jc) * (1.0 - smoothstep(5.5, 5.6, jc)) * step(0.0, ac) * step(4.5, W);
    line = max(line, stopL * step(abs(ac), W * 0.5 - 0.3));
  }
  float wear = 0.75 + 0.25 * fract(sin(dot(floor(vec2(along * 2.0, ac * 6.0)), vec2(12.9898, 78.233))) * 43758.5453);
  rmPaint = line * wear;
  // ---- macro wear (the city-street read at 5-60 m): tyre paths polished dark, oil drips down lane centres,
  // sealed crack snakes, cut-in patch repairs, gutter grime along the kerb, broad tonal drift between pours
  {
    vec2 wp = vWthPos.xz;
    float hw = W * 0.5, nl = lanes < 2.5 ? 1.0 : lanes * 0.5;
    float lwid = max(2.6, (hw - 0.4) / nl);
    float aac = abs(ac), inLane = mod(aac, lwid), lc = abs(inLane - lwid * 0.5);
    float tyre = smoothstep(0.55, 0.15, abs(lc - 0.85)) * step(aac, hw - 0.5);          // two wheel paths per lane
    float drip = smoothstep(0.45, 0.0, lc) * rmVN(vec2(along * 0.9, aac * 2.0) + 3.0);  // oil down the lane centre
    drip = smoothstep(0.55, 0.85, drip);
    float tone = rmVN(wp * 0.05) * 0.6 + rmVN(wp * 0.21 + 7.0) * 0.4;                    // pour-to-pour drift
    // sealed cracks: thin dark meanders (iso-line of warped noise)
    float cn = rmVN(wp * 0.35 + rmVN(wp * 0.9) * 1.7) - 0.5;
    float cw = fwidth(cn); float crack = (1.0 - smoothstep(0.0, 0.004 + cw, abs(cn))) * min(1.0, 0.006 / (cw + 0.002)) * smoothstep(0.72, 0.88, rmVN(wp * 0.06 + 11.0));
    // patch repairs: 3-7 m rectangles of fresher, darker binder in some cells
    vec2 pc = vec2(floor(along / 6.5), floor(ac / max(lwid, 1.0)));
    float ph = fract(sin(dot(pc, vec2(41.3, 289.1))) * 43758.5);
    vec2 pf = vec2(fract(along / 6.5), fract(ac / max(lwid, 1.0)));
    float patchM = step(0.86, ph) * step(0.12, pf.x) * step(pf.x, 0.78 + 0.2 * ph) * step(0.15, pf.y) * step(pf.y, 0.85) * jf;
    float edgeD = hw - aac;
    float gutter = smoothstep(0.9, 0.05, edgeD);
    vec3 c = diffuseColor.rgb;
    c *= 0.76 + 0.42 * tone;
    c *= 1.0 - 0.16 * tyre * jf;
    c = mix(c, c * vec3(0.55, 0.53, 0.5), drip * 0.55 * jf);
    c = mix(c, c * vec3(0.62, 0.6, 0.6), patchM * 0.8);
    c = mix(c, c * 0.45, crack * 0.8);
    c = mix(c, c * vec3(0.62, 0.58, 0.52), gutter * 0.7);
    diffuseColor.rgb = c;
    rmPolish = tyre * jf * 0.35 + drip * 0.25 + crack * 0.3 + patchM * 0.15;
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.77, 0.72), rmPaint);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (1.0 - 0.45 * rmPolish), 0.55, rmPaint);')
      .replace('#include <aomap_fragment>', `
  { // shade colour: the sky probe makes up-facing ground in shadow navy; real shade on stone/asphalt is near-neutral
    vec3 idf = reflectedLight.indirectDiffuse; float il = dot(idf, vec3(0.299, 0.587, 0.114));
    reflectedLight.indirectDiffuse = mix(idf, vec3(il) * vec3(1.06, 1.0, 0.9), 0.65);
    vec3 isp = reflectedLight.indirectSpecular; reflectedLight.indirectSpecular = mix(isp, vec3(dot(isp, vec3(0.299, 0.587, 0.114))), 0.5);
  }
  { // street-lamp light map (props.js): albedo-lit warm pools at night
    vec2 luv = (vWthPos.xz - uLampBox.xy) / uLampBox.zw;
    float lamp = texture2D(uLampMap, luv).r * step(0.0, luv.x) * step(luv.x, 1.0) * step(0.0, luv.y) * step(luv.y, 1.0);
    reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.74, 0.46) * (lamp * lamp * 3.6 + lamp * 0.12 + 0.004) * uNight;
  }
#include <aomap_fragment>`);
  });
  return mat;
}

export function create(G, { mats }) {
  const lanes = [];
  // segment hash (20 m cells) for the junction-fade query: distance to any OTHER road's asphalt edge
  const CELL = 20, hash = new Map(); const key = (i, j) => i * 100003 + j;
  ROADS.forEach((o, oi) => { for (let i = 0; i < o.pts.length - 1; i++) {
    const a = o.pts[i], b = o.pts[i + 1], pad = o.w / 2 + 10;
    const i0 = Math.floor((Math.min(a[0], b[0]) - pad) / CELL), i1 = Math.floor((Math.max(a[0], b[0]) + pad) / CELL), j0 = Math.floor((Math.min(a[1], b[1]) - pad) / CELL), j1 = Math.floor((Math.max(a[1], b[1]) + pad) / CELL);
    for (let ii = i0; ii <= i1; ii++) for (let jj = j0; jj <= j1; jj++) { const k = key(ii, jj); let L = hash.get(k); if (!L) hash.set(k, (L = [])); L.push(oi, i); } } });
  const jdist = (x, z, ri) => {
    const L = hash.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!L) return 1e9;
    let best = 1e9;
    for (let n = 0; n < L.length; n += 2) { const oi = L[n]; if (oi === ri) continue; const o = ROADS[oi], i = L[n + 1];
      const ax = o.pts[i][0], az = o.pts[i][1], vx = o.pts[i + 1][0] - ax, vz = o.pts[i + 1][1] - az, l2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
      best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z) - o.w / 2); }
    return best;
  };
  // streets merge into one road mesh + one kerb mesh per 600 m chunk (≈1000 OSM streets; chunks let the camera cull)
  const CH = new Map();
  let pos, uv, road, idx, kpos, kuv, kidx;
  const LIFT = { t: 0.1, p: 0.09, s: 0.08, m: 0.065 };
  ROADS.forEach((r, ri) => {
    const mid = r.pts[Math.floor(r.pts.length / 2)], ck = Math.floor(mid[0] / 600) + ',' + Math.floor(mid[1] / 600);
    if (!CH.has(ck)) CH.set(ck, { pos: [], uv: [], road: [], idx: [], kpos: [], kuv: [], kidx: [] });
    ({ pos, uv, road, idx, kpos, kuv, kidx } = CH.get(ck));
    const pts = densify(r.pts);
    const v0 = pos.length / 3, k0 = kpos.length / 3;
    let u = 0; const hw = r.w / 2, lift = (LIFT[r.cls] ?? 0.06) + (ri % 7) * 0.0015;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const nx = tz, nz = -tx;
      if (i > 0) u += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const jd = jdist(p[0], p[1], ri);
      const jf = Math.round(9 * Math.min(1, Math.max(0, (jd - 2) / 6)));
      const L = [p[0] + nx * hw, p[1] + nz * hw], R = [p[0] - nx * hw, p[1] - nz * hw];
      pos.push(L[0], heightAt(L[0], L[1]) + lift, L[1], R[0], heightAt(R[0], R[1]) + lift, R[1]);
      uv.push(u, -hw, u, hw);
      const lm = r.oneway ? Math.max(1, Math.min(2, r.lanes)) : r.lanes; road.push(u, hw, r.w, lm + 10 * jf, u, -hw, r.w, lm + 10 * jf);
      if (i > 0) { const k = v0 + (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      for (const side of [1, -1]) {
        const ex = p[0] + nx * hw * side, ez = p[1] + nz * hw * side, ox = nx * 0.3 * side, oz = nz * 0.3 * side;
        const y0 = heightAt(ex, ez) + lift, y1 = y0 + 0.13;
        kpos.push(ex, y0 - 0.1, ez, ex, y1, ez, ex + ox, y1, ez + oz);
        kuv.push(u, 0, u, 0.13, u, 0.43);
      }
      if (i > 0 && jf > 3) {
        const k = k0 + (i - 1) * 6;
        for (const o of [0, 3]) {
          const a0 = k + o, b0 = k + 6 + o;
          if (o === 0) kidx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1, a0 + 1, b0 + 1, a0 + 2, a0 + 2, b0 + 1, b0 + 2);
          else kidx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0, a0 + 1, a0 + 2, b0 + 1, a0 + 2, b0 + 2, b0 + 1);
        }
      }
    }
    if (r.traffic === false) return;
    if (r.oneway) { // all lanes run with the way's direction, spread across the carriageway
      const nl = Math.max(1, r.lanes), lw = (r.w - 1) / nl;
      for (let li = 0; li < nl; li++) { const off = -r.w / 2 + 0.5 + lw * (li + 0.5); lanes.push({ road: r.name, off, pts: offsetLine(r.pts, off) }); }
    } else {
      const nl = Math.max(1, Math.floor(r.lanes / 2)), lw = (r.w * 0.5 - 0.5) / nl;
      for (let li = 0; li < nl; li++) {
        const off = lw * (li + 0.5);
        lanes.push({ road: r.name, off, pts: offsetLine(r.pts, off) });
        lanes.push({ road: r.name, off, pts: offsetLine([...r.pts].reverse(), off) });
      }
    }
  });
  const meshes = [];
  for (const [ck, B] of CH) {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(B.pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(B.uv, 2));
    g.setAttribute('aRoad', new Float32BufferAttribute(B.road, 4)); g.setIndex(B.idx); g.computeVertexNormals(); g.computeBoundingSphere();
    // the road/kerb materials use vertex colours: without a colour attribute WebGL reads (0,0,0) and the bitumen renders black
    g.setAttribute('color', new Float32BufferAttribute(new Float32Array(B.pos.length).fill(1), 3));
    const m = new Mesh(g, mats.road); m.name = 'roads-' + ck; m.receiveShadow = true; m.renderOrder = -1; meshes.push(m);
    if (!B.kidx.length) continue;
    const kg = new BufferGeometry();
    kg.setAttribute('position', new Float32BufferAttribute(B.kpos, 3)); kg.setAttribute('uv', new Float32BufferAttribute(B.kuv, 2)); kg.setIndex(B.kidx); kg.computeVertexNormals(); kg.computeBoundingSphere();
    kg.setAttribute('color', new Float32BufferAttribute(new Float32Array(B.kpos.length).fill(1), 3));
    const km = new Mesh(kg, mats.kerb); km.name = 'kerbs-' + ck; km.receiveShadow = true; meshes.push(km);
  }
  return { meshes, lanes };
}
// offset to the left of travel (x east, z south: left of direction (tx,tz) is (tz,-tx))
function offsetLine(P, off) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    out.push([P[i][0] + tz * off, P[i][1] - tx * off]);
  }
  return out;
}
