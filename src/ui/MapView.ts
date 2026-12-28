import { CONFIG } from '../config';
import { clamp, lerp } from '../core/math';
import { describeGround } from '../world/biomes';
import type { Mark } from '../game/Charted';
import type { WorldGen } from '../world/WorldGen';

const RES = 480;

/** A shaded chart of the whole region. Drawn for a moment each frame, so it never stalls play. */
export class MapView {
  private root = document.createElement('div');
  private canvas = document.createElement('canvas');
  private marker = document.createElement('i');
  private places = document.createElement('div');
  private notes = document.createElement('ul');
  private shown = '';
  private row = 0;
  private image: ImageData;
  private ctx: CanvasRenderingContext2D;

  constructor(parent: HTMLElement, private gen: WorldGen) {
    this.root.className = 'map';
    this.canvas.width = this.canvas.height = RES;
    this.ctx = this.canvas.getContext('2d')!;
    this.image = this.ctx.createImageData(RES, RES);
    this.places.className = 'places';
    this.places.append(this.marker);
    this.notes.className = 'notes';
    this.root.append(this.canvas, this.places, this.notes);
    parent.appendChild(this.root);
  }

  toggle(): void { this.root.classList.toggle('open'); }

  setWorld(gen: WorldGen): void {
    this.gen = gen;
    this.row = 0;
    this.image.data.fill(0);
    this.ctx.putImageData(this.image, 0, 0);
  }

  update(x: number, z: number, heading: number, marks: Mark[], notes: string[]): void {
    const size = CONFIG.world.size, now = JSON.stringify([marks, notes]);
    if (now !== this.shown) {
      this.shown = now;
      this.places.replaceChildren(...marks.map((m) => {
        const b = document.createElement('b');
        b.className = m.kind;
        b.textContent = m.label;
        b.style.left = `${(m.x / size + 0.5) * 100}%`;
        b.style.top = `${(m.z / size + 0.5) * 100}%`;
        return b;
      }), this.marker);
      this.notes.replaceChildren(...notes.map((text) => Object.assign(document.createElement('li'), { textContent: text })));
    }
    this.marker.style.left = `${(x / size + 0.5) * 100}%`;
    this.marker.style.top = `${(z / size + 0.5) * 100}%`;
    this.marker.style.transform = `translate(-50%, -50%) rotate(${Math.PI - heading}rad)`;
    if (this.row >= RES) return;
    // Sooner if he is waiting to read it.
    const from = this.row, until = performance.now() + (this.root.classList.contains('open') ? 14 : 2);
    do this.drawRow(this.row++); while (this.row < RES && performance.now() < until);
    this.ctx.putImageData(this.image, 0, 0, 0, from, RES, this.row - from);
  }

  private drawRow(j: number): void {
    const step = CONFIG.world.size / RES;
    const at = (i: number) => this.gen.sample((i + 0.5) * step - this.gen.half, (j + 0.5) * step - this.gen.half);
    let west = at(-1);
    for (let i = 0; i < RES; i++) {
      const s = at(i);
      const south = this.gen.sample((i + 0.5) * step - this.gen.half, (j + 1.5) * step - this.gen.half);
      const gx = (s.height - west.height) / step, gz = (south.height - s.height) / step;
      west = s;
      const ground = describeGround({ ...s, slope: Math.hypot(gx, gz) });
      let c: number[] = ground.biome.mapColor;
      if (s.ice > 0) c = s.north < 0.17 ? [186, 208, 216] : [116, 158, 178];
      else if (s.waterDepth > 0) c = [38, 60, 72];
      else c = c.map((v, k) => lerp(v, [84, 86, 92][k], ground.rock));
      if (s.road > 0.4 && Math.abs(s.across) < 4.5) c = [74, 70, 66];
      const light = clamp(0.92 + (gx * 0.8 + gz * 0.5) * 0.8, 0.45, 1.2);
      this.image.data.set([c[0] * light, c[1] * light, c[2] * light, 255], (j * RES + i) * 4);
    }
  }
}
