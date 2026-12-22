// Комната по WebRTC (PeerJS). Звезда: хозяин пересылает сообщения остальным.
import { Peer } from 'peerjs';
const PREFIX = 'snezhki-na-kryshah-', ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', MAX = 6, VERSION = 3;
const RELAY = new Set(['s', 't', 'x', 'r', 'dn', 'pt']); // остальное от гостей слышит только хозяин
export const net = { on: false, host: false, id: 'me', code: '', players: new Map(), handler: () => {}, onRoster: () => {}, onClosed: () => {}, info: () => ({}) };
let peer = null, conns = new Map(), nextId = 1, beat = 0;
const clean = p => ({ name: String(p?.name ?? '').trim().slice(0, 14) || 'Игрок', coat: (p?.coat >>> 0) & 0xffffff, hat: (p?.hat >>> 0) & 0xffffff });
const roster = () => [...net.players].map(([id, p]) => ({ id, ...p }));
const post = (c, m) => { if (c.open) c.send(m); };

export function send(m) { if (net.on) for (const c of conns.values()) post(c, m); }
export function sendTo(id, m) { const c = conns.get(id); if (c) post(c, m); }
export function leave() {
  setListed(false); clearInterval(beat); const p = peer; peer = null; net.on = net.host = false; net.id = 'me'; net.code = ''; conns = new Map(); net.players.clear();
  if (p) { setTimeout(() => p.destroy(), 60); }
}
function closed(why) { if (!peer) return; leave(); net.onClosed(why); }
function heart() { clearInterval(beat); beat = setInterval(() => { tell(); send({ k: 'hb' }); const now = performance.now(); for (const [id, c] of conns) if (now - c.seen > 15000) net.host ? drop(id) : closed('Связь с хозяином комнаты пропала'); }, 2000); }
function drop(id) { const c = conns.get(id); if (!c) return; conns.delete(id); c.close(); const p = net.players.get(id); net.players.delete(id); send({ k: 'roster', list: roster(), left: id }); net.onRoster({ left: id, name: p?.name }); }
const human = e => ({ 'peer-unavailable': 'Комнаты с таким кодом нет', network: 'Нет связи с сервером комнат', 'server-error': 'Сервер комнат не отвечает', 'browser-incompatible': 'Браузер не поддерживает игру по сети' })[e?.type] ?? 'Не удалось соединиться';

export function createRoom(profile) {
  leave();
  return new Promise((ok, fail) => {
    let tries = 0, done = false;
    const open = () => {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), v => ABC[v % ABC.length]).join(''), p = peer = new Peer(PREFIX + code);
      p.on('open', () => { if (done || p !== peer) return; done = true; Object.assign(net, { on: true, host: true, id: 'h', code }); net.players.set('h', clean(profile)); heart(); ok(code); });
      p.on('error', e => { if (e.type === 'unavailable-id' && tries++ < 4) { p.destroy(); return open(); } if (!done) { done = true; leave(); fail(Error(human(e))); } });
      p.on('disconnected', () => { if (p === peer) setTimeout(() => { if (p === peer && !p.destroyed) p.reconnect(); }, 1500); });
      p.on('connection', c => {
        let id = null; c.seen = performance.now();
        c.on('data', m => {
          c.seen = performance.now(); if (!m || typeof m !== 'object' || p !== peer) return;
          if (!id) {
            if (m.k !== 'hi') return; if (m.v !== VERSION) return post(c, { k: 'deny', why: 'Версии игры разные: обновите страницу у обоих' }); if (net.players.size >= MAX) return post(c, { k: 'deny', why: 'В комнате уже шестеро' });
            id = 'p' + nextId++; conns.set(id, c); net.players.set(id, clean(m.p)); post(c, { k: 'welcome', id, list: roster() }); send({ k: 'roster', list: roster(), join: id }); net.onRoster({ join: id, name: net.players.get(id).name }); return;
          }
          if (m.k === 'hb') return; m.f = id;
          if (RELAY.has(m.k)) for (const [o, q] of conns) if (o !== id) post(q, m);
          net.handler(m);
        });
        c.on('close', () => id && drop(id)); c.on('error', () => id && drop(id));
      });
    };
    open(); setTimeout(() => { if (!done) { done = true; leave(); fail(Error('Сервер комнат не отвечает')); } }, 15000);
  });
}
export function joinRoom(code, profile) {
  leave(); code = code.trim().toUpperCase();
  return new Promise((ok, fail) => {
    let done = false; const bad = m => { if (!done) { done = true; leave(); fail(Error(m)); } }, p = peer = new Peer();
    p.on('error', e => done ? 0 : bad(human(e)));
    p.on('open', () => {
      if (p !== peer) return; const c = p.connect(PREFIX + code, { serialization: 'json', reliable: true }); c.seen = performance.now();
      c.on('open', () => post(c, { k: 'hi', v: VERSION, p: clean(profile) }));
      c.on('data', m => {
        if (p !== peer || !m) return; c.seen = performance.now();
        if (m.k === 'deny') return bad(m.why);
        if (m.k === 'welcome' || m.k === 'roster') { net.players = new Map(m.list.map(q => [q.id, clean(q)])); if (m.k === 'welcome') { done = true; conns.set('h', c); Object.assign(net, { on: true, host: false, id: m.id, code }); heart(); ok(code); } net.onRoster(m); return; }
        if (m.k !== 'hb') { m.f ??= 'h'; net.handler(m); }
      });
      c.on('close', () => done ? closed('Хозяин закрыл комнату') : bad('Соединение закрылось')); c.on('error', () => bad('Не удалось соединиться'));
    });
    setTimeout(() => bad('Не получилось соединиться за 20 секунд. Возможно, мешает сеть одного из вас'), 20000);
  });
}
addEventListener('pagehide', () => peer?.destroy());

