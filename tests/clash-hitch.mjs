// The hitches when a boss fight starts, runs and ends on a phone: each long frame, and what the CPU was doing in it.
import { startServer, startVite, stopAll, launch, open, qa, sleep } from './lib.mjs';
await startServer(3379, { QA: '1' }); await startVite();
const browser = await launch();
try {
    const page = await open(browser, 'http://localhost:5893/', { w: 844, h: 390, dpr: 2, touch: true, cpu: 4, q: 'low', uid: 'hitch' + Date.now() });
    await qa(page, () => { const q = window.__qa; q.noWatch(true); q.close(); q.give({ wins: 2000, glove: 5, lv: 9, best: 6, allPals: true, power: 600000 }); q.teleport(0, 0, 1, Math.PI); });
    await sleep(7000);
    const c = await page.createCDPSession(); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 300 });
    for (let round = 1; round <= 2; round++) {
        await c.send('Profiler.start');
        const t = await qa(page, async (k) => { const L = []; let last = performance.now(); const t0 = last; window.__qa.send('fight', { k }); let st = '', tap = 0; await new Promise((r) => { const go = () => { const n = performance.now(); if (n - last > 34) L.push([Math.round(n - t0), Math.round(n - last), n]); last = n; const s = window.__qa.state(); if (s.clash && n - tap > 120) { tap = n; window.__qa.punch(); } if (n - t0 < 13000) requestAnimationFrame(go); else r(); }; requestAnimationFrame(go); }); return { L, now: performance.now(), t0 }; }, round - 1);
        const { profile } = await c.send('Profiler.stop');
        const byId = new Map(profile.nodes.map((n) => [n.id, n])), par = new Map(); for (const n of profile.nodes) for (const k of n.children || []) par.set(k, n.id);
        // the page's clock and the profiler's, lined up at the end of the round
        const off = profile.endTime / 1000 - t.now;
        console.log('round ' + round + ': ' + t.L.length + ' frames over 34 ms');
        for (const [at, ms, n] of t.L.sort((a, b) => b[1] - a[1]).slice(0, 5)) {
            const inc = new Map(); let ts = profile.startTime, tot = 0;
            profile.samples.forEach((s, i) => { ts += profile.timeDeltas[i]; const p = ts / 1000 - off; if (p < n - ms - 12 || p > n) return; tot++; const seen = new Set(); for (let j = s; j; j = par.get(j)) { const f = byId.get(j).callFrame, k = f.functionName + ' ' + f.url.split('/').pop().split('?')[0] + ':' + (f.lineNumber + 1); if (!seen.has(k)) { seen.add(k); inc.set(k, (inc.get(k) || 0) + 1); } } });
            console.log('  at ' + at + ' ms: ' + ms + ' ms: ' + [...inc].filter(([k]) => !/^\(root|^ /.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 13).map(([k, v]) => k + ' ' + Math.round(v / tot * 100) + '%').join(', '));
        }
        await sleep(2500); await qa(page, () => window.__qa.teleport(0, 0, 1 - 44, Math.PI)); await sleep(1500);
    }
} catch (e) { console.error(e); } finally { await browser.close(); stopAll(); }
process.exit(0);
