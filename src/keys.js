// Назначение клавиш. id: внутреннее имя действия, code: клавиша или кнопка мыши по умолчанию
export const ACTIONS = [
  { id: 'KeyW', name: 'Вперёд', code: 'KeyW' }, { id: 'KeyS', name: 'Назад', code: 'KeyS' }, { id: 'KeyA', name: 'Влево', code: 'KeyA' }, { id: 'KeyD', name: 'Вправо', code: 'KeyD' },
  { id: 'Space', name: 'Прыжок', code: 'Space' }, { id: 'ShiftLeft', name: 'Рывок', code: 'ShiftLeft' }, { id: 'KeyC', name: 'Подкат', code: 'KeyC' },
  { id: 'Fire', name: 'Бросок', code: 'Mouse0' }, { id: 'KeyR', name: 'Слепить снежки', code: 'KeyR' }, { id: 'Parry', name: 'Отбить', code: 'Mouse2' }, { id: 'KeyQ', name: 'Отбить (вторая)', code: 'KeyQ' }, { id: 'KeyM', name: 'Звук', code: 'KeyM' },
];
export const defaults = () => Object.fromEntries(ACTIONS.map(a => [a.id, a.code]));
/** Действие по нажатой клавише; стрелки дублируют бег, если не заняты. */
export const actionOf = (binds, code) => ACTIONS.find(a => binds[a.id] === code)?.id ?? (code.startsWith('Arrow') ? code : null);
export const allowed = code => !!code && !/^(Escape|Meta|OS|ContextMenu|F\d+$|PrintScreen)/.test(code);
/** Назначает клавишу; если она занята, действия меняются клавишами. Возвращает действие, с которым поменялись. */
export function assign(binds, id, code) {
  const other = ACTIONS.find(a => a.id !== id && binds[a.id] === code);
  if (other) binds[other.id] = binds[id];
  binds[id] = code; return other;
}
const NAMES = { Mouse0: 'ЛКМ', Mouse1: 'Колесо', Mouse2: 'ПКМ', Space: 'Пробел', ShiftLeft: 'Shift', ShiftRight: 'Правый Shift', ControlLeft: 'Ctrl', ControlRight: 'Правый Ctrl', AltLeft: 'Alt', AltRight: 'Правый Alt', CapsLock: 'Caps Lock', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' };
export const label = code => NAMES[code] ?? code.replace(/^Mouse(\d)$/, (_, n) => 'Мышь ' + (+n + 1)).replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
