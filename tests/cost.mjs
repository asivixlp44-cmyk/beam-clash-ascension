// What each thing drawn costs, on a phone-sized screen at Low: GPU time with it and without it, materials that make three.js look their
// shader up again every frame (shared by objects of different kinds), and how many scene nodes are worked through a frame.
import { startServer, startVite, stopAll, launch, open, qa, sleep } from './lib.mjs';
await startServer(3379, { QA: '1' }); await startVite();
const browser = await launch();
try {
    const page = await open(browser, 'http://localhost:5893/', { w: 390, h: 844, dpr: 2, touch: true, q: 'low', uid: 'cost' + Date.now() });
    await qa(page, () => { const q = window.__qa; q.noWatch(true); q.close(); q.give({ allPals: true, power: 1000 }); });
    for (const [name, z] of [['spawn', 84], ['stage 1', 52], ['stage 5', -124]]) {
        await qa(page, (z) => { window.__qa.teleport(0, 0, z, Math.PI); window.__qa.look(0, 0.2, 22); }, z);
        await sleep(3500);
        const r = await qa(page, () => {
            const q = window.__qa, R = q.renderer(), S = q.scene, C = q.camera, gl = R.getContext(), px = new Uint8Array(4);
            const draws = [], flip = new Map(); let nodes = 0, auto = 0;
            S.traverse((o) => { nodes++; if (o.matrixAutoUpdate) auto++; });
            const kind = (o) => [o.isInstancedMesh && 'inst', o.isInstancedMesh && o.instanceColor && 'icol', o.isSkinnedMesh && 'skin', o.isBatchedMesh && 'batch', o.receiveShadow && 'recv', o.geometry.attributes.color && 'vc', o.geometry.attributes.color && o.geometry.attributes.color.itemSize === 4 && 'a'].filter(Boolean).join('+') || 'mesh';
            S.traverseVisible((o) => { if (!o.material || !o.geometry) return; draws.push(o); for (const m of [].concat(o.material)) { if (!flip.has(m)) flip.set(m, new Set()); flip.get(m).add(kind(o)); } });
            const time = () => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < 12; i++) { R.render(S, C); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / 12; };
            const best = (n = 5) => { let b = 1e9; for (let i = 0; i < n; i++) b = Math.min(b, time()); return b; };
            const all = best(8), rows = [];
            for (const o of draws) { const v = o.layers.mask; o.layers.mask = 0; const t = best(); o.layers.mask = v; rows.push({ ms: +(all - t).toFixed(2), o: (o.name || o.type) + ' ' + (o.material.type || '') + ' ' + (o.material.customProgramCacheKey ? String(o.material.customProgramCacheKey()).slice(0, 24).replace(/\s+/g, ' ') : ''), tr: o.material.transparent, v: o.geometry.attributes.position ? o.geometry.attributes.position.count : 0, ro: o.renderOrder }); }
            rows.sort((a, b) => b.ms - a.ms);
            return { all: +all.toFixed(2), nodes, auto, draws: draws.length, rows: rows.slice(0, 12), flips: [...flip].filter(([, k]) => k.size > 1).map(([m, k]) => m.type + ' ' + String(m.customProgramCacheKey()).slice(0, 20).replace(/\s+/g, ' ') + ': ' + [...k].join(' | ')) };
        });
        console.log('== ' + name + ': frame ' + r.all + ' ms, ' + r.draws + ' objects drawn, ' + r.nodes + ' nodes (' + r.auto + ' redo their matrix)');
        for (const x of r.rows) console.log('  ' + String(x.ms).padStart(5) + ' ms  ' + x.o + (x.tr ? ' transparent' : '') + ' verts ' + x.v + ' order ' + x.ro);
        for (const f of r.flips) console.log('  SHARED ' + f);
    }
} catch (e) { console.error(e); } finally { await browser.close(); stopAll(); }
process.exit(0);
