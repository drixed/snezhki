// Сенсорное управление: слева джойстик, справа обзор и кнопки. Кнопку можно держать и тем же пальцем поворачивать камеру.
export const coarse = matchMedia('(pointer: coarse) and (hover: none)').matches;
/** on: играем пальцами; x, y: отклонение джойстика (вправо и вперёд) от -1 до 1 */
export const touch = { on: false, x: 0, y: 0 };
const R = 48, fingers = new Map(), $ = id => document.getElementById(id);

export function setTouch(on) { if (touch.on === on) return; touch.on = on; document.body.classList.toggle('touch', on); resetTouch(); }
const freeStick = () => { touch.x = touch.y = 0; $('stick').classList.remove('on'); $('stick').style.cssText = ''; $('knob').style.transform = ''; };
export function resetTouch() { for (const f of fingers.values()) f.btn?.classList.remove('on'); fingers.clear(); freeStick(); }
function moveStick(f, x, y) {
  const dx = x - f.x0, dy = y - f.y0, l = Math.hypot(dx, dy), k = l > R ? R / l : 1, on = l > R * 0.22;
  $('knob').style.transform = `translate(${dx * k}px,${dy * k}px)`; touch.x = on ? dx / l : 0; touch.y = on ? -dy / l : 0;
}
/** api: live(), down(k), up(k), look(dx, dy), pause() */
export function initTouch(api) {
  const layer = $('touch');
  // без этого браузер добавит после касания обычные события мыши, а Safari ещё и лупу
  layer.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  layer.addEventListener('pointerdown', e => {
    e.preventDefault(); if (!api.live()) return; const btn = e.target.closest('button'), k = btn?.dataset.k;
    if (k === 'pause') return api.pause();
    const f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, btn, k };
    if (btn) { btn.classList.add('on'); api.down(k); }
    else if (e.clientX < innerWidth * 0.45 && ![...fingers.values()].some(q => q.stick)) { f.stick = true; const s = $('stick'); s.classList.add('on'); s.style.left = e.clientX - s.offsetWidth / 2 + 'px'; s.style.top = e.clientY - s.offsetHeight / 2 + 'px'; s.style.bottom = 'auto'; }
    fingers.set(e.pointerId, f);
  });
  layer.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f) return; if (f.stick) moveStick(f, e.clientX, e.clientY); else api.look(e.clientX - f.x, e.clientY - f.y); f.x = e.clientX; f.y = e.clientY; });
  const end = e => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (f.stick) freeStick(); else if (f.btn) { f.btn.classList.remove('on'); api.up(f.k); } };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouch(true); }, true);
  setTouch(coarse);
}
/** Во весь экран и горизонтально, где браузер это умеет (на iPhone не умеет). */
export async function fullscreen() {
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } catch { /* играем как есть */ }
}
