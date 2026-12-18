// A world on screen (shared/world.js has where everything stands): the valley (the plaza), a floor of big sand tiles walled in by
// terraced brick cliffs; the Training Dummies in a row on their terrace down the west side, the Belts on their red pads down the east,
// the leaderboards and the Eggs behind the spawn, the Worlds portal and the Ascend gate; a great white frame over the way north, and
// through it the Stages: a way between terraces with a white frame, its energy gate and a boss on a red mat every so often (gates.js).
// Static things are merged per stretch and batched (a stretch off screen isn't drawn); Eggs are instanced.
import { T, V3, scene, studVCMaterial, fitFont, texFrom, prompts, selfLit, idleMoment } from './engine.js';
import { Kit, glowVCMaterial, batchKits, rng, merge } from './geo.js';
import { blob, buildBlobs, releaseBlobs } from './blobs.js';
import { setRacks } from './gloves.js';
import { Signs, big, GOLD, LIME, WHITE, RED, AQUA, PINK } from './signs.js';
import { CU } from './clock.js';
import { Gates } from './gates.js';
import { buildTechno } from './techno.js';
import { W, worldsPortal, ascendGate, boards, wallZ, bossAt, postSpot, POST_R, postScale, bagStand, BAG_Y, BAG_R, DUMMY_H, jbSpot, JB_R, hubFor, northEnd, endPortal, beltSpot, BELT_N, BELT_R } from '../../shared/world.js';
import { WORLDS, WALLS_N, POSTS, EGGS, GLOVES, beltMult, fmt } from '../../shared/config.js';
const BAG_H = 6, BAG_TOP = BAG_Y + 3;

const shade = (c, k) => new T.Color(c).multiplyScalar(k).getHex();
const mixC = (a, b, k) => new T.Color(a).lerp(new T.Color(b), k).getHex();
function floorQuad(kit, x0, x1, z0, z1, y, c, o) { kit.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c, { uv: [x0 / 8, z1 / 8, x1 / 8, z0 / 8], ...o }); }
// a flat ring on the ground
function ringQuads(kit, cx, cz, r0, r1, y, c, n, o) {
    for (let i = 0; i < n; i++) {
        const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832, p = (a, r) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
        kit.faceTo(p(a0, r0), p(a1, r0), p(a1, r1), p(a0, r1), [0, 1, 0], c, o);
    }
}
// boxes in a prop's own frame: it stands at (x, z) turned ry
function loc(kit, x, z, ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    return (lx, y, lz, sx, sy, sz, col, o) => kit.box(x + c * lx + s * lz, y, z - s * lx + c * lz, sx, sy, sz, col, o ? { ...o, ry } : { ry });
}

// what each world's yard is built of: ironwork, wood, fence, stone (light, mid, dark), the running track, the paint on it, banners, lamps
export const PAL = {
    park: { wallA: 0x26324f, wallB: 0x3a4a72, strip: 0xa8d8ff, metal: 0x4a5262, wood: 0xb8824a, wood2: 0x7a4a26, fence: 0xf4ecdc, stone: [0xcfc6aa, 0xb0a688, 0x7e7660], track: 0xa8b0c4, line: 0xffffff, court: 0xffffff, bannerA: 0xe8343a, bannerB: 0xffd23a, lamp: 0xfff0a0, belt: 0xffc21e, eye: 0xffc21e, neon: false },
    frost: { wallA: 0x4a6a96, wallB: 0x6a8cbc, strip: 0xe8f8ff, metal: 0x5a6a84, wood: 0xa88a6a, wood2: 0x6a4a34, fence: 0xdce8f4, stone: [0xe4eef8, 0xb4c8e0, 0x7088a8], track: 0x4a8ad8, line: 0xffffff, court: 0x6aaaf0, bannerA: 0x3a9aff, bannerB: 0xffffff, lamp: 0xd8f4ff, belt: 0x3ab4ff, eye: 0x7ae8ff, neon: false },
    volcano: { wallA: 0x2e2422, wallB: 0x4a3834, strip: 0xff7a2a, metal: 0x3a3030, wood: 0x5a3a2a, wood2: 0x2a1a14, fence: 0x3a3030, stone: [0x7a5a4e, 0x54403a, 0x2c201e], track: 0x7a3426, line: 0xffd23a, court: 0xe8b878, bannerA: 0xff5a1a, bannerB: 0xffd21e, lamp: 0xffa040, belt: 0xff8a1a, eye: 0xff5a1a, neon: false },
    neon: { wallA: 0x1a1836, wallB: 0x2c2a58, strip: 0x3af0ff, metal: 0x2e2c4a, wood: 0x4a4478, wood2: 0x2a2850, fence: 0x2a2850, stone: [0x8a88c8, 0x5a58a0, 0x2e2c58], track: 0x28264e, line: 0x3af0ff, court: 0xff4ad8, bannerA: 0xff4ad8, bannerB: 0x3af0ff, lamp: 0x3af0ff, belt: 0xff4ad8, eye: 0x3af0ff, neon: true },
};
export const NEONS = [0x3af0ff, 0xff4ad8, 0xffd23a, 0x3aff8a];

// ----- what lies round the yard: a park lake, icy water, lava, a neon city floor seen from above. Unlit, its glints in the shader -----
export function seaMaterial(Wd, opts) {
    const m = new T.MeshBasicMaterial({ color: Wd.sea });
    const mode = Wd.id === 'frost' ? 1 : Wd.id === 'volcano' ? 2 : Wd.id === 'neon' ? 3 : 0, P = W.plaza, sh0 = opts.shore;
    m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, {
            uNow: CU.uNow, uLow: { value: opts.low ? 1 : 0 }, uSea2: { value: new T.Color(Wd.sea2) }, uMode: { value: mode },
            uC: { value: new T.Vector2(...(sh0 ? sh0[0] : [(P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2])) }, uH: { value: new T.Vector2(...(sh0 ? sh0[1] : [(P.x1 - P.x0) / 2 + 5, (P.z1 - P.z0) / 2 + 5])) },
            uC2: { value: new T.Vector2(...(sh0 ? sh0[0] : [0, (P.z0 + northEnd) / 2])) }, uH2: { value: new T.Vector2(...(sh0 ? sh0[1] : [W.halfW + 12, (P.z0 - northEnd) / 2 + 2])) },
        });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWxz;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWxz = (modelMatrix * vec4(position, 1.0)).xz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNow; uniform float uLow; uniform vec3 uSea2; uniform float uMode; uniform vec2 uC; uniform vec2 uH; uniform vec2 uC2; uniform vec2 uH2; varying vec2 vWxz;')
            .replace('#include <color_fragment>', `#include <color_fragment>
{
    vec2 p = vWxz; float t = uNow;
    float w = sin(p.x * 0.05 + t * 0.6) * sin(p.y * 0.043 - t * 0.45) + 0.5 * sin((p.x + p.y) * 0.11 + t * 0.9);
    vec2 d = abs(p - uC) - uH, d2 = abs(p - uC2) - uH2;
    float sd = min(length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0), length(max(d2, vec2(0.0))) + min(max(d2.x, d2.y), 0.0));
    if (uMode < 0.5) {
        // a park lake: calm, lighter toward the shore, sun glints, a foam line at the bank
        diffuseColor.rgb = mix(diffuseColor.rgb, uSea2, clamp(0.2 + w * 0.12 + smoothstep(90.0, 6.0, sd) * 0.55, 0.0, 1.0));
        if (uLow < 0.5) { float g = sin(p.x * 0.45 + t * 1.1 + sin(p.y * 0.3)) * sin(p.y * 0.62 - t * 0.9); diffuseColor.rgb += vec3(smoothstep(0.93, 1.0, g) * 0.28); }
        float foam = smoothstep(7.0 + sin(p.x * 0.09 + t) * 2.0 + sin(p.y * 0.11 - t * 0.7) * 2.0, 1.5, sd);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), foam * 0.8);
    } else if (uMode < 1.5) {
        // icy water: floes of pack ice with cracks of dark water, a white edge where it meets the shore
        vec2 q = abs(fract(p * 0.018 + 0.2 * sin(p.yx * 0.03)) - 0.5);
        float crack = smoothstep(0.47, 0.5, max(q.x, q.y));
        diffuseColor.rgb = mix(uSea2, diffuseColor.rgb, crack * 0.9 + 0.1 + w * 0.05);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), smoothstep(12.0, 2.0, sd) * 0.8);
    } else if (uMode < 2.5) {
        // lava: a dark crust, bright veins crawling between its plates, glowing hot at the shore
        float n = sin(p.x * 0.07 + sin(p.y * 0.05 + t * 0.2) * 2.5 + t * 0.15) * sin(p.y * 0.06 - t * 0.12);
        float v = 1.0 - smoothstep(0.0, 0.22, abs(n));
        vec3 crust = diffuseColor.rgb * 0.22;
        diffuseColor.rgb = mix(crust, mix(diffuseColor.rgb, uSea2, 0.55), clamp(v + smoothstep(30.0, 2.0, sd) * 0.7, 0.0, 1.0));
        if (uLow < 0.5) diffuseColor.rgb += uSea2 * 0.18 * smoothstep(0.55, 1.0, sin(p.x * 0.31 + t * 0.8) * sin(p.y * 0.27 - t * 0.6)) * v;
    } else {
        // a city floor from above: a glowing grid in teal and magenta, pulses of light running out from the yard
        vec2 g = p * 0.05, a = abs(fract(g) - 0.5), f = fwidth(g) * 1.2;
        float ln = 1.0 - smoothstep(0.0, 0.035 + f.x, 0.5 - max(a.x, a.y));
        vec2 b = abs(fract(g * 0.25) - 0.5), f2 = fwidth(g * 0.25) * 1.2;
        float big = 1.0 - smoothstep(0.0, 0.03 + f2.x, 0.5 - max(b.x, b.y));
        float pulse = 0.55 + 0.45 * sin(length(p - uC) * 0.05 - t * 1.6);
        vec3 col = diffuseColor.rgb * 0.8;
        col += uSea2 * ln * 0.55 * pulse + vec3(1.0, 0.3, 0.85) * big * 0.8;
        col = mix(col, vec3(1.0, 0.3, 0.85), smoothstep(60.0, 2.0, sd) * 0.45);
        diffuseColor.rgb = col;
    }
}`);
    };
    m.customProgramCacheKey = () => 'ppc-sea';
    return m;
}
// a portal's swirl
export function portalMesh(w, h, c1, c2) {
    const m = new T.ShaderMaterial({
        uniforms: { uNow: CU.uNow, uA: { value: new T.Color(c1) }, uB: { value: new T.Color(c2) } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uNow; uniform vec3 uA; uniform vec3 uB; varying vec2 vUv;
            void main() {
                vec2 p = (vUv - 0.5) * vec2(1.0, 1.25);
                float r = length(p), a = atan(p.y, p.x);
                float sw = sin(a * 4.0 + r * 14.0 - uNow * 3.5) * 0.5 + 0.5;
                vec3 c = mix(uA, uB, sw);
                c = mix(c, vec3(1.0), smoothstep(0.32, 0.0, r) * 0.7);
                gl_FragColor = vec4(c * 1.1, smoothstep(0.62, 0.5, r) * 0.92);
                #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, side: T.DoubleSide,
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), m);
    mesh.renderOrder = 3;
    return mesh;
}
function boardTexture(title) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 600;
    return { c, t: texFrom(c), title, key: '' };
}
// drawn at 768 x 900, stored at 2/3 of that; only when the rows changed
function drawBoard(B, rows) {
    const key = JSON.stringify(rows || []);
    if (key === B.key) return;
    B.key = key;
    const x = B.c.getContext('2d'), Wd = 768, H = 900;
    x.setTransform(B.c.width / Wd, 0, 0, B.c.height / H, 0, 0);
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffb43a'); g.addColorStop(1, '#ff7a1a');
    x.fillStyle = g; x.fillRect(0, 0, Wd, H);
    x.fillStyle = '#e8541a'; x.fillRect(0, 0, Wd, 136);
    for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,0.12)' : 'rgba(120,30,0,0.12)'; x.fillRect(16, 154 + i * 76, Wd - 32, 72); }
    x.fillStyle = '#ffd23a'; x.fillRect(0, 128, Wd, 10);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    fitFont(x, B.title, Wd - 40, 74, 400, '"Luckiest Guy", Fredoka, sans-serif', 0.2);
    x.lineWidth = 14; x.strokeStyle = '#06102a'; x.strokeText(B.title, Wd / 2, 70); x.fillStyle = '#ffe24a'; x.fillText(B.title, Wd / 2, 70);
    (rows || []).slice(0, 9).forEach((r, i) => {
        const y = 190 + i * 76;
        x.textAlign = 'left'; x.lineWidth = 8; x.strokeStyle = '#06102a';
        const name = '#' + (i + 1) + ' ' + r.n;
        fitFont(x, name, Wd - 300, 44, 700, 'Fredoka, sans-serif', 0);
        x.strokeText(name, 40, y); x.fillStyle = i < 3 ? ['#fff27a', '#ffffff', '#ffe0c0'][i] : '#ffffff'; x.fillText(name, 40, y);
        x.textAlign = 'right'; x.font = '700 44px Fredoka, sans-serif'; x.strokeText(fmt(r.v), Wd - 40, y); x.fillStyle = '#ffffff'; x.fillText(fmt(r.v), Wd - 40, y);
    });
    if (!rows || !rows.length) { x.textAlign = 'center'; x.font = '700 46px Fredoka, sans-serif'; x.lineWidth = 8; x.strokeStyle = '#06102a'; x.strokeText('Be the first!', Wd / 2, 220); x.fillStyle = '#ffffff'; x.fillText('Be the first!', Wd / 2, 220); }
    B.t.needsUpdate = true;
}

