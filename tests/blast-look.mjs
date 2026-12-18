// A look at training: you at a Training Crystal, blasting it (the energy ball in flight, the burst on the crystal)
import { startServer, startVite, stopAll, launch, open, shot, sleep } from './lib.mjs';
await startServer(3379, { QA: '1', NO_BOTS: '1' });
await startVite();
const b = await launch();
const page = await open(b, 'http://localhost:5893/', { w: 1280, h: 720, q: process.env.Q || 'medium', uid: 'blast' + Date.now() });
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await sleep(1500);
await ev(() => { const q = window.__qa; q.teleport(-57.2, 0, 51, -Math.PI / 2); });
await sleep(400);
for (const [i, yaw] of [[0, Math.PI / 2 - 0.7], [1, Math.PI / 2 + 0.7]]) {
    await ev((y) => window.__qa.look(y, 0.22, 13), yaw);
    await sleep(700);
    await ev(() => window.__qa.actions.punch()); await sleep(40);
    await shot(page, 'b_blast' + i);
    await ev(() => window.__qa.actions.punch()); await sleep(140);
    await shot(page, 'b_hit' + i);
}
console.log(JSON.stringify(await ev(() => window.__qa.state())));
console.log('errors', await ev(() => window.__qa.errors()), page.errors.slice(0, 5));
await b.close(); stopAll(); process.exit(0);
