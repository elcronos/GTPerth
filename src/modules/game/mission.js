// Mission "THE ZOO RUN": the demo's one story mission, a race against the clock that walks through the core GTA loop
// (on foot, a hijack, a boat chase with an escalating wanted level and a police helicopter, a stolen car, a finish line).
//
// The pitch: KEVIN, a rogue AI, has taken over every smart BBQ on Earth. When the clock runs out he cranks them all to
// MAXIMUM. The kill switch is in the player's esky, and KEVIN's server is hidden at Perth Zoo, under the crocodile
// ("nobody checks under the crocodile"). KEVIN has closed every road out of the city (the cordon around the playable
// area, world/cordon.js), so the only way across the river in time is to steal the ferry.
//   1. Get to the Elizabeth Quay Jetty (a few seconds on foot)
//   2. Hijack the ferry -> 2 stars, the Water Police launch
//   3. Cross Perth Water to Mends Street Jetty; halfway across: 3 stars and POLAIR (the police helicopter)
//   4. Get to the Perth Zoo gates on Labouchere Rd (~600 m; Dr Sheila buys +20 s at Mends St; running it is too slow,
//      one of the cars parked on Mends Street makes it with room to spare)
// Beat the clock -> WORLD SAVED, $50,000 plus $250 for every second left. Out of time -> KEVIN WINS (restart).
// WASTED / BUSTED also restart the run. Then free roam.
import { PLACES, heightAt } from '../../map.js';
import { Group, Mesh, CylinderGeometry, RingGeometry, MeshBasicMaterial, AdditiveBlending, CanvasTexture, DoubleSide, SRGBColorSpace } from 'three';

