// Pictures of bosses in the middle of what they do, neon flying: one per action, up close. (Q=low|medium|high)
import { startServer, startVite, stopAll, launch, open, qa, sleep, shot } from './lib.mjs';
await startServer(3379, { QA: '1', NO_BOTS: '1' }); await startVite();
const browser = await launch();
let bad = 0;
try {
    const page = await open(browser, 'http://localhost:5893/', { w: 900, h: 640, q: process.env.Q || 'medium', uid: 'neon' + Date.now() });
    await qa(page, () => { const q = window.__qa; q.noWatch(true); q.close(); q.hud(false); });
    for (const [k, act, at] of [[0, 'jabs', 0.6], [0, 'kick', 0.5], [1, 'power', 0.62], [1, 'power', 0.8], [2, 'meditate', 0.5], [8, 'slam', 0.6], [8, 'flex', 0.5], [9, 'sphere', 0.82], [14, 'roar', 0.45]]) {
        await qa(page, (k) => { const q = window.__qa; q.teleport(5.5, 0, 22 - 44 * k + 24, Math.PI); q.look(0.25, 0.1, 9); }, k);
        await sleep(2300);
        await qa(page, ({ k, act }) => { window.__qa.me().root.visible = false; window.__qa.view().gates.minds[k].start(act); }, { k, act });
        await page.waitForFunction((k, act, at) => { const m = window.__qa.view().gates.minds[k]; return m.act === act && m.t / m.dur >= at; }, { polling: 'raf', timeout: 12000 }, k, act, at);
        await shot(page, 'neon_' + k + '_' + act + (at > 0.7 ? '2' : ''));
    }
    const errs = [...page.errors, ...(await qa(page, () => window.__qa.errors()))];
    console.log(errs.length ? 'FAIL errors ' + JSON.stringify(errs.slice(0, 3)) : 'all good'); bad = errs.length;
} catch (e) { console.error(e); bad = 1; } finally { await browser.close(); stopAll(); }
process.exit(bad ? 1 : 0);
