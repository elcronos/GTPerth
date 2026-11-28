// City reflection probe: a cube capture of the real city around the action (towers, streets, trees, water),
// PMREM-filtered and used as scene.environment. Glass curtain walls, car paint, wet stone and the river then
// reflect the actual neighbouring buildings and the warm street below instead of an empty sky, and the ambient
// gets a ground bounce and a darker lower hemisphere (the old sky-only IBL lit everything like an open field).
//
// The capture itself is lit by the sky IBL (no feedback loop) with the sky in env mode (sun disk removed, clamped),
// 18 m above the focus. Re-captured when the sky env is re-baked (day cycle) and when the focus moves > 160 m.
// Cost: 6 scene renders at 64-256² + PMREM. Never per frame.
import { CubeCamera, WebGLCubeRenderTarget, HalfFloatType, PMREMGenerator, Vector3, Scene, Mesh, BoxGeometry, ShaderMaterial, BackSide } from 'three';

const SIZE = { low: 0, med: 64, high: 256, ultra: 256 };

export function createCityProbe(G, { sky }) {
  const size = SIZE[G.quality.tier] ?? 128;
  if (!size || G.params.get('cityprobe') === '0') return { capture() {}, update() {} };
  const cubeRT = new WebGLCubeRenderTarget(size, { type: HalfFloatType, generateMipmaps: false });
  const cam = new CubeCamera(1.5, 9500, cubeRT);
  const pmrem = new PMREMGenerator(G.renderer);
  // sanitise pass: one bad pixel (NaN/Inf from any material) would spread through the PMREM blur and black out the
  // whole city's ambient light, so the capture is copied through a filter that drops non-finite texels and clamps
  const cleanRT = new WebGLCubeRenderTarget(size, { type: HalfFloatType, generateMipmaps: false });
  const cleanCam = new CubeCamera(0.1, 10, cleanRT);
  const cleanScene = new Scene();
  cleanScene.add(new Mesh(new BoxGeometry(2, 2, 2), new ShaderMaterial({ side: BackSide, depthWrite: false, depthTest: false,
    uniforms: { tCube: { value: cubeRT.texture } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform samplerCube tCube; varying vec3 vDir; void main() { vec3 c = textureCube(tCube, vDir).rgb; bool bad = any(isnan(c)) || any(isinf(c)); c = bad ? vec3(0.05) : clamp(c, 0.0, 48.0); gl_FragColor = vec4(c, 1.0); }' })));
  let rt = null, skyTex = G.env, dirty = true, lastT = -1e9;
  const last = new Vector3(1e9, 0, 1e9);
  G.on('env', (t) => { skyTex = t; if (rt) G.scene.environment = rt.texture; dirty = true; });
  const api = {
    texture: null,
    capture() {
      const f = G.focus || G.camera.position;
      const gy = G.game?.groundY ? G.game.groundY(f.x, f.z) : 0;
      cam.position.set(f.x, gy + 18, f.z);
      const sc = G.scene, u = sky.material.uniforms, pe = u.uEnv.value;
      const hidden = []; for (const o of G.probeHide || []) if (o.visible) { o.visible = false; hidden.push(o); }
      sc.environment = skyTex; u.uEnv.value = 1;
      cam.update(G.renderer, sc);
      u.uEnv.value = pe; for (const o of hidden) o.visible = true;
      cleanCam.update(G.renderer, cleanScene);
      const next = pmrem.fromCubemap(cleanRT.texture);
      if (rt) rt.dispose(); rt = next; api.texture = rt.texture;
      sc.environment = rt.texture;
      last.copy(cam.position); lastT = G.t; dirty = false;
    },
    update() {},
  };
  G.on('update', () => {
    const f = G.focus || G.camera.position;
    if (G.game?.state?.mode === 'title') return;   // the title fly-over moves too fast to chase
    const moved = Math.hypot(f.x - last.x, f.z - last.z);
    if ((dirty && G.t - lastT > 10) || (moved > 220 && G.t - lastT > 1.5) || (G.params.has('shot') && moved > 60)) api.capture();
  });
  G.on('contextrestored', () => { dirty = true; });
  return api;
}
