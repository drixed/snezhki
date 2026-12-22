// Карты: набор строительных деталей и три арены
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as W from './world.js';
const { HALF, addBox } = W, rnd = (a, b) => a + Math.random() * (b - a);
const BULBS = [0xff5a4a, 0xffc65c, 0x6fd3a4, 0x7cc4ff];

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
function tex(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const planks = (base, line) => tex(128, g => { g.fillStyle = base; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 128; y += 16) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.09})`; g.fillRect(0, y, 128, 16); g.fillStyle = line; g.fillRect(0, y, 128, 2); } });
const ribs = (base, line) => tex(128, g => { g.fillStyle = base; g.fillRect(0, 0, 128, 128); for (let x = 0; x < 128; x += 16) { g.fillStyle = line; g.fillRect(x, 0, 6, 128); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x + 8, 0, 4, 128); } g.fillStyle = line; g.fillRect(0, 0, 128, 5); });
const stones = (base, line) => tex(128, g => { g.fillStyle = line; g.fillRect(0, 0, 128, 128); for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) { g.fillStyle = base; const x = i * 42 + (j % 2) * 21, y = j * 32; g.fillRect(x + 1, y + 1, 40, 30); g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '20,20,60'},${Math.random() * 0.13})`; g.fillRect(x + 1, y + 1, 40, 30); } });

