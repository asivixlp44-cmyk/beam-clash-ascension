// What makes garbage while playing on a phone (each collection is a hitch): bytes a frame by function, and the heap's size.
import { startServer, startVite, stopAll, launch, open, qa, sleep } from './lib.mjs';
await startServer(3379, { QA: '1' }); await startVite();
const browser = await launch();
try {
    const page = await open(browser, 'http://localhost:5893/', { w: 844, h: 390, dpr: 2, touch: true, cpu: 4, q: 'low', uid: 'garb' + Date.now() });
    await qa(page, () => { const q = window.__qa; q.noWatch(true); q.close(); q.give({ wins: 2000, glove: 5, lv: 9, best: 6, allPals: true, power: 600000 }); q.teleport(0, 0, -124, Math.PI); q.P.holdPunch = true; });
    await sleep(9000);
    const c = await page.createCDPSession(); await c.send('HeapProfiler.enable');
    const f0 = await qa(page, () => window.__qa.renderer().info.render.frame);
    await c.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await sleep(12000);
    const { profile } = await c.send('HeapProfiler.stopSampling'), fr = (await qa(page, () => window.__qa.renderer().info.render.frame)) - f0;
    const self = new Map(); let tot = 0;
    (function walk(n, up) { const f = n.callFrame, me = (f.functionName || '(anon)') + ' ' + f.url.split('/').pop().split('?')[0] + ':' + (f.lineNumber + 1), k = me + '  < ' + up; if (n.selfSize) { self.set(k, (self.get(k) || 0) + n.selfSize); tot += n.selfSize; } for (const x of n.children) walk(x, me); })(profile.head, '');
    const m = await page.metrics();
    console.log('garbage: ' + (tot / fr / 1024).toFixed(1) + ' KB a frame, ' + (tot / 12 / 1048576).toFixed(2) + ' MB a second; heap ' + (m.JSHeapUsedSize / 1048576).toFixed(0) + ' of ' + (m.JSHeapTotalSize / 1048576).toFixed(0) + ' MB; nodes ' + m.Nodes);
    for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 26)) console.log('  ' + (v / fr).toFixed(0).padStart(6) + ' B  ' + k);
} catch (e) { console.error(e); } finally { await browser.close(); stopAll(); }
process.exit(0);
