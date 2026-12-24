/** Wounds darken and redden the edges of the view, and cold creeps in from them as frost. */
export class Vignette {
  private wound = document.createElement('div');
  private ice = document.createElement('div');

  constructor(parent: HTMLElement) {
    this.wound.className = 'wound';
    this.ice.className = 'frost';
    this.ice.style.backgroundImage = `url(${drawFrost()})`;
    parent.prepend(this.ice, this.wound);
  }

  set health(h: number) { this.wound.style.opacity = String(Math.min(1, (1 - h) * 1.25)); }
  /** 0 clear to 1 thick. */
  set frost(amount: number) {
    this.ice.style.opacity = String(Math.min(1, amount * 1.15));
    this.ice.style.transform = `scale(${1.45 - 0.45 * amount})`;
  }

  flash(): void {
    this.wound.classList.remove('hit');
    void this.wound.offsetWidth;
    this.wound.classList.add('hit');
  }
}

/** Feathers of ice growing inwards from the edges of a pane. */
function drawFrost(): string {
  const w = 960, h = 600, canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, w * 0.6);
  glow.addColorStop(0, 'rgba(196,214,230,0)');
  glow.addColorStop(1, 'rgba(206,222,236,0.6)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgb(236,244,250)';
  const grow = (x: number, y: number, angle: number, length: number, depth: number) => {
    const steps = Math.ceil(length / 5);
    for (let i = 0; i < steps; i++) {
      const nx = x + Math.cos(angle) * 5, ny = y + Math.sin(angle) * 5, left = 1 - i / steps;
      ctx.globalAlpha = 0.5 * left * (depth === 0 ? 1 : 0.6);
      ctx.lineWidth = (depth === 0 ? 1.7 : 0.9) * left + 0.3;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      x = nx; y = ny;
      angle += (Math.random() - 0.5) * 0.13;
      if (depth < 2 && i % 2 === 0) for (const s of [-1, 1]) if (Math.random() < 0.7) grow(x, y, angle + s * (0.85 + Math.random() * 0.25), length * 0.3 * left, depth + 1);
    }
  };
  for (let i = 0; i < 84; i++) {
    const along = Math.random() * 2 * (w + h);
    const [x, y] = along < w ? [along, 0] : along < w + h ? [w, along - w] : along < 2 * w + h ? [along - w - h, h] : [0, along - 2 * w - h];
    grow(x, y, Math.atan2(h / 2 - y, w / 2 - x) + (Math.random() - 0.5) * 1.1, 50 + Math.random() ** 2 * 130, 0);
  }
  return canvas.toDataURL();
}