/** Детали, из которых собираются карты. Всё попадает в группу root. */
function kit(root, th) {
  const snow = std(th.snow ?? 0xf3f5ff), wood = std(0x6b4636), dark = std(0x35304f), ice = std(th.ice ?? 0x9fd4ee, { roughness: 0.12, metalness: 0.15 });
  const inst = {}, Q = new THREE.Quaternion(), E = new THREE.Euler(), spin = [];
  const put = (key, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, color) => (inst[key] ??= []).push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), new THREE.Vector3(sx, sy, sz)), color });
  const mesh = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; root.add(m); return m; };
  const box = (mat, x, y, z, w, h, d, cast) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, cast);
  const cap = (x, z, w, d, top, t = 0.3) => mesh(new RoundedBoxGeometry(w + 0.24, t, d + 0.24, 3, t * 0.45), snow, x, top - t / 2 + 0.01, z);
  const mapped = (t, u, v) => { t.repeat.set(u, v); return std(0xffffff, { map: t }); };
  const K = {
    root, snow, wood, dark, put, mesh, box, cap, std, spin,
    solid(mat, x, z, w, d, h, y0 = 0, c = 0.3) { addBox(x, z, w, d, h, y0); const m = box(mat, x, y0 + h / 2, z, w, h, d); if (c) cap(x, z, w, d, y0 + h, c); return m; },
    roof(x, z, w, d, y) { W.roofs.push({ x, z, w, d, y }); },
    garland(x, z, w, d, y) { let n = 0; for (let a = -w / 2; a <= w / 2; a += 0.8) for (const s of [-1, 1]) put('bulb', x + a, y, z + s * (d / 2 + 0.12), 1, 1, 1, 0, BULBS[n++ % 4]); for (let a = -d / 2; a <= d / 2; a += 0.8) for (const s of [-1, 1]) put('bulb', x + s * (w / 2 + 0.12), y, z + a, 1, 1, 1, 0, BULBS[n++ % 4]); },
    windows(x, z, w, d, rows) {
      for (const s of [-1, 1]) for (const y of rows) {
        for (let k = -Math.floor(w / 5); k <= Math.floor(w / 5); k++) { put('frame', x + k * 2.6, y, z + s * d / 2, 1.3, 1.4, 0.16); put('pane', x + k * 2.6, y, z + s * d / 2, 1, 1.1, 0.2); }
        for (let k = -Math.floor(d / 5); k <= Math.floor(d / 5); k++) { put('frame', x + s * w / 2, y, z + k * 2.6, 0.16, 1.4, 1.3); put('pane', x + s * w / 2, y, z + k * 2.6, 0.2, 1.1, 1); }
      }
    },
    house(x, z, w, d, h, colors, chimney = 1) {
      K.solid(mapped(planks(...colors), 3, h / 2), x, z, w, d, h, 0, 0.42); K.roof(x, z, w, d, h);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('beam', x + sx * w / 2, h / 2 - 0.2, z + sz * d / 2, 0.28, h - 0.4, 0.28);
      K.windows(x, z, w, d, h > 5.2 ? [1.7, 4] : [2.1]); K.garland(x, z, w, d, h - 0.5);
      if (chimney) K.solid(std(0x7d4a45), x + chimney * (w / 2 - 1.2), z + d / 2 - 1.2, 1.1, 1.1, 1.5, h, 0.22);
    },
    bridge(x, z, w, d, y, post = true) { addBox(x, z, w, d, 0.4, y - 0.4); box(wood, x, y - 0.3, z, w, 0.3, d); cap(x, z, w - 0.1, d - 0.1, y, 0.2); if (post) { addBox(x, z, 0.4, 0.4, y - 0.4); box(wood, x, (y - 0.4) / 2, z, 0.4, y - 0.4, 0.4); } },
    runWall(x, z, w, d, t, h = 4.6) { K.solid(mapped(t, 3, 2), x, z, w, d, h, 0, 0.26); box(std(0xffc65c), x, 2.1, z, w + 0.04, 0.5, d + 0.04, false); },
    crate(x, z, s, y = 0) { K.crateT ??= planks('#a8703f', '#6d4526'); addBox(x, z, s, s, s, y); mesh(new RoundedBoxGeometry(s, s, s, 2, 0.08), K.crateM ??= std(0xffffff, { map: K.crateT }), x, y + s / 2, z); cap(x, z, s - 0.2, s - 0.2, y + s, 0.18); },
    cover(x, z, w, d) { addBox(x, z, w, d, 1.15); mesh(new RoundedBoxGeometry(w, 1.25, d, 3, 0.28), snow, x, 0.53, z); },
    pond(x, z, r) { W.ponds.push({ x, z, r }); mesh(new THREE.CircleGeometry(r, 48), ice, x, 0.012 + W.ponds.length * 0.003, z, false).rotation.x = -Math.PI / 2; },
    pad(x, z) { W.pads.push({ x, z, r: 1.35 }); mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.3, 28), std(0xff4b3e), x, 0.15, z); mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.06, 28), std(0xffc65c, { emissive: 0xffa030, emissiveIntensity: 0.35 }), x, 0.31, z, false); },
    zip(a, b) {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B); W.zips.push({ a: A, b: B });
      const m = mesh(new THREE.CylinderGeometry(0.045, 0.045, len), dark, 0, 0, 0); m.position.copy(A).lerp(B, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
      for (const P of [A, B]) { const y = W.supportY(P.x, P.z, P.y); mesh(new THREE.CylinderGeometry(0.09, 0.12, P.y - y + 0.2), wood, P.x, (P.y + y) / 2, P.z); }
      for (let t = 0.03; t < 1; t += 0.05) { const p = A.clone().lerp(B, t); put('bulb', p.x, p.y - 0.12, p.z, 1, 1, 1, 0, 0xffc65c); }
    },
    tree(x, z, s, y = 0, solid = false) { if (solid) addBox(x, z, 0.8, 0.8, 4); put('trunk', x, y + 0.5 * s, z, s, s, s); for (let i = 0; i < 3; i++) { const k = s * (1 - i * 0.24); put('cone', x, y + (1.7 + i * 0.95) * s, z, k, s, k, i + x); put('coneS', x, y + (2.02 + i * 0.95) * s, z, k, s, k, i + x); } },
    lamp(x, z, color = 0xffa951) { addBox(x, z, 0.3, 0.3, 4); mesh(new THREE.CylinderGeometry(0.08, 0.13, 4), dark, x, 2, z); mesh(new THREE.SphereGeometry(0.34, 16, 12), std(0xffe2a8, { emissive: color, emissiveIntensity: 2.2 }), x, 4.2, z, false); const l = new THREE.PointLight(color, 40, 15, 1.8); l.position.set(x, 4.1, z); root.add(l); },
    ground(fence = true, forest = 190) {
      const g = new THREE.PlaneGeometry(260, 260, 130, 130); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = Math.max(Math.abs(x), Math.abs(z)) - HALF - 2; if (e > 0) p.setY(i, Math.min(7, e * 0.22) * (0.6 + 0.4 * Math.sin(x * 0.21) * Math.cos(z * 0.17))); }
      g.computeVertexNormals(); mesh(g, snow, 0, 0, 0, false);
      for (let i = 0; i < forest; i++) { const a = Math.random() * 6.283, r = rnd(44, 100), x = Math.cos(a) * r, z = Math.sin(a) * r, m = Math.max(Math.abs(x), Math.abs(z)); if (m > HALF + 4) K.tree(x, z, rnd(1.6, 3.4), Math.min(5, (m - HALF - 2) * 0.12)); }
      if (fence) for (let a = -HALF; a <= HALF; a += 1.5) for (const s of [-1, 1]) { put('post', a, 0.9, s * (HALF + 0.3), 1.2, 1.8, 0.22); put('post', s * (HALF + 0.3), 0.9, a, 0.22, 1.8, 1.2); put('postS', a, 1.85, s * (HALF + 0.3), 1.3, 0.18, 0.4); put('postS', s * (HALF + 0.3), 1.85, a, 0.4, 0.18, 1.3); }
      const mt = std(th.mountain ?? 0x6c6fa8, { flatShading: true });
      for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = rnd(150, 185), h = rnd(28, 62) * (th.peaks ?? 1), w = rnd(26, 42), x = Math.cos(a) * r, z = Math.sin(a) * r; mesh(new THREE.ConeGeometry(w, h, 7), mt, x, h / 2 - 6, z, false).rotation.y = i; mesh(new THREE.ConeGeometry(w * 0.36, h * 0.36, 7), snow, x, h * 0.82 - 5.6, z, false).rotation.y = i; }
    },
    finish() {
      const U = new THREE.BoxGeometry(1, 1, 1), green = std(th.tree ?? 0x23604f, { flatShading: true });
      const kinds = { beam: [U, wood], frame: [U, snow], pane: [U, std(0xffcf7a, { emissive: 0xff9d38, emissiveIntensity: 1.1 })], post: [U, wood], postS: [U, snow], stone: [U, std(th.stone ?? 0x8f93b8)], bulb: [new THREE.SphereGeometry(0.085, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })], trunk: [new THREE.CylinderGeometry(0.16, 0.22, 1.2, 7), wood], cone: [new THREE.ConeGeometry(1.25, 1.7, 8), green], coneS: [new THREE.ConeGeometry(0.72, 1.12, 8), snow] };
      for (const [k, list] of Object.entries(inst)) { const im = new THREE.InstancedMesh(kinds[k][0], kinds[k][1], list.length), c = new THREE.Color(); list.forEach((o, i) => { im.setMatrixAt(i, o.m); if (o.color !== undefined) im.setColorAt(i, c.set(o.color)); }); im.castShadow = k !== 'bulb' && k !== 'pane'; im.receiveShadow = true; root.add(im); }
    },
  };
  return K;
}

