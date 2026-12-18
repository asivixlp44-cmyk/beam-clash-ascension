// The bosses: blocky fighters built from a few numbers each (shared/config.js B_: skin, outfit, beam colour, hair, build, mask). One
// skinned mesh each, so one draw: every box of it rides one bone (hips, chest, head, eyelids, jaw, upper and lower arms and legs, a
// cape, a tail). A pose is a set of bone angles; they ease from one to the next. What they do all day is in bossact.js.
// They face +z, the way you come up the canyon.
import { T, V3, selfLit } from './engine.js';
import { Kit } from './geo.js';

const shade = (c, k) => new T.Color(c).multiplyScalar(k).getHex();
const mixC = (a, b, k) => new T.Color(a).lerp(new T.Color(b), k).getHex();
// Brighter than the world round them, so they stand out on a dark stage: their own colours given back, a rim of their beam's colour
// along their edges, and neon trims (Kit o.glow) that flare up with whatever they're doing (uAct 0..1). One program for them all.
function material(c3) {
    const m = new T.MeshLambertMaterial({ vertexColors: true }), U = { uRim: { value: new T.Color(c3) }, uAct: { value: 0 } };
    m.userData.U = U;
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uRim = U.uRim; sh.uniforms.uAct = U.uAct;
        sh.vertexShader = 'attribute float aGlow; varying float vGlow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
        sh.fragmentShader = 'uniform vec3 uRim; uniform float uAct; varying float vGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
            totalEmissiveRadiance += diffuseColor.rgb * (0.3 + vGlow * (0.75 + uAct * 1.3)) + uRim * rim * (0.3 + uAct * 0.8) * (1.0 - vGlow);`);
    };
    m.customProgramCacheKey = () => 'boss';
    return selfLit(m);
}
// a colour too dark to see against the night: lifted, with some of their beam in it
const lift = (c, c3) => { const k = new T.Color(c), v = Math.max(k.r, k.g, k.b); return v < 0.12 ? mixC(c, c3, 0.2 * (1 - v / 0.12) + 0.06) : c; };
const NEON = { glow: 1 }, neon = (o) => ({ ...o, glow: 1 });
// how big each build stands (a player is about 5.5 tall)
export const BUILD_SCALE = [1.45, 1.7, 2.25];
const BOOT = 0x26222a, BELT = 0x1e1c24, WHITE = 0xffffff, EYE = 0x14121a, GOLD = 0xffd23a, BONE = 0xf4ecd8;

// the hair, a hood, horns or a crown on a head whose top is at y (head width hw)
function hair(K, B, y, hw) {
    const h = hw / 2, c3 = B.c3, dark = 0x241c20, spikeC = mixC(c3, WHITE, 0.35);
    switch (B.hair) {
        case 0: // spiky, swept up and back, in a light shade of their beam
            K.box(0, y + 0.12, -0.05, hw + 0.12, 0.3, hw + 0.12, spikeC);
            for (const [x, z, rz, rx, s] of [[0, 0.1, 0, -0.25, 1.1], [-0.38, 0, 0.45, -0.1, 0.9], [0.38, 0, -0.45, -0.1, 0.9], [-0.2, -0.4, 0.2, 0.5, 1], [0.2, -0.4, -0.2, 0.5, 1], [0, -0.55, 0, 0.7, 0.95], [-0.55, -0.25, 0.8, 0.3, 0.7], [0.55, -0.25, -0.8, 0.3, 0.7]]) {
                K.box(x * hw, y + 0.45 * s, z * hw, 0.36 * hw, 0.95 * s, 0.36 * hw, spikeC, { rz, rx });
            }
            K.box(0, y - 0.25, h + 0.04, hw * 0.9, 0.22, 0.12, spikeC, { rx: 0.4 });
            break;
        case 1: // a mohawk
            for (let i = 0; i < 5; i++) K.box(0, y + 0.3 + Math.sin(i * 0.7) * 0.15, h - 0.12 - i * hw * 0.24, 0.24, 0.7 + (i === 1 || i === 2 ? 0.2 : 0), hw * 0.26, c3, { rx: -0.25 + i * 0.12 });
            break;
        case 2: // bald (a bit of shine)
            K.box(0.18 * hw, y + 0.02, 0.1, 0.3, 0.05, 0.3, mixC(B.c1, WHITE, 0.5));
            break;
        case 3: // long, down the back
            K.box(0, y + 0.1, -0.05, hw + 0.14, 0.32, hw + 0.14, dark);
            K.box(0, y - 0.9, -h - 0.1, hw + 0.1, 2.1, 0.28, dark);
            for (const sx of [-1, 1]) K.box(sx * (h + 0.06), y - 0.55, -0.1, 0.16, 1.2, hw * 0.8, dark);
            break;
        case 4: // a crest of three fins, swept back
            for (let i = 0; i < 3; i++) K.box((i - 1) * 0.34 * hw, y + 0.25, -0.15 - Math.abs(i - 1) * 0.1, 0.16, 0.5 + (i === 1 ? 0.35 : 0), hw * 0.95, B.c2, { rx: 0.35 });
            K.box(0, y + 0.05, 0, hw * 0.86, 0.14, hw * 0.86, shade(B.c2, 0.85));
            break;
        case 5: // a hood
            K.box(0, y - 0.5, -0.1, hw + 0.3, 1.35, hw + 0.25, shade(B.c2, 0.8));
            K.box(0, y + 0.12, 0, hw + 0.34, 0.3, hw + 0.3, shade(B.c2, 0.7));
            K.box(0, y - 1.25, -0.25, hw + 0.7, 0.4, hw * 0.7, shade(B.c2, 0.75));
            break;
        case 6: // horns
            for (const sx of [-1, 1]) {
                K.box(sx * (h + 0.05), y - 0.05, 0, 0.32, 0.5, 0.36, BONE, { rz: sx * -0.6 });
                K.box(sx * (h + 0.3), y + 0.35, -0.05, 0.26, 0.6, 0.28, BONE, { rz: sx * -0.25 });
                K.box(sx * (h + 0.38), y + 0.8, -0.1, 0.18, 0.4, 0.2, shade(BONE, 0.85), { rz: sx * 0.25 });
            }
            break;
        case 7: // a crown
            K.box(0, y + 0.18, 0, hw + 0.1, 0.36, hw + 0.1, GOLD, { glow: 0 });
            for (let i = 0; i < 4; i++) for (const sz of [-1, 1]) K.box((i - 1.5) * hw * 0.3, y + 0.5, sz * (h + 0.04), 0.16, 0.32, 0.08, GOLD);
            K.box(0, y + 0.2, h + 0.07, 0.22, 0.22, 0.06, B.c3, { glow: 1 });
            break;
    }
}
// the bones: where each joint sits (bind pose, before the build's scale), and which it hangs from
const HIP = 0, TOR = 1, HEAD = 2, LID = 3, JAW = 4, AA = 5, FA = 6, AB = 7, FB = 8, TA = 9, SA = 10, TB = 11, SB = 12, CAPE = 13, TAIL = 14, BONES = 15;
const PARENT = [-1, HIP, TOR, HEAD, HEAD, TOR, AA, TOR, AB, HIP, TA, HIP, TB, TOR, HIP];

function face(K, B, cy, z, hw, bone) {
    const visor = B.mask === 1, fangs = B.mask === 2, eyeC = fangs ? 0xff2a2a : EYE, skin = B.c1, dark = shade(skin, 0.72);
    bone(HEAD);
    // a nose, cheekbones, ears, a jaw
    K.box(0, cy - 0.02, z + 0.07, hw * 0.15, 0.26, 0.16, shade(skin, 0.94));
    K.box(0, cy - 0.13, z + 0.1, hw * 0.21, 0.1, 0.18, shade(skin, 0.88));
    for (const sx of [-1, 1]) {
        K.box(sx * (hw / 2 + 0.05), cy - 0.02, -0.05, 0.12, 0.34, 0.24, shade(skin, 0.9));
        K.box(sx * hw * 0.34, cy - 0.14, z + 0.01, hw * 0.2, 0.12, 0.05, shade(skin, 0.95));
    }
    K.box(0, cy - hw / 2 + 0.1, z - 0.03, hw * 0.62, 0.2, 0.16, shade(skin, 0.92));
    if (visor) {
        K.box(0, cy + 0.14, z + 0.09, hw * 1.02, 0.28, 0.14, B.c3, NEON);
        K.box(0, cy + 0.14, z + 0.03, hw * 1.08, 0.4, 0.1, shade(B.c2, 0.6));
    } else {
        for (const sx of [-1, 1]) {
            K.box(sx * hw * 0.23, cy + 0.12, z + 0.005, hw * 0.28, 0.25, 0.03, dark);
            K.box(sx * hw * 0.23, cy + 0.12, z + 0.02, hw * 0.22, 0.17, 0.04, WHITE);
            K.box(sx * hw * 0.2, cy + 0.115, z + 0.035, hw * 0.1, 0.16, 0.04, eyeC);
            K.box(sx * hw * 0.2 + 0.025, cy + 0.16, z + 0.05, 0.04, 0.045, 0.03, WHITE);
            K.box(sx * hw * 0.23, cy + 0.31, z + 0.06, hw * 0.3, 0.09, 0.1, B.hair === 2 ? dark : EYE, { rz: sx * 0.3 });
        }
        // the eyelids: drawn up to nothing but for a blink
        bone(LID);
        for (const sx of [-1, 1]) K.box(sx * hw * 0.23, cy + 0.12, z + 0.06, hw * 0.25, 0.22, 0.05, shade(skin, 0.86));
        bone(HEAD);
    }
    K.box(0, cy - 0.3, z + 0.03, hw * 0.34, 0.05, 0.05, shade(skin, 0.5));
    // the mouth, open: teeth along the top
    bone(JAW);
    K.box(0, cy - 0.4, z + 0.05, hw * 0.36, 0.24, 0.06, 0x3a0a10);
    K.box(0, cy - 0.31, z + 0.085, hw * 0.3, 0.06, 0.03, WHITE);
    bone(HEAD);
    if (fangs) for (const sx of [-1, 1]) K.box(sx * hw * 0.11, cy - 0.37, z + 0.07, 0.08, 0.18, 0.05, WHITE);
}

// how tall one stands (its plate goes over its head)
export const bossHeight = (B) => (5.4 + (B.hair === 0 || B.hair === 6 ? 0.8 : 0.3)) * (BUILD_SCALE[B.build] || 1.45);
const easeIO = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const bump = (u) => (u <= 0 || u >= 1 ? 0 : Math.sin(u * Math.PI));

// A boss's model. Returns { root, height, scale, B, pose(kind, t, k), look, snap, handsAt, dispose }.
// pose kinds, in a clash: 'charge', 'beam', 'win', 'down'; on its stage: see P below (k: how far into it, 0..1)
export function makeBoss(B) {
    B = { ...B, c1: lift(B.c1, B.c3), c2: lift(B.c2, B.c3) };
    const big = B.build === 2, bulky = B.build >= 1, tw = big ? 2.7 : bulky ? 2.45 : 2, td = big ? 1.4 : bulky ? 1.25 : 1, aw = big ? 1.12 : bulky ? 1.02 : 0.84, lw = bulky ? 1.06 : 0.9, hw = 1.25;
    const K = new Kit({ glow: true }), c1 = B.c1, c2 = B.c2, pants = shade(c2, 0.72), so = { soft: true };
    // (own: which bone each vertex rides; bone(b): what's built from here on rides b)
    const own = []; let now = HIP;
    const bone = (b) => { while (own.length < K.count) own.push(now); now = b; };
    const lx = tw * 0.27, ax = tw / 2 + aw * 0.5;
    // ----- legs: baggy trousers, shin wraps, boots with a sole and a toe -----
    for (const [sx, th, sh] of [[-1, TA, SA], [1, TB, SB]]) {
        const x = sx * lx;
        bone(th);
        K.box(x, 1.55, 0, lw, 1.1, lw * 1.02, pants, so);
        bone(sh);
        K.box(x, 1.08, 0.02, lw * 0.98, 0.5, lw * 0.98, shade(c2, 0.66), so);
        if (bulky) K.box(x, 1.12, lw * 0.5, lw * 0.7, 0.46, 0.2, shade(B.c3, 0.6), so);
        K.box(x, 0.66, 0, lw * 0.86, 0.56, lw * 0.86, BOOT);
        for (let i = 0; i < 2; i++) K.box(x, 0.56 + i * 0.22, 0, lw * 0.9, 0.08, lw * 0.9, B.c3, NEON);
        K.box(x, 0.27, 0.12, lw, 0.4, lw * 1.35, BOOT, so);
        K.box(x, 0.06, 0.14, lw * 1.06, 0.12, lw * 1.45, 0x0e0c12);
    }
    // ----- hips: the belt, its knot and two loose ends -----
    bone(HIP);
    K.box(0, 2.02, 0, tw * 0.9, 0.42, td * 0.96, pants, so);
    K.box(0, 2.28, 0, tw * 0.94, 0.26, td * 1.04, BELT);
    K.box(0, 2.28, 0, tw * 0.95, 0.06, td * 1.06, B.c3, NEON);
    K.box(tw * 0.16, 2.28, td * 0.54, 0.34, 0.32, 0.16, shade(BELT, 1.5));
    K.box(tw * 0.09, 1.9, td * 0.56, 0.2, 0.62, 0.07, BELT, { rz: 0.12 }); K.box(tw * 0.27, 1.95, td * 0.56, 0.2, 0.52, 0.07, BELT, { rz: -0.16 });
    // ----- the chest: narrow at the waist, wide at the shoulders; bare on the biggest, a gi top on the rest -----
    bone(TOR);
    const top = big ? c1 : c2, sk = shade(c1, 0.84);
    K.box(0, 2.7, 0, tw * 0.82, 0.7, td * 0.88, top, so);
    K.box(0, 3.45, 0, tw, 1.1, td, top, so);
    K.box(0, 3.92, -0.04, tw * 0.62, 0.3, td * 0.72, big ? sk : shade(c2, 0.85), so);
    if (big) {
        for (const sx of [-1, 1]) {
            K.box(sx * tw * 0.23, 3.52, td * 0.5, tw * 0.4, 0.62, 0.24, shade(c1, 1.04), so);
            for (let i = 0; i < 3; i++) K.box(sx * tw * 0.12, 3.02 - i * 0.26, td * 0.45, tw * 0.2, 0.21, 0.14, shade(c1, 0.96 - i * 0.04), so);
        }
        // a strap across it, a stud where it crosses
        K.box(0, 3.3, td * 0.64, 0.34, 1.75, 0.08, shade(c2, 0.7), { rz: 0.7 }); K.box(0, 3.3, -td * 0.53, 0.34, 1.75, 0.08, shade(c2, 0.7), { rz: -0.7 });
        K.box(0.05, 3.3, td * 0.7, 0.4, 0.4, 0.1, B.c3, neon({ rz: 0.78 }));
    } else {
        // the V of the collar over bare skin, a badge in the colour of their beam
        K.box(0, 3.55, td / 2 + 0.01, tw * 0.3, 0.86, 0.05, c1);
        for (const sx of [-1, 1]) K.box(sx * tw * 0.14, 3.42, td / 2 + 0.04, 0.16, 1.22, 0.08, shade(c2, 0.66), { rz: sx * 0.3 });
        K.box(-tw * 0.32, 3.55, td / 2 + 0.03, 0.34, 0.34, 0.06, B.c3, neon({ rz: 0.78 }));
        K.box(0, 3.3, -td / 2 - 0.02, 0.8, 0.8, 0.05, B.c3, neon({ rz: 0.78 }));
    }
    if (bulky) for (const sx of [-1, 1]) { K.box(sx * (tw / 2 + 0.28), 4.06, 0, aw * 1.1, 0.34, td, shade(c2, 0.55), so); K.box(sx * (tw / 2 + 0.36), 4.27, 0, aw * 0.5, 0.22, td * 0.5, B.c3, NEON); }
    K.box(0, 4.1, 0, 0.66, 0.3, 0.64, sk, so);
    // ----- the head -----
    bone(HEAD);
    K.box(0, 4.8, 0, hw, hw, hw, c1, so);
    face(K, B, 4.8, hw / 2, hw, bone);
    hair(K, B, 4.8 + hw / 2, hw);
    // ----- arms: the shoulder and a sleeve, the biceps; a wrapped forearm, a fist with its fingers and thumb -----
    for (const [sx, up, fo] of [[-1, AA, FA], [1, AB, FB]]) {
        const x = sx * ax;
        bone(up);
        K.box(x, 3.66, 0, aw * 1.1, 0.62, aw * 1.1, big ? shade(c1, 1.02) : c2, so);
        if (!big) K.box(x, 3.34, 0, aw * 1.14, 0.1, aw * 1.14, shade(c2, 0.62));
        K.box(x, 3.08, 0.03, aw * 0.96, 0.78, aw, c1, so);
        bone(fo);
        K.box(x, 2.5, 0, aw * 0.88, 0.8, aw * 0.88, c1, so);
        for (let i = 0; i < 3; i++) K.box(x, 2.2 + i * 0.17, 0, aw * 0.94, 0.12, aw * 0.94, i === 1 ? B.c3 : 0xe8e2d4, i === 1 ? NEON : undefined);
        K.box(x, 1.88, 0.02, aw * 0.82, 0.42, aw * 0.9, c1, so);
        for (let i = 0; i < 4; i++) K.box(x + (i - 1.5) * aw * 0.205, 1.74, aw * 0.4, aw * 0.18, 0.26, 0.2, shade(c1, 0.93));
        K.box(x - sx * aw * 0.42, 1.9, aw * 0.28, 0.18, 0.24, 0.32, shade(c1, 0.88));
    }
    // ----- a cape for the crowned and the great masked ones; a tail for the beasts -----
    const cape = B.hair === 7 || (B.mask === 1 && bulky), beast = /Ape|Hound|Fang|Raider|Ox|Imp/.test(B.name);
    if (cape) { bone(CAPE); K.box(0, 2.45, -td / 2 - 0.16, tw * 1.02, 3.0, 0.1, shade(B.c3, 0.5)); K.box(0, 1.05, -td / 2 - 0.16, tw * 1.06, 0.24, 0.14, GOLD); bone(TOR); K.box(0, 3.95, -td / 2 - 0.1, tw * 1.04, 0.2, 0.2, GOLD); }
    if (beast) { bone(TAIL); for (let i = 0; i < 5; i++) K.box(0, 1.95 - i * 0.18 + i * i * 0.07, -td / 2 - 0.2 - i * 0.36, 0.34 - i * 0.04, 0.34 - i * 0.04, 0.42, i === 4 ? B.c3 : shade(c1, 0.8), { rx: 0.3 - i * 0.2 }); }
    bone(HIP);
    const geo = K.geometry(), n = K.count, si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
    geo.deleteAttribute('uv');
    for (let i = 0; i < n; i++) { si[i * 4] = own[i]; sw[i * 4] = 255; }
    geo.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new T.BufferAttribute(sw, 4, true));

    const J = [[0, 2, 0], [0, 2.35, 0], [0, 4.2, 0], [0, 5.04, 0], [0, 4.52, 0], [-ax, 3.75, 0], [-ax, 2.85, 0], [ax, 3.75, 0], [ax, 2.85, 0], [-lx, 2, 0], [-lx, 1.12, 0], [lx, 2, 0], [lx, 1.12, 0], [0, 3.95, -td / 2 - 0.12], [0, 1.95, -td / 2]];
    const bones = J.map(() => new T.Bone());
    for (let i = 0; i < BONES; i++) { const p = PARENT[i], o = p < 0 ? [0, 0, 0] : J[p]; bones[i].position.set(J[i][0] - o[0], J[i][1] - o[1], J[i][2] - o[2]); if (p >= 0) bones[p].add(bones[i]); }
    const s = BUILD_SCALE[B.build] || 1.45, root = new T.Group(), inner = new T.Group();
    inner.scale.setScalar(s); root.add(inner);
    const mat = material(B.c3), body = new T.SkinnedMesh(geo, mat);
    body.castShadow = true;
    body.add(bones[HIP]); inner.add(body);
    root.updateMatrixWorld(true);
    const skel = new T.Skeleton(bones);
    body.bind(skel);
    // (a ball it never leaves, whatever it's doing: no need to work it out from the bones)
    body.boundingSphere = new T.Sphere(new V3(0, 3, 0), 6.5);

    // ----- poses: g is where the bones should be; c, where they are, goes after it -----
    const N = BONES * 3, g = new Float32Array(N + 5), c = new Float32Array(N + 5); // (then the hips' shift x y z, the lids, the jaw)
    const X = N, Y = N + 1, Z = N + 2, EYES = N + 3, MOUTH = N + 4;
    const r = (b, x, y, z) => { b *= 3; g[b] = x; g[b + 1] = y; g[b + 2] = z; };
    // feet: knees bent by a (both), one foot forward by f, apart by w
    const legs = (a, f, w) => { r(TA, -a - f, 0, -w); r(SA, a * 2 + f * 0.6, 0, w * 0.6); r(TB, -a + f, 0, w); r(SB, a * 2 + Math.abs(f) * 0.6, 0, -w * 0.6); g[Y] = -2 * (1 - Math.cos(a)) - Math.abs(f) * 0.22 - w * 0.1; };
    const fists = () => { r(AA, -0.75, 0.1, 0.1); r(FA, -2.0, 0, 0.35); r(AB, -0.55, -0.1, -0.1); r(FB, -2.15, 0, -0.35); };
    const P = {
        // arms folded low, breathing
        idle(t) { const w = Math.sin(t * 1.8); legs(0.06, 0.05, 0.12); r(TOR, 0.03 + w * 0.025, 0, 0); r(AA, -0.5 + w * 0.03, 0, 0.1); r(FA, -1.5, 0, 0.95); r(AB, -0.6 + w * 0.03, 0, -0.1); r(FB, -1.35, 0, -0.95); r(HEAD, -w * 0.03, Math.sin(t * 0.7) * 0.25, 0); },
        // a fighting stance, on the balls of the feet
        guard(t) { const b = Math.abs(Math.sin(t * 4.2)); legs(0.28 - b * 0.1, 0.34, 0.16); g[Y] += b * 0.06; r(HIP, 0, 0.45, 0); r(TOR, 0.16, -0.12, 0); r(HEAD, -0.1, -0.3, 0); fists(); g[AA * 3] += b * 0.1; g[AB * 3] -= b * 0.08; },
        // punches at the air, one hand then the other, from the hips
        jabs(t, k) {
            P.guard(t);
            const u = k * 6, i = Math.floor(u), e = Math.pow(bump(u - i), 0.6), L = i % 2 === 0, tw1 = L ? 0.7 * e : -0.95 * e;
            r(TOR, 0.2, tw1, 0); r(HEAD, -0.1, -0.3 - tw1 * 0.8, 0); g[Z] = e * 0.25;
            if (L) { r(AA, -0.75 - 0.85 * e, 0, 0.1); r(FA, -2.0 + 1.95 * e, 0, 0.35 * (1 - e)); } else { r(AB, -0.55 - 1.05 * e, 0, -0.1); r(FB, -2.15 + 2.1 * e, 0, -0.35 * (1 - e)); }
        },
        // a kick to the head, the body leaning away
        kick(t, k) { P.guard(t); const e = Math.pow(bump((k - 0.15) / 0.6), 0.7); r(HIP, -0.35 * e, 0.45 - 0.9 * e, 0); r(TOR, 0.1 - 0.3 * e, 0.4 * e, 0); r(TB, -0.06 - 1.75 * e, 0, 0.16 + 0.3 * e); r(SB, 0.5 - 0.45 * e, 0, 0); r(TA, -0.3 + 0.5 * e, 0, -0.12); r(SA, 0.4 - 0.25 * e, 0, 0); g[Y] = -0.1; r(AA, -0.9, 0, -0.5 * e); r(AB, 0.3 * e - 0.4, 0, 0.8 * e); },
        // sunk low, fists at the sides, everything shaking: power coming up out of the ground; then thrown open
        power(t, k) { const sh = Math.sin(t * 46) * 0.03 * Math.min(1, k * 2), o = easeIO((k - 0.72) / 0.1); legs(0.6 - 0.35 * o, 0, 0.34); r(TOR, 0.3 - 0.6 * o + sh, sh, 0); r(HEAD, -0.15 - 0.35 * o, 0, sh); r(AA, 0.25 - 0.2 * o, 0, -0.45 - 0.5 * o + sh); r(FA, -1.5 + 0.9 * o, 0, -0.2); r(AB, 0.25 - 0.2 * o, 0, 0.45 + 0.5 * o + sh); r(FB, -1.5 + 0.9 * o, 0, 0.2); g[MOUTH] = 0.35 + 0.65 * o; },
        // both arms up, biceps out, turning to show you
        flex(t, k) { const w = Math.sin(t * 7) * 0.08, a = Math.sin(k * Math.PI * 2); legs(0.12, 0, 0.26); r(TOR, -0.1, a * 0.35, 0); r(AA, 0, 0, -1.5 + w); r(FA, 0, 0, -1.75 - w); r(AB, 0, 0, 1.5 - w); r(FB, 0, 0, 1.75 + w); r(HEAD, 0, a * 0.6, 0); g[MOUTH] = 0.25; },
        // come on, then: a hand out, beckoning
        beckon(t) { P.guard(t); const w = Math.max(0, Math.sin(t * 8)); r(HIP, 0, 0.25, 0); r(TOR, 0.02, 0.1, 0); r(AA, -1.35, 0, 0); r(FA, -0.25 - w * 0.9, 0, 0); r(AB, 0.15, 0, 0.35); r(FB, -1.1, 0, -0.6); r(HEAD, 0.08, -0.2, 0.14); g[MOUTH] = 0.15; },
        // the neck rolled, the knuckles cracked
        loosen(t, k) { legs(0.1, 0.08, 0.16); const a = k * Math.PI * 4; r(HEAD, Math.cos(a) * 0.25 + 0.1, 0, Math.sin(a) * 0.4); r(AA, -0.95, 0, 0.35); r(FA, -1.25, 0, 0.75); r(AB, -0.95, 0, -0.35); r(FB, -1.25 + Math.sin(t * 9) * 0.06, 0, -0.75); r(TOR, 0.06, 0, Math.sin(a) * 0.06); },
        // sitting on the air, legs crossed, hands on the knees, eyes shut
        meditate(t, k) {
            const u = easeIO(k * 8) * (1 - easeIO((k - 0.92) * 12)), f = Math.sin(t * 1.7) * 0.12;
            legs(0.06, 0, 0.1);
            if (u > 0.02) { r(TA, -1.45 * u, 0, -0.75 * u); r(SA, 1.9 * u, 0, u); r(TB, -1.4 * u, 0, 0.75 * u); r(SB, 1.8 * u, 0, -u); g[Y] = u * (0.35 + f); }
            r(TOR, 0.02, 0, 0); r(HEAD, 0.14, 0, 0); r(AA, -0.55, 0, -0.35); r(FA, -0.8, 0, 0.15); r(AB, -0.55, 0, 0.35); r(FB, -0.8, 0, -0.15); g[EYES] = u;
        },
        // push-ups
        pushups(t, k) {
            const u = easeIO(k * 9) * (1 - easeIO((k - 0.9) * 10)), d = 0.5 - 0.5 * Math.cos(k * Math.PI * 14);
            legs(0.04, 0, 0.1 * u); r(HIP, (1.22 + d * 0.16) * u, 0, 0); r(TOR, 0.02, 0, 0); r(HEAD, -0.5 * u, 0, 0); g[Y] = (-0.95 - d * 0.42) * u; g[Z] = -1.2 * u;
            r(AA, (-1.3 + d * 0.75) * u, 0, (-0.2 - d * 0.5) * u); r(FA, -0.1 - d * 1.25 * u, 0, 0); r(AB, (-1.3 + d * 0.75) * u, 0, (0.2 + d * 0.5) * u); r(FB, -0.1 - d * 1.25 * u, 0, 0);
        },
        // power gathered between the hands, then thrown at the sky
        sphere(t, k) { const o = easeIO((k - 0.7) / 0.08) * (1 - easeIO((k - 0.88) * 9)), q = 1 - o, sh = Math.sin(t * 40) * 0.02; legs(0.4 - 0.3 * o, 0.1, 0.24); r(TOR, 0.15 - 0.3 * o, -0.35 * q, 0); r(HEAD, 0.1 - 0.5 * o, 0, 0); r(AA, -0.55 - 2 * o + sh, 0, 0.45 * q); r(FA, -1 + 0.9 * o, 0, 0.35 * q); r(AB, -0.35 - 2.2 * o - sh, 0, -0.2 * q); r(FB, -1.1 + o, 0, -0.5 * q); g[MOUTH] = o; },
        // both fists up, then down on the ground
        slam(t, k) { const u = easeIO(k / 0.4) * (1 - easeIO((k - 0.45) / 0.08)), d = easeIO((k - 0.45) / 0.08) * (1 - easeIO((k - 0.75) * 5)); legs(0.15 + 0.5 * d, 0.1, 0.26); g[Y] += u * 0.15; r(TOR, -0.35 * u + 0.75 * d, 0, 0); r(HEAD, -0.4 * d - 0.2 * u, 0, 0); r(AA, -2.9 * u - 0.8 * d, 0, 0.15); r(FA, -0.5 * u - 0.15, 0, 0); r(AB, -2.9 * u - 0.8 * d, 0, -0.15); r(FB, -0.5 * u - 0.15, 0, 0); g[MOUTH] = Math.max(u, d) * 0.8; },
        // the chest out, the arms flung wide, the head back
        roar(t, k) { const u = easeIO(k * 5) * (1 - easeIO((k - 0.82) * 6)), sh = Math.sin(t * 44) * 0.03 * u; legs(0.15 + 0.2 * u, 0, 0.14 + 0.2 * u); r(TOR, -0.28 * u, sh, 0); r(HEAD, -0.3 * u, sh, sh); r(AA, 0.1, 0, -0.2 - 0.75 * u); r(FA, -0.5 - 0.5 * u, 0, -0.3 * u); r(AB, 0.1, 0, 0.2 + 0.75 * u); r(FB, -0.5 - 0.5 * u, 0, 0.3 * u); g[MOUTH] = u; },
        // a walk, the arms swinging against the legs
        walk(t) { const a = t * 7, s1 = Math.sin(a), c1a = Math.cos(a); r(TA, -s1 * 0.55, 0, -0.04); r(SA, Math.max(0, c1a) * 0.8 + 0.08, 0, 0); r(TB, s1 * 0.55, 0, 0.04); r(SB, Math.max(0, -c1a) * 0.8 + 0.08, 0, 0); g[Y] = -0.06 - Math.abs(s1) * 0.16; r(TOR, 0.08, s1 * 0.14, 0); r(HEAD, -0.04, -s1 * 0.1, 0); r(AA, s1 * 0.5, 0, -0.12); r(FA, -0.55, 0, 0); r(AB, -s1 * 0.5, 0, 0.12); r(FB, -0.55, 0, 0); },
        // ----- in a beam clash -----
        // both hands cupped at the hip, sunk over them
        charge(t) { const sh = Math.sin(t * 38) * 0.018; legs(0.45, 0.2, 0.26); r(HIP, 0, -0.3, 0); r(TOR, 0.22 + sh, -0.45, 0); r(HEAD, -0.15, 0.65, 0); r(AA, -0.75, 0, 0.75); r(FA, -0.7 + sh, 0, 0.5); r(AB, 0.35, 0, 0.1); r(FB, -1.15 - sh, 0, -0.35); },
        // leaning into it; k: how hard you're pushing it back
        beam(t, k) { const tr = Math.sin(t * 43) * 0.02 * (1 + k * 3); legs(0.4, 0.42 - k * 0.15, 0.2); r(TOR, 0.28 - k * 0.5 + tr, 0, tr); r(HEAD, -0.2 + k * 0.1, 0, tr); r(AA, -1.75 + k * 0.45 + tr, 0, 0.3); r(FA, -0.06 - k * 0.45, 0, 0.1); r(AB, -1.75 + k * 0.45 - tr, 0, -0.3); r(FB, -0.06 - k * 0.45, 0, -0.1); g[Z] = -k * 0.5; g[MOUTH] = 0.3 + k * 0.6; },
        // a fist in the air, laughing
        win(t) { const w = Math.sin(t * 9); legs(0.12, 0, 0.26); r(TOR, -0.2 + w * 0.03, 0, 0); r(HEAD, -0.25 + w * 0.05, 0, 0); r(AA, -0.2, 0, -0.5); r(FA, -1.9, 0, 0.6); r(AB, -2.8, 0, 0.25 + w * 0.06); r(FB, -0.25, 0, 0); g[MOUTH] = 0.6 + w * 0.3; },
        // the knees go
        down() { legs(0.95, 0, 0.2); r(TOR, -0.35, 0.15, 0.1); r(HEAD, -0.4, 0, 0.15); r(AA, 0.2, 0, -0.9); r(FA, -0.4, 0, 0); r(AB, 0.2, 0, 0.9); r(FB, -0.4, 0, 0); g[MOUTH] = 0.8; },
    };
    // how quick the bones go after each pose (a blow snaps, a sit settles)
    const QUICK = { jabs: 26, kick: 18, slam: 20, roar: 14, beam: 22, power: 16, sphere: 16, down: 12, walk: 16, pushups: 12 };
    // how brightly it burns while it's at it
    const BURN = { power: 1, roar: 1, sphere: 0.9, beam: 1, charge: 0.8, slam: 0.9, meditate: 0.65, jabs: 0.5, kick: 0.6, win: 0.7, flex: 0.45, guard: 0.25, beckon: 0.25 };
    let last = 0, look = 0, cut = true, blinkAt = 1 + Math.random() * 3;
    const hv = new V3(), hw2 = new V3();
    return {
        root, body, height: bossHeight(B), scale: s, B,
        // where the head turns, over the pose (bossact.js: it watches you)
        look(a) { look = a; },
        pose(kind, t, k) {
            const dt = Math.min(0.1, Math.max(0, t - last)); last = t;
            g.fill(0);
            (P[kind] || P.idle)(t, k || 0);
            g[HEAD * 3 + 1] += look;
            if (t > blinkAt) { g[EYES] = 1; if (t > blinkAt + 0.13) blinkAt = t + 1.5 + Math.random() * 3.5; }
            // the cape and the tail: never still
            r(CAPE, 0.14 + Math.sin(t * 2.3) * 0.06 + (kind === 'power' || kind === 'beam' || kind === 'charge' ? 0.45 + Math.sin(t * 17) * 0.1 : 0), 0, Math.sin(t * 1.6) * 0.03);
            r(TAIL, 0.1 + Math.sin(t * 1.9) * 0.12, Math.sin(t * 2.6) * 0.5, 0);
            const e = cut ? 1 : 1 - Math.exp(-dt * (QUICK[kind] || 9)), e2 = cut ? 1 : 1 - Math.exp(-dt * 34);
            cut = false;
            const A = mat.userData.U.uAct, burn = (BURN[kind] || 0.08) * (0.82 + 0.18 * Math.sin(t * 11));
            A.value += (burn - A.value) * (1 - Math.exp(-dt * 7));
            for (let i = 0; i < EYES; i++) c[i] += (g[i] - c[i]) * e;
            c[EYES] += (g[EYES] - c[EYES]) * e2; c[MOUTH] += (g[MOUTH] - c[MOUTH]) * e2;
            for (let i = 0; i < BONES; i++) bones[i].rotation.set(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
            bones[HIP].position.set(c[X], 2 + c[Y], c[Z]);
            bones[LID].scale.y = Math.max(0.001, c[EYES]); bones[JAW].scale.y = Math.max(0.001, c[MOUTH]);
        },
        // straight into the next pose asked for, no easing (a cut to the clash)
        snap() { cut = true; },
        // one fist (side 0 or 1), in the world
        fistAt(side, out) { root.updateWorldMatrix(true, true); return out.set(0, -1.0, 0.1).applyMatrix4(bones[side ? FB : FA].matrixWorld); },
        // the point between the hands, where a fired beam starts (world space)
        handsAt(out) {
            root.updateWorldMatrix(true, true);
            hv.set(0, -1.0, 0.1).applyMatrix4(bones[FA].matrixWorld); hw2.set(0, -1.0, 0.1).applyMatrix4(bones[FB].matrixWorld);
            return out.copy(hv).add(hw2).multiplyScalar(0.5);
        },
        dispose() { geo.dispose(); mat.dispose(); skel.dispose(); if (root.parent) root.parent.remove(root); },
    };
}