// ----- the Training Bags: every one in the world in one draw. A cylinder bag (rounded top and bottom, two bands, a stitched seam, a patch
// with a star on its front), a collar and a chain up to the gantry's arm. A punch sets it swinging as a damped pendulum about the top of its
// chain: the swing is worked out in the vertex shader from each bag's state (where it is and how fast it's going when the last punch
// landed, and when), so punches in a row add to it instead of starting it over. Locked bags go grey, chained, and wear a padlock -----
const BAG_MAX = 40, SW_OM = 4.1, SW_GAM = 1.8, SW_CAP = 0.22, SW_VCAP = 1.0; // (calm: a short, small swing that settles quickly)
function bagGeo(low) {
    const R = BAG_R, H = BAG_H, cr = R * 0.5, pts = [new T.Vector2(0.001, -H / 2)];
    const arc = (cx, cy, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(new T.Vector2(cx + Math.cos(a) * cr, cy + Math.sin(a) * cr)); } };
    arc(R - cr, -H / 2 + cr, -Math.PI / 2, 0, low ? 2 : 4);
    arc(R - cr, H / 2 - cr, 0, Math.PI / 2, low ? 2 : 4);
    pts.push(new T.Vector2(0.001, H / 2));
    const parts = [[new T.LatheGeometry(pts, low ? 14 : 24), 0], [new T.CylinderGeometry(R * 0.5, R * 0.6, 0.5, 10).translate(0, H / 2 + 0.2, 0), 1]];
    // the chain: eight links, a flat one and a turned one, along 0..1 (the shader sets how long it is)
    for (let j = 0; j < 8; j++) {
        const g = new T.BoxGeometry(j % 2 ? 0.52 : 0.16, 1, j % 2 ? 0.16 : 0.52), p = g.attributes.position, t0 = j / 8, t1 = (j + 0.86) / 8;
        for (let i = 0; i < p.count; i++) p.setY(i, t0 + (p.getY(i) + 0.5) * (t1 - t0));
        parts.push([g, 2]);
    }
    // the padlock, on its front (shown only while the bag is locked)
    parts.push([new T.BoxGeometry(0.9, 0.78, 0.4).translate(0, 0.1, R + 0.25), 3], [new T.BoxGeometry(0.13, 0.56, 0.13).translate(-0.25, 0.77, R + 0.25), 3], [new T.BoxGeometry(0.13, 0.56, 0.13).translate(0.25, 0.77, R + 0.25), 3], [new T.BoxGeometry(0.63, 0.13, 0.13).translate(0, 1.07, R + 0.25), 3]);
    const gs = parts.map(([g, k]) => { g.deleteAttribute('uv'); g.setAttribute('aK', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1)); return g; });
    const g = merge(gs);
    for (const q of gs) q.dispose();
    return g;
}
// the swing, shared by the bag and its shadow: aB = (height factor, pivot height, locked, time of the last punch), aS = (angle x, z, speed x, z) then
const BAG_SW = `
attribute float aK; attribute vec3 aC2; attribute vec4 aB; attribute vec4 aS; uniform float uNow;
void bagSwing(out mat3 R, out vec3 P) {
    float tau = max(uNow - aB.w, 0.0), e = exp(-${SW_GAM.toFixed(3)} * tau), cw = cos(${SW_OM.toFixed(3)} * tau), sw = sin(${SW_OM.toFixed(3)} * tau);
    vec2 a = e * (aS.xy * cw + (aS.zw + ${SW_GAM.toFixed(3)} * aS.xy) * (sw / ${SW_OM.toFixed(3)}));
    vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
    // (calm: no idle sway; a bag hangs still until it is punched)
    float ang = length(a);
    vec3 ax = ang > 1e-5 ? vec3(-a.y, 0.0, a.x) / ang : vec3(0.0, 1.0, 0.0);
    float c = cos(ang), s = sin(ang), o = 1.0 - c;
    R = mat3(o * ax.x * ax.x + c, o * ax.x * ax.y + ax.z * s, o * ax.z * ax.x - ax.y * s, o * ax.x * ax.y - ax.z * s, o * ax.y * ax.y + c, o * ax.y * ax.z + ax.x * s, o * ax.z * ax.x + ax.y * s, o * ax.y * ax.z - ax.x * s, o * ax.z * ax.z + c);
    P = vec3(0.0, aB.y, 0.0);
}
vec3 bagPlace(vec3 pos, mat3 R, vec3 P) {
    float k = aK, hf = aB.x, H2 = ${(BAG_H / 2).toFixed(3)};
    vec3 p = pos;
    if (k < 0.5) p.y *= hf;
    else if (k < 1.5) p.y += (hf - 1.0) * H2;
    else if (k < 2.5) p = vec3(p.x, mix(H2 * hf + 0.45, aB.y, p.y), p.z);
    else if (aB.z < 0.5) return vec3(0.0, -4000.0, 0.0);
    else p.y += (hf - 1.0) * H2 * 0.6;
    return P + R * (p - P);
}`;
export function bagMesh(list, low, parent) {
    const g = bagGeo(low), n = Math.min(BAG_MAX, list.length), aC2 = new Float32Array(n * 3);
    const aB = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage), aS = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage);
    g.setAttribute('aC2', new T.InstancedBufferAttribute(aC2, 3)); g.setAttribute('aB', aB); g.setAttribute('aS', aS);
    const m = new T.MeshLambertMaterial({ color: 0xffffff });
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uNow = CU.uNow;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
${BAG_SW}
varying vec3 vL2; varying vec3 vLp; varying float vK; varying float vLock;`)
            .replace('#include <beginnormal_vertex>', `vec3 objectNormal = vec3(normal);
mat3 bagR; vec3 bagP;
bagSwing(bagR, bagP);
objectNormal = bagR * objectNormal;`)
            .replace('#include <begin_vertex>', `vec3 transformed = bagPlace(position, bagR, bagP);
vL2 = aC2; vLp = position; vK = aK; vLock = aB.z;`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL2; varying vec3 vLp; varying float vK; varying float vLock;')
            .replace('#include <color_fragment>', `#include <color_fragment>
{
    vec3 c = diffuseColor.rgb, band = vL2;
    float v = vLp.y / ${(BAG_H / 2).toFixed(3)}, ang = atan(vLp.x, vLp.z);
    if (vK < 0.5) {
        c *= mix(0.76, 1.06, smoothstep(-1.0, 1.0, v));
        float bd = max(step(abs(v - 0.62), 0.1), step(abs(v + 0.62), 0.1));
        c = mix(c, band, bd);
        // stitching along the bands' edges and up the two seams
        float st = (step(abs(abs(v) - 0.52), 0.014) + step(abs(abs(v) - 0.72), 0.014)) * step(0.5, fract(ang * 14.0));
        float sm = step(abs(abs(ang) - 2.1), 0.032) * step(abs(v), 0.9) * step(0.45, fract(v * 9.0));
        c = mix(c, c * 0.32, clamp(st + sm, 0.0, 1.0));
        // the patch on its front, a star in it
        vec2 pq = vec2(ang / 0.36, v / 0.3);
        float rr = max(abs(pq.x), abs(pq.y)), rs = length(pq), aa = atan(pq.y, pq.x);
        if (rr < 1.0) {
            vec3 pc = band;
            float star = step(rs, 0.2 + 0.36 * pow(0.5 + 0.5 * cos(5.0 * (aa - 1.5708)), 2.0));
            pc = mix(pc, diffuseColor.rgb * 0.8, star);
            c = mix(pc, c * 0.3, step(0.86, rr));
        }
        // locked: grey, and chains wound round it
        float g = dot(c, vec3(0.3, 0.59, 0.11));
        c = mix(c, vec3(g * 0.7) * vec3(0.9, 0.93, 1.0), vLock * 0.85);
        float h1 = fract(ang / 6.2832 * 2.0 + v * 0.62), h2 = fract(ang / 6.2832 * 2.0 - v * 0.62);
        float chn = max(step(abs(h1 - 0.5), 0.05), step(abs(h2 - 0.5), 0.05)) * vLock;
        c = mix(c, mix(vec3(0.26, 0.28, 0.34), vec3(0.64, 0.67, 0.74), step(0.5, fract(v * 16.0 + ang * 3.0))), chn);
    } else if (vK < 1.5) c = vec3(0.6, 0.64, 0.72) * (0.8 + 0.2 * step(0.5, fract(vLp.y * 8.0)));
    else if (vK < 2.5) c = vec3(0.56, 0.6, 0.68) * mix(0.8, 1.1, step(0.5, fract(vLp.x * 40.0)));
    else c = vec3(1.0, 0.78, 0.2);
    diffuseColor.rgb = c;
    if (length(vViewPosition) < 10.0) { float dk = 1.0 - smoothstep(5.0, 10.0, length(vViewPosition)); if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < dk * 2.0) discard; }
}`);
    };
    m.customProgramCacheKey = () => 'ppc-bag';
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    depth.onBeforeCompile = (sh) => {
        sh.uniforms.uNow = CU.uNow;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
${BAG_SW}`).replace('#include <begin_vertex>', 'mat3 bagR; vec3 bagP; bagSwing(bagR, bagP); vec3 transformed = bagPlace(position, bagR, bagP);');
    };
    depth.customProgramCacheKey = () => 'ppc-bagdepth';
    const mesh = new T.InstancedMesh(g, selfLit(m), n), o = new T.Object3D(), c = new T.Color(), st = [];
    list.slice(0, n).forEach((L, i) => {
        const k = L.k || 1;
        o.position.set(L.x, BAG_Y, L.z); o.rotation.set(0, 0, 0); o.scale.set(k, k, k); o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        mesh.setColorAt(i, c.set(L.c)); c.set(L.c2); aC2[i * 3] = c.r; aC2[i * 3 + 1] = c.g; aC2[i * 3 + 2] = c.b;
        // (a bag's height grows by half as much as its width: the biggest still clears the floor)
        aB.setXYZW(i, (1 + (k - 1) * 0.5) / k, (BAG_TOP - BAG_Y) / k, 0, -1e5);
        st.push({ px: 0, pz: 0, vx: 0, vz: 0, t: -1e5, last: -1e5 });
    });
    mesh.frustumCulled = false; mesh.castShadow = !low; mesh.receiveShadow = false;
    if (!low) mesh.customDepthMaterial = depth;
    parent.add(mesh);
    mesh.depthMat = depth;
    // a punch: (dx, dz) is the way it travels, from the puncher to the bag: the bag swings that way and back. Without a direction, a small wobble
    mesh.hit = (i, now, dx, dz) => {
        const s = st[i];
        if (!s) return;
        const tau = Math.max(0, now - s.t), e = Math.exp(-SW_GAM * tau), cw = Math.cos(SW_OM * tau), sw = Math.sin(SW_OM * tau);
        const ax = s.px, bx = (s.vx + SW_GAM * s.px) / SW_OM, az = s.pz, bz = (s.vz + SW_GAM * s.pz) / SW_OM;
        let px = e * (ax * cw + bx * sw), pz = e * (az * cw + bz * sw);
        let vx = e * ((bx * SW_OM - SW_GAM * ax) * cw - (ax * SW_OM + SW_GAM * bx) * sw), vz = e * ((bz * SW_OM - SW_GAM * az) * cw - (az * SW_OM + SW_GAM * bz) * sw);
        let J;
        if (dx === undefined || dz === undefined) { const a = i * 2.4 + now * 5; dx = Math.cos(a); dz = Math.sin(a); J = 0.12; } else {
            const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
            // the first punch after a rest swings it; a run of fast ones keeps it going without sending it round the frame
            J = 0.14 + 0.2 * Math.min(1, (now - s.last) / 0.45);
        }
        vx += dx * J; vz += dz * J;
        const pl = Math.hypot(px, pz), vl = Math.hypot(vx, vz);
        if (pl > SW_CAP) { px *= SW_CAP / pl; pz *= SW_CAP / pl; }
        if (vl > SW_VCAP) { vx *= SW_VCAP / vl; vz *= SW_VCAP / vl; }
        s.px = px; s.pz = pz; s.vx = vx; s.vz = vz; s.t = now; s.last = now;
        aS.setXYZW(i, px, pz, vx, vz); aS.addUpdateRange(i * 4, 4); aS.needsUpdate = true;
        aB.setW(i, now); aB.addUpdateRange(i * 4, 4); aB.needsUpdate = true;
    };
    mesh.lock = (i, on) => { aB.setZ(i, on ? 1 : 0); aB.addUpdateRange(i * 4, 4); aB.needsUpdate = true; };
    return mesh;
}
// the Eggs: big banded balls, turning in the shader
function eggMesh(list, low, parent) {
    const g = new T.IcosahedronGeometry(1, low ? 2 : 3), n = list.length, A = new Float32Array(n * 3), B = new Float32Array(n * 3), c = new T.Color();
    const nn = g.attributes.normal, pp = g.attributes.position;
    for (let i = 0; i < pp.count; i++) { const l = Math.hypot(pp.getX(i), pp.getY(i), pp.getZ(i)) || 1; nn.setXYZ(i, pp.getX(i) / l, pp.getY(i) / l, pp.getZ(i) / l); }
    // (an egg, not a ball: taller, narrower toward the top)
    for (let i = 0; i < pp.count; i++) { const y = pp.getY(i), k = 1 - 0.2 * Math.max(0, y); pp.setXYZ(i, pp.getX(i) * k, y * 1.3, pp.getZ(i) * k); }

    g.setAttribute('aA', new T.InstancedBufferAttribute(A, 3)); g.setAttribute('aB', new T.InstancedBufferAttribute(B, 3));
    const m = new T.MeshLambertMaterial({ color: 0xffffff });
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uNow = CU.uNow;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aA; attribute vec3 aB; uniform float uNow; varying vec3 vJ1; varying vec3 vJ2; varying vec3 vJp;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJ1 = aA; vJ2 = aB; { float a = uNow * 0.9 + instanceMatrix[3].x; vJp = vec3(cos(a) * position.x - sin(a) * position.z, position.y, sin(a) * position.x + cos(a) * position.z); transformed.y += sin(uNow * 1.6 + instanceMatrix[3].x) * 0.06; }');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vJ1; varying vec3 vJ2; varying vec3 vJp;')
            .replace('#include <color_fragment>', `#include <color_fragment>
{
    float b = fract(vJp.y * 2.2 + sin(atan(vJp.z, vJp.x) * 3.0) * 0.12 + 0.5);
    vec3 c = b < 0.33 ? diffuseColor.rgb : b < 0.66 ? vJ1 : vJ2;
    float dots = smoothstep(0.86, 0.9, sin(vJp.x * 14.0) * sin(vJp.y * 14.0) * sin(vJp.z * 14.0));
    diffuseColor.rgb = mix(c, vec3(1.0), dots * 0.6);
    if (length(vViewPosition) < 10.0) { float dk = 1.0 - smoothstep(5.0, 10.0, length(vViewPosition)); if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < dk * 2.0) discard; }
}`);
    };
    m.customProgramCacheKey = () => 'ppc-egg';
    const mesh = new T.InstancedMesh(g, selfLit(m), n), o = new T.Object3D();
    list.forEach((J, i) => {
        o.position.set(J.x, J.y, J.z); o.scale.setScalar(J.r); o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        mesh.setColorAt(i, c.set(J.c1)); c.set(J.c2); A[i * 3] = c.r; A[i * 3 + 1] = c.g; A[i * 3 + 2] = c.b; c.set(J.c3); B[i * 3] = c.r; B[i * 3 + 1] = c.g; B[i * 3 + 2] = c.b;
    });
    mesh.frustumCulled = false; mesh.castShadow = !low; mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
}

