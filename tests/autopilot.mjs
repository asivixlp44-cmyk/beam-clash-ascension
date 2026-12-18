// Browser runs with the autopilot, on the dev client (it has the QA hooks): the whole loop (train, a boss's beam clash, a belt, the
// next bosses) and the first bosses of every world. Prints what happened; screenshots go to OUT_DIR.
// Run: node tests/autopilot.mjs [quick]
import { startServer, startVite, stopAll, launch, open, qa, shot, sleep, OUT } from './lib.mjs';

const quick = process.argv[2] === 'quick';
let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
const st = (page) => qa(page, () => window.__qa.state());
async function until(page, fn, secs, arg) {
    const t0 = Date.now();
    while (Date.now() - t0 < secs * 1000) {
        const v = await page.evaluate(fn, arg);
        if (v) return v;
        // (a pop-up offering the daily reward would stop the pilot's feet: it says no thanks)
        await page.evaluate(() => { window.__qa.close(); });
        await sleep(250);
    }
    return null;
}

await startServer(3379, { QA: '1' });
await startVite();
const browser = await launch();
try {
    const page = await open(browser, 'http://localhost:5893/', { w: 1280, h: 720, q: 'medium', uid: 'pilot' + Date.now() });
    console.log('load', page.loadSecs, 's;', await qa(page, () => window.__qa.gpu()));
    await qa(page, () => { window.__qa.noWatch(true); window.__qa.close(); });
    // ----- one press, one jump -----
    {
        await sleep(1000);
        await qa(page, () => window.__qa.close());
        const jumps = async () => page.evaluate(async () => {
            let n = 0, was = window.__qa.state().onGround, t0 = performance.now();
            while (performance.now() - t0 < 3000) {
                const g = window.__qa.state().onGround;
                if (was && !g) n++;
                was = g;
                await new Promise((r) => requestAnimationFrame(r));
            }
            return n;
        });
        const run = jumps();
        await page.keyboard.press('Space');
        const one = await run;
        check(one === 1, 'one press of SPACE, one jump: ' + one + ' in 3 s');
        const run2 = jumps();
        await page.keyboard.down('Space'); await sleep(1500); await page.keyboard.up('Space');
        const held = await run2;
        check(held >= 2 && held <= 6, 'holding it keeps jumping, and it stops when let go: ' + held + ' in 3 s (held 1.5 s)');
    }
    // ----- the hub -----
    console.log('\n--- the loop on the autopilot: train, a beam clash, a belt');
    await qa(page, () => window.__qa.auto(true));
    const t0 = Date.now();
    const secs = () => Math.round((Date.now() - t0) / 1000);
    const cl = await until(page, () => { const c = window.__qa.state().clash; return c && (c.phase === 'fire' || c.phase === 'end') && c; }, 60);
    check(!!cl, 'walked to the first boss and the beams fire after ' + secs() + ' s');
    await shot(page, 'pilot-clash');
    const br = await until(page, () => window.__qa.state().broken >= 1 && window.__qa.state(), 60);
    check(!!br && br.wins > 0, 'the first boss beaten after ' + secs() + ' s: ' + (br && br.wins) + ' Wins');
    const tr = await until(page, (n) => window.__qa.state().punches >= n + 20 && window.__qa.state(), 60, br ? br.punches : 0);
    check(!!tr, 'training on a dummy: Power ' + (tr && Math.floor(tr.power)) + ' after ' + secs() + ' s');
    await shot(page, 'pilot-punch');
    const b1 = await until(page, () => window.__qa.state().broken >= 2 && window.__qa.state(), 90);
    check(!!b1, 'off the dummy and through Stage 2 after ' + secs() + ' s: Power ' + (b1 && Math.floor(b1.power)));
    if (!quick) {
        const sw = await until(page, () => window.__qa.state().glove >= 1 && window.__qa.state(), 120);
        check(!!sw, 'the first belt bought on its own after ' + secs() + ' s, Level ' + (sw && sw.lv));
        const b2 = await until(page, () => (window.__qa.state().bests[0] || 0) >= 4 && window.__qa.state(), 200);
        check(!!b2, 'Stage 4 beaten after ' + secs() + ' s, Level ' + (b2 && b2.lv) + ', ' + (b2 && b2.wins) + ' Wins');
        await shot(page, 'pilot-wall4');
    }
    const s1 = await st(page);
    check(s1.snaps === 0, 'no snaps on the run: ' + s1.snaps);
    // ----- each world -----
    await qa(page, () => window.__qa.give({ openWorlds: true, rebirths: 12, glove: 12, lv: 50 }));
    for (const w of [1, 2, 3]) {
        console.log('\n--- world ' + w);
        await qa(page, (ww) => { window.__qa.auto(false); window.__qa.close(); window.__qa.send('world', { w: ww }); }, w);
        await until(page, (ww) => window.__qa.state().world === ww, 15, w);
        await sleep(1800);
        await qa(page, () => { window.__qa.look(0, 0.2, 22); });
        await shot(page, 'world' + w + '-a');
        // strong enough for its first bosses
        await qa(page, () => window.__qa.give({ power: 1e30, wins: -window.__qa.state().wins }));
        await sleep(300);
        const b0 = (await st(page)).broken;
        await qa(page, () => window.__qa.auto(true));
        const pp = await until(page, (c) => { const s = window.__qa.state(); if (s.broken > c) { window.__qa.auto(false); return s; } return false; }, 90, b0);
        check(!!pp, 'world ' + w + ': its first boss beaten in a clash: ' + (pp && pp.wins) + ' Wins');
        await sleep(1500);
        await shot(page, 'world' + w + '-c');
    }
    await qa(page, () => { window.__qa.auto(false); window.__qa.send('world', { w: 0 }); });
    await until(page, () => window.__qa.state().world === 0, 15);
    await sleep(1500);
    const e1 = await qa(page, () => window.__qa.errors());
    const sf = await st(page);
    check(sf.snaps <= 1, 'no snaps all the way: ' + sf.snaps);
    check(page.errors.length === 0 && e1.length === 0, 'no console errors: ' + JSON.stringify(page.errors.slice(0, 5)) + JSON.stringify(e1.slice(0, 5)));
    console.log('\nfinal', JSON.stringify(sf));
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); }
console.log(fails ? fails + ' FAILED' : 'all good', '; shots in', OUT);
process.exit(fails ? 1 : 0);
