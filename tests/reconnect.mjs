// A dropped connection, in a real browser: the socket's cut in the valley and in a beam clash. The game must carry on from where things
// really are: punches counting, a clash the server called off closed on the screen too, and the next fight there to be had.
// Run: node tests/reconnect.mjs
import { startServer, startVite, stopAll, launch, open, qa, sleep } from './lib.mjs';

let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
const st = (page) => qa(page, () => window.__qa.state());
const cutSocket = (page, slow) => page.evaluate((ms) => {
    const r = window.__qa.net.room;
    // (slow: the SDK waits this long before it tries to come back)
    if (ms) { r.reconnection.delay = ms; r.reconnection.minDelay = ms; r.reconnection.maxDelay = ms; r.reconnection.backoff = () => ms; }
    r.connection.transport.ws.close();
}, slow || 0);
async function until(page, fn, secs, arg) { const t0 = Date.now(); while (Date.now() - t0 < secs * 1000) { const v = await page.evaluate(fn, arg); if (v) return v; await sleep(250); } return null; }

await startServer(3379, { QA: '1' });
await startVite();
const browser = await launch();
try {
    const page = await open(browser, 'http://localhost:5893/', { w: 1280, h: 720, q: 'low', uid: 'recon' + Date.now() });
    await qa(page, () => { window.__qa.noWatch(true); window.__qa.close(); window.__qa.auto(true); });
    console.log('--- on the plaza');
    await until(page, () => (window.__qa.state().punches || 0) >= 8, 40);
    // the SDK only tries to come back after a few seconds in the room
    await sleep(5500);
    const c0 = (await st(page)).punches;
    await cutSocket(page);
    await sleep(2500);
    const back = await qa(page, () => window.__qa.net.room.connection.transport.ws.readyState === 1);
    check(back, 'it reconnects by itself');
    check(await page.$eval('#start', (e) => e.hidden), 'with no error screen');
    await qa(page, () => window.__qa.close());
    const more = await until(page, (c) => { window.__qa.close(); return window.__qa.state().punches > c + 6; }, 25, c0);
    check(!!more, 'and punches still count on the server');
    const s0 = await st(page);
    check(s0.snaps === 0, 'no snaps: ' + s0.snaps);

    console.log('--- in a beam clash, a drop');
    await qa(page, () => { window.__qa.auto(false); window.__qa.close(); });
    await until(page, () => !window.__qa.state().clash, 40);
    await sleep(1500);
    await qa(page, () => { window.__qa.close(); window.__qa.teleport(0, 0, 45, Math.PI); });
    await sleep(800);
    await qa(page, () => window.__qa.fight(0));
    const fire = await until(page, () => { const c = window.__qa.state().clash; return c && c.phase === 'fire'; }, 15);
    check(!!fire, 'in a clash, the beams firing');
    await cutSocket(page);
    const off = await until(page, () => !window.__qa.state().clash, 15);
    check(!!off, 'the drop calls it off, and the screen hears it when it\'s back');
    await sleep(500);
    check(await page.$eval('body', (e) => !e.classList.contains('inclash')) && await page.$eval('#clashHud', (e) => e.hidden || getComputedStyle(e).display === 'none'), 'its HUD is gone, the game\'s is back');
    await sleep(1500);
    const b0 = (await st(page)).broken;
    await qa(page, () => window.__qa.fight(0));
    await until(page, () => { const c = window.__qa.state().clash; return c && c.phase === 'fire'; }, 15);
    for (let i = 0; i < 80; i++) { const c = (await st(page)).clash; if (!c || c.phase !== 'fire') break; await qa(page, () => window.__qa.tap()); await sleep(110); }
    const won = await until(page, (n) => window.__qa.state().broken > n, 15, b0);
    check(!!won, 'and the next fight is there to be had, and won');
    const errs = [...page.errors, ...(await qa(page, () => window.__qa.errors()))];
    check(errs.length === 0, 'no console errors: ' + JSON.stringify(errs.slice(0, 4)));
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); }
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);