// ----- what grows (or stands) round a world's yard: an oak, a snowy pine, a charred stump, a neon light pole -----
function oak(kit, x, z, y, h, R) {
    kit.box(x, y + h * 0.3, z, 1.9, h * 0.6, 1.9, 0x8a5a30, { soft: true });
    kit.box(x + 0.9, y + h * 0.12, z, 1.2, 1.4, 1.2, 0x8a5a30, { soft: true, rz: -0.5 });
    const G = [0x4ac84a, 0x3aa83e, 0x62d85a];
    blob(x, y + h * 0.82, z, h * 0.82, h * 0.5, h * 0.82, G[0], { ry: R() * 6, sway: 0.3 });
    blob(x + h * 0.28, y + h * 0.64, z + h * 0.1, h * 0.5, h * 0.36, h * 0.5, G[1], { ry: R() * 6, sway: 0.3 });
    blob(x - h * 0.26, y + h * 0.68, z - h * 0.12, h * 0.5, h * 0.36, h * 0.5, G[2], { ry: R() * 6, sway: 0.3 });
    blob(x + h * 0.04, y + h * 1.08, z - h * 0.04, h * 0.46, h * 0.3, h * 0.46, G[2], { ry: R() * 6, sway: 0.3 });
}
// a pine: three tiers of cones in dark green, snow sitting on each
function pine(kit, x, z, y, h) {
    kit.box(x, y + h * 0.15, z, 1.3, h * 0.3, 1.3, 0x6a4a34, { soft: true });
    for (let k = 0; k < 3; k++) {
        const y0 = y + h * (0.16 + k * 0.24), r = h * (0.4 - k * 0.1), dh = h * 0.36;
        stack(kit, x, z, [[r, y0, 0x2a7a46], [r * 0.64, y0 + dh * 0.55, 0x2f8a4e], [r * 0.62, y0 + dh * 0.55, 0xffffff], [r * 0.04, y0 + dh, 0xffffff]], 8, () => 0.5);
    }
}
// a dead tree: a black trunk, bare branches, embers on their tips
function deadTree(kit, x, z, y, h, R) {
    kit.box(x, y + h * 0.36, z, 1.3, h * 0.72, 1.3, 0x1e1614, { soft: true, rz: (R() - 0.5) * 0.12 });
    kit.box(x, y + 0.5, z, 2.8, 1, 2.8, 0x2a2220, { soft: true });
    for (let k = 0; k < 4; k++) {
        const a = k * 1.7 + R(), by = y + h * (0.42 + k * 0.13), s = k % 2 ? 1 : -1, L = h * (0.34 - k * 0.04);
        kit.box(x + s * L * 0.4, by + L * 0.22, z + Math.sin(a) * 0.5, L, 0.55, 0.55, 0x241a18, { rz: s * 0.5 });
        kit.box(x + s * L * 0.82, by + L * 0.46, z + Math.sin(a) * 0.5, 0.7, 0.7, 0.7, 0xff7a2a, { glow: 1, soft: true });
    }
}
// a neon light pole: a dark post, a sign frame of tubes
function neonPole(kit, x, z, y, h, R) {
    const c1 = NEONS[Math.floor(R() * 2)], c2 = NEONS[2 + Math.floor(R() * 2)];
    kit.box(x, y + h * 0.5, z, 0.9, h, 0.9, 0x2a2850, { soft: true });
    kit.box(x, y + 0.5, z, 2.4, 1, 2.4, 0x3a3868, { soft: true });
    const sy = y + h * 0.82, sw = 4.4, sh = 5;
    kit.box(x, sy + sh / 2, z, sw, 0.4, 0.4, c1, { glow: 1 }); kit.box(x, sy - sh / 2, z, sw, 0.4, 0.4, c1, { glow: 1 });
    kit.box(x - sw / 2, sy, z, 0.4, sh, 0.4, c1, { glow: 1 }); kit.box(x + sw / 2, sy, z, 0.4, sh, 0.4, c1, { glow: 1 });
    kit.box(x, sy, z, sw * 0.6, 0.5, 0.4, c2, { glow: 1 }); kit.box(x, sy + 1.3, z, sw * 0.35, 0.5, 0.4, c2, { glow: 1 }); kit.box(x, sy - 1.3, z, sw * 0.7, 0.5, 0.4, c2, { glow: 1 });
    kit.box(x, y + h + 0.5, z, 1.2, 1.2, 1.2, c1, { glow: 2, soft: true });
}
function grow(kit, Wd, x, z, y, R) {
    const h = 10 + R() * 7;
    if (Wd.tree === 'oak') oak(kit, x, z, y, h, R);
    else if (Wd.tree === 'pine') pine(kit, x, z, y, h);
    else if (Wd.tree === 'dead') deadTree(kit, x, z, y, h, R);
    else neonPole(kit, x, z, y, h, R);
}

