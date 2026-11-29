// one page load, several A/B toggles of the same view (debugging a render regression) at 640x360
import { chromium } from 'playwright';
import { startServer } from '../serve.mjs';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/dbg'; mkdirSync(out, { recursive: true });
const s = await startServer('/home/claude/perth/dist/index.html');
const b = await chromium.launch({ channel: 'chrome', headless: false, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const logs = []; p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 300)); }); p.on('pageerror', (e) => logs.push('PAGEERR ' + e.message));
await p.goto(s.url + '?shot=1&autostart=1&dynres=0&q=high');
await p.waitForFunction(() => window.__ready === true, null, { timeout: 1500000 });
console.log('ready'); console.log(logs.slice(0, 12).join('\n'));
await p.evaluate(() => { const G = window.__G; document.documentElement.classList.add('shot'); G.clock.set(15.2); const P = G.game.player; P.teleport(-6, -322, Math.atan2(10, -36)); G.camLocked = false; P.camYaw = P.yaw + Math.PI; P.camPitch = 0.1; P.camPos.set(0, 0, 0); P.camTarget.set(0, 0, 0); for (let i = 0; i < 40; i++) P.updateCamera(1 / 30, 'foot'); G.post?.resetAdaptation?.(); });
const variants = JSON.parse(process.argv[3] || '[["base",""]]');
for (const [name, js] of variants) {
  await p.evaluate(js || '0'); await p.waitForTimeout(6000);
  await p.screenshot({ path: `${out}/${name}.jpg`, quality: 85, timeout: 600000 });
  const px = await p.evaluate(() => { const c = document.createElement('canvas'); return 0; });
  console.log(name, 'done', logs.length ? logs.slice(-3).join(' | ') : '');
}
await b.close(); s.close();
