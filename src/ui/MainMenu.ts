import type { Liked } from '../core/liked';
import { strokeAcross, wear } from './brush';
import { controlsList, refreshOptions, settings } from './options';

interface Choice { text: string; about: string; run: () => void }
/** Keys that do not count as pressing something, for the browser either. */
const NOT_ANY = /^(Escape|Shift|Control|Alt|Meta|CapsLock|Tab|F\d+)$/;
type Page = 'main' | 'options' | 'controls';

/** What the game opens on, over a clearing in the woods: worn capitals, and a stroke of paint behind the one in hand. */
export class MainMenu {
  private root = document.createElement('div');
  private pages = {} as Record<Page, HTMLElement>;
  private about = document.createElement('p');
  private keys = document.createElement('p');
  private page: Page = 'main';
  private last: Partial<Record<Page, HTMLElement>> = {};
  /** The one the paint is behind, which Enter presses. */
  private inHand: HTMLElement | null = null;

  constructor(private parent: HTMLElement, hooks: { newGame(): void; onLiked(liked: Liked): void }) {
    this.root.className = 'main-menu';
    this.root.style.setProperty('--stroke', `url(${strokeAcross(520, 64, 11)})`);
    this.root.style.setProperty('--worn', `url(${wear(512, 256, 5)})`);
    // Add another entry here to put it on the list.
    this.make('main', null, this.list([
      { text: 'New Game', about: 'Fly in, find the lab, bring them home.', run: hooks.newGame },
      { text: 'Options', about: 'Sound, mouse and outfit.', run: () => this.show('options') },
      { text: 'Controls', about: 'Every key, and what it does.', run: () => this.show('controls') },
    ]));
    this.pages.main.append(Object.assign(document.createElement('p'), { className: 'any', textContent: 'Press any key' }));
    this.make('options', 'Options', ...settings(hooks.onLiked), this.back());
    this.make('controls', 'Controls', controlsList(), this.back());
    this.about.className = 'about';
    this.keys.className = 'which';
    this.root.append(...Object.values(this.pages), this.about, this.keys);
    parent.append(this.root);
    // Whatever the mouse is over or the keys have reached is the one in hand; there is never none.
    this.root.addEventListener('pointerover', (e) => { const b = (e.target as HTMLElement).closest('button, input'); if (b) this.take(b as HTMLElement); });
    this.root.addEventListener('focusin', (e) => { if (e.target !== this.inHand) this.take(e.target as HTMLElement); });
    this.root.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('button, input')) e.preventDefault(); });
    this.root.addEventListener('pointerdown', () => this.wake());
    addEventListener('keydown', (e) => this.press(e), true);
  }

  private make(page: Page, title: string | null, ...parts: HTMLElement[]): void {
    const el = (this.pages[page] = document.createElement(page === 'main' ? 'nav' : 'section'));
    el.className = page;
    el.setAttribute('aria-label', title ?? 'Main menu');
    el.append(Object.assign(document.createElement(title ? 'h2' : 'h1'), { textContent: title ?? 'Blackfrost' }), ...parts);
  }
  private list(choices: Choice[]): HTMLElement {
    const el = document.createElement('div');
    for (const { text, about, run } of choices) {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
      b.dataset.about = about;
      b.addEventListener('click', () => { if (this.open) run(); });
      el.append(b);
    }
    return el;
  }
  private back(): HTMLElement { return this.list([{ text: 'Back', about: '', run: () => this.show('main') }]); }

  /** Up and down go round the list, Enter presses, Escape goes back. The sliders look after themselves. */
  private press(e: KeyboardEvent): void {
    if (!this.open) return;
    if (this.waiting) { if (!NOT_ANY.test(e.key)) { e.preventDefault(); this.wake(); } return; }
    const step = { ArrowDown: 1, KeyS: 1, ArrowUp: -1, KeyW: -1 }[e.code];
    if (step) {
      const all = [...this.pages[this.page].querySelectorAll<HTMLElement>('button, input')], at = all.indexOf(this.inHand!);
      this.take(all[(at + step + all.length) % all.length], true);
      e.preventDefault();
    } else if (e.code === 'Enter' && this.inHand instanceof HTMLButtonElement) {
      e.preventDefault();
      if (!e.repeat) this.inHand.click();
    } else if (e.code === 'Escape' && this.page !== 'main') this.show('main');
  }

  /** Browsers keep quiet until something is pressed, so the wind starts with this. */
  private get waiting(): boolean { return this.root.classList.contains('waiting'); }
  private wake(): void { this.root.classList.remove('waiting'); }

  private show(page: Page): void {
    this.page = page;
    refreshOptions();
    for (const [name, el] of Object.entries(this.pages)) el.hidden = name !== page;
    this.root.dataset.page = page;
    this.keys.innerHTML = `<kbd>Enter</kbd>Select${page === 'main' ? '' : '<kbd>Esc</kbd>Back'}`;
    this.about.textContent = '';
    this.take(this.last[page] ?? this.pages[page].querySelector<HTMLElement>('button, input')!);
  }
  private take(b: HTMLElement, scroll = false): void {
    this.inHand?.classList.remove('in-hand');
    this.inHand = this.last[this.page] = b;
    b.classList.add('in-hand');
    this.about.textContent = b.dataset.about ?? '';
    b.focus({ preventScroll: !scroll });
  }

  get open(): boolean { return this.root.classList.contains('on'); }
  toggle(on: boolean): void {
    this.root.classList.toggle('on', on);
    this.parent.classList.toggle('at-menu', on);
    if (on) { this.last = {}; this.root.classList.toggle('waiting', !navigator.userActivation?.hasBeenActive); this.show('main'); } else (document.activeElement as HTMLElement | null)?.blur();
  }
}