// ----- the yard's furniture: a few boxes each -----
function bench(kit, x, z, ry, P) {
    const L = loc(kit, x, z, ry);
    for (const s of [-1, 1]) L(s * 2.5, 0.8, 0, 0.5, 1.6, 1.7, P.metal, { soft: true });
    L(0, 1.75, 0, 6.6, 0.45, 2, P.wood, { soft: true }); L(0, 1.75, 0.28, 6.7, 0.1, 0.3, P.wood2);
    L(0, 3.1, -0.85, 6.6, 1.4, 0.4, P.wood, { soft: true });
    for (const s of [-1, 1]) L(s * 3, 2.5, -0.85, 0.4, 2.6, 0.5, P.metal);
}
function dumbbell(kit, x, y, z, ry, s, c) {
    const L = loc(kit, x, z, ry);
    L(0, y + 0.3 * s, 0, 2 * s, 0.22 * s, 0.22 * s, 0x9aa2b0);
    for (const e of [-1, 1]) { L(e * 0.95 * s, y + 0.3 * s, 0, 0.5 * s, 0.85 * s, 0.85 * s, c, { soft: true }); L(e * 1.28 * s, y + 0.3 * s, 0, 0.22 * s, 0.6 * s, 0.6 * s, 0x2a2e38); }
}
function kettlebell(kit, x, z, s, c) {
    blob(x, s * 0.85, z, s * 1.8, s * 1.55, s * 1.8, c, { sway: 0 });
    for (const e of [-1, 1]) kit.box(x + e * s * 0.5, s * 1.9, z, s * 0.28, s * 0.9, s * 0.28, shade(c, 0.7), { soft: true });
    kit.box(x, s * 2.4, z, s * 1.3, s * 0.3, s * 0.3, shade(c, 0.7), { soft: true });
}
function tyres(kit, x, z, n, r, c) {
    for (let i = 0; i < n; i++) {
        const y = i * 1.1;
        stack(kit, x + (i % 2) * 0.3, z, [[r * 0.94, y, 0x1c1c22], [r, y + 0.2, 0x26262e], [r, y + 0.9, 0x26262e], [r * 0.94, y + 1.1, 0x1c1c22]], 12, () => 0.5);
        stack(kit, x + (i % 2) * 0.3, z, [[r * 0.5, y + 1.11, c], [r * 0.5, y + 1.12, c]], 10, () => 0.5);
    }
}
function chalkBucket(kit, x, z) {
    stack(kit, x, z, [[0.95, 0, 0xe8e8ee], [1.1, 1.7, 0xe8e8ee]], 10, () => 0.5);
    stack(kit, x, z, [[1.0, 0.5, 0x3a8ae8], [1.06, 0.62, 0x3a8ae8], [1.08, 1.0, 0x3a8ae8], [1.1, 1.1, 0x3a8ae8]], 10, () => 0.5);
    stack(kit, x, z, [[1.0, 1.72, 0xffffff], [0.9, 1.9, 0xfdfdfd]], 10, () => 0.5);
    kit.box(x + 1.5, 0.4, z + 0.4, 0.9, 0.6, 0.9, 0xffffff, { soft: true, ry: 0.5 });
}
function cone(kit, x, z, s) {
    kit.box(x, 0.12 * s, z, 1.8 * s, 0.24 * s, 1.8 * s, 0xff7a1a, { soft: true });
    stack(kit, x, z, [[0.78 * s, 0.24 * s, 0xff7a1a], [0.52 * s, 0.9 * s, 0xff7a1a], [0.5 * s, 0.9 * s, 0xffffff], [0.36 * s, 1.4 * s, 0xffffff], [0.34 * s, 1.4 * s, 0xff7a1a], [0.1 * s, 2.1 * s, 0xff7a1a]], 8, () => 0.5);
}
// a two-shelf rack of dumbbells, small to big
function weightRack(kit, x, z, ry, P) {
    const L = loc(kit, x, z, ry);
    for (const s of [-1, 1]) L(s * 3.6, 1.7, 0, 0.5, 3.4, 2.2, P.metal, { soft: true });
    for (let t = 0; t < 2; t++) {
        L(0, 1.1 + t * 1.5, 0, 7.4, 0.3, 2.2, P.metal);
        for (let i = 0; i < 5; i++) dumbbell(kit, x + Math.cos(ry) * (-2.8 + i * 1.4), 1.2 + t * 1.5, z - Math.sin(ry) * (-2.8 + i * 1.4), ry + 1.5708, 0.52 + i * 0.1 + t * 0.12, i % 2 ? 0xe8343a : 0x2a2e38);
    }
}
// a bench press: a padded bench, uprights, a loaded bar
function benchPress(kit, x, z, ry, P) {
    const L = loc(kit, x, z, ry);
    L(0, 1.7, 0, 1.6, 0.6, 5.6, 0x2a2e38, { soft: true }); L(0, 1.4, 0, 1.0, 1.3, 1.0, P.metal);
    for (const s of [-1, 1]) { L(s * 0.9, 0.6, -2.4, 0.5, 1.2, 1.6, P.metal); L(s * 0.9, 0.6, 2.4, 0.5, 1.2, 1.6, P.metal); L(s * 2.2, 2.7, -2.2, 0.5, 5.4, 0.5, P.metal, { soft: true }); L(s * 2.2, 0.3, -2.2, 0.5, 0.6, 3, P.metal); L(s * 2.2, 5.6, -2.2, 0.9, 0.5, 0.9, 0xe8343a, { soft: true }); }
    L(0, 5.1, -2.2, 8.6, 0.3, 0.3, 0xc8ccd4);
    for (const s of [-1, 1]) { L(s * 3.6, 5.1, -2.2, 0.55, 2.2, 2.2, 0x1e2028, { soft: true }); L(s * 3.0, 5.1, -2.2, 0.5, 1.7, 1.7, 0xe8343a, { soft: true }); }
}
// a floodlight on a tall pole: lamp panels that glow
export function floodlight(kit, x, z, ry, P, h) {
    const L = loc(kit, x, z, ry);
    L(0, h / 2, 0, 0.9, h, 0.9, P.metal, { soft: true }); L(0, 0.5, 0, 2.2, 1, 2.2, P.metal, { soft: true });
    L(0, h + 0.4, 0.5, 4.0, 2.2, 0.8, 0x2a2e38, { soft: true });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) L(-1.2 + i * 1.2, h - 0.1 + j * 0.9 + 0.3, 1.0, 1.0, 0.7, 0.4, P.lamp, { glow: 1 });
}
// a banner on a pole: a stripe and a star on it
export function banner(kit, x, z, ry, c, c2, h) {
    const L = loc(kit, x, z, ry);
    L(0, h / 2, 0, 0.5, h, 0.5, 0x2a2e38); L(0, h - 0.2, 0, 4.4, 0.4, 0.4, 0x2a2e38);
    L(0, h - 4.2, 0.1, 3.6, 7.6, 0.28, c, { soft: true });
    L(0, h - 7.4, 0.1, 3.6, 1.2, 0.34, c2); L(0, h - 1.4, 0.1, 3.6, 1.0, 0.34, c2);
    L(0, h - 4.0, 0.3, 2.2, 0.6, 0.3, c2); L(0, h - 4.0, 0.3, 0.6, 2.2, 0.3, c2); L(0, h - 4.0, 0.3, 1.8, 0.6, 0.3, c2, { rz: 0.785 });
}
// a run of fence along x or z; neon worlds get glowing rails
// the yard's wall: tall block walls in the world's colours, a pillar every so often with a strip of light down its inside, a cap along
// the top. inward: which way the yard is (+1 / -1 along the other axis)
function prisonWall(kit, x0, z0, x1, z1, P, inward, low) {
    const alongX = z0 === z1, len = alongX ? x1 - x0 : z1 - z0, H = 26, T0 = 3, mid = [(x0 + x1) / 2, (z0 + z1) / 2];
    const at = (u, y, sx, sy, sz, c, o) => alongX ? kit.box(x0 + u, y, z0, sx, sy, sz, c, o) : kit.box(x0, y, z0 + u, sz, sy, sx, c, o);
    // the wall itself, in courses of two shades
    for (let r = 0; r < 4; r++) { const h = H / 4; alongX ? kit.box(mid[0], h * (r + 0.5), mid[1], len, h, T0, r % 2 ? P.wallA : shade(P.wallA, 1.12), { tile: 8 }) : kit.box(mid[0], h * (r + 0.5), mid[1], T0, h, len, r % 2 ? P.wallA : shade(P.wallA, 1.12), { tile: 8 }); }
    alongX ? kit.box(mid[0], H + 0.6, mid[1], len + 1, 1.2, T0 + 1.2, P.wallB, { soft: true }) : kit.box(mid[0], H + 0.6, mid[1], T0 + 1.2, 1.2, len + 1, P.wallB, { soft: true });
    const n = Math.max(1, Math.round(len / 13));
    for (let i = 0; i <= n; i++) {
        const u = len * i / n, face = inward * (T0 / 2 + 0.7);
        at(u, H / 2 + 0.5, 3.4, H + 1, T0 + 1.4, P.wallB, { soft: true });
        if (!low || i % 2 === 0) {
            const g = { glow: 1 };
            alongX ? kit.box(x0 + u, H / 2, z0 + face, 0.9, H - 5, 0.3, P.strip, g) : kit.box(x0 + face, H / 2, z0 + u, 0.3, H - 5, 0.9, P.strip, g);
        }
    }
}
function fenceRun(kit, x0, z0, x1, z1, P, low) {
    const alongX = z0 === z1, len = alongX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(len / 6)), mid = [(x0 + x1) / 2, (z0 + z1) / 2];
    const rail = (y, c, o) => alongX ? kit.box(mid[0], y, mid[1], len, 0.35, 0.35, c, o) : kit.box(mid[0], y, mid[1], 0.35, 0.35, len, c, o);
    rail(1.2, P.neon ? 0x3af0ff : P.fence, P.neon ? { glow: 1 } : undefined); rail(3.0, P.neon ? 0xff4ad8 : P.fence, P.neon ? { glow: 1 } : undefined);
    for (let i = 0; i <= n; i++) { const px = alongX ? x0 + len * i / n : x0, pz = alongX ? z0 : z0 + len * i / n; kit.box(px, 1.9, pz, 0.8, 3.8, 0.8, P.neon ? 0x2a2850 : shade(P.fence, 0.9), { soft: true }); }
    if (!P.neon && !low) for (let i = 0; i < n * 4; i++) { const t = (i + 0.5) / (n * 4), px = alongX ? x0 + len * t : x0, pz = alongX ? z0 : z0 + len * t; kit.box(px, 1.6, pz, 0.5, 2.8, 0.2, P.fence); }
}
// little things dotted about the grass: a few triangles each
function dress(kit, Wd, P, x, z, n) {
    const k = n % 5, ry = n * 1.7;
    if (k === 0) {
        if (Wd.id === 'park') { const C = [0xff7ac8, 0xffe24a, 0x7ad8ff, 0xff8a5a, 0xc8a0ff]; for (let j = 0; j < 4; j++) { const a = j * 2.4 + n, r = 0.5 + (j % 3) * 0.8, s = 0.7 + (j % 2) * 0.4; kit.box(x + Math.cos(a) * r, s * 0.4, z + Math.sin(a) * r, s, s * 0.8, s, C[(n + j) % 5], { soft: true, glow: 4 }); } }
        else if (Wd.id === 'frost') { for (let j = 0; j < 3; j++) { const a = j * 2.3 + n, s = 0.6 + j * 0.3, fx = x + Math.cos(a) * 1.1, fz = z + Math.sin(a) * 1.1; if (j === 1) kit.box(fx, s, fz, 0.4, s * 2, 0.4, 0xa8e0ff, { ry: a, rz: 0.2, glow: 1 }); else kit.box(fx, s / 3, fz, s * 1.5, s * 0.66, s * 1.3, 0xffffff, { ry: a, soft: true }); } }
        else if (Wd.id === 'volcano') { for (let j = 0; j < 3; j++) { const a = j * 2.3 + n, s = 0.5 + j * 0.25; kit.box(x + Math.cos(a) * 1.1, s / 2, z + Math.sin(a) * 1.1, s * 1.3, s, s, j % 2 ? 0x4a3430 : 0x2c201e, { ry: a, soft: true }); } kit.box(x, 0.2, z, 0.5, 0.2, 0.5, 0xff7a2a, { glow: 1 }); }
        else { for (let j = 0; j < 3; j++) { const a = j * 2.1 + n, fx = x + Math.cos(a) * 1.4, fz = z + Math.sin(a) * 1.4; kit.box(fx, 0.12, fz, 1.1, 0.14, 1.1, NEONS[(n + j) % 4], { ry: a, glow: 1 }); } }
    } else if (k === 1 || k === 4) { dumbbell(kit, x, 0, z, ry, 1.0 + (n % 3) * 0.2, [0xe8343a, 0x2a2e38, 0x3a8ae8][n % 3]); if (k === 4) dumbbell(kit, x + 1.4, 0, z + 1.2, ry + 0.4, 0.8, 0x2a2e38); }
    else if (k === 2) kettlebell(kit, x, z, 0.8 + (n % 3) * 0.12, [0x2a2e38, 0xe8343a, 0x3a8ae8][n % 3]);
    else { if (n % 2) chalkBucket(kit, x, z); else cone(kit, x, z, 0.9); }
}

