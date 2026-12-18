// Looks round the valley and the Stages from set places (the spawn, the belts, the dummies, the eggs and boards, Stage 1, a clash)
// and saves a picture of each, with the game's state; for checking the layout by eye.
import { startServer, startVite, stopAll, launch, open, shot, sleep } from './lib.mjs';
await startServer(3379, { QA: '1', NO_BOTS: '1' });
await startVite();
const b = await launch();
const page = await open(b, 'http://localhost:5893/', { w: +(process.env.W || 1280), h: +(process.env.H || 720), q: process.env.Q || 'medium', uid: 'lobby' + Date.now() });
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const at = async (name, x, z, yaw, pitch, dist) => {
    await ev((a) => { const q = window.__qa; q.teleport(a[0], 0, a[1], a[2] - Math.PI); q.look(a[2], a[3], a[4]); }, [x, z, yaw, pitch, dist]);
    await sleep(900);
    await shot(page, name);
    console.log(name, JSON.stringify(await ev(() => { const s = window.__qa.state(); return { x: Math.round(s.x), z: Math.round(s.z), prompt: s.prompt }; })));
};
await sleep(800);
await shot(page, 'l_spawn');
await at('l_north', 0, 84, 0, 0.18, 22);
await at('l_belts', 40, 84, -Math.PI / 2, 0.2, 18);
await at('l_beltpad', 61, 109, -Math.PI / 2 + 0.6, 0.35, 14);
await at('l_dummies', -40, 84, Math.PI / 2, 0.2, 18);
// blasting a crystal
await ev(() => { const q = window.__qa; q.teleport(-57.2, 0, 51, -Math.PI / 2); q.look(Math.PI / 2 + 0.9, 0.25, 14); });
await sleep(900);
for (let i = 0; i < 4; i++) { await ev(() => window.__qa.actions.punch()); await sleep(70); }
await shot(page, 'l_blast');
await at('l_south', 0, 80, Math.PI, 0.2, 18);
await at('l_stage1', 0, 50, 0, 0.15, 20);
await at('l_stage1_mat', 0, 40, 0, 0.25, 22);
await ev(() => window.__qa.fight(0));
await sleep(1200); await shot(page, 'l_clash_ready');
await sleep(2000);
for (let i = 0; i < 6; i++) { await ev(() => window.__qa.tap()); await sleep(90); }
await shot(page, 'l_clash_fire');
for (let i = 0; i < 80; i++) { await ev(() => window.__qa.tap()); await sleep(90); if (await ev(() => !window.__qa.clash() || window.__qa.clash().phase === 'end')) break; }
await sleep(300); await shot(page, 'l_clash_end');
// the loser breaking apart, then back in the valley
await sleep(250); await shot(page, 'l_shatter1');
await sleep(450); await shot(page, 'l_shatter2');
await sleep(2300); await ev(() => window.__qa.close()); await sleep(300); await shot(page, 'l_after');
await sleep(700); await shot(page, 'l_after2');
console.log('boss back in', await ev(() => window.__qa.state().prompt), await ev(() => window.__qa.view().gates.isDead(0)));
// a rival's tag (a bot): its name and Power
await at('l_tag', 0, 84, Math.PI, 0.1, 12);
console.log('errors', await ev(() => window.__qa.errors()), page.errors.slice(0, 5));
await b.close(); stopAll(); process.exit(0);
