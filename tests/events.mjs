// Boxity events on screen: Boxity sets the knobs (shared/knobs.js) and the game applies them. Every knob at its MAX, then at its
// MIN (Boxity may pick any value in a declared range, so both ends must work), every kind of weather and time of day, then back
// to the defaults. The game draws no event UI of its own (Boxity does). On a desktop and a portrait phone.
// Run: node tests/events.mjs
import { startServer, startVite, stopAll, launch, open, qa, shot, sleep, OUT } from './lib.mjs';
import { KNOBS } from '../shared/knobs.js';

let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
const MAX = { skyColor: '#ff5a1a', fogColor: '#3a1a5a', lightTint: '#ff9a9a', weather: 'snow', timeOfDay: 'night' };
const MIN = { skyColor: '#0a2a10', fogColor: '#f0f0f0', lightTint: '#9ab0ff', weather: 'rain', timeOfDay: 'sunset' };
const ends = (end) => Object.fromEntries(KNOBS.map((k) => [k.key, k.kind === 'multiplier' || k.kind === 'number' ? k[end] : (end === 'max' ? MAX : MIN)[k.key]]));
// a jump: how high it goes, and where you are after half a second of running forward
async function moves(page) {
    return qa(page, async () => {
        const q = window.__qa, P = q.P, y0 = P.b.y, z0 = P.b.z;
        let top = y0;
        q.key('Space', true);
        for (let i = 0; i < 90; i++) { await new Promise((r) => requestAnimationFrame(r)); top = Math.max(top, P.b.y); if (i > 10 && P.b.onGround) break; }
        q.key('Space', false);
        await new Promise((r) => setTimeout(r, 200));
        const x0 = P.b.x, z1 = P.b.z;
        q.key('KeyW', true);
        const t0 = performance.now();
        await new Promise((r) => setTimeout(r, 700));
        q.key('KeyW', false);
        const s = (Math.hypot(P.b.x - x0, P.b.z - z1) / ((performance.now() - t0) / 1000));
        return { jump: top - y0, speed: s };
    });
}
// the shared physics itself, headless: the jump's height goes as jumpPower^2 / gravity, the top speed as moveSpeed
{
    const { newBody, stepBody } = await import('../shared/physics.js');
    const { CFG } = await import('../shared/config.js');
    const world = { solids: [], floor: 0 };
    const jump = (jumpK, grav) => { const b = newBody(0, 0, 0); let top = 0; for (let i = 0; i < 600; i++) { stepBody(b, { mx: 0, mz: 0, jump: i === 0, hold: true, power: CFG.power, jumpK, grav }, 1 / 120, world); top = Math.max(top, b.y); } return top; };
    const run = (speed) => { const b = newBody(0, 0, 0); for (let i = 0; i < 240; i++) stepBody(b, { mx: 0, mz: -1, jump: false, hold: false, power: CFG.power, speed }, 1 / 120, world); return Math.hypot(b.vx, b.vz); };
    const j1 = jump(1, 1), s1 = run(1);
    for (const [jk, g, sp] of [[1.5, 0.5, 1.5], [0.8, 1, 0.8]]) {
        const gj = jump(jk, g) / j1, gs = run(sp) / s1;
        check(Math.abs(gj - jk * jk / g) < 0.05 * jk * jk / g, 'physics: jumpPower ' + jk + ', gravity ' + g + ': jump x' + gj.toFixed(2));
        check(Math.abs(gs - sp) < 0.02, 'physics: moveSpeed ' + sp + ': top speed x' + gs.toFixed(2));
    }
}
await startServer(3379, { QA: '1' });
await startVite();
const browser = await launch();
try {
    for (const S of [{ name: '1280x720', w: 1280, h: 720, dpr: 1, touch: false }, { name: '390x844', w: 390, h: 844, dpr: 2, touch: true }]) {
        console.log('--- ' + S.name);
        const page = await open(browser, 'http://localhost:5893/', { ...S, q: 'medium', uid: 'ev' + S.name.replace('x', '_') + Date.now() });
        await qa(page, () => { window.__qa.noWatch(true); window.__qa.close(); window.__qa.send('qa', { knobs: {} }); });
        await sleep(800);
        check((await qa(page, () => window.__qa.knobs().winsMultiplier)) === 1, 'defaults on join');
        check(!(await page.$('#bEvent')), 'no event button or tab of the game\'s own (Boxity draws the event UI)');
        await qa(page, () => window.__qa.teleport(0, 0, 20));
        await sleep(600);
        const base = await moves(page);
        for (const end of ['max', 'min']) {
            const vals = ends(end);
            await qa(page, (v) => window.__qa.send('qa', { knobs: v }), vals);
            await page.waitForFunction((v) => window.__qa.knobs().moveSpeed === v, { timeout: 8000 }, vals.moveSpeed).catch(() => {});
            const K = await qa(page, () => window.__qa.knobs());
            check(KNOBS.every((k) => K[k.key] === vals[k.key]), end + ': every knob reached the page');
            await qa(page, () => window.__qa.teleport(0, 0, 20));
            await sleep(2500);
            await shot(page, S.name + '-knobs-' + end);
            const sn0 = await qa(page, () => window.__qa.state().snaps);
            const m = await moves(page);
            await sleep(800);
            const wantJ = vals.jumpPower ** 2 / vals.gravity, gotJ = m.jump / base.jump;
            check(Math.abs(gotJ - wantJ) / wantJ < 0.2, end + ': jump x' + gotJ.toFixed(2) + ' (want x' + wantJ.toFixed(2) + ')');
            const sn1 = await qa(page, () => window.__qa.state().snaps);
            check(sn1 === sn0, end + ': the server took those moves (no snap back)');
            const fps = await qa(page, () => window.__qa.perf && window.__qa.perf().fps);
            if (fps) check(fps > 20, end + ': still runs (' + fps + ' FPS)');
        }
        for (const weather of ['snow', 'rain', 'leaves', 'confetti', 'petals', 'embers']) {
            await qa(page, (w) => window.__qa.send('qa', { knobs: { weather: w, timeOfDay: w === 'embers' ? 'night' : 'day' } }), weather);
            await sleep(1500);
            await shot(page, S.name + '-weather-' + weather);
        }
        await qa(page, () => window.__qa.send('qa', { knobs: {} }));
        await page.waitForFunction(() => window.__qa.knobs().weather === 'none', { timeout: 8000 }).catch(() => {});
        await sleep(2000);
        await shot(page, S.name + '-knobs-off');
        check((await qa(page, () => window.__qa.knobs().moveSpeed)) === 1, 'event over: back to the defaults');
        check(page.errors.length === 0, 'no console errors: ' + JSON.stringify(page.errors.slice(0, 3)));
        await page.close();
    }
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); }
console.log(fails ? fails + ' FAILED' : 'all good', '; shots in', OUT);
process.exit(fails ? 1 : 0);
