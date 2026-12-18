// The punches, synthesised sample by sample (no files) into short buffers once while the game loads: a glove into a heavy bag (a meaty
// thump with a slap of leather on top), the chips that fly off a wall, the great boom of a Mega Punch, a bag swinging into you, sneakers
// on a rubber mat, a protein shaker; and every wall's own crash: cardboard crumpling, straw rustling, wood cracking, brick and stone
// crumbling, metal clanging, glass shattering, crystal chiming, ice cracking, snow going poof, lava booming, neon zapping. A few
// variations of each. Playing one is a buffer source and a gain (and a pan for someone else's); nothing is built note by note while playing.
const SR = 44100;
const rnd = (a, b) => a + Math.random() * (b - a);
let seed = 12345;
const noiseV = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };

// ----- little DSP kit (in place on Float32Arrays) -----
const buf = (secs) => new Float32Array(Math.max(1, Math.round(secs * SR)));
function biquad(x, type, f, q) {
    const w = 2 * Math.PI * Math.min(f, SR * 0.45) / SR, cs = Math.cos(w), al = Math.sin(w) / (2 * (q || 0.707));
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; } else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
    a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i], y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
    return x;
}
// a band-pass whose centre moves (f(t) in Hz): what makes a whoosh or a crack
function sweepBP(x, fOf, q) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
        const w = 2 * Math.PI * Math.min(fOf(i / SR), SR * 0.45) / SR, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
        const v = x[i], y = (al * v - al * x2 + 2 * cs * y1 - (1 - al) * y2) / a0;
        x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
    }
    return x;
}
function addNoise(x, at, len, amp, env, filt) {
    const n = buf(len);
    for (let i = 0; i < n.length; i++) n[i] = noiseV();
    if (filt) for (const f of filt) biquad(n, f[0], f[1], f[2]);
    const i0 = Math.round(at * SR);
    for (let i = 0; i < n.length && i0 + i < x.length; i++) x[i0 + i] += n[i] * amp * env(i / SR, len);
}
// a sine whose frequency follows f(t), amplitude env(t)
function addTone(x, at, len, f, amp, env) {
    const i0 = Math.round(at * SR);
    let ph = 0;
    for (let i = 0; i < len * SR && i0 + i < x.length; i++) { const t = i / SR; ph += 2 * Math.PI * f(t) / SR; x[i0 + i] += Math.sin(ph) * amp * env(t, len); }
}
const dec = (k, a) => (t) => (a && t < a ? t / a : 1) * Math.exp(-(t - (a && t > a ? a : 0)) * k);
// a bell-shaped swell (a whoosh)
const swell = (t, len) => Math.sin(Math.min(1, t / len) * Math.PI);
// noise through a moving band-pass: a whoosh up (f0 < f1) or down
function addSweep(x, at, len, f0, f1, q, amp, env) {
    const n = buf(len);
    for (let i = 0; i < n.length; i++) n[i] = noiseV();
    sweepBP(n, (t) => f0 + (f1 - f0) * Math.pow(Math.min(1, t / len), 0.7), q);
    const i0 = Math.round(at * SR), e = env || swell;
    for (let i = 0; i < n.length && i0 + i < x.length; i++) x[i0 + i] += n[i] * amp * e(i / SR, len);
}
// a metal or a glass: sines at the given pitches (Hz) with their own amplitudes and decays, all struck at once
function addRing(x, at, parts, p) { for (const [f, a, k] of parts) addTone(x, at, Math.min(1.2, 5 / k), () => f * p, a, dec(k, 0.0008)); }
// a soft clip: the loudest hits get a little dirty and fat, the way a hit does
function clip(x, k) { for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k); return x; }
function norm(x, peak) {
    let m = 0;
    for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
    const k = m > 0 ? peak / m : 0;
    // a short fade at the end (no click)
    const f = Math.min(x.length, 220);
    for (let i = 0; i < x.length; i++) x[i] *= k * (i > x.length - f ? (x.length - i) / f : 1);
    return x;
}

