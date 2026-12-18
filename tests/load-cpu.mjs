// Where the loading time goes on a slow phone (CPU 4x, dev build for the names), for each step of the loading screen.
import { startServer, startVite, stopAll, launch, sleep } from './lib.mjs';
await startServer(3379, { QA: '1' }); await startVite(); const b = await launch();
try {
    { const w = await b.newPage(); await w.goto('http://localhost:5893/?qa=1&uid=w' + Date.now(), { waitUntil: 'domcontentloaded' }); await sleep(5000); await w.close(); }
    const page = await b.newPage(), c = await page.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const marks = []; let t0; page.on('console', (m) => { const s = m.text(); const x = /^\[load\] (\d+) ms: (.*)/.exec(s); if (x) marks.push([+x[1], x[2]]); else if (/prewarm/.test(s)) marks.push([+(/at (\d+) ms/.exec(s) || [])[1], 'prewarmed']); });
    await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 500 });
    await page.goto('about:blank'); await c.send('Profiler.start'); t0 = Date.now();
    await page.goto('http://localhost:5893/?qa=1&uid=lc' + t0, { waitUntil: 'domcontentloaded' });
    for (let i = 0; i < 100 && !marks.some((m) => m[1] === 'prewarmed'); i++) await sleep(200); await sleep(2500);
    const now = await page.evaluate(() => performance.now()); const { profile } = await c.send('Profiler.stop');
    const by = new Map(profile.nodes.map((n) => [n.id, n])), par = new Map(); for (const n of profile.nodes) for (const k of n.children || []) par.set(k, n.id);
    const off = profile.endTime / 1000 - now; let ts = profile.startTime; const at = profile.samples.map((s, i) => (ts += profile.timeDeltas[i]) / 1000 - off);
    marks.push([marks[marks.length - 1][0] + 2000, 'end']);
    for (let m = 0; m < marks.length - 1; m++) {
        const inc = new Map(); let n = 0; const [a, z] = [marks[m][0], marks[m + 1][0]];
        profile.samples.forEach((s, i) => { if (at[i] < a || at[i] > z) return; n++; const seen = new Set(); for (let j = s; j; j = par.get(j)) { const f = by.get(j).callFrame, k = (f.functionName || 'anon') + ' ' + f.url.split('/').pop().split('?')[0] + ':' + (f.lineNumber + 1); if (!seen.has(k)) { seen.add(k); inc.set(k, (inc.get(k) || 0) + 1); } } });
        console.log('== ' + marks[m][1] + ': ' + (z - a) + ' ms'); console.log([...inc].filter(([k]) => !/^\(root/.test(k)).sort((x, y) => y[1] - x[1]).slice(0, 24).map(([k, v]) => '   ' + Math.round(v / n * (z - a)) + ' ms ' + k).join('\n'));
    }
} catch (e) { console.error(e); } finally { await b.close(); stopAll(); } process.exit(0);