// A far shape: rings from the bottom up, each [radius, height, colour], many-sided and a little uneven, flat-shaded; the top ring closes
// with a cap. A kit of these is part of the world's one batch: more shapes, not more draws.
export function stack(kit, x, z, rings, sides, R, sq, glow) {
    const wob = rings.map(() => { const w = []; for (let i = 0; i < sides; i++) w.push(0.86 + R() * 0.28); return w; });
    const at = (r, i) => { const a = i / sides * Math.PI * 2 + 0.3, k = rings[r][0] * wob[r][i % sides]; return [x + Math.cos(a) * k, rings[r][1], z + Math.sin(a) * k * (sq || 1)]; };
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < sides; i++) kit.quad(at(r, i + 1), at(r, i), at(r + 1, i), at(r + 1, i + 1), rings[r][2], { c2: rings[r + 1][2], glow: glow || 0 });
    const t = rings.length - 1, top = [x, rings[t][1] + rings[t][0] * 0.08, z];
    for (let i = 0; i < sides; i++) kit.quad(at(t, i + 1), at(t, i), top, top, rings[t][2], { glow: glow || 0 });
}
export function clouds(Wd) {
    const far = (x, y, z, sx, sy, sz, c) => blob(x, y, z, sx, sy, sz, c, { far: true, sway: 0, ry: x });
    for (let i = 0; i < 18; i++) {
        const a = i * 2.39996, r = 280 + (i * 37) % 420, cx = Math.cos(a) * r, cz = Math.sin(a) * r - 220 - (i * 71) % 700, cy = 80 + (i * 53) % 70, s = 22 + (i * 13) % 20;
        // puffy white clouds, snow clouds, smoke over the volcano, violet haze over the city
        if (Wd.id === 'volcano' && i % 3 === 0) continue;
        const cloud = Wd.id === 'neon' ? (i % 2 ? 0x7a58c8 : 0x5a3aa8) : Wd.id === 'volcano' ? (i % 2 ? 0x6a4440 : 0x8a5a48) : Wd.id === 'frost' ? (i % 2 ? 0xf2f8ff : 0xdce8f6) : 0xffffff;
        far(cx, cy, cz, s * 1.5, s * 0.7, s * 1.1, cloud);
        for (let k = 0; k < 3; k++) { const b = k * 2.1 + a; far(cx + Math.cos(b) * s * 0.8, cy - s * 0.12 + (k % 2) * s * 0.12, cz + Math.sin(b) * s * 0.55, s * 0.85, s * 0.5, s * 0.7, cloud); }
    }
}
// what's out on the horizon: green hills dotted with pines, snow mountains, smoking volcanoes, a skyline of lit towers
export function horizon(Wd, kit, R) {
    const SPOTS = [[-210, -60, 62], [250, -150, 74], [-330, -330, 92], [370, -470, 106], [-250, -640, 84], [230, -760, 96], [-540, -130, 120], [590, -320, 130], [-40, -900, 170], [-430, 210, 80], [440, 250, 88], [-640, -760, 150], [660, -880, 150]];
    for (const [x, z, s] of SPOTS) {
        if (Wd.id === 'park') {
            // rolling hills, a pale shore, little trees on them
            const C = [0x6ac85a, 0x7ad86a, 0x58b84e, 0x8ae070][Math.abs(Math.round(x)) % 4];
            stack(kit, x, z, [[s * 1.18, -9, 0xe8f0d0], [s * 1.1, -4, 0xd8e8b8], [s * 0.98, -1, C], [s * 0.82, s * 0.24, mixC(C, 0xffffff, 0.08)], [s * 0.56, s * 0.44, mixC(C, 0xffffff, 0.16)], [s * 0.26, s * 0.58, mixC(C, 0xffffff, 0.26)], [s * 0.05, s * 0.62, mixC(C, 0xffffff, 0.3)]], 12, () => 0.5 + R() * 0.08, 0.86);
            for (let k = 0; k < 4; k++) { const a = k * 1.7 + x, cx = x + Math.cos(a) * s * 0.55, cz = z + Math.sin(a) * s * 0.5, h = s * 0.3; stack(kit, cx, cz, [[s * 0.1, s * 0.1, 0x2a8a3a], [s * 0.02, s * 0.1 + h, 0x2f9a44]], 6, () => 0.5); }
        } else if (Wd.id === 'frost') {
            const H = s * 1.5;
            stack(kit, x, z, [[s * 1.15, -9, 0x8aa8c8], [s * 0.95, H * 0.22, 0xa8c4e0], [s * 0.72, H * 0.48, 0xdce8f4], [s * 0.48, H * 0.66, 0xfdfeff], [s * 0.26, H * 0.84, 0xffffff], [s * 0.04, H, 0xffffff]], 10, () => 0.5 + R() * 0.1, 0.85);
            stack(kit, x + s * 0.7, z + s * 0.2, [[s * 0.62, -9, 0x9ab8d8], [s * 0.42, H * 0.3, 0xc8dcf0], [s * 0.24, H * 0.46, 0xf4faff], [s * 0.02, H * 0.62, 0xffffff]], 8, R, 0.9);
        } else if (Wd.id === 'volcano') {
            const h = s * 1.2;
            stack(kit, x, z, [[s * 1.2, -9, 0x3a2420], [s * 0.96, h * 0.3, 0x4a2c24], [s * 0.62, h * 0.7, 0x5a3a2e], [s * 0.3, h * 0.96, 0x2a1a16], [s * 0.26, h, 0x2a1a16]], 9, R, 0.85);
            // lava glowing in the crater, and running down one side
            stack(kit, x, z, [[s * 0.25, h * 1.0, 0xff6a1a], [s * 0.18, h * 1.02, 0xffa42a], [s * 0.02, h * 1.03, 0xffd23a]], 9, () => 0.5, 0.85, 1);
            for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.4; kit.quad([x + Math.cos(a) * s * 0.26, h * 0.98, z + Math.sin(a) * s * 0.26], [x + Math.cos(a + 0.08) * s * 0.26, h * 0.98, z + Math.sin(a + 0.08) * s * 0.26], [x + Math.cos(a + 0.04) * s * 0.7, h * 0.34, z + Math.sin(a + 0.04) * s * 0.7], [x + Math.cos(a - 0.04) * s * 0.7, h * 0.34, z + Math.sin(a - 0.04) * s * 0.7], 0xff7a1a, { glow: 1 }); }
        } else {
            // a cluster of towers, lit windows in bands on the sides that face you, a red light on top
            const nT = 4;
            for (let k = 0; k < nT; k++) {
                const a = k * 2.3 + z, cx = x + Math.cos(a) * s * 0.55, cz = z + Math.sin(a) * s * 0.45, w = s * (0.22 + R() * 0.18), h = s * (0.9 + R() * 1.1) * (k === 0 ? 1.4 : 1), c = [0x1e1a48, 0x2a2468, 0x261e58, 0x342a78][k % 4];
                kit.box(cx, h / 2 - 9, cz, w, h + 18, w, c);
                const wc = NEONS[(k + Math.abs(Math.round(x))) % 4];
                for (let b = 0; b < 6; b++) { const by = h * (0.12 + b * 0.14); if (R() < 0.8) kit.quad([cx - w * 0.4, by, cz + w / 2 + 0.2], [cx + w * 0.4, by, cz + w / 2 + 0.2], [cx + w * 0.4, by + s * 0.05, cz + w / 2 + 0.2], [cx - w * 0.4, by + s * 0.05, cz + w / 2 + 0.2], b % 2 ? wc : 0xffd878, { glow: 1 }); }
                kit.box(cx, h - 9 + s * 0.1, cz, s * 0.012, s * 0.2, s * 0.012, 0x6a6aa8); kit.box(cx, h - 9 + s * 0.22, cz, s * 0.04, s * 0.04, s * 0.04, 0xff3a4a, { glow: 2 });
            }
        }
    }
}

// the Alley's two sides, from z1 down to z0 (sx -1 / 1): sandstone strata, ice cliffs, basalt columns and lava seams, or the walls of a city street.
// Sk is the stretch's studded kit, Pk its plain and glowing one. The inner face is at x = sx * halfW
export function cliffSide(Sk, Pk, sx, z0, z1, Wd, R, y0, low, hw0) {
    const hw = hw0 || W.halfW, x = sx * (hw + 7), [ra, rb, rc] = Wd.rock, zm = (z0 + z1) / 2, len = z1 - z0, inner = sx * hw;
    // a layer broken into pieces along the cliff, each set back a different amount (so the strata are ledges, not a straight stripe)
    const layer = (ya, yb, c, set, jit) => {
        for (let zz = z0; zz < z1 - 0.01;) {
            const l = Math.min(z1 - zz, 7 + R() * 8), off = R() * jit;
            Sk.box(x + sx * (off + set), (ya + yb) / 2, zz + l / 2, 14, yb - ya, l, shade(c, 0.94 + R() * 0.12), { tile: 8 });
            zz += l;
        }
    };
    if (Wd.id === 'park') {
        // sandstone: layers in three tones, a grass lip on top, boulders on the rim
        Sk.box(x, (y0 + 8) / 2, zm, 14, 8 - y0, len, ra, { tile: 8 });
        layer(8, 10, rb, 0, 0.5); layer(10, 14.4, ra, 0, 0.7); layer(14.4, 16.8, rc, 0, 0.4); layer(16.8, 19, rb, 0, 0.7);
        Sk.box(x - sx * 0.3, 19.5, zm, 14.6, 1.2, len, Wd.floor2, { tile: 8 });
        const nG = Math.round(len / 5);
        for (let i = 0; i < nG; i++) { const zz = z0 + (i + R()) * len / nG; Sk.box(inner + sx * 0.12, 11 + R() * 6, zz, 0.3, 1 + R() * 3, 0.5 + R(), shade(rc, 0.9), {}); }
        for (let i = 0; i < Math.round(len / 9); i++) blob(inner + sx * (1.5 + R() * 5), 20.8, z0 + R() * len, 2.4 + R() * 2, 1.8 + R() * 1.4, 2.4 + R() * 2, shade(rb, 0.9), { sway: 0, ry: R() * 6 });
    } else if (Wd.id === 'frost') {
        // ice cliffs: blue layers, a white band, a thick snow cap; icicles hanging from the lip
        Sk.box(x, (y0 + 9) / 2, zm, 14, 9 - y0, len, ra, { tile: 8 });
        layer(9, 11, rb, 0, 0.5); layer(11, 15.6, shade(ra, 1.04), 0, 0.7); layer(15.6, 18, rb, 0, 0.5);
        for (let zz = z0; zz < z1 - 0.01;) { const l = Math.min(z1 - zz, 5 + R() * 6), hh = 2 + R() * 2.4; Sk.box(x - sx * (0.1 + R() * 0.4), 18 + hh / 2, zz + l / 2, 14.6, hh, l, 0xf6fbff, { tile: 8, soft: true }); zz += l; }
        const nI = Math.round(len / (low ? 4.5 : 2.6));
        for (let i = 0; i < nI; i++) { const zz = z0 + (i + R()) * len / nI, L = 1.8 + R() * 4.5; stack(Pk, inner - sx * 0.35, zz, [[0.04, 18.4 - L, 0xe8faff], [0.5 + R() * 0.2, 18.4, 0xcfeeff]], 4, () => 0.5); }
        for (let i = 0; i < Math.round(len / 14); i++) { const zz = z0 + R() * len; Pk.box(inner + sx * 0.15, 9, zz, 0.4, 8, 3 + R() * 2, 0xbff0ff, { soft: true }); }
    } else if (Wd.id === 'volcano') {
        // basalt: a wall of columns of different heights, cracks of lava glowing between them
        Sk.box(x, (y0 + 12) / 2, zm, 14, 12 - y0, len, rc, { tile: 8 });
        const nC = Math.round(len / 2.6);
        for (let i = 0; i < nC; i++) {
            const zz = z0 + (i + 0.5) * len / nC, hh = 15 + R() * 6.5, off = (R() - 0.5) * 0.5, cw = len / nC + 0.04;
            Sk.box(x + sx * (off + 0.2), hh / 2 + 0.2, zz, 14, hh, cw, shade(R() < 0.5 ? ra : rc, 0.9 + R() * 0.3), { tile: 8 });
            if (i % 3 === 1) Pk.box(inner, 2 + R() * 5, zz + cw / 2, 0.5, 4 + R() * 10, 0.5, 0xff6a1a, { glow: 1 });
        }
        for (let i = 0; i < Math.round(len / 10); i++) { const zz = z0 + R() * len; Pk.box(inner, 16 + R() * 3, zz, 0.5, 4 + R() * 4, 0.9, 0xff8a2a, { glow: 1 }); }
        for (let i = 0; i < Math.round(len / 7); i++) Pk.box(inner + sx * (1 + R() * 5), 20.4 + R(), z0 + R() * len, 1.4 + R() * 2, 2 + R() * 2.4, 1.4 + R() * 2, shade(rc, 1.2), { soft: true, ry: R() * 3, rz: (R() - 0.5) * 0.4 });
    } else {
        // buildings along a street: a block at a time, floors, rows of lit windows, neon signs, rooftop gear
        const base = [ra, rb, rc];
        for (let zz = z0; zz < z1 - 0.01;) {
            const l = Math.min(z1 - zz, 8 + R() * 6), H = 21 + R() * 12, c = base[Math.floor(R() * 3)], zc = zz + l / 2;
            Sk.box(x, (y0 + H) / 2, zc, 14, H - y0, l - 0.1, c, { tile: 8 });
            for (let fy = 4; fy < H - 1; fy += 4.2) Sk.box(x - sx * 0.02, fy, zc, 14.1, 0.5, l - 0.1, shade(c, 1.35), { tile: 8 });
            // windows on the face toward the street
            const wx = inner - sx * 0.05, nw = Math.max(1, Math.floor((l - 1.2) / 3.2));
            for (let fy = 5.6; fy < H - 1.5; fy += 4.2) for (let j = 0; j < nw; j++) {
                const wz = zz + 0.6 + (j + 0.5) * (l - 1.2) / nw;
                if (R() < 0.62) Pk.faceTo([wx, fy - 1.1, wz + 1.0], [wx, fy - 1.1, wz - 1.0], [wx, fy + 1.1, wz - 1.0], [wx, fy + 1.1, wz + 1.0], [-sx, 0, 0], R() < 0.7 ? 0xffd878 : NEONS[Math.floor(R() * 4)], { glow: 1 });
                else Pk.faceTo([wx, fy - 1.1, wz + 1.0], [wx, fy - 1.1, wz - 1.0], [wx, fy + 1.1, wz - 1.0], [wx, fy + 1.1, wz + 1.0], [-sx, 0, 0], 0x14122a, {});
            }
            if (R() < 0.7) { const sy = 7 + R() * (H - 12), c1 = NEONS[Math.floor(R() * 4)]; Pk.box(inner - sx * 0.55, sy, zc + (R() - 0.5) * 3, 1.0, 5 + R() * 3, 2.6, c1, { glow: 1 }); Pk.box(inner - sx * 0.25, sy, zc, 0.5, 6, 0.5, 0x2a2850, {}); }
            Pk.box(x - sx * 2, H + 0.7, zc, 3 + R() * 3, 1.4, 3, shade(c, 0.8), { soft: true });
            if (R() < 0.5) { Pk.box(x, H + 2.5, zc, 0.3, 5, 0.3, 0x6a6aa8, {}); Pk.box(x, H + 5.1, zc, 0.8, 0.8, 0.8, 0xff3a4a, { glow: 2, soft: true }); }
            zz += l;
        }
    }
}
// a lamp for the Alley, a different one in each world
function alleyLamp(Pk, sx, z, Wd, A) {
    const x = sx * (W.halfW - 1.4);
    if (Wd.id === 'volcano') {
        // an iron brazier with a flame
        Pk.box(x, 1.4, z, 0.7, 2.8, 0.7, 0x2a2220, { soft: true }); Pk.box(x, 3.1, z, 2, 0.8, 2, 0x3a3030, { soft: true });
        Pk.box(x, 4.2, z, 1.1, 1.8, 1.1, 0xff7a1a, { glow: 2, soft: true }); Pk.box(x, 5.2, z, 0.6, 1.2, 0.6, 0xffd23a, { glow: 2, soft: true });
    } else if (Wd.id === 'neon') {
        Pk.box(x, 3, z, 0.5, 6, 0.5, 0x2a2850, { soft: true });
        Pk.box(x, 6.3, z, 0.7, 2.6, 0.7, NEONS[Math.abs(Math.round(z)) % 2], { glow: 1, soft: true });
        Pk.box(x, 6.3, z, 3, 0.4, 0.4, NEONS[2 + Math.abs(Math.round(z)) % 2], { glow: 1 });
    } else if (Wd.id === 'frost') {
        Pk.box(x, 2.2, z, 0.6, 4.4, 0.6, 0x5a6a84, { soft: true }); Pk.box(x, 4.8, z, 1.6, 1.6, 1.6, 0xd8f4ff, { glow: 1, soft: true }); Pk.box(x, 5.8, z, 2.0, 0.5, 2.0, 0xffffff, { soft: true });
    } else {
        Pk.box(x, 2.2, z, 0.6, 4.4, 0.6, 0x4a5262, { soft: true }); Pk.box(x, 4.8, z, 1.6, 1.6, 1.6, A.c1, { glow: 1, soft: true }); Pk.box(x, 5.8, z, 2.0, 0.4, 2.0, 0x4a5262, { soft: true });
    }
}
// something on the canyon's rim every so often
function rimDecor(Pk, sx, tx, tz, Wd, R, A, k) {
    const ty = Wd.id === 'neon' ? 30 : 19.6, pick = R();
    if (Wd.id === 'neon') {
        // a rooftop sign on posts
        Pk.box(tx, ty + 3, tz, 0.6, 6, 0.6, 0x2a2850, {}); Pk.box(tx, ty + 6.4, tz, 1.2, 3.4, 6, NEONS[k % 4], { glow: 1, soft: true });
        return;
    }
    if (pick < 0.5) {
        if (Wd.tree === 'oak') oak(Pk, tx, tz, ty, 8 + R() * 3, R); else if (Wd.tree === 'pine') pine(Pk, tx, tz, ty, 8 + R() * 3); else deadTree(Pk, tx, tz, ty, 8 + R() * 3, R);
    } else if (pick < 0.8) {
        // a pennant pole in the wall's colours
        const h = 6 + R() * 3; Pk.box(tx, ty + h / 2, tz, 0.5, h, 0.5, 0x2a2e38, {}); Pk.box(tx + 1.2, ty + h - 1, tz, 2.4, 1.6, 0.2, A.c1, {}); Pk.box(tx + 1.2, ty + h - 1, tz, 2.4, 0.4, 0.3, A.c3, {});
    } else blob(tx, ty + 1.8, tz, 4.2, 3.4, 4.2, shade(Wd.rock[1], 0.9), { sway: 0, ry: R() * 6 });
}

