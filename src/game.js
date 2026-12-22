import * as THREE from 'three';
import * as W from './world.js';
import { MAPS, loadMap, spinners } from './maps.js';
import { makeKid, animate, makeSnowman, Scarf, ballGeo, ballMat } from './kid.js';
import { initAudio, sfx, setVolume, toggleMute, setMusic } from './audio.js';
import { net, send, sendTo, leave, createRoom, joinRoom, setListed, watchRooms } from './net.js';
import { initMenu } from './menu.js';
import { defaults, actionOf, label } from './keys.js';
import { touch, coarse, initTouch, setTouch, resetTouch, fullscreen } from './touch.js';

const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp, UP = V(0, 1, 0), r2 = v => Math.round(v * 100) / 100;
const cfg = Object.assign({ sens: 1, vol: 0.6, music: true, fov: 68, high: !coarse, invert: false, name: '', coat: 0xffc23d, hat: 0xe23b35, map: 0, diff: 1, listed: true, best: {} }, (() => { try { return JSON.parse(localStorage.getItem('snow_cfg')); } catch { return null; } })());
cfg.map = MAPS[cfg.map] ? cfg.map : 0; cfg.binds = { ...defaults(), ...cfg.binds };
const save = () => { try { localStorage.setItem('snow_cfg', JSON.stringify(cfg)); } catch { /* хранилище недоступно */ } };

// ---------- Сцена ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xd49bb0, 55, 230);
const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 600);
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

