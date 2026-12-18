import { startServer, startVite, stopAll, launch, open, qa, sleep } from './lib.mjs';
await startServer(3379, { QA: '1', VERBOSE: '1' });
await startVite();
const browser = await launch();
try {
    const page = await open(browser, 'http://localhost:5893/', { w: 1280, h: 720, q: 'medium', uid: 'dbg' + Date.now() });
    await qa(page, () => { window.__qa.noWatch(true); window.__qa.close(); });
    await qa(page, () => window.__qa.give({ power: 1e4, best: 2 }));
    await sleep(300);
    await qa(page, () => { window.__qa.close(); window.__qa.give({ power: 5000 }); window.__qa.teleport(0, 0, 45, Math.PI); });
    await sleep(600);
    await qa(page, () => window.__qa.fight(0));
    for (let i = 0; i < 8; i++) { await sleep(500); console.log(JSON.stringify(await qa(page, () => { const s = window.__qa.state(); return { z: s.z, cl: s.clash, modal: !document.querySelector('#modal').hidden, toasts: document.querySelector('#toasts')?.textContent }; }))); }
} finally { await browser.close(); stopAll(); }
