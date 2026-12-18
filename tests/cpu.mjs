// Where a phone's CPU time goes in play: our own functions (everything under them counted), three.js working a shader out again,
// the page's layout and style work, and the nodes three.js walks. PLACE=stage|spawn|train
import { startServer, startVite, stopAll, launch, open, qa, sleep } from './lib.mjs';
await startServer(3379, { QA: '1' }); await startVite();
const browser = await launch();
try {
    const page = await open(browser, 'http://localhost:5893/', { w: 390, h: 844, dpr: 2, touch: true, cpu: 4, q: 'low', uid: 'cpu' + Date.now() });
    await qa(page, () => { const q = window.__qa; q.noWatch(true); q.close(); q.give({ wins: 2000, glove: 5, lv: 9, best: 6, allPals: true, power: 600000 }); });
    const P = process.env.PLACE || 'stage';
    await qa(page, (P) => { const q = window.__qa; if (P === 'train') q.teleport(-57.2, 0, 51, -Math.PI / 2); else q.teleport(0, 0, P === 'stage' ? -124 : 84, Math.PI); q.look(0, 0.2, 22); q.P.holdPunch = P !== 'spawn'; }, P);
    await sleep(+process.env.WAIT || 9000);
    const keys = await qa(page, async () => {
        const n = new Map(), S = window.__qa.scene, back = [];
        S.traverse((o) => { for (const m of o.material ? [].concat(o.material) : []) if (!Object.hasOwn(m, '__k')) { m.__k = 1; const own = Object.hasOwn(m, 'customProgramCacheKey'), f = m.customProgramCacheKey; m.customProgramCacheKey = function () { const id = m.type + ' ' + String(f.call(m)).slice(0, 18).replace(/\s+/g, ' ') + ' on ' + o.type + ' ' + o.name + ' v' + m.version; n.set(id, (n.get(id) || 0) + 1); return f.call(m); }; back.push(() => { if (own) m.customProgramCacheKey = f; else delete m.customProgramCacheKey; delete m.__k; }); } });
        let fr = 0; await new Promise((r) => { const t = performance.now(), go = () => { fr++; if (performance.now() - t < 2000) requestAnimationFrame(go); else r(); }; go(); });
        back.forEach((b) => b());
        return { fr, list: [...n].sort((a, b) => b[1] - a[1]).slice(0, 10) };
    });
    console.log('shader looked up again, in ' + keys.fr + ' frames:', keys.list.length ? '' : 'never'); for (const [k, v] of keys.list) console.log('  ' + v + 'x ' + k);
    const c = await page.createCDPSession();
    await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 400 });
    const m0 = await page.metrics(), t0 = Date.now(), f0 = await qa(page, () => window.__qa.renderer().info.render.frame);
    await c.send('Profiler.start'); await sleep(9000); const { profile } = await c.send('Profiler.stop');
    const m1 = await page.metrics(), secs = (Date.now() - t0) / 1000, fr = (await qa(page, () => window.__qa.renderer().info.render.frame)) - f0;
    const byId = new Map(profile.nodes.map((n) => [n.id, n])), par = new Map(); for (const n of profile.nodes) for (const k of n.children || []) par.set(k, n.id);
    const inc = new Map(); const tot = profile.samples.length;
    for (const s of profile.samples) { const seen = new Set(); for (let i = s; i; i = par.get(i)) { const f = byId.get(i).callFrame, k = f.functionName + ' ' + f.url.split('/').pop().split('?')[0] + ':' + (f.lineNumber + 1); if (!seen.has(k)) { seen.add(k); inc.set(k, (inc.get(k) || 0) + 1); } } }
    const ms = (v) => (v / tot * secs * 1000 / fr).toFixed(2);
    console.log(fr / secs | 0, 'frames a second; per frame, everything under it:');
    for (const [k, v] of [...inc].sort((a, b) => b[1] - a[1]).filter(([k]) => !/^\(root|^ /.test(k)).slice(0, 62)) console.log('  ' + ms(v).padStart(6) + ' ms  ' + k);
    const d = (k) => m1[k] - m0[k];
    console.log('page: layouts ' + (d('LayoutCount') / secs).toFixed(0) + '/s, styles ' + (d('RecalcStyleCount') / secs).toFixed(0) + '/s, layout ' + (d('LayoutDuration') / fr * 1000).toFixed(2) + ' ms + style ' + (d('RecalcStyleDuration') / fr * 1000).toFixed(2) + ' ms a frame; script ' + (d('ScriptDuration') / fr * 1000).toFixed(2) + ', all tasks ' + (d('TaskDuration') / fr * 1000).toFixed(2) + ' ms a frame');
} catch (e) { console.error(e); } finally { await browser.close(); stopAll(); }
process.exit(0);