// the Stage Arch: two great stone pillars either side of the way north, a curved lintel of three steps, glowing runes up the pillars
function stageArch(P0, P, Wd, z) {
    const [s1, s2, s3] = Wd.rock || P.stone, so = { soft: true }, glow = Wd.soft || 0xffd23a;
    for (const sx of [-1, 1]) {
        P0.box(sx * 24, 2, z, 12, 4, 12, s3, so);
        P0.box(sx * 24, 20, z, 9, 34, 9, s2, so);
        for (let k = 0; k < 4; k++) P0.box(sx * 24, 8 + k * 7, z + 4.6, 3.2, 3.2, 0.4, glow, { glow: 1, rz: 0.785 });
        P0.box(sx * 24, 38, z, 11, 3, 11, s1, so);
    }
    for (let i = 0; i < 9; i++) { const u = (i - 4) / 4, y = 41 + (1 - u * u) * 4; P0.box(u * 26, y, z, 7, 3.2, 8, i % 2 ? s1 : s2, { soft: true, rz: -u * 0.25 }); }
    P0.box(0, 46.2, z + 4.2, 8, 8, 0.6, glow, { glow: 1, rz: 0.785 });
}

// ----- the valley's walls and the Stages' sides: terraced brick cliffs -----
// what each world's terraces are built of: two brick shades, what grows on top, the mortar
const TERR = {
    // Green Valley is the techno lobby: dark slate bricks, cyan joints, a neon strip along every lip
    park: { b1: 0x2e3152, b2: 0x262946, top: 0x343858, top2: 0x2a2e4c, mortar: 0x22c8ff, glow: 1, neon: 0xff2ad8 },
    frost: { b1: 0x8aa8c8, b2: 0x7894b8, top: 0xffffff, top2: 0xe8f4ff, mortar: 0x4a6488, glow: 0 },
    volcano: { b1: 0x6a4434, b2: 0x58382c, top: 0x3a2a26, top2: 0x2c201e, mortar: 0xff6a1a, glow: 1 },
    neon: { b1: 0x34305e, b2: 0x2a2850, top: 0x3af0ff, top2: 0xff4ad8, mortar: 0x14122a, glow: 1 },
};
// A run of terraced cliff: three tiers stepping back from the inner face, each in courses of brick (two shades, staggered joints),
// a lip of grass (snow, ash, neon) along its top, tufts hanging over; trees on the tiers. alongX: the run goes along x at z = at
// (else along z at x = at); out: which way is away from the yard (+1 / -1); joint: how far apart the joints are (0: none)
const TIERS = [[0, 7, 7], [7, 7, 14], [14, 46, 21]];
function terraceRun(S, Pk, Wd, alongX, a0, a1, at, out, R, low, joint, trees) {
    const C = TERR[Wd.id] || TERR.park, len = a1 - a0, m = (a0 + a1) / 2;
    const put = (K, u, v, y, lu, lv, ly, c, o) => alongX ? K.box(u, y, at + out * v, lu, ly, lv, c, o) : K.box(at + out * v, y, u, lv, ly, lu, c, o);
    TIERS.forEach(([v0, dep, h], ti) => {
        const yb = ti ? TIERS[ti - 1][2] - 0.01 : -2, nC = Math.round((h - yb) / 1.75);
        for (let c = 0; c < nC; c++) {
            const y0 = yb + (h - yb) * c / nC, y1 = yb + (h - yb) * (c + 1) / nC;
            put(S, m, v0 + dep / 2, (y0 + y1) / 2, len, dep, y1 - y0, c % 2 ? C.b1 : C.b2, { tile: 8 });
            // the joints between bricks, staggered course to course, a hair proud of the face
            if (joint && y1 > 0) for (let u = a0 + (c % 2 ? joint / 2 : joint); u < a1 - 0.5; u += joint) put(Pk, u, v0 - 0.04, (y0 + y1) / 2, 0.22, 0.1, y1 - y0, C.mortar, C.glow ? { glow: 1 } : {});
            if (joint && y1 > 0) put(Pk, m, v0 - 0.04, y1, len, 0.1, 0.16, C.mortar, C.glow ? { glow: 1 } : {});
        }
        // the lip on top, overhanging the face a little; tufts hanging down it
        put(S, m, v0 + dep / 2 - 0.25, h + 0.3, len, dep + 0.5, 0.6, C.top, { tile: 8 });
        if (C.neon) put(Pk, m, v0 - 0.32, h + 0.66, len, 0.22, 0.22, ti % 2 ? C.mortar : C.neon, { glow: 1 });
        if (!low && !C.neon) { const n = Math.round(len / 7); for (let i = 0; i < n; i++) { const u = a0 + (i + R()) * len / n, l = 1.4 + R() * 2.4; put(Pk, u, v0 - 0.2, h - l / 2 + 0.2, 1.2 + R() * 2, 0.3, l, R() < 0.5 ? C.top : C.top2, C.glow ? { glow: 1 } : {}); } }
        // trees on the two upper tiers
        if (trees && !low && ti > 0) { const n = Math.round(len / (ti === 1 ? 26 : 18)); for (let i = 0; i < n; i++) { const u = a0 + (i + 0.2 + R() * 0.6) * len / n, v = v0 + 2.6 + R() * (ti === 1 ? 2 : 12); alongX ? grow(Pk, Wd, u, at + out * v, h + 0.6, R) : grow(Pk, Wd, at + out * v, u, h + 0.6, R); } }
    });
}
// A great white frame of blocks: two columns and a lintel, built of white cubes in a few shades with some sticking out (Stages, the
// Worlds portal, the Ascend gate). cx, z: its middle; iw: the opening's half-width; ih: the opening's height; t: how thick the blocks are
const WHITES = [0xffffff, 0xf2f4f8, 0xe4e8f0, 0xf8f8fc];
function whiteFrame(K, cx, z, iw, ih, t, R) {
    const so = { soft: true, tile: 8 };
    for (const sx of [-1, 1]) {
        const x = cx + sx * (iw + t / 2), n = Math.ceil((ih + t) / t);
        for (let i = 0; i < n; i++) K.box(x, t * (i + 0.5), z, t, t, t * 1.1, WHITES[(i + (sx > 0 ? 1 : 0)) % 4], so);
        // a few blocks standing proud of the column, inside and out
        for (let i = 0; i < 3; i++) { const y = t * (1 + Math.floor(R() * (n - 2))) + t / 2, side = R() < 0.5 ? -1 : 1; K.box(x + side * t * 0.55, y, z + (R() - 0.5) * t * 0.4, t * 0.5, t * 0.9, t * 0.9, WHITES[i % 4], so); }
    }
    const n = Math.ceil((iw * 2 + t * 2) / t);
    for (let i = 0; i < n; i++) { const x = cx - iw - t + t * (i + 0.5) * ((iw * 2 + t * 2) / (n * t)); K.box(x, ih + t / 2, z, (iw * 2 + t * 2) / n, t, t * 1.1, WHITES[(i + 2) % 4], so); }
    // and a crest of smaller blocks along the top
    for (let i = 0; i < n; i += 2) { const x = cx - iw - t + t * (i + 0.5) * ((iw * 2 + t * 2) / (n * t)); K.box(x, ih + t + t * 0.3, z, t * 0.8, t * 0.6, t * 0.8, WHITES[i % 4], so); }
}
// a belt lying flat on its pad: a strap round, a knot at the front, its two tails
function beltProp(K, x, z, G) {
    const y = 0.62, c1 = G.c1, c2 = G.c2;
    K.box(x, y, z - 0.75, 2.4, 0.22, 0.42, c1, { soft: true }); K.box(x, y, z + 0.75, 2.4, 0.22, 0.42, c1, { soft: true });
    K.box(x - 1.2, y, z, 0.42, 0.22, 1.92, c1, { soft: true }); K.box(x + 1.2, y, z, 0.42, 0.22, 1.92, c1, { soft: true });
    K.box(x, y + 0.03, z - 0.75, 2.42, 0.08, 0.12, c2); K.box(x, y + 0.03, z + 0.75, 2.42, 0.08, 0.12, c2);
    K.box(x, y + 0.1, z + 0.78, 0.6, 0.34, 0.6, c2, { soft: true });
    K.box(x - 0.32, y - 0.05, z + 1.4, 0.32, 0.14, 1.0, c1, { ry: 0.35 }); K.box(x + 0.32, y - 0.05, z + 1.4, 0.32, 0.14, 1.0, c1, { ry: -0.35 });
    if (G.glow) K.box(x, y + 0.12, z + 0.78, 0.3, 0.2, 0.3, c2, { glow: 1 });
}

