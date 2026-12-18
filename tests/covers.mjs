// The two store covers (1920x1080, 800x800), rendered from the game itself at High: a fighter mid beam clash with the Valley King, the
// last boss of the Green Valley, both beams meeting in a ball of light, Pets at their feet, with the title over it in the game's own lettering.
// Run: node tests/covers.mjs
import fs from 'node:fs';
import path from 'node:path';
import { startServer, startVite, stopAll, launch, open, qa, sleep, ROOT } from './lib.mjs';

await startServer(3379, { QA: '1', NO_BOTS: '1' });
await startVite();
const browser = await launch();
const dir = path.join(ROOT, 'covers');
fs.mkdirSync(dir, { recursive: true });
const OUTLINE = '#1a1030';
const TITLE = (big) => `<div id="ctitle" style="position:fixed;left:0;right:0;top:${big ? '4%' : '4.5%'};z-index:99;text-align:center;font-family:'Luckiest Guy',sans-serif;line-height:.92;color:#fff;letter-spacing:.02em;font-size:${big ? 148 : 112}px;text-shadow:-6px -6px 0 ${OUTLINE},6px -6px 0 ${OUTLINE},-6px 6px 0 ${OUTLINE},6px 6px 0 ${OUTLINE},0 13px 0 ${OUTLINE},0 18px 26px rgba(40,0,40,.45)">BEAM CLASH ${big ? "" : "<br>"}<span style="color:#ffe24a">ASCENSION</span><div style="font-size:${big ? 56 : 44}px;color:#4ac8ff;margin-top:${big ? 12 : 10}px">OUT-TAP. EVERY. BOSS.</div></div>`;
try {
    for (const [w, h, name, yaw, pitch, dist] of [[1920, 1080, 'cover-1920x1080.png', +(process.env.YAW || 0.4), +(process.env.PITCH || 0.05), +(process.env.DIST || 16)], [800, 800, 'cover-800x800.png', +(process.env.SQ_YAW || -0.45), +(process.env.PITCH || 0.05), +(process.env.DIST || 17)]]) {
        const page = await open(browser, 'http://localhost:5893/', { w, h, dpr: 1, q: 'high', uid: 'cover' + w + Date.now() });
        await qa(page, () => { const q = window.__qa; q.noWatch(true); q.close(); q.give({ wins: 3000, gems: 500, glove: 9, lv: 9, best: 15, rebirths: 1, power: 4.6e7 }); q.send('hatch', { j: 1, n: 3 }); });
        await sleep(3400);
        await qa(page, () => { const q = window.__qa; q.close(); q.actions.go('wall', 14); });
        await sleep(1500);
        // the clash: the beams fired, pushed a little past the middle, then held there for the shot
        await qa(page, () => window.__qa.fight(14));
        await page.waitForFunction(() => { const c = window.__qa.state().clash; return c && c.phase === 'fire'; }, { timeout: 15000 });
        for (let i = 0; i < +(process.env.TAPS || 8); i++) { await qa(page, () => window.__qa.tap()); await sleep(110); }
        await qa(page, () => { const q = window.__qa; q.close(); const me = q.me(); if (me && me.label) me.label.visible = false; for (const s of ['#hud', '#touch', '#toasts', '#bigText', '#popup', '#winPop', '#lvlUp', '#combo', '#fps', '#tips', '#clashHud']) { const e = document.querySelector(s); if (e) e.style.display = 'none'; } for (const c of document.querySelectorAll('.nametag')) c.style.display = 'none'; });
        void yaw; void pitch; void dist;
        await page.evaluate((html) => { const d = document.createElement('div'); d.innerHTML = html; document.body.appendChild(d); }, TITLE(w > 1000));
        await sleep(1500);
        await page.screenshot({ path: path.join(dir, name), type: 'png' });
        console.log('wrote', name, page.errors);
        await page.close();
    }
} catch (e) { console.error(e); } finally { await browser.close(); stopAll(); }
process.exit(0);
