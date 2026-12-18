// Looks at the game from set places: the spawn, a Training Dummy (punching it), the first Stage and its boss, a beam clash from the
// count to the win, the gate opening. A camera on the world, and the game's own state at each shot.
import { startServer, startVite, stopAll, launch, open, shot, sleep } from './lib.mjs';
await startServer(3379, { QA: '1', NO_BOTS: process.env.BOTS ? '' : '1' });
await startVite();
const b = await launch();
const page = await open(b, 'http://localhost:5893/', { w: +(process.env.W || 1280), h: +(process.env.H || 720), q: process.env.Q || 'medium', uid: 'look' + Date.now() });
const log = async (name) => { const f = await shot(page, name); console.log(name, JSON.stringify(await page.evaluate(() => { const s = window.__qa.state(), d = window.__qa.diag(); return { x: s.x, z: s.z, power: s.power, lv: s.lv, wins: s.wins, next: s.wallNext, bests: s.bests, clash: s.clash, prompt: s.prompt, ...d }; }))); return f; };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await sleep(800);
await log('a_spawn');
// train on the first dummy
await ev(() => { const q = window.__qa; q.teleport(-20, 0, 79, Math.PI); });
await sleep(400);
for (let i = 0; i < 30; i++) { await ev(() => window.__qa.punch()); await sleep(60); }
await sleep(250);
await log('b_dummy');
await ev(() => window.__qa.look(0.9, 0.05, 14));
await sleep(300);
await log('b_dummy_side');
// the first Stage: its boss on its arena, the gate behind
await ev(() => { const q = window.__qa; q.look(0, 0.15, 20); q.teleport(0, 0, 48, Math.PI); });
await sleep(700);
await log('c_stage1');
await ev(() => { const q = window.__qa; q.teleport(0, 0, 44, Math.PI); });
await sleep(500);
await log('c_stage1_close');
// fight: the count, then tap like mad
await ev(() => window.__qa.fight(0));
await sleep(700);
await log('d_ready');
await sleep(2100);
for (let i = 0; i < 2; i++) { await ev(() => window.__qa.tap()); await sleep(90); }
await sleep(400);
await log('e_fire');
for (let i = 0; i < 80; i++) { await ev(() => window.__qa.tap()); await sleep(90); if (await ev(() => !window.__qa.clash() || window.__qa.clash().phase === 'end')) break; }
await sleep(200);
await log('f_end');
await sleep(2600);
await log('g_after');
// the stage open, the way on
await ev(() => { const q = window.__qa; q.teleport(0, 0, 10, Math.PI); });
await sleep(600);
await log('h_stage2');
console.log('errors', await ev(() => window.__qa.errors()), page.errors.slice(0, 5));
await b.close(); stopAll(); process.exit(0);
