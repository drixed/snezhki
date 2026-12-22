// Персонажи: модель, процедурная анимация, шарф
import * as THREE from 'three';

const G = {
  body: new THREE.CapsuleGeometry(0.31, 0.32, 5, 14), arm: new THREE.CapsuleGeometry(0.105, 0.36, 4, 8), leg: new THREE.CapsuleGeometry(0.13, 0.36, 4, 8),
  boot: new THREE.BoxGeometry(0.25, 0.19, 0.4), hand: new THREE.SphereGeometry(0.135, 10, 8), head: new THREE.SphereGeometry(0.28, 18, 14),
  hat: new THREE.SphereGeometry(0.305, 18, 9, 0, 6.284, 0, 1.45), brim: new THREE.TorusGeometry(0.285, 0.06, 8, 20), pom: new THREE.IcosahedronGeometry(0.115, 1),
  eye: new THREE.SphereGeometry(0.036, 8, 6), nose: new THREE.SphereGeometry(0.045, 8, 6), scarf: new THREE.TorusGeometry(0.21, 0.085, 8, 18),
  ball: new THREE.IcosahedronGeometry(0.17, 2),
};
const mats = new Map();
const mat = c => mats.get(c) ?? mats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })).get(c);
export const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, emissive: 0x8fb4ff, emissiveIntensity: 0.25 });
export const ballGeo = G.ball;

export function makeKid({ coat, hat, scarf, pants = 0x2e2c4d, scale = 1 }) {
  const root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt); root.scale.setScalar(scale);
  const add = (geo, c, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, typeof c === 'number' ? mat(c) : c); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const pivot = (parent, x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const torso = pivot(tilt, 0, 0.66);
  add(G.body, coat, torso, 0, 0.32); add(G.scarf, scarf, torso, 0, 0.67).rotation.x = Math.PI / 2;
  const head = pivot(torso, 0, 0.72);
  add(G.head, 0xf2b999, head, 0, 0.2); add(G.hat, hat, head, 0, 0.25); add(G.brim, 0xf7f3ea, head, 0, 0.28).rotation.x = Math.PI / 2; add(G.pom, 0xf7f3ea, head, 0, 0.6);
  add(G.eye, 0x1d1b33, head, -0.1, 0.2, 0.25); add(G.eye, 0x1d1b33, head, 0.1, 0.2, 0.25); add(G.nose, 0xe98570, head, 0, 0.13, 0.275);
  const limb = (parent, x, y, geo, c, end, ec, ey, ez) => { const p = pivot(parent, x, y); add(geo, c, p, 0, -0.24); add(end, ec, p, 0, ey, ez); return p; };
  const armR = limb(torso, -0.38, 0.52, G.arm, coat, G.hand, hat, -0.5, 0), armL = limb(torso, 0.38, 0.52, G.arm, coat, G.hand, hat, -0.5, 0);
  const legR = limb(tilt, -0.15, 0.68, G.leg, pants, G.boot, 0x3d2a2a, -0.58, 0.05), legL = limb(tilt, 0.15, 0.68, G.leg, pants, G.boot, 0x3d2a2a, -0.58, 0.05);
  const held = add(G.ball, ballMat, armR, 0, -0.62, 0.05); held.visible = false;
  return { root, tilt, torso, head, armR, armL, legR, legL, held, hatColor: hat, scale, phase: Math.random() * 6, throwT: 1 };
}

