// Мир: столкновения, лучи, навигация. Геометрию карт строит maps.js
import * as THREE from 'three';

export const HALF = 33;
export const boxes = [];      // {x0,x1,y0,y1,z0,z1}
export const roofs = [];      // {x,z,w,d,y} крыши домов: места снайперов и бонусов
export const pads = [];       // батуты {x,z,y,r}
export const zips = [];       // тросы {a,b}
export const ponds = [];      // лёд {x,z,r}
export const spawns = [];     // точки старта [x,z]
export function reset() { for (const a of [boxes, roofs, pads, zips, ponds, spawns]) a.length = 0; }
export const onIce = p => p.y < 0.05 && ponds.some(q => Math.hypot(p.x - q.x, p.z - q.z) < q.r);

export function addBox(x, z, w, d, h, y0 = 0) {
  const b = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1: y0 + h };
  boxes.push(b); return b;
}

const overlap = (p, r, h, b) => p.x + r > b.x0 && p.x - r < b.x1 && p.z + r > b.z0 && p.z - r < b.z1 && p.y < b.y1 && p.y + h > b.y0;
export const blocked = (p, r, h) => boxes.some(b => overlap(p, r, h, b));

/** Двигает тело {pos,vel,r,h,grounded} с разрешением столкновений по осям. */
export function moveBody(o, dt) {
  const { pos: p, vel: v, r, h } = o, was = o.grounded;
  for (const [a, lo, hi] of [['x', 'x0', 'x1'], ['z', 'z0', 'z1']]) {
    if (!v[a]) continue;
    p[a] += v[a] * dt;
    for (const b of boxes) if (overlap(p, r, h, b)) {
      if (was && b.y1 - p.y <= 0.45) { p.y = b.y1; continue; }
      p[a] = v[a] > 0 ? b[lo] - r - 1e-3 : b[hi] + r + 1e-3;
      v[a] = 0;
    }
    if (Math.abs(p[a]) > HALF - r) { p[a] = Math.sign(p[a]) * (HALF - r); v[a] = 0; }
  }
  p.y += v.y * dt; o.grounded = false;
  for (const b of boxes) if (overlap(p, r, h, b)) {
    if (v.y <= 0) { p.y = b.y1; o.grounded = true; } else p.y = b.y0 - h - 1e-3;
    v.y = 0;
  }
  if (p.y <= 0) { p.y = 0; if (v.y <= 0) { o.grounded = true; v.y = 0; } }
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Стены рядом с телом: [{n:{x,z}, box}] */
export function walls(p, r, h, reach) {
  const out = [];
  for (const [dx, dz] of DIRS) {
    const q = { x: p.x + dx * reach, y: p.y + 0.05, z: p.z + dz * reach };
    for (const b of boxes) if (overlap(q, r - 0.05, h, b)) out.push({ n: { x: -dx, z: -dz }, box: b });
  }
  return out;
}

/** Луч o + d*t, t∈[0,max]. Возвращает {t,n} или null. */
export function ray(o, d, max = 1) {
  let best = null;
  for (const b of boxes) {
    let t0 = 0, t1 = max, ax = -1, ok = true;
    const lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1], oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
    for (let i = 0; i < 3 && ok; i++) {
      if (Math.abs(dd[i]) < 1e-9) { if (oo[i] < lo[i] || oo[i] > hi[i]) ok = false; continue; }
      let a = (lo[i] - oo[i]) / dd[i], c = (hi[i] - oo[i]) / dd[i];
      if (a > c) [a, c] = [c, a];
      if (a > t0) { t0 = a; ax = i; }
      t1 = Math.min(t1, c); if (t0 > t1) ok = false;
    }
    if (ok && ax >= 0 && (!best || t0 < best.t)) {
      const n = new THREE.Vector3(); n.setComponent(ax, -Math.sign(dd[ax])); best = { t: t0, n };
    }
  }
  if (d.y < 0) { const t = -o.y / d.y; if (t >= 0 && t <= max && (!best || t < best.t)) best = { t, n: new THREE.Vector3(0, 1, 0) }; }
  return best;
}
const _d = new THREE.Vector3();
export const clear = (a, b) => !ray(a, _d.subVectors(b, a), 1);

export function supportY(x, z, below = 1e9) {
  let y = 0;
  for (const b of boxes) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= below && b.y1 > y) y = b.y1;
  return y;
}

// --- Навигация: поле расстояний до игрока ---
const N = HALF * 2, cell = v => Math.max(0, Math.min(N - 1, Math.floor(v + HALF)));
class Nav {
  constructor(margin) {
    this.solid = new Uint8Array(N * N); this.dist = new Int16Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++)
      if (blocked({ x: i + 0.5 - HALF, y: 0.1, z: j + 0.5 - HALF }, margin, 1.6)) this.solid[j * N + i] = 1;
  }
  isSolid(x, z) { return Math.abs(x) >= HALF - 0.6 || Math.abs(z) >= HALF - 0.6 || !!this.solid[cell(z) * N + cell(x)]; }
  /** points: позиции живых игроков; поле ведёт к ближайшему */
  update(points) {
    const { dist, solid } = this, q = []; dist.fill(-1);
    for (const p of points) { const s = cell(p.z) * N + cell(p.x); if (dist[s]) { dist[s] = 0; q.push(s); } }
    for (let k = 0; k < q.length; k++) {
      const c = q[k], i = c % N, j = (c / N) | 0;
      for (const [dx, dz] of DIRS) {
        const a = i + dx, b = j + dz; if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const n = b * N + a;
        // через стены поле идёт только изнутри (игрок на крыше)
        if (dist[n] < 0 && (!solid[n] || solid[c])) { dist[n] = dist[c] + 1; q.push(n); }
      }
    }
  }
  dir(x, z, out) {
    const i = cell(x), j = cell(z), here = this.dist[j * N + i]; let best = here < 0 ? 1e9 : here, bi = i, bj = j;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N || (!di && !dj)) continue;
      const n = b * N + a, d = this.dist[n]; if (d < 0 || this.solid[n]) continue;
      if (di && dj && (this.solid[j * N + a] || this.solid[b * N + i])) continue;
      const c = d + (di && dj ? 0.4 : 0); if (c < best) { best = c; bi = a; bj = b; }
    }
    return out.set(bi + 0.5 - HALF - x, 0, bj + 0.5 - HALF - z).normalize();
  }
}
export let nav, navBig;
export function buildNav() { nav = new Nav(0.5); navBig = new Nav(0.95); }