// Список открытых комнат. Своего сервера нет, поэтому хозяин занимает на общем брокере одно из мест с известным именем и рассказывает там о комнате,
// а тот, кто смотрит список, стучится на все места сразу.
const SLOTS = 12, slotId = i => `${PREFIX}list${VERSION}-${i}`, TYPES = ['free', 'pvp', 'coop'];
let slot = null, viewers = new Set();
const about = () => ({ code: net.code, name: net.players.get('h')?.name, n: net.players.size, ...net.info() });
function tell() { for (const c of viewers) post(c, about()); }
export function setListed(on, i = 0) {
  const old = slot; slot = null; viewers = new Set(); old?.destroy(); if (!on || !net.host) return;
  const p = slot = new Peer(slotId(i)); let opened = false;
  const again = (j, ms) => setTimeout(() => { if (p === slot) setListed(true, j); }, ms);
  p.on('open', () => { opened = true; });
  p.on('error', e => { if (e.type === 'unavailable-id') again((i + 1) % SLOTS, i + 1 < SLOTS ? 0 : 15000); else if (!opened) again(i, 5000); });
  p.on('disconnected', () => { if (opened) setTimeout(() => { if (p === slot && !p.destroyed && p.disconnected) p.reconnect(); }, 1500); });
  p.on('connection', c => { if (p !== slot || viewers.size >= 40) return c.close(); viewers.add(c); c.on('open', () => post(c, about())); c.on('close', () => viewers.delete(c)); c.on('error', () => viewers.delete(c)); });
}
const readRoom = m => m && /^[A-Z0-9]{5}$/.test(m.code) && TYPES.includes(m.type) ? { code: m.code, name: clean(m).name, n: Math.min(MAX, Math.max(1, m.n | 0)), max: MAX, map: m.map | 0, type: m.type, play: !!m.play } : null;
// cb({ rooms, busy, error }); возвращает функцию «перестать смотреть»
export function watchRooms(cb) {
  let p = null, stopped = false, first = true, error = ''; const seen = new Map();
  const emit = () => { if (!stopped) cb({ rooms: [...new Map([...seen.values()].filter(s => s.room).map(s => [s.room.code, s.room])).values()], busy: first, error }); };
  const forget = (i, c) => { if (seen.get(i)?.c !== c) return; seen.delete(i); if (![...seen.values()].some(s => !s.room)) first = false; emit(); };
  const probe = () => {
    if (stopped || !p?.open) return;
    for (let i = 0; i < SLOTS; i++) if (!seen.has(i)) {
      const c = p.connect(slotId(i), { serialization: 'json', reliable: true }); if (!c) continue; const s = { c, room: null }; seen.set(i, s);
      const late = setTimeout(() => { if (!s.room) { forget(i, c); c.close(); } }, 9000);
      c.on('data', m => { const r = readRoom(m); if (!r) return; clearTimeout(late); s.room = r; s.at = performance.now(); if (![...seen.values()].some(q => !q.room)) first = false; emit(); });
      c.on('close', () => forget(i, c)); c.on('error', () => forget(i, c));
    }
  };
  const start = () => {
    const q = p = new Peer(); q.on('open', () => { error = ''; emit(); probe(); });
    q.on('error', e => { if (q !== p) return; if (e.type === 'peer-unavailable') { for (const [i, s] of [...seen]) if (e.message.endsWith(slotId(i))) { forget(i, s.c); s.c.close(); } } else if (!q.open) { error = human(e); first = false; emit(); } });
  };
  start(); emit();
  const timer = setInterval(() => {
    for (const [i, s] of [...seen]) if (s.room && performance.now() - s.at > 9000) { forget(i, s.c); s.c.close(); } // хозяин пропал не попрощавшись
    if (p.destroyed) start(); else if (p.disconnected) p.reconnect(); else probe();
  }, 4000);
  return () => { stopped = true; clearInterval(timer); p.destroy(); };
}
addEventListener('pagehide', () => slot?.destroy());
