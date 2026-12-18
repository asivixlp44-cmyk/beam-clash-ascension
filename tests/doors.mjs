// The stage doors, in every world at once: shut whatever you've beaten before, open only for the boss just beaten, shut again behind
// you, shut again when its boss comes back; and the server refuses anyone who walks through a shut one anyway.
import { startServer, startVite, stopAll, launch, open, qa, sleep, shot } from './lib.mjs';
import { wallZ, cellOf } from '../shared/world.js';
import { WALLS_N, WORLDS } from '../shared/config.js';
let fails = 0;
const check = (ok, msg) => { console.log((ok ? '  ok  ' : 'FAIL  ') + msg); if (!ok) fails++; };
await startServer(3379, { QA: '1', NO_BOTS: '1' });
await startVite();
const browser = await launch();
const until = async (page, fn, secs) => { for (let i = 0; i < secs * 5; i++) { const v = await qa(page, fn); if (v) return v; await sleep(200); } return null; };
const z = (page) => qa(page, () => window.__qa.state().z);
async function walk(page, yaw, ms) { await qa(page, (y) => { const q = window.__qa; q.close(); q.look(y, 0.2, 18); q.key('KeyW', true); }, yaw); await sleep(ms); await qa(page, () => window.__qa.key('KeyW', false)); await sleep(150); return z(page); }
const N = 0, S = Math.PI;
async function win(page, k) {
    await until(page, () => !window.__qa.state().clash, 5);
    await qa(page, (k) => { window.__qa.close(); window.__qa.fight(k); }, k);
    await until(page, () => { const c = window.__qa.state().clash; return c && c.phase === 'fire'; }, 8);
    for (let i = 0; i < 60; i++) { const c = await qa(page, () => { window.__qa.tap(); return window.__qa.state().clash; }); if (!c || c.phase === 'end') break; await sleep(110); }
    await until(page, () => !window.__qa.state().clash, 8);
}
async function world(w) {
    const T = WORLDS[w].name + ': ', phone = w === 1;
    const page = await open(browser, 'http://localhost:5893/', { w: phone ? 390 : 800, h: phone ? 844 : 450, touch: phone, q: 'low', uid: 'door' + w + Date.now() });
    await qa(page, () => { const q = window.__qa; q.noWatch(true); q.close(); q.give({ openWorlds: true }); });
    if (w) { await qa(page, (w) => window.__qa.send('world', { w }), w); await sleep(3000); }
    // every boss beaten already, all the Power in the world
    await qa(page, () => { const q = window.__qa; q.close(); q.give({ power: 1e40, best: 15 }); q.teleport(0, 0, 45, Math.PI); });
    await sleep(500);
    check(await qa(page, () => window.__qa.state().wallNext) === WALLS_N, T + 'all 15 beaten before');
    let at = await walk(page, N, 2500);
    check(at > wallZ(0) + 2.5 && at < wallZ(0) + 12, T + 'and still Stage 1\'s door is shut: stopped at ' + at + ' (door ' + wallZ(0) + ')');
    await shot(page, 'door_shut_' + w);
    // a cheat: moves sent straight to the server, past the door
    await qa(page, (z1) => { const q = window.__qa, b = q.P.b; q.net.send('move', { x: 0, y: 0, z: z1, a: 0, ry: 3, ts: q.net.now() }); void b; }, wallZ(0) - 6);
    await sleep(300);
    const sz = await qa(page, () => { const r = window.__qa.net.room; return r.state.players.get(r.sessionId).z; });
    check(cellOf(sz) === 0, T + 'a move past it sent by hand: the server says no (' + sz.toFixed(1) + ')');
    await qa(page, () => { window.__qa.teleport(0, 0, 45, Math.PI); });
    await sleep(1300);
    for (let k = 0; k < 2; k++) {
        await win(page, k);
        await sleep(1500);
        if (k === 0) await shot(page, 'door_open_' + w);
        at = await walk(page, N, 2600);
        check(at < wallZ(k) - 3 && at > wallZ(k + 1) + 2.5, T + 'Stage ' + (k + 1) + '\'s boss beaten: through to Stage ' + (k + 2) + ', no further (' + at + ')');
        at = await walk(page, S, 2600);
        check(at < wallZ(k) - 2.9, T + 'the door shut behind you (' + at + ')');
        if (k === 0) { await walk(page, N, 900); await shot(page, 'door_inside_' + w); }
        await qa(page, (z2) => window.__qa.teleport(0, 0, z2, Math.PI), wallZ(k + 1) + 23);
        await sleep(1300);
    }
    // a door left open: its boss comes back and it shuts
    if (w === 0) {
        await win(page, 2);
        const gap = await qa(page, () => { const g = window.__qa.view().gates, r = window.__qa.room(); return (g.back[2] - g.lastT) - (r.until - window.__qa.net.now()) / 1000; });
        check(Math.abs(gap) < 0.5, T + 'the boss is back just as its door shuts (' + gap.toFixed(2) + ' s apart)');
        await sleep(19500);
        at = await walk(page, N, 2000);
        check(at > wallZ(2) + 2.5, T + 'not gone through in time: the boss is back and the door shut (' + at + ')');
        await qa(page, () => window.__qa.actions.go('post')); await sleep(1500);
        check(await z(page) > 44, T + 'TO TRAIN takes you out of a shut room');
    }
    check(await qa(page, () => window.__qa.state().snaps) <= 1, T + 'no pulling back by the server on the way');
    const errs = [...page.errors, ...(await qa(page, () => window.__qa.errors()))];
    check(!errs.length, T + 'no console errors: ' + JSON.stringify(errs.slice(0, 2)));
}
try { await Promise.all(WORLDS.map((_, w) => world(w))); } catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); }
console.log(fails ? fails + ' problems' : 'all good');
process.exit(fails ? 1 : 0);
