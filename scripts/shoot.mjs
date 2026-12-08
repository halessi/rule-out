// Headless screenshots and a scripted play-through. Usage: node scripts/shoot.mjs <url> <outdir>
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
async function run(name, viewport, tier) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  await page.goto(url + (tier ? `?tier=${tier}` : ''), { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${name}-1-triage.png` });
  await page.click('button:has-text("Take the case")');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/${name}-2-bay.png` });
  // Click the patient through the UI-free hook (canvas picking is covered by eye).
  await page.evaluate(() => window.__game.app.openPanel('patient'));
  await page.waitForTimeout(1200);
  await page.click('button:has-text("Ask about the presenting complaint")');
  await page.click('button:has-text("Examine the legs")');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}-3-patient.png` });
  await page.click('[data-tool="orders"]');
  await page.fill('input[type=search]', 'ctpa');
  await page.keyboard.press('Enter');
  await page.fill('input[type=search]', 'heparin');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}-4-orders.png` });
  await page.keyboard.press('Enter');
  await page.click('[data-tool="journal"]');
  await page.click('.dx-list >> text=Asthma exacerbation');
  await page.click('.dx-list >> text=Panic attack');
  await page.click('[data-tool="wait"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${name}-5-result.png` });
  await page.click('[data-tool="commit"]');
  await page.click('label:has-text("Pulmonary embolism")');
  await page.click('label:has-text("Step-down")');
  await page.click('button:has-text("Commit and end the case")');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${name}-6-debrief.png` });
  const info = await page.evaluate(() => ({ loadMs: window.__game.loadMs, fps: window.__game.stage?.fps, tier: window.__game.stage?.tier, calls: window.__game.stage?.renderer.info.render.calls }));
  console.log(name, JSON.stringify(info));
  await page.close();
}
await run('desktop', { width: 1280, height: 800 }, process.env.TIER);
await run('phone', { width: 390, height: 844 }, process.env.TIER);
// Crash path: wait idle at 2d fallback to check the crash and fallback.
const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
p.on('pageerror', (e) => errors.push(`2d: ${e.message}`));
await p.goto(url + '?2d', { waitUntil: 'networkidle' });
await p.click('button:has-text("Take the case")');
await p.evaluate(() => window.__game.app['sim'].advanceTo(200 * 60));
await p.waitForTimeout(4000);
await p.screenshot({ path: `${out}/fallback-crash-debrief.png` });
await browser.close();
console.log(errors.length ? errors.join('\n') : 'no console errors');
