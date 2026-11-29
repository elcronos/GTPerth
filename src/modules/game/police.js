// Wanted system + WA Police response: stars (0-5) with GTA-style heat, search phase (stars flash once the player
// breaks line of sight), patrol cars that pursue and ram, officers who chase on foot, arrest (BUSTED) and shoot
// from 2 stars, and the Water Police launch on Perth Water.
import { Car } from './vehicles.js';
import { Boat, buildPoliceBoat } from './boats.js';
import { Character } from './character.js';
import { POLICE } from './avatars.js';
import { isLand, heightAt, ROADS } from '../../map.js';
import { groundAt } from './player.js';
import { Group, Mesh, BoxGeometry, MeshStandardMaterial, Vector3, ConeGeometry, MeshBasicMaterial, AdditiveBlending, SpotLight, Object3D } from 'three';
import { Kit, lathe } from '../../cookbook/geo/kit.js';
import { sharedUniform } from '../../cookbook/engine/patch.js';
const uNightP = sharedUniform('uNight', 'float', 0);

// WA Police Air Wing "POLAIR" helicopter (white airframe, blue stripe): main and tail rotors spin, a searchlight cone
// and a spotlight at night
function buildHeli() {
  const k = new Kit();
  k.add(lathe([[0, -1.05], [0.75, -0.95], [1.05, -0.4], [1.08, 0.3], [0.9, 0.8], [0.5, 1.05], [0, 1.1]], { seg: 20 }).scale(1, 1, 2.1), 'white', { at: [0, 1.7, 0.2] });   // cabin pod (nose +z)
  k.add(lathe([[0, -0.9], [0.62, -0.7], [0.82, 0], [0.7, 0.5], [0, 0.6]], { seg: 16 }).scale(1.12, 0.92, 1.3), 'glass', { at: [0, 1.85, 1.55] });   // bubble windscreen
  k.box(2.08, 0.22, 3.2, 'blue', { at: [0, 1.25, 0.3], r: 0.06 });
  k.box(0.5, 0.42, 5.2, 'white', { at: [0, 2.05, -4.3], r: 0.12 });                                            // tail boom
  k.box(0.52, 0.12, 4.6, 'blue', { at: [0, 1.92, -4.0], r: 0.03 });
  k.box(0.12, 1.4, 0.9, 'white', { at: [0, 2.7, -6.7], r: 0.05, rot: [0.35, 0, 0] });                          // fin
  k.box(1.6, 0.08, 0.5, 'white', { at: [0, 2.05, -5.9], r: 0.03 });                                             // stabiliser
  k.box(0.9, 0.5, 1.4, 'white', { at: [0, 2.95, -0.2], r: 0.15 });                                              // engine cowl
  for (const s of [-1, 1]) { k.box(0.08, 0.08, 3.4, 'dark', { at: [s * 1.05, 0.05, 0.2], r: 0.03 }); for (const zz of [-0.7, 1.0]) k.box(0.07, 0.75, 0.07, 'dark', { at: [s * 0.95, 0.42, zz], rot: [0, 0, s * 0.25] }); }   // skids
  k.cyl(0.18, 0.28, 'dark', { at: [0, 0.6, 1.6], seg: 12 });                                                    // searchlight / FLIR turret
  const body = k.build({ white: new MeshStandardMaterial({ color: 0xf2f2f0, roughness: 0.35, metalness: 0.1, vertexColors: true }), blue: new MeshStandardMaterial({ color: 0x1b3f9a, roughness: 0.4, vertexColors: true }),
    glass: new MeshStandardMaterial({ color: 0x0c1418, roughness: 0.05, metalness: 0.8, vertexColors: true }), dark: new MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.6, vertexColors: true }) });
  const g = new Group(); g.add(body);
  const bladeM = new MeshStandardMaterial({ color: 0x18191c, roughness: 0.6 });
  const rotor = new Group(); rotor.position.set(0, 3.32, -0.2); for (let i = 0; i < 4; i++) { const b = new Mesh(new BoxGeometry(0.28, 0.04, 5.6), bladeM); b.position.z = 2.8; const a = new Group(); a.rotation.y = i * Math.PI / 2; a.add(b); rotor.add(a); } g.add(rotor);
  const tail = new Group(); tail.position.set(0.3, 2.7, -6.75); for (let i = 0; i < 2; i++) { const b = new Mesh(new BoxGeometry(0.03, 1.3, 0.14), bladeM); b.rotation.x = i * Math.PI / 2; tail.add(b); } g.add(tail);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const cone = new Mesh(new ConeGeometry(7, 60, 24, 1, true), new MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false }));
  cone.geometry.translate(0, -30, 0); cone.userData.noReflect = true;
  const spot = new SpotLight(0xdde8ff, 0, 170, 0.17, 0.5, 1.2); const tgt = new Object3D(); g.add(spot, tgt); spot.position.set(0, 0.6, 1.6); spot.target = tgt;
  return { root: g, rotor, tail, cone, spot, tgt };
}

