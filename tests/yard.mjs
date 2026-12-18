// Looks round the Training Valley from the spawn: ahead, both sides, behind, and from up high. Run: node tests/yard.mjs
import { startServer, startVite, stopAll, launch, open, shot, sleep } from './lib.mjs';
await startServer(3379, { QA: '1', NO_BOTS: '1' });
await startVite();
const b = await launch();
const page = await open(b, 'http://localhost:5893/', { w: 1280, h: 720, q: process.env.Q || 'medium', uid: 'yard' + Date.now() });
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await sleep(1200);
await ev(() => window.__qa.close());
for (const [name, yaw, pitch, dist] of [['yard_a_ahead', 0, 0.25, 16], ['yard_b_left', 1.2, 0.25, 18], ['yard_c_right', -1.2, 0.25, 18], ['yard_d_back', 3.1, 0.25, 18], ['yard_e_high', 0.3, 0.75, 60]]) {
    await ev((a) => window.__qa.look(a[0], a[1], a[2]), [yaw, pitch, dist]);
    await sleep(500);
    await shot(page, name);
}
console.log('errors', await ev(() => window.__qa.errors()), page.errors.slice(0, 3));
await b.close(); stopAll(); process.exit(0);
