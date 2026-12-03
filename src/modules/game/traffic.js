// Traffic: AI cars on the real street network (left-hand traffic lanes from roads.js), pure-pursuit steering,
// car-following with gap keeping, stopping for people, junction hand-off to a connecting lane, honking, and
// "jacked" handling (driver bails out and runs). Spawns around the player, despawns far away.
import { Car, CAR_COLORS } from './vehicles.js';
import { SIGNALS } from '../../map.js';
import { inZone, clipToZone } from '../../zone.js';

const KINDS = ['sedan', 'sedan', 'hatch', 'suv', 'ute', 'sedan', 'hatch', 'suv', 'bus'];
let T_signal = null;
export function createTraffic(G, { lanes, M, col, peds, getPlayer }) {
  const cars = [];
  // lanes stop short of KEVIN's road closures (the cordon around the playable area): a lane that crosses the edge is cut
  // into the parts inside, 7 m short of the barricades; traffic queues at a closure and only leaves when nobody is looking
  const usable = [];
  for (const l of lanes) {
    let all = true; for (let i = 0; i < l.pts.length - 1 && all; i++) { const a = l.pts[i], b = l.pts[i + 1]; for (let k = 0; k <= 4; k++) if (!inZone(a[0] + (b[0] - a[0]) * k / 4, a[1] + (b[1] - a[1]) * k / 4)) { all = false; break; } }
    if (all) { usable.push(l); continue; }
    const e = l.pts[l.pts.length - 1];
    for (const run of clipToZone(l.pts, 7)) { const re = run[run.length - 1];
      let len = 0; for (let i = 1; i < run.length; i++) len += Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]); if (len < 20) continue;
      usable.push({ ...l, pts: run, cut: Math.hypot(re[0] - e[0], re[1] - e[1]) > 1 }); }
  }
  const lens = usable.map((l) => { let s = 0; for (let i = 1; i < l.pts.length; i++) s += Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1]); return s; });
  function pointOn(l, d) {
    for (let i = 1; i < l.pts.length; i++) {
      const a = l.pts[i - 1], b = l.pts[i], s = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d <= s) { const t = d / s; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])]; }
      d -= s;
    }
    const a = l.pts[l.pts.length - 2], b = l.pts[l.pts.length - 1];
    return [b[0], b[1], Math.atan2(b[1] - a[1], b[0] - a[0])];
  }
  function nextLane(l) {
    const e = l.pts[l.pts.length - 1];
    const cands = [];
    usable.forEach((o, i) => { if (o === l) return; const s = o.pts[0]; const d = Math.hypot(s[0] - e[0], s[1] - e[1]); if (d < 22 && !(o.road === l.road)) cands.push(i); });
    // also allow joining mid-lane of a crossing road near the end point
    return cands.length ? cands[Math.floor(Math.random() * cands.length)] : -1;
  }
  const _cf = new G.camera.position.constructor();
  const seen = (c) => { const cp = G.camera.position, cf = G.camera.getWorldDirection(_cf), dx = c.x - cp.x, dz = c.z - cp.z, d = Math.hypot(dx, dz); return d < 170 && (dx * cf.x + dz * cf.z) / (d || 1) > 0.1; };
  // ---- junction control: lane ends cluster into junctions; 3+ approaches = signalised (two-phase cycle with
  // all-red), otherwise a reservation box so crossing cars take turns instead of ploughing into each other
  const JC = 16, jmap = new Map(), laneJ = usable.map((l, i) => {
    const e = l.pts[l.pts.length - 1], a = l.pts[l.pts.length - 2] || l.pts[0], k = Math.round(e[0] / JC) + ',' + Math.round(e[1] / JC);
    if (!jmap.has(k)) jmap.set(k, { x: 0, z: 0, n: 0, lanes: [], occ: null, axis: null, off: (Math.abs(e[0] * 7 + e[1] * 3) % 31) });
    const j = jmap.get(k); j.x += e[0]; j.z += e[1]; j.n++; j.lanes.push(i);
    const h = Math.atan2(e[1] - a[1], e[0] - a[0]); if (j.axis === null) j.axis = h;
    return { j, h };
  });
  for (const j of jmap.values()) { j.x /= j.n; j.z /= j.n; j.sig = (new Set(j.lanes.map((i) => usable[i].road)).size >= 2 && j.n >= 3) || SIGNALS.some(([x, z]) => Math.hypot(x - j.x, z - j.z) < 14); }
  // signalised pedestrian crossings / signal heads that are not at a lane end (OSM traffic_signals nodes): stop lines
  // along each lane that passes one; all approaches share one phase (red 12 s of every 34 s) per signal
  const laneStops = usable.map((l) => { const out = []; let s = 0;
    for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      for (const [sx, sz] of SIGNALS) { const t = Math.max(0, Math.min(1, ((sx - a[0]) * (b[0] - a[0]) + (sz - a[1]) * (b[1] - a[1])) / (L * L)));
        const px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t; if (Math.hypot(px - sx, pz - sz) < 8) out.push({ d: s + t * L, off: Math.abs(Math.round(sx * 3 + sz * 5)) % 34 }); }
      s += L; }
    return out; });
  const CYCLE = 34;   // 14 s green A, 3 s all-red, 14 s green B, 3 s all-red
  const phaseOk = (li, t) => { const { j, h } = laneJ[li]; let d = Math.abs(Math.atan2(Math.sin(h - j.axis), Math.cos(h - j.axis))); const groupA = d < Math.PI / 4 || d > Math.PI * 3 / 4;
    const p = (t + j.off) % CYCLE; return groupA ? p < 14 : p >= 17 && p < 31; };
  T_signal = (x, z) => { let best = null, bd = 30; for (const j of jmap.values()) { if (!j.sig) continue; const d = Math.hypot(j.x - x, j.z - z); if (d < bd) { bd = d; best = j; } } return best; };
  function spawn(near, force) {
    // pick a lane point 80-260 m from `near`, off-screen preferred
    for (let tries = 0; tries < 30; tries++) {
      const li = Math.floor(Math.random() * usable.length), l = usable[li];
      const d = Math.random() * lens[li];
      const [x, z, h] = pointOn(l, d);
      const dist = Math.hypot(x - near.x, z - near.z);
      // closer spawns are fine when the point is behind the camera (never pops into view)
      const cf = G.camera.getWorldDirection(_cf), behind = (x - G.camera.position.x) * cf.x + (z - G.camera.position.z) * cf.z < 0;
      if (!force && (dist < (behind || G.camLocked ? 30 : 70) || dist > 300)) continue;
      if (cars.some((c) => Math.hypot(c.x - x, c.z - z) < 14)) continue;
      const kind = KINDS[Math.floor(Math.random() * KINDS.length)];
      const c = new Car(G, kind, CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)], M, col);
      c.place(x, z, h);
      const sp = 9 + Math.random() * 4;
      c.ai = { li, d, cruise: sp }; c.vx = Math.cos(h) * sp * 0.8; c.vz = Math.sin(h) * sp * 0.8;
      cars.push(c);
      return c;
    }
    return null;
  }
  const T = { cars, target: G.quality.tier === 'high' || G.quality.tier === 'ultra' ? 34 : 9, honk: null, onHitPed: null };
  T.update = (dt) => {
    const pl = getPlayer();
    const focus = G.camLocked && G.focus ? G.focus : pl.vehicle ? pl.vehicle : { x: pl.x, z: pl.z };
    // maintain population
    if (cars.filter((c) => c.ai).length < T.target) spawn(focus, false);
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i];
      if (c === pl.vehicle || c.police) { continue; }
      const far = Math.hypot(c.x - focus.x, c.z - focus.z);
      if ((far > 420 && !c.keep) || c.sunk) { c.dispose(); cars.splice(i, 1); continue; }
      if (c.ai) {
        const ai = c.ai, l = usable[ai.li];
        // progress along the lane
        ai.d += Math.max(0, c.speed) * dt;
        if (ai.d > lens[ai.li] - 6) { const n = l.cut ? -1 : nextLane(l);
          if (n >= 0) { ai.li = n; ai.d = 0; } else if (c.keep) { c.ai = null; c.brake = 1; c.throttle = 0; }
          else if (l.cut && seen(c)) { ai.d = lens[ai.li] - 6; }   // queued at a road closure while the player watches
          else { c.dispose(); cars.splice(i, 1); continue; } }
        const look = 7 + Math.max(0, c.speed) * 0.6;
        const [tx, tz] = pointOn(usable[ai.li], Math.min(lens[ai.li], ai.d + look));
        const want = Math.atan2(tz - c.z, tx - c.x);
        let dh = want - c.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        c.steer = Math.max(-1, Math.min(1, dh * 2.2));
        // obstacles ahead: cars, player, peds
        const fx = Math.cos(c.h), fz = Math.sin(c.h);
        let gap = 99;
        const check = (x, z, r) => { const dx = x - c.x, dz = z - c.z; const ahead = dx * fx + dz * fz, side = Math.abs(-dx * fz + dz * fx); if (ahead > 0 && side < 1.8 + r) gap = Math.min(gap, ahead - c.K.L / 2 - r); };
        for (const o of cars) if (o !== c) check(o.x, o.z, o.K.W / 2);
        if (!pl.vehicle) check(pl.x, pl.z, 0.5); else if (pl.vehicle !== c) check(pl.vehicle.x, pl.vehicle.z, 1.2);
        if (peds) for (const p of peds.list) if (p.ch.state === 'ok') check(p.ch.position.x, p.ch.position.z, 0.4);
        // junction: red light / occupied box ahead -> stop before it; stalls after a knock wear off
        { const rem = lens[ai.li] - ai.d, J = laneJ[ai.li].j;
          if (rem < 22 && rem > 3) {
            if (J.sig) { if (!phaseOk(ai.li, G.t || 0)) gap = Math.min(gap, rem - 5); }
            else if (J.occ && J.occ !== c && J.occ.ai && Math.hypot(J.occ.x - J.x, J.occ.z - J.z) < 14) gap = Math.min(gap, rem - 6);
            else if (rem < 8) J.occ = c;
          }
          if (J.occ === c && rem > 30) J.occ = null;
          for (const jj of [J]) if (jj.occ && (!jj.occ.ai || Math.hypot(jj.occ.x - jj.x, jj.occ.z - jj.z) > 16)) jj.occ = null;
          for (const sp of laneStops[ai.li]) { const r = sp.d - ai.d; if (r > 2.5 && r < 26 && ((G.t || 0) + sp.off) % 34 >= 22) gap = Math.min(gap, r - 4); }
          if (l.cut && rem < 16) gap = Math.min(gap, rem - 6);   // pull up at the barricade
          if (ai.stall > 0) { ai.stall -= dt; gap = Math.min(gap, 0); }
          // a car wedged for ages where nobody is looking quietly goes away (no permanent pile-ups)
          ai.stuck = Math.abs(c.speed) < 0.3 ? (ai.stuck || 0) + dt : 0;
          if (ai.stuck > 20) { const cp = G.camera.position, cf2 = G.camera.getWorldDirection(_cf), dx = c.x - cp.x, dz = c.z - cp.z, dd = Math.hypot(dx, dz);
            if (dd > 90 || (dx * cf2.x + dz * cf2.z) / (dd || 1) < 0.2) { c.dispose(); cars.splice(i, 1); continue; } } }
        const sd = Math.max(0, (gap - 3) * 0.9);
        const target = Math.min(ai.cruise * (1 - Math.min(0.6, Math.abs(dh))), sd);
        const v = c.speed;
        c.throttle = v < target ? Math.min(1, (target - v) * 0.5) : 0;
        c.brake = v > target + 0.5 ? Math.min(1, (v - target) * 0.35) : 0;
        c.hand = 0;
        if (gap < 6 && v < 1 && pl.vehicle && Math.random() < dt * 0.3) T.honk?.(c);
      } else if (!c.driver) { c.throttle = 0; c.brake = 0.3; c.steer = 0; }
      c.update(dt);
      // knock people over
      if (peds && Math.abs(c.speed) > 2.5) peds.hitByVehicle(c);
    }
    // car vs car (and the player's car) - simple circle impulses
    const all = pl.vehicle && pl.vehicle.K ? [...cars.filter((c) => c !== pl.vehicle), pl.vehicle] : cars;
    for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) {
      const A = all[a], B = all[b]; const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz), m = (A.K.L + B.K.L) * 0.32;
      if (d < m && d > 1e-3) {
        const nx = dx / d, nz = dz / d, pen = m - d;
        const ma = A.K.mass, mb = B.K.mass, ta = mb / (ma + mb), tb = ma / (ma + mb);
        A.x -= nx * pen * ta; A.z -= nz * pen * ta; B.x += nx * pen * tb; B.z += nz * pen * tb;
        const rv = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
        if (rv < 0) {
          const j = -1.4 * rv / (1 / ma + 1 / mb);
          A.vx -= (j / ma) * nx; A.vz -= (j / ma) * nz; B.vx += (j / mb) * nx; B.vz += (j / mb) * nz;
          if (-rv > 3) { T.onCrash?.(A, B, -rv); if (A.ai) A.ai.stall = 3 + Math.random() * 3; if (B.ai) B.ai.stall = 3 + Math.random() * 3; }
        }
      }
    }
  };
  T.signalAt = (x, z) => T_signal?.(x, z);
  T.phaseGreen = (x, z, heading) => { const j = T_signal?.(x, z); if (!j) return true; const d = Math.abs(Math.atan2(Math.sin(heading - j.axis), Math.cos(heading - j.axis))); const A = d < Math.PI / 4 || d > Math.PI * 3 / 4, p = ((G.t || 0) + j.off) % CYCLE; return A ? p < 14 : p >= 17 && p < 31; };
  T.spawnAt = (kind, x, z, h, color) => { const c = new Car(G, kind, color ?? CAR_COLORS[0], M, col); c.place(x, z, h); cars.push(c); return c; };
  // prime: most cars on lanes 20-160 m ahead of the camera (photo cams, first frame), the rest anywhere legal
  T.prime = (near) => {
    // candidates: every usable lane sampled each 10 m, kept if 15-180 m from the focus and in front of the camera
    const cf = G.camera.getWorldDirection(_cf), cp = G.camera.position, C = [];
    for (let li = 0; li < usable.length; li++) for (let d = 5; d < lens[li]; d += 10) {
      const q = pointOn(usable[li], d), dist = Math.hypot(q[0] - near.x, q[1] - near.z);
      if (dist < 15 || dist > 180) continue; if (Math.hypot(q[0] - cp.x, q[1] - cp.z) < 40) continue; const dx = q[0] - cp.x, dz = q[1] - cp.z, dl = Math.hypot(dx, dz) || 1;
      if ((dx * cf.x + dz * cf.z) / dl > 0.3) C.push([li, d, q]);
    }
    for (let i = C.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [C[i], C[j]] = [C[j], C[i]]; }
    let placed = 0;
    for (const [li, d, [x, z, h]] of C) {
      if (placed >= Math.ceil(T.target * 0.8)) break;
      if (cars.some((c) => Math.hypot(c.x - x, c.z - z) < 14)) continue;
      const kind = KINDS[Math.floor(Math.random() * KINDS.length)];
      const c = new Car(G, kind, CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)], M, col); c.place(x, z, h);
      const sp = 9 + Math.random() * 4; c.ai = { li, d, cruise: sp }; c.vx = Math.cos(h) * sp * 0.8; c.vz = Math.sin(h) * sp * 0.8; cars.push(c); placed++;
    }
    for (let i = placed; i < T.target; i++) spawn(near, false);
  };
  T.clear = () => { for (const c of cars) c.dispose(); cars.length = 0; };
  return T;
}