export const REWARD = 50000, TIME_BONUS = 250;
export const TIME_LIMIT = 240;   // seconds. On foot all the way takes ~265 s; with a car from Mends St ~190 s
export const ZOO_GATE = [-362, 1819];   // the entry court of Perth Zoo, 20 Labouchere Rd (opens west onto the road)
export const STEPS = ['Get to the Elizabeth Quay Jetty', 'Hijack the ferry', 'Cross to Mends Street Jetty', 'Get to Perth Zoo'];
const SHEILA = 'DR SHEILA · PERTH ZOO', KEVIN = 'KEVIN';
export function createMission(G, { hud, getPlayer, ferry, wanted, events }) {
  const M = { step: 'intro', t: 0, done: false, stage: 0, escalated: false, clock: TIME_LIMIT, warned: {} };
  const ROUTE_TO_JETTY = [[40, -212], [24, -198], [12, -160], [8, -127]];
  const ROUTE_TO_MENDS = [[60, -90], [30, -30], [0, 40], [-60, 300], [-160, 950], [-182, 1235]];
  const ROUTE_TO_ZOO = [[-206, 1330], [-252, 1374], [-282, 1420], [-316, 1473], [-345, 1518], [-384, 1576], [-422, 1635], [-437, 1662], [-428, 1687], [-408, 1740], [-391, 1786], ZOO_GATE];
  const pos = () => { const p = getPlayer(); return p.vehicle ? [p.vehicle.x, p.vehicle.z] : [p.x, p.z]; };
  const card = () => hud.missionCard?.('THE ZOO RUN', STEPS, M.stage);
  let run = 0;   // a restart cancels the lines still queued from the last attempt
  const say = (who, text, icon, ms = 0) => { const r = run; setTimeout(() => { if (r === run && (!M.done || M.step === 'passed')) hud.message(who, text, icon); }, ms); };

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
  const setMarker = (xz, y, s = 1) => { if (!xz) { marker.grp.visible = false; return; } marker.grp.visible = true; marker.grp.scale.set(s, 1, s); marker.grp.position.set(xz[0], y ?? Math.max(0.3, heightAt(xz[0], xz[1])), xz[1]); };

  M.start = () => {
    run++;
    Object.assign(M, { step: 'goto', t: 0, done: false, stage: 0, escalated: false, clock: TIME_LIMIT, warned: {} });
    hud.big('mission', 'THE ZOO RUN', 'Save the world. Take public transport.', 4.5);
    say(SHEILA, 'Courier? Listen. A rogue AI called <b>KEVIN</b> has hacked every smart BBQ on Earth. When that clock hits zero he cranks them all to <b>MAXIMUM</b>.', '🐊', 1200);
    say(SHEILA, 'The kill switch is in your esky. KEVIN\'s server is at <b>Perth Zoo</b>, under the crocodile. Bridges are locked. Steal the <b>ferry</b>. GO!', '🐊', 7500);
    hud.objective('Get to the <b>Elizabeth Quay Jetty</b>. The ferry is the only way across.');
    hud.target = [8, -127]; hud.route = ROUTE_TO_JETTY; card(); hud.timer?.(M.clock);
  };
  M.onBoardFerry = () => {
    if (M.step !== 'goto' && M.step !== 'reboard') return;
    const first = M.step === 'goto';
    M.step = 'cross'; M.t = 0; M.stage = 2; card();
    hud.objective('Cross the river to <b>Mends Street Jetty</b>.');
    hud.target = [PLACES.mendsHead[0], PLACES.mendsHead[1]]; hud.route = ROUTE_TO_MENDS;
    if (first) {
      wanted.setMin(2);
      hud.goLive(26);
      say('TRANSPERTH', 'Transperth reminds passengers that hijacking is not a valid fare.', 'T', 1500);
      say(KEVIN, 'Hello, meat. I closed every road out of the city. The boat was an oversight. I am learning.', '🔥', 8000);
    }
  };
  M.onLeaveFerry = () => { if (M.step === 'cross') { M.step = 'reboard'; hud.objective('Get back on the <b>ferry</b>. The clock is still running.'); hud.target = [ferry.x, ferry.z]; hud.route = [[ferry.x, ferry.z]]; } };
  const toZoo = () => {
    M.step = 'zoo'; M.stage = 3; M.t = 0; card();
    hud.objective('Get to <b>Perth Zoo</b>. Up Mends Street, then left on Labouchere Rd. <i>Faster in a car.</i>');
    hud.target = ZOO_GATE; hud.route = ROUTE_TO_ZOO;
    // a checkpoint lift: Dr Sheila buys a little time (on foot from here it is still too slow; a car makes it with room)
    M.clock += 20; hud.timer?.(M.clock, true);
    say(SHEILA, 'South Perth! I threw a bucket of water on KEVIN\'s router: <b>+20 seconds</b>. The Zoo is up <b>Mends Street</b>, then left on Labouchere. Borrow a car. For science.', '🐊', 400);
  };
  // stepping off at Mends Street (the ferry ties up by itself), or berthing there
  M.onBerth = (where) => { if ((M.step === 'cross' || M.step === 'reboard') && where === 'mends') toZoo(); };
  M.fail = (kind) => { if (M.step === 'failed' || M.step === 'passed') return; M.prev = M.step; M.step = 'failed'; run++; hud.objective(''); hud.route = null; hud.target = null; hud.timer?.(null); setMarker(null); events.onFail?.(kind); };
  const win = () => {
    const left = Math.max(0, Math.ceil(M.clock)), bonus = left * TIME_BONUS;
    M.step = 'passed'; M.done = true; M.stage = 4; M.left = left; M.bonus = bonus; card();
    hud.objective(''); hud.route = null; hud.target = null; hud.timer?.(null); setMarker(null);
    events.onPassed?.({ left, bonus });
  };
  M.update = (dt) => {
    M.t += dt;
    const p = getPlayer(), [px, pz] = pos();
    marker.ring.scale.setScalar(1 + 0.15 * Math.sin(G.t * 4)); marker.beam.material.opacity = 0.75 + 0.25 * Math.sin(G.t * 2.2);
    const live = M.step === 'goto' || M.step === 'cross' || M.step === 'reboard' || M.step === 'zoo';
    if (live) {
      M.clock -= dt; hud.timer?.(Math.max(0, M.clock));
      if (M.clock <= 60 && !M.warned[60]) { M.warned[60] = 1; say(KEVIN, 'One minute. I have preheated Rottnest.', '🔥'); }
      if (M.clock <= 20 && !M.warned[20]) { M.warned[20] = 1; say(SHEILA, 'TWENTY SECONDS! I can smell sausages from here!', '🐊'); }
      if (M.clock <= 0) { M.fail('kevin'); return; }
    }
    if (M.step === 'goto') {
      const near = Math.hypot(px - ferry.x, pz - ferry.z) < 26;
      if (near && M.stage === 0) { M.stage = 1; card(); hud.objective('<b>Hijack the ferry.</b> Walk up to it and press <kbd>F</kbd>.'); }
      if (!near && M.stage === 1) { M.stage = 0; card(); hud.objective('Get to the <b>Elizabeth Quay Jetty</b>. The ferry is the only way across.'); }
      setMarker(M.stage === 0 ? [8, -127] : null, 0.9);
    }
    if (M.step === 'reboard') {
      hud.target = [ferry.x, ferry.z]; hud.route = [[ferry.x, ferry.z]]; setMarker(null);
      if (Math.hypot(px - PLACES.mendsJetty[0], pz - PLACES.mendsJetty[1]) < 120 && pz > 1150) toZoo();   // got off at Mends St anyway
    }
    if (M.step === 'cross') {
      if (ferry.health <= 0) { M.fail('ferry'); return; }
      const [hx, hz] = PLACES.mendsHead;
      const d = Math.hypot(ferry.x - hx, ferry.z - hz);
      setMarker(d > 25 ? [hx, hz] : null, 0.4);
      // halfway across: the response escalates to three stars and the police helicopter
      if (!M.escalated && ferry.z > 480 && wanted.stars > 0) { M.escalated = true; if (wanted.stars < 3) wanted.add(3 - wanted.stars, 'escalate');
        say('POLICE SCANNER', 'POLAIR 61 airborne. Suspect has stolen a ferry. Repeat: a FERRY.', '📻', 200); }
      if (d < 90) hud.objective(`Pull up at <b>Mends Street Jetty</b> and press <kbd>F</kbd> to jump off. <u>${Math.round(Math.abs(ferry.speed) * 3.6)} km/h</u>`);
      else if (M.t > 1) hud.objective('Cross the river to <b>Mends Street Jetty</b>.');
      if (d < 34 && Math.abs(ferry.speed) < 4.2 && p.vehicle === ferry) toZoo();
    }
    if (M.step === 'zoo') {
      const d = Math.hypot(px - ZOO_GATE[0], pz - ZOO_GATE[1]);
      setMarker(d > 4 ? ZOO_GATE : null, undefined, 1.6);
      if (d < (p.vehicle ? 9 : 4.5)) win();
    }
    if (M.step === 'passed' || M.step === 'failed') setMarker(null);
    // blips
    const bl = [];
    if (M.step === 'goto') bl.push({ x: PLACES.ferryDock[0], z: PLACES.ferryDock[1], kind: 'mission' });
    if (M.step === 'cross') bl.push({ x: PLACES.mendsHead[0], z: PLACES.mendsHead[1], kind: 'mission' });
    if (M.step === 'zoo') bl.push({ x: ZOO_GATE[0], z: ZOO_GATE[1], kind: 'mission' });
    if (M.step === 'reboard' || M.step === 'goto') bl.push({ x: ferry.x, z: ferry.z, kind: 'ferry' });
    M.blips = bl;
  };
  return M;
}
