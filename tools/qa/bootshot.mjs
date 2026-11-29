import { chromium } from 'playwright';
import { startServer } from '../serve.mjs';
const s = await startServer('/home/claude/perth/dist/index.html');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
for (const [w,h,n] of [[1280,720,'desk'],[390,844,'phone']]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, javaScriptEnabled: false });
  await p.goto(s.url); await p.waitForTimeout(2500);
  await p.screenshot({ path: `/tmp/boot_${n}.jpg`, quality: 85 }); await p.close();
}
await b.close(); s.close();
