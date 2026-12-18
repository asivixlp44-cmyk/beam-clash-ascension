// Things that went wrong once, in the browser: walking through an arch, the guide's way across the plaza, a boss's gate after a
// clash, two people at one Training Dummy. Run: node tests/fixes.mjs
import { startServer, startVite, stopAll, launch, open, qa, sleep, TEST_PORT } from './lib.mjs';

let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
const st = (page) => qa(page, () => window.__qa.state());
const modalUp = (page) => page.evaluate(() => !document.querySelector('#modal').hidden);
await startServer(TEST_PORT, { QA: '1' });
await startVite();
const browser = await launch();
try {
    const page = await open(browser, 'http://localhost:5893/', { w: 1280, h: 720, q: 'low', uid: 'fix' + Date.now() });
    await qa(page, () => { window.__qa.noWatch(true); window.__qa.close(); });
    await sleep(600);

    console.log('--- through an arch, once');
    await qa(page, () => window.__qa.teleport(-32, 0, 58, Math.PI));
    await sleep(500);
    check(await modalUp(page), 'walking into the arch opens the Worlds panel');
    await sleep(3400);
    await qa(page, () => window.__qa.close());
    await sleep(900);
    check(!(await modalUp(page)), 'read for a while and closed, still in the arch: it stays closed');
    await qa(page, () => window.__qa.teleport(-32, 0, 68, Math.PI));
    await sleep(3300);
    await qa(page, () => window.__qa.teleport(-32, 0, 58, Math.PI));
    await sleep(400);
    check(await modalUp(page), 'out of it and back: it opens again');
    await qa(page, () => { window.__qa.close(); window.__qa.teleport(32, 0, 68, Math.PI); });
    await sleep(3300);
    await qa(page, () => window.__qa.teleport(32, 0, 58, Math.PI));
    await sleep(500);
    check(/Ascend/.test((await st(page)).prompt || ''), 'at the ASCEND arch: its prompt (' + (await st(page)).prompt + ')');
    await page.keyboard.press('KeyE');
    await sleep(500);
    check(await modalUp(page), 'E opens the Ascend panel');
    await qa(page, () => window.__qa.close());
    await qa(page, () => window.__qa.teleport(0, 0, 84, Math.PI));
    await sleep(300);

    console.log('--- the guide goes round the arch and the gate');
    // follow its chevrons from all over the plaza, with and without Wins to spend
    const walk = (x0, z0) => page.evaluate((x, z) => {
        const q = window.__qa, b = q.P.b, keep = [b.x, b.z], path = [];
        b.x = x; b.z = z;
        let through = null;
        for (let i = 0; i < 90; i++) {
            const g = q.guideTarget(), dx = g.x - b.x, dz = g.z - b.z, d = Math.hypot(dx, dz);
            if (d < 1) break;
            b.x += dx / d * Math.min(d, 1); b.z += dz / d * Math.min(d, 1);
            if (Math.abs(b.z - 58) < 1.6 && (Math.abs(b.x + 32) < 7 || Math.abs(b.x - 32) < 7)) through = [+b.x.toFixed(1), +b.z.toFixed(1)];
            path.push([b.x, b.z]);
        }
        b.x = keep[0]; b.z = keep[1];
        return through;
    }, x0, z0);
    await qa(page, () => window.__qa.give({ power: 1e4, best: 2 }));
    await sleep(200);
    for (const [x, z] of [[38, 67], [-38, 67], [44, 63], [-44, 63], [24, 62], [-24, 62], [50, 90], [-50, 90]]) {
        const t = await walk(x, z);
        check(!t, 'from (' + x + ', ' + z + ') to the boss: ' + (t ? 'through an arch at ' + t : 'round the arches'));
    }
    await qa(page, () => window.__qa.give({ wins: 500, power: 1e4 }));
    await sleep(200);
    for (const [x, z] of [[0, 46], [8, 48], [-8, 48]]) {
        const t = await walk(x, z);
        check(!t, 'from the way in (' + x + ', ' + z + ') to the next Belt: ' + (t ? 'through the gate at ' + t : 'round the gate'));
    }

    console.log('--- a boss\'s gate, after a clash');
    await qa(page, () => { window.__qa.close(); window.__qa.give({ power: 5000 }); window.__qa.teleport(0, 0, 45, Math.PI); });
    await sleep(600);
    await qa(page, () => window.__qa.fight(0));
    await page.waitForFunction(() => { const c = window.__qa.state().clash; return c && c.phase === 'fire'; }, { timeout: 15000 }).catch(async (e) => { console.log(JSON.stringify(await st(page)), await page.evaluate(() => document.querySelector('#toasts').textContent)); throw e; });
    for (let i = 0; i < 80 && (await st(page)).clash && (await st(page)).clash.phase === 'fire'; i++) { await qa(page, () => window.__qa.tap()); await sleep(110); }
    await page.waitForFunction(() => !window.__qa.state().clash, { timeout: 15000 });
    await sleep(500);
    const gate = await qa(page, () => ({ next: window.__qa.walls.next, drawn: window.__qa.view().gates.next }));
    check(gate.next >= 1 && gate.drawn === gate.next, 'Stage 1 beaten: the gates stay open, drawn as they are (' + JSON.stringify(gate) + ')');

    console.log('--- several at one Training Dummy');
    await qa(page, () => window.__qa.teleport(-57, 0, 51, -Math.PI / 2));
    await sleep(300);
    const slots = await qa(page, () => window.__qa.bagSlots(0));
    const minGap = Math.min(...slots.flatMap((a, i) => slots.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z))));
    check(minGap >= 3, 'every place round a Training Dummy is a body width from the others: ' + minGap.toFixed(1) + ' studs at the closest');
    const errs = [...page.errors, ...(await qa(page, () => window.__qa.errors()))];
    check(errs.length === 0, 'no console errors: ' + JSON.stringify(errs.slice(0, 3)));
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); }
console.log(fails ? fails + ' problems' : 'all good');
process.exit(fails ? 1 : 0);
