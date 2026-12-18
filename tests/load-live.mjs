// How long the built game (client/dist) takes to load on a slow phone (CPU 4x, 4G), and what it downloads.
import { startServer, stopAll, launch, sleep } from './lib.mjs';
await startServer(3379, { QA: '1' }); const b = await launch();
try {
    for (const name of ['first visit', 'second visit']) {
        const page = await b.newPage(), c = await page.createCDPSession();
        await c.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await c.send('Network.enable');
        await c.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 12e6 / 8, uploadThroughput: 4e6 / 8 });
        const req = new Map(), list = []; c.on('Network.requestWillBeSent', (e) => req.set(e.requestId, e.request.url)); c.on('Network.loadingFinished', (e) => { const u = req.get(e.requestId) || ''; if (!u.startsWith('blob') && !u.startsWith('data')) list.push([u, e.encodedDataLength]); });
        await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        const t0 = Date.now(), steps = [];
        page.on('console', (m) => { const s = m.text(); if (/^\[(load|prewarm)\]/.test(s)) steps.push((Date.now() - t0) + ' ' + s); });
        await page.goto('http://localhost:3379/?qa=1&uid=ll' + t0, { waitUntil: 'domcontentloaded' });
        for (let i = 0; i < 150; i++) { if (await page.evaluate(() => { const l = document.querySelector('#loading'), r = document.querySelector('#loadBar'); const v = r && r.getBoundingClientRect(); return !!l && (!v || v.width === 0 || getComputedStyle(r.parentElement).visibility === 'hidden'); })) break; await sleep(200); }
        console.log('== ' + name + ': ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s, ' + (list.reduce((a, v) => a + v[1], 0) / 1024).toFixed(0) + ' KB in ' + list.length + ' files');
        for (const s of steps) console.log('   ' + s);
        for (const [u, n] of list.sort((a, b) => b[1] - a[1]).slice(0, 6)) console.log('   ' + (n / 1024).toFixed(0) + ' KB ' + u.slice(0, 90));
        await page.screenshot({ path: process.env.TEMP + '/tt-shots/loaded.png' }); await page.close();
    }
} catch (e) { console.error(e); } finally { await b.close(); stopAll(); } process.exit(0);