export function buildHub(wi, opts) {
    const Tw = hubFor(wi), Wd = WORLDS[wi] || WORLDS[0], P = PAL[Wd.id] || PAL.park, R = rng(wi * 97 + 11), bagList = [];
    const group = new T.Group(), signs = new Signs(4, 448, 152);
    // a kit per stretch: the valley, then each stage
    const S0 = new Kit(), P0 = new Kit({ glow: true }), stretchS = [S0], stretchP = [P0];
    const C = TERR[Wd.id] || TERR.park, low = opts.low;
    // ----- what lies round it -----
    const sea = new T.Mesh(new T.PlaneGeometry(7000, 7000).rotateX(-Math.PI / 2), seaMaterial(Wd, opts));
    sea.position.set(0, -8, -200); sea.renderOrder = 1; sea.frustumCulled = false;
    group.add(sea);
    // ----- the valley's floor: big sand-coloured tiles in two shades, grass along the foot of the terraces -----
    const Y = W.plaza, tile = 8;
    const sand = Wd.id === 'park' ? [0xe8cc94, 0xdcbc82] : [mixC(Wd.path, 0xffffff, 0.08), shade(Wd.path, 0.92)];
    // (the techno lobby's floor is a shader instead: techno.js)
    const techno = Wd.id === 'park';
    if (!techno) for (let x = Y.x0; x < Y.x1; x += tile) for (let z = Y.z0; z < Y.z1; z += tile) {
        const x1 = Math.min(Y.x1, x + tile), z1 = Math.min(Y.z1, z + tile);
        floorQuad(S0, x, x1, z, z1, 0, (Math.floor(x / tile) + Math.floor(z / tile)) & 1 ? sand[0] : sand[1]);
    }
    // the joints between the tiles (lines a hair above them)
    const jc = shade(sand[1], 0.86);
    if (!techno) {
    for (let x = Y.x0 + tile; x < Y.x1; x += tile) floorQuad(P0, x - 0.07, x + 0.07, Y.z0, Y.z1, 0.02, jc);
    for (let z = Y.z0 + tile; z < Y.z1; z += tile) floorQuad(P0, Y.x0, Y.x1, z - 0.07, z + 0.07, 0.02, jc);
    // grass along the foot of the walls
    floorQuad(P0, Y.x0, Y.x1, Y.z1 - 3, Y.z1, 0.04, Wd.floor);
    for (const sx of [-1, 1]) floorQuad(P0, sx < 0 ? Y.x0 : Y.x1 - 3, sx < 0 ? Y.x0 + 3 : Y.x1, Y.z0, Y.z1, 0.04, Wd.floor);
    for (const sx of [-1, 1]) floorQuad(P0, sx < 0 ? Y.x0 : 20, sx < 0 ? -20 : Y.x1, Y.z0, Y.z0 + 3, 0.04, Wd.floor);
    }
    // the way north: lighter tiles from the spawn to the Stages, a spawn pad
    floorQuad(P0, -6, 6, Y.z0, W.spawn.z, 0.05, techno ? 0x1c1c3c : mixC(sand[0], 0xffffff, 0.35));
    for (const sx of [-1, 1]) floorQuad(P0, sx * 6 - 0.3, sx * 6 + 0.3, Y.z0, W.spawn.z, 0.07, techno ? 0x22e8ff : 0xffffff, techno ? { glow: 1 } : undefined);
    ringQuads(P0, W.spawn.x, W.spawn.z, 2.2, 4.6, 0.08, 0x3ab4ff, 24); ringQuads(P0, W.spawn.x, W.spawn.z, 4.6, 5.4, 0.09, 0xffffff, 28);
    // ----- the terraces round the valley (open to the north, where the Stages go) -----
    terraceRun(S0, P0, Wd, true, Y.x0 - 3, Y.x1 + 3, Y.z1, 1, R, low, low ? 0 : 3.2, true);
    terraceRun(S0, P0, Wd, false, Y.z0 - 3, Y.z1, Y.x0, -1, R, low, low ? 0 : 3.2, true);
    terraceRun(S0, P0, Wd, false, Y.z0 - 3, Y.z1, Y.x1, 1, R, low, low ? 0 : 3.2, true);
    terraceRun(S0, P0, Wd, true, Y.x0 - 50, -W.halfW, Y.z0, -1, R, low, low ? 0 : 3.2, true);
    terraceRun(S0, P0, Wd, true, W.halfW, Y.x1 + 50, Y.z0, -1, R, low, low ? 0 : 3.2, true);
    void prisonWall; void banner; void fenceRun; void cliffSide; void stageArch;

    // ----- the way into the Stages: a great white frame, STAGES over it -----

    // ----- the Stages: a way between terraces, one after another -----
    const hw = W.halfW;
    for (let k = 0; k < WALLS_N; k++) {
        const Sk = new Kit(), Pk = new Kit({ glow: true }), A = Wd.walls[k], z = wallZ(k), z1 = k === 0 ? Y.z0 : wallZ(k - 1) - 0.01, z0 = k === WALLS_N - 1 ? northEnd - 2 : z;
        stretchS.push(Sk); stretchP.push(Pk);
        // the floor (tiles, like the valley's, tinted toward the stage's boss), the block under it down to the water
        Sk.box(0, -20, (z0 + z1) / 2, hw * 2, 40, z1 - z0, shade(C.b2, 0.85), { tile: 8 });
        if (!techno) for (let q = z0; q < z1 - 0.01; q += tile) for (let x = -hw; x < hw - 0.01; x += tile) floorQuad(Sk, x, Math.min(hw, x + tile), q, Math.min(z1, q + tile), 0.02, mixC((Math.floor(x / tile) + Math.floor(q / tile)) & 1 ? sand[0] : sand[1], A.c1, 0.08));
        for (const sx of [-1, 1]) terraceRun(Sk, Pk, Wd, false, z0, z1, sx * hw, sx, R, low, low ? 0 : 6.4, k > 0);
    }
    // the far end: a white frame, and through it the next world
    {
        const P9 = stretchP[stretchP.length - 1], z = endPortal.z, nextW = WORLDS[wi + 1], c1 = Wd.soft, c2 = Wd.soft2;
        whiteFrame(P9, 0, z, 10, 20, 3.4, R);
        const pe = portalMesh(19, 20, c1, c2); pe.position.set(0, 10, z); group.add(pe); group.userData.endP = pe;
        signs.add([big(nextW ? 'ON TO ' + nextW.name.toUpperCase() + '!' : 'THE END... FOR NOW', GOLD, 92, '#3a1a00')], 22, new V3(0, 28, z), false, 90);
    }
    // ----- the techno lobby: the dance floor, lasers off the terraces, searchlights, holo rings over the spawn -----
    const tech = techno ? buildTechno(group, {
        low, spawn: W.spawn, plaza: Y, canyon: { x0: -hw, x1: hw, z0: northEnd - 2, z1: Y.z0 },
        lasers: [[-40, 21.8, Y.z1 + 15, Math.PI], [0, 21.8, Y.z1 + 15, Math.PI], [40, 21.8, Y.z1 + 15, Math.PI], [Y.x0 - 15, 21.8, 62, Math.PI / 2], [Y.x0 - 15, 21.8, 102, Math.PI / 2], [Y.x1 + 15, 21.8, 62, -Math.PI / 2], [Y.x1 + 15, 21.8, 102, -Math.PI / 2]],
        search: [[-95, 30], [95, 30], [-70, 150], [70, 150], [0, 160]],
    }) : null;
    // ----- the gates and the bosses (their frames and mats go in each stretch's kit) -----
    const gates = new Gates(wi, group, (k) => stretchP[k + 1], low, (k) => stretchS[k + 1]);

    // ----- the Training Dummies: a raised terrace down the west side; each dummy on its own square platform, facing in -----
    {
        const x0 = -72, x1 = -51, zc = (Y.z0 + 2 + Y.z1 - 1) / 2, d = Y.z1 - Y.z0 - 3;
        S0.box((x0 + x1) / 2, 0.12, zc, x1 - x0, 0.24, d, 0xd8d0bc, { tile: 8 });
        P0.box(x1 - 0.3, 0.3, zc, 0.6, 0.6, d, 0x5a6a8a, { soft: true, tile: 8 });
        signs.add([big('TRAINING', LIME, 110, '#10300a'), { t: 'blast a crystal with energy for Power', c: '#ffffff', s: '#10300a', px: 40 }], 14, new V3(-62, 15, Y.z0 + 1.5), false, 200);
    }
    const postSigns = POSTS.map((c, i) => {
        const s = postSpot(i), k = postScale(i), r = BAG_R * k;
        // its platform: the dummy's colour, edged in the other, foot marks where the slots are
        // (a dark pad edged in the crystal's colour, glowing)
        P0.box(s.x + 1.4, 0.3, s.z, 9.4, 0.14, 7.2, c.c, { glow: 1 });
        P0.box(s.x + 1.4, 0.33, s.z, 8.8, 0.14, 6.6, 0x262840, { tile: 8 });
        P0.box(s.x + 6.05, 0.36, s.z, 0.3, 0.12, 7.2, c.c2); P0.box(s.x - 3.25, 0.36, s.z, 0.3, 0.12, 7.2, c.c2);
        const so = { x: 0, z: 0, ry: 0, tx: 0, ty: 0, tz: 0 };
        for (let q = 0; q < 3; q++) { bagStand(i, q, so); const L = loc(P0, so.x, so.z, so.ry + Math.PI); L(-0.45, 0.44, 0, 0.55, 0.05, 1.2, c.c2); L(0.45, 0.44, 0, 0.55, 0.05, 1.2, c.c2); }
        // the Training Crystal: a dark pedestal with a neon ring, a tall six-sided crystal floating over it in the stand's colour
        // (lit from inside), a halo of shards round it; you blast it with energy for Power
        {
            const H = DUMMY_H * k, pr = r * 0.8, cc = c.c, cl = mixC(c.c, 0xffffff, 0.55), dark = 0x22243a;
            stack(P0, s.x, s.z, [[pr * 1.7, 0.3, dark], [pr * 1.55, 0.75, dark], [pr * 1.2, 0.9, 0x343850], [pr * 0.9, 1.2, 0x343850]], 8, () => 0.5);
            ringQuads(P0, s.x, s.z, pr * 1.56, pr * 1.75, 0.78, cc, 16, { glow: 1 });
            ringQuads(P0, s.x, s.z, pr * 0.92, pr * 1.04, 1.22, cl, 12, { glow: 1 });
            const y0 = 1.7, h = H - 0.6;
            stack(P0, s.x, s.z, [[0.12, y0, cc], [pr * 0.95, y0 + h * 0.22, cc], [pr * 0.8, y0 + h * 0.72, cl], [0.1, y0 + h, 0xffffff]], 6, () => 0.5, 1, 1);
            // the shards round it, at two heights
            for (let j = 0; j < 6; j++) { const an = j / 6 * Math.PI * 2 + i, rr = pr * 1.7, yy = y0 + h * (j % 2 ? 0.35 : 0.65); P0.box(s.x + Math.cos(an) * rr, yy, s.z + Math.sin(an) * rr, 0.32, 0.7, 0.32, j % 2 ? cc : cl, { glow: 1, ry: an, rz: 0.4 }); }
        }
        bagList.push({ x: s.x, z: s.z, k, c: c.c, c2: c.c2, post: i });
        // over it: how much it multiplies your Power, and what it takes (FREE, a Rebirth count, or Energy); once you have it, its name
        const free = !c.gems && !c.reb, need = c.gems ? String(c.gems) : c.reb + (c.reb > 1 ? ' REBIRTHS' : ' REBIRTH');
        const lines = (open) => [big('x' + c.mult + ' Power', i < 6 ? LIME : PINK, 76, '#10300a'), free ? big('FREE', WHITE, 60, '#10300a') : open ? { t: c.name, c: '#ffffff', s: '#1a1030', px: 40 } : big(need, c.gems ? AQUA : RED, 60, '#3a0a10', c.gems ? 'bolt' : undefined)];
        const name = signs.add(lines(free), 7.6, new V3(s.x, DUMMY_H * k + 2.8, s.z), false, 80);
        return { name, lines, i, open: null };
    });
    setRacks([]);
    // ----- the Belts: a long stone platform down the east side, every belt lying on its red pad, its name and price over it -----
    {
        const x0 = 57, x1 = 66, z0 = beltSpot(BELT_N - 1).z - 3, z1 = beltSpot(0).z + 3;
        S0.box((x0 + x1) / 2, 0.14, (z0 + z1) / 2, x1 - x0, 0.28, z1 - z0, 0xd8d4c8, { tile: 8 });
        for (const [x, z, sx, sz] of [[x0 + 0.3, (z0 + z1) / 2, 0.6, z1 - z0], [x1 - 0.3, (z0 + z1) / 2, 0.6, z1 - z0], [(x0 + x1) / 2, z0 + 0.3, x1 - x0, 0.6], [(x0 + x1) / 2, z1 - 0.3, x1 - x0, 0.6]]) P0.box(x, 0.36, z, sx, 0.5, sz, 0x5a6a8a, { soft: true, tile: 8 });
        signs.add([big('BELTS', GOLD, 120, '#3a1a00'), { t: 'walk onto the next one to buy it', c: '#ffffff', s: '#3a1a00', px: 40 }], 13, new V3(61.5, 15, Y.z0 + 3), false, 200);
    }
    const beltSigns = GLOVES.map((G, i) => {
        const s = beltSpot(i);
        P0.box(s.x, 0.34, s.z, 3.3, 0.14, 3.3, 0x8a1a1e, { soft: true });
        P0.box(s.x, 0.4, s.z, 3.0, 0.14, 3.0, 0xd8282e, { tile: 8 });
        beltProp(P0, s.x, s.z, G);
        const lines = (st) => [{ t: G.name, c: '#ffffff', s: '#1a1030', px: 44 }, big('x' + fmt(beltMult(G)), GOLD, 64, '#3a1a00'), st === 2 ? big('EQUIPPED', LIME, 52, '#10300a') : st === 1 ? big('OWNED', WHITE, 52, '#1a1030') : big(fmt(G.wins), GOLD, 52, '#3a1a00', 'crown')];
        return { name: signs.add(lines(0), 3.7, new V3(s.x, 4.3, s.z), false, 60), lines, st: -1 };
    });
    // ----- the Eggs: each on a stone pedestal in front of the leaderboards, its price over it -----
    const eggList = EGGS.map((J, i) => {
        const s = jbSpot(i), r = 1.9 + i * 0.07;
        stack(P0, s.x, s.z, [[2.9, 0.02, 0xb8b0a0], [2.8, 0.7, 0xd8d0c0], [2.3, 0.8, 0xe8e0d0], [2.0, 1.6, 0xd8d0c0], [2.4, 1.7, J.c1], [2.3, 1.9, shade(J.c1, 0.8)]], 12, () => 0.5);
        signs.add([big(J.name, WHITE, 60, '#1a1030'), big(fmt(J.wins) + ' WINS', GOLD, 56, '#3a1a00', 'crown')], 6.2, new V3(s.x, 1.9 + r * 2.6 + 2.2, s.z), false, 70);
        return { x: s.x, y: 1.9 + r * 1.3, z: s.z, r, c1: J.c1, c2: J.c2, c3: J.c3 };
    });
    const eggs = eggMesh(eggList, low, group);
    // ----- the worlds portal and the Ascend gate: smaller white frames, a swirl in each -----
    whiteFrame(P0, worldsPortal.x, worldsPortal.z, 7, 16, 3.2, R);
    const pw = portalMesh(14, 16, 0x4ac8ff, 0x8aff8a); pw.position.set(worldsPortal.x, 8, worldsPortal.z); group.add(pw);
    signs.add([big('WORLDS', AQUA, 118, '#0a2050')], 11, new V3(worldsPortal.x, 23.6, worldsPortal.z), false, 170);
    whiteFrame(P0, ascendGate.x, ascendGate.z, 7, 16, 3.2, R);
    const pg = portalMesh(14, 16, 0xb45aff, 0xffe24a); pg.position.set(ascendGate.x, 8, ascendGate.z); group.add(pg);
    signs.add([big('ASCEND', PINK, 112, '#2a0a3a'), { t: 'trade Rebirths for Essence', c: '#ffffff', s: '#2a0a3a', px: 40 }], 12, new V3(ascendGate.x, 23.8, ascendGate.z), false, 170);
    // ----- the leaderboards: yellow frames on posts, facing north up the valley -----
    const BT = [boardTexture('MOST WINS'), boardTexture('MOST POWER'), boardTexture('MOST REBIRTHS')], boardPlanes = [];
    boards.forEach((bd, i) => {
        S0.box(bd.x, 8.5, bd.z + 0.2, 24, 15, 1.4, 0x2a2018, { tile: 8 });
        for (const [x, y, sx, sy] of [[0, 16.2, 25.6, 1.4], [0, 1.0, 25.6, 1.4], [-12.4, 8.6, 1.4, 16.6], [12.4, 8.6, 1.4, 16.6]]) P0.box(bd.x + x, y, bd.z - 0.3, sx, sy, 1.6, 0xffc21e, { soft: true });
        for (const e of [-1, 1]) P0.box(bd.x + e * 10, 0.2, bd.z, 3, 0.4, 3, 0x6a5a48, { soft: true });
        const pl = new T.Mesh(new T.PlaneGeometry(23, 14), new T.MeshBasicMaterial({ map: BT[i].t, toneMapped: false }));
        pl.position.set(bd.x, 8.6, bd.z - 0.6);
        pl.rotation.y = Math.PI;
        group.add(pl); boardPlanes.push(pl);
        drawBoard(BT[i], []);
    });
    clouds(Wd);
    const farK = new Kit({ glow: true });
    horizon(Wd, farK, rng(wi * 41 + 5));
    stretchP.push(farK);
    // ----- build it -----
    // (no punching bags: nothing is built for them, no shader, no draw; what the game still calls on them does nothing)
    const bags = { hit() {}, lock() {}, dispose() {}, geometry: { dispose() {} }, material: { dispose() {} }, depthMat: { dispose() {} } };
    bags.postIdx = {};
    bagList.forEach((L, i) => { if (L.post !== undefined) bags.postIdx[L.post] = i; });
    buildBlobs(group, () => Math.random());
    const studMesh = batchKits(stretchS, studVCMaterial(), true);
    if (studMesh) group.add(studMesh);
    const propMesh = batchKits(stretchP, glowVCMaterial(CU.uNow), true);
    if (propMesh) group.add(propMesh);
    // the signs round the valley now; the ones down the Stages a moment after
    signs.build(group, new V3(W.spawn.x, 10, W.spawn.z - 20), 150);
    let gone = false;
    // nothing here moves as a whole: its matrices are worked out once, not every frame
    group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
    for (const b of gates.bosses) b.root.traverse((o) => { o.matrixAutoUpdate = true; });
    for (const p of gates.plates) p.matrixAutoUpdate = true;
    for (const p of gates.frameSigns) p.matrixAutoUpdate = true;
    group.updateMatrixWorld(true);
    scene.add(group);
    // ----- prompts: the portal, the gate, a boss, an Egg, the next Belt, a dummy with a price -----
    const PR = [];
    PR.push({ pos: new V3(worldsPortal.x, 0, worldsPortal.z), r: worldsPortal.r, label: () => 'Worlds', act: () => opts.worlds(), zone: 'world' });
    PR.push({ pos: new V3(ascendGate.x, 0, ascendGate.z), r: ascendGate.r, label: () => 'Ascend', act: () => opts.ascend(), zone: 'world' });
    // a boss you can fight (beaten before, or the next): stand on its mat
    for (let k = 0; k < WALLS_N; k++) { const b = bossAt(k), B = Wd.walls[k]; PR.push({ pos: new V3(b.x, 0, b.z + 9), r: 8.5, label: () => 'Fight ' + B.name, act: () => opts.fight(k), zone: 'world', on: () => k <= gates.next && !gates.isDead(k) && opts.canFight() }); }
    EGGS.forEach((J, i) => { const s = jbSpot(i); PR.push({ pos: new V3(s.x, 0, s.z), r: JB_R + 1.4, label: () => J.name, act: () => opts.egg(i), zone: 'world' }); });
    GLOVES.forEach((G, i) => { const s = beltSpot(i); PR.push({ pos: new V3(s.x, 0, s.z), r: BELT_R + 0.6, label: () => 'Buy the ' + G.name + ' (' + fmt(G.wins) + ' Wins)', act: () => opts.belt(i), zone: 'world', on: () => opts.beltNext() === i }); });
    for (const v of postSigns) { const s = postSpot(v.i), c = POSTS[v.i]; if (c.gems) PR.push({ pos: new V3(s.x + 4.8, 0, s.z), r: POST_R, label: () => 'Unlock the ' + c.name + ' (' + c.gems + ' Energy)', act: () => opts.post(v.i), zone: 'world', on: () => !v.open }); }
    prompts.length = 0; prompts.push(...PR);
    const view = {
        // the far walls' faces and the far signs, painted in idle moments (main.js calls it once you're playing)
        async paintRest() { if (gone) return; await signs.rest(idleMoment); },
        T: Tw, w: wi, group, sea, bags, signs, gates,
        setBoards(m) { drawBoard(BT[0], m.wins || []); drawBoard(BT[1], m.power || []); drawBoard(BT[2], m.rebirths || []); },
        // what you've got: which Training Dummies are open, which belts you own and wear
        setProgress(p, postOpenFn) {
            for (const v of postSigns) {
                const open = postOpenFn(p, v.i);
                if (open !== v.open) { v.open = open; signs.set(v.name, v.lines(open)); bags.lock(v.i, !open); }
            }
            const g = p.glove || 0;
            beltSigns.forEach((v, i) => { const st = i === g ? 2 : i < g ? 1 : 0; if (st !== v.st) { v.st = st; signs.set(v.name, v.lines(st)); } });
        },
        update() { /* the shaders do the rest */ },
        // the room you're in: the stretches far past its shut doors aren't drawn, nor the valley's lasers from deep in the Stages
        setCell(c) {
            for (const m of [studMesh, propMesh]) { const u = m && m.userData.cull; if (u) { u.lo = c === null ? -Infinity : c - (low ? 1 : 2); u.hi = c === null ? Infinity : c + (low ? 2 : 4); } } // (null: everything, for the tests)
            if (tech) tech.setNear(c === null || c < 2);
        },
        // a clash: the whole world hidden (gates.solo keeps its boss), then put back as it was
        cinema(on) { for (const c of group.children) { if (on) { if (c.userData.cv === undefined) { c.userData.cv = c.visible; c.visible = false; } } else if (c.userData.cv !== undefined) { c.visible = c.userData.cv; delete c.userData.cv; } } },
        dispose() {
            releaseBlobs(group);
            signs.dispose();
            gone = true;
            gates.dispose();
            if (tech) tech.dispose();
            bags.geometry.dispose(); bags.material.dispose(); bags.depthMat.dispose(); bags.dispose(); setRacks([]);
            eggs.geometry.dispose(); eggs.material.dispose(); eggs.dispose();
            sea.geometry.dispose(); sea.material.dispose();
            if (studMesh) (studMesh.isBatchedMesh ? studMesh.dispose() : studMesh.geometry.dispose());
            if (propMesh) (propMesh.isBatchedMesh ? propMesh.dispose() : propMesh.geometry.dispose());
            for (const b of BT) b.t.dispose();
            for (const pl of boardPlanes) { pl.geometry.dispose(); pl.material.dispose(); }
            pw.geometry.dispose(); pw.material.dispose(); pg.geometry.dispose(); pg.material.dispose();
            if (group.userData.endP) { group.userData.endP.geometry.dispose(); group.userData.endP.material.dispose(); }
            scene.remove(group);
        },
    };
    return view;
}
