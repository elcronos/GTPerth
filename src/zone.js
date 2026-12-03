// The playable area of the demo. You can see all of Perth, but you can only go where it is finished: the Elizabeth Quay
// precinct (the Bell Tower, the Ritz, Barrack Square), Perth Water between the two ferry jetties, and South Perth from
// the Mends Street foreshore up Mends Street to the Perth Zoo gates. In the story KEVIN, the rogue BBQ AI, has locked
// down the city: ROAD CLOSED barricades stand across every street that leaves the zone, temporary fencing runs between
// them, and a line of buoys marks the edge on the river (world/cordon.js). The game holds the player inside
// (game/index.js), traffic lanes stop at the barricades (game/traffic.js).
// Points are [x, z] (x east, z south), in order around the area.
export const ZONE = [
  [-130, -385], [110, -385], [330, -290], [330, 50],            // CBD: The Esplanade to Barrack Square and the Bell Tower
  [-100, 1390],                                                 // Perth Water, east edge (buoys)
  [-100, 1600], [-250, 1650], [-330, 1700], [-330, 1868],       // South Perth: Sir James Mitchell Park side, Mill Point Rd, the zoo fence
  [-460, 1868], [-460, 1500],                                   // south of the zoo gates on Labouchere Rd, west side
  [-360, 1272],                                                 // the Mill Point foreshore
  [-130, -45],                                                  // Perth Water, west edge (buoys)
];

export function inZone(x, z, P = ZONE) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
  return c;
}
// distance from a point to the zone edge (positive inside)
export function zoneDepth(x, z) {
  let d = 1e9;
  for (let i = 0; i < ZONE.length; i++) {
    const a = ZONE[i], b = ZONE[(i + 1) % ZONE.length], vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / l2));
    d = Math.min(d, Math.hypot(a[0] + vx * t - x, a[1] + vz * t - z));
  }
  return inZone(x, z) ? d : -d;
}
// walk the edge in steps of ~`step` metres: [x, z, tx, tz] with (tx, tz) the unit direction along the edge
export function zoneEdge(step = 2) {
  const out = [];
  for (let i = 0; i < ZONE.length; i++) {
    const a = ZONE[i], b = ZONE[(i + 1) % ZONE.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, (b[0] - a[0]) / L, (b[1] - a[1]) / L]);
  }
  return out;
}
// split a polyline into the runs that lie inside the zone, each cut `inset` metres short of the edge
export function clipToZone(pts, inset = 0) {
  const runs = []; let cur = [];
  const ok = (x, z) => inZone(x, z) && (inset <= 0 || zoneDepth(x, z) > inset);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 2));
    for (let k = 0; k <= n; k++) {
      if (k === 0 && i > 0) continue;
      const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n;
      if (ok(x, z)) cur.push([x, z]);
      else if (cur.length) { if (cur.length > 1) runs.push(cur); cur = []; }
    }
  }
  if (cur.length > 1) runs.push(cur);
  // thin the 2 m samples back down: keep the ends and the original corners (direction changes)
  return runs.map((r) => r.filter((p, i) => i === 0 || i === r.length - 1 || i % 6 === 0));
}