function yard(K) {
  K.ground();
  const colors = [['#b8483f', '#8a302c'], ['#3f6f8f', '#2c5270'], ['#d08a3c', '#a4682a'], ['#5c7d5b', '#426044'], ['#8b5a8c', '#694068']];
  [[-20, -20, 10, 8, 5], [0, -24, 10, 7, 6.5], [20, -19, 9, 10, 4.5], [-24, 3, 7, 12, 5.5], [24, 4, 8, 9, 6.5], [-17, 22, 11, 8, 4.5], [6, 24, 10, 7, 5.5], [22, 22, 8, 8, 5]].forEach((h, i) => K.house(...h, colors[i % 5], i % 2 ? 1 : -1));
  for (const b of [[-10, -22, 3, 2.4, 5.4], [10, -22, 3, 2.4, 5.3], [-22, -9.5, 2.4, 3.4, 5], [22, -7, 2.4, 3.4, 5.2], [-21, 13.5, 2.4, 3, 4.8], [-5, 23, 3.4, 2.4, 4.8], [14.6, 23, 2.6, 2.4, 5], [23, 13.2, 2.4, 3, 5.6]]) K.bridge(...b);
  for (const w of [[-10, -9, 10, 0.7], [10, 10, 10, 0.7], [-9, 12, 0.7, 10], [11, -11.5, 0.7, 9], [-15, -2, 0.7, 9]]) K.runWall(...w, planks('#4b4a78', '#34335a'));
  for (const c of [[-13.6, -18, 2.2], [-7, -26, 2.2], [14, -17, 2.2], [14, -20, 2.2], [14, -19, 2, 2.2], [-19, 1, 2.2], [-19, 3.4, 2.2], [-19, 2.4, 2, 2.2], [18.6, 5, 2.2], [18.6, 7.4, 2.4], [18.6, 7.4, 2, 2.4], [-10, 20, 2.2], [12.4, 26, 2.2], [16.6, 19.5, 2.2], [0, -18.8, 2.4], [2.6, -18.8, 2.2], [2.6, -18.8, 1.8, 2.2], [-3, 9, 2], [5, -9, 2]]) K.crate(...c);
  for (const c of [[-5, -13.5, 4, 1], [6, 5.5, 1, 4], [-6, 5, 4, 1], [15, 15.5, 4, 1], [-27, -11, 4, 1], [28, -6, 1, 4], [1, 16, 4, 1], [-26, 16, 1, 4], [7, -14.5, 3.5, 1], [-11, 2.5, 1, 4]]) K.cover(...c);
  K.pond(13, -2, 5);
  for (const p of [[-6, -17.5], [-14, 9], [17.5, 13], [7, 17.5], [19, -10.5], [-28, -5]]) K.pad(...p);
  K.zip([21, 9.6, 5], [-13, 6.9, 20]); K.zip([-3.6, 9.4, -22], [-23, 7.9, -1]);
  // ёлка
  addBox(0, 0, 7, 7, 1.1); K.mesh(new RoundedBoxGeometry(7, 1.1, 7, 3, 0.25), K.snow, 0, 0.55, 0); addBox(0, 0, 1.1, 1.1, 9, 1.1);
  const green = std(0x23604f, { flatShading: true }); K.mesh(new THREE.CylinderGeometry(0.4, 0.5, 2.6), K.wood, 0, 2.2, 0);
  for (let i = 0; i < 5; i++) { const r = 3.1 - i * 0.55, y = 4.3 + i * 1.55, n = 12 - i * 2; K.mesh(new THREE.ConeGeometry(r, 2.6, 11), green, 0, y, 0).rotation.y = i; K.mesh(new THREE.ConeGeometry(r * 0.55, 1.45, 11), K.snow, 0, y + 0.62, 0).rotation.y = i; for (let k = 0; k < n; k++) { const a = k / n * 6.283 + i; K.put('bulb', Math.cos(a) * r * 0.93, y - 1.15, Math.sin(a) * r * 0.93, 2, 2, 2, 0, BULBS[k % 4]); } }
  K.spin.push(K.mesh(new THREE.OctahedronGeometry(0.7), std(0xffd46b, { emissive: 0xffb52e, emissiveIntensity: 2 }), 0, 12.5, 0, false));
  for (const [x, z] of [[-29, -29], [29, -29], [-30, 29], [30, 30], [-29.5, 13], [29, 13], [-12, -29.5], [12, -29], [-3, 29.5], [16, 3.5], [-19, 13]]) K.tree(x, z, 1.25, 0, true);
  for (const l of [[-8, -3], [7, 13], [-14, 15], [17, -13]]) K.lamp(...l);
  W.spawns.push([0, 13.5], [-28, -16], [28, -12], [28, 28], [-28, 27], [6, -4], [-12, -14], [0, -10]);
}

