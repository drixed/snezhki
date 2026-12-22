// Комната по WebRTC (PeerJS). Звезда: хозяин пересылает сообщения остальным.
import { Peer } from 'peerjs';
const PREFIX = 'snezhki-na-kryshah-', ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', MAX = 6, VERSION = 2;
const RELAY = new Set(['s', 't', 'x', 'r', 'dn', 'pt']); // остальное от гостей слышит только хозяин
export const net = { on: false, host: false, id: 'me', code: '', players: new Map(), handler: () => {}, onRoster: () => {}, onClosed: () => {} };
let peer = null, conns = new Map(), nextId = 1, beat = 0;
const clean = p => ({ name: String(p?.name ?? '').trim().slice(0, 14) || 'Игрок', coat: (p?.coat >>> 0) & 0xffffff, hat: (p?.hat >>> 0) & 0xffffff });
const roster = () => [...net.players].map(([id, p]) => ({ id, ...p }));
const post = (c, m) => { if (c.open) c.send(m); };

export function send(m) { if (net.on) for (const c of conns.values()) post(c, m); }
export function sendTo(id, m) { const c = conns.get(id); if (c) post(c, m); }
export function leave() {
  clearInterval(beat); const p = peer; peer = null; net.on = net.host = false; net.id = 'me'; net.code = ''; conns = new Map(); net.players.clear();
  if (p) { setTimeout(() => p.destroy(), 60); }
}
function closed(why) { if (!peer) return; leave(); net.onClosed(why); }
function heart() { clearInterval(beat); beat = setInterval(() => { send({ k: 'hb' }); const now = performance.now(); for (const [id, c] of conns) if (now - c.seen > 15000) net.host ? drop(id) : closed('Связь с хозяином комнаты пропала'); }, 2000); }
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
