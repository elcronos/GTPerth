// Mission "THE ZOO RUN" (the demo's one story mission, built to show the core GTA loop: on foot, a hijack, a vehicle
// chase with an escalating wanted level and a police helicopter, then losing the cops on land).
//   1. Get to the Elizabeth Quay Jetty (on foot, a few seconds from the spawn)
//   2. Hijack the ferry MV Tricia (the skipper is thrown off) -> 2 stars, the Water Police launch
//   3. Cross Perth Water to Mends Street Jetty; halfway across it goes to 3 stars and POLAIR (the police helicopter)
//      joins the chase; berth slowly at the jetty
//   4. Lose the cops in South Perth (wanted level back to zero) -> MISSION PASSED, $50,000
// Lose: WASTED (you or the ferry destroyed) / BUSTED. Then free roam.
import { PLACES, heightAt } from '../../map.js';
import { Group, Mesh, CylinderGeometry, RingGeometry, MeshBasicMaterial, AdditiveBlending, CanvasTexture, DoubleSide, SRGBColorSpace } from 'three';

export const REWARD = 50000;
export const STEPS = ['Get to the Elizabeth Quay Jetty', 'Hijack the ferry', 'Cross to Mends Street Jetty', 'Lose the cops'];
export function createMission(G, { hud, getPlayer, ferry, wanted, events }) {
  const M = { step: 'intro', t: 0, done: false, stage: 0, escalated: false };
  const ROUTE_TO_JETTY = [[40, -212], [24, -198], [12, -160], [8, -127]];
  const ROUTE_TO_MENDS = [[60, -90], [30, -30], [0, 40], [-60, 300], [-160, 950], [-182, 1235]];
  const pos = () => { const p = getPlayer(); return p.vehicle ? [p.vehicle.x, p.vehicle.z] : [p.x, p.z]; };
  const card = () => hud.missionCard?.('THE ZOO RUN', STEPS, M.stage);
  const say = (who, text, icon, ms = 0) => setTimeout(() => { if (!M.done || who === 'SHAZ') hud.message(who, text, icon); }, ms);

  // ---- GTA-style destination marker: a soft yellow light column with a pulsing ground ring at the target
  const marker = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, 'rgba(255,214,64,0.85)'); gr.addColorStop(0.25, 'rgba(255,200,40,0.35)'); gr.addColorStop(1, 'rgba(255,190,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
    const grp = new Group(); grp.name = 'mission-marker';
    const beam = new Mesh(new CylinderGeometry(1.3, 1.3, 26, 24, 1, true), new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, fog: false }));
    beam.position.y = 13; grp.add(beam);
    const ring = new Mesh(new RingGeometry(1.5, 2.0, 40), new MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.8, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, fog: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; grp.add(ring);
    grp.visible = false; grp.userData.noReflect = true; G.scene.add(grp);
    return { grp, ring, beam };
  })();
  const setMarker = (xz, y) => { if (!xz) { marker.grp.visible = false; return; } marker.grp.visible = true; marker.grp.position.set(xz[0], y ?? Math.max(0.3, heightAt(xz[0], xz[1])), xz[1]); };

  M.start = () => {
    M.step = 'goto'; M.t = 0; M.done = false; M.stage = 0; M.escalated = false;
    hud.big('mission', 'THE ZOO RUN', 'Steal the Transperth ferry and take it to South Perth', 4.5);
    say('SHAZ', 'Oi. The zoo ferry is sitting at the <b>Elizabeth Quay Jetty</b>. Get it to <b>Mends Street</b> in South Perth. Fifty grand, cash. Try not to sink it.', 'S', 1200);
    hud.objective('Go to the <b>Elizabeth Quay Jetty</b>.');
    hud.target = [8, -127]; hud.route = ROUTE_TO_JETTY; card();
  };
  M.onBoardFerry = () => {
    if (M.step !== 'goto' && M.step !== 'reboard') return;
    const first = M.step === 'goto';
    M.step = 'cross'; M.t = 0; M.stage = 2; card();
    hud.objective('Cross Perth Water to <b>Mends Street Jetty</b>, South Perth.');
    hud.target = [PLACES.mendsHead[0], PLACES.mendsHead[1]]; hud.route = ROUTE_TO_MENDS;
    if (first) {
      wanted.setMin(2);
      hud.goLive(26);
      say('SHAZ', 'Water Police are already on the radio. Out under the bridge and floor it.', 'S', 2500);
      say('TRANSPERTH ALERT', 'Elizabeth Quay to Mends St ferry service suspended due to an incident. Please use the 30/31 bus.', 'T', 9000);
    }
  };
  M.onLeaveFerry = () => { if (M.step === 'cross') { M.step = 'reboard'; hud.objective('Get back on the <i>ferry</i>.'); hud.target = [ferry.x, ferry.z]; hud.route = [[ferry.x, ferry.z]]; } };
  const toEvade = () => {
    M.step = 'evade'; M.stage = 3; M.t = 0; card();
    wanted.setMin(2);
    hud.objective('<b>Lose the cops.</b> Break line of sight and stay hidden until the stars go out.');
    hud.route = null; hud.target = null;
    say('SHAZ', 'Nice parking. Now ditch the heat: get off the boat and lose them in the backstreets. Grab a car if you need one.', 'S', 600);
  };
  M.onBerth = (where) => { if (M.step === 'cross' && where === 'mends') toEvade(); };
  M.fail = (kind) => { if (M.step === 'failed' || M.step === 'passed') return; M.prev = M.step; M.step = 'failed'; hud.objective(''); hud.route = null; hud.target = null; setMarker(null); events.onFail?.(kind); };
  M.update = (dt) => {
    M.t += dt;
    const p = getPlayer(), [px, pz] = pos();
    marker.ring.scale.setScalar(1 + 0.15 * Math.sin(G.t * 4)); marker.beam.material.opacity = 0.75 + 0.25 * Math.sin(G.t * 2.2);
    if (M.step === 'goto') {
      const near = Math.hypot(px - ferry.x, pz - ferry.z) < 26;
      if (near && M.stage === 0) { M.stage = 1; card(); hud.objective('<b>Hijack the ferry.</b> Walk up to it and press <kbd>F</kbd>.'); }
      if (!near && M.stage === 1) { M.stage = 0; card(); hud.objective('Go to the <b>Elizabeth Quay Jetty</b>.'); }
      setMarker(M.stage === 0 ? [8, -127] : null, 0.9);
    }
    if (M.step === 'reboard') { hud.target = [ferry.x, ferry.z]; hud.route = [[ferry.x, ferry.z]]; setMarker(null); }
    if (M.step === 'cross') {
      if (ferry.health <= 0) { M.fail('ferry'); return; }
      const [hx, hz] = PLACES.mendsHead;
      const d = Math.hypot(ferry.x - hx, ferry.z - hz);
      setMarker(d > 25 ? [hx, hz] : null, 0.4);
      // halfway across: the response escalates to three stars and the police helicopter
      if (!M.escalated && ferry.z > 480 && wanted.stars > 0) { M.escalated = true; if (wanted.stars < 3) wanted.add(3 - wanted.stars, 'escalate');
        say('POLICE SCANNER', 'POLAIR 61 airborne. Stolen Transperth ferry heading south across Perth Water. All units to Mends Street.', '📻', 200); }
      if (d < 70) hud.objective(`Slow down and berth at <b>Mends Street Jetty</b>. <u>${Math.round(Math.abs(ferry.speed) * 3.6)} km/h</u>`);
      else if (M.t > 1) hud.objective('Cross Perth Water to <b>Mends Street Jetty</b>, South Perth.');
      if (d < 34 && Math.abs(ferry.speed) < 4.2 && p.vehicle === ferry) toEvade();
    }
    if (M.step === 'evade') {
      setMarker(null);
      if (wanted.stars === 0 && M.t > 1) {
        M.step = 'passed'; M.done = true; M.stage = 4; card();
        hud.objective(''); hud.route = null; hud.target = null;
        events.onPassed?.();
      }
    }
    if (M.step === 'passed' || M.step === 'failed') setMarker(null);
    // blips
    const bl = [];
    if (M.step === 'goto') bl.push({ x: PLACES.ferryDock[0], z: PLACES.ferryDock[1], kind: 'mission' });
    if (M.step === 'cross') bl.push({ x: PLACES.mendsHead[0], z: PLACES.mendsHead[1], kind: 'mission' });
    if (M.step === 'reboard' || M.step === 'goto') bl.push({ x: ferry.x, z: ferry.z, kind: 'ferry' });
    M.blips = bl;
  };
  return M;
}