const skyU = { c0: { value: V() }, c1: { value: V() }, c2: { value: V() }, c3: { value: V() }, sd: { value: V() }, dc: { value: V() }, stars: { value: 1 }, aur: { value: 0 }, t: { value: 0 } };
scene.add(new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 c0,c1,c2,c3,sd,dc;uniform float stars,aur,t;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
  void main(){vec3 n=normalize(d);float y=n.y;vec3 c=mix(c0,c1,smoothstep(-.02,.16,y));c=mix(c,c2,smoothstep(.1,.45,y));c=mix(c,c3,smoothstep(.4,.95,y));
  float s=max(dot(n,normalize(sd)),0.);c+=dc*vec3(1.,.72,.5)*pow(s,14.)*.32+dc*smoothstep(.9975,.9985,s);
  vec3 g=floor(n*170.);c+=stars*step(.9975,h(g))*smoothstep(.25,.6,y)*.8;
  float w=sin(n.x*5.+t*.12+sin(n.z*4.+t*.09)*1.6)*.55+sin(n.x*2.-n.z*3.+t*.06)*.45;float b=pow(max(0.,1.-abs(w)*1.7),2.2);
  c+=aur*b*smoothstep(.1,.3,y)*smoothstep(.95,.35,y)*mix(vec3(.12,.95,.6),vec3(.5,.3,1.),clamp(y*1.5-.1,0.,1.))*(.62+.2*sin(n.x*55.+n.z*40.+t*.8));gl_FragColor=vec4(c,1.);}`,
})));
const hemi = new THREE.HemisphereLight(0x9fb0ff, 0xb98fb4, 1.55); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc08a, 2.7); sun.position.set(-50, 42, 44); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 42, bottom: -42, near: 10, far: 150 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(sun);
function setMap(i) {
  loadMap(scene, i); const T = MAPS[i].theme; for (const k of ['c0', 'c1', 'c2', 'c3']) skyU[k].value.set(...T[k]); skyU.sd.value.set(...T.sun); skyU.dc.value.set(...T.disc); skyU.stars.value = T.stars; skyU.aur.value = T.aurora;
  scene.fog.color.set(T.fog[0]); scene.fog.near = T.fog[1]; scene.fog.far = T.fog[2]; hemi.color.set(T.hemi[0]); hemi.groundColor.set(T.hemi[1]); hemi.intensity = T.hemi[2]; sun.color.set(T.light[0]); sun.intensity = T.light[1]; sun.position.set(...T.light.slice(2));
}

// ---------- Эффекты ----------
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tA = V(), tB = V(), tC = V(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
class Ring { // кольцевой буфер инстансов (следы, шлепки)
  constructor(geo, mat, n) { this.m = new THREE.InstancedMesh(geo, mat, n); this.n = n; this.i = 0; for (let i = 0; i < n; i++) this.m.setMatrixAt(i, ZERO); this.m.frustumCulled = false; this.m.receiveShadow = true; scene.add(this.m); }
  put(p, n, s, sx = 1) { tmpM.compose(p, tmpQ.setFromUnitVectors(tC.set(0, 0, 1), n), tB.set(s * sx, s, s)); this.m.setMatrixAt(this.i, tmpM); this.i = (this.i + 1) % this.n; this.m.instanceMatrix.needsUpdate = true; }
  clear() { for (let i = 0; i < this.n; i++) this.m.setMatrixAt(i, ZERO); this.m.instanceMatrix.needsUpdate = true; }
}
const blob = new THREE.CircleGeometry(1, 14); { const p = blob.attributes.position; for (let i = 1; i < p.count - 1; i++) { const s = 0.7 + 0.35 * Math.abs(Math.sin(i * 2.3)); p.setXY(i, p.getX(i) * s, p.getY(i) * s); } p.setXY(p.count - 1, p.getX(1), p.getY(1)); }
const decal = c => new THREE.MeshStandardMaterial({ color: c, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const splats = new Ring(blob, decal(0xffffff), 160), prints = new Ring(new THREE.CircleGeometry(1, 10), decal(0xb9bfe2), 260);
const PN = 600, parts = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9fb6ff, emissiveIntensity: 0.3 }), PN), pd = Array.from({ length: PN }, () => ({ p: V(), v: V(), l: 0, s: 1 }));
parts.frustumCulled = false; scene.add(parts); let pi = 0;
function burst(p, n, sp, up = 2, s = 1) { for (let i = 0; i < n; i++) { const q = pd[pi]; pi = (pi + 1) % PN; q.p.copy(p); q.v.set(rnd(-1, 1), rnd(-0.6, 1), rnd(-1, 1)).multiplyScalar(sp); q.v.y += up; q.l = rnd(0.35, 0.8); q.s = s * rnd(0.5, 1.4); } }
function updateParts(dt) { pd.forEach((q, i) => { if (q.l <= 0) { parts.setMatrixAt(i, ZERO); return; } q.l -= dt; q.v.y -= 11 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.03) { q.p.y = 0.03; q.v.set(0, 0, 0); } const s = q.s * Math.min(1, Math.max(0, q.l) * 3); parts.setMatrixAt(i, tmpM.makeScale(s, s, s).setPosition(q.p)); }); parts.instanceMatrix.needsUpdate = true; }
const FN = 1600, fa = new Float32Array(FN * 3).map((_, i) => rnd(i % 3 === 1 ? 0 : -30, i % 3 === 1 ? 26 : 30)), flakes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(fa, 3)), null);
{ const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(0.4, '#ffffffcc'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); flakes.material = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.15, transparent: true, depthWrite: false, opacity: 0.85 }); }
flakes.frustumCulled = false; scene.add(flakes);
function updateFlakes(dt, t) { const c = camera.position; for (let i = 0; i < FN; i++) { const j = i * 3; fa[j + 1] -= (1.6 + (i % 7) * 0.2) * dt; fa[j] += Math.sin(t + i) * 0.5 * dt; if (fa[j + 1] < 0) fa[j + 1] += 26; if (fa[j] < c.x - 30) fa[j] += 60; else if (fa[j] > c.x + 30) fa[j] -= 60; if (fa[j + 2] < c.z - 30) fa[j + 2] += 60; else if (fa[j + 2] > c.z + 30) fa[j + 2] -= 60; } flakes.geometry.attributes.position.needsUpdate = true; }

// ---------- Состояние ----------
const DIFF = [{ hp: 7, cd: 1.5, lead: 0.3, sp: 0.85 }, { hp: 5, cd: 1, lead: 0.6, sp: 1 }, { hp: 4, cd: 0.72, lead: 0.95, sp: 1.15 }];
const RUN = 8.6, GRAV = 22, BALLG = 12, MAXAMMO = 8, GOAL = 10, MODES = ['run', 'slide', 'wall', 'dash', 'zip', 'climb'];
/** mode: menu | play | pause | over. match.type: solo | coop | pvp (до GOAL) | free (без ботов и без конца) */
let mode = 'menu', match = { type: 'solo', map: 0, diff: 1 }, overlay = false, sens = cfg.sens, t = 0, slowmo = 0, shake = 0;
let enemies = [], balls = [], snowmen = [], picks = [], wave = 0, queue = [], waveWait = 0, score = 0, combo = 0, comboT = 0, st = {}, frags = {}, respawnT = 0, left = 0;
const keys = {}, pressed = {}, remotes = new Map();
let kid = makeKid({ coat: cfg.coat, hat: cfg.hat, scarf: cfg.hat }); scene.add(kid.root); let scarf = new Scarf(scene, cfg.hat);
function restyle() { scene.remove(kid.root, scarf.mesh); kid = makeKid({ coat: cfg.coat, hat: cfg.hat, scarf: cfg.hat }); scarf = new Scarf(scene, cfg.hat); scene.add(kid.root); }
const P = { pos: V(0, 0, 10), vel: V(), r: 0.36, h: 1.6, grounded: true, player: true, alive: true, groundY: 0 };
let yaw = 0, pitch = -0.12, camDist = 4.6, roll = 0;
const isPvp = () => match.type === 'pvp' || match.type === 'free', guest = () => net.on && !net.host;
const targets = () => [P, ...remotes.values()].filter(q => q.alive);
const foes = () => isPvp() ? [...remotes.values()].filter(r => r.alive) : enemies;
const near = p => clamp(1 - p.distanceTo(P.pos) / 38, 0.05, 1);
const nameOf = id => id === net.id ? 'Ты' : net.players.get(id)?.name ?? 'Игрок';
function freeSpot(x, z) { for (let i = 0; i < 60; i++) { const a = i * 2.4, r = i * 0.18, q = V(x + Math.cos(a) * r, 0, z + Math.sin(a) * r); if (Math.abs(q.x) < 32 && Math.abs(q.z) < 32 && !W.blocked(q, 0.45, 1.7) && !W.pads.some(p => Math.hypot(p.x - q.x, p.z - q.z) < 2)) return q; } return V(x, 0, z); }
function resetPlayer(first = false) {
  const hp = DIFF[isPvp() ? 1 : match.diff].hp;
  Object.assign(P, { alive: true, h: 1.6, grounded: true, hp, max: hp, ammo: 6, charge: -1, jumps: 0, coyote: 0, buf: 0, dash: 0, dashCd: 0, airDash: true, inv: 1.5, iframe: 0, slide: 0, slideCd: 0, sliding: false, wall: null, wallT: 0, lastWall: null, mantle: null, zip: null, zipCd: 0, parry: 0, parryCd: 0, scoop: 0, reload: 0, triple: 0, stepT: 0, mode: 'run', side: 0, cool: 0.2, groundY: 0 });
  const i = [...net.players.keys()].indexOf(net.id); let s = W.spawns[0];
  if (isPvp() && first) s = W.spawns[(i + 1) % W.spawns.length]; else if (isPvp()) { let best = -1; for (const q of W.spawns) { const d = Math.min(99, ...[...remotes.values()].filter(r => r.alive).map(r => Math.hypot(r.pos.x - q[0], r.pos.z - q[1]))) + Math.random() * 14; if (d > best) { best = d; s = q; } } }
  P.pos.copy(freeSpot(s[0] + (net.on && !isPvp() ? (i - 1) * 1.3 : 0), s[1])); P.vel.set(0, 0, 0);
  yaw = isPvp() ? Math.atan2(P.pos.x, P.pos.z) : 0; pitch = -0.1; P.face = yaw + Math.PI;
}

// ---------- Другие игроки ----------
function nameTag(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 56; const g = c.getContext('2d'); g.font = '700 34px Bahnschrift, "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8; g.lineJoin = 'round'; g.strokeStyle = '#17173acc'; g.strokeText(name, 128, 29); g.fillStyle = '#fff'; g.fillText(name, 128, 29);
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: x, fog: false, depthWrite: false })); s.scale.set(1.9, 0.415, 1); return s;
}
function syncRemotes() {
  for (const [id, r] of remotes) if (!net.players.has(id)) { scene.remove(r.kid.root, r.scarf.mesh, r.tag); remotes.delete(id); }
  for (const [id, p] of net.players) if (id !== net.id && !remotes.has(id)) {
    const k = makeKid({ coat: p.coat, hat: p.hat, scarf: p.hat }), r = { id, kid: k, scarf: new Scarf(scene, p.hat), tag: nameTag(p.name), pos: V(0, 0, 0), vel: V(), to: V(), age: 0, r: 0.36, h: 1.6, alive: true, grounded: true, groundY: 0, face: 0, mode: 'run', hp: 5, score: 0, charge: -1, fl: 3 };
    scene.add(k.root, r.tag); remotes.set(id, r);
  }
}
function drawRemotes(dt) {
  for (const r of remotes.values()) {
    r.age += dt; tA.copy(r.to).addScaledVector(r.vel, Math.min(r.age, 0.15)); r.pos.lerp(tA, r.pos.distanceTo(tA) > 5 ? 1 : 1 - Math.exp(-dt * 15));
    const k = r.kid, d = Math.atan2(Math.sin(r.face - k.root.rotation.y), Math.cos(r.face - k.root.rotation.y)); k.root.rotation.y += d * (1 - Math.exp(-dt * 14)); k.root.position.copy(r.pos); k.held.visible = r.charge >= 0;
    animate(k, { speed: Math.hypot(r.vel.x, r.vel.z), grounded: r.grounded, vy: r.vel.y, mode: r.mode, side: r.fl & 128 ? 1 : -1, wind: r.charge >= 0 ? 0.45 + clamp(r.charge / 0.7, 0, 1) * 0.55 : 0, scoop: !!(r.fl & 32), parry: !!(r.fl & 8) }, dt);
    k.root.visible = r.scarf.mesh.visible = r.tag.visible = r.alive; k.root.updateMatrixWorld(); k.torso.localToWorld(tA.set(0.1, 0.67, -0.24)); r.scarf.update(tA, dt, k.root.rotation.y); r.tag.position.set(r.pos.x, r.pos.y + 2.15, r.pos.z);
  }
}
let sendT = 0, foeT = 0;
function netTick(dt) {
  if ((sendT -= dt) < 0) { sendT = 0.05; send({ k: 's', p: P.pos.toArray().map(r2), v: P.vel.toArray().map(r2), y: r2(P.face), m: MODES.indexOf(P.mode), a: P.grounded | P.alive << 1 | (P.iframe > 0) << 2 | (P.parry > 0) << 3 | P.sliding << 4 | (P.reload > 0) << 5 | (P.side > 0) << 7, hp: P.hp, c: r2(P.charge), sc: score }); }
  if (net.host && !isPvp() && (foeT -= dt) < 0) { foeT = 0.07; send({ k: 'es', q: queue.length, l: enemies.map(e => [e.id, e.type, r2(e.pos.x), r2(e.pos.y), r2(e.pos.z), r2(e.vel.x), r2(e.leap ? 0 : e.vel.y), r2(e.vel.z), r2(e.wind), +e.grounded, e.hp, e.max, e.tg.player ? net.id : e.tg.id]) }); }
}
const fin = (a, n) => Array.isArray(a) && a.length >= n && a.slice(0, n).every(Number.isFinite);
net.handler = m => {
  const r = remotes.get(m.f), playing = mode === 'play';
  if (m.k === 'set' && !net.host) { Object.assign(match, pickMatch(m)); return menu.lobby(); }
  if (m.k === 'start' && !net.host) return begin(pickMatch(m), m);
  if (m.k === 'lobby' && !net.host) return toLobby();
  if (!playing) return;
  if (m.k === 's' && r && fin(m.p, 3) && fin(m.v, 3) && Number.isFinite(m.y)) {
    r.to.fromArray(m.p); r.vel.fromArray(m.v); r.age = 0; r.face = m.y; r.mode = MODES[m.m] ?? 'run'; r.fl = m.a | 0; r.grounded = !!(m.a & 1); const al = !!(m.a & 2); if (al && !r.alive) r.pos.copy(r.to); r.alive = al; r.sliding = !!(m.a & 16); r.h = r.sliding ? 0.85 : 1.6; r.hp = m.hp | 0; r.charge = +m.c || 0; if (m.c < 0) r.charge = -1; r.score = m.sc | 0; if (r.grounded) r.groundY = m.p[1];
  } else if (m.k === 't' && fin(m.p, 3) && fin(m.v, 3)) {
    const foe = m.o[0] === 'e'; if (foe ? m.f !== 'h' : m.o !== m.f) return; ball(V(...m.p), V(...m.v), m.o, clamp(m.d | 0, 1, 2), clamp(+m.s || 1, 0.5, 3), m.i); sfx.foeThrow(near(tA.fromArray(m.p))); const who = foe ? enemies.find(e => 'e' + e.id === m.o) : r; if (who) { who.kid.throwT = 0; who.wind = 0; }
  } else if (m.k === 'x') {
    const b = balls.find(q => q.id === m.i); if (b) { b.life = 0; burst(b.p, 14, 2.6); if (b.mine && m.h) { hitT = 0.14; st.hits++; gain(b.parried ? 100 : b.trick ? 80 : 50, b.parried ? 'Вернул отправителю' : 'Попал'); sfx.hit(); } }
  } else if (m.k === 'r' && fin(m.p, 3) && fin(m.v, 3)) {
    const b = balls.find(q => q.id === m.i); if (b) { b.p.fromArray(m.p); b.v.fromArray(m.v); b.o = m.f; b.mine = b.foe = false; b.dmg = 2; b.life = 4; burst(b.p, 14, 3); }
  } else if (m.k === 'eh' && net.host) { const e = enemies.find(q => q.id === m.e); if (e) damage(e, clamp(m.d | 0, 1, 2), +m.vx || 0, +m.vz || 0, m.f); }
  else if (m.k === 'es' && !net.host) {
    left = m.q | 0; const seen = new Set();
    for (const [id, type, x, y, z, vx, vy, vz, wind, gr, hp, max, tg] of m.l) {
      if (!TYPES[type] || !fin([x, y, z, vx, vy, vz, wind], 7)) continue; seen.add(id); let e = enemies.find(q => q.id === id); if (!e) { e = spawn(type, id, V(x, y, z)); e.net = { p: V(), age: 0 }; e.see = true; }
      e.net.p.set(x, y, z); e.net.age = 0; e.vel.set(vx, vy, vz); if (wind > 0 && e.wind <= 0 && tg === net.id) sfx.warn(); e.wind = wind; e.grounded = !!gr; e.hp = hp; e.max = max; e.tg = tg === net.id ? P : remotes.get(tg) ?? P;
    }
    for (const e of [...enemies]) if (!seen.has(e.id)) removeEnemy(e);
  } else if (m.k === 'ko' && !net.host) { const e = enemies.find(q => q.id === m.e); if (e) knock(e, m.by); }
  else if (m.k === 'w' && !net.host) onWave(m.n | 0);
  else if (m.k === 'pk' && !net.host) placePick(m.t, m.r | 0);
  else if (m.k === 'pt') { const q = picks.find(p => p.r === m.r); if (q) { scene.remove(q.g); picks = picks.filter(p => p !== q); } }
  else if (m.k === 'dn' && r) { r.alive = false; dropSnowman(r.pos, r.face, net.players.get(r.id)?.hat ?? 0xe23b35, 9); onDown(r.id, m.by); }
  else if (m.k === 'end' && !net.host) finish();
};
const pickMatch = m => ({ type: ['pvp', 'free'].includes(m.type) ? m.type : 'coop', map: MAPS[m.map] ? m.map : 0, diff: DIFF[m.diff] ? m.diff : 1 });

// ---------- HUD ----------
$('threats').innerHTML = '<i></i>'.repeat(8); const threatEls = [...$('threats').children];
let hudKey = '', msgT = 0, frost = 0, hitT = 0, sbKey = '';
function say(s, d = 1.6) { $('msg').textContent = s; $('msg').style.opacity = 1; msgT = d; }
function feed(s) { const e = document.createElement('div'); e.textContent = s; $('feed').append(e); while ($('feed').children.length > 5) $('feed').firstChild.remove(); e.onanimationend = () => e.remove(); }
const mult = () => 1 + Math.floor(combo / 2) * 0.5;
function gain(n, why, c = 1) { combo += c; comboT = 5; st.best = Math.max(st.best, mult()); const v = Math.round(n * mult() / 5) * 5; score += v; feed(`${why} +${v}`); }
const table = () => [...net.players.keys()].map(id => { const r = remotes.get(id); return { id, name: net.players.get(id).name, me: id === net.id, hp: r ? r.hp : P.hp, alive: r ? r.alive : P.alive, n: isPvp() ? frags[id] ?? 0 : r ? r.score : score }; }).sort((a, b) => b.n - a.n);
function hud(dt) {
  const rest = enemies.length + (guest() ? left : queue.length), key = [P.hp, P.ammo, score, mult(), wave, rest, P.max, match.type].join();
  if (key !== hudKey) {
    hudKey = key; const row = (n, m) => Array.from({ length: m }, (_, i) => `<b class="${i < n ? '' : 'off'}"></b>`).join('');
    $('hp').innerHTML = row(P.hp, P.max); $('ammo').innerHTML = row(P.ammo, MAXAMMO); $('score').textContent = score.toLocaleString('ru'); $('mult').textContent = mult() > 1 ? '×' + mult().toLocaleString('ru') : '';
    $('wave').textContent = match.type === 'free' ? 'Свободная игра' : isPvp() ? `Бой до ${GOAL} снеговиков` : wave ? `Волна ${wave}, соперников: ${rest}` : '';
  }
  if (net.on) { const T = table(), k = JSON.stringify(T); if (k !== sbKey) { sbKey = k; $('sb').replaceChildren(...T.map(p => { const d = document.createElement('div'), n = document.createElement('span'), v = document.createElement('b'); d.className = (p.me ? 'me' : '') + (p.alive ? '' : ' down'); n.textContent = p.name; v.textContent = p.n.toLocaleString('ru'); d.append(n, v); return d; })); } } $('sb').hidden = !net.on;
  $('cdDash').style.transform = `scaleX(${1 - P.dashCd / 0.8})`; $('cdParry').style.transform = `scaleX(${1 - P.parryCd / 0.75})`;
  if (touch.on) { aimed = !!assist(); $('tDash').style.setProperty('--cd', P.dashCd / 0.8); $('tParry').style.setProperty('--cd', P.parryCd / 0.75); } else aimed = false; $('cross').classList.toggle('lock', aimed);
  $('charge').setAttribute('stroke-dasharray', `${P.charge > 0 ? clamp(P.charge / 0.7, 0, 1) * 100 : 0} 100`); $('cross').style.opacity = P.alive ? 1 : 0;
  hitT -= dt; $('hit').style.opacity = hitT > 0 ? 1 : 0; frost = Math.max(P.hp <= 1 && P.alive && mode === 'play' ? 0.45 : 0, frost - dt * 1.3); $('frost').style.opacity = frost; $('slow').style.opacity = slowmo > 0 ? 0.55 : 0;
  if (msgT > 0 && (msgT -= dt) <= 0) $('msg').style.opacity = 0;
  const boss = enemies.find(e => e.type === 'boss'); $('boss').hidden = !boss; if (boss) $('boss').firstChild.style.transform = `scaleX(${Math.max(0, boss.hp / boss.max)})`;
  $('tip').textContent = !P.alive ? (isPvp() ? `Вернёшься через ${Math.max(1, Math.ceil(respawnT))}` : 'Вернёшься в начале следующей волны') : P.ammo === 0 && P.reload <= 0 ? touch.on ? 'Снежки кончились: жми «Лепить»' : `Снежки кончились: жми ${label(cfg.binds.Fire)} или ${label(cfg.binds.KeyR)}, чтобы слепить` : P.triple > 0 ? `Тройной бросок: ${Math.ceil(P.triple)} с` : '';
  // стрелки: кто замахнулся на тебя вне поля зрения
  let i = 0; for (const e of enemies) { if (e.wind <= 0 || i >= 8 || e.tg !== P) continue; const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, a = Math.atan2(dx, -dz) + yaw, w = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(w) < 0.65) continue; threatEls[i].style.transform = `rotate(${w}rad)`; threatEls[i++].style.opacity = 0.9; } for (; i < 8; i++) threatEls[i].style.opacity = 0;
}

// ---------- Снежки ----------
const G2 = BALLG;
function aimVel(from, to, speed) { const d = tA.subVectors(to, from), T = Math.max(0.05, d.length() / speed); return V(d.x / T, d.y / T + 0.5 * G2 * T, d.z / T); }
let bid = 1;
/** o: id игрока или 'e'+id соперника */
function ball(from, vel, o, dmg = 1, size = 1, id = `${net.id}:${bid++}`) { const m = new THREE.Mesh(ballGeo, ballMat); m.scale.setScalar(size); m.castShadow = true; m.position.copy(from); scene.add(m); const b = { id, p: m.position, v: vel, o, foe: o[0] === 'e', mine: o === net.id, dmg, size, r: 0.17 * size, m, life: 5, tr: 0, from: from.clone() }; balls.push(b); return b; }
function throwNet(from, vel, o, dmg, size, trick) { const b = ball(from, vel, o, dmg, size); b.trick = trick; if (net.on) send({ k: 't', i: b.id, o, p: from.toArray().map(r2), v: vel.toArray().map(r2), d: dmg, s: size }); return b; }
const inside = (p, o, pad) => { const dx = p.x - o.pos.x, dz = p.z - o.pos.z, r = o.r + pad; return dx * dx + dz * dz < r * r && p.y > o.pos.y - pad && p.y < o.pos.y + o.h + pad; };
const gone = (b, h) => { b.life = 0; if (net.on) send({ k: 'x', i: b.id, h }); };
function updateBalls(dt) {
  for (const b of balls) {
    if (b.life <= 0) continue; b.life -= dt; tB.copy(b.v).multiplyScalar(dt); tB.y -= 0.5 * G2 * dt * dt; const hit = W.ray(b.p, tB, 1), danger = !b.mine && (b.foe || isPvp()) && P.alive;
    if (hit) { b.p.addScaledVector(tB, hit.t); tC.copy(b.p).addScaledVector(hit.n, 0.015); const s = b.r * rnd(1.5, 2.3); splats.put(tC.clone(), hit.n, s); burst(b.p, b.r > 0.25 ? 26 : 9, 2.4, 1.2, b.r / 0.17); sfx.splat(near(b.p) * 0.5); b.life = 0; if (b.r > 0.25 && danger && b.p.distanceTo(P.pos) < 1.7) hurt(1, b); continue; }
    b.p.add(tB); b.v.y -= G2 * dt; if ((b.tr -= dt) < 0) { b.tr = 0.035; burst(b.p, 1, 0.25, 0, 0.6); }
    if (b.mine) { for (const e of enemies) if (inside(b.p, e, b.r + 0.13)) { hitEnemy(e, b); gone(b); break; } }
    else if (danger) {
      const d = tC.set(P.pos.x, P.pos.y + P.h * 0.55, P.pos.z).distanceTo(b.p);
      if (P.parry > 0 && d < 1.9) { reflect(b); continue; }
      if (P.iframe > 0 && d < 1.45 && !b.dodged) { b.dodged = true; if (net.on) { P.dashCd = 0; frost = Math.max(frost, 0.25); } else slowmo = 1; P.ammo = Math.min(MAXAMMO, P.ammo + 1); st.dodge++; gain(75, 'Уворот впритык'); sfx.perfect(); }
      if (P.iframe <= 0 && inside(b.p, P, b.r)) { const n = P.hp; hurt(b.dmg, b); gone(b, P.hp < n ? 1 : 0); }
    }
  }
  balls = balls.filter(b => b.life > 0 || (scene.remove(b.m), false));
}
function reflect(b) {
  const e = b.foe ? enemies.find(q => 'e' + q.id === b.o) : remotes.get(b.o), to = e ? V(e.pos.x, e.pos.y + e.h * 0.6, e.pos.z) : b.p.clone().addScaledVector(camera.getWorldDirection(V()), 25);
  b.v = aimVel(b.p, to, 34); b.mine = true; b.foe = false; b.o = net.id; b.dmg = 2; b.life = 4; b.parried = true; if (net.on) send({ k: 'r', i: b.id, p: b.p.toArray().map(r2), v: b.v.toArray().map(r2) });
  P.parryCd = 0.12; st.parry++; gain(50, 'Отбил'); sfx.parry(); burst(b.p, 14, 3); shake = Math.max(shake, 0.15);
}
function hurt(n, b) {
  if (P.inv > 0 || P.iframe > 0 || mode !== 'play' || !P.alive) return;
  P.hp = Math.max(0, P.hp - n); P.inv = isPvp() ? 0.45 : 0.9; frost = 1; shake = 0.5; combo = 0; P.charge = -1; P.wall = P.zip = null; sfx.hurt(); burst(b.p, 22, 3.5);
  P.vel.x += clamp(b.v.x * 0.25, -6, 6); P.vel.z += clamp(b.v.z * 0.25, -6, 6); if (P.hp <= 0) downed(b);
}
function dropSnowman(pos, face, hat, ttl = 1e9) { const g = makeSnowman(hat, 1); g.position.copy(pos); g.rotation.y = face; scene.add(g); snowmen.push({ g, t: 0, s: 1, ttl }); burst(pos, 50, 4, 3); }
function downed(b) {
  P.alive = false; st.deaths++; sfx.over(); dropSnowman(P.pos, P.face, cfg.hat, net.on ? 9 : 1e9); if (!net.on) return finish();
  respawnT = 3; send({ k: 'dn', by: b.o }); onDown(net.id, b.o);
}
/** Кого-то закидали: одинаково считается у всех. */
function onDown(id, by) {
  if (isPvp() && by !== id && net.players.has(by)) { frags[by] = (frags[by] ?? 0) + 1; if (by === net.id) { gain(150, 'Снеговик!'); st.ko++; sfx.ko(); } }
  feed(isPvp() ? `${nameOf(by)} → ${nameOf(id)}` : id === net.id ? 'Тебя закидали' : `${nameOf(id)}: закидали`); checkEnd();
}
function checkEnd() { if (!net.host || mode !== 'play' || match.type === 'free') return; if (isPvp() ? Object.values(frags).some(n => n >= GOAL) : !targets().length) { send({ k: 'end' }); finish(); } }
function hitEnemy(e, b) {
  hitT = 0.14; burst(b.p, 18, 3); st.hits++; const far = b.from.distanceTo(b.p); let n = 50, why = 'Попал';
  if (b.parried) { n = 120; why = 'Вернул отправителю'; } else if (b.trick === 'wall') { n = 130; why = 'С бега по стене'; } else if (b.trick === 'zip') { n = 130; why = 'С троса'; } else if (b.trick === 'slide') { n = 90; why = 'Из подката'; } else if (b.trick === 'air') { n = 80; why = 'В полёте'; } else if (far > 24) { n = 90; why = 'Дальний бросок'; }
  gain(n, why); sfx.hit(); if (guest()) send({ k: 'eh', e: e.id, d: b.dmg, vx: r2(b.v.x), vz: r2(b.v.z) }); else damage(e, b.dmg, b.v.x, b.v.z, net.id);
}
function damage(e, dmg, vx, vz, by) {
  if (!enemies.includes(e)) return; e.hp -= dmg; if (e.type !== 'boss') { e.stag = 0.4; if (e.type !== 'heavy') e.wind = 0; e.vel.x += vx * 0.16; e.vel.z += vz * 0.16; }
  if (e.hp <= 0) { if (net.on) send({ k: 'ko', e: e.id, by }); knock(e, by); }
}
function knock(e, by) {
  if (by === net.id) { sfx.ko(); st.ko++; gain({ boss: 1500, heavy: 300 }[e.type] ?? 150, 'Снеговик!'); } burst(tC.set(e.pos.x, e.pos.y + 1, e.pos.z), 45, 4.5, 3, 1.4);
  const g = makeSnowman(e.kid.hatColor, e.kid.scale); g.position.copy(e.pos); g.rotation.y = e.kid.root.rotation.y; scene.add(g); snowmen.push({ g, t: 0, s: e.kid.scale, ttl: 5 }); removeEnemy(e);
}
function removeEnemy(e) { scene.remove(e.kid.root, e.mark); if (e.line) scene.remove(e.line); enemies = enemies.filter(x => x !== e); }

// ---------- Игрок ----------
const wish = V(), look = V();
function aimPoint() {
  camera.getWorldDirection(look); const o = camera.position, min = camDist + 0.6, start = tA.copy(o).addScaledVector(look, min).clone(); let best = 70;
  const h = W.ray(start, look, best); if (h) best = h.t;
  for (const e of foes()) { // цилиндр с небольшой помощью в прицеливании
    const dx = e.pos.x - start.x, dz = e.pos.z - start.z, l2 = look.x ** 2 + look.z ** 2; if (l2 < 1e-4) continue; const T = (dx * look.x + dz * look.z) / l2; if (T < 0 || T > best) continue;
    const mx = start.x + look.x * T - e.pos.x, mz = start.z + look.z * T - e.pos.z, y = start.y + look.y * T; if (mx * mx + mz * mz < (e.r + 0.22) ** 2 && y > e.pos.y - 0.2 && y < e.pos.y + e.h + 0.25) best = T;
  }
  return start.addScaledVector(look, best);
}
/** Пальцем целиться трудно: ближайший к прицелу видимый соперник, на которого доведётся снежок. */
function assist() {
  if (!touch.on || !P.alive) return null; camera.getWorldDirection(look); let best = null, bs = 1;
  for (const e of foes()) {
    tB.set(e.pos.x, e.pos.y + e.h * 0.6, e.pos.z).sub(camera.position); const d = tB.length(); if (d < camDist || d > 45) continue; tB.divideScalar(d);
    const s = Math.acos(clamp(tB.dot(look), -1, 1)) / Math.min(0.2, 0.06 + 0.9 / d); if (s < bs && !W.ray(camera.position, tB, d - 0.3)) { bs = s; best = e; }
  }
  return best;
}
function throwBall() {
  const c = clamp(P.charge / 0.7, 0, 1); P.charge = -1; if (P.ammo <= 0) return sfx.empty(); P.ammo--; P.cool = 0.16; kid.throwT = 0; st.thrown++;
  const sp = 27 + c * 19, near = assist(), to = near ? V(near.pos.x, near.pos.y + near.h * 0.6, near.pos.z).addScaledVector(V(near.vel.x, 0, near.vel.z), 0.75 * near.pos.distanceTo(P.pos) / sp) : aimPoint(), from = V(P.pos.x, P.pos.y + P.h * 0.95, P.pos.z); from.x += Math.cos(yaw) * 0.4; from.z -= Math.sin(yaw) * 0.4;
  if (W.blocked({ x: from.x, y: from.y, z: from.z }, 0.12, 0.1)) from.set(P.pos.x, P.pos.y + P.h * 0.95, P.pos.z);
  const trick = P.wall ? 'wall' : P.zip ? 'zip' : P.sliding ? 'slide' : !P.grounded ? 'air' : null, v = aimVel(from, to, sp);
  for (const a of P.triple > 0 ? [0, -0.1, 0.1] : [0]) throwNet(from.clone(), v.clone().applyAxisAngle(UP, a), net.id, c >= 1 ? 2 : 1, c >= 1 ? 1.35 : 1, trick); sfx.throw();
}
const canStand = () => !W.blocked(P.pos, P.r, 1.6);
const reach = (v, tx, tz, r) => { const dx = tx - v.x, dz = tz - v.z, l = Math.hypot(dx, dz); if (l <= r) { v.x = tx; v.z = tz; } else { v.x += dx / l * r; v.z += dz / l * r; } };
function updatePlayer(dt) {
  for (const k of ['dashCd', 'inv', 'iframe', 'slideCd', 'zipCd', 'parry', 'parryCd', 'triple', 'cool', 'buf', 'coyote', 'dash', 'slide']) if (P[k] > 0) P[k] = Math.max(0, P[k] - dt);
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + touch.y, s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + touch.x, sy = Math.sin(yaw), cy = Math.cos(yaw);
  wish.set(-sy * f + cy * s, 0, -cy * f - sy * s); const moving = wish.lengthSq() > 0; if (moving) wish.normalize();
  const v = P.vel, p = P.pos; if (pressed.Space) P.buf = 0.13;
  if ((pressed.Parry || pressed.KeyQ) && P.parryCd <= 0) { P.parry = 0.3; P.parryCd = 0.75; sfx.scoop(); }
  // лепка
  if (P.reload > 0) { P.reload -= dt; if (P.reload <= 0) { P.ammo = Math.min(MAXAMMO, P.ammo + 4); sfx.scoop(); } }
  else if ((pressed.KeyR && P.ammo < MAXAMMO || keys.Fire && P.ammo === 0 && P.charge < 0) && P.grounded) { P.reload = 0.55; P.charge = -1; sfx.scoop(); }
  // бросок
  if (keys.Fire && P.cool <= 0 && P.reload <= 0) { if (P.charge < 0) { if (P.ammo > 0) P.charge = 0; else if (pressed.Fire) sfx.empty(); } else P.charge += dt; } else if (!keys.Fire && P.charge >= 0) throwBall();
  // подтягивание
  if (P.mantle) { const m = P.mantle; m.t += dt / m.d; const u = Math.min(1, m.t); p.lerpVectors(m.a, m.b, u); p.y = THREE.MathUtils.lerp(m.a.y, m.b.y, Math.min(1, u * 1.5)); P.mode = 'climb'; if (u >= 1) { P.mantle = null; v.set(m.dir.x * 6, 0, m.dir.z * 6); P.grounded = true; } return; }
  // трос
  if (P.zip) {
    const z = P.zip; z.t += 14 * dt / z.len; if (P.buf > 0 || z.t >= 1) { P.zip = null; P.zipCd = 0.7; v.copy(z.dir).multiplyScalar(10); v.y = P.buf > 0 ? 8.5 : 2; P.jumps = 1; P.airDash = true; P.buf = 0; sfx.jump(); }
    else { p.lerpVectors(z.a, z.b, z.t); p.y -= 2.0; v.copy(z.dir).multiplyScalar(14); P.mode = 'zip'; P.face = Math.atan2(v.x, v.z); return; }
  }
  // рывок
  if (pressed.ShiftLeft && P.dashCd <= 0 && (P.grounded || P.airDash || P.wall)) {
    const d = moving ? wish : tA.set(sy, 0, cy); P.dash = 0.2; P.dashCd = 0.8; P.iframe = 0.34; if (!P.grounded) P.airDash = false; v.set(d.x * 19, P.grounded ? 0 : Math.max(v.y, 1.5), d.z * 19); P.wall = null; P.sliding = false; P.face = Math.atan2(d.x, d.z); sfx.dash(); burst(p, 14, 2.5);
  }
  // подкат
  const crouch = keys.KeyC;
  if (crouch && !P.sliding && P.grounded && P.dash <= 0) { P.sliding = true; P.h = 0.85; const sp = Math.hypot(v.x, v.z); if (sp > 5 && P.slideCd <= 0) { P.slide = 0.85; P.slideCd = 1.1; const b = Math.max(sp, 13) / sp; v.x *= b; v.z *= b; sfx.dash(); } P.scoop = 0; }
  if (P.sliding && (!crouch || !P.grounded) && canStand()) { P.sliding = false; P.h = 1.6; P.slide = 0; }
  const speed = Math.hypot(v.x, v.z);
  if (P.slide > 0 && speed > 5) { if ((P.scoop += dt) > 0.24) { P.scoop = 0; if (P.ammo < MAXAMMO) { P.ammo++; sfx.scoop(); } } if (Math.random() < 0.5) burst(p, 1, 1.4, 1.5); }

  const ws = !P.grounded && P.dash <= 0 ? W.walls(p, P.r, P.h, 0.22) : [], g = P.grounded;
  // подтянуться / перемахнуть
  if (moving) for (const w of g ? W.walls(p, P.r, P.h, 0.12) : ws) {
    const into = -(wish.x * w.n.x + wish.z * w.n.z), up = w.box.y1 - p.y; if (into < 0.6 || up < 0.46 || up > (g ? 1.3 : 2.15) || v.y > 5) continue;
    const b = V(p.x - w.n.x * 0.75, w.box.y1, p.z - w.n.z * 0.75); if (W.blocked(b, P.r, 1.55)) continue;
    P.mantle = { a: p.clone(), b, t: 0, d: 0.12 + up * 0.075, dir: { x: -w.n.x, z: -w.n.z } }; P.wall = null; P.jumps = 0; P.airDash = true; P.lastWall = null; P.sliding = false; P.h = 1.6; P.face = Math.atan2(-w.n.x, -w.n.z); sfx.step(); return;
  }
  // бег по стене
  if (P.wall) { const w = ws.find(q => q.box === P.wall.box && q.n.x === P.wall.n.x && q.n.z === P.wall.n.z); P.wallT -= dt; const ok = w && P.wallT > 0 && moving && wish.x * P.wall.t.x + wish.z * P.wall.t.z > 0.25 && !g; if (!ok) P.wall = null; }
  if (!P.wall && !g && moving && P.dash <= 0) for (const w of ws) {
    if (P.lastWall === w.box || w.box.y1 < p.y + 1.1 || w.box.y1 - w.box.y0 < 2) continue; let tx = -w.n.z, tz = w.n.x; if (tx * v.x + tz * v.z < 0) { tx = -tx; tz = -tz; }
    if (tx * v.x + tz * v.z < 4 || wish.x * tx + wish.z * tz < 0.45) continue;
    P.wall = { box: w.box, n: w.n, t: { x: tx, z: tz } }; P.lastWall = w.box; P.wallT = 1.25; P.jumps = 0; P.airDash = true; v.y = clamp(v.y, 1.2, 3.8); P.stepT = 0; break;
  }
  // прыжок
  if (P.buf > 0) {
    if (P.wall) { const n = P.wall.n, tt = P.wall.t; v.set(n.x * 7.5 + tt.x * 8, 9, n.z * 7.5 + tt.z * 8); P.wall = null; P.buf = 0; P.jumps = 1; sfx.jump(); burst(p, 10, 2); }
    else if (g || P.coyote > 0) { v.y = 8.8; P.jumps = 1; P.buf = P.coyote = 0; P.grounded = false; sfx.jump(); burst(p, 6, 1.6); }
    else if (P.jumps < 2) { v.y = 8; if (moving) { const m = Math.max(speed, 7); v.x = THREE.MathUtils.lerp(v.x, wish.x * m, 0.6); v.z = THREE.MathUtils.lerp(v.z, wish.z * m, 0.6); } P.jumps = 2; P.buf = 0; sfx.jump2(); burst(p, 10, 2, 0); }
  }
  // скорость
  const onIce = P.grounded && W.onIce(p);
  if (P.wall) { const { t: tt, n } = P.wall; reach(v, tt.x * 10 - n.x * 0.6, tt.z * 10 - n.z * 0.6, 40 * dt); v.y -= GRAV * 0.17 * dt; }
  else {
    if (P.dash <= 0) {
      const max = P.sliding && P.slide <= 0 ? 3.2 : P.reload > 0 ? 5 : P.charge > 0.25 ? 6.8 : RUN;
      if (P.slide > 0) reach(v, wish.x * 8, wish.z * 8, 7 * dt); else if (P.grounded) reach(v, wish.x * max, wish.z * max, (onIce ? 9 : speed > max + 1 ? 38 : 62) * dt); else if (moving) reach(v, wish.x * Math.max(max, Math.min(speed, 12)), wish.z * Math.max(max, Math.min(speed, 12)), 24 * dt); else reach(v, 0, 0, 5 * dt);
    }
    v.y -= (P.dash > 0 && !P.grounded ? 0.15 : v.y < 0 ? 1.12 : 1) * GRAV * dt;
  }
  const vy = v.y, was = P.grounded; W.moveBody(P, dt);
  if (P.grounded) { if (!was && vy < -6) { sfx.land(); burst(p, 8, 1.8); shake = Math.max(shake, clamp(-vy / 70, 0, 0.25)); } P.coyote = 0.11; P.jumps = 0; P.airDash = true; P.lastWall = P.wall = null; P.groundY = p.y; } else if (was && P.jumps === 0) P.jumps = P.coyote > 0 ? 0 : 1;
  if (!P.grounded && P.coyote <= 0 && P.jumps === 0) P.jumps = 1;
  // батут, трос
  if (p.y < 0.4 && v.y <= 0) for (const q of W.pads) if (Math.hypot(p.x - q.x, p.z - q.z) < q.r) { v.y = 16.5; P.grounded = false; P.jumps = 1; P.coyote = 0; sfx.pad(); burst(p, 16, 3); }
  if (!P.grounded && P.zipCd <= 0) for (const z of W.zips) { const d = V().subVectors(z.b, z.a), len = d.length(); d.divideScalar(len); const hx = V(p.x, p.y + 1.95, p.z), u = hx.clone().sub(z.a).dot(d) / len; if (u > -0.02 && u < 0.92 && hx.distanceTo(tA.copy(z.a).addScaledVector(d, clamp(u, 0, 1) * len)) < 0.95) { P.zip = { a: z.a, b: z.b, dir: d, len, t: clamp(u, 0.01, 1) }; P.wall = null; P.sliding = false; P.h = 1.6; sfx.pick(); break; } }
  // шаги
  const hs = Math.hypot(v.x, v.z); if ((P.grounded && !P.sliding || P.wall) && hs > 2 && (P.stepT -= dt * hs) < 0) { P.stepT = 2.1; sfx.step(); P.foot = !P.foot; if (P.grounded && !onIce) { const q = P.foot ? 0.15 : -0.15; prints.put(V(p.x + v.z / hs * q, p.y + 0.02, p.z - v.x / hs * q), UP, 0.13, 0.8); } }
  P.mode = P.dash > 0 ? 'dash' : P.wall ? 'wall' : P.sliding ? 'slide' : 'run';
  if (P.wall) P.side = Math.sign(P.wall.n.x * P.wall.t.z - P.wall.n.z * P.wall.t.x);
  const aiming = P.charge >= 0 || kid.throwT < 1 || P.parry > 0; if (aiming) P.face = yaw + Math.PI; else if (hs > 1) P.face = Math.atan2(v.x, v.z);
}
function drawPlayer(dt) {
  kid.root.position.copy(P.pos); const d = Math.atan2(Math.sin(P.face - kid.root.rotation.y), Math.cos(P.face - kid.root.rotation.y)); kid.root.rotation.y += d * (1 - Math.exp(-dt * 15));
  const speed = Math.hypot(P.vel.x, P.vel.z); kid.held.visible = P.charge >= 0;
  animate(kid, { speed, grounded: P.grounded, vy: P.vel.y, mode: P.mode, side: P.side, wind: P.charge >= 0 ? 0.45 + clamp(P.charge / 0.7, 0, 1) * 0.55 : 0, scoop: P.reload > 0, parry: P.parry > 0 }, dt);
  kid.root.visible = !(P.inv > 0 && P.iframe <= 0 && Math.sin(t * 45) > 0.3 && mode === 'play') && camDist > 0.9 && (P.alive || mode === 'menu'); kid.root.updateMatrixWorld(); kid.torso.localToWorld(tA.set(0.1, 0.67, -0.24)); scarf.update(tA, dt, kid.root.rotation.y); scarf.mesh.visible = kid.root.visible;
}
function updateCamera(dt) {
  const F = P.alive ? P : [...remotes.values()].find(r => r.alive) ?? P, want = P.charge > 0.12 ? 3.3 : 4.7, piv = tA.set(F.pos.x, 0, F.pos.z), h = F.pos.y + (F.sliding ? 1.25 : 1.75); updateCamera.y = THREE.MathUtils.lerp(updateCamera.y ?? h, h, 1 - Math.exp(-dt * 18)); piv.y = updateCamera.y;
  camera.rotation.set(pitch, yaw, 0, 'YXZ'); const back = tB.set(0, 0, 1).applyQuaternion(camera.quaternion), right = V(1, 0, 0).applyQuaternion(camera.quaternion);
  const sh = W.ray(piv, right, 0.85), side = sh ? Math.max(0, sh.t - 0.2) : 0.7; piv.addScaledVector(right, side);
  let d = want; const hit = W.ray(piv, back, want + 0.3); if (hit) d = Math.max(0.4, hit.t - 0.3); camDist = d < camDist ? d : THREE.MathUtils.lerp(camDist, d, 1 - Math.exp(-dt * 7));
  camera.position.copy(piv).addScaledVector(back, camDist); camera.position.y = Math.max(0.25, camera.position.y);
  const wr = P.wall ? -P.side * 0.13 : 0; roll = THREE.MathUtils.lerp(roll, wr, 1 - Math.exp(-dt * 9)); camera.rotation.z = roll;
  if (shake > 0) { shake = Math.max(0, shake - dt * 1.6); if (!calm) { const s = shake * shake; camera.position.x += rnd(-s, s); camera.position.y += rnd(-s, s); } }
  const sp = Math.hypot(P.vel.x, P.vel.z), fv = cfg.fov + clamp((sp - 8) * 1.6, 0, 14) - (P.charge > 0.12 ? 9 : 0); camera.fov = THREE.MathUtils.lerp(camera.fov, fv, 1 - Math.exp(-dt * 8)); camera.updateProjectionMatrix();
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Соперники ----------
const TYPES = {
  thrower: { hp: 2, sp: 4.6, pref: 13, cd: 2.4, wind: 0.75, ball: 21, look: { coat: 0x3f7fc4, hat: 0x2b4c8c, scarf: 0xf0efe6 } },
  runner: { hp: 1, sp: 7, pref: 7, cd: 1.9, wind: 0.55, ball: 20, look: { coat: 0x3fae7a, hat: 0x1f6f56, scarf: 0xffc65c, scale: 0.88 } },
  sniper: { hp: 2, sp: 3, pref: 60, cd: 3.4, wind: 1.35, ball: 40, look: { coat: 0xe9e6f5, hat: 0x7b4fa8, scarf: 0x7b4fa8 } },
  heavy: { hp: 6, sp: 3, pref: 11, cd: 3.3, wind: 1.1, ball: 17, size: 2.6, dmg: 2, look: { coat: 0x9b3f56, hat: 0x5c2340, scarf: 0x2e2c4d, scale: 1.4 } },
  boss: { hp: 26, sp: 3.6, pref: 13, cd: 2.2, wind: 0.95, ball: 21, size: 2.4, dmg: 1, look: { coat: 0x2d2a55, hat: 0xff4b3e, scarf: 0xff4b3e, scale: 2.1 } },
};
const markMat = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#ff4b3e'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(27, 12, 10, 26); g.fillRect(27, 43, 10, 9); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; return new THREE.SpriteMaterial({ map: x, depthTest: false, fog: false }); })();
const far = (x, z, d) => targets().every(q => Math.hypot(x - q.pos.x, z - q.pos.z) > d);
let eid = 1;
function spawn(type, id = eid++, at = null) {
  const T = TYPES[type], pos = V();
  if (at) pos.copy(at); else
  if (type === 'sniper') { const free = W.roofs.filter(r => far(r.x, r.z, 12) && !enemies.some(e => Math.hypot(e.pos.x - r.x, e.pos.z - r.z) < 4)), r = free[Math.floor(Math.random() * free.length)] ?? W.roofs[0]; pos.set(r.x, r.y, r.z); }
  else for (let i = 0; i < 200; i++) { pos.set(rnd(-31, 31), 0, rnd(-31, 31)); if (!(type === 'boss' || type === 'heavy' ? W.navBig : W.nav).isSolid(pos.x, pos.z) && far(pos.x, pos.z, 16)) break; }
  const sc = T.look.scale ?? 1, k = makeKid(T.look); k.root.position.copy(pos); scene.add(k.root); const mark = new THREE.Sprite(markMat); mark.visible = false; mark.scale.setScalar(0.62); scene.add(mark);
  const hp = Math.round((T.hp + (type === 'boss' ? (wave / 5 - 1) * 12 : 0)) * (type === 'boss' || type === 'heavy' ? 1 + 0.5 * remotes.size : 1)), e = { type, id, tg: P, tgT: 0, T, pos, vel: V(), r: Math.min(0.9, 0.38 * sc), h: 1.6 * sc, grounded: true, hp, max: hp, kid: k, mark, wind: 0, cd: rnd(1, 2.5), stag: 0, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: rnd(1, 3), leap: null, leapCd: rnd(2, 4), blind: 0, dir: V(), face: 0, see: false, seeT: Math.random() * 0.2 };
  if (type === 'sniper') { e.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V()]), new THREE.LineBasicMaterial({ color: 0xff4b3e, transparent: true, fog: false })); e.line.frustumCulled = false; e.line.visible = false; scene.add(e.line); }
  enemies.push(e); burst(tC.set(pos.x, pos.y + 1, pos.z), 25, 3, 2); return e;
}
function startLeap(e) {
  const P = e.tg;
  for (let i = 0; i < 14; i++) { const a = rnd(0, 6.283), r = rnd(2.5, 6), x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r; if (Math.abs(x) > 32 || Math.abs(z) > 32) continue; const y = W.supportY(x, z, P.groundY + 1), b = V(x, y, z); if (Math.abs(y - P.groundY) > 1.5 || W.blocked(b, e.r, e.h) || Math.abs(W.supportY(x + 0.4, z + 0.4, P.groundY + 1) - y) > 0.1 || Math.abs(W.supportY(x - 0.4, z - 0.4, P.groundY + 1) - y) > 0.1) continue; e.leap = { a: e.pos.clone(), b, t: 0, d: 0.75 + e.pos.distanceTo(b) * 0.025 }; e.wind = 0; burst(e.pos, 10, 2); return; }
}
function hopRoof(e) {
  const free = W.roofs.filter(r => { const l = Math.hypot(r.x - e.pos.x, r.z - e.pos.z); return l > 5 && l < 32 && !enemies.some(o => o !== e && Math.hypot(o.pos.x - r.x, o.pos.z - r.z) < 4); });
  if (free.length) { const r = free[Math.floor(Math.random() * free.length)], b = V(r.x, r.y, r.z); e.leap = { a: e.pos.clone(), b, t: 0, d: 0.75 + e.pos.distanceTo(b) * 0.025 }; e.blind = 0; burst(e.pos, 10, 2); }
}
const eye = V(), chest = V();
/** У гостя: соперники хозяина, сглаженные между снимками. */
function updateGhosts(dt) {
  for (const e of enemies) { const n = e.net; n.age += dt; tA.copy(n.p).addScaledVector(e.vel, Math.min(n.age, 0.12)); e.pos.lerp(tA, e.pos.distanceTo(tA) > 6 ? 1 : 1 - Math.exp(-dt * 13)); if (e.wind > 0) e.wind = Math.max(0.01, e.wind - dt); const q = e.tg; drawEnemy(e, dt, q.pos.x - e.pos.x, q.pos.z - e.pos.z); }
}
function updateEnemies(dt) {
  const D = DIFF[match.diff], live = targets(); let winding = enemies.filter(e => e.wind > 0).length; const maxWind = 2 + Math.floor(wave / 3) + match.diff + remotes.size;
  for (const e of [...enemies]) {
    if ((e.tgT -= dt) < 0 || !e.tg.alive) { e.tgT = 1; let b = 1e9; for (const q of live) { const l = q.pos.distanceTo(e.pos); if (l < b) { b = l; e.tg = q; } } }
    const P = e.tg; chest.set(P.pos.x, P.pos.y + P.h * 0.6, P.pos.z);
    const T = e.T, dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, dist = Math.hypot(dx, dz) || 1; eye.set(e.pos.x, e.pos.y + e.h * 0.9, e.pos.z);
    if ((e.seeT -= dt) < 0) { e.seeT = 0.15; e.see = W.clear(eye, chest); } e.blind = e.see ? 0 : e.blind + dt; e.cd -= dt; e.leapCd -= dt; e.stag -= dt;
    if (e.leap) { const l = e.leap; l.t += dt / l.d; const u = Math.min(1, l.t); e.pos.lerpVectors(l.a, l.b, u); e.pos.y += Math.sin(u * Math.PI) * (2.6 + Math.max(0, l.b.y - l.a.y) * 0.35); e.grounded = false; e.vel.set(0, 1, 0); if (u >= 1) { e.leap = null; e.leapCd = rnd(3, 5); e.vel.set(0, 0, 0); burst(e.pos, 10, 2); } drawEnemy(e, dt, dx, dz); continue; }
    // движение
    const big = e.type === 'boss', nv = big || e.type === 'heavy' ? W.navBig : W.nav, high = P.groundY > 2.5, d = e.dir; let sp = T.sp * D.sp;
    if ((e.strafeT -= dt) < 0) { e.strafeT = rnd(1, 3); e.strafe *= Math.random() < 0.6 ? -1 : 1; }
    if (e.type === 'sniper' && e.pos.y > 2) { // выходит к краю крыши, ближнему к игроку; если не видно, перескакивает на другую
      d.set(dx / dist, 0, dz / dist); const ok = (x, z) => Math.abs(W.supportY(e.pos.x + x, e.pos.z + z, e.pos.y + 0.2) - e.pos.y) < 0.3;
      if (e.see && e.blind === 0 && (e.edge = (e.edge ?? 0) + dt) > 0.5) sp = 0; else if (!e.see) e.edge = 0;
      if (!ok(d.x * 0.55, d.z * 0.55)) { if (ok(Math.sign(dx) * 0.55, 0)) d.set(Math.sign(dx), 0, 0); else if (ok(0, Math.sign(dz) * 0.55)) d.set(0, 0, Math.sign(dz)); else sp = 0; }
      if (e.blind > 4 && e.leapCd < 0 && e.wind <= 0) hopRoof(e);
    }
    else if (e.pos.y > 1.5) { d.set(-dz / dist * e.strafe, 0, dx / dist * e.strafe); if (W.supportY(e.pos.x + d.x, e.pos.z + d.z, e.pos.y + 0.2) < e.pos.y - 0.5) { sp = 0; e.strafe *= -1; } }
    else if (e.see && dist < T.pref) { const back = dist < T.pref * 0.55 ? -0.9 : 0; d.set(-dz / dist * e.strafe + dx / dist * back, 0, dx / dist * e.strafe + dz / dist * back).normalize(); sp *= 0.75; if (nv.isSolid(e.pos.x + d.x * 1.3, e.pos.z + d.z * 1.3)) { e.strafe *= -1; e.strafeT = 1; nv.dir(e.pos.x, e.pos.z, d); } }
    else if (high && !e.see && dist < 11 && !nv.isSolid(e.pos.x - dx / dist * 1.3, e.pos.z - dz / dist * 1.3)) d.set(-dx / dist, 0, -dz / dist);
    else nv.dir(e.pos.x, e.pos.z, d);
    if (e.wind > 0) sp *= big ? 0.4 : 0.12; if (e.stag > 0) sp = 0;
    for (const o of enemies) if (o !== e) { const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z, l = Math.hypot(ox, oz); if (l < 1.5 && l > 0.01 && e.pos.y < 1.5) { d.x += ox / l * 0.7; d.z += oz / l * 0.7; } }
    if (sp > 1.5 && e.pos.y < 1.5 && Math.hypot(e.vel.x, e.vel.z) < 0.4) { if ((e.stuck = (e.stuck ?? 0) + dt) > 0.7) { e.stuck = 0; e.strafe *= -1; if (e.grounded) e.vel.y = 8; } } else e.stuck = 0;
    reach(e.vel, d.x * sp, d.z * sp, (e.stag > 0 ? 14 : 26) * dt); e.vel.y -= GRAV * dt; W.moveBody(e, dt);
    // прыжки: паркур за игроком и увороты
    if (e.type === 'runner' && e.leapCd < 0 && e.wind <= 0 && dist < 17 && Math.abs(P.groundY - e.pos.y) > 1.5 && P.grounded) startLeap(e);
    if (e.grounded && e.wind <= 0 && !big && e.type !== 'heavy') for (const b of balls) if (!b.foe && !b.seen?.has(e) && b.p.distanceTo(eye) < 7) { (b.seen ??= new Set()).add(e); if (Math.random() < (e.type === 'runner' ? 0.45 : 0.18) + match.diff * 0.06) { e.vel.y = 7.5; if (sp > 0 || e.type !== 'sniper') { e.vel.x += -dz / dist * 5 * e.strafe; e.vel.z += dx / dist * 5 * e.strafe; } } }
    // атака
    if (e.wind > 0) {
      e.wind -= dt; if (!e.see && e.blind > 0.6) { e.wind = 0; e.cd = 0.8; }
      else if (e.wind <= 0) {
        const from = eye.clone(); from.y += 0.15 * (T.look.scale ?? 1); const T0 = from.distanceTo(chest) / T.ball, L = D.lead * rnd(0.4, 1.1), to = chest.clone(); to.x += P.vel.x * T0 * L + rnd(-0.3, 0.3); to.z += P.vel.z * T0 * L + rnd(-0.3, 0.3); if (!P.grounded) to.y += clamp(P.vel.y * T0 * 0.3, -1, 1);
        const v = aimVel(from, to, T.ball), fan = big ? (Math.random() < 0.5 ? [0, -0.17, 0.17] : [0, -0.12, 0.12, -0.24, 0.24]) : [0]; for (const a of fan) throwNet(from.clone(), v.clone().applyAxisAngle(UP, a), 'e' + e.id, T.dmg ?? 1, big ? 1.7 : T.size ?? 1);
        e.kid.throwT = 0; e.cd = T.cd * D.cd * rnd(0.75, 1.3); sfx.foeThrow(near(e.pos));
      }
    } else if (live.length && e.cd < 0 && e.see && e.stag <= 0 && winding < maxWind && dist < (e.type === 'sniper' ? 70 : 26)) { e.wind = T.wind; winding++; if (P.player) sfx.warn(); }
    drawEnemy(e, dt, dx, dz);
  }
}
function drawEnemy(e, dt, dx, dz) {
  const k = e.kid, sp = Math.hypot(e.vel.x, e.vel.z); k.root.position.copy(e.pos); const face = e.wind > 0 || e.see || sp < 0.5 ? Math.atan2(dx, dz) : Math.atan2(e.vel.x, e.vel.z), d = Math.atan2(Math.sin(face - k.root.rotation.y), Math.cos(face - k.root.rotation.y)); k.root.rotation.y += d * (1 - Math.exp(-dt * 11));
  const w = e.wind > 0 ? 1 - e.wind / e.T.wind : 0; animate(k, { speed: sp, grounded: e.grounded, vy: e.vel.y, mode: 'run', wind: e.wind > 0 ? 0.3 + w * 0.7 : 0, scoop: e.stag > 0 }, dt); k.held.visible = e.wind > 0; k.held.scale.setScalar((e.T.size ?? 1) / (e.T.look.scale ?? 1));
  e.mark.visible = e.wind > 0; e.mark.position.set(e.pos.x, e.pos.y + e.h + 0.75, e.pos.z);
  if (e.line) { e.line.visible = e.wind > 0; if (e.wind > 0) { const a = e.line.geometry.attributes.position; a.setXYZ(0, e.pos.x, e.pos.y + 1.4, e.pos.z); a.setXYZ(1, e.tg.pos.x, e.tg.pos.y + e.tg.h * 0.6, e.tg.pos.z); a.needsUpdate = true; e.line.material.opacity = 0.25 + w * 0.75; } }
}

// ---------- Волны и бонусы ----------
function nextWave() {
  wave++; queue = []; const n = Math.min(18, Math.round((2 + wave * 1.3) * (1 + 0.45 * remotes.size))); if (wave % 5 === 0) queue.push('boss');
  for (let i = queue.length ? 5 : 0; i < n; i++) { const r = Math.random(); queue.push(wave >= 4 && r < 0.16 ? 'heavy' : wave >= 3 && r < 0.36 ? 'sniper' : wave >= 2 && r < 0.62 ? 'runner' : 'thrower'); }
  nextWave.t = 0.8; if (net.on) send({ k: 'w', n: wave }); onWave(wave); if (wave > 1) { addPick('cocoa'); if (wave % 2 === 0) addPick('triple'); }
}
function onWave(n) { if (guest() && n > 1) gain(200 * (n - 1), 'Волна пройдена', 0); wave = st.wave = n; if (!P.alive) resetPlayer(); say(n % 5 === 0 ? `Волна ${n}: вожак двора` : `Волна ${n}`); sfx.wave(); }
function addPick(type) {
  if (picks.filter(p => p.type === type).length > 1) return; const free = W.roofs.map((_, i) => i).filter(i => !picks.some(p => p.r === i) && far(W.roofs[i].x, W.roofs[i].z, 7)); if (!free.length) return;
  const r = free[Math.floor(Math.random() * free.length)]; if (net.on) send({ k: 'pk', t: type, r }); placePick(type, r);
}
function placePick(type, i) {
  const r = W.roofs[i]; if (!r || picks.some(p => p.r === i)) return; const g = new THREE.Group(), c = type === 'cocoa' ? 0xff6a55 : 0x8fd0ff, m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.35 });
  const add = (geo, x = 0, y = 0, z = 0, q = m) => { const o = new THREE.Mesh(geo, q); o.position.set(x, y, z); g.add(o); return o; };
  if (type === 'cocoa') { add(new THREE.CylinderGeometry(0.34, 0.28, 0.6, 18)); add(new THREE.TorusGeometry(0.18, 0.055, 8, 16), 0.38); add(new THREE.CylinderGeometry(0.29, 0.29, 0.03, 18), 0, 0.3, 0, new THREE.MeshStandardMaterial({ color: 0x5b3323 })); } else for (let i = 0; i < 3; i++) add(new THREE.IcosahedronGeometry(0.25, 2), Math.cos(i * 2.09) * 0.28, 0, Math.sin(i * 2.09) * 0.28);
  add(new THREE.CylinderGeometry(0.3, 0.3, 24, 12, 1, true), 0, 12, 0, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  g.position.set(r.x, r.y + 0.9, r.z); scene.add(g); picks.push({ type, r: i, x: r.x, z: r.z, y: r.y, g });
}
let navT = 0, pickT = 0;
function updateWorld(dt) {
  if (!guest() && !isPvp()) {
    if (!enemies.length && !queue.length) { if (waveWait <= 0) { waveWait = wave ? 3.2 : 1; if (wave) { gain(200 * wave, 'Волна пройдена', 0); say('Двор чист'); } } else if ((waveWait -= dt) <= 0) nextWave(); }
    if (queue.length && enemies.length < 8 + remotes.size * 2 && (nextWave.t -= dt) < 0) { spawn(queue.shift()); nextWave.t = 0.7; }
    if ((navT -= dt) < 0) { navT = 0.25; const q = targets().map(p => p.pos); if (q.length) { W.nav.update(q); if (enemies.some(e => e.type === 'boss' || e.type === 'heavy')) W.navBig.update(q); } }
  }
  if (isPvp()) { if (net.host && (pickT -= dt) < 0) { pickT = 14; addPick(Math.random() < 0.6 ? 'cocoa' : 'triple'); } if (!P.alive && (respawnT -= dt) <= 0) resetPlayer(); }
  picks = picks.filter(q => {
    q.g.rotation.y += dt * 1.6; q.g.position.y = q.y + 0.9 + Math.sin(t * 2.4) * 0.12; if (!P.alive || Math.hypot(q.x - P.pos.x, q.z - P.pos.z) > 1.3 || Math.abs(q.y - P.pos.y) > 1.8) return true;
    if (q.type === 'cocoa') { if (P.hp >= P.max) return true; P.hp = Math.min(P.max, P.hp + 2); feed('Какао: согрелся'); } else { P.triple = 14; P.ammo = MAXAMMO; feed('Тройной бросок'); } sfx.pick(); scene.remove(q.g); if (net.on) send({ k: 'pt', r: q.r }); return false;
  });
  if (comboT > 0 && (comboT -= dt) <= 0) combo = 0;
}

// ---------- Режимы ----------
let everLocked = false, noLock = false, aimed = false; const edge = { x: 0, y: 0 };
function clearAll() { [...enemies].forEach(removeEnemy); balls.forEach(b => scene.remove(b.m)); snowmen.forEach(s => scene.remove(s.g)); picks.forEach(p => scene.remove(p.g)); balls = []; snowmen = []; picks = []; queue = []; pd.forEach(q => { q.l = 0; }); splats.clear(); prints.clear(); }
/** Начать матч. info приходит гостю: волна, счёт и бонусы уже идущей игры. */
function begin(m, info = {}) {
  match = m; initAudio(); setMap(m.map); clearAll(); wave = info.wave | 0; score = combo = comboT = slowmo = waveWait = left = 0; pickT = 6; hudKey = sbKey = ''; frags = { ...(info.frags ?? {}) }; st = { hits: 0, thrown: 0, ko: 0, dodge: 0, parry: 0, wave, best: 1, deaths: 0 }; $('feed').innerHTML = '';
  for (const r of remotes.values()) { r.alive = true; r.score = 0; r.hp = 5; } resetPlayer(true); for (const [ty, r] of info.picks ?? []) placePick(ty, r);
  mode = 'play'; overlay = false; menu.hide(); $('hud').hidden = false; document.body.classList.add('playing'); setMusic(cfg.music); last = performance.now(); if (isPvp()) say(m.type === 'free' ? 'Свободная игра' : `Бой до ${GOAL} снеговиков`, 2.2); lock();
}
function lock() {
  if (touch.on) return fullscreen();
  const el = renderer.domElement; let r; try { r = el.requestPointerLock(); } catch { r = Promise.reject(); }
  return Promise.resolve(r).catch(() => { if (everLocked) setTimeout(() => { if (mode === 'play' && !overlay && !document.pointerLockElement) Promise.resolve(el.requestPointerLock()).catch(() => pause()); }, 1100); else noLock = true; });
}
function release() { for (const k in keys) keys[k] = false; resetTouch(); }
function pause() { // по сети мир не останавливается, только открывается меню
  if (mode !== 'play' || overlay) return; release(); P.charge = -1; if (net.on) overlay = true; else { mode = 'pause'; setMusic(false); } document.body.classList.remove('playing'); menu.show('pause');
}
function resume() { initAudio(); if (mode === 'pause') mode = 'play'; overlay = false; menu.hide(); document.body.classList.add('playing'); setMusic(cfg.music); last = performance.now(); lock(); }
function finish() {
  if (mode !== 'play') return; mode = 'over'; overlay = false; release(); setMusic(false); $('msg').style.opacity = 0; const id = MAPS[match.map].id, best = cfg.best[id] ?? 0; if (!net.on && score > best) { cfg.best[id] = score; save(); }
  const T = net.on ? table() : null, type = match.type, mine = [['Очки', score.toLocaleString('ru')], ...(type === 'pvp' ? [['Закидали тебя', st.deaths]] : [['Волна', wave]]), ['Слеплено снеговиков', st.ko], ['Точность', st.thrown ? Math.min(100, Math.round(st.hits / st.thrown * 100)) + '%' : '0%'], ['Уворотов впритык', st.dodge], ['Отбито снежков', st.parry], ['Лучший множитель', '×' + st.best.toLocaleString('ru')]];
  const title = type === 'pvp' ? (T[0].me ? 'Победа!' : `Победа: ${T[0].name}`) : net.on ? 'Всех закидали' : 'Тебя закидали', lead = type !== 'solo' ? '' : score > best ? 'Зато это твой новый рекорд на этой карте.' : `Рекорд карты: ${best.toLocaleString('ru')}.`;
  if (type === 'pvp') T[0].me ? sfx.wave() : sfx.over();
  setTimeout(() => { if (mode !== 'over') return; document.exitPointerLock?.(); document.body.classList.remove('playing'); $('hud').hidden = true; menu.results({ title, lead, mine, table: T, pvp: type === 'pvp' }); }, 1700);
}
function toMenu(screen = 'home') { mode = 'menu'; overlay = false; release(); setMusic(false); document.exitPointerLock?.(); clearAll(); P.alive = true; $('hud').hidden = true; document.body.classList.remove('playing'); setMap(net.on ? match.map : cfg.map); menu.show(screen); }
function toLobby() { toMenu('lobby'); }
const wire = () => ({ type: match.type, map: match.map, diff: match.diff });
net.onRoster = m => {
  syncRemotes(); if (m.join && m.join !== net.id) { menu.toast(`${nameOf(m.join)} в комнате`); sfx.pick(); } if (m.left) { menu.toast(`${m.name ?? 'Игрок'} выходит из комнаты`); if (mode === 'play') checkEnd(); }
  if (net.host && m.join) { sendTo(m.join, { k: 'set', ...wire() }); if (mode === 'play') sendTo(m.join, { k: 'start', ...wire(), wave, frags, picks: picks.map(p => [p.type, p.r]) }); }
  menu.lobby();
};
net.info = () => ({ map: match.map, type: match.type, play: mode === 'play' });
net.onClosed = why => { syncRemotes(); toMenu('friends'); menu.toast(why); };
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) { everLocked = true; noLock = false; } else if (mode === 'play') pause(); });
addEventListener('blur', () => { if (mode === 'play') { document.exitPointerLock?.(); pause(); } });
addEventListener('mousemove', e => {
  edge.x = e.clientX / innerWidth * 2 - 1; edge.y = e.clientY / innerHeight * 2 - 1; if (touch.on) return; if (mode === 'menu' && e.buttons && menu.current === 'hero') heroTurn += e.movementX * 0.012;
  if (mode !== 'play' || overlay || !(document.pointerLockElement || noLock) || Math.abs(e.movementX) > 400) return; const s = 0.0022 * cfg.sens * camera.fov / 68; yaw -= e.movementX * s; pitch = clamp(pitch - e.movementY * s * (cfg.invert ? -1 : 1), -1.25, 1.2);
});
const down = k => { if (!keys[k]) pressed[k] = true; keys[k] = true; }, live = () => mode === 'play' && !overlay;
const act = code => actionOf(cfg.binds, code);
addEventListener('keydown', e => { const a = act(e.code); if (a === 'KeyM' && !e.repeat && e.target.tagName !== 'INPUT') menu.toast(toggleMute() ? 'Звук выключен' : 'Звук включён'); if (!live()) return; if (e.code === 'Escape') { e.stopImmediatePropagation(); return pause(); } if (a && touch.on) { setTouch(false); lock(); } if (a || (!e.metaKey && !e.ctrlKey)) e.preventDefault(); if (a && !e.repeat) down(a); });
addEventListener('keyup', e => { const a = act(e.code); if (a) keys[a] = false; if (live()) e.preventDefault(); });
addEventListener('mousedown', e => { if (!live() || touch.on) return; if (e.button) e.preventDefault(); const a = act('Mouse' + e.button); if (a) down(a); });
addEventListener('mouseup', e => { if (e.button > 2) e.preventDefault(); const a = act('Mouse' + e.button); if (a) keys[a] = false; });
addEventListener('contextmenu', e => e.preventDefault());

// ---------- Телефон ----------
initTouch({
  live, down, pause, up: k => { const off = () => { keys[k] = false; }; if (pressed[k]) requestAnimationFrame(() => requestAnimationFrame(off)); else off(); }, // короткий тап не должен потеряться между кадрами
  look(dx, dy) { const s = 0.0052 * cfg.sens * camera.fov / 68 * (aimed ? 0.6 : 1); yaw -= dx * s; pitch = clamp(pitch - dy * s * 0.8 * (cfg.invert ? -1 : 1), -1.25, 1.2); },
});
let heroX = null; addEventListener('pointermove', e => { if (e.pointerType !== 'touch' || mode !== 'menu' || menu.current !== 'hero') return; if (heroX !== null) heroTurn += (e.clientX - heroX) * 0.012; heroX = e.clientX; });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { heroX = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden && touch.on) pause(); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && touch.on) pause(); }); // кнопка «назад» на Android
const upright = () => touch.on && mode === 'play' && !net.on && innerHeight > innerWidth; // просим повернуть телефон, игра ждёт
/** На слабом телефоне сами снижаем разрешение, а потом убираем тени. */
let slowT = 0, slowN = 0, eco = 0;
function watchSpeed(ms) {
  if (!touch.on || mode !== 'play' || document.hidden || eco >= 3) return; slowT += ms; slowN++; if (slowT < 3000) return;
  if (slowT / slowN > 30) { eco++; quality(); } slowT = slowN = 0;
}

// ---------- Меню ----------
function quality() { renderer.setPixelRatio((cfg.high ? Math.min(devicePixelRatio, 1.75) : coarse ? Math.min(devicePixelRatio, 1.3) : 1) * [1, 0.8, 0.62, 0.62][eco]); sun.castShadow = eco < 3; const s = cfg.high ? 2048 : 1024; if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; } resize(); }
let heroTurn = 0;
const menu = initMenu({
  cfg, save, MAPS, net, sfx, match: () => match, initAudio,
  solo: () => begin({ type: 'solo', map: cfg.map, diff: cfg.diff }),
  again: () => net.on ? (net.host && send({ k: 'lobby' }), toLobby()) : begin(match), resume, toMenu,
  pickMap(i) { if (net.on) match.map = i; else { cfg.map = i; save(); } setMap(i); if (net.host) send({ k: 'set', ...wire() }); },
  setMatch(o) { Object.assign(match, o); if (net.host) send({ k: 'set', ...wire() }); }, showMap: setMap,
  async create() { const c = await createRoom(cfg); match = { type: 'free', map: cfg.map, diff: cfg.diff }; syncRemotes(); setListed(cfg.listed); return c; }, setListed, watchRooms, async join(code) { await joinRoom(code, cfg); syncRemotes(); },
  leaveRoom() { leave(); syncRemotes(); toMenu('friends'); }, startNet() { send({ k: 'start', ...wire() }); begin({ ...match }); },
  restyle, apply() { setVolume(cfg.vol); quality(); }, playing: () => mode === 'play' || mode === 'pause',
});
const mCam = { p: V(0, 12, 30), q: new THREE.Quaternion() }; const dummy = new THREE.PerspectiveCamera();
function menuCamera(dt) {
  const i = net.on ? match.map : cfg.map, [hx, hz] = MAPS[i].hero, scr = menu.current, fly = scr === 'maps' || scr === 'friends', wide = innerWidth / innerHeight, n = remotes.size;
  P.pos.set(hx, 0, hz); P.vel.set(0, 0, 0); P.mode = 'run'; P.grounded = true; P.charge = -1; P.parry = P.reload = P.inv = P.iframe = 0; P.face = (scr === 'hero' ? heroTurn : 0) - 0.18 + Math.sin(t * 0.5) * 0.06;
  let k = 0; for (const r of remotes.values()) { k++; r.alive = true; r.vel.set(0, 0, 0); r.to.set(hx + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 1.15, 0, hz - 0.25 * k); r.age = 0; r.face = 0; r.mode = 'run'; r.grounded = true; r.charge = -1; r.fl = 3; }
  if (fly) { const a = t * 0.08 + 1.1; dummy.position.set(Math.cos(a) * 34, 17, Math.sin(a) * 34); dummy.lookAt(0, 1, 0); }
  else { const d = scr === 'hero' ? 3.5 : scr === 'lobby' ? 4.6 + n * 0.45 : 4.4, sh = (scr === 'lobby' ? 0.3 : 0.27) * d * Math.min(wide, 2) * (wide < 1.1 ? 0.6 : 1); dummy.position.set(hx - sh + Math.sin(t * 0.3) * 0.12, 1.55 + Math.sin(t * 0.4) * 0.05, hz + d); dummy.rotation.set(0.02, 0, 0); }
  const f = 1 - Math.exp(-dt * 3.2); mCam.p.lerp(dummy.position, f); mCam.q.slerp(dummy.quaternion, f); camera.position.copy(mCam.p); camera.quaternion.copy(mCam.q); if (Math.abs(camera.fov - 58) > 0.1) { camera.fov = 58; camera.updateProjectionMatrix(); }
}

// ---------- Цикл ----------
let last = performance.now();
function tick(dt) {
  t += dt; skyU.t.value = t; for (const s of spinners) s.rotation.y = t * 0.8;
  if (mode === 'play' || mode === 'over') {
    let ws = 1, ps = 1; if (slowmo > 0) { slowmo -= dt; ws = 0.28; ps = 0.7; }
    const n = Math.max(1, Math.ceil(dt * 100)); for (let i = 0; i < n; i++) { if (mode === 'play' && P.alive) updatePlayer(dt * ps / n); for (const k in pressed) delete pressed[k]; updateBalls(dt * ws / n); if (!guest()) updateEnemies(dt * ws / n); }
    if (guest()) updateGhosts(dt); drawRemotes(dt);
    if (mode === 'play' && noLock && !overlay && !touch.on) { const k = v => Math.sign(v) * Math.max(0, Math.abs(v) - 0.72) / 0.28; yaw -= k(edge.x) * 3 * cfg.sens * dt; pitch = clamp(pitch - k(edge.y) * 1.2 * cfg.sens * dt, -1.25, 1.2); }
    if (mode === 'play') { updateWorld(dt * ws); if (net.on) netTick(dt); } drawPlayer(dt * ps);
    snowmen = snowmen.filter(s => { s.t += dt; const g = clamp(s.t * 5, 0.05, 1); s.g.scale.set(s.s * (2 - g), s.s * g, s.s * (2 - g)); if (s.t > s.ttl) s.g.position.y -= dt * 0.7; return s.t < s.ttl + 3.5 || (scene.remove(s.g), false); });
    updateParts(dt * ws); updateCamera(dt); hud(dt);
  } else if (mode === 'menu') { menuCamera(dt); drawPlayer(dt); drawRemotes(dt); updateParts(dt); }
  if (mode !== 'pause') updateFlakes(dt, t);
}
function frame(draw) { const now = performance.now(), dt = Math.min(net.on ? 0.3 : 0.05, (now - last) / 1000); if (draw) watchSpeed(now - last); last = now; if (!dbg?.hold && !upright()) tick(dt); if (draw) renderer.render(scene, camera); }
// Скрытая или перекрытая вкладка почти не рисует кадры, но по сети игра должна идти: тикаем из воркера
const pulse = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' }))); pulse.onmessage = () => { if (net.on && ready && performance.now() - last > 90) frame(false); };
// Отладка: открыть с #debug
const dbg = location.hash === '#debug' ? (window.__g = { P, W, THREE, V, touch, assist, look: () => [yaw, pitch], keys, pressed, camera, renderer, cfg, net, remotes, menu, hold: false, tick, down, begin, spawn, ball, nextWave, setMap, toMenu, addPick, hitEnemy, get mode() { return mode; }, get match() { return match; }, get enemies() { return enemies; }, get balls() { return balls; }, get picks() { return picks; }, get score() { return score; }, get frags() { return frags; }, get wave() { return wave; }, set wave(v) { wave = v; }, get slowmo() { return slowmo; }, setLook(a, b) { yaw = a; pitch = b; }, render: () => renderer.render(scene, camera), clearFoes() { [...enemies].forEach(removeEnemy); queue = []; waveWait = 1e9; }, st: () => st }) : null;

// Старт: снимаем миниатюры карт прямо из игры
let ready = false; setVolume(cfg.vol);
(async () => {
  const shots = []; kid.root.visible = scarf.mesh.visible = false; renderer.setPixelRatio(1); renderer.setSize(480, 270, false); camera.aspect = 16 / 9; camera.fov = 50; camera.updateProjectionMatrix();
  for (let i = 0; i < MAPS.length; i++) { await new Promise(r => setTimeout(r)); setMap(i); camera.position.set(27, 15, 31); camera.lookAt(0, 2, 0); renderer.render(scene, camera); shots.push(renderer.domElement.toDataURL('image/jpeg', 0.85)); }
  setMap(cfg.map); quality(); ready = true; last = performance.now(); mCam.p.set(MAPS[cfg.map].hero[0], 5, MAPS[cfg.map].hero[1] + 9); menu.ready(shots); renderer.setAnimationLoop(() => frame(true));
})();
