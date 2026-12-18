// How long each menu takes to show the first time and the second, on a phone (CPU 4x): the longest frame after the tap.
import { startServer, startVite, stopAll, launch, open, qa, sleep } from './lib.mjs';
await startServer(3379, { QA: '1' }); await startVite(); const b = await launch();
try {
    const p = await open(b, 'http://localhost:5893/', { w: 390, h: 844, dpr: 2, touch: true, cpu: 4, q: 'low', uid: 'po' + Date.now() });
    await qa(p, () => { window.__qa.noWatch(true); window.__qa.close(); }); await sleep(4000);
    for (const id of ['bMore', 'bGloves', 'bPals', 'bWork', 'bRebirth', 'bQuests', 'bWorlds', 'bSpin', 'tmShop', 'tmSettings']) {
        const r = []; for (let i = 0; i < 2; i++) {
            r.push(await qa(p, async (id) => { const e = document.getElementById(id), f = { pointerId: 9, pointerType: 'touch', bubbles: true, isPrimary: true, button: 0 }; let last = performance.now(), worst = 0; e.dispatchEvent(new PointerEvent('pointerdown', f)); e.dispatchEvent(new PointerEvent('pointerup', f)); e.click(); await new Promise((r) => { let n = 0; const go = () => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; if (++n < 25) requestAnimationFrame(go); else r(); }; requestAnimationFrame(go); }); const shown = !document.querySelector('#modal').hidden || document.body.classList.contains('more'); return Math.round(worst) + (shown ? '' : ' (not shown)'); }, id));
            await qa(p, () => { window.__qa.close(); document.body.classList.remove('more'); }); await sleep(400);
        }
        console.log('  ' + id + ': first ' + r[0] + ' ms, again ' + r[1] + ' ms');
    }
} catch (e) { console.error(e); } finally { await b.close(); stopAll(); } process.exit(0);
