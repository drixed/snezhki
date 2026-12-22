// Экраны меню. Вся логика игры приходит через api.
import { touch, coarse } from './touch.js';
import { ACTIONS, defaults, allowed, assign, label } from './keys.js';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const SITE = 'https://drixed.github.io/snezhki/';
const COATS = [0xffc23d, 0xff7043, 0xe84a6f, 0x9b5de5, 0x3f7fc4, 0x2bb3a3, 0x6bbf59, 0xf0efe6], HATS = [0xe23b35, 0xffc65c, 0x2b4c8c, 0x1f8f7a, 0x7b4fa8, 0xf48fb1, 0x2e2c4d, 0xf7f3ea];
const COLOR_NAMES = ['жёлтая', 'оранжевая', 'малиновая', 'фиолетовая', 'синяя', 'бирюзовая', 'зелёная', 'белая'], HAT_NAMES = ['красная', 'жёлтая', 'синяя', 'изумрудная', 'фиолетовая', 'розовая', 'тёмная', 'белая'];
const PARENT = { maps: 'home', friends: 'home', hero: 'home', settings: 'home', help: 'home', keys: 'settings' };
const css = c => '#' + c.toString(16).padStart(6, '0'), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export function initMenu(api) {
  const { cfg, save, MAPS, net, sfx } = api; let current = 'home', toastT = 0, busy = false, shots = [];
  const link = () => (location.protocol.startsWith('http') ? location.origin + location.pathname : SITE) + '#' + net.code;
  const backOf = {}; let waiting = null, swallow = false;
  const show = (name, from) => {
    if (from !== undefined) backOf[name] = from; if (waiting) stopWait(); current = name; watch(name === 'friends'); $('#ui').hidden = false; $('#ui').dataset.screen = name; for (const s of $$('#ui section')) s.hidden = s.id !== 's-' + name;
    if (name === 'pause') { $('#pauseTitle').textContent = net.on ? 'Игра идёт' : 'Пауза'; $('#pauseText').textContent = net.on ? 'Друзья не ждут: пока открыто меню, в тебя могут попасть.' : 'Снежки замерли в воздухе.'; $('#restart').hidden = net.on && !net.host; $('#restart').textContent = net.on ? 'Вернуть всех в комнату' : 'Начать заново'; $('#quit').textContent = net.on ? 'Выйти из комнаты' : 'В главное меню'; }
    if (name === 'maps') api.showMap(cfg.map); if (name === 'lobby') lobby(); sync(); $(`#s-${name} [data-focus]`)?.focus({ preventScroll: true });
  };
  const goBack = () => { if (current === 'pause') return api.resume(); if (current === 'lobby') return api.leaveRoom(); if (current === 'over') return leaveOver(); const to = backOf[current] ?? PARENT[current]; if (to) show(to); };
  const leaveOver = () => net.on ? api.leaveRoom() : api.toMenu();
  const toast = s => { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); };

  // карты
  function cards(box, get, pick) {
    box.replaceChildren(...MAPS.map((m, i) => { const b = el('button', 'card'), img = el('img'); img.alt = ''; img.src = shots[i] ?? ''; const t = el('span', 'cn', m.name), d = el('span', 'cd2', m.text), r = el('span', 'cr'); b.append(img, t, d, r); b.type = 'button'; b.dataset.i = i; b.onclick = () => { pick(i); sync(); }; return b; }));
    box.sync = off => { for (const b of box.children) { const i = +b.dataset.i, on = get() === i; b.setAttribute('aria-pressed', on); b.disabled = !!off; const best = cfg.best[MAPS[i].id]; b.querySelector('.cr').textContent = best ? `Рекорд ${best.toLocaleString('ru')}` : ''; } };
  }
  const seg = (box, get, set) => { for (const b of box.children) b.onclick = () => { set(b.dataset.v); sync(); }; box.sync = off => { for (const b of box.children) { b.setAttribute('aria-pressed', b.dataset.v == get()); b.disabled = !!off; } }; };
  seg($('#diff'), () => cfg.diff, v => { cfg.diff = +v; save(); });
  seg($('#ldiff'), () => api.match().diff, v => api.setMatch({ diff: +v })); seg($('#ltype'), () => api.match().type, v => api.setMatch({ type: v }));
  const TYPE_NAME = { free: 'свободно', pvp: 'на счёт', coop: 'против ботов' };
  const TYPE_TEXT = { free: 'Только вы, без ботов и без конца: паркур и снежки сколько хочется. Закидали? Вернёшься через 3 секунды.', coop: 'Вместе отбиваетесь от волн ботов. Кого закидали, тот вернётся на следующей волне.', pvp: 'Без ботов, каждый сам за себя. Побеждает тот, кто первым слепит из друзей 10 снеговиков.' };

  // персонаж
  const swatches = (box, list, names, key) => { box.replaceChildren(...list.map((c, i) => { const b = el('button', 'sw'); b.type = 'button'; b.style.background = css(c); b.title = names[i]; b.setAttribute('aria-label', names[i]); b.onclick = () => { cfg[key] = c; save(); api.restyle(); sync(); }; b.dataset.c = c; return b; })); box.sync = () => { for (const b of box.children) b.setAttribute('aria-pressed', +b.dataset.c === cfg[key]); }; };
  swatches($('#coats'), COATS, COLOR_NAMES, 'coat'); swatches($('#hats'), HATS, HAT_NAMES, 'hat');
  $('#dice').onclick = () => { cfg.coat = COATS[Math.random() * 8 | 0]; cfg.hat = HATS[Math.random() * 8 | 0]; save(); api.restyle(); sync(); };
  for (const i of $$('.name')) i.oninput = () => { cfg.name = i.value.slice(0, 14); save(); for (const o of $$('.name')) if (o !== i) o.value = cfg.name; };

  // настройки
  const range = (id, key, fmt) => { const i = $('#' + id), o = i.nextElementSibling, f = () => { o.textContent = fmt(+i.value); }; i.value = cfg[key]; f(); i.oninput = () => { cfg[key] = +i.value; f(); save(); api.apply(); }; };
  range('sens', 'sens', v => v.toFixed(1)); range('vol', 'vol', v => Math.round(v * 100) + '%'); range('fov', 'fov', v => v + '°');
  for (const [id, key] of [['music', 'music'], ['invert', 'invert'], ['high', 'high']]) { const i = $('#' + id); i.checked = cfg[key]; i.onchange = () => { cfg[key] = i.checked; save(); api.apply(); }; }

  // клавиши
  const stopWait = () => { waiting = null; swallow = false; drawKeys(); };
  function drawKeys() {
    for (const b of $('#binds').children) { const w = b.dataset.id === waiting; b.classList.toggle('wait', w); b.lastChild.textContent = w ? 'Нажми клавишу' : label(cfg.binds[b.dataset.id]); }
    for (const k of $$('kbd[data-b]')) k.textContent = label(cfg.binds[k.dataset.b]);
  }
  $('#binds').replaceChildren(...ACTIONS.map(a => { const b = el('button', 'bind'); b.type = 'button'; b.dataset.id = a.id; b.append(el('span', '', a.name), el('kbd')); b.onclick = () => { waiting = a.id; drawKeys(); }; return b; }));
  const bind = code => {
    if (!allowed(code)) return toast('Эту клавишу назначить нельзя');
    const other = assign(cfg.binds, waiting, code); save(); waiting = null; drawKeys(); sfx.pick(); document.activeElement?.blur();
    if (other) toast(`Клавиша была занята, теперь «${other.name}»: ${label(cfg.binds[other.id])}`); else if (code.startsWith('Control')) toast('Осторожно: Ctrl+W закрывает вкладку');
  };
  addEventListener('keydown', e => { if (!waiting) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (e.code === 'Escape') return stopWait(); bind(e.code); }, true);
  addEventListener('mousedown', e => { swallow = false; if (!waiting) return; e.preventDefault(); e.stopImmediatePropagation(); swallow = e.button === 0; bind('Mouse' + e.button); }, true);
  addEventListener('mouseup', e => { if (e.button > 2) e.preventDefault(); }, true);
  addEventListener('click', e => { if (swallow) { swallow = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  $('#resetKeys').onclick = () => { cfg.binds = defaults(); save(); drawKeys(); toast('Клавиши сброшены'); };
  drawKeys();

  // комната
  const status = (s, err) => { const e = $('#netmsg'); e.textContent = s; e.classList.toggle('err', !!err); };
  async function net_(fn, wait) { if (busy) return; if (!cfg.name.trim()) { cfg.name = 'Игрок ' + (10 + Math.random() * 90 | 0); save(); sync(); } busy = true; api.initAudio(); status(wait); try { await fn(); status(''); if (current === 'friends') show('lobby'); } catch (e) { status(e.message, true); sfx.empty(); } busy = false; }
  let unwatch = null, drawn = '';
  function watch(on) { if (on === !!unwatch) return; if (on) { drawn = ''; unwatch = api.watchRooms(drawRooms); } else { unwatch(); unwatch = null; } }
  function drawRooms({ rooms, busy: wait, error }) {
    $('#roomsmsg').textContent = error || (rooms.length ? '' : wait ? 'Ищем комнаты…' : 'Сейчас открытых комнат нет. Создай свою, и другие увидят её здесь.');
    rooms = rooms.filter(r => MAPS[r.map]).sort((a, b) => (a.n >= a.max) - (b.n >= b.max) || b.n - a.n || a.code.localeCompare(b.code)); const k = JSON.stringify(rooms); if (k === drawn) return; drawn = k;
    const had = document.activeElement?.dataset?.code;
    $('#rooms').replaceChildren(...rooms.map(r => { const b = el('button', 'room'), t = el('span', 'rn', r.name), n = el('b', '', `${r.n} из ${r.max}`), d = el('span', 'rd', [MAPS[r.map].name, TYPE_NAME[r.type], r.play ? 'идёт игра' : 'ждут начала'].join(', ')); b.type = 'button'; b.dataset.code = r.code; b.disabled = r.n >= r.max; b.append(t, n, d); b.onclick = () => net_(() => api.join(r.code), `Заходим к игроку ${r.name}…`); return b; }));
    if (had) $(`#rooms [data-code="${had}"]`)?.focus({ preventScroll: true });
  }
  $('#listed').onchange = e => { cfg.listed = e.target.checked; save(); api.setListed(cfg.listed); toast(cfg.listed ? 'Комната видна всем в списке' : 'Комната скрыта, войти можно по коду или ссылке'); };
  $('#create').onclick = () => net_(api.create, 'Открываем комнату…');
  const join = () => { const c = $('#code').value.trim().toUpperCase().split('#').pop(); if (!/^[A-Z0-9]{5}$/.test(c)) return status('Код состоит из пяти букв и цифр', true); net_(() => api.join(c), 'Стучимся в комнату…'); };
  $('#joinForm').onsubmit = e => { e.preventDefault(); join(); };
  const share = coarse && navigator.share; if (share) $('#copy').textContent = 'Отправить ссылку';
  $('#copy').onclick = async () => { if (share) try { return await navigator.share({ title: 'Снежки на крышах', text: 'Заходи играть в снежки', url: link() }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(link()); toast('Ссылка скопирована, отправь её друзьям'); } catch { const i = $('#link'); i.focus(); i.select(); toast('Скопируй выделенную ссылку'); } };
  function lobby() {
    if (!net.on) return; const m = api.match(), h = net.host; $('#lcode').textContent = net.code; $('#link').value = link(); $('#listedrow').hidden = !h; $('#listed').checked = cfg.listed;
    $('#plist').replaceChildren(...[...net.players].map(([id, p]) => { const li = el('li'), d = el('i'); d.style.background = css(p.coat); d.style.borderColor = css(p.hat); li.append(d, el('span', '', p.name)); if (id === 'h') li.append(el('em', '', 'хозяин')); if (id === net.id) li.append(el('em', '', 'ты')); return li; }));
    const n = net.players.size, wait = h && n < 2; $('#lstart').hidden = !h; $('#lstart').disabled = wait && m.type === 'pvp'; $('#lwait').textContent = !h ? 'Карту и режим выбирает хозяин. Ждём старта.' : n < 2 ? 'Отправь ссылку друзьям. Они появятся здесь сами.' : ''; $('#typetext').textContent = TYPE_TEXT[m.type]; $('#ldiffrow').hidden = m.type !== 'coop';
    if (current === 'lobby' && !api.playing()) api.showMap(m.map); for (const b of ['#ltype', '#ldiff', '#lmaps']) $(b).sync?.(!h);
  }
  $('#lstart').onclick = () => api.startNet();

  function results({ title, lead, mine, table, pvp }) {
    $('#rtitle').textContent = title; $('#rlead').textContent = lead; $('#rlead').hidden = !lead; $('#rtable').hidden = !table;
    if (table) $('#rtable').replaceChildren(...table.map((p, i) => { const tr = el('tr', p.me ? 'me' : ''); tr.append(el('td', '', i + 1), el('td', '', p.name), el('td', '', p.n.toLocaleString('ru') + (pvp ? '' : ' очков'))); return tr; }));
    $('#stats').replaceChildren(...mine.flatMap(([a, b]) => [el('span', '', a), el('b', '', b)])); $('#again').textContent = net.on ? (net.host ? 'Вернуться в комнату' : 'Ждём хозяина') : 'Ещё раз'; $('#again').disabled = net.on && !net.host; $('#leave').textContent = net.on ? 'Выйти из комнаты' : 'Сменить карту'; show('over');
  }
  function sync() { for (const s of ['#diff', '#maps', '#coats', '#hats']) $(s).sync?.(); for (const i of $$('.name')) if (i !== document.activeElement) i.value = cfg.name; if (current === 'lobby') lobby(); }

  $('#again').onclick = () => api.again(); $('#leave').onclick = () => net.on ? api.leaveRoom() : api.toMenu('maps'); $('#start').onclick = () => api.solo(); $('#resume').onclick = () => api.resume(); $('#restart').onclick = () => api.again(); $('#quit').onclick = leaveOver;
  for (const b of $$('[data-go]')) b.onclick = () => show(b.dataset.go, current === 'pause' ? 'pause' : null); for (const b of $$('.back')) b.onclick = goBack;
  $('#ui').addEventListener('pointerover', e => { if (touch.on) return; const b = e.target.closest('button:not(:disabled)'); if (b && b !== show.h) { show.h = b; sfx.tick(); } });
  addEventListener('keydown', e => {
    if ($('#ui').hidden) return; if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); return goBack(); }
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code]; if (!d || e.target.tagName === 'INPUT') return; e.preventDefault();
    const list = $$(`#s-${current} button:not(:disabled)`).filter(b => b.offsetParent), i = list.indexOf(document.activeElement); if (list.length) { list[(i + d + list.length) % list.length].focus(); sfx.tick(); }
  });
  const fromHash = () => { const c = decodeURIComponent(location.hash.slice(1)).toUpperCase(); if (!/^[A-Z0-9]{5}$/.test(c) || c === 'DEBUG' || net.on) return; $('#code').value = c; show('friends'); $('#joinBtn').focus(); status('Тебя позвали в комнату. Проверь имя и жми «Войти».'); };
  addEventListener('hashchange', fromHash);
  return {
    show, toast, lobby, results, hide() { $('#ui').hidden = true; document.activeElement?.blur(); }, get current() { return current; },
    ready(s) { shots = s; cards($('#maps'), () => cfg.map, api.pickMap); cards($('#lmaps'), () => api.match().map, i => { api.pickMap(i); lobby(); }); $('#load').remove(); show('home'); fromHash(); },
  };
}
