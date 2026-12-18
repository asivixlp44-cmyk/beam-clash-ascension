// Measured frame rates: desktop, a simulated weak laptop (CPU throttled 4x, 1366x768, Low), a simulated phone (touch, 844x390 and 390x844
// at 2x, Low, CPU 4x), each hanging off a lollipop and punching, training, at the spawn, and in a beam clash; and
// a CPU profile of the unminified dev build. Run with Chrome on the integrated chip: LOW_GPU=1 node tests/perf.mjs [profile]
import fs from 'node:fs';
import path from 'node:path';
import { startServer, startVite, stopAll, launch, open, qa, sleep, measure, OUT } from './lib.mjs';

const PROFILE = process.argv[2] === 'profile';
const DEV = [
    { name: 'Desktop 1920x1080 High', w: 1920, h: 1080, q: 'high' },
    { name: 'Desktop 1600x900 Medium', w: 1600, h: 900, q: 'medium' },
    { name: 'Weak laptop 1366x768 Low, CPU 4x', w: 1366, h: 768, q: 'low', cpu: 4 },
    { name: 'Phone 844x390 @2x, Low, CPU 4x', w: 844, h: 390, dpr: 2, q: 'low', cpu: 4, touch: true },
    { name: 'Phone 390x844 @2x, Low, CPU 4x', w: 390, h: 844, dpr: 2, q: 'low', cpu: 4, touch: true },
];
await startServer(3379, { QA: '1' });
await startVite();
const browser = await launch();
const results = [];
const fmtM = (m) => `${m.fps} FPS${m.paced ? ' (every other refresh of ' + m.refresh + ')' : ''}, p50 ${m.p50} p95 ${m.p95} worst ${m.max} ms, ${m.over50} over 50 ms, work ${m.avgMs} ms, ${m.calls} calls, ${Math.round((m.tris || 0) / 1000)}k tris`;
const punching = (page, on) => qa(page, (v) => { window.__qa.P.holdPunch = v; }, on);
const STAGE = 4, STAGE_Z = 22 - 44 * STAGE + 30; // in the room of Stage 5, its boss ahead
// never a clash by mistake: it draws next to nothing, so it would flatter the numbers
const clear = async (page, what) => { const c = await qa(page, () => window.__qa.state().clash); if (c) throw new Error(what + ': measured in a clash'); };
try {
    // (DEVICE=<part of a name>: only those; PERF_WAIT=<ms>: wait longer after loading before the first measurement)
    for (const D of (PROFILE && !process.env.DEVICE ? [DEV[1]] : DEV.filter((d) => !process.env.DEVICE || d.name.includes(process.env.DEVICE)))) {
        console.log('\n=== ' + D.name);
        const page = await open(browser, 'http://localhost:5893/', { ...D, uid: 'perf' + Date.now() });
        console.log('  load + join: ' + page.loadSecs + ' s; ' + await qa(page, () => window.__qa.gpu()));
        // a team, a good glove, some way along: what a player has after a while
        await qa(page, () => { window.__qa.noWatch(true); window.__qa.close(); window.__qa.give({ wins: 2000, glove: 5, lv: 9, best: 6, allPals: true, power: 600000 }); });
        await sleep(1500);
        const row = { name: D.name, load: page.loadSecs };
        // up in the Stages, blasting, the camera going round: the shut doors, the boss, your team hopping after you
        await qa(page, (z) => { window.__qa.close(); window.__qa.teleport(0, 0, z, Math.PI); window.__qa.P.holdPunch = true; let a = 0; window.__spin = setInterval(() => { a += 0.02; window.__qa.look(Math.sin(a) * 2.6, 0.25, 16); }, 33); }, STAGE_Z);
        await sleep(+process.env.PERF_WAIT || 2500);
        await qa(page, () => window.__qa.perf(true));
        if (PROFILE) {
            const c = await page.createCDPSession();
            await c.send('Profiler.enable');
            await c.send('Profiler.setSamplingInterval', { interval: 500 });
            await c.send('Profiler.start');
            await sleep(12000);
            const { profile } = await c.send('Profiler.stop');
            const self = new Map(), total = profile.samples.length;
            const byId = new Map(profile.nodes.map((n) => [n.id, n]));
            for (const s of profile.samples) { const n = byId.get(s).callFrame; const k = n.functionName + ' ' + n.url.split('/').pop().split('?')[0] + ':' + n.lineNumber; self.set(k, (self.get(k) || 0) + 1); }
            const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 26);
            console.log('  CPU profile (self time):');
            for (const [k, v] of top) console.log('   ' + (v / total * 100).toFixed(1).padStart(5) + '%  ' + k);
            const reads = [...self.entries()].filter(([k]) => /getBoundingClientRect|getComputedStyle|offsetParent|offsetWidth|offsetHeight|clientWidth/.test(k)).reduce((a, [, v]) => a + v, 0);
            const audioCalls = [...self.entries()].filter(([k]) => /createOscillator|createGain|createBiquad|createBufferSource|setValueAtTime|exponentialRamp|\bconnect\b/.test(k)).reduce((a, [, v]) => a + v, 0);
            console.log('  layout and style reads: ' + (reads / total * 100).toFixed(2) + '%, audio-node calls: ' + (audioCalls / total * 100).toFixed(2) + '%');
            fs.writeFileSync(path.join(OUT, 'cpu.cpuprofile'), JSON.stringify(profile));
            console.log('  sections:', JSON.stringify(await qa(page, () => window.__qa.sections())));
        }
        row.run = await measure(page, 6);
        await clear(page, 'stages');
        console.log('  in the Stages: ' + fmtM(row.run));
        // (AB=1: the same again with everything drawn, then as it is: what the culling is worth, the machine's mood cancelled out)
        if (process.env.AB) for (const on of [false, true, false, true]) {
            await qa(page, (c) => { const g = window.__qa.view(); if (c) g.setCell(window.__qa.room().cell); else g.setCell(null); window.__qa.perf(true); }, on);
            await sleep(300);
            console.log('    culling ' + (on ? 'on:  ' : 'off: ') + fmtM(await measure(page, 4)));
        }
        await qa(page, () => { clearInterval(window.__spin); window.__qa.P.holdPunch = false; });
        // hanging off a lollipop, punching as fast as you hold
        await qa(page, () => { window.__qa.close(); window.__qa.send('warp', { to: 'spawn' }); });
        await sleep(1300);
        await qa(page, () => { window.__qa.teleport(-57.2, 0, 51, -Math.PI / 2); window.__qa.look(0, 0.2, 20); });
        await sleep(500);
        await qa(page, () => window.__qa.punch());
        await punching(page, true);
        await sleep(800);
        await qa(page, () => window.__qa.perf(true));
        row.hang = await measure(page, 6);
        await clear(page, 'hang');
        console.log('  hanging and punching: ' + fmtM(row.hang));
        await punching(page, false);
        // the spawn: what greets you
        await qa(page, () => { window.__qa.close(); window.__qa.send('warp', { to: 'spawn' }); });
        await sleep(1400);
        await qa(page, () => { window.__qa.close(); window.__qa.look(0, 0.2, 20); window.__qa.perf(true); });
        row.spawn = await measure(page, 5);
        await clear(page, 'spawn');
        console.log('  at the spawn: ' + fmtM(row.spawn));
        // a beam clash, tapping
        await qa(page, () => { window.__qa.give({ power: 40 }); window.__qa.teleport(0, 0, 45, Math.PI); });
        await sleep(800);
        await qa(page, () => window.__qa.fight(0));
        await page.waitForFunction(() => { const c = window.__qa.state().clash; return c && c.phase === 'fire'; }, { timeout: 15000 });
        const tapper = setInterval(() => { qa(page, () => window.__qa.tap()).catch(() => {}); }, 400);
        await qa(page, () => window.__qa.perf(true));
        row.clash = await measure(page, 5);
        clearInterval(tapper);
        console.log('  in a clash: ' + fmtM(row.clash));
        await page.waitForFunction(() => !window.__qa.state().clash, { timeout: 40000 });
        await qa(page, () => window.__qa.close());
        row.spikes = await qa(page, () => window.__qa.spikes());
        row.slow = await qa(page, () => window.__qa.slow());
        console.log('  spikes:', JSON.stringify(row.spikes.slice(-6)), 'slow:', JSON.stringify(row.slow.slice(-3)));
        const errs = [...page.errors, ...(await qa(page, () => window.__qa.errors()))];
        if (errs.length) console.log('  errors:', errs.slice(0, 4));
        results.push(row);
        await page.close();
    }
} catch (e) { console.error(e); } finally { await browser.close(); stopAll(); }
fs.writeFileSync(path.join(OUT, 'perf.json'), JSON.stringify(results, null, 1));
process.exit(0);
