import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, type Material, type Object3D } from 'three';
import { fuse } from '../render/fuse';
import { slab } from '../vehicles/snowmobileModel';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Places in the car the game needs. The origin is on the ground in the middle, the nose towards +Z, and the driver sits on the +X side. */
export const CAR = {
  halfWidth: 0.9, nose: 2.36, tail: -2.36,
  /** Where he sits, and from there where his hips, feet and hands go. */
  driver: v(0.38, 0, -0.06),
  rests: { seat: v(0, 0.4, -0.08), board: { L: v(0.13, 0.3, 0.6), R: v(-0.12, 0.3, 0.62) }, grip: { L: v(0.17, 0.93, 0.3), R: v(-0.17, 0.93, 0.3) } },
  /** The room inside, for the camera. */
  cabin: { x: 0.68, z0: -1.95, z1: 0.62, low: 0.75, high: 1.4 },
  lamps: v(0, 0.72, 2.4), bed: { y: 0.63, z0: -2.2, z1: -1.16, x: 0.66 }, bulb: v(0, 1.38, -1.9),
};
/** Panes the dead can break: the side they are on, where along it, and how wide. */
export const PANES = ['driver', 'passenger', 'rearLeft', 'rearRight'] as const;
export type Pane = (typeof PANES)[number];

export interface CarModel {
  object: Group;
  /** 0 shut to 1 wide open. */
  door: (open: number) => void;
  lid: (open: number) => void;
  /** Headlamps, and the bulb in the back, 0 to 1. */
  lamps: (glow: number, haze: number) => void;
  bulb: (glow: number) => void;
  dials: (glow: number) => void;
  wheel: (turn: number) => void;
  panes: Record<Pane, Object3D>;
  /** Where things are laid in the back. */
  bed: Group;
  /** The children's things: taken away again when he picks them up. */
  drawing: Object3D; toy: Object3D;
}

/** Four corners, seen from both sides. */
function sheet(a: Vector3, b: Vector3, c: Vector3, d: Vector3): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([a, b, c, a, c, d].flatMap((p) => [p.x, p.y, p.z])), 3));
  g.computeVertexNormals();
  return g;
}

/** A side of the body, with a round bite out of it for each wheel. */
function side(from: number, to: number, top: (z: number) => number, wheels: number[]): BufferGeometry {
  const out: [number, number][] = [[from, 0.32]];
  for (const w of wheels) if (w > from && w < to) for (let i = 0; i <= 10; i++) { const a = Math.PI - (i / 10) * Math.PI; out.push([w + Math.cos(a) * 0.41, 0.32 + Math.sin(a) * 0.42]); }
  out.push([to, 0.32]);
  for (let i = 0; i <= 6; i++) { const z = to + ((from - to) * i) / 6; out.push([z, top(z)]); }
  return slab(out, 0.07, 0.012);
}

