// Is everything really warmed up behind the loading screen? Counts the shaders right after loading, then does everything a player can do
// (train, punch, a boss, a beam clash, a Mega Punch, an Egg, a trail, an aura, a belt, every world) and lists any shader compiled in play.
// Run: node tests/warm.mjs
import { startServer, startVite, stopAll, launch, open, qa, sleep } from './lib.mjs';

let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
await startServer(3379, { QA: '1' });
await startVite();
const browser = await launch();
const programs = (page) => page.evaluate(() => window.__qa.renderer().info.programs.map((p) => p.cacheKey));
try {
    for (const q of ['medium', 'low']) {
        console.log('--- ' + q);
        const page = await open(browser, 'http://localhost:5893/', { w: 1280, h: 720, q, uid: 'warm' + q + Date.now() });
        await qa(page, () => { window.__qa.noWatch(true); window.__qa.close(); });
        await sleep(1200);
        const before = new Set(await programs(page));
        console.log('  after loading: ' + before.size + ' shaders');
        // a new world is built behind a fade: what compiles there can't be seen. Anything else in the list is a hitch in play
        const step = async (name, fn, wait, behindFade) => {
            await qa(page, fn);
            await sleep(wait || 700);
            await qa(page, () => window.__qa.close());
            const now = await programs(page), fresh = now.filter((p) => !before.has(p));
            if (fresh.length) { console.log('  ' + (behindFade ? 'behind the fade, ' : 'IN PLAY, ') + name + ': ' + fresh.length + ' compiled'); for (const p of fresh) before.add(p); if (!behindFade) fails += fresh.length; } else console.log('  ' + name + ': nothing new');
        };
        await step('punches', () => { const q2 = window.__qa; q2.teleport(-57.2, 0, 51, -Math.PI / 2); });
        await step('hanging', () => { window.__qa.P.holdPunch = true; }, 2200);
        await step('a boss', () => { const q2 = window.__qa; q2.P.holdPunch = false; q2.give({ power: 40 }); q2.teleport(0, 0, 45, Math.PI); });
        await step('a clash', () => window.__qa.fight(0), 2000);
        await page.waitForFunction(() => { const c = window.__qa.state().clash; return c && c.phase === 'fire'; }, { timeout: 15000 });
        await step('the beams', async () => { for (let i = 0; i < 40 && window.__qa.state().clash; i++) { window.__qa.tap(); await new Promise((r) => setTimeout(r, 110)); } }, 2500);
        await step('shopping', () => { const q2 = window.__qa; q2.give({ wins: 5e8, gems: 2000 }); q2.send('glove'); q2.send('hatch', { j: 0, n: 3 }); q2.send('trail', { i: 1 }); q2.send('aura', { i: 1 }); }, 3000);
        await step('a rainbow', () => { const q2 = window.__qa; q2.send('trail', { i: 8 }); q2.send('aura', { i: 5 }); q2.give({ glove: 15, allPals: true }); q2.key('KeyW', true); }, 1500);
        await step('a walk', () => { window.__qa.key('KeyW', false); });
        await step('another world', () => { const q2 = window.__qa; q2.give({ openWorlds: true }); q2.send('world', { w: 3 }); }, 3000, true);
        const errs = [...page.errors, ...(await qa(page, () => window.__qa.errors()))];
        check(errs.length === 0, 'no console errors: ' + JSON.stringify(errs.slice(0, 3)));
        await page.close();
    }
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); }
console.log(fails ? fails + ' new shaders or problems' : 'nothing compiled in play');
process.exit(fails ? 1 : 0);