function port(K) {
  K.ground(true, 60);
  const cols = [['#c2473d', '#8f2f2a'], ['#2f7f8f', '#1f5b69'], ['#d9973a', '#a86f22'], ['#48639f', '#324879'], ['#5d8a55', '#41663c']], T = cols.map(c => ribs(...c)); let n = 0;
  const cont = (x, z, rot, count, y0 = 0) => { const w = rot ? 2.5 : 6.1, d = rot ? 6.1 : 2.5; addBox(x, z, w, d, 2.6 * count, y0); for (let i = 0; i < count; i++) K.box(std(0xffffff, { map: T[n++ % 5] }), x, y0 + 1.3 + i * 2.6, z, w, 2.54, d); K.cap(x, z, w - 0.1, d - 0.1, y0 + 2.6 * count, 0.26); };
  for (const c of [[-20, -11, 0, 2], [-12.5, -11, 0, 1], [-27, -1, 1, 2], [-18, 2, 0, 1], [-18, 6.5, 0, 2], [-9, 8, 1, 1], [-27, 13, 1, 3], [-19, 15, 0, 1], [-10, 19, 0, 2], [-2, 19, 0, 1], [-18, 24, 0, 2], [5, 25, 0, 2], [12.5, 25, 0, 1], [10, 17, 1, 1], [18, 19, 0, 2], [26, 20, 1, 3], [26, 27.5, 0, 1], [19, 9, 0, 1], [13, -11, 1, 2], [6, -13, 0, 1]]) cont(...c);
  for (const [x, z, w, d, y] of [[-10, 19, 6, 2.4, 5.2], [18, 19, 6, 2.4, 5.2], [-20, -11, 6, 2.4, 5.2], [26, 20, 2.4, 6, 7.8], [-27, 13, 2.4, 6, 7.8], [5, 25, 6, 2.4, 5.2]]) K.roof(x, z, w, d, y);
  // корабль во льдах
  const hull = std(0x8f2f35), white = std(0xe9e4ec), band = std(0x2a2b4d); addBox(-4, -26, 44, 9, 4); K.box(hull, -4, 1.1, -26, 44, 2.2, 9); K.box(band, -4, 3, -26, 44, 1.7, 9); K.cap(-4, -26, 43.9, 8.9, 4, 0.3);
  const bow = K.mesh(new THREE.CylinderGeometry(4.5, 4.1, 3.9, 3, 1), band, 18.6, 1.95, -26); bow.rotation.y = Math.PI / 2; bow.scale.set(1, 1, 1.1);
  K.solid(white, -18, -26, 9, 7, 4.5, 4); K.windows(-18, -26, 9, 7, [6.4]); K.roof(-18, -26, 9, 7, 8.5); K.garland(-18, -26, 9, 7, 8.1);
  K.solid(std(0xff5a3c), -20.6, -27.6, 1.8, 1.8, 2.6, 8.5, 0.2); K.box(white, -20.6, 10.1, -27.6, 1.86, 0.5, 1.86, false); cont(2, -27.5, 0, 1, 4); K.roof(-7, -26, 8, 8, 4); K.roof(12, -26, 8, 8, 4);
  // склад
  K.house(26, -6, 10, 16, 6, ['#466a7d', '#30505f'], 1);
  // маяк
  addBox(28, -27.5, 3.6, 3.6, 14); for (let i = 0; i < 5; i++) K.mesh(new THREE.CylinderGeometry(1.75 - i * 0.12, 1.87 - i * 0.12, 2.6, 20), i % 2 ? hull : white, 28, 1.3 + i * 2.6, -27.5); K.mesh(new THREE.CylinderGeometry(1, 1, 1.5, 16), std(0xffe9b0, { emissive: 0xffc45c, emissiveIntensity: 2.5 }), 28, 13.7, -27.5, false); K.mesh(new THREE.ConeGeometry(1.5, 1.3, 16), hull, 28, 15.1, -27.5);
  const beam = new THREE.Group(); beam.position.set(28, 13.7, -27.5); for (const s of [1, -1]) { const g = new THREE.CylinderGeometry(4.5, 0.5, 46, 20, 1, true); g.translate(0, 23, 0); g.rotateZ(s * Math.PI / 2 + 0.03); beam.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffdf9a, transparent: true, opacity: 0.075, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending }))); } K.root.add(beam); K.spin.push(beam);
  // кран
  const yel = std(0xf0a534); for (const x of [-2.6, 2.6]) { addBox(x + 21.5, -17, 0.7, 0.7, 13); K.box(yel, x + 21.5, 6.5, -17, 0.7, 13, 0.7); } K.box(yel, 21.5, 13.2, -21, 6.6, 0.9, 1); K.box(yel, 21.5, 13.3, -17, 1.1, 1.1, 24); K.mesh(new THREE.CylinderGeometry(0.04, 0.04, 6), K.dark, 21.5, 10, -8); K.box(std(0xffffff, { map: T[0] }), 21.5, 10.2, -27, 6.1, 2.5, 2.5);
  // катер на катке
  K.pond(0, 0, 10); K.solid(std(0x2f6f8f), 0, 0, 3.4, 7, 1.5, 0, 0.2); K.solid(white, 0, -0.8, 2.2, 2.4, 2, 1.5, 0.22); K.box(std(0xff5a3c), 0, 0.45, 0, 3.46, 0.3, 7.06, false);
  for (const b of [[20, -19, 3, 2.4, 5], [-22.5, -4.8, 2.4, 2.4, 5.2], [-3.4, 23, 2.4, 2.4, 5], [14.5, 13.5, 2.4, 2.4, 4.8], [22.4, 13.5, 2.4, 2.4, 6], [-14, 11.5, 2.4, 2.4, 4.8], [6.5, -18, 2.4, 2.4, 4]]) K.bridge(...b);
  for (const c of [[5, -20.4, 2.2], [-10, -20.4, 2.2], [19.8, -3, 2.2], [19.8, -5.5, 2.4], [19.8, -5.5, 1.8, 2.4], [-13.4, 5.6, 2.2], [-22.6, 23, 2.2], [9, 22, 2], [22.6, 23, 2.2], [-24.2, 9, 2.2]]) K.crate(...c);
  for (const c of [[-8, -5, 4, 1], [9, 5, 1, 4], [6, -8, 4, 1], [-4, 13, 4, 1], [16, -20, 1, 3.5], [-24, 18.5, 3, 1], [14.5, 3, 1, 4], [-13, -2, 1, 4]]) K.cover(...c);
  for (const p of [[-5, -18.8], [2, 14.5], [-13, -7], [23.5, 5], [-24, 28], [15.6, -2.5]]) K.pad(...p);
  K.zip([-16, 11.6, -24], [-18, 7.8, 23]); K.zip([24, 9.2, -2], [-9, 7.7, 19]);
  for (const l of [[-7, -14.5], [8, 10], [-13, 14], [17, -8], [20, 23.5]]) K.lamp(...l, 0xffb45c);
  W.spawns.push([0, 11], [-29, -14], [29, 6.5], [-29, 29], [22, 30], [-6, 28], [0, -16.5], [15, -5]);
}