/** What a child draws on the way: a house, trees, four people, a yellow sun. */
function drawing(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = 192; c.height = 144;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e9e2cf'; g.fillRect(0, 0, 192, 144);
  g.lineWidth = 3; g.lineCap = 'round';
  const line = (color: string, ...p: number[]) => { g.strokeStyle = color; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  g.fillStyle = '#e6b422'; g.beginPath(); g.arc(166, 24, 13, 0, 7); g.fill();
  line('#7a4a26', 18, 110, 18, 66, 68, 66, 68, 110, 18, 110); line('#a8372b', 10, 68, 43, 38, 76, 68); line('#7a4a26', 38, 110, 38, 86, 50, 86, 50, 110);
  for (const x of [150, 176]) { line('#7a4a26', x, 116, x, 96); line('#3c7a43', x - 14, 98, x, 58, x + 14, 98, x - 14, 98); }
  [['#35516b', 92, 26], ['#6f7a52', 108, 24], ['#a8372b', 123, 18], ['#c07a2c', 135, 13]].forEach(([k, x, h]) => { const X = x as number, H = h as number; line(k as string, X, 114 - H * 0.4, X, 114 - H); line(k as string, X - 5, 116, X, 114 - H * 0.4, X + 5, 116); line(k as string, X - 7, 114 - H * 0.8, X + 7, 114 - H * 0.8); g.strokeStyle = k as string; g.beginPath(); g.arc(X, 109 - H, 5, 0, 7); g.stroke(); });
  line('#5f86a8', 4, 124, 60, 120, 120, 125, 188, 121);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  return t;
}

/** A square old estate car, red, with a rack on the roof. The only whole thing on the road. */
export function createCar(): CarModel {
  const object = new Group();
  const std = (color: number, roughness: number, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness });
  const paint = std(0x9a2318, 0.38, 0.12), dark = std(0x1c1d20, 0.8), chrome = std(0x9ba1a4, 0.28, 0.75), rubber = std(0x131416, 0.95), cloth = std(0x5b4a3a, 0.98), trim = std(0x2b2926, 0.85), white = std(0xe3eaf2, 0.95), roofIn = std(0x8b8172, 1);
  const glass = new MeshStandardMaterial({ color: 0x9fb4bd, roughness: 0.08, transparent: true, opacity: 0.17, side: DoubleSide, depthWrite: false });
  const lens = new MeshStandardMaterial({ color: 0xd4d8d6, roughness: 0.12, emissive: new Color(0xffe6b8), emissiveIntensity: 0 }), tail = new MeshStandardMaterial({ color: 0x6b1210, roughness: 0.3, emissive: new Color(0xff2010), emissiveIntensity: 0 });
  const bulb = new MeshStandardMaterial({ color: 0xe8e0cc, emissive: new Color(0xffd9a0), emissiveIntensity: 0 }), dial = new MeshStandardMaterial({ color: 0x15201c, emissive: new Color(0x8fe0b0), emissiveIntensity: 0 });
  const add = (g: BufferGeometry, m: Material, to: Object3D = object) => { const mesh = new Mesh(g, m); mesh.castShadow = m !== glass; mesh.receiveShadow = true; to.add(mesh); return mesh; };
  const bar = (points: Vector3[], r: number, m: Material, to: Object3D = object) => add(new TubeGeometry(new CatmullRomCurve3(points), Math.max(2, points.length * 4), r, 8), m, to);
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: Material, to: Object3D = object) => { const b = add(new BoxGeometry(w, h, d), m, to); b.position.set(x, y, z); return b; };

  const WHEELS = [-1.36, 1.46], BELT = 0.99, top = (z: number) => (z > 0.75 ? BELT - 0.1 * ((z - 0.75) / 1.55) ** 1.6 : BELT), X = 0.86;
  const panel = (s: number, from: number, to: number, on: Object3D = object) => add(side(from, to, top, WHEELS).translate(s * X, 0, 0), paint, on);
  // Sides, with a gap for the driver's door.
  panel(-1, -2.3, 2.26);
  panel(1, -2.3, -0.42); panel(1, 0.74, 2.26);
  add(slab([[-0.45, 0.32], [0.76, 0.32], [0.76, 0.4], [-0.45, 0.4]], 0.07, 0.01).translate(X, 0, 0), paint);
  for (const s of [-1, 1]) {
    // A chrome line along the flank, broken by the doors.
    for (const [a, b] of s < 0 ? [[-2.2, -0.44], [-0.4, 0.72], [0.77, 2.1]] : [[-2.2, -0.44], [0.77, 2.1]]) box(0.014, 0.022, b - a, s * (X + 0.043), 0.7, (a + b) / 2, chrome);
    // Pillars. The glass leans in between them.
    for (const [z0, z1, r] of [[0.86, 0.26, 0.026], [-0.43, -0.43, 0.03], [-1.24, -1.24, 0.028], [-2.28, -2.06, 0.034]] as const) bar([v(s * 0.845, BELT - 0.02, z0), v(s * 0.71, 1.46, z1)], r, paint);
    bar([v(s * 0.71, 1.46, 0.26), v(s * 0.715, 1.485, -0.9), v(s * 0.71, 1.46, -2.06)], 0.022, chrome);
    // Mirror, door handles, rack.
    bar([v(s * 0.88, 1, 0.66), v(s * 1, 1.06, 0.66)], 0.012, chrome); box(0.15, 0.1, 0.05, s * 1.03, 1.08, 0.66, chrome);
    if (s < 0) box(0.02, 0.025, 0.13, s * (X + 0.05), 0.86, -0.28, chrome);
    box(0.02, 0.025, 0.13, s * (X + 0.05), 0.86, -1.1, chrome);
    bar([v(s * 0.56, 1.51, 0.02), v(s * 0.56, 1.59, -0.1), v(s * 0.56, 1.6, -0.9), v(s * 0.56, 1.59, -1.72), v(s * 0.56, 1.51, -1.84)], 0.013, chrome);
  }
  for (const z of [-0.25, -0.75, -1.25, -1.7]) bar([v(-0.56, 1.595, z), v(0.56, 1.595, z)], 0.01, chrome);
  add(slab([[0.24, 1.462], [-2.06, 1.462], [-2.02, 1.5], [-0.9, 1.525], [0.1, 1.505]], 1.42, 0.02), paint);
  add(slab([[0.22, 1.448], [-2.02, 1.448], [-2.02, 1.458], [0.22, 1.458]], 1.38, 0.004), roofIn);
  // Bonnet, nose and tail.
  add(slab([[0.8, 0.94], [2.24, 0.82], [2.28, 0.86], [1.7, 0.955], [0.84, 1.02]], 1.66, 0.03), paint);
  add(slab([[2.2, 0.42], [2.3, 0.42], [2.32, 0.6], [2.27, 0.84], [2.18, 0.84]], 1.7, 0.02), paint);
  add(slab([[-2.36, 0.4], [-2.24, 0.4], [-2.24, 0.6], [-2.34, 0.6]], 1.7, 0.02), paint);
  box(1.06, 0.2, 0.03, 0, 0.69, 2.315, dark); for (let i = 0; i < 6; i++) box(1.04, 0.01, 0.02, 0, 0.61 + i * 0.032, 2.33, chrome);
  for (const [z, y] of [[2.38, 0.46], [-2.42, 0.47]]) { const b = add(slab([[-0.05, 0], [0.05, 0], [0.05, 0.14], [-0.05, 0.14]], 1.84, 0.025), chrome); b.position.set(0, y, z); }
  for (const s of [-1, 1]) {
    const lamp = add(new CylinderGeometry(0.105, 0.105, 0.05, 24).rotateX(Math.PI / 2), lens); lamp.position.set(s * 0.67, 0.7, 2.32);
    const ring = add(new TorusGeometry(0.108, 0.012, 6, 28), chrome); ring.position.set(s * 0.67, 0.7, 2.342);
    box(0.13, 0.26, 0.05, s * 0.79, 0.76, -2.335, tail);
  }
  box(0.42, 0.13, 0.015, 0, 0.51, -2.475, white);
  // Underneath and wheels.
  box(1.6, 0.06, 4.3, 0, 0.32, 0, dark);
  for (const z of WHEELS) for (const s of [-1, 1]) {
    const w = new Group(); w.position.set(s * 0.76, 0.33, z); if (z > 0) w.rotation.y = -0.22; object.add(w);
    add(new CylinderGeometry(0.33, 0.33, 0.2, 26).rotateZ(Math.PI / 2), rubber, w); add(new CylinderGeometry(0.2, 0.2, 0.21, 20).rotateZ(Math.PI / 2), chrome, w); add(new CylinderGeometry(0.06, 0.06, 0.225, 12).rotateZ(Math.PI / 2), dark, w);
    add(new CylinderGeometry(0.4, 0.4, 0.3, 18, 1, true, 0, Math.PI).rotateZ(Math.PI / 2), dark).position.set(s * 0.72, 0.33, z);
  }

  // Glass all round.
  const lo = (s: number, z: number) => v(s * 0.838, BELT, z), hi = (s: number, z: number) => v(s * 0.708, 1.455, z), pane = (s: number, a: number, b: number, at: number, bt: number) => add(sheet(lo(s, a), lo(s, b), hi(s, bt), hi(s, at)), glass);
  add(sheet(v(-0.82, BELT + 0.02, 0.85), v(0.82, BELT + 0.02, 0.85), v(0.69, 1.455, 0.27), v(-0.69, 1.455, 0.27)), glass);
  const panes = { driver: object, passenger: pane(-1, 0.84, -0.42, 0.26, -0.42), rearRight: pane(-1, -0.44, -1.23, -0.44, -1.23), rearLeft: pane(1, -0.44, -1.23, -0.44, -1.23) } as Record<Pane, Object3D>;
  pane(-1, -1.25, -2.27, -1.25, -2.05); pane(1, -1.25, -2.27, -1.25, -2.05);

  // The driver's door swings on its front edge.
  const door = new Group(); door.position.set(X, 0, 0.74); object.add(door);
  const leaf = new Group(); leaf.position.set(-X, 0, -0.74); door.add(leaf);
  add(slab([[-0.41, 0.41], [0.73, 0.41], [0.73, BELT], [-0.41, BELT]], 0.07, 0.012).translate(X, 0, 0), paint, leaf);
  box(0.02, 0.5, 1.02, X - 0.05, 0.7, 0.16, trim, leaf); box(0.05, 0.05, 0.4, X - 0.08, 0.76, 0.1, dark, leaf);
  box(0.014, 0.022, 1.1, X + 0.043, 0.7, 0.16, chrome, leaf); box(0.02, 0.025, 0.13, X + 0.05, 0.86, -0.28, chrome, leaf);
  bar([lo(1, -0.39), hi(1, -0.39), hi(1, 0.25), lo(1, 0.72)], 0.014, chrome, leaf);
  panes.driver = add(sheet(lo(1, 0.72), lo(1, -0.4), hi(1, -0.4), hi(1, 0.26)), glass, leaf);

  // The back lifts on hinges at the roof.
  const lid = new Group(); lid.position.set(0, 1.462, -2.06); object.add(lid);
  const flap = new Group(); flap.position.set(0, -1.462, 2.06); lid.add(flap);
  add(slab([[-2.36, 0.6], [-2.28, 0.6], [-2.26, BELT], [-2.34, BELT]], 1.62, 0.015), paint, flap);
  box(1.4, 0.3, 0.015, 0, 0.8, -2.255, trim, flap); box(0.3, 0.035, 0.02, 0, 0.68, -2.375, chrome, flap);
  add(sheet(v(-0.79, BELT, -2.3), v(0.79, BELT, -2.3), v(0.69, 1.45, -2.08), v(-0.69, 1.45, -2.08)), glass, flap);
  for (const s of [-1, 1]) bar([v(s * 0.8, BELT, -2.3), v(s * 0.69, 1.45, -2.08)], 0.018, paint, flap);
  add(slab([[-2.34, 0.985], [-2.27, 0.985], [-2.27, 1.02], [-2.34, 1.02]], 1.6, 0.008), chrome, flap);

  // Inside. Two seats and a bench, all in brown cloth.
  box(1.58, 0.03, 3.1, 0, 0.36, -0.7, trim);
  const cushion = (w: number, x: number, z: number, back: number) => {
    const seat = new Group(); seat.position.set(x, 0, z); object.add(seat);
    add(slab([[-0.26, 0.38], [0.26, 0.38], [0.28, 0.49], [-0.24, 0.45]], w, 0.03), cloth, seat);
    add(slab([[-0.24, 0.42], [-0.14, 0.44], [-0.27, back], [-0.36, back]], w, 0.03), cloth, seat);
    return seat;
  };
  for (const s of [-1, 1]) { const seat = cushion(0.5, s * 0.38, -0.06, 0.98); add(slab([[-0.38, 1.02], [-0.29, 1.02], [-0.32, 1.16], [-0.4, 1.16]], 0.24, 0.02), cloth, seat); for (const k of [-0.05, 0.05]) bar([v(k, 0.97, -0.32), v(k, 1.05, -0.34)], 0.006, chrome, seat); }
  cushion(1.42, 0, -0.86, 0.98);
  add(slab([[0.5, 0.66], [0.84, 0.62], [0.86, 0.96], [0.72, 1], [0.54, 0.95]], 1.6, 0.03), trim);
  box(0.36, 0.1, 0.012, 0.38, 0.88, 0.505, dark); for (const s of [-1, 1]) add(new CylinderGeometry(0.036, 0.036, 0.01, 18).rotateX(Math.PI / 2), dial).position.set(0.38 + s * 0.09, 0.885, 0.498);
  box(0.24, 0.065, 0.012, 0, 0.8, 0.5, dark); box(0.15, 0.018, 0.006, 0, 0.81, 0.492, dial); for (const s of [-1, 1]) add(new CylinderGeometry(0.014, 0.014, 0.02, 12).rotateX(Math.PI / 2), chrome).position.set(s * 0.1, 0.8, 0.488);
  const column = new Group(); column.position.set(0.38, 0.92, 0.34); column.rotation.x = -0.42; object.add(column);
  const wheel = new Group(); column.add(wheel);
  add(new TorusGeometry(0.185, 0.013, 8, 36), dark, wheel); for (const a of [0.2, Math.PI - 0.2, -Math.PI / 2]) bar([v(0, 0, 0), v(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0)], 0.01, dark, wheel);
  add(new CylinderGeometry(0.045, 0.05, 0.03, 16).rotateX(Math.PI / 2), dark, wheel); bar([v(0, 0, 0), v(0, -0.02, 0.24)], 0.025, dark, column);
  box(0.2, 0.05, 0.02, 0, 1.38, 0.24, dark);
  // The child's seat, and the elder's drawing propped on the dashboard.
  const small = new Group(); small.position.set(-0.42, 0.46, -0.84); object.add(small);
  const plastic = std(0x3f6f8f, 0.6); add(slab([[-0.17, 0], [0.18, 0], [0.2, 0.1], [-0.14, 0.09]], 0.38, 0.025), plastic, small); add(slab([[-0.17, 0.06], [-0.08, 0.08], [-0.16, 0.6], [-0.24, 0.6]], 0.36, 0.03), plastic, small);
  for (const s of [-1, 1]) { add(slab([[-0.2, 0.36], [0.02, 0.34], [-0.04, 0.58], [-0.22, 0.6]], 0.03, 0.01).translate(s * 0.17, 0, 0), plastic, small); bar([v(s * 0.06, 0.52, -0.1), v(s * 0.05, 0.3, -0.03), v(0, 0.12, 0.05)], 0.008, dark, small); }
  const page = add(new PlaneGeometry(0.2, 0.15), new MeshStandardMaterial({ map: drawing(), roughness: 1, side: DoubleSide })); page.position.set(-0.3, 1.065, 0.62); page.rotation.set(-0.35, Math.PI + 0.25, 0); page.castShadow = false;
  // The younger's wooden bear, left on the seat beside him.
  const toy = new Group(); toy.position.set(-0.4, 0.5, 0); toy.rotation.y = 0.7; object.add(toy);
  const wood = std(0x8a5c34, 0.8); for (const [w, h, d, x, y, z] of [[0.07, 0.07, 0.13, 0, 0.075, 0], [0.055, 0.055, 0.055, 0, 0.115, 0.075], [0.03, 0.025, 0.03, 0, 0.105, 0.115], [0.015, 0.02, 0.01, 0.022, 0.148, 0.075], [0.015, 0.02, 0.01, -0.022, 0.148, 0.075], [0.024, 0.05, 0.028, 0.024, 0.025, 0.045], [0.024, 0.05, 0.028, -0.024, 0.025, 0.045], [0.024, 0.05, 0.028, 0.024, 0.025, -0.045], [0.024, 0.05, 0.028, -0.024, 0.025, -0.045]]) box(w, h, d, x, y, z, wood, toy);

  // The load bed, a blanket over half of it, and a bulb above.
  const bed = new Group(); bed.position.set(0, CAR.bed.y, 0); object.add(bed);
  box(1.42, 0.03, 1.12, 0, CAR.bed.y - 0.02, -1.72, trim); for (const s of [-1, 1]) box(0.03, 0.36, 1.1, s * 0.76, 0.82, -1.72, trim);
  const rug = add(new PlaneGeometry(1.3, 1, 16, 12).rotateX(-Math.PI / 2), std(0x46503c, 1)), rp = rug.geometry.getAttribute('position'); for (let i = 0; i < rp.count; i++) rp.setY(i, 0.006 * Math.sin(rp.getX(i) * 9 + rp.getZ(i) * 4) + 0.006 * Math.sin(rp.getZ(i) * 13)); rug.geometry.computeVertexNormals(); rug.position.set(0, CAR.bed.y + 0.008, -1.7);
  box(0.16, 0.02, 0.06, 0, 1.44, -1.9, bulb);

  // Wipers stopped half way, and the first of the snow.
  for (const x of [0.12, -0.6]) { const a = 0.75, b = v(x, 1.02, 0.86), tip = v(x + Math.cos(a) * 0.5, 1.02 + Math.sin(a) * 0.32, 0.86 - Math.sin(a) * 0.42 + 0.03); bar([b, tip], 0.007, dark); }
  const drift = (z0: number, z1: number, y: number, wide: number, slope: number, thick: number, holes: number) => {
    const g = new PlaneGeometry(wide, z1 - z0, 26, 22).rotateX(-Math.PI / 2), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), n = Math.sin(x * 5.1 + z * 2.3 + holes) + Math.sin(z * 6.7 - x * 3.1 + holes * 2) + 0.6 * Math.sin(x * 13 + z * 11), edge = Math.min((wide / 2 - Math.abs(x)) * 9, ((z1 - z0) / 2 - Math.abs(z)) * 9, 1); p.setY(i, Math.min(1, edge) * thick * (0.55 + 0.4 * n) - 0.012 - slope * z); }
    g.computeVertexNormals(); add(g, white).position.set(0, y, (z0 + z1) / 2);
  };
  drift(-1.98, 0.14, 1.533, 1.34, 0.004, 0.034, 1); drift(0.95, 2.15, 0.955, 1.55, 0.088, 0.03, 2.6);

  // What the air shows of the headlights.
  const beam = new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }), rays: Mesh[] = [];
  for (const s of [-1, 1]) {
    const L = 11, g = new CylinderGeometry(1.7, 0.1, L, 18, 10, true).rotateX(Math.PI / 2).translate(0, 0, L / 2), p = g.getAttribute('position'), c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const k = (1 - p.getZ(i) / L) ** 2.4; c.set([k, k * 0.86, k * 0.62], i * 3); }
    g.setAttribute('color', new BufferAttribute(c, 3));
    const m = new Mesh(g, beam); m.position.set(s * 0.67, 0.7, 2.36); m.rotation.x = 0.05; m.renderOrder = 3; object.add(m); rays.push(m);
  }
  // Each part that moves becomes a few whole pieces.
  const apart = [door, lid, column, bed, page, toy, ...Object.values(panes), ...rays];
  fuse(wheel, []); fuse(column, [wheel]); fuse(leaf, [panes.driver]); fuse(flap, []); fuse(toy, []); fuse(object, apart);
  object.visible = false;
  return {
    object, panes, bed, drawing: page, toy,
    door: (o) => { door.rotation.y = -1.12 * o; },
    lid: (o) => { lid.rotation.x = 1.72 * o; },
    lamps: (glow, haze) => { lens.emissiveIntensity = glow * 7; tail.emissiveIntensity = glow * 2.4; beam.color.setScalar(glow * haze); for (const r of rays) r.visible = glow * haze > 0.002; },
    bulb: (glow) => { bulb.emissiveIntensity = glow * 6; },
    dials: (glow) => { dial.emissiveIntensity = glow * 1.6; },
    wheel: (turn) => { wheel.rotation.z = turn; },
  };
}
