import { canFill, isFull, onFull, toggleFull } from '../core/fullscreen';
import { keepLiked, liked, type Liked } from '../core/liked';
import type { Pad } from '../core/Pad';
import { MODELS } from '../people/looks';

/** The controls, in groups. Also what the menus list, so add new keys here. */
const CONTROLS: [group: string, keys: [key: string, does: string][]][] = [
  ['Moving', [['W A S D', 'Walk'], ['Shift', 'Run'], ['Space', 'Vault, or hop'], ['Left Alt', 'Dodge, or roll at a run'], ['C', 'Creep'], ['Hold C', 'Lie down'], ['Space, riding', 'Shift up. Twice shifts down']]],
  ['Fighting', [['Click', 'Swing or throw. With a gun, once to raise it and again to fire'], ['Right click', 'Raise a weapon, or look closer'], ['1 to 9', 'Bring out a weapon, flare or molotov. Change the numbers in your pack'], ['Hold click', 'Draw the bow, let go to loose; R lets it down'], ['Hold Tab', 'Weapon wheel: move the mouse and let go'], ['Shift and a number', 'Flare or molotov in the other hand'], ['R', 'Reload, or see what is loaded'], ['F', 'Throw one of the dead as it lunges. Held, tap it to break free'], ['H', 'Treat wounds']]],
  ['Things', [['G', 'Pick up, or use'], ['X', 'Put down'], ['E', 'Build or feed a fire'], ['T', 'Torch'], ['L', 'Headlamp'], ['I, or tap Tab', 'Pack'], ['V', 'Eat'], ['M', 'Map']]],
  ['Looking', [['Q', 'Other shoulder. Looking across him does it too'], ['Scroll', 'Camera distance'], ['N', 'Sound on or off']]],
];

/** The same for a controller. What each is called depends on which it is. */
const onPad = (p: Pad): typeof CONTROLS => { const b = p.button.bind(p); return [
  ['Moving', [['Left stick', 'Walk. A little push, a slow walk'], [`Click ${b('L3')}`, 'Run, until you slow down'], [b('A'), 'Vault, or hop'], [b('LB'), 'Dodge, or roll at a run'], [b('B'), 'Creep'], [`Hold ${b('B')}`, 'Lie down']]],
  ['Fighting', [[b('RT'), 'Swing, throw or fire. With a gun, once to raise it and again to fire'], [b('LT'), 'Raise a weapon, or look closer'], [`Hold ${b('RB')}`, `Weapon wheel: point with the right stick and let go. With ${b('LT')} held, a flare or molotov goes in the other hand`], [b('X'), 'Reload. Throw one of the dead as it lunges. Held, tap it to break free'], [b('LEFT'), 'Treat wounds']]],
  ['Things', [[b('Y'), 'Pick up, or use'], [b('RIGHT'), 'Put down, or let go'], [b('DOWN'), 'Build or feed a fire'], [b('UP'), 'Headlamp'], [`Hold ${b('UP')}`, 'Torch'], [`Tap ${b('RB')}`, 'Pack'], [b('BACK'), 'Map'], [b('START'), 'Pause']]],
  ['Riding', [[b('RT'), 'Throttle, and pull the cord'], [b('LT'), 'Brake, and back up'], [b('A'), 'Shift up. Twice shifts down'], [b('LB'), 'Aim a pistol'], [b('RB'), 'Fire it']]],
  ['Looking', [['Right stick', 'Look'], [`Click ${b('R3')}`, 'Other shoulder']]],
]; };
/** The few worth telling him as he starts. */
export const padHelp = (p: Pad): string[][] => { const b = p.button.bind(p); return [['Left stick', 'move'], [b('L3'), 'run'], [b('RT'), 'swing or shoot'], [b('LT'), 'aim'], [`Hold ${b('RB')}`, 'weapon wheel'], [b('RB'), 'pack'], [b('X'), 'reload, or throw one off you'], [b('Y'), 'pick up'], [b('A'), 'vault'], [b('LB'), 'dodge'], [b('B'), 'sneak'], [`Hold ${b('B')}`, 'lie down'], [b('LEFT'), 'treat wounds'], [b('DOWN'), 'build or feed a fire'], [b('UP'), 'headlamp'], [b('RIGHT'), 'put down'], [b('BACK'), 'map'], [b('START'), 'pause and all controls']]; };

/** The controller in use, or null with the keyboard. Set once in main.ts. */
let inHand: () => Pad | null = () => null;
export const useHands = (which: () => Pad | null): void => { inHand = which; };

const refresh: (() => void)[] = [];
/** Both menus show the same settings, so each looks again when it opens. */
export const refreshOptions = (): void => refresh.forEach((say) => say());

/** Every key there is, group by group. */
export function controlsList(): HTMLElement {
  const lists = document.createElement('div');
  lists.className = 'keys';
  const fill = () => {
    lists.replaceChildren();
    const pad = inHand();
    for (const [group, keys] of pad ? onPad(pad) : CONTROLS) {
      const part = document.createElement('section'), list = document.createElement('dl');
      part.append(Object.assign(document.createElement('h2'), { textContent: group }), list);
      for (const [key, does] of keys) list.append(Object.assign(document.createElement('dt'), { textContent: key }), Object.assign(document.createElement('dd'), { textContent: does }));
      lists.append(part);
    }
  };
  fill(); refresh.push(fill);
  return lists;
}

/** Sound, mouse speed, outfit and full screen. */
export function settings(onLiked: (liked: Liked) => void): HTMLElement[] {
  const keep = () => { onLiked(liked); keepLiked(); };
  const slider = (name: string, what: 'volume' | 'mouse' | 'stick', min: number, max: number): HTMLElement => {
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
  const shake = Object.assign(document.createElement('button'), { type: 'button' }), tellShake = () => { shake.textContent = `Controller vibration: ${liked.rumble ? 'on' : 'off'}`; };
  shake.addEventListener('click', () => { liked.rumble = !liked.rumble; tellShake(); keep(); });
  tellShake(); refresh.push(tellShake);
  const parts = [slider('Sound', 'volume', 0, 1.5), slider('Mouse speed', 'mouse', 0.3, 2.5), slider('Stick speed', 'stick', 0.3, 2.5), shake, outfit];
  if (canFill) {
    const full = Object.assign(document.createElement('button'), { type: 'button' }), tell = () => { full.textContent = `Fullscreen: ${isFull() ? 'on' : 'off'}`; };
    full.addEventListener('click', () => void toggleFull());
    tell(); onFull(tell);
    parts.push(full);
  }
  return parts;
}
