import { CONFIG } from '../config';
import { keepLiked, liked, type Liked } from '../core/liked';
import { MODELS } from '../people/looks';

/** The controls, in groups. Also what the menu lists, so add new keys here. */
const CONTROLS: [group: string, keys: [key: string, does: string][]][] = [
  ['Moving', [['W A S D', 'Walk'], ['Shift', 'Run'], ['Space', 'Vault, or hop'], ['Left Alt', 'Dodge, or roll at a run'], ['C', 'Creep'], ['Hold C', 'Lie down'], ['Space, riding', 'Shift up. Twice shifts down']]],
  ['Fighting', [['Click', 'Swing or throw. With a gun, once to raise it and again to fire'], ['Right click', 'Raise a weapon, or look closer'], ['1 to 9', 'Bring out a weapon, flare or molotov. Change the numbers in your pack'], ['Hold click', 'Draw the bow, let go to loose; R lets it down'], ['Hold Tab', 'Weapon wheel: move the mouse and let go'], ['Shift and a number', 'Flare or molotov in the other hand'], ['R', 'Reload, or see what is loaded'], ['H', 'Treat wounds']]],
  ['Things', [['G', 'Pick up, or use'], ['X', 'Put down'], ['E', 'Build or feed a fire'], ['T', 'Torch'], ['L', 'Headlamp'], ['I, or tap Tab', 'Pack'], ['V', 'Eat'], ['M', 'Map'], ['Y', 'Ask the others to wait or come']]],
  ['Looking', [['Q', 'Other shoulder. Looking across him does it too'], ['Scroll', 'Camera distance'], ['N', 'Sound on or off']]],
];

/** Stops everything and frees the mouse. Escape opens and closes it. */
export class PauseMenu {
  private root = document.createElement('div');
  private pages = { main: document.createElement('div'), controls: document.createElement('div') };
  private resume = document.createElement('button');
  private anew = document.createElement('button');
  private since = 0;
  private sure = false;
  readonly liked = liked;
  open = false;

  /** `onChange` is told when it opens and closes, `onLiked` when a slider moves. */
  constructor(parent: HTMLElement, private hooks: { onChange(open: boolean): void; onLiked(liked: Liked): void; beginAgain(): void }) {
    const { main, controls } = this.pages, title = (text: string) => Object.assign(document.createElement('h1'), { textContent: text });
    const button = (b: HTMLButtonElement, text: string, run: () => void) => { b.type = 'button'; b.textContent = text; b.addEventListener('click', run); return b; };
    this.root.className = 'pause';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Paused');
    main.append(title('Paused'), button(this.resume, 'Resume', () => this.close()), button(document.createElement('button'), 'Controls', () => this.show('controls')),
      this.slider('Sound', 'volume', 0, 1.5), this.slider('Mouse speed', 'mouse', 0.3, 2.5), this.models(),
      button(this.anew, 'Start a new run', () => { if (!this.sure) { this.sure = true; this.anew.textContent = 'Leave this run for good?'; this.anew.classList.add('sure'); return; } this.close(); hooks.beginAgain(); }));
    const lists = document.createElement('div');
    lists.className = 'keys';
    for (const [group, keys] of CONTROLS) {
      const part = document.createElement('section'), list = document.createElement('dl');
      part.append(Object.assign(document.createElement('h2'), { textContent: group }), list);
      for (const [key, does] of keys) list.append(Object.assign(document.createElement('dt'), { textContent: key }), Object.assign(document.createElement('dd'), { textContent: does }));
      lists.append(part);
    }
    controls.append(title('Controls'), lists, button(document.createElement('button'), 'Back', () => this.show('main')));
    this.root.append(main, controls);
    parent.append(this.root);
    hooks.onLiked(this.liked);
  }

  private slider(name: string, what: 'volume' | 'mouse', min: number, max: number): HTMLLabelElement {
    const label = document.createElement('label'), range = Object.assign(document.createElement('input'), { type: 'range', min: `${min}`, max: `${max}`, step: '0.05', value: `${this.liked[what]}` }), shown = document.createElement('output');
    const say = () => { shown.textContent = `${Math.round(this.liked[what] * 100)}%`; };
    range.addEventListener('input', () => { this.liked[what] = Number(range.value); say(); this.hooks.onLiked(this.liked); keepLiked(); });
    say();
    label.append(Object.assign(document.createElement('span'), { textContent: name }), range, shown);
    return label;
  }

  /** Who he is: one button that goes round the models there are. */
  private models(): HTMLButtonElement {
    const ids = Object.keys(MODELS), b = document.createElement('button');
    const now = () => Math.max(0, ids.indexOf(this.liked.model)), say = () => { b.textContent = `Outfit: ${MODELS[ids[now()]].name}`; };
    b.type = 'button';
    b.addEventListener('click', () => { this.liked.model = ids[(now() + 1) % ids.length]; say(); this.hooks.onLiked(this.liked); keepLiked(); });
    say();
    return b;
  }

  private show(page: keyof PauseMenu['pages']): void {
    for (const [name, el] of Object.entries(this.pages)) el.hidden = name !== page;
    this.pages[page].querySelector('button')?.focus({ preventScroll: true });
  }

  /** The browser may report one press twice: as the key, and as the mouse coming free. */
  escape(): void {
    if (performance.now() - this.since < 250) return;
    if (!this.open) this.begin(); else if (!this.pages.controls.hidden) this.show('main'); else this.close();
  }
  begin(): void {
    if (this.open) return;
    this.open = true;
    this.since = performance.now();
    this.sure = false; this.anew.textContent = 'Start a new run'; this.anew.classList.remove('sure');
    this.root.classList.add('on');
    this.show('main');
    this.hooks.onChange(true);
  }
  close(): void {
    if (!this.open) return;
    this.open = false;
    this.since = performance.now();
    this.root.classList.remove('on');
    (document.activeElement as HTMLElement | null)?.blur();
    this.hooks.onChange(false);
  }
}

/** How fast the mouse turns him, before anybody changed it. */
const PACE = CONFIG.camera.sensitivity;
export const mouseSpeed = (share: number): void => { CONFIG.camera.sensitivity = PACE * share; };