const k = (a, b, t) => a + (b - a) * t;
/** s: {speed, grounded, vy, mode:'run'|'slide'|'wall'|'dash'|'zip'|'climb', side, wind 0..1, scoop, parry} */
export function animate(o, s, dt) {
  const f = 1 - Math.exp(-dt * 16), P = o;
  o.phase += dt * Math.min(s.speed, 11) * 1.55;
  const w = Math.min(1, s.speed / 7), c = Math.sin(o.phase);
  let aR = c * 0.95 * w, aL = -aR, lR = -c * 0.95 * w, lL = -lR, zR = -0.12, zL = 0.12, tx = 0.13 * w, tz = 0, sx = 0, y = Math.abs(Math.cos(o.phase)) * 0.07 * w, ty = 0;
  if (!s.grounded) { lR = -0.9; lL = 0.45; aR = -0.7; aL = -0.7; zR = -1.1; zL = 1.1; tx = s.vy > 0 ? -0.08 : 0.16; y = 0; }
  if (s.mode === 'slide') { tx = -1.05; lR = -0.55; lL = -0.2; aR = 0.5; aL = 0.7; zL = 0.8; y = -0.36; sx = 0.5; }
  if (s.mode === 'dash') { tx = 0.55; lR = 0.8; lL = -0.6; aR = aL = 0.9; }
  if (s.mode === 'wall') { tz = s.side * 0.38; lR = -c * 1.2; lL = c * 1.2; aR = c; aL = -c; s.side > 0 ? zR = -1.2 : zL = 1.2; y = 0; }
  if (s.mode === 'zip') { aR = aL = Math.PI * -0.98; zR = zL = 0; lR = 0.3; lL = 0.55; tx = -0.2; }
  if (s.mode === 'climb') { aR = aL = -1.9; lR = -1.1; lL = 0.2; tx = 0.3; }
  if (s.scoop) { sx = 1; aR = aL = -0.5; y = -0.15; }
  if (s.parry) { aR = aL = -1.6; zR = 0.35; zL = -0.35; }
  if (s.wind > 0) { aR = k(0.4, 2.5, s.wind); zR = -0.25; ty = -0.5 * s.wind; aL = -1.2 * s.wind; }
  const L = (g, a, v) => { g.rotation[a] = k(g.rotation[a], v, f); };
  if (o.throwT < 1) {
    o.throwT = Math.min(1, o.throwT + dt * 4.2);
    P.armR.rotation.x = o.throwT < 1 ? k(2.5, 5.6, 1 - (1 - o.throwT) ** 2) : 5.6 - Math.PI * 2; ty = 0.45;
  } else L(P.armR, 'x', aR);
  L(P.armL, 'x', aL); L(P.armR, 'z', zR); L(P.armL, 'z', zL); L(P.legR, 'x', lR); L(P.legL, 'x', lL);
  L(P.tilt, 'x', tx); L(P.tilt, 'z', tz); L(P.torso, 'x', sx); L(P.torso, 'y', ty); L(P.head, 'x', -(tx + sx) * 0.7);
  P.tilt.position.y = k(P.tilt.position.y, y, f);
}

export function makeSnowman(hatColor, scale) {
  const g = new THREE.Group(), s = mat(0xf6f8ff);
  const add = (geo, m, x, y, z) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; };
  add(new THREE.SphereGeometry(0.52, 16, 12), s, 0, 0.42, 0); add(new THREE.SphereGeometry(0.38, 16, 12), s, 0, 1.08, 0); add(new THREE.SphereGeometry(0.28, 16, 12), s, 0, 1.6, 0);
  add(new THREE.ConeGeometry(0.06, 0.34, 8), mat(0xff8a35), 0, 1.6, 0.4).rotation.x = Math.PI / 2;
  add(G.eye, mat(0x1d1b33), -0.1, 1.68, 0.25); add(G.eye, mat(0x1d1b33), 0.1, 1.68, 0.25);
  add(G.hat, mat(hatColor), 0, 1.66, 0); add(G.pom, mat(0xf7f3ea), 0, 2, 0);
  g.scale.setScalar(scale); return g;
}

/** Хвост шарфа: цепочка, которая показывает скорость и направление. */
export class Scarf {
  constructor(scene, color) {
    this.p = Array.from({ length: 9 }, () => new THREE.Vector3()); this.v = this.p.map(() => new THREE.Vector3());
    this.geo = new THREE.BufferGeometry(); this.arr = new Float32Array(9 * 2 * 3); this.geo.setAttribute('position', new THREE.BufferAttribute(this.arr, 3));
    const ix = []; for (let i = 0; i < 8; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } this.geo.setIndex(ix);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.9, emissive: color, emissiveIntensity: 0.15 }));
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; scene.add(this.mesh); this.t = 0;
  }
  /** a: узел шарфа, yaw: поворот тела; хвост не проваливается в куртку */
  update(a, dt, yaw = 0) {
    const bx = -Math.sin(yaw), bz = -Math.cos(yaw);
    this.t += dt; const p = this.p, d = new THREE.Vector3();
    if (p[0].distanceTo(a) > 5) p.forEach(q => q.copy(a));
    p[0].copy(a);
    for (let i = 1; i < p.length; i++) {
      p[i].y -= 2.6 * dt; p[i].x += Math.sin(this.t * 7 + i) * 0.35 * dt; p[i].z += Math.cos(this.t * 6 + i * 0.8) * 0.35 * dt;
      d.subVectors(p[i], p[i - 1]); const l = d.length() || 1; if (l > 0.17) p[i].copy(p[i - 1]).addScaledVector(d, 0.17 / l);
      const out = Math.min(0.2, 0.05 + i * 0.05) - ((p[i].x - a.x) * bx + (p[i].z - a.z) * bz); if (out > 0 && Math.hypot(p[i].x - a.x, p[i].z - a.z) < 0.6) { p[i].x += bx * out; p[i].z += bz * out; }
    }
    for (let i = 0; i < p.length; i++) { const q = p[Math.max(0, i - 1)], r = p[Math.min(p.length - 1, i + 1)], v = Math.abs(r.y - q.y), h = Math.hypot(r.x - q.x, r.z - q.z), k = 0.1 / (Math.hypot(v, h) || 1), x = bz * v * k, y = h * k, z = -bx * v * k; this.arr.set([p[i].x + x, p[i].y + y, p[i].z + z, p[i].x - x, p[i].y - y, p[i].z - z], i * 6); }
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
  }
}
