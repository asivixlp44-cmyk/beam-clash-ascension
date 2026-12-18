// Training: every click throws a ball of energy from your hands. It flies to the Training Crystal you're at (or a little way ahead of you,
// with none), a short streak of light behind it, and bursts there in sparks and a ring. A Mega Blast is a big gold one.
// Pooled: two instanced meshes (a white-hot core, a coloured halo round it) and a third for the streaks; nothing made while playing.
import { T, V3, scene } from './engine.js';
import * as FX from './fx.js';

const MAX = 48;
const shots = [];
let core = null, halo = null, tail = null;
const m4 = new T.Matrix4(), q = new T.Quaternion(), sv = new V3(), pv = new V3(), dv = new V3(), cc = new T.Color(), UP = new V3(0, 1, 0);

function build() {
    if (core) return;
    const sph = new T.SphereGeometry(1, 12, 10);
    core = new T.InstancedMesh(sph, new T.MeshBasicMaterial({ color: 0xffffff, fog: false }), MAX);
    halo = new T.InstancedMesh(sph, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false, fog: false }), MAX);
    // a streak: a cone lying along +y, its wide end at the ball
    const cone = new T.ConeGeometry(1, 1, 10, 1, true).rotateX(Math.PI).translate(0, -0.5, 0);
    tail = new T.InstancedMesh(cone, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, fog: false }), MAX);
    for (const m of [core, halo, tail]) { m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.renderOrder = 6; scene.add(m); }
    halo.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    tail.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
}
// from, to: where it leaves your hands and where it lands; color: its halo; mega: the big one; hit: whether it hits a crystal
export function kiBlast(from, to, color, mega, hit) {
    build();
    if (shots.length >= MAX) shots.shift();
    const d = from.distanceTo(to);
    FX.popSpark(from, color);
    shots.push({ a: from.clone(), b: to.clone(), t: 0, dur: Math.max(0.16, Math.min(0.3, d / (mega ? 40 : 55))), c: new T.Color(color), r: mega ? 0.95 : 0.55, mega: !!mega, hit: !!hit });
}
export function kiWarm() { build(); for (const m of [core, halo, tail]) { m.setMatrixAt(0, m4.makeTranslation(0, -80, 0)); if (m.instanceColor) m.setColorAt(0, cc.set(0xffffff)); m.count = 1; m.visible = true; m.instanceMatrix.needsUpdate = true; } }

export function updateKi(dt) {
    if (!core) return;
    let n = 0;
    for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.t += dt;
        const u = Math.min(1, s.t / s.dur);
        if (u >= 1) {
            // it lands: sparks in its colour and white, a ring, a flash of light
            FX.popSpark(s.b, s.c.getHex());
            if (s.hit || s.mega) FX.ring(s.b, s.c.getHex(), s.mega ? 6 : 2.6, s.mega ? 0.5 : 0.3, dv.subVectors(s.a, s.b).normalize());
            if (s.mega) FX.slapBurst(pv.copy(s.b).setY(s.b.y - 2.6), s.c.getHex(), 1.2);
            shots.splice(i, 1);
            continue;
        }
    }
    for (const s of shots) {
        const u = Math.min(1, s.t / s.dur);
        pv.lerpVectors(s.a, s.b, u);
        // (a little arc up and a wobble, so it reads as thrown)
        pv.y += Math.sin(u * Math.PI) * 0.35;
        const pulse = 1 + Math.sin(s.t * 60) * 0.08, grow = Math.min(1, s.t / 0.04);
        const r = s.r * pulse * (0.4 + 0.6 * grow);
        m4.compose(pv, q.identity(), sv.set(r * 0.55, r * 0.55, r * 0.55)); core.setMatrixAt(n, m4);
        m4.compose(pv, q.identity(), sv.set(r, r, r)); halo.setMatrixAt(n, m4); halo.setColorAt(n, cc.copy(s.c).multiplyScalar(1.3));
        // the streak behind: along the way it came, as long as it has flown (up to 3.5)
        dv.subVectors(s.b, s.a).normalize();
        const len = Math.min(3.5, s.a.distanceTo(pv));
        q.setFromUnitVectors(UP, dv);
        m4.compose(pv, q, sv.set(r * 0.8, Math.max(0.01, len), r * 0.8)); tail.setMatrixAt(n, m4); tail.setColorAt(n, s.c);
        n++;
    }
    // (none in the air: not drawn at all; an empty draw still costs a phone its shader set-up)
    if (!n) { if (core.visible) for (const m of [core, halo, tail]) { m.count = 0; m.visible = false; } return; }
    for (const m of [core, halo, tail]) { m.visible = true; m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
