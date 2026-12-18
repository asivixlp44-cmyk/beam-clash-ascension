// How long loading takes on a slow phone (Low, CPU 4x), step by step: the game's own [load] lines. Run: node tests/loadtime.mjs
import { startServer, startVite, stopAll, launch, sleep } from './lib.mjs';
await startServer(3379, { QA: '1', NO_BOTS: '1' });
await startVite();
const b = await launch();
const page = await b.newPage();
const c = await page.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('quality', 'low'); } catch (e) { /* */ } });
const t0 = Date.now();
page.on('console', (m) => { const s = m.text(); if (/^\[(load|prewarm)\]/.test(s)) console.log(String(Date.now() - t0).padStart(6), 'ms (page)', s); });
await page.goto('http://localhost:5893/?qa=1&uid=lt' + Date.now(), { waitUntil: 'domcontentloaded' });
console.log(String(Date.now() - t0).padStart(6), 'ms  page loaded');
for (let i = 0; i < 80; i++) { if (await page.evaluate(() => !!(window.__qa && window.__qa.state && window.__qa.state().joined !== false && document.querySelector('#loading') && document.querySelector('#loading').hidden))) break; await sleep(250); }
console.log(String(Date.now() - t0).padStart(6), 'ms  playing');
await b.close(); stopAll(); process.exit(0);
