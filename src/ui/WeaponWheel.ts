import type { Keyed } from '../gear/Keys';
import { brushRound, lineOut, stain, washRound } from './brush';
import { SHAPES } from './WeaponBar';

/** Something on the wheel. `rounds` is what is loaded and spare, or how many there are, to show in the middle. */
export interface Choice { id: Keyed | 'nothing'; rounds: string; held: boolean }

/** In pixels: the inside and outside of the ring, how far behind the mouse its middle trails, and how far the mouse goes before it counts. */
const RING = { inner: 104, outer: 208, gap: 2.5, leash: 20, turns: 4.5 };
const EMPTY = { path: 'M24 9A8 8 0 1 0 40 9A8 8 0 1 0 24 9ZM26 9A6 6 0 0 1 35.6 4.2L27.2 12.6A6 6 0 0 1 26 9ZM28.6 14A6 6 0 0 0 37 5.6Z', from: 20, wide: 24 };

/** Everything he carries in a ring about the middle of the screen, open for as long as its key is held. Letting go takes what the mouse has moved towards. */
export class WeaponWheel {
  private root = document.createElement('div');
  private list: Choice[] = [];
  /** Where the mouse is from a middle that follows it, and how far it has come back the other way. */
  private at = { x: 0, y: 0 };
  private back = { x: 0, y: 0 };
  /** The one lit up. There always is one: it stays where it was while the mouse is near the middle. */
  private over = 0;
  open = false;

  constructor(parent: HTMLElement) {
    this.root.className = 'wheel';
    parent.appendChild(this.root);
    addEventListener('blur', () => this.cancel());
  }

  begin(list: Choice[]): void {
    this.list = list;
    this.at = { x: 0, y: 0 };
    this.back = { x: 0, y: 0 };
    this.open = true;
    this.draw();
    // It starts on what is in his hands, so letting go at once changes nothing.
    this.show(Math.max(0, list.findIndex((c) => c.held)));
    this.root.classList.add('open');
  }
  cancel(): void { this.open = false; this.root.classList.remove('open'); }
  /** Close it, and give back what was lit. */
  end(): Choice['id'] | null { const id = this.list[this.over]?.id ?? null; this.cancel(); return id; }

  /** How far the mouse has gone since the last frame, and any steps of its wheel. */
  steer(dx: number, dy: number, steps: number): void {
    const { at } = this, n = this.list.length;
    if (steps) {
      const next = (this.over + steps + n) % n, a = this.middle(next);
      at.x = Math.sin(a) * RING.leash; at.y = -Math.cos(a) * RING.leash;
      return this.show(next);
    }
    const moved = Math.hypot(dx, dy);
    if (!moved) return;
    // Turned back on himself: the middle comes to where the mouse is, so the far side is only a flick away.
    if (at.x * dx + at.y * dy < -0.25 * moved * Math.hypot(at.x, at.y)) {
      this.back.x += dx; this.back.y += dy;
      if (Math.hypot(this.back.x, this.back.y) < RING.turns) return;
      this.at = { ...this.back };
    } else { at.x += dx + this.back.x; at.y += dy + this.back.y; }
    this.back = { x: 0, y: 0 };
    // The middle is dragged along behind the mouse, never further off than this.
    const p = this.at, d = Math.hypot(p.x, p.y);
    if (d > RING.leash) { p.x *= RING.leash / d; p.y *= RING.leash / d; }
    const turn = (Math.atan2(p.x, -p.y) / (Math.PI * 2) + 1) % 1;
    if (d >= RING.turns) this.show(Math.round(turn * n) % n);
  }

  private middle(i: number): number { return (i / this.list.length) * Math.PI * 2; }

  private show(over: number): void {
    this.over = over;
    [...this.root.querySelectorAll('.shape')].forEach((g, i) => g.classList.toggle('over', i === over));
    const [loaded = '', spare] = (this.list[over]?.rounds ?? '').split(' / '), text = this.root.querySelector('text')!;
    text.innerHTML = `<tspan class="${loaded === '0' ? 'dry' : ''}">${loaded}</tspan>${spare === undefined ? '' : `<tspan class="spare" dx="9">${spare}</tspan>`}`;
    this.paint();
  }

  private draw(): void {
    const { inner, outer } = RING, half = Math.PI / Math.max(2, this.list.length), size = SIZE;
    const shapes = this.list.map(({ id }, i) => {
      const a = this.middle(i), { path, from = 0, width } = id === 'nothing' ? { ...EMPTY, width: EMPTY.wide } : { ...SHAPES[id], width: 64 - (SHAPES[id].from ?? 0) };
      const r = (inner + outer) / 2, scale = Math.min(1.25, (2 * r * Math.sin(Math.min(half, 1.2)) - 14) / 64), x = Math.sin(a) * r, y = -Math.cos(a) * r;
      return `<path class="shape" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)} ${(scale * (id === 'nothing' ? 1 : SLIM)).toFixed(2)}) translate(${-(from + width / 2)} -9)" fill-rule="evenodd" d="${path}"/>`;
    });
    this.root.innerHTML = `<div><i></i><canvas width="${size * 4}" height="${size * 4}"></canvas><svg viewBox="${-size} ${-size} ${size * 2} ${size * 2}" aria-hidden="true">${WORN}<g filter="url(#worn)">${shapes.join('')}<text text-anchor="middle" dy="0.35em"></text></g></svg></div>`;
  }

