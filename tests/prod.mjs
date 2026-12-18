// The production build with real input only: no QA hooks, the keyboard, mouse and touch as a player uses them, the game's
// own words on screen as the only way to know what happened. Run: node tests/prod.mjs (it builds first)
import { execSync } from 'node:child_process';
import { startServer, stopAll, launch, open, sleep, shot, ROOT } from './lib.mjs';

let fails = 0;
const check = (c, what) => { console.log((c ? '  ok  ' : 'FAIL  ') + what); if (!c) fails++; };
const text = (page, sel) => page.$eval(sel, (e) => e.textContent);
const num = async (page, sel) => { const t = await text(page, sel); const n = parseFloat(t.replace(/,/g, '')); return /K$/.test(t) ? n * 1000 : /M$/.test(t) ? n * 1e6 : n; };
const visible = (page, sel) => page.$eval(sel, (e) => !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).catch(() => false);
async function waitFor(fn, secs) { const t0 = Date.now(); while (Date.now() - t0 < secs * 1000) { const v = await fn(); if (v) return v; await sleep(200); } return null; }
const closeModal = async (page) => { if (await page.$eval('#modal', (e) => !e.hidden)) { await page.click('#modal [data-close]').catch(() => {}); await sleep(250); } };

// always this code, not a build left over from before
execSync('npm run build', { cwd: ROOT, stdio: 'ignore' });
await startServer(3379, {});
const browser = await launch();
try {
    console.log('--- desktop, keyboard and mouse');
    const url = 'http://localhost:3379/';
    const page = await open(browser, url, { w: 1280, h: 720, uid: 'prod' + Date.now() });
    console.log('  load + join', page.loadSecs, 's');
    check(await page.evaluate(() => !window.__qa), 'no QA hooks in the build');
    check(await visible(page, '#hud') && await visible(page, '#menuGrid'), 'no start menu: straight in the world, the HUD up');
    await sleep(1200);
    // the first thing: a click is a punch
    const p0 = await num(page, '#powerVal');
    await page.mouse.click(640, 300);
    await sleep(260);
    check(await num(page, '#powerVal') === p0 + 1, 'a click on the world is a punch: +1 Power, at once');
    const q0 = await text(page, '#questLine');
    await page.mouse.move(640, 300); await page.mouse.down();
    const qd = await waitFor(async () => (await text(page, '#questLine')) !== q0, 12);
    check(!!qd, 'holding the button keeps punching, the quest moves on: ' + await text(page, '#questLine'));
    const lvOk = await waitFor(async () => /LEVEL [2-9]/.test(await text(page, '#lvTxt')), 15);
    await page.mouse.up();
    check(!!lvOk, 'and levels: ' + await text(page, '#lvTxt'));
    await shot(page, 'prod-punch');
    // TO BOSS: straight to the first boss's fight line
    await page.keyboard.press('KeyB');
    const atBoss = await waitFor(async () => (await visible(page, '#promptBtn')) && /Fight/.test(await text(page, '#promptTxt')), 8);
    check(!!atBoss, 'B: to the first boss, its prompt up: ' + await text(page, '#promptTxt'));
    await shot(page, 'prod-boss');
    // E: the fight. The countdown, then SPACE as fast as a finger goes
    await page.keyboard.press('KeyE');
    const inClash = await waitFor(() => page.$eval('body', (e) => e.classList.contains('inclash')), 5);
    check(!!inClash && await visible(page, '#clashHud'), 'E: a beam clash, its HUD up and the game\'s put away');
    const fire = await waitFor(async () => /TAP/.test(await page.$eval('#clashHud .big', (e) => e.textContent)), 8);
    check(!!fire, 'the count, then TAP!');
    let won = null;
    for (let i = 0; i < 300 && !won; i++) {
        await page.keyboard.press('Space');
        await sleep(90);
        if (i % 5 === 4) won = /YOU WIN/.test(await page.$eval('#clashHud .big', (e) => e.textContent));
    }
    await shot(page, 'prod-clash');
    check(!!won, 'SPACE tapped: the beam pushed through, YOU WIN!');
    const counted = await waitFor(async () => /BOSSES 1 \/ 15/.test(await text(page, '#stageTxt')), 6);
    const paid = await waitFor(async () => await num(page, '#winsVal') >= 15, 4);
    check(!!counted && !!paid, 'the boss counted (' + await text(page, '#stageTxt') + '), Wins x3 the first time: ' + await text(page, '#winsVal'));
    const back = await waitFor(async () => !(await page.$eval('body', (e) => e.classList.contains('inclash'))) && await visible(page, '#hud'), 6);
    check(!!back, 'and the game\'s HUD is back');
    // the daily reward offers itself a moment after a first Win Pad; claim it with its button
    await waitFor(() => page.$eval('#modal', (e) => !e.hidden), 5);
    if (await page.$eval('#modal', (e) => !e.hidden)) {
        await page.click('#modal [data-act="daily"]'); await sleep(500);
        check(/Next reward/.test(await page.$eval('#modal', (e) => e.textContent)), 'the daily reward pops up, and is claimed by its button');
        await closeModal(page);
    }
    // a code typed in: some Wins to spend
    await page.click('#bShop'); await sleep(200);
    await page.click('#modal [data-tab="codes"]'); await sleep(150);
    await page.type('#codeIn', 'beam'); await page.keyboard.press('Enter'); await sleep(500);
    check(/Code redeemed/.test(await page.$eval('#toasts', (e) => e.textContent)), 'a code typed into the shop');
    await closeModal(page);
    // the Belt Shop by its button
    await page.click('#bGloves'); await sleep(300);
    await page.click('#modal [data-act="glove"]');
    check(!!(await waitFor(async () => /SKY SASH/.test(await text(page, '#popT')), 6)), 'the Belt Shop: a belt bought: ' + await text(page, '#popT'));
    await closeModal(page);
    // an Egg
    await page.click('#bPals'); await sleep(300);
    await page.click('#modal [data-act="hatch"][data-n="1"]');
    const hatched = await waitFor(() => visible(page, '#hatch'), 3);
    await sleep(1200);
    await shot(page, 'prod-hatch');
    check(!!hatched, 'an Egg cracked by its button');
    await waitFor(async () => !(await visible(page, '#hatch')), 5);
    await closeModal(page);
    // the panels by their buttons
    for (const b of ['#bGloves', '#bPals', '#bWork', '#bRebirth', '#bQuests', '#bSpin', '#bDaily', '#bWorlds', '#bShop', '#bSettings']) {
        await page.click(b); await sleep(220);
        const open1 = await page.$eval('#modal', (e) => !e.hidden && !!e.querySelector('.panel'));
        if (!open1) check(false, b + ' opens');
        await page.click('#modal [data-close]'); await sleep(160);
    }
    check(true, 'every menu button opens its panel, its X closes it');
    await page.click('#bSpin'); await sleep(250);
    await page.click('#modal [data-act="spin"]'); await sleep(3900);
    check(/YOU WON/.test(await text(page, '#popT')), 'the wheel by its button');
    await closeModal(page);
    // TO TRAIN / TO BOSS by its button
    await page.click('#bGo'); await sleep(1000);
    const g1 = await text(page, '#goTitle');
    await page.click('#bGo'); await sleep(600);
    check(/TO (TRAIN|BOSS)/.test(g1) && !!(await waitFor(async () => (await text(page, '#goTitle')) !== g1, 4)), 'the GO button: ' + g1 + ', then ' + await text(page, '#goTitle'));
    // Auto Punch opens by itself
    const opened = await waitFor(async () => /Tap/.test(await text(page, '#autoTxt')), 80);
    check(!!opened, 'the free Auto Clicker opens by itself');
    await page.click('#bAuto'); await sleep(300);
    check(/ON/.test(await text(page, '#autoTxt')), 'AUTO CLICKER by its button');
    const pa = await num(page, '#powerVal');
    await sleep(1600);
    check(await num(page, '#powerVal') > pa, 'it punches for you');
    await page.click('#bAuto'); await sleep(200);
    // ASCEND by its button: the panel says what it takes
    await page.click('#bPlay'); await sleep(300);
    check(/Ascend/i.test(await page.$eval('#modal', (e) => (!e.hidden && e.textContent) || '')), 'ASCEND: its panel, by its button');
    await closeModal(page);
    check(page.errors.length === 0, 'no console errors: ' + JSON.stringify(page.errors.slice(0, 4)));
    await page.close();

    console.log('--- what the game tells Bloxity (an SDK stand-in)');
    const STUB = 'window.__log = []; window.Legion = { SDK: { init() { window.__log.push("init"); }, portal: { isEmbeddedInLegion() { return false; } }, game: { loadingStep() {}, updateRoom(r) { window.__log.push(r ? "room:yes" : "room:no"); }, loadingEnd() { window.__log.push("loadingEnd"); window.__startHidden = document.querySelector("#start").hidden; } }, on() {}, off() {} } };';
    const sdkPage = await open(browser, url, { w: 1280, h: 720, uid: 'prodsdk' + Date.now(), sdkStub: STUB });
    await sleep(800);
    const lg = await sdkPage.evaluate(() => window.__log);
    check(lg.filter((x) => x === 'loadingEnd').length === 1, 'loadingEnd() is called once: ' + lg.join(', '));
    check(lg.indexOf('room:yes') >= 0 && lg.indexOf('room:yes') < lg.indexOf('loadingEnd'), 'after it has joined a server, with no menu in between');
    check(await sdkPage.evaluate(() => window.__startHidden === true), 'with the loading screen already gone');
    check(sdkPage.errors.length === 0, 'no console errors: ' + JSON.stringify(sdkPage.errors.slice(0, 4)));
    await sdkPage.close();

    console.log('--- a phone in portrait, touch only');
    const ph = await open(browser, url, { w: 390, h: 844, dpr: 2, touch: true, uid: 'prodph' + Date.now() });
    console.log('  load + join', ph.loadSecs, 's');
    await sleep(1500);
    check(await visible(ph, '#stick') && await visible(ph, '#punchBtn'), 'the stick and PUNCH are there');
    const box = await ph.$eval('#stick', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const cdp = await ph.createCDPSession();
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const lb = await ph.$eval('#punchBtn', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const pw0 = await num(ph, '#powerVal');
    for (let i = 0; i < 4; i++) { await touch('touchStart', [{ x: lb.x, y: lb.y, id: 2 }]); await sleep(40); await touch('touchEnd', []); await sleep(120); }
    await sleep(200);
    check(await num(ph, '#powerVal') >= pw0 + 3, 'tapping PUNCH: ' + await text(ph, '#powerVal') + ' Power');
    await touch('touchStart', [{ x: lb.x, y: lb.y, id: 2 }]);
    const held0 = await num(ph, '#powerVal');
    await sleep(1200);
    await touch('touchEnd', []);
    check(await num(ph, '#powerVal') > held0 + 3, 'holding PUNCH keeps punching');
    await touch('touchStart', [{ x: box.x, y: box.y, id: 1 }]);
    await touch('touchMove', [{ x: box.x, y: box.y - 40, id: 1 }]);
    const c0 = await waitFor(async () => (await visible(ph, '#promptBtn')) && /Fight/.test(await text(ph, '#promptTxt')), 14);
    await touch('touchEnd', []);
    check(!!c0, 'the stick walks up to the first boss: ' + await text(ph, '#promptTxt'));
    // everything but the playing is behind MENU
    check(!(await visible(ph, '#bPals')) && !(await visible(ph, '#bShop')) && await visible(ph, '#bMore'), 'a clear screen: one MENU button');
    const m0 = await ph.$eval('#bMore', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await touch('touchStart', [{ x: m0.x, y: m0.y, id: 3 }]); await sleep(40); await touch('touchEnd', []); await sleep(250);
    const t0 = await ph.$eval('#bPals', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await touch('touchStart', [{ x: t0.x, y: t0.y, id: 3 }]); await sleep(40); await touch('touchEnd', []); await sleep(350);
    check(await ph.$eval('#modal', (e) => !e.hidden), 'a menu button by touch');
    await shot(ph, 'prod-phone');
    await sleep(500);
    await ph.click('#modal [data-close]').catch(() => {}); await sleep(300);
    if (await ph.$eval('#modal', (e) => !e.hidden)) { const xb = await ph.$eval('#modal [data-close]', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }); await touch('touchStart', [{ x: xb.x, y: xb.y, id: 4 }]); await sleep(40); await touch('touchEnd', []); await sleep(300); }
    // a thumb on the stick, the other on a button: a browser makes no click for a second finger
    const t1 = await ph.$eval('#bMore', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await touch('touchStart', [{ x: box.x, y: box.y, id: 1 }]); await sleep(120);
    await touch('touchStart', [{ x: box.x, y: box.y, id: 1 }, { x: t1.x, y: t1.y, id: 2 }]); await sleep(60);
    await touch('touchEnd', [{ x: box.x, y: box.y, id: 1 }]); await sleep(120);
    await touch('touchEnd', []); await sleep(400);
    check(await ph.evaluate(() => document.body.classList.contains('more')), 'a button pressed with a thumb still on the stick');
    check(ph.errors.length === 0, 'no console errors: ' + JSON.stringify(ph.errors.slice(0, 4)));
} catch (e) { console.error(e); fails++; } finally { await browser.close(); stopAll(); }
console.log(fails ? fails + ' FAILED' : 'all good');
process.exit(fails ? 1 : 0);
