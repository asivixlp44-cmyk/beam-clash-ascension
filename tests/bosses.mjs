// The bosses on their stages: at their training till you're near, then roaring and squaring up to you; a picture of each kind at each
// pose (one sheet per pose); and beaten by one, you're back at the start.
import { startServer, startVite, stopAll, launch, open, qa, sleep, shot } from './lib.mjs';
let fails = 0;
const check = (ok, msg) => { console.log((ok ? '  ok  ' : 'FAIL  ') + msg); if (!ok) fails++; };
await startServer(3379, { QA: '1', NO_BOTS: '1' });
await startVite();
const browser = await launch();
const mind = (page, k) => qa(page, (k) => { const m = window.__qa.view().gates.minds[k]; return m && { act: m.act, sees: m.sees, x: m.x, yaw: m.yaw }; }, k);
try {
    const page = await open(browser, 'http://localhost:5893/', { w: 1280, h: 720, q: process.env.Q || 'medium', uid: 'boss' + Date.now() });
    await qa(page, () => { const q = window.__qa; q.noWatch(true); q.close(); });
    // on its own: something new every few seconds
    await qa(page, () => { window.__qa.teleport(0, 0, 62, Math.PI); });
    const seen = new Set();
    for (let i = 0; i < 40; i++) { const m = await mind(page, 0); seen.add(m.act); if (m.sees) seen.add('!sees'); await sleep(250); }
    check(seen.size >= 3 && !seen.has('!sees'), 'from a distance, at its training: ' + [...seen].join(', '));
    // you come close
    await qa(page, () => { window.__qa.teleport(4, 0, 52, Math.PI); });
    await sleep(500);
    let m = await mind(page, 0);
    check(m.sees && m.act === 'roar', 'come close: it sees you and roars (' + m.act + ')');
    await shot(page, 'boss_roar');
    await sleep(2500);
    m = await mind(page, 0);
    check(m.sees && m.act !== 'roar', 'then squares up (' + m.act + ')');
    // every pose, of four kinds, side by side
    if (!process.env.QUICK) {
        for (const kind of ['idle', 'guard', 'jabs', 'kick', 'power', 'flex', 'beckon', 'loosen', 'meditate', 'pushups', 'sphere', 'slam', 'roar', 'walk', 'charge', 'beam', 'win', 'down']) {
            await qa(page, async (kind) => {
                const { makeBoss } = await import('/src/bosses.js'), { WORLDS } = await import('/@fs/D:/Legion%20Platforms/Games/+1%20Beam%20Battle%20Evolution/shared/config.js');
                const q = window.__qa; q.hud(false);
                if (!window.__sheet) { window.__sheet = [[0, 0], [0, 1], [0, 8], [1, 3]].map(([w, k], i) => { const b = makeBoss(WORLDS[w].walls[k]); b.root.position.set(-15 + i * 10, 0.3, 70); q.scene.add(b.root); return b; }); q.teleport(0, 0, 96, Math.PI); q.me().root.visible = false; }
                q.look(0.5, 0.12, 14);
                const K = { jabs: 0.58, kick: 0.45, power: 0.5, meditate: 0.5, pushups: 0.5, sphere: 0.82, slam: 0.6, roar: 0.5, flex: 0.3, beam: 0.2, loosen: 0.3 };
                let t = performance.now() / 1000; for (const b of window.__sheet) { b.snap(); for (let i = 0; i < 3; i++) b.pose(kind, t += 0.016, K[kind] || 0.5); }
            }, kind).catch((e) => { console.log('sheet:', e.message.split('\n')[0]); });
            await sleep(120);
            await shot(page, 'pose_' + kind);
        }
        await qa(page, () => { window.__qa.hud(true); window.__qa.me().root.visible = true; for (const b of window.__sheet || []) b.dispose(); });
    }
    // beaten: no taps at all
    await qa(page, () => { const q = window.__qa; q.give({ power: 5, best: 0 }); q.teleport(0, 0, 45, Math.PI); });
    await sleep(700);
    await qa(page, () => window.__qa.send('fight', { k: 0 }));
    await page.waitForFunction(() => { const c = window.__qa.state().clash; return c && c.phase === 'fire'; }, { timeout: 9000 });
    await sleep(900); await shot(page, 'boss_beam');
    await page.waitForFunction(() => { const c = window.__qa.state().clash; return c && c.phase === 'end'; }, { timeout: 30000 });
    await sleep(1500); await shot(page, 'boss_wins');
    await page.waitForFunction(() => !window.__qa.state().clash, { timeout: 9000 });
    await sleep(900);
    const st = await qa(page, () => { const q = window.__qa, r = q.net.room, p = r.state.players.get(r.sessionId); return { z: q.state().z, sz: p.z, cell: q.room().cell, snaps: q.state().snaps }; });
    check(st.z > 80 && st.cell === 0, 'beaten: back at the start (z ' + st.z + ')');
    await shot(page, 'boss_home');
    await qa(page, () => window.__qa.key('KeyW', true)); await sleep(900); await qa(page, () => window.__qa.key('KeyW', false)); await sleep(400);
    const s2 = await qa(page, () => { const q = window.__qa, r = q.net.room, p = r.state.players.get(r.sessionId); return { z: q.state().z, sz: p.z, snaps: q.state().snaps }; });
    check(Math.abs(s2.z - s2.sz) < 2 && s2.snaps <= st.snaps, 'and the server has you there too, no pulling back (' + s2.z + ' / ' + s2.sz.toFixed(1) + ')');
    const errs = [...page.errors, ...(await qa(page, () => window.__qa.errors()))];
    check(!errs.length, 'no console errors: ' + JSON.stringify(errs.slice(0, 3)));
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); }
console.log(fails ? fails + ' problems' : 'all good');
process.exit(fails ? 1 : 0);