  /** The ring itself: a dark, stained wash with rough edges, and the lit part gone over in red. */
  private paint(): void {
    const c = this.root.querySelector('canvas')!.getContext('2d')!, { inner, outer, gap } = RING, half = Math.PI / Math.max(2, this.list.length);
    const pale = [214, 210, 200] as const, red = [205, 44, 36] as const, off = half - gap / ((inner + outer) / 2);
    c.setTransform(2, 0, 0, 2, SIZE * 2, SIZE * 2);
    c.clearRect(-SIZE, -SIZE, SIZE * 2, SIZE * 2);
    washRound(c, { inner, outer, from: 0, to: Math.PI * 2 + 0.001, fill: 'rgb(13 14 13 / 0.18)', rough: 3.4, seed: 3 });
    // Where the brush ran out, at the rim.
    for (const [i, o] of [[outer - 9, outer + 0.5], [inner - 1, inner + 7]]) brushRound(c, { inner: i, outer: o, from: 0, to: Math.PI * 2, color: [13, 14, 13], cover: 0.24, ragged: 0, bare: 0.5, seed: 8 });
    stain(c, outer, 70, [0, 0, 0], [150, 148, 138], 0.15, 12);

    const a = this.middle(this.over), from = a - off, to = a + off, seed = 31 + this.over * 17;
    const heat = c.createRadialGradient(0, 0, inner, 0, 0, outer);
    heat.addColorStop(0, 'rgb(66 12 10 / 0.46)'); heat.addColorStop(1, 'rgb(120 22 18 / 0.58)');
    c.save();
    // Its stains stay its own.
    const wedge = document.createElement('canvas'), w = wedge.getContext('2d')!;
    wedge.width = wedge.height = SIZE * 4;
    w.setTransform(2, 0, 0, 2, SIZE * 2, SIZE * 2);
    washRound(w, { inner, outer, from, to, fill: heat, rough: 1.8, seed });
    brushRound(w, { inner: inner + 2, outer: outer - 2, from, to, color: [104, 20, 16], cover: 0.28, ragged: 9, bare: 0.6, seed });
    stain(w, outer, 60, [24, 3, 2], [190, 52, 40], 0.24, seed);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(wedge, 0, 0);
    c.restore();

    const n = this.list.length;
    // Thin rules between them, but none along the lit one.
    for (let i = 0; i < n && n > 1; i++) if (i !== this.over && (i + 1) % n !== this.over) lineOut(c, this.middle(i) + half, inner + 8, outer - 8, pale, 0.34, 60 + i);
    // Two hard lines rule it off, running on a little past its ends.
    for (const r of [inner, outer - 1.5]) brushRound(c, { from: from - 2 / r, to: to + 2 / r, seed, inner: r, outer: r + 2, color: red, cover: 1.15, ragged: 10, bare: 0.08 });
    this.list.forEach(({ held }, i) => { if (held && i !== this.over) brushRound(c, { from: this.middle(i) - off * 0.8, to: this.middle(i) + off * 0.8, seed: i, inner: outer - 6, outer: outer - 4, color: pale, cover: 0.8, ragged: 10, bare: 0.2 }); });
    // One turn of a thin brush about the middle, not quite closed, open towards the lit one.
    brushRound(c, { from: a + 0.3, to: a + Math.PI * 2 - 0.3, inner: inner - 17, outer: inner - 15, color: pale, cover: 0.62, ragged: 30, bare: 0.25, seed: 5 });
  }
}

/** How tall the icons are, against how they look on the number dial. */
const SLIM = 0.78;
/** Half the width of the picture. */
const SIZE = RING.outer + 14;
/** Edges that wander, and paint rubbed away in flecks. */
const WORN = `<filter id="worn" x="-5%" y="-5%" width="110%" height="110%">
  <feTurbulence type="fractalNoise" baseFrequency="0.14" numOctaves="2" seed="4" result="wander"/>
  <feDisplacementMap in="SourceGraphic" in2="wander" scale="1.8" xChannelSelector="R" yChannelSelector="G" result="rough"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.3 0.55" numOctaves="3" seed="9"/>
  <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7 5.5" result="flecks"/>
  <feComposite in="rough" in2="flecks" operator="in"/>
</filter>`;
