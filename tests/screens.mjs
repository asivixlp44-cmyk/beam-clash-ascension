// Every screen, at every size: three portrait phones, a landscape phone, a desktop. Measures the HUD's boxes and the touch
// controls for overlaps and things cut off, and saves a screenshot of each. Run: node tests/screens.mjs [one]
import { startServer, startVite, stopAll, launch, open, qa, shot, sleep, OUT } from './lib.mjs';

const ALL = [
    { name: '390x844', w: 390, h: 844, dpr: 2, touch: true },
    { name: '360x800', w: 360, h: 800, dpr: 2, touch: true },
    { name: '375x667', w: 375, h: 667, dpr: 2, touch: true },
    { name: '844x390', w: 844, h: 390, dpr: 2, touch: true },
    { name: '1280x720', w: 1280, h: 720, dpr: 1, touch: false },
    { name: '1920x1080', w: 1920, h: 1080, dpr: 1, touch: false },
    { name: '1366x768', w: 1366, h: 768, dpr: 1, touch: false },
    { name: '1024x600', w: 1024, h: 600, dpr: 1, touch: false },
    { name: '800x600', w: 800, h: 600, dpr: 1, touch: false },
    { name: '768x1024', w: 768, h: 1024, dpr: 2, touch: true },
    { name: '667x375', w: 667, h: 375, dpr: 2, touch: true },
];
const SIZES = process.argv[2] ? ALL.filter((s) => s.name === process.argv[2]) : ALL;
const HUD = ['#counters', '#bShop', '#menuGrid', '#leftBot', '#questHead', '#questLine', '#stageBar', '#bGift', '#bW2', '#bX2', '#bGo', '#powerLine', '#multis', '#botRow', '#lvBar', '#combo', '#stick', '#punchBtn', '#jumpBtn', '#tips'];
// the words that come and go: each big moment with two toasts up, against everything else on the screen
const LANE = [...HUD, '#toasts', '#bigText', '#popup', '#winPop', '#lvlUp'];
// a beam clash: the game's HUD steps aside for the clash's own
const CLASH = ['#clashHud .ctop', '#clashHud .big', '#clashHud .tap', '#clashHud .hint', '#toasts'];
// the boxes on screen: which overlap, and what's cut off
const audit = (page, sels) => page.evaluate((list) => {
    const out = { off: [], over: [], corner: [] }, boxes = [], W = innerWidth, H = innerHeight;
    for (const s of list) {
        const e = document.querySelector(s);
        if (!e || e.hidden) continue;
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = e.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        boxes.push({ s, l: r.left, t: r.top, r: r.right, b: r.bottom });
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.off.push(s + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
        // the Bloxity overlay's corner: top-left stays free
        if (r.left < 100 && r.top < 60) out.corner.push(s);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j], ox = Math.min(a.r, b.r) - Math.max(a.l, b.l), oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        if (ox > 1.5 && oy > 1.5) out.over.push(a.s + ' x ' + b.s + ' (' + Math.round(ox) + 'x' + Math.round(oy) + ')');
    }
    return out;
}, sels);
let bad = 0;
await startServer(3379, { QA: '1' });
await startVite();
const browser = await launch();
try {
    for (const S of SIZES) {
        console.log('\n=== ' + S.name);
        const page = await open(browser, 'http://localhost:5893/', { ...S, q: 'low', uid: 'scr' + S.name + Date.now() });
        await qa(page, () => { window.__qa.noWatch(true); window.__qa.close(); });
        await sleep(600);
        const report = async (tag, sels) => {
            await sleep(450);
            await shot(page, S.name + '-' + tag);
            if (!sels) return;
            const a = await audit(page, sels);
            const msg = [...a.off.map((x) => 'CUT ' + x), ...a.over.map((x) => 'OVER ' + x), ...a.corner.map((x) => 'CORNER ' + x)];
            if (msg.length) { bad += msg.length; console.log('  ' + tag + ': ' + msg.join(' · ')); } else console.log('  ' + tag + ': clean');
        };
        await report('hud', HUD);
        await qa(page, () => { window.__qa.give({ wins: 3000, gems: 200, playSecs: 200, best: 2, spins: 2, lv: 9, allPals: true }); });
        await sleep(300);
        await report('hud2', HUD);
        // the phone's MENU: every button on the screen, none over another
        if (S.touch) {
            await page.evaluate(() => document.querySelector('#bMore').click()); await qa(page, () => document.body.classList.add('more'));
            await report('menu', ['#tmShop', '#tmGifts', '#bRebirth', '#bPlay', '#bPals', '#bDaily', '#bGloves', '#bWork', '#bQuests', '#bSpin', '#bWorlds', '#tmAutoReb', '#tmSettings', '#bMore']);
            await qa(page, () => document.body.classList.remove('more'));
        }
        for (const [k, t] of [['gloves'], ['pals', 'eggs'], ['pals', 'team'], ['work', 'ups'], ['work', 'trails'], ['work', 'auras'], ['spin'], ['rebirth'], ['worlds'], ['shop'], ['shop', 'codes'], ['quests'], ['daily'], ['gifts'], ['boards'], ['settings']]) {
            await qa(page, (a) => { window.__qa.close(); window.__qa.panel(a.k, a.t); }, { k, t });
            await sleep(120);
            await shot(page, S.name + '-panel-' + k + (t ? '-' + t : ''));
            const fit = await page.evaluate(() => { const p = document.querySelector('#modal .panel'); if (!p) return 'none'; const r = p.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 ? '' : 'CUT ' + [r.left, r.top, r.right, r.bottom].map(Math.round); });
            if (fit) { bad++; console.log('  ' + k + ': ' + fit); }
        }
        await qa(page, () => window.__qa.close());
        // an Egg cracking, three at a time
        await qa(page, () => window.__qa.ui.hatchShow({ j: 3, got: [{ id: 'night0', fresh: true }, { id: 'night3', fresh: false }, { id: 'night4', fresh: true }], done: 0, mult: 3 }));
        await sleep(1500);
        await shot(page, S.name + '-hatch');
        const hfit = await page.evaluate(() => { for (const e of document.querySelectorAll('.hatchOne')) { const r = e.getBoundingClientRect(); if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) return 'CUT ' + [r.left, r.top, r.right, r.bottom].map(Math.round); } return ''; });
        if (hfit) { bad++; console.log('  hatch: ' + hfit); }
        await sleep(1800);
        // the big moments, one at a time in their lane, with toasts up and a run of punches going
        for (const [tag, say] of [['big', "t.bigText('STAGE 12 CLEAR!', '#ffe24a')"], ['level', 't.levelUp(14, 15, true)'], ['wins', 't.winPop(12345)'], ['popup', "t.popup('🔄', 'REBIRTH 12!', 'Every punch now gives x7 Power', '#e0a8ff')"]]) {
            await page.evaluate("(() => { const t = window.__qa.ui; t.comboShow(25); t.toast('👅 Click to punch! Every punch is Power. Then follow the arrows', '#fff'); t.toast('🎯 Land 3 Mega Punches', '#7dff6b'); " + say + '; })()');
            await sleep(500);
            await report('lane-' + tag, LANE);
            await qa(page, () => window.__qa.ui.comboShow(0));
            await sleep(2600);
        }
        // training at a Training Dummy
        await qa(page, () => { window.__qa.teleport(-57.2, 0, 51, -Math.PI / 2); });
        await sleep(300);
        for (let i = 0; i < 4; i++) { await qa(page, () => window.__qa.punch()); await sleep(90); }
        await report('hang', HUD);
        // at a boss, its prompt up
        await qa(page, () => { window.__qa.give({ power: 40 }); window.__qa.teleport(0, 0, 45, Math.PI); });
        await sleep(300);
        await qa(page, () => window.__qa.ui.toast('🔊 Tap anywhere for sound!', '#7de8ff'));
        await report('boss', [...HUD, '#promptBtn', '#toasts']);
        // a beam clash: the countdown, then the beams
        await qa(page, () => window.__qa.fight(0));
        await page.waitForFunction(() => !!window.__qa.state().clash, { timeout: 15000 });
        await sleep(400);
        await report('clash-ready', CLASH);
        await page.waitForFunction(() => { const c = window.__qa.state().clash; return c && c.phase === 'fire'; }, { timeout: 15000 });
        for (let i = 0; i < 3; i++) { await qa(page, () => window.__qa.tap()); await sleep(150); }
        await qa(page, () => window.__qa.ui.toast('🎯 Beat Sprout Grunt', '#7dff6b'));
        await report('clash', CLASH);
        for (let i = 0; i < 80; i++) { const c = await qa(page, () => window.__qa.state().clash); if (!c || c.phase !== 'fire') break; await qa(page, () => window.__qa.tap()); await sleep(110); }
        await sleep(600);
        await report('clash-end', CLASH);
        await page.waitForFunction(() => !window.__qa.state().clash, { timeout: 15000 });
        await sleep(600);
        await report('after', HUD);
        const errs = [...page.errors, ...(await qa(page, () => window.__qa.errors()))];
        if (errs.length) { bad += errs.length; console.log('  errors:', errs.slice(0, 4)); }
        await page.close();
    }
} catch (e) { console.error(e); bad++; } finally { await browser.close(); stopAll(); }
console.log('\n' + (bad ? bad + ' problems' : 'all clean') + '; shots in', OUT);
process.exit(bad ? 1 : 0);