function castle(K) {
  K.ground(false, 230);
  const S = (b = '#a3a6c4', l = '#7a7da3') => stones(b, l), st = (x, z, w, d, h, y0 = 0, b, l) => { const t = S(b, l); t.repeat.set(Math.max(1, Math.round(Math.max(w, d) / 3)), Math.max(1, Math.round(h / 2.4))); return K.solid(std(0xffffff, { map: t }), x, z, w, d, h, y0, 0.32); };
  const merlons = (x, z, w, d, y) => { for (let a = -w / 2 + 0.4; a <= w / 2 - 0.3; a += 1.5) for (const s of [-1, 1]) K.put('stone', x + a, y + 0.2, z + s * (d / 2 - 0.12), 0.7, 0.6, 0.3); for (let a = -d / 2 + 0.4; a <= d / 2 - 0.3; a += 1.5) for (const s of [-1, 1]) K.put('stone', x + s * (w / 2 - 0.12), y + 0.2, z + a, 0.3, 0.6, 0.7); };
  const flag = (x, y, z, c = 0xe23b35) => { K.mesh(new THREE.CylinderGeometry(0.06, 0.08, 4), K.wood, x, y + 2, z); const g = new THREE.PlaneGeometry(2.4, 1.2, 10, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 1.2) * 2.4) * 0.16); g.translate(1.25, 0, 0); g.computeVertexNormals(); K.mesh(g, std(c, { side: THREE.DoubleSide }), x, y + 3.3, z); };
  const banner = (x, y, z, ry, c) => { K.mesh(new THREE.BoxGeometry(1.4, 3, 0.06), std(c), x, y, z, false).rotation.y = ry; K.mesh(new THREE.OctahedronGeometry(0.38), std(0xffd46b), x, y + 0.4, z, false).scale.set(1, 1, 1); };
  // донжон
  st(0, -20, 14, 10, 7, 0, '#8f93b8', '#666a92'); merlons(0, -20, 14, 10, 7); K.roof(-4.5, -20, 5, 8, 7); st(1.5, -21, 5, 5, 4, 7, '#8f93b8', '#666a92'); merlons(1.5, -21, 5, 5, 11); K.windows(0, -20, 14, 10, [4.6]); flag(1.5, 11, -21); banner(-3.9, 3.2, -14.96, 0, 0xe23b35); banner(3.9, 3.2, -14.96, 0, 0xe23b35);
  // угловые башни
  for (const [x, z, h] of [[-22, -22, 8.5], [22, -22, 8.5], [-22, 20, 7], [22, 20, 7]]) { st(x, z, 7, 7, h); merlons(x, z, 7, 7, h); K.roof(x, z, 6, 6, h); flag(x + Math.sign(x) * 2.6, h, z + Math.sign(z) * 2.6, 0x3f7fc4); }
  // стены с проходами
  for (const s of [-1, 1]) {
    st(s * 22, -13.5, 3, 10, 4.5); st(s * 22, 8, 3, 17, 4.5); K.bridge(s * 22, -4.5, 3, 8, 4.5, false); st(s * 12.75, -22, 11.5, 3, 5.5); st(s * 11, 20, 15, 3, 4.5);
    for (const [z, d] of [[-13.5, 10], [8, 17]]) for (let a = -d / 2 + 0.6; a < d / 2; a += 1.5) K.put('stone', s * 23.35, 4.7, z + a, 0.3, 0.6, 0.7);
    for (let a = -7; a < 7.3; a += 1.5) { K.put('stone', s * 11 + a, 4.7, 21.35, 0.7, 0.6, 0.3); }
  }
  K.bridge(0, 20, 7, 3, 4.5, false); banner(-5.2, 2.6, 18.45, 0, 0x3f7fc4); banner(5.2, 2.6, 18.45, 0, 0x3f7fc4);
  // двор
  K.house(-11, -6, 7, 6, 4, ['#a9543f', '#7e3b2d'], -1); K.house(12.5, 6, 6, 7, 4.2, ['#4f7a6a', '#38594d'], 1);
  for (const w of [[-9, 9, 9, 0.7], [7.5, -7, 0.7, 9], [-15.5, 4, 0.7, 8]]) K.runWall(...w, S('#6f73a0', '#52567f'), 4.4);
  addBox(0, 4, 5, 5, 1.1); K.mesh(new THREE.CylinderGeometry(2.6, 2.8, 1.1, 8), std(0x9a9ec0), 0, 0.55, 4).rotation.y = Math.PI / 8; K.solid(std(0x9a9ec0), 0, 4, 1.2, 1.2, 2.2, 1.1, 0.2);
  const crystal = std(0x9fe0ff, { roughness: 0.1, emissive: 0x4fb4ff, emissiveIntensity: 0.55, flatShading: true }); const cr = K.mesh(new THREE.OctahedronGeometry(1.1), crystal, 0, 5, 4); cr.scale.y = 1.6; K.spin.push(cr);
  for (const b of [[-8.8, -12, 2.4, 2.4, 5.4], [13, -13, 2.4, 2.4, 5.4], [13, -4, 2.4, 2.4, 4.9], [-17.4, -7, 2, 2.4, 4.4], [17.6, 9, 2, 2.4, 4.6]]) K.bridge(...b);
  for (const c of [[-19.2, -13, 2.2], [-19.2, 11, 2.2], [19.2, -14, 2.2], [19.2, 13.5, 2.2], [-5.4, -13.6, 2.2], [-2.8, -13.6, 2.4], [-2.8, -13.6, 1.9, 2.4], [-12, 17.2, 2.2], [9, 17.2, 2.2], [24.8, 5, 2.2], [-24.8, 6, 2.2], [-12, 24.8, 2.2], [12, 24.8, 2.2], [-6.2, -5, 2.2], [8.2, 4, 2.2], [-13, -26, 2.4], [13, -26, 2.4]]) K.crate(...c);
  for (const c of [[3, 12, 4, 1], [-4, -9, 1, 4], [3, -4, 4, 1], [15, -8, 1, 4], [-15, 13.5, 4, 1], [28, 12, 4, 1], [-28, -8, 4, 1], [0, 27, 5, 1], [28, -18, 1, 4], [-28, 24, 1, 4]]) K.cover(...c);
  for (const p of [[3, -12.8], [-14, -11.5], [16, 0.5], [28, 4], [0, 24], [-28, 0]]) K.pad(...p);
  K.pond(-28.5, 13, 4); K.pond(28.5, -7, 4); K.pond(3, 9, 2.6);
  K.zip([-20.5, 11.4, -20.5], [11.5, 6.9, 5]); K.zip([20.5, 11.4, -20.5], [-9.5, 6.7, -5]);
  for (const l of [[-4, 14], [5, -10], [16, 14]]) K.lamp(...l);
  for (const [x, z] of [[-30, -30], [30, -30], [-30, 30], [30, 30], [-30.5, -16], [30.5, 18], [-6, 30.5], [7, 30], [-15, -30.5], [16, -30.5]]) K.tree(x, z, 1.25, 0, true);
  W.spawns.push([0, 14], [-28, -20], [28, -14], [28, 27], [-28, 29], [0, -11], [-18, 0], [0, 29]);
}

