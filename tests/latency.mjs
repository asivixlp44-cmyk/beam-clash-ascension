// Far from the server: everything through a relay that adds 175 ms each way (a 350 ms round trip), two real browser players.
// Punching: Power never jumps back and no punch is lost; a beam clash's bar answers your taps at once and its end is the server's. The clock:
// corrected for the round trip. Others: smooth on the server's clock. Both on the autopilot, each sees the other, nobody snapped back.
// Run: node tests/latency.mjs
import net from 'node:net';
import { startServer, startVite, stopAll, launch, open, qa, sleep } from './lib.mjs';

const ONE_WAY = Number(process.env.ONE_WAY) || 175;
let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
// the relay: 3379 (where the dev client looks) to the server on 3367, every chunk held back ONE_WAY ms, in order
const relay = net.createServer((a) => {
    const b = net.connect(3367, '127.0.0.1');
    const pipe = (from, to) => { from.on('data', (d) => { setTimeout(() => { if (!to.destroyed) to.write(d); }, ONE_WAY); }); from.on('close', () => setTimeout(() => to.destroy(), ONE_WAY)); from.on('error', () => {}); };
    pipe(a, b); pipe(b, a);
}).listen(3379);

await startServer(3367, { QA: '1' });
await startVite();
const browser = await launch();
try {
    const A = await open(browser, 'http://localhost:5893/', { w: 960, h: 540, q: 'low', uid: 'latA' + Date.now() });
    const B = await open(browser, 'http://localhost:5893/', { w: 960, h: 540, q: 'low', uid: 'latB' + Date.now() });
    for (const p of [A, B]) await qa(p, () => { window.__qa.noWatch(true); window.__qa.close(); });
    await sleep(5000);
    const rtt = await qa(A, () => window.__qa.net.rtt);
    check(rtt > ONE_WAY * 1.8 && rtt < ONE_WAY * 3, 'the round trip measured: ' + rtt + ' ms');
    // the clock
    const clk = await qa(A, async () => { const q = window.__qa, r = q.net.room; const a = q.net.now(), s = r.state.now; return a - s; });
    check(Math.abs(clk) < rtt, 'the client\'s server clock against the last state it got: ' + Math.round(clk) + ' ms ahead (a one-way trip or so)');
    // punching with a long way to the server: Power never goes backwards
    const series = await qa(A, async () => {
        const q = window.__qa, out = [], t0 = performance.now();
        q.P.holdPunch = true;
        await new Promise((res) => { const f = () => { out.push(q.S.powerShown); if (performance.now() - t0 < 10000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
        q.P.holdPunch = false;
        return out;
    });
    let back = 0, worst = 0;
    for (let i = 1; i < series.length; i++) { const d = series[i] - series[i - 1]; if (d < -0.05) { back++; worst = Math.min(worst, d); } }
    const last = series[series.length - 1];
    check(last > 40, 'punching over a round trip that long: Power ' + Math.floor(last));
    check(back === 0 || worst > -last * 0.05, 'Power doesn\'t jump back: ' + back + ' dips, worst ' + worst.toFixed(2));
    await sleep(1200);
    const srv = await qa(A, () => { const q = window.__qa; return { shown: q.S.powerShown, server: q.S.power, pend: q.S.pendXp }; });
    check(Math.abs(srv.shown - srv.server) < 1 && !srv.pend, 'every punch got there: ' + Math.floor(srv.shown) + ' on screen, ' + Math.floor(srv.server) + ' on the server');
    // a beam clash: the bar moves with your taps at once (the server's word follows a round trip later), and the end is the server's
    await qa(A, () => { window.__qa.teleport(0, 0, 45, Math.PI); });
    await sleep(800);
    await qa(A, () => window.__qa.fight(0));
    await A.waitForFunction(() => { const c = window.__qa.state().clash; return c && c.phase === 'fire'; }, { timeout: 15000 });
    const b0 = await qa(A, () => window.__qa.state().clash.bar);
    const b1 = await qa(A, async () => { for (let i = 0; i < 3; i++) window.__qa.tap(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return window.__qa.state().clash.bar; });
    check(b1 > b0, 'taps push the bar at once, not a round trip later: ' + b0 + ' -> ' + b1);
    for (let i = 0; i < 100; i++) { const c = await qa(A, () => window.__qa.state().clash); if (!c || c.phase !== 'fire') break; await qa(A, () => window.__qa.tap()); await sleep(110); }
    await A.waitForFunction(() => !window.__qa.state().clash, { timeout: 15000 });
    const w2 = await qa(A, () => window.__qa.state());
    check(w2.broken === 1 && w2.wallNext === 1 && w2.snaps === 0, 'won, and the server agrees: Stage 2 open, no snap');
    await qa(A, () => window.__qa.send('warp', { to: 'spawn' }));
    await sleep(1200);
    // others, smooth
    const smooth = await qa(B, async () => {
        const q = window.__qa, room = q.net.room, id = [...room.state.players.keys()].find((k) => room.state.players.get(k).bot);
        if (!id) return null;
        const r = q.remotes().get(id), out = []; let last2 = null; const t0 = performance.now();
        await new Promise((res) => { let tl = performance.now(); const f = (n) => { const dt = (n - tl) / 1000; tl = n; if (r.x !== undefined) { if (last2) out.push({ d: Math.hypot(r.x - last2.x, r.z - last2.z), dt }); last2 = { x: r.x, z: r.z }; } if (performance.now() - t0 < 8000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
        // how far it moved from one frame to the next, in studs; a pop is a step further than it could run in that frame's time
        // (a long frame is a long step: that's the page stalling, not the snapshots)
        const step = out.map((o) => o.d).sort((a, b) => a - b), secs = out.reduce((a, o) => a + o.dt, 0), dist = out.reduce((a, o) => a + o.d, 0);
        const pop = Math.max(...out.map((o) => o.d - 30 * o.dt)), longest = Math.max(...out.map((o) => o.dt));
        return { frames: out.length, speed: dist / secs, p99: step[Math.floor(step.length * 0.99)], max: step[step.length - 1], pop, longest, delay: r.track.delay };
    });
    check(smooth && smooth.pop < 1.5, 'a bot seen from far away moves smoothly: ' + (smooth && smooth.speed.toFixed(1)) + ' studs/s, a frame\'s step p99 ' + (smooth && smooth.p99.toFixed(2)) + ', most ' + (smooth && smooth.max.toFixed(2)) + ' (longest frame ' + (smooth && Math.round(smooth.longest * 1000)) + ' ms), drawn ' + (smooth && Math.round(smooth.delay)) + ' ms in the past');
    // both on the autopilot: training and fighting, each seeing the other
    await qa(A, () => window.__qa.auto(true));
    // (the first boss needs a little training now: B starts with some, so the round trip is what's tested)
    await qa(B, () => window.__qa.send('qa', { power: 40 }));
    await qa(B, () => window.__qa.auto(true));
    await sleep(20000);
    let seen = null, best = 1e9;
    for (let i = 0; i < 8; i++) { const v = await qa(B, () => { const q = window.__qa, room = q.net.room; let other = null; room.state.players.forEach((p, id) => { if (id !== room.sessionId && !p.bot) other = id; }); if (!other) return null; const r = q.remotes().get(other); const sp = room.state.players.get(other); return { here: r && r.here, x: r && +r.x.toFixed(1), z: r && +r.z.toFixed(1), sx: +sp.x.toFixed(1), sz: +sp.z.toFixed(1) }; }); if (v) { const d = Math.hypot(v.x - v.sx, v.z - v.sz); if (d < best) { best = d; seen = v; } } await sleep(500); }
    check(seen && seen.here && best < 12, 'each sees the other, where they are (give or take the drawing delay): ' + JSON.stringify(seen));
    const prog = await qa(A, () => window.__qa.state()), prog2 = await qa(B, () => window.__qa.state());
    check(prog.broken >= 1 && prog2.broken >= 1, 'both beat bosses over the long round trip: ' + prog.broken + ' and ' + prog2.broken);
    const sF = await qa(A, () => window.__qa.state()), sG = await qa(B, () => window.__qa.state());
    check(sF.snaps === 0 && sG.snaps === 0, 'nobody snapped back: ' + sF.snaps + ', ' + sG.snaps);
    const errs = [...A.errors, ...B.errors, ...(await qa(A, () => window.__qa.errors())), ...(await qa(B, () => window.__qa.errors()))];
    check(errs.length === 0, 'no console errors: ' + JSON.stringify(errs.slice(0, 4)));
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); relay.close(); }
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);
