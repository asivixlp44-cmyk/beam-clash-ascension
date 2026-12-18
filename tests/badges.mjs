// Draws the Game Ribbons' pictures (client/public/badges/<key>.png, 256x256, each reads well cut to a circle) in headless Chrome.
// The keys, names and rarities are the server's (server/src/badges.js). Run: node tests/badges.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { BADGES } from '../server/src/badges.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'client', 'public', 'badges');
const CHROME = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find((p) => fs.existsSync(p));
const ICON = { 'first-spark': '✨', 'first-clash': '⚡', 'stage-five': '🥋', reborn: '🔄', ascended: '🔮', 'million-power': '🔥', 'clash-master': '💥', 'lucky-hatch': '🥚', 'star-conqueror': '🌌', 'true-ascendant': '👑' };
// rarity: the ring and the glow behind
const RAR = { common: ['#c8d0dc', '#5a6478'], uncommon: ['#7dff6b', '#1e7a3a'], rare: ['#3ab4ff', '#14438a'], epic: ['#c45aff', '#4a1a8a'], legendary: ['#ffd23a', '#a8500a'] };

fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
const page = await browser.newPage();
await page.setContent('<canvas id="c" width="256" height="256"></canvas>');
for (const b of BADGES) {
    const [c1, c2] = RAR[b.rarity] || RAR.common;
    const broken = true;
    const url = await page.evaluate(({ icon, c1, c2, broken }) => {
        const cv = document.getElementById('c'), x = cv.getContext('2d'), S = 256, M = S / 2;
        x.clearRect(0, 0, S, S);
        // a disc in the rarity's colours
        x.beginPath(); x.arc(M, M, M - 4, 0, Math.PI * 2); x.fillStyle = c2; x.fill();
        x.beginPath(); x.arc(M, M - 10, M - 30, 0, Math.PI * 2); x.fillStyle = c1; x.globalAlpha = 0.55; x.fill(); x.globalAlpha = 1;
        // energy rays out from behind the picture
        x.save(); x.beginPath(); x.arc(M, M, M - 16, 0, Math.PI * 2); x.clip();
        x.fillStyle = 'rgba(255,255,255,0.22)';
        for (let i = 0; i < 12; i++) { const a0 = i / 12 * Math.PI * 2, a1 = a0 + 0.16; x.beginPath(); x.moveTo(M, M); x.arc(M, M, M, a0, a1); x.closePath(); x.fill(); }
        x.restore();
        void broken;
        // the ring
        x.beginPath(); x.arc(M, M, M - 9, 0, Math.PI * 2); x.lineWidth = 12; x.strokeStyle = '#ffffff'; x.stroke();
        x.beginPath(); x.arc(M, M, M - 9, 0, Math.PI * 2); x.lineWidth = 5; x.strokeStyle = c2; x.stroke();
        // the picture, with a soft shadow
        x.font = '128px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.globalAlpha = 0.35; x.fillStyle = '#000'; x.fillText(icon, M + 3, M + 15); x.globalAlpha = 1;
        x.fillText(icon, M, M + 8);
        return cv.toDataURL('image/png');
    }, { icon: ICON[b.key] || '⭐', c1, c2, broken });
    const buf = Buffer.from(url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, b.key + '.png'), buf);
    console.log(b.key, b.rarity, Math.round(buf.length / 1024) + ' KB');
}
await browser.close();
