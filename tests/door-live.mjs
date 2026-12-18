// One player on the real build, no QA hooks, keys and mouse only: train, beat Stage 1's boss, walk through its door.
import { startServer, stopAll, launch, open, sleep, shot } from './lib.mjs';
let fails = 0;
const check = (ok, msg) => { console.log((ok ? '  ok  ' : 'FAIL  ') + msg); if (!ok) fails++; };
await startServer(3379, {});
const browser = await launch();
try {
    const page = await open(browser, 'http://localhost:3379/', { w: 1280, h: 720, q: 'low', uid: 'live' + Date.now() });
    await page.evaluate(() => { window.__said = ''; new MutationObserver(() => { const t = document.body.innerText; if (/DOOR OPEN/i.test(t)) window.__said = 'open'; }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
    await sleep(1500);
    for (let i = 0; i < 150; i++) { await page.mouse.click(640, 300); await sleep(90); }
    await page.keyboard.press('KeyB'); await sleep(1800);
    await shot(page, 'live_1_boss');
    await page.keyboard.press('KeyE'); await sleep(1500);
    const inClash = () => page.evaluate(() => document.body.classList.contains('inclash'));
    check(await inClash(), 'the fight starts');
    for (let i = 0; i < 300 && await inClash(); i++) { await page.mouse.click(640, 300); await sleep(90); }
    await sleep(1800);
    await shot(page, 'live_2_open');
    check(await page.evaluate(() => window.__said) === 'open', 'the boss beaten: "DOOR OPEN!"');
    const secs = await page.evaluate(() => document.body.innerText.match(/Stage 2 \((\d+) s\)/)); console.log('  door:', secs && secs[1], 's');
    await page.keyboard.down('KeyW'); await sleep(3500); await page.keyboard.up('KeyW'); await sleep(600);
    await shot(page, 'live_3_through');
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); }
console.log(fails ? fails + ' problems' : 'all good');
process.exit(fails ? 1 : 0);
