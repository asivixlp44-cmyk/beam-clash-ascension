// A beam clash on screen: a scene of its own. The world goes away; you and the boss face each other side on against deep space
// (stars, a nebula), on a glowing floor; your beam and the boss's meet in a ball of energy, lightning crackling round it, that slides
// toward whoever is losing. Over it the HUD: TAP! up top, both names over a big bar near the bottom, GET READY under it, the clock,
// a big TAP button with a tapping hand.
// main.js runs the clash (the server counts it): this only draws what it's told.
import { T, V3, scene } from './engine.js';
import { CU } from './clock.js';
import { fmt } from '../../shared/config.js';

export const MY_BEAM = 0x4ac8ff;
const UP = new V3(0, 1, 0);

function beamMaterial(core) {
    return new T.ShaderMaterial({
        uniforms: { uNow: CU.uNow, uCol: { value: new T.Color(MY_BEAM) }, uCore: { value: core ? 1 : 0 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uNow; uniform vec3 uCol; uniform float uCore; varying vec2 vUv;
            void main() {
                float ring = abs(vUv.x * 2.0 - 1.0);
                float wave = 0.75 + 0.25 * sin(vUv.y * 60.0 - uNow * 40.0 + vUv.x * 12.0);
                float a = uCore > 0.5 ? 0.95 : (0.55 * wave);
                vec3 c = uCore > 0.5 ? mix(vec3(1.0), uCol, 0.25) : uCol * (1.1 + 0.3 * wave);
                gl_FragColor = vec4(c, a * (1.0 - smoothstep(0.92, 1.0, vUv.y) * 0.0));
                #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    });
}
function glowMaterial(c) {
    return new T.ShaderMaterial({
        uniforms: { uCol: { value: new T.Color(c) }, uNow: CU.uNow },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 uCol; uniform float uNow; varying vec2 vUv;
            void main() {
                vec2 p = vUv * 2.0 - 1.0; float r = length(p), ang = atan(p.y, p.x);
                float rays = 0.5 + 0.5 * sin(ang * 9.0 + uNow * 6.0);
                float a = smoothstep(1.0, 0.0, r) * (0.55 + 0.45 * rays * smoothstep(0.15, 0.8, r)) + smoothstep(0.35, 0.0, r);
                gl_FragColor = vec4(mix(uCol, vec3(1.0), smoothstep(0.45, 0.0, r)), a);
                #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    });
}

// the backdrop: an inside-out sphere of deep blue space round the fight, stars twinkling, a nebula drifting
function spaceMaterial() {
    return new T.ShaderMaterial({
        uniforms: { uNow: CU.uNow },
        vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uNow; varying vec3 vD;
            float h(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
            float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
                return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
            void main() {
                vec3 d = normalize(vD);
                vec3 c = mix(vec3(0.02, 0.04, 0.16), vec3(0.06, 0.12, 0.38), smoothstep(-0.4, 0.6, d.y));
                float neb = n3(d * 3.0 + vec3(uNow * 0.02, 0.0, 0.0)) * 0.6 + n3(d * 7.0) * 0.4;
                c += vec3(0.25, 0.1, 0.55) * smoothstep(0.55, 0.95, neb) * 0.7 + vec3(0.05, 0.25, 0.6) * smoothstep(0.4, 0.8, n3(d * 2.0 + 5.0)) * 0.35;
                vec3 g = floor(d * 160.0); float st = h(g);
                if (st > 0.985) { float tw = 0.6 + 0.4 * sin(uNow * (2.0 + st * 6.0) + st * 40.0); vec3 fp = fract(d * 160.0) - 0.5; c += vec3(0.9, 0.95, 1.0) * tw * smoothstep(0.32, 0.0, length(fp)); }
                gl_FragColor = vec4(c, 1.0);
                #include <colorspace_fragment>
            }`,
        side: T.BackSide,
    });
}
// the floor they stand on: dark, a grid glowing faintly, rings of light round the middle
function floorMaterial() {
    return new T.ShaderMaterial({
        uniforms: { uNow: CU.uNow },
        vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uNow; varying vec2 vP;
            void main() {
                float r = length(vP);
                vec2 g = abs(fract(vP / 4.0) - 0.5);
                float grid = smoothstep(0.47, 0.5, max(g.x, g.y));
                float ring = smoothstep(0.6, 0.0, abs(fract(r / 9.0 - uNow * 0.25) - 0.5) * 9.0);
                vec3 c = vec3(0.03, 0.06, 0.2) + vec3(0.2, 0.5, 1.0) * (grid * 0.35 + ring * 0.25);
                float a = smoothstep(60.0, 24.0, r);
                gl_FragColor = vec4(c, a);
                #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false,
    });
}

class Beam {
    constructor(group) {
        const g = new T.CylinderGeometry(1, 1, 1, 14, 1, true).translate(0, 0.5, 0);
        this.outer = new T.Mesh(g, beamMaterial(false)); this.core = new T.Mesh(g, beamMaterial(true));
        this.outer.frustumCulled = false; this.core.frustumCulled = false; this.outer.renderOrder = 5; this.core.renderOrder = 6;
        group.add(this.outer, this.core);
        this.g = g;
    }
    color(c) { this.outer.material.uniforms.uCol.value.setHex(c); this.core.material.uniforms.uCol.value.setHex(c); }
    set(a, b, r, t) {
        const d = new V3().subVectors(b, a), L = Math.max(0.01, d.length());
        const q = new T.Quaternion().setFromUnitVectors(UP, d.normalize());
        const w = r * (1 + Math.sin(t * 31) * 0.08);
        for (const [m, k] of [[this.outer, 1], [this.core, 0.42]]) { m.position.copy(a); m.quaternion.copy(q); m.scale.set(w * k, L, w * k); }
    }
    show(on) { this.outer.visible = on; this.core.visible = on; }
    dispose() { this.g.dispose(); this.outer.material.dispose(); this.core.material.dispose(); }
}

const CSS = `
#clashHud{position:fixed;inset:0;pointer-events:none;z-index:40;font-family:var(--font,Fredoka,sans-serif);color:#fff}
#clashHud[hidden]{display:none}
#clashHud .ctop{position:absolute;left:50%;bottom:max(54px,calc(env(safe-area-inset-bottom) + 44px));transform:translateX(-50%);width:min(820px,calc(100vw - 2 * clamp(120px,22vw,170px) - 90px));text-align:center}
#clashHud .names{display:flex;justify-content:space-between;align-items:flex-end;font-weight:700;font-size:clamp(15px,2.3vw,22px);text-shadow:0 2px 0 #0008,0 0 6px #000a;margin-bottom:6px}
#clashHud .names small{display:block;font-size:.72em;opacity:.9}
#clashHud .names .me{color:#bfefff;text-align:left}#clashHud .names .them{text-align:right}
#clashHud .vs{font-family:var(--chunky,'Luckiest Guy',sans-serif);font-size:1.4em;color:#ffe24a}
#clashHud .bar{position:relative;height:42px;border-radius:12px;background:#0a0f20;border:4px solid #fff;overflow:hidden;box-shadow:0 5px 0 #0008,0 0 24px #4ac8ff66}
#clashHud .bar .mine{position:absolute;left:0;top:0;bottom:0;width:50%;background:linear-gradient(#8ae4ff,#2a8aff);transition:width .08s linear}
#clashHud .bar .theirs{position:absolute;right:0;top:0;bottom:0;width:50%;background:linear-gradient(#ff9a8a,#e8343a);transition:width .08s linear}
#clashHud .bar .mid{position:absolute;top:-4px;bottom:-4px;width:10px;margin-left:-5px;left:50%;background:#fff;border-radius:6px;box-shadow:0 0 14px 4px #fff;transition:left .08s linear}
#clashHud .ready{margin-top:6px;font-family:var(--chunky,'Luckiest Guy',sans-serif);font-size:clamp(20px,3vw,34px);color:#fff;text-shadow:0 3px 0 #000a;min-height:1.2em}
#clashHud .clock{position:absolute;left:50%;transform:translateX(-50%);top:-4.2em;font-family:var(--chunky,'Luckiest Guy',sans-serif);font-size:clamp(18px,2.6vw,26px);text-shadow:0 3px 0 #000a}
#clashHud .big{position:absolute;left:50%;top:16%;transform:translate(-50%,-50%);font-family:var(--chunky,'Luckiest Guy',sans-serif);font-size:clamp(44px,9vw,96px);color:#ffe24a;-webkit-text-stroke:3px #3a1a00;text-shadow:0 6px 0 #3a1a00;white-space:nowrap;transition:transform .12s}
#clashHud .big.pulse{animation:cpulse .5s ease-in-out infinite alternate}
@keyframes cpulse{from{transform:translate(-50%,-50%) scale(1)}to{transform:translate(-50%,-50%) scale(1.12)}}
#clashHud .tap{pointer-events:auto;position:absolute;left:50%;bottom:max(40px,calc(env(safe-area-inset-bottom) + 30px));transform:translateX(-50%);width:clamp(120px,22vw,170px);height:clamp(120px,22vw,170px);border-radius:50%;border:5px solid #fff;background:radial-gradient(circle at 40% 35%,#9aeaff,#2a8aff 60%,#1a4ab8);color:#fff;font-family:var(--chunky,'Luckiest Guy',sans-serif);font-size:clamp(30px,5vw,44px);text-shadow:0 3px 0 #0a2a6a;box-shadow:0 8px 0 #0a2a6a,0 0 30px #4ac8ffaa;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none}
#clashHud .tap:active,#clashHud .tap.on{transform:translateX(-50%) translateY(5px) scale(.96);box-shadow:0 3px 0 #0a2a6a,0 0 40px #4ac8ff}
/* (the toasts go up under TAP!; the TAP button off to the right of the bar, a hand tapping on it) */
body.inclash #toasts{top:calc(env(safe-area-inset-top,0px) + 30%)!important;bottom:auto!important}
#clashHud .big{top:max(17%,calc(env(safe-area-inset-top) + 70px))}
#clashHud .tap{left:auto;right:max(28px,env(safe-area-inset-right));bottom:max(40px,calc(env(safe-area-inset-bottom) + 30px));transform:none}
#clashHud .tap:active,#clashHud .tap.on{transform:translateY(5px) scale(.96)}
#clashHud .tap::after{content:'';position:absolute;right:-6%;bottom:-14%;width:46%;height:46%;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 48'%3E%3Cpath d='M14 4c2.5 0 4 1.8 4 4v13l2-1c2-1 4 0 4.6 1.6 1.8-.8 3.8 0 4.4 1.8 2-.6 4 .6 4.4 2.6L34 38c-.6 4.6-4 8-9 8h-6c-3 0-5.4-1.4-7-3.8L4.6 32c-1.2-2 .2-4.4 2.4-4.4 1.2 0 2.2.6 3 1.4l0-21c0-2.2 1.6-4 4-4z' fill='%23fff' stroke='%230a2a6a' stroke-width='3' stroke-linejoin='round'/%3E%3C/svg%3E") center/contain no-repeat;animation:tapHand .5s ease-in-out infinite alternate;pointer-events:none}
@keyframes tapHand{from{transform:translate(0,0)}to{transform:translate(-8%,-10%) scale(.92)}}
@media (max-aspect-ratio:1/1){#clashHud .hint{display:none}#clashHud .ctop{width:92vw;bottom:max(178px,calc(env(safe-area-inset-bottom) + 168px),calc(clamp(120px,22vw,170px) + 44px))}#clashHud .tap{right:50%;margin-right:clamp(-85px,-11vw,-60px);bottom:max(26px,calc(env(safe-area-inset-bottom) + 18px))}#clashHud .tap:active,#clashHud .tap.on{transform:translateY(5px) scale(.96)}}
/* a phone on its side: a slimmer bar, narrow enough to leave the Bloxity corner free, and the TAP button off to the right */
@media (max-height:500px){#clashHud .ctop{bottom:max(10px,env(safe-area-inset-bottom));width:min(560px,58vw)}#clashHud .ready{font-size:18px;margin-top:2px}#clashHud .names{font-size:14px;margin-bottom:3px}#clashHud .bar{height:20px;border-width:2px}#clashHud .clock{font-size:16px;margin-top:3px}
body.inclash #toasts{top:calc(env(safe-area-inset-top,0px) + 30%)!important}#clashHud .big{top:max(12%,calc(env(safe-area-inset-top) + 40px));font-size:clamp(28px,10vh,48px)}
#clashHud .tap{left:auto;right:max(24px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));transform:none;width:96px;height:96px;font-size:26px}#clashHud .tap:active,#clashHud .tap.on{transform:translateY(4px) scale(.96)}#clashHud .hint{display:none}}
#clashHud .hint{position:absolute;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);font-size:14px;opacity:.85;text-shadow:0 2px 0 #000a;white-space:nowrap}
`;

export class ClashView {
    constructor(onTap) {
        this.group = new T.Group(); this.group.visible = false;
        scene.add(this.group);
        this.mine = new Beam(this.group); this.theirs = new Beam(this.group);
        const pg = new T.PlaneGeometry(1, 1);
        this.ball = new T.Mesh(pg, glowMaterial(0xffffff)); this.ball.renderOrder = 7; this.ball.frustumCulled = false;
        this.glowA = new T.Mesh(pg, glowMaterial(MY_BEAM)); this.glowB = new T.Mesh(pg, glowMaterial(0xffffff));
        for (const m of [this.glowA, this.glowB]) { m.renderOrder = 7; m.frustumCulled = false; }
        this.group.add(this.ball, this.glowA, this.glowB);
        this.pg = pg;
        // the scene of its own: space round it, a floor under it (placed by stage())
        this.stageG = new T.Group(); this.stageG.visible = false; scene.add(this.stageG);
        this.sky = new T.Mesh(new T.SphereGeometry(110, 32, 16), spaceMaterial()); this.sky.renderOrder = -5; this.sky.frustumCulled = false;
        this.floor = new T.Mesh(new T.CircleGeometry(60, 48).rotateX(-Math.PI / 2), floorMaterial()); this.floor.renderOrder = -4; this.floor.position.y = 0.05;
        this.stageG.add(this.sky, this.floor);
        // lightning round where the beams meet: a few jagged bolts, redrawn every few frames
        this.boltN = 6; this.boltSeg = 7;
        const bp = new Float32Array(this.boltN * this.boltSeg * 2 * 3);
        this.boltGeo = new T.BufferGeometry(); this.boltGeo.setAttribute('position', new T.BufferAttribute(bp, 3).setUsage(T.DynamicDrawUsage));
        this.bolts = new T.LineSegments(this.boltGeo, new T.LineBasicMaterial({ color: 0xe8f8ff, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false }));
        this.bolts.frustumCulled = false; this.bolts.renderOrder = 8; this.group.add(this.bolts); this.boltAt = 0;
        const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
        const el = document.createElement('div');
        el.id = 'clashHud'; el.hidden = true;
        el.innerHTML = `<div class="ctop"><div class="names"><div class="me"><span class="n1">You</span><small class="p1"></small></div><div class="vs">VS</div><div class="them"><span class="n2"></span><small class="p2"></small></div></div>
            <div class="bar"><div class="mine"></div><div class="theirs"></div><div class="mid"></div></div><div class="ready"></div><div class="clock"></div></div>
            <div class="big"></div><button class="tap" type="button">TAP!</button><div class="hint"></div>`;
        document.body.appendChild(el);
        this.el = el;
        this.q = (s) => el.querySelector(s);
        const tap = this.q('.tap');
        tap.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); tap.classList.add('on'); onTap(); });
        const off = () => tap.classList.remove('on');
        tap.addEventListener('pointerup', off); tap.addEventListener('pointercancel', off); tap.addEventListener('pointerleave', off);
        this.bigTxt = ''; this.barShown = 2; this.clockShown = -1;
    }
    open(o) {
        this.theirs.color(o.c3); this.glowB.material.uniforms.uCol.value.setHex(o.c3);
        this.q('.n1').textContent = o.myName || 'You'; this.q('.p1').textContent = '⚡ ' + fmt(o.mine);
        this.q('.n2').textContent = o.name; this.q('.p2').textContent = '⚡ ' + fmt(o.theirs);
        this.q('.theirs').style.background = 'linear-gradient(' + hex(o.c3, 1.25) + ',' + hex(o.c3, 0.8) + ')';
        this.q('.hint').textContent = o.touch ? 'Tap as fast as you can!' : 'Click, or press SPACE / F, as fast as you can!';
        this.el.hidden = false; this.group.visible = true;
        this.setBar(0); this.setBig('GET READY!', false); this.clockShown = -1;
    }
    close() { this.el.hidden = true; this.group.visible = false; this.stageG.visible = false; this.setBig('', false); }
    // the scene of its own, round (x, z): the floor the fighters stand on is the world's (y 0), the floor's middle there
    stage(x, z) { this.sky.position.set(x, 0, z); this.floor.position.set(x, 0.06, z); this.stageG.visible = true; }
    setReady(t) { if (t === this.readyTxt) return; this.readyTxt = t; this.q('.ready').textContent = t; }
    setBig(t, pulse) { if (t === this.bigTxt) return; this.bigTxt = t; const b = this.q('.big'); b.textContent = t; b.classList.toggle('pulse', !!pulse); }
    setBar(bar) {
        const v = Math.round(Math.max(-1, Math.min(1, bar)) * 200) / 200;
        if (v === this.barShown) return;
        this.barShown = v;
        const p = (v + 1) * 50;
        this.q('.mine').style.width = p + '%'; this.q('.theirs').style.width = (100 - p) + '%'; this.q('.mid').style.left = p + '%';
    }
    setClock(s) { if (s === this.clockShown) return; this.clockShown = s; this.q('.clock').textContent = s >= 0 ? '⏱ ' + s : ''; }
    // a: your hands, b: the boss's, bar -1..1, firing: both beams out
    draw(a, b, bar, firing, t, camPos) {
        this.mine.show(firing); this.theirs.show(firing);
        const k = (Math.max(-1, Math.min(1, bar)) + 1) / 2, meet = new V3().lerpVectors(a, b, 0.1 + 0.8 * k);
        if (firing) { this.mine.set(a, meet, 0.95, t); this.theirs.set(b, meet, 1.05, t + 1); }
        const s = firing ? 5.2 + Math.sin(t * 25) * 0.6 : 0;
        const face = (m, p, size) => { m.position.copy(p); m.lookAt(camPos); m.scale.setScalar(size); m.visible = size > 0.01; };
        face(this.ball, meet, s * 1.25);
        this.bolts.visible = firing;
        if (firing && t - this.boltAt > 0.05) {
            this.boltAt = t;
            const p = this.boltGeo.attributes.position.array, R = Math.random;
            let i = 0;
            for (let b = 0; b < this.boltN; b++) {
                const ang = R() * Math.PI * 2, el = (R() - 0.5) * 2.4, L = 4 + R() * 5;
                const dx = Math.cos(ang) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(ang) * Math.cos(el);
                let px = meet.x, py = meet.y, pz = meet.z;
                for (let k = 0; k < this.boltSeg; k++) {
                    const f = L / this.boltSeg, j = 0.9;
                    const nx = px + dx * f + (R() - 0.5) * j, ny = py + dy * f + (R() - 0.5) * j, nz = pz + dz * f + (R() - 0.5) * j;
                    p[i++] = px; p[i++] = py; p[i++] = pz; p[i++] = nx; p[i++] = ny; p[i++] = nz;
                    px = nx; py = ny; pz = nz;
                }
            }
            this.boltGeo.attributes.position.needsUpdate = true;
        }
        // charging: a glow gathering at each fighter's hands
        const cs = firing ? 2.6 : 1.4 + Math.sin(t * 14) * 0.3 + (t % 1) * 0.6;
        face(this.glowA, a, cs); face(this.glowB, b, cs * 1.15);
        return meet;
    }
    dispose() { this.mine.dispose(); this.theirs.dispose(); this.pg.dispose(); this.boltGeo.dispose(); this.bolts.material.dispose(); for (const m of [this.sky, this.floor]) { m.geometry.dispose(); m.material.dispose(); } this.el.remove(); scene.remove(this.group); scene.remove(this.stageG); }
}
const hex = (c, k) => '#' + new T.Color(c).multiplyScalar(k).getHexString();