// a service pistol (Glock-style: slide, frame, grip, trigger guard): drawn and aimed two-handed, holstered on the
// right hip otherwise. Kept as a child of the officer's root and posed from the hand bones every frame.
const gunMat = new MeshStandardMaterial({ color: 0x15161a, roughness: 0.45, metalness: 0.6 });
function pistolMesh() {
  const g = new Group();
  const slide = new Mesh(new BoxGeometry(0.028, 0.03, 0.19), gunMat); slide.position.set(0, 0.022, 0.07);
  const frame = new Mesh(new BoxGeometry(0.026, 0.02, 0.16), gunMat); frame.position.set(0, 0.0, 0.06);
  const grip = new Mesh(new BoxGeometry(0.028, 0.1, 0.045), gunMat); grip.position.set(0, -0.045, 0.0); grip.rotation.x = -0.28;
  const guard = new Mesh(new BoxGeometry(0.01, 0.01, 0.04), gunMat); guard.position.set(0, -0.02, 0.045);
  g.add(slide, frame, grip, guard); g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
const _gv = new Vector3(), _gv2 = new Vector3(), _aimP = new Vector3(), _up = new Vector3(0, 1, 0);

export function createPolice(G, { avatars, M, BM, col, sea, traffic, peds, fx, getPlayer, events, isCovered = () => false }) {
  const W = { stars: 0, heat: 0, searchT: 0, seen: true, cars: [], cops: [], boats: [], spawnT: 0, lastSeen: { x: 0, z: 0 }, flash: 0, locked: false, heli: null, crimeT: 0 };
  // escalation: being seen by the police while wanted builds heat, and every 40 s of it adds a star (up to 4);
  // crimes against the police (ramming a cruiser, running an officer down) add stars up to 5. W.crime = rate-limited add.
  W.crime = (n, why) => { if (W.crimeT > 0) return; W.crimeT = 6; W.add(n, why); };
  const roadPts = []; for (const r of ROADS) for (const p of r.pts) roadPts.push(p);
  W.add = (n, why) => {
    const before = W.stars;
    W.stars = Math.min(5, Math.max(W.stars, 0) + n); W.searchT = 0; W.seen = true;
    if (W.stars > before) events.onStars?.(W.stars, why);
  };
  W.setMin = (n) => { if (W.stars < n) W.add(n - W.stars, 'set'); };
  W.clear = () => { W.stars = 0; W.searchT = 0; for (const c of W.cars) { c.siren = false; } events.onStars?.(0, 'clear'); };
  function spawnCar(pl) {
    const fx_ = pl.x, fz_ = pl.z;
    let best = null;
    for (let i = 0; i < 40; i++) {
      const p = roadPts[Math.floor(Math.random() * roadPts.length)];
      const d = Math.hypot(p[0] - fx_, p[1] - fz_);
      if (d > 90 && d < 260 && isLand(p[0], p[1])) { best = p; break; }
    }
    if (!best) return;
    const c = new Car(G, 'police', 0xf4f4f2, M, col);
    c.place(best[0], best[1], Math.atan2(fz_ - best[1], fx_ - best[0]));
    c.police = true; c.siren = true; c.unit = { state: 'pursue', exitT: 0, cops: [] };
    W.cars.push(c); traffic.cars.push(c);
  }
  function spawnCop(x, z, car) {
    const ch = new Character(G, avatars.instance(POLICE[W.cops.length % POLICE.length]));
    G.scene.add(ch.root); ch.root.position.set(x, groundAt(x, z).y, z);
    const gun = pistolMesh(); ch.root.add(gun);
    // out of the car: a beat at the door, then the chase; strafing side picked per officer
    const cop = { ch, car, gun, yaw: 0, speed: 0, shootT: 1.2 + Math.random(), arrestT: 0, doorT: 0.5 + Math.random() * 0.4, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 0, engaged: 0 };
    W.cops.push(cop); return cop;
  }
  W.debugCop = (x, z) => spawnCop(x, z, null);
  function spawnBoat(pl) {
    // launch from Barrack Street Jetty or from further along Perth Water, out of sight
    const opts = [[240, 220], [-260, 300], [300, 600], [-420, 820], [0, 900]];
    let p = opts[0], bd = 0;
    for (const o of opts) { const d = Math.hypot(o[0] - pl.x, o[1] - pl.z); if (d > 160 && d < 600 && d > bd) { bd = d; p = o; } }
    const b = new Boat(G, 'policeboat', buildPoliceBoat(BM), sea);
    b.place(p[0], p[1], Math.atan2(pl.z - p[1], pl.x - p[0])); b.police = true; b.siren = true;
    W.boats.push(b);
  }
  function updateHeli(dt, pl, px, pz) {
    if (W.stars >= 3 && !W.heli) {
      const H = buildHeli(), a = Math.random() * Math.PI * 2;
      Object.assign(H, { x: px + Math.cos(a) * 340, z: pz + Math.sin(a) * 340, y: 95, vx: 0, vz: 0, ang: a, shootT: 3, leaving: false, lx: px, lz: pz, sweep: 0 });
      G.scene.add(H.root, H.cone); W.heli = H; events.onHeli?.(true);
    }
    const H = W.heli; if (!H) return;
    H.leaving = W.stars < 3;
    H.ang += dt * 0.22;
    // the crew only knows where they last saw the suspect: the look point chases the player while in sight, otherwise it
    // sweeps a widening spiral around the last sighting (outrun it, or hide under cover, and the searchlight loses you)
    if (W.heliSees) { H.lx += (px - H.lx) * Math.min(1, dt * 1.5); H.lz += (pz - H.lz) * Math.min(1, dt * 1.5); H.sweep = 0; }
    else if (W.seen) { H.lx += (W.lastSeen.x - H.lx) * Math.min(1, dt * 0.9); H.lz += (W.lastSeen.z - H.lz) * Math.min(1, dt * 0.9); H.sweep = 0; }   // units on the ground call it in
    else { H.sweep += dt; const r = Math.min(70, 8 + H.sweep * 2.2), a2 = H.sweep * 0.7, gx = W.lastSeen.x + Math.cos(a2) * r, gz = W.lastSeen.z + Math.sin(a2) * r;
      H.lx += (gx - H.lx) * Math.min(1, dt * 0.8); H.lz += (gz - H.lz) * Math.min(1, dt * 0.8); }
    const tx = H.leaving ? H.x + Math.cos(H.ang) * 400 : H.lx + Math.cos(H.ang) * 38, tz = H.leaving ? H.z + Math.sin(H.ang) * 400 : H.lz + Math.sin(H.ang) * 38, ty = H.leaving ? 110 : 48;
    const dx = tx - H.x, dz = tz - H.z, dl = Math.hypot(dx, dz) || 1, vmax = H.leaving ? 30 : 24;
    H.vx += ((dx / dl) * Math.min(vmax, dl * 0.6) - H.vx) * Math.min(1, dt * 0.9); H.vz += ((dz / dl) * Math.min(vmax, dl * 0.6) - H.vz) * Math.min(1, dt * 0.9);
    H.x += H.vx * dt; H.z += H.vz * dt; H.y += (ty - H.y) * Math.min(1, dt * 0.5);
    const face = Math.atan2(px - H.x, pz - H.z), fwd = H.vx * Math.sin(face) + H.vz * Math.cos(face), lat = H.vx * Math.cos(face) - H.vz * Math.sin(face);
    H.root.position.set(H.x, H.y, H.z); H.root.rotation.set(Math.max(-0.3, Math.min(0.3, fwd * 0.012)), face, Math.max(-0.3, Math.min(0.3, -lat * 0.012)), 'YXZ');
    H.rotor.rotation.y += dt * 38; H.tail.rotation.x += dt * 60;
    // searchlight on the suspect (night only)
    const night = uNightP.value, ty0 = pl.vehicle ? pl.vehicle.y : (pl.y || 0);
    H.root.updateMatrixWorld(true); H.tgt.position.copy(H.root.worldToLocal(_gv.set(H.lx, ty0, H.lz)));
    H.spot.intensity = H.leaving ? 0 : night * 300;
    H.cone.material.opacity = H.leaving ? 0 : night * 0.1; H.cone.position.set(H.x, H.y + 0.6, H.z);
    { const ddx = H.lx - H.x, ddz = H.lz - H.z, ddy = ty0 - (H.y + 0.6), L = Math.hypot(ddx, ddy, ddz) || 1; H.cone.scale.set(1, L / 60, 1); H.cone.quaternion.setFromUnitVectors(_up, _gv2.set(-ddx / L, -ddy / L, -ddz / L)); }
    // marksman fire at 4+ stars
    H.shootT -= dt; const d = Math.hypot(H.x - px, H.z - pz);
    if (!H.leaving && W.stars >= 4 && d < 90 && W.heliSees && H.shootT <= 0) { H.shootT = 2.2 + Math.random() * 1.4; const m = { x: H.x, y: H.y - 0.5, z: H.z }, dd = Math.hypot(px - H.x, pz - H.z, ty0 - H.y) || 1;
      fx.muzzle?.(m, { x: (px - H.x) / dd, y: (ty0 - H.y) / dd, z: (pz - H.z) / dd }, 'rifle', { light: true }); events.onShot?.(m, d); if (Math.random() < 0.25 + (W.stars - 4) * 0.1) events.onPlayerHit?.(pl.vehicle ? 4 : 9); }
    if (H.leaving && d > 450) { G.scene.remove(H.root, H.cone); W.heli = null; events.onHeli?.(false); }
  }
  function roadblock(v) {
    const sp = Math.hypot(v.vx, v.vz), ux = v.vx / sp, uz = v.vz / sp, ax = v.x + ux * 90, az = v.z + uz * 90;
    let best = null, bd = 30; for (const p of roadPts) { const dd = Math.hypot(p[0] - ax, p[1] - az); if (dd < bd && isLand(p[0], p[1])) { bd = dd; best = p; } }
    if (!best) return;
    for (const s of [-1, 1]) { const c = new Car(G, 'police', 0xf4f4f2, M, col); c.place(best[0] + uz * s * 2.6, best[1] - ux * s * 2.6, Math.atan2(uz, ux) + Math.PI / 2 + s * 0.35);
      c.police = true; c.siren = true; c.block = true; c.unit = { state: 'block', exitT: 0, cops: [] }; W.cars.push(c); traffic.cars.push(c); }
    events.onRoadblock?.();
  }
  W.update = (dt) => {
    const pl = getPlayer();
    const px = pl.vehicle ? pl.vehicle.x : pl.x, pz = pl.vehicle ? pl.vehicle.z : pl.z;
    const onWater = pl.vehicle ? (pl.vehicle.kind === 'ferry' || pl.vehicle.kind === 'policeboat') : pl.swimming;
    // line of sight from any unit
    let seen = false;
    for (const u of [...W.cars, ...W.cops.map((c) => ({ x: c.ch.position.x, z: c.ch.position.z })), ...W.boats]) {
      const d = Math.hypot(u.x - px, u.z - pz);
      if (d < 60 + W.stars * 15 && col.segment(u.x, u.z, px, pz, 1e9, 3) >= 1) { seen = true; break; }
    }
    // the helicopter spots the suspect near where it is looking (its searchlight footprint), unless they are under cover:
    // a shop awning, the BP canopy, a jetty or bridge deck, the Connect South canopies
    const H = W.heli;
    W.heliSees = !!H && !H.leaving && Math.hypot(H.lx - px, H.lz - pz) < 34 + (W.heliSees ? 22 : 0) && Math.hypot(H.x - px, H.z - pz) < 150 && !(!pl.vehicle && isCovered(px, pz));
    if (W.heliSees) seen = true;
    W.crimeT = Math.max(0, W.crimeT - dt);
    if (W.stars >= 2 && W.stars < 4 && seen) { W.heat += dt; if (W.heat > 40) { W.heat = 0; W.add(1, 'heat'); } } else W.heat = Math.max(0, W.heat - dt * 0.5);
    if (W.stars > 0) {
      if (seen || W.locked) { W.searchT = 0; W.lastSeen.x = px; W.lastSeen.z = pz; }
      else { W.searchT += dt; if (W.searchT > 12 + W.stars * 6) { W.clear(); events.onEvaded?.(); } }
      W.seen = seen || W.locked;
    }
    W.flash = W.stars > 0 && !W.seen ? 1 : 0;
    // spawn response
    W.spawnT -= dt;
    const wantCars = onWater ? 0 : [0, 1, 2, 3, 5, 6][W.stars];
    const wantBoats = onWater ? Math.min(3, Math.ceil(W.stars / 2) + (W.stars >= 2 ? 1 : 0)) : 0;
    if (W.stars > 0 && W.spawnT <= 0) {
      if (W.cars.filter((c) => !c.wrecked).length < wantCars) spawnCar({ x: px, z: pz });
      if (W.boats.length < wantBoats) spawnBoat({ x: px, z: pz });
      W.spawnT = W.stars >= 4 ? 2.2 : 3.5;
    }
    updateHeli(dt, pl, px, pz);
    // 4+ stars: roadblocks across the road ahead of a fleeing driver (two cruisers angled across it, officers out)
    W.blockT = (W.blockT ?? 12) - dt;
    if (W.stars >= 4 && pl.vehicle && pl.vehicle.K && W.blockT <= 0 && Math.hypot(pl.vehicle.vx, pl.vehicle.vz) > 8) { W.blockT = 22; roadblock(pl.vehicle); }
    // ---- cars: pursue (pure pursuit on the target, ignore lanes), ram, stop near a pedestrian player
    for (let i = W.cars.length - 1; i >= 0; i--) {
      const c = W.cars[i];
      if (c === pl.vehicle) continue;
      const d = Math.hypot(c.x - px, c.z - pz);
      if ((W.stars === 0 && d > 200) || c.sunk || d > 500) { c.dispose(); W.cars.splice(i, 1); const ti = traffic.cars.indexOf(c); if (ti >= 0) traffic.cars.splice(ti, 1); continue; }
      c.ai = null; c.siren = W.stars > 0;
      if (W.stars === 0) { c.throttle = 0; c.brake = 0.5; c.update(dt); continue; }
      const tx = W.seen ? px : W.lastSeen.x, tz = W.seen ? pz : W.lastSeen.z;
      // lead the target a little
      const lead = pl.vehicle ? 0.6 : 0;
      const ax = tx + (pl.vehicle ? pl.vehicle.vx * lead : 0), az = tz + (pl.vehicle ? pl.vehicle.vz * lead : 0);
      let want = Math.atan2(az - c.z, ax - c.x);
      // avoid buildings: probe ahead, steer away from hits
      const probe = col.segment(c.x, c.z, c.x + Math.cos(c.h) * 14, c.z + Math.sin(c.h) * 14, 1e9, 2);
      if (probe < 1) want += 0.9 * (Math.sin(G.t * 0.7 + i) > 0 ? 1 : -1);
      // never drive into the river: probe the road ahead for water and turn along the shore instead
      { const la = 8 + Math.max(0, c.speed) * 0.8, wx = c.x + Math.cos(c.h) * la, wz = c.z + Math.sin(c.h) * la;
        if (!isLand(wx, wz)) { c.waterT = 0.8; want = c.h + (isLand(c.x + Math.cos(c.h + 0.9) * la, c.z + Math.sin(c.h + 0.9) * la) ? 0.9 : -0.9); } }
      let dh = Math.atan2(Math.sin(want - c.h), Math.cos(want - c.h));
      const v = c.speed;
      if (!pl.vehicle && d < 14) {
        c.throttle = 0; c.brake = 1; c.steer = 0;
        if (Math.abs(v) < 1.5 && c.unit.cops.length === 0) { // officers get out
          for (const s of [1, -1]) { const ox = c.x - Math.sin(c.h) * 1.4 * s, oz = c.z + Math.cos(c.h) * 1.4 * s; c.unit.cops.push(spawnCop(ox, oz, c)); }
        }
      } else if (v < -0.5 && Math.abs(dh) > 2.2) { c.throttle = 1; c.steer = Math.sign(dh); } // stuck reversing → go
      else {
        if (Math.abs(dh) > 2.0 && d < 25) { c.throttle = -1; c.steer = -Math.sign(dh); }
        else { c.throttle = Math.abs(dh) > 1.2 ? 0.55 : 1; c.steer = Math.max(-1, Math.min(1, dh * 2.5)); }
        c.brake = 0; c.hand = Math.abs(dh) > 1.0 && v > 12 ? 1 : 0;
      }
      if ((c.waterT = (c.waterT || 0) - dt) > 0) { c.throttle = Math.min(c.throttle, c.speed > 4 ? 0 : 0.4); c.brake = c.speed > 4 ? 1 : 0; }
      if (c.block) { c.throttle = 0; c.brake = 1; c.steer = 0; c.hand = 0; if (d < 32 && c.unit.cops.length === 0) for (const s of [1, -1]) { const ox = c.x - Math.sin(c.h) * 1.4 * s, oz = c.z + Math.cos(c.h) * 1.4 * s; const cp = spawnCop(ox, oz, c); cp.doorT = 0.3; c.unit.cops.push(cp); } }
      else if (W.stars >= 4 && Math.abs(dh) < 1.2 && pl.vehicle) { c.throttle = 1; c.brake = 0; }   // 4+: no holding back, ram
      c.update(dt);
      if (Math.abs(c.speed) > 2.5) peds.hitByVehicle(c);
      // 3+ stars: the passenger leans out and fires at a suspect within ~28 m
      c.shootT = (c.shootT ?? 1.5) - dt;
      if (W.stars >= 3 && !c.block && d < 28 && d > 4 && c.shootT <= 0 && col.segment(c.x, c.z, px, pz, 1e9, 2) >= 1) {
        c.shootT = Math.max(0.7, 1.6 - W.stars * 0.15) + Math.random() * 0.6;
        const m = { x: c.x - Math.sin(c.h) * 1.0, y: c.y + 1.3, z: c.z + Math.cos(c.h) * 1.0 }, dl = Math.hypot(px - m.x, pz - m.z) || 1;
        fx.muzzle?.(m, { x: (px - m.x) / dl, y: 0, z: (pz - m.z) / dl }, 'pistol', { light: true }); events.onShot?.(m, d);
        if (Math.random() < 0.18 + W.stars * 0.03) events.onPlayerHit?.(pl.vehicle ? 2.5 : 6);
      }
      // the player ramming a cruiser is assault on police
      if (pl.vehicle && pl.vehicle.K && pl.vehicle !== c) { const dv = Math.hypot(pl.vehicle.x - c.x, pl.vehicle.z - c.z), rv = Math.hypot(pl.vehicle.vx - c.vx, pl.vehicle.vz - c.vz); if (dv < 3.4 && rv > 7) W.crime(1, 'rammed police'); }
    }
    // ---- officers on foot: chase at a sprint; inside 30 m with a clear line at 2+ stars they stop, draw, square up
    // two-handed and fire aimed shots (the draw is the player's warning), side-stepping between shots; close in on a
    // player on foot to grab and cuff (BUSTED). Knocked-down officers fall like anyone else.
    for (let i = W.cops.length - 1; i >= 0; i--) {
      const cop = W.cops[i], ch = cop.ch, pos = ch.position;
      const d = Math.hypot(pos.x - px, pos.z - pz);
      if (W.stars === 0 || d > 220) {
        if (d > 120) { G.scene.remove(ch.root); W.cops.splice(i, 1); continue; }
      }
      if (ch.state !== 'ok') { ch.update(dt, groundAt(pos.x, pos.z, pos.y).y); cop.gun.visible = false; continue; }
      if (pl.vehicle && pl.vehicle.K && d < 2.0 && Math.abs(pl.vehicle.speed) > 5) { ch.knockDown(pl.vehicle.vx * 0.7, pl.vehicle.vz * 0.7, Math.abs(pl.vehicle.speed) > 14 ? 1 : 0.6); cop.gun.visible = false; W.crime(1, 'officer down'); continue; }
      cop.gun.visible = true;
      let target = 0, side = 0;
      ch.reachAt = null; ch.aimTarget = 0; ch.aimAt = null;
      if (W.stars > 0) {
        const want = Math.atan2(px - pos.x, pz - pos.z);
        cop.yaw += Math.atan2(Math.sin(want - cop.yaw), Math.cos(want - cop.yaw)) * Math.min(1, 7 * dt);
        if ((cop.doorT -= dt) > 0) target = 0;   // stepping out of the car
        else {
          const los = col.segment(pos.x, pos.z, px, pz, 1e9, 2) >= 1;
          const engage = W.stars >= 2 && d < 30 && d > 3.5 && los && !pl.swimming;
          cop.engaged = engage ? Math.min(1, cop.engaged + dt * 2) : Math.max(0, cop.engaged - dt * 1.5);
          if (engage) {
            ch.aimTarget = 1; _aimP.set(px, (pl.vehicle ? pl.vehicle.y + 0.9 : pl.y + 1.25), pz); ch.aimAt = _aimP;
            // side-step between shots, slow advance when far
            // feet planted while aiming; between volleys a quick side-step to a new firing spot
            cop.strafeT -= dt; if (cop.strafeT <= 0) { cop.strafeT = 2.4 + Math.random() * 2.2; cop.strafe = Math.random() < 0.5 ? 0 : (Math.random() < 0.5 ? 1 : -1); cop.stepT = 0.55; }
            cop.stepT = Math.max(0, (cop.stepT || 0) - dt); side = cop.stepT > 0 ? cop.strafe * 1.6 : 0; target = 0;
            if (cop.stepT > 0) ch.aimTarget = 0.6;
            cop.shootT -= dt;
            if (ch.aimW > 0.85 && cop.shootT <= 0) {
              cop.shootT = 0.55 + Math.random() * 0.7 - W.stars * 0.05; ch.aimKick = 1;
              const hb = ch.bones.Bip01_R_Hand, m = hb ? hb.getWorldPosition(_gv) : _gv.set(pos.x, pos.y + 1.4, pos.z);
              const dx = px - m.x, dz = pz - m.z, dl = Math.hypot(dx, dz) || 1, muzzle = { x: m.x + dx / dl * 0.2, y: m.y + 0.03, z: m.z + dz / dl * 0.2 };
              fx.muzzle?.(muzzle, { x: dx / dl, y: 0, z: dz / dl }, 'pistol', { light: true });
              events.onShot?.(muzzle, d);
              if (Math.random() < 0.34 - d * 0.006 + W.stars * 0.03) events.onPlayerHit?.(pl.vehicle ? 3 : 7 + Math.random() * 5);
            }
          } else {
            target = pl.vehicle ? (d > 6 ? 5.6 : 0) : d > 1.3 ? (d > 9 ? 6.0 : d > 3.5 ? 4.2 : 2.0) : 0;
            // arrest: hands on a pedestrian player who isn't sprinting away
            if (!pl.vehicle && d < 2.4 && !pl.swimming) { const hb = pl.ch?.bones?.Bip01_Spine2; ch.reachAt = hb ? hb.getWorldPosition(_gv2) : _gv2.set(px, pl.y + 1.2, pz); }
          }
        }
        if (!pl.vehicle && d < 1.6 && !pl.swimming) { cop.arrestT += dt; if (cop.arrestT > 1.1 && pl.speed < 4.5) events.onBusted?.(); } else cop.arrestT = Math.max(0, cop.arrestT - dt);
      }
      cop.speed += (target - cop.speed) * Math.min(1, 5 * dt);
      cop.side = (cop.side || 0) + (side - (cop.side || 0)) * Math.min(1, 4 * dt);
      const sx = Math.cos(cop.yaw), sz = -Math.sin(cop.yaw);
      let nx = pos.x + Math.sin(cop.yaw) * cop.speed * dt + sx * cop.side * dt, nz = pos.z + Math.cos(cop.yaw) * cop.speed * dt + sz * cop.side * dt;
      const c = col.circleVsWorld(nx, nz, 0.3); if (c.hit) { nx = c.x; nz = c.z; cop.strafe = -cop.strafe; }
      if (groundAt(nx, nz, pos.y).water) { nx = pos.x; nz = pos.z; }
      pos.x = nx; pos.z = nz; ch.speed = Math.hypot(cop.speed, cop.side); ch.root.rotation.y = cop.yaw;
      ch.update(dt, groundAt(nx, nz, pos.y).y);
      // pistol: in the right hand while aiming, on the right hip otherwise
      const hb = ch.bones.Bip01_R_Hand;
      if (ch.aimW > 0.3 && hb) { hb.getWorldPosition(_gv); ch.root.worldToLocal(_gv); cop.gun.position.copy(_gv); cop.gun.position.z += 0.04; cop.gun.rotation.set(-0.08 * ch.aimKick - 0.04, 0, 0); }
      else { cop.gun.position.set(-0.2, 0.93, -0.02); cop.gun.rotation.set(Math.PI / 2 + 0.1, 0, 0); }
    }
    // ---- water police: intercept + ram the player's boat
    for (let i = W.boats.length - 1; i >= 0; i--) {
      const b = W.boats[i];
      if (b === pl.vehicle) continue;
      const d = Math.hypot(b.x - px, b.z - pz);
      if ((W.stars === 0 && d > 150) || d > 900) { G.scene.remove(b.root); G.scene.remove(b.wake.mesh); W.boats.splice(i, 1); continue; }
      if (W.stars === 0) { b.throttle = 0.2; b.steer = 0.3; b.update(dt); continue; }
      const tv = pl.vehicle || { vx: 0, vz: 0 };
      const lead = Math.min(3, d / 14);
      const tx = px + tv.vx * lead, tz = pz + tv.vz * lead;
      const want = Math.atan2(tz - b.z, tx - b.x);
      const dh = Math.atan2(Math.sin(want - b.h), Math.cos(want - b.h));
      b.steer = Math.max(-1, Math.min(1, dh * 2)); b.throttle = d < 10 ? 0.6 : 1;
      b.update(dt);
      // ram / contact with the player's boat
      if (pl.vehicle && pl.vehicle.P) {
        const v = pl.vehicle, m = (v.model.L + b.model.L) * 0.3;
        if (d < m) {
          const nx = (v.x - b.x) / (d || 1), nz = (v.z - b.z) / (d || 1); const pen = m - d;
          v.x += nx * pen * 0.25; v.z += nz * pen * 0.25; b.x -= nx * pen * 0.75; b.z -= nz * pen * 0.75;
          const rv = (v.vx - b.vx) * nx + (v.vz - b.vz) * nz;
          if (rv < -1) { const j = -rv; v.vx += nx * j * 0.35; v.vz += nz * j * 0.35; b.vx -= nx * j * 1.2; b.vz -= nz * j * 1.2; v.health -= j * 1.6; events.onRam?.(j, b); }
        }
        // officers on deck shoot at 3 stars
        b.shootT = (b.shootT ?? 2) - dt;
        if (W.stars >= 3 && d < 45 && b.shootT <= 0) { b.shootT = 1.2 + Math.random(); fx.muzzle?.({ x: b.x, y: b.y + 2, z: b.z }, { x: (px - b.x) / d, y: 0, z: (pz - b.z) / d }, 'rifle', { light: true }); events.onShot?.({ x: b.x, y: 2, z: b.z }, d); if (Math.random() < 0.3) events.onPlayerHit?.(4); }
      }
    }
  };
  W.reset = () => {
    for (const c of W.cars) { c.dispose(); const ti = traffic.cars.indexOf(c); if (ti >= 0) traffic.cars.splice(ti, 1); }
    for (const c of W.cops) G.scene.remove(c.ch.root);
    for (const b of W.boats) { G.scene.remove(b.root); G.scene.remove(b.wake.mesh); }
    if (W.heli) { G.scene.remove(W.heli.root, W.heli.cone); W.heli = null; events.onHeli?.(false); }
    W.cars.length = 0; W.cops.length = 0; W.boats.length = 0; W.stars = 0; W.searchT = 0; W.heat = 0;
  };
  return W;
}
