// one page load, then evaluate a list of JS expressions and print their JSON results (numeric probes, no screenshots)
import { chromium } from 'playwright';
import { startServer } from '../serve.mjs';
const s = await startServer('/home/claude/perth/dist/index.html');
const b = await chromium.launch({ channel: 'chrome', headless: false, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 180 } });
await p.goto(s.url + '?autostart=1&dynres=0&q=low');
await p.waitForFunction(() => window.__ready === true, null, { timeout: 1500000 });
const probes = JSON.parse(process.argv[2]);
for (const [name, js] of probes) { const r = await p.evaluate(js); console.log(name, JSON.stringify(r)); }
await b.close(); s.close();
