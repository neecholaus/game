/** Quiet on-screen text: where you are, and the controls until you start moving. */
export class Hud {
  private place = document.createElement('div');
  private help = document.createElement('div');
  private current = '';
  private holdUntil = 0;

  /** `words` puts the keys named in a message into those in use. */
  constructor(parent: HTMLElement, private words: (text: string) => string) {
    this.place.className = 'place';
    this.help.className = 'help';
    this.keys = [
      ['WASD', 'move'], ['Shift', 'run'], ['Click', 'swing or shoot'], ['Right click', 'zoom or aim'], ['1 to 9', 'swap, as set in your inventory'], ['Shift and number', 'in the other hand'], ['Click', 'light a flare or molotov, again to throw'], ['Space', 'vault, or shift up when riding'], ['Left Alt', 'dodge, or roll at a run'], ['C', 'sneak'], ['Hold C', 'lie down'], ['H', 'treat wounds'], ['G', 'pick up'], ['X', 'put down'], ['E', 'build or feed a fire'], ['R', 'reload or see weapons'], ['T', 'torch'], ['L', 'headlamp'], ['I', 'inventory'], ['Hold Tab', 'weapon wheel'], ['Scroll', 'zoom'], ['Q', 'other shoulder'], ['M', 'map'], ['Esc', 'pause'], ['N', 'sound'], ['`', 'tuning'],
    ];
    this.explain(this.keys);
    const corner = document.createElement('div');
    corner.className = 'corner';
    corner.append(this.place, this.help);
    parent.append(corner);
  }

  private keys: string[][];
  /** Set out what does what, or with nothing given, the keyboard. */
  explain(list: string[][] = this.keys): void { this.help.innerHTML = list.map(([k, v]) => `<span><kbd>${k}</kbd>${v}</span>`).join(''); }

  setPlace(name: string): void {
    if (name === this.current || performance.now() < this.holdUntil) return;
    this.current = name;
    this.place.textContent = name;
    // Restart the fade by swapping the animation off and on.
    this.place.classList.remove('show');
    void this.place.offsetWidth;
    this.place.classList.add('show');
  }

  /** A short message in the same spot, such as a setting that just changed. */
  notify(text: string): void {
    this.current = '';
    this.holdUntil = 0;
    this.setPlace(this.words(text));
    this.holdUntil = performance.now() + 2500;
  }

  dimHelp(): void { this.help.classList.add('dim'); }
}
