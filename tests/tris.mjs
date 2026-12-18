// What is really drawn (after culling), by triangles: each object's draws and triangles at the spawn and in a Stage. Q=low|medium|high, PHONE=1
import { startServer, startVite, stopAll, launch, open, qa, sleep } from './lib.mjs';
await startServer(3379, { QA: '1' }); await startVite(); const b = await launch();
try {
    const phone = process.env.PHONE !== '0';
    const p = await open(b, 'http://localhost:5893/', { ...(phone ? { w: 390, h: 844, dpr: 2, touch: true } : { w: 1600, h: 900 }), q: process.env.Q || 'low', uid: 'tri' + Date.now() });
    await qa(p, () => { const q = window.__qa; q.noWatch(true); q.close(); q.give({ wins: 2000, glove: 5, lv: 9, best: 6, allPals: true, power: 600000 }); });
    for (const [name, z] of [['spawn', 104], ['stage 5', -124]]) {
        await qa(p, (z) => { window.__qa.teleport(0, 0, z, Math.PI); window.__qa.look(0, 0.2, 22); }, z); await sleep(3500);
        const r = await qa(p, async () => {
            const R = window.__qa.renderer(), orig = R.renderBufferDirect, n = new Map(); let on = true;
            R.renderBufferDirect = function (cam, sc, g, m, o, gr) { const i = R.info.render, t0 = i.triangles; orig.apply(this, arguments); if (on) { const pp = g.parameters, k = (cam.isOrthographicCamera ? 'SHADOW ' : '') + o.type + (o.isInstancedMesh ? ' x' + o.count : '') + ' ' + g.type + (pp ? JSON.stringify(pp).slice(0, 44) : '') + ' ' + m.type + (m.map ? ' map' : '') + ' @' + [o.matrixWorld.elements[12], o.matrixWorld.elements[14]].map(Math.round); const e = n.get(k) || [0, 0]; e[0]++; e[1] += i.triangles - t0; n.set(k, e); } };
            const f0 = R.info.render.frame; await new Promise((r) => { const go = () => R.info.render.frame - f0 >= 20 ? r() : requestAnimationFrame(go); go(); }); on = false; const fr = R.info.render.frame - f0; R.renderBufferDirect = orig;
            return { fr, l: [...n].map(([k, v]) => [k, v[0] / fr, v[1] / fr]).sort((a, b) => b[2] - a[2]) };
        });
        console.log('== ' + name + ': ' + r.l.reduce((a, v) => a + v[1], 0).toFixed(0) + ' draws, ' + (r.l.reduce((a, v) => a + v[2], 0) / 1000).toFixed(1) + 'k triangles');
        for (const [k, d, t] of r.l.slice(0, 16)) console.log('  ' + t.toFixed(0).padStart(6) + '  ' + d.toFixed(1).padStart(4) + 'x ' + k);
    }
} catch (e) { console.error(e); } finally { await b.close(); stopAll(); } process.exit(0);
