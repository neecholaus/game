import { canFill, isFull, onFull, toggleFull } from '../core/fullscreen';
import { keepLiked, liked, type Liked } from '../core/liked';
import { MODELS } from '../people/looks';

/** The controls, in groups. Also what the menus list, so add new keys here. */
const CONTROLS: [group: string, keys: [key: string, does: string][]][] = [
  ['Moving', [['W A S D', 'Walk'], ['Shift', 'Run'], ['Space', 'Vault, or hop'], ['Left Alt', 'Dodge, or roll at a run'], ['C', 'Creep'], ['Hold C', 'Lie down'], ['Space, riding', 'Shift up. Twice shifts down']]],
  ['Fighting', [['Click', 'Swing or throw. With a gun, once to raise it and again to fire'], ['Right click', 'Raise a weapon, or look closer'], ['1 to 9', 'Bring out a weapon, flare or molotov. Change the numbers in your pack'], ['Hold click', 'Draw the bow, let go to loose; R lets it down'], ['Hold Tab', 'Weapon wheel: move the mouse and let go'], ['Shift and a number', 'Flare or molotov in the other hand'], ['R', 'Reload, or see what is loaded'], ['F', 'Throw one of the dead as it lunges. Held, tap it to break free'], ['H', 'Treat wounds']]],
  ['Things', [['G', 'Pick up, or use'], ['X', 'Put down'], ['E', 'Build or feed a fire'], ['T', 'Torch'], ['L', 'Headlamp'], ['I, or tap Tab', 'Pack'], ['V', 'Eat'], ['M', 'Map']]],
  ['Looking', [['Q', 'Other shoulder. Looking across him does it too'], ['Scroll', 'Camera distance'], ['N', 'Sound on or off']]],
];

const refresh: (() => void)[] = [];
/** Both menus show the same settings, so each looks again when it opens. */
export const refreshOptions = (): void => refresh.forEach((say) => say());

/** Every key there is, group by group. */
export function controlsList(): HTMLElement {
  const lists = document.createElement('div');
  lists.className = 'keys';
  for (const [group, keys] of CONTROLS) {
    const part = document.createElement('section'), list = document.createElement('dl');
    part.append(Object.assign(document.createElement('h2'), { textContent: group }), list);
    for (const [key, does] of keys) list.append(Object.assign(document.createElement('dt'), { textContent: key }), Object.assign(document.createElement('dd'), { textContent: does }));
    lists.append(part);
  }
  return lists;
}

/** Sound, mouse speed, outfit and full screen. */
export function settings(onLiked: (liked: Liked) => void): HTMLElement[] {
  const keep = () => { onLiked(liked); keepLiked(); };
  const slider = (name: string, what: 'volume' | 'mouse', min: number, max: number): HTMLElement => {
    const label = document.createElement('label'), range = Object.assign(document.createElement('input'), { type: 'range', min: `${min}`, max: `${max}`, step: '0.05' }), shown = document.createElement('output');
    const say = () => { range.value = `${liked[what]}`; shown.textContent = `${Math.round(liked[what] * 100)}%`; };
    range.addEventListener('input', () => { liked[what] = Number(range.value); say(); keep(); });
    say(); refresh.push(say);
    label.append(Object.assign(document.createElement('span'), { textContent: name }), range, shown);
    return label;
  };
  // Who he is: one button that goes round the models there are.
  const ids = Object.keys(MODELS), outfit = document.createElement('button'), now = () => Math.max(0, ids.indexOf(liked.model)), say = () => { outfit.textContent = `Outfit: ${MODELS[ids[now()]].name}`; };
  outfit.type = 'button';
  outfit.addEventListener('click', () => { liked.model = ids[(now() + 1) % ids.length]; say(); keep(); });
  say(); refresh.push(say);
  const parts = [slider('Sound', 'volume', 0, 1.5), slider('Mouse speed', 'mouse', 0.3, 2.5), outfit];
  if (canFill) {
    const full = Object.assign(document.createElement('button'), { type: 'button' }), tell = () => { full.textContent = `Fullscreen: ${isFull() ? 'on' : 'off'}`; };
    full.addEventListener('click', () => void toggleFull());
    tell(); onFull(tell);
    parts.push(full);
  }
  return parts;
}
