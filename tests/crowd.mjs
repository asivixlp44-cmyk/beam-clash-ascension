// A nearly full server on a phone: 13 other players running and blasting round the spawn, their Power climbing.
// Prints the frame rate and the work a frame looking at them all, and with them behind you. (N=<players>)
import { Client } from '@colyseus/sdk';
import { startServer, startVite, stopAll, launch, open, qa, sleep } from './lib.mjs';
await startServer(3379, { QA: '1' }); await startVite();
const browser = await launch(), N = +(process.env.N || 13);
let timer = 0; const bots = [];
try {
    const page = await open(browser, 'http://localhost:5893/', { w: 390, h: 844, dpr: 2, touch: true, cpu: 4, q: 'low', uid: 'crowd' + Date.now() });
    await qa(page, () => { const q = window.__qa; q.noWatch(true); q.close(); q.give({ wins: 2000, glove: 5, lv: 9, allPals: true, power: 600000 }); q.teleport(0, 0, 104, Math.PI); q.look(0, 0.2, 22); });
    for (let i = 0; i < N; i++) {
        const room = await new Client('http://localhost:3379').joinOrCreate('gym', { uid: 'crowd_bot' + i, name: 'Player ' + i });
        room.onMessage('*', () => {}); room.send('qa', { power: 1000 * (i + 1), lv: 20 });
        bots.push({ room, i, seq: 0 });
    }
    let n = 0;
    timer = setInterval(() => { n++; for (const b of bots) {
        const a = n * 0.05 + b.i, x = (b.i % 5 - 2) * 9 + Math.sin(a) * 3, z = 52 + Math.floor(b.i / 5) * 11 + Math.cos(a) * 3;
        if (n === 1) b.room.send('qa', { tp: [x, 0, z] });
        b.room.send('move', { x, y: 0, z, ry: a, a: 1, ts: Date.now() });
        if (n % 4 === b.i % 4) b.room.send('punch', { n: 1, k: -1, post: -1, s: ++b.seq });
    } }, 66);
    await sleep(9000);
    const look = async (name, yaw) => {
        await qa(page, (y) => { window.__qa.look(y, 0.2, 22); }, yaw); await sleep(1500);
        const r = await qa(page, async () => { const q = window.__qa, S = q.scene; q.perf(true); let n = 0, up = 0; const t = performance.now(); await new Promise((r) => { const go = () => { n++; if (performance.now() - t < 7000) requestAnimationFrame(go); else r(); }; go(); }); const p = q.perf(true); let sk = 0; S.traverseVisible((o) => { if (o.isSkinnedMesh) sk++; }); return { fps: Math.round(p.frames / 7), ...p, sk }; });
        console.log(name + ': ' + r.fps + ' FPS, work ' + r.avgMs + ' ms a frame (worst ' + r.maxMs + '), ' + r.calls + ' draws, ' + r.sk + ' characters in the scene');
    };
    await look('all in view', 0); await page.screenshot({ path: process.env.TEMP + '/tt-shots/crowd.png' });
    await look('behind you', Math.PI);
    await look('all in view', 0);
} catch (e) { console.error(e); process.exitCode = 1; } finally { clearInterval(timer); for (const b of bots) b.room.leave().catch(() => {}); await browser.close(); stopAll(); }
process.exit();