const MAKE = {
    // an energy blast leaving your hands: a bright zap falling in pitch, a shimmer over it, a soft whump as it goes
    punch() {
        const x = buf(0.24), p = rnd(0.9, 1.12);
        addTone(x, 0, 0.16, (t) => (1500 - 1150 * Math.pow(Math.min(1, t / 0.14), 0.6)) * p, 0.5, dec(22, 0.002));
        addTone(x, 0, 0.12, (t) => (760 - 520 * Math.min(1, t / 0.12)) * p, 0.35, dec(26, 0.002));
        addSweep(x, 0, 0.14, 5200 * p, 1400, 1.4, 0.32);
        addTone(x, 0.01, 0.12, (t) => 95 * p * (1 - t * 2.5), 0.55, dec(30, 0.003));
        return norm(clip(x, 1.3), 0.4);
    },
    // a blast landing on a Training Crystal: a glassy ring, a low thump, a crackle of sparks
    thud() {
        const x = buf(0.42), p = rnd(0.92, 1.08);
        addTone(x, 0, 0.22, (t) => (130 - 70 * Math.min(1, t / 0.12)) * p, 0.9, dec(16, 0.002));
        addRing(x, 0, [[1320, 0.22, 9], [1980, 0.14, 12], [2970, 0.08, 16]], p);
        addNoise(x, 0, 0.03, 0.5, dec(120, 0.001), [['bp', 3200 * p, 1.2]]);
        for (let k = 0; k < 5; k++) addNoise(x, 0.03 + k * rnd(0.02, 0.04), 0.012, 0.14 * (1 - k * 0.15), dec(300), [['bp', rnd(4200, 7200), 2.2]]);
        return norm(clip(x, 1.3), 0.5);
    },
    // a Mega Blast: a whoosh coming in, then a huge boom, a crack, a shockwave falling away, bits raining down, a ring left in the air
    mega() {
        const x = buf(1), T = 0.1;
        addSweep(x, 0, 0.12, 400, 2600, 1.6, 0.5);
        addTone(x, T, 0.85, (t) => 38 + 95 * Math.exp(-t * 7), 1, dec(4, 0.004));
        addTone(x, T, 0.26, (t) => 210 - 120 * Math.min(1, t / 0.12), 0.8, dec(14, 0.002));
        addNoise(x, T, 0.05, 0.9, dec(70, 0.001), [['hp', 1400, 0.8]]);
        addNoise(x, T, 0.05, 0.7, dec(100, 0.001), [['bp', 2400, 1]]);
        addSweep(x, T, 0.6, 3400, 160, 0.9, 0.7, (t) => Math.exp(-t * 5));
        for (let k = 0; k < 8; k++) addNoise(x, T + 0.06 + k * rnd(0.02, 0.06), 0.012, 0.22, dec(260), [['bp', rnd(2500, 5500), 2]]);
        addTone(x, T, 0.6, () => 1760, 0.07, dec(7, 0.002)); addTone(x, T, 0.5, () => 2640, 0.04, dec(9, 0.002));
        return norm(clip(x, 1.5), 0.8);
    },
    // chips and dust flying off a wall under a punch
    chip() {
        const x = buf(0.1), p = rnd(0.85, 1.3);
        addNoise(x, 0, 0.012, 0.9, dec(260, 0.0005), [['bp', 3600 * p, 1.6]]);
        addNoise(x, rnd(0.012, 0.03), 0.016, 0.6, dec(220), [['bp', rnd(2200, 4200), 1.8]]);
        addTone(x, 0, 0.02, () => rnd(1500, 2200) * p, 0.3, dec(120, 0.0005));
        return norm(x, 0.26);
    },
    // a swinging bag into you: a heavy thump, a slap, and a cartoon wobble falling away
    bonk() {
        const x = buf(0.44);
        addTone(x, 0, 0.3, (t) => 130 - 70 * Math.min(1, t / 0.15), 1, dec(11, 0.002));
        addNoise(x, 0, 0.03, 0.7, dec(120, 0.001), [['bp', 1800, 1]]);
        addNoise(x, 0, 0.12, 0.5, dec(30), [['lp', 600, 0.8]]);
        addTone(x, 0.04, 0.36, (t) => (520 - 250 * (t / 0.36)) * (1 + 0.06 * Math.sin(t * 2 * Math.PI * 14)), 0.28, dec(9, 0.006));
        return norm(clip(x, 1.5), 0.68);
    },
    // a step, or a landing, on a rubber mat (now and then a sneaker squeaks)
    floor() {
        const x = buf(0.1), p = rnd(0.9, 1.15);
        addNoise(x, 0, 0.06, 0.55, dec(70, 0.002), [['lp', 800 * p, 0.8]]);
        addTone(x, 0, 0.06, (t) => 100 * p * (1 - t * 3), 0.55, dec(55, 0.002));
        addNoise(x, 0, 0.012, 0.3, dec(300, 0.0005), [['bp', 1800 * p, 1.2]]);
        if (Math.random() < 0.25) addTone(x, 0.01, 0.05, (t) => (2100 + 800 * (t / 0.05)) * p, 0.07, dec(40, 0.004));
        return norm(x, 0.3);
    },
    // a pick-up: a protein shaker rattling, a whoosh, a bright ping
    fizz() {
        const x = buf(0.5);
        for (let k = 0; k < 5; k++) addNoise(x, k * 0.045 + rnd(0, 0.008), 0.03, 0.5 - k * 0.04, dec(90), [['bp', rnd(3800, 6200), 1.8]]);
        addSweep(x, 0.04, 0.34, 500, 3200, 1.8, 0.4);
        for (let k = 0; k < 2; k++) addTone(x, 0.2 + k * 0.06, 0.25, () => 1318 * Math.pow(2, k * 7 / 12), 0.22, dec(14, 0.002));
        return norm(x, 0.5);
    },
    // a crisp crack and a thud: the sound for any wall without a voice of its own
    snap() {
        const x = buf(0.24), p = rnd(0.86, 1.1);
        addNoise(x, 0, 0.008, 1, dec(700), [['hp', 2200 * p, 0.8]]);
        addTone(x, 0.002, 0.12, (t) => 170 * p * (1 - t * 2.5), 0.9, dec(30, 0.001));
        addNoise(x, 0.01, 0.06, 0.34, dec(80), [['bp', 700 * p, 1.2]]);
        return norm(x, 0.64);
    },

    // ----- the walls, each as it breaks -----
    // cardboard: a soft thud, then a crumple of little crackles
    crumple() {
        const x = buf(0.5), p = rnd(0.9, 1.1);
        addTone(x, 0, 0.15, (t) => (120 - 60 * Math.min(1, t / 0.1)) * p, 0.5, dec(18, 0.003));
        addNoise(x, 0, 0.1, 0.5, dec(30), [['lp', 900, 0.8]]);
        for (let k = 0; k < 26; k++) { const at = Math.pow(Math.random(), 1.6) * 0.4 + 0.01; addNoise(x, at, rnd(0.004, 0.014), rnd(0.15, 0.5) * (1 - at * 1.4), dec(rnd(180, 420)), [['bp', rnd(1800, 5200), rnd(0.9, 2)]]); }
        return norm(x, 0.55);
    },
    // hay: a dull whump and a long dry rustle
    rustle() {
        const x = buf(0.55), p = rnd(0.9, 1.1);
        addTone(x, 0, 0.12, (t) => 100 * p * (1 - t * 2), 0.45, dec(24, 0.003));
        addNoise(x, 0, 0.5, 0.4, (t) => swell(t, 0.5) ** 0.6 * Math.exp(-t * 2), [['bp', 3800 * p, 0.7], ['hp', 1800, 0.7]]);
        for (let k = 0; k < 14; k++) { const at = rnd(0.02, 0.38); addNoise(x, at, rnd(0.006, 0.02), rnd(0.15, 0.4), dec(rnd(120, 300)), [['bp', rnd(3000, 7000), 1.6]]); }
        return norm(x, 0.5);
    },
    // wood: a sharp crack, a hollow knock, splinters
    wood() {
        const x = buf(0.42), p = rnd(0.9, 1.12);
        addNoise(x, 0, 0.012, 1, dec(500, 0.0005), [['bp', 1800 * p, 0.9]]);
        addTone(x, 0, 0.22, (t) => 210 * p * (1 - t * 0.6), 0.8, dec(16, 0.001));
        addTone(x, 0, 0.14, () => 470 * p, 0.35, dec(26, 0.001));
        addTone(x, 0, 0.1, () => 780 * p, 0.15, dec(40, 0.001));
        for (let k = 0; k < 5; k++) addNoise(x, 0.03 + k * rnd(0.02, 0.045), 0.02, 0.55 - k * 0.07, dec(140), [['bp', rnd(900, 2600), 3]]);
        addNoise(x, 0, 0.1, 0.4, dec(40), [['lp', 500, 0.8]]);
        return norm(x, 0.6);
    },
    // brick, cobble, block: a thud and the clack of chunks tumbling
    brick() {
        const x = buf(0.5), p = rnd(0.9, 1.1);
        addTone(x, 0, 0.25, (t) => (140 - 80 * Math.min(1, t / 0.12)) * p, 0.9, dec(12, 0.002));
        addNoise(x, 0, 0.025, 0.8, dec(160, 0.0008), [['bp', 2200 * p, 0.9]]);
        for (let k = 0; k < 9; k++) { const at = 0.02 + k * rnd(0.02, 0.04); addTone(x, at, 0.05, () => rnd(500, 1600) * p, 0.3, dec(rnd(50, 110), 0.0008)); addNoise(x, at, 0.03, 0.35, dec(120), [['bp', rnd(1200, 3200), 1.5]]); }
        addNoise(x, 0.03, 0.3, 0.25, dec(10), [['lp', 1800, 0.7]]);
        return norm(clip(x, 1.3), 0.6);
    },
    // stone and concrete: lower and heavier, a rumble, big slow chunks
    stone() {
        const x = buf(0.6), p = rnd(0.9, 1.1);
        addTone(x, 0, 0.5, (t) => (92 - 52 * Math.min(1, t / 0.2)) * p, 1, dec(7, 0.003));
        addNoise(x, 0, 0.03, 0.8, dec(130, 0.001), [['bp', 1500 * p, 0.9]]);
        addNoise(x, 0, 0.45, 0.45, dec(7), [['lp', 700, 0.8]]);
        for (let k = 0; k < 7; k++) { const at = 0.04 + k * rnd(0.03, 0.06); addTone(x, at, 0.07, () => rnd(260, 900) * p, 0.3, dec(rnd(40, 80), 0.001)); addNoise(x, at, 0.04, 0.3, dec(90), [['bp', rnd(800, 2200), 1.4]]); }
        return norm(clip(x, 1.4), 0.62);
    },
    // marble: a sharp crack and the ring of struck stone
    marble() {
        const x = buf(0.6), p = rnd(0.92, 1.08);
        addNoise(x, 0, 0.012, 1, dec(450, 0.0004), [['bp', 2600 * p, 1]]);
        addTone(x, 0, 0.2, (t) => (150 - 60 * Math.min(1, t / 0.1)) * p, 0.7, dec(16, 0.002));
        addRing(x, 0, [[1180, 0.28, 11], [1840, 0.2, 15], [2900, 0.12, 20], [4300, 0.06, 28]], p);
        for (let k = 0; k < 4; k++) addNoise(x, 0.03 + k * rnd(0.02, 0.05), 0.02, 0.35, dec(120), [['bp', rnd(1500, 3500), 2]]);
        return norm(x, 0.58);
    },
    // iron and titanium: a clang, an inharmonic ring
    clang() {
        const x = buf(0.6), p = rnd(0.92, 1.08);
        addNoise(x, 0, 0.006, 0.9, dec(800, 0.0003), [['hp', 2500, 0.8]]);
        addTone(x, 0, 0.12, (t) => (120 - 50 * Math.min(1, t / 0.08)) * p, 0.6, dec(26, 0.002));
        addRing(x, 0, [[520, 0.5, 9], [1435, 0.4, 12], [2810, 0.28, 17], [4640, 0.16, 24], [6900, 0.08, 34]], p);
        return norm(x, 0.58);
    },
    // a vault door or a server rack: very deep, a gong and the clunk of the bolts
    vault() {
        const x = buf(0.9), p = rnd(0.94, 1.06);
        addTone(x, 0, 0.5, (t) => (80 - 28 * Math.min(1, t / 0.25)) * p, 1, dec(6, 0.003));
        addRing(x, 0, [[142, 0.55, 3.2], [391, 0.4, 4.4], [768, 0.26, 6], [1262, 0.15, 8.5], [2100, 0.07, 14]], p);
        addNoise(x, 0, 0.012, 0.9, dec(600, 0.0003), [['hp', 1500, 0.8]]);
        addNoise(x, 0.07, 0.014, 0.6, dec(500, 0.0003), [['bp', 2200, 1.4]]);
        addNoise(x, 0.13, 0.014, 0.4, dec(500, 0.0003), [['bp', 1700, 1.4]]);
        return norm(clip(x, 1.3), 0.62);
    },
    // crystal: a crack, then a shower of bright shards and a chime ringing on
    crystal() {
        const x = buf(0.75), p = rnd(0.92, 1.08);
        addNoise(x, 0, 0.014, 0.9, dec(380), [['hp', 3000, 0.8]]);
        addTone(x, 0, 0.14, (t) => (180 - 80 * Math.min(1, t / 0.08)) * p, 0.4, dec(24, 0.002));
        for (let k = 0; k < 12; k++) addTone(x, k * rnd(0.01, 0.03), 0.3, () => rnd(2000, 7000) * p, 0.14, dec(rnd(8, 22), 0.001));
        addRing(x, 0.02, [[1318, 0.24, 6], [1661, 0.18, 7], [1975, 0.15, 8], [2637, 0.1, 10]], p);
        return norm(x, 0.55);
    },
    // glass: a crack and a rain of tinkles
    glass() {
        const x = buf(0.5), p = rnd(0.92, 1.1);
        addNoise(x, 0, 0.012, 1, dec(420), [['hp', 4000, 0.8]]);
        addNoise(x, 0.004, 0.08, 0.35, dec(60), [['hp', 5500, 0.7]]);
        for (let k = 0; k < 16; k++) addTone(x, Math.pow(Math.random(), 1.4) * 0.3, 0.15, () => rnd(2500, 9000) * p, 0.14, dec(rnd(18, 50), 0.0008));
        addTone(x, 0, 0.08, (t) => (220 - 100 * (t / 0.08)) * p, 0.3, dec(40, 0.002));
        return norm(x, 0.52);
    },
    // ice: a sharp crack running through it, a few tinkles, a low thunk
    ice() {
        const x = buf(0.5), p = rnd(0.92, 1.08);
        addSweep(x, 0, 0.12, 5200, 900, 3.2, 0.9, (t) => Math.exp(-t * 20));
        addNoise(x, 0, 0.008, 0.9, dec(600, 0.0003), [['hp', 2800, 0.8]]);
        addTone(x, 0, 0.18, (t) => (130 - 60 * Math.min(1, t / 0.09)) * p, 0.6, dec(18, 0.002));
        for (let k = 0; k < 6; k++) addTone(x, 0.03 + Math.pow(Math.random(), 1.3) * 0.26, 0.2, () => rnd(1800, 5200) * p, 0.1, dec(rnd(12, 30), 0.001));
        return norm(x, 0.55);
    },
    // snow: a soft poof
    snow() {
        const x = buf(0.4), p = rnd(0.92, 1.1);
        addTone(x, 0, 0.14, (t) => 90 * p * (1 - t * 2), 0.5, dec(22, 0.004));
        addNoise(x, 0, 0.32, 0.55, (t) => swell(t, 0.32) ** 0.5 * Math.exp(-t * 3), [['lp', 1500 * p, 0.7]]);
        addNoise(x, 0, 0.18, 0.12, dec(14), [['hp', 3500, 0.7]]);
        return norm(x, 0.5);
    },
    // lava: a boom, a long hiss, bubbles popping
    lava() {
        const x = buf(0.95), p = rnd(0.94, 1.06);
        addTone(x, 0, 0.7, (t) => (36 + 60 * Math.exp(-t * 8)) * p, 1, dec(5, 0.004));
        addNoise(x, 0, 0.03, 0.8, dec(120, 0.001), [['bp', 1200, 0.9]]);
        addNoise(x, 0, 0.8, 0.28, (t) => Math.exp(-t * 3.2) * (0.7 + 0.3 * Math.sin(t * 60)), [['hp', 3500, 0.6], ['lp', 9000, 0.6]]);
        for (let k = 0; k < 6; k++) { const at = 0.08 + k * rnd(0.05, 0.1), f0 = rnd(180, 420) * p; addTone(x, at, 0.07, (t) => f0 * (1 + 4 * t), 0.3, dec(40, 0.002)); }
        return norm(clip(x, 1.4), 0.66);
    },
    // neon: an electric zap, a buzz falling in pitch with crackles
    zap() {
        const x = buf(0.5), p = rnd(0.92, 1.1);
        let ph = 0;
        for (let i = 0; i < 0.34 * SR; i++) {
            const t = i / SR, f = (150 + 1900 * Math.exp(-t * 14)) * p;
            ph += f / SR;
            const saw = 2 * (ph - Math.floor(ph)) - 1, am = Math.sin(2 * Math.PI * 95 * t) > 0 ? 1 : 0.3;
            x[i] += saw * am * 0.4 * Math.exp(-t * 9);
        }
        addNoise(x, 0, 0.02, 0.9, dec(300, 0.0004), [['hp', 3000, 0.8]]);
        for (let k = 0; k < 10; k++) { const at = rnd(0.01, 0.3); addNoise(x, at, rnd(0.004, 0.012), rnd(0.25, 0.6) * (1 - at * 2), dec(300), [['bp', rnd(3000, 8000), 2]]); }
        addTone(x, 0, 0.12, (t) => 90 * (1 - t * 3), 0.4, dec(30, 0.002));
        return norm(clip(x, 1.4), 0.55);
    },
};
// the jump: a quick hop with a sneaker's squeak
function makeBoing() {
    const x = buf(0.2), p = rnd(0.92, 1.1);
    addTone(x, 0, 0.14, (t) => (200 + 380 * (1 - Math.exp(-t * 30))) * p, 0.5, dec(18, 0.004));
    addNoise(x, 0, 0.12, 0.25, (t) => swell(t, 0.12), [['bp', 1600, 1.2]]);
    addTone(x, 0.01, 0.07, (t) => (1700 + 1100 * t / 0.07) * p * (1 + 0.03 * Math.sin(t * 2 * Math.PI * 40)), 0.07, dec(30, 0.004));
    return norm(x, 0.5);
}
// the bell (played at higher pitches as the punches in a row climb, and as a crown lands): a ring-side ding
function makeTick() {
    const x = buf(0.36);
    addTone(x, 0, 0.36, () => 1318.5, 0.6, dec(12, 0.001));
    addTone(x, 0, 0.2, () => 3638, 0.2, dec(22, 0.001));
    addTone(x, 0, 0.12, () => 4877, 0.07, dec(38, 0.001));
    addNoise(x, 0, 0.004, 0.2, dec(900), [['hp', 3000, 0.8]]);
    return norm(x, 0.5);
}
// ----- the bank: made while loading (a few at a time, so the page stays responsive) -----
// how many variations of each (the loud, common ones get more; the rare big ones fewer)
const VARIANTS = { punch: 5, thud: 3, mega: 2, chip: 4, bonk: 2, floor: 4, fizz: 2, snap: 3, vault: 2, lava: 2 };
const bank = {};
// only: just these kinds (the ones the first seconds of play need, made while loading); the rest are made later, in
// idle moments, and a sound not made yet is simply not played
export async function buildAsmr(pause, only) {
    const out = (k, f, n) => { if (bank[k] || (only && !only.includes(k))) return false; const list = []; for (let i = 0; i < n; i++) list.push(f()); bank[k] = list; return true; };
    for (const kind of Object.keys(MAKE)) {
        if (out(kind, () => MAKE[kind](), VARIANTS[kind] || 3) && pause) await pause();
    }
    out('boing', makeBoing, 3);
    out('tick', makeTick, 1);
}
// the raw sounds as they are, and sounds made somewhere else (the worker) taken in
export const bankRaw = () => bank;
export function takeBank(b) { for (const k in b) if (!bank[k] && Array.isArray(b[k])) bank[k] = b[k]; }
// the AudioBuffers (made once the audio context exists)
const ready = {};
export function asmrBuffer(ctx, key) {
    let list = ready[key];
    if (!list) {
        const raw = bank[key];
        if (!raw) return null;
        list = ready[key] = raw.map((a) => { const b = ctx.createBuffer(1, a.length, SR); b.copyToChannel(a, 0); return b; });
    }
    return list[Math.floor(Math.random() * list.length)];
}
export const asmrKinds = () => Object.keys(MAKE);
// what a wall's made of (shared/config.js WORLDS walls' art), what it sounds like breaking; anything else gets the plain crack
export const WALL_SOUND = {
    card: 'crumple', hay: 'rustle', plank: 'wood', block: 'brick', brick: 'brick', cobble: 'brick', concrete: 'stone', stone: 'stone', marble: 'marble',
    metal: 'clang', vault: 'vault', crystal: 'crystal', ice: 'ice', snow: 'snow', lava: 'lava', neon: 'zap', glass: 'glass',
};
