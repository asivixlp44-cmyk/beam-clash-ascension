// Neon flung off the bosses (bossact.js): glowing bars in their beam's colour, turned along the way they fly. They arc out, skip off the
// floor once or twice and shrink away. One instanced draw for all of them, solid colour, so they show on a bright floor and a dark wall
// alike; nothing made while playing.
import { T, V3, scene } from './engine.js';

const MAX = 180, GRAV = 22, FLOOR = 0.35;
const F = new Float32Array(MAX * 10); // x y z, vx vy vz, life, how long it lasts, size, skips left
const m4 = new T.Matrix4(), q = new T.Quaternion(), pv = new V3(), dv = new V3(), sv = new V3(), UP = new V3(0, 1, 0), cc = new T.Color();
let mesh = null, n = 0;
function build() {
    if (mesh) return;
    mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0xffffff, fog: false }), MAX);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(T.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false; mesh.visible = false;
    scene.add(mesh);
}
// count of them from pos; (dx, dy, dz): which way (0 0 0: all round); speed; spread 0..1
export function neonSpray(pos, dx, dy, dz, color, count, speed, spread) {
    build();
    const R = Math.random, C = mesh.instanceColor.array, w = spread ?? 0.4;
    for (let i = 0; i < count && n < MAX; i++) {
        const a = R() * Math.PI * 2, u = R() * 2 - 1, s = Math.sqrt(1 - u * u), v = speed * (0.55 + R() * 0.6), k = n++, j = k * 10;
        F[j] = pos.x; F[j + 1] = pos.y; F[j + 2] = pos.z;
        F[j + 3] = (dx + Math.cos(a) * s * w) * v; F[j + 4] = (dy + u * w) * v + 2.5; F[j + 5] = (dz + Math.sin(a) * s * w) * v;
        F[j + 6] = F[j + 7] = 0.7 + R() * 0.6; F[j + 8] = 0.16 + R() * 0.12; F[j + 9] = 2;
        // most in its colour, some white-hot
        cc.set(color); if (i % 4 === 3) cc.lerp(sv2, 0.75); cc.multiplyScalar(1.35);
        C[k * 3] = cc.r; C[k * 3 + 1] = cc.g; C[k * 3 + 2] = cc.b;
    }
    mesh.instanceColor.needsUpdate = true;
}
const sv2 = new T.Color(0xffffff);
// at load: one drawn out of sight, so its shader is ready
export function neonWarm() { build(); mesh.setMatrixAt(0, m4.makeTranslation(0, -80, 0)); mesh.count = 1; mesh.visible = true; mesh.instanceMatrix.needsUpdate = true; }
// every frame (main.js)
export function updateNeon(dt) {
    if (!mesh) return;
    if (!n) { mesh.count = 0; mesh.visible = false; return; }
    const C = mesh.instanceColor.array;
    let swapped = false;
    for (let k = n - 1; k >= 0; k--) {
        const j = k * 10;
        if ((F[j + 6] -= dt) <= 0) {
            // (the last one takes its place)
            n--; swapped = true;
            if (k !== n) { F.copyWithin(j, n * 10, n * 10 + 10); C.copyWithin(k * 3, n * 3, n * 3 + 3); } else continue;
        }
        F[j + 4] -= GRAV * dt;
        F[j] += F[j + 3] * dt; F[j + 1] += F[j + 4] * dt; F[j + 2] += F[j + 5] * dt;
        if (F[j + 1] < FLOOR && F[j + 4] < 0) { F[j + 1] = FLOOR; F[j + 4] *= F[j + 9]-- > 0 ? -0.45 : 0; F[j + 3] *= 0.7; F[j + 5] *= 0.7; }
    }
    for (let k = 0; k < n; k++) {
        const j = k * 10, v = dv.set(F[j + 3], F[j + 4], F[j + 5]).length(), u = Math.min(1, F[j + 6] / F[j + 7] * 2.2), s = F[j + 8] * u;
        if (v > 0.01) q.setFromUnitVectors(UP, dv.multiplyScalar(1 / v));
        mesh.setMatrixAt(k, m4.compose(pv.set(F[j], F[j + 1], F[j + 2]), q, sv.set(s, s + Math.min(2, v * 0.085) * u, s)));
    }
    mesh.count = n; mesh.visible = n > 0;
    mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, Math.max(1, n) * 16); mesh.instanceMatrix.needsUpdate = true;
    if (swapped) mesh.instanceColor.needsUpdate = true;
}