export const MAPS = [
  { id: 'yard', name: 'Двор', text: 'Крыши, заборы и большая ёлка на закате', build: yard, hero: [1.5, 8],
    theme: { c0: [1, .62, .45], c1: [.78, .42, .58], c2: [.27, .23, .52], c3: [.09, .09, .27], sun: [-62, 30, 55], disc: [1, .85, .6], stars: 1, aurora: 0, fog: [0xd49bb0, 55, 230], hemi: [0x9fb0ff, 0xb98fb4, 1.55], light: [0xffc08a, 2.7, -50, 42, 44] } },
  { id: 'port', name: 'Порт', text: 'Контейнеры, вмёрзший корабль и полярное сияние', build: port, hero: [5, 6],
    theme: { c0: [.2, .42, .55], c1: [.12, .27, .46], c2: [.06, .11, .29], c3: [.02, .03, .12], sun: [50, 50, 40], disc: [.8, .9, 1], stars: 1, aurora: 1, fog: [0x2c5a78, 45, 210], hemi: [0x7fb4ff, 0x46619c, 1.75], light: [0xb5d2ff, 1.9, 45, 55, 40], mountain: 0x35507a, tree: 0x1b4b52, ice: 0x6fc3dd } },
  { id: 'castle', name: 'Крепость', text: 'Башни, стены и мосты в ясный морозный день', build: castle, hero: [1.5, 15.5],
    theme: { c0: [.86, .94, 1], c1: [.55, .78, .97], c2: [.27, .56, .9], c3: [.12, .34, .74], sun: [55, 55, 50], disc: [1, .97, .85], stars: 0, aurora: 0, fog: [0xc9e2f7, 70, 260], hemi: [0xbfdcff, 0x93a4cf, 1.6], light: [0xfff0d2, 2.7, 48, 56, 42], mountain: 0x6d87b5, peaks: 1.35, tree: 0x2b6b56 } },
];

let root = null; export let spinners = [], current = -1;
export function loadMap(scene, i) {
  if (current === i) return;
  if (root) { scene.remove(root); root.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); }
  W.reset(); root = new THREE.Group(); scene.add(root); const K = kit(root, MAPS[i].theme); MAPS[i].build(K); K.finish(); spinners = K.spin; W.buildNav(); current = i;
}
