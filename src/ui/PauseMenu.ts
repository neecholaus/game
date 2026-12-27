import { CONFIG } from '../config';
import { liked, type Liked } from '../core/liked';
import { controlsList, refreshOptions, settings } from './options';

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
      ...settings(hooks.onLiked),
      button(this.anew, 'Start a new run', () => { if (!this.sure) { this.sure = true; this.anew.textContent = 'Leave this run for good?'; this.anew.classList.add('sure'); return; } this.close(); hooks.beginAgain(); }));
    controls.append(title('Controls'), controlsList(), button(document.createElement('button'), 'Back', () => this.show('main')));
    this.root.append(main, controls);
    parent.append(this.root);
    hooks.onLiked(this.liked);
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
    refreshOptions();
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
