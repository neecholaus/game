import { BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape, TorusGeometry, TubeGeometry, Vector3, type Material, type Object3D } from 'three';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Places on the machine the game needs. The origin is on the snow in the middle, and it runs towards +Z. */
export const RIDE = {
  nose: 1.5, back: -1.3, halfWidth: 0.55,
  seat: v(0, 0.66, -0.32), pillion: v(0, 0.7, -0.78), child: v(0, 0.66, 0.02),
  grip: { L: v(0.33, 0.98, 0.3), R: v(-0.33, 0.98, 0.3) },
  board: { L: v(0.33, 0.29, 0.16), R: v(-0.33, 0.29, 0.16) },
  lamp: v(0, 0.78, 1.12), hitch: v(0, 0.36, -1.32), cord: v(-0.3, 0.6, 0.55), exhaust: v(-0.34, 0.3, 0.95),
};

export interface SnowmobileModel {
  object: Group;
  /** Turns with the bars, skis and all. */
  steer: (turn: number) => void;
  /** 0 dark to 1 bright. */
  lamp: (glow: number) => void;
  /** The snow that has settled on it since anyone last used it. */
  snow: Object3D;
  /** The pull handle on its cord. */
  cord: Object3D;
  /** Lets the track roll by this many metres. */
  roll: (metres: number) => void;
}

export const PAINTS = [0x8e2a22, 0x2d4d6e, 0xb8862b, 0x47573f];

/** A profile seen from the side, given in (z, y), made `wide` and rounded over at the edges. */
export function slab(points: [number, number][], wide: number, bevel: number): BufferGeometry {
  const s = new Shape();
  points.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
  const depth = Math.max(0.001, wide - bevel * 2), g = new ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: 3, curveSegments: 6 });
  // The profile is drawn facing sideways; turn it so z is forward.
  return g.translate(0, 0, -depth / 2).rotateY(-Math.PI / 2);
}

/** Draws the sides in towards the nose, so it is not a box. */
function taper(g: BufferGeometry, from: number, to: number, narrow: number): BufferGeometry {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, (p.getZ(i) - from) / (to - from))); p.setX(i, p.getX(i) * (1 - (1 - narrow) * t * t)); }
  g.computeVertexNormals();
  return g;
}

/** An old trail machine: rounded cowl, long flat seat, wide skis and a deep lugged track. */
export function createSnowmobile(paint: number): SnowmobileModel {
  const object = new Group();
  const body = new MeshStandardMaterial({ color: paint, roughness: 0.42, metalness: 0.1 }), trim = new MeshStandardMaterial({ color: new Color(paint).lerp(new Color(0xd9d2c0), 0.72), roughness: 0.55 });
  const dark = new MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.75 }), seat = new MeshStandardMaterial({ color: 0x232122, roughness: 0.62 }), rubber = new MeshStandardMaterial({ color: 0x141516, roughness: 0.95 });
  const metal = new MeshStandardMaterial({ color: 0x72777b, roughness: 0.45, metalness: 0.6 }), white = new MeshStandardMaterial({ color: 0xdfe7ef, roughness: 0.95 });
  const glass = new MeshStandardMaterial({ color: 0x5c6e78, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.42, depthWrite: false });
  const lens = new MeshStandardMaterial({ color: 0xc8cfd2, roughness: 0.15, emissive: new Color(0xfff0d0), emissiveIntensity: 0 }), tail = new MeshStandardMaterial({ color: 0x5a1210, roughness: 0.3, emissive: new Color(0xff2a18), emissiveIntensity: 0 });
  const add = (g: BufferGeometry, m: Material, to: Object3D = object) => { const mesh = new Mesh(g, m); mesh.castShadow = m !== glass; mesh.receiveShadow = true; to.add(mesh); return mesh; };
  const bar = (points: Vector3[], r: number, m: Material, to: Object3D = object) => add(new TubeGeometry(new CatmullRomCurve3(points), points.length * 5, r, 8), m, to);

  // Tub, running boards and cowl.
  add(slab([[-1.12, 0.36], [0.62, 0.36], [0.72, 0.52], [-1.18, 0.52]], 0.5, 0.03), dark);
  for (const s of [-1, 1]) add(slab([[-0.95, 0.26], [0.42, 0.26], [0.62, 0.38], [0.62, 0.41], [0.38, 0.29], [-0.95, 0.29]], 0.18, 0.008).translate(s * 0.35, 0, 0), dark);
  add(taper(slab([[0.3, 0.34], [1.12, 0.3], [1.36, 0.4], [1.33, 0.55], [1.12, 0.71], [0.72, 0.83], [0.4, 0.87], [0.26, 0.74]], 0.76, 0.1), 0.45, 1.38, 0.62), body);
  // A pale flash down each side, and the louvres behind it.
  for (const s of [-1, 1]) {
    add(slab([[0.36, 0.56], [1.0, 0.5], [1.02, 0.545], [0.36, 0.64]], 0.012, 0.004).rotateY(s * -0.12).translate(s * 0.44, 0, 0.03), trim);
    for (let i = 0; i < 4; i++) add(new BoxGeometry(0.012, 0.014, 0.17), dark).position.set(s * 0.388, 0.7 - i * 0.032, 0.5);
  }
  add(new BoxGeometry(0.4, 0.05, 0.05), metal).position.set(0, 0.42, 1.36);
  // Seat, with a rack and a grab rail behind it.
  add(slab([[-1.14, 0.53], [0.2, 0.53], [0.27, 0.68], [0.05, 0.665], [-0.5, 0.65], [-0.62, 0.7], [-1.06, 0.72], [-1.18, 0.64]], 0.36, 0.05), seat);
  bar([v(0.19, 0.62, -1.05), v(0.2, 0.86, -1.2), v(0, 0.88, -1.23), v(-0.2, 0.86, -1.2), v(-0.19, 0.62, -1.05)], 0.013, metal);
  add(new BoxGeometry(0.34, 0.05, 0.02), tail).position.set(0, 0.6, -1.21);
  bar([v(0.05, 0.4, -1.2), v(0, 0.36, -1.34), v(-0.05, 0.4, -1.2)], 0.012, metal);

  // Track: a flattened loop with lugs that roll round it.
  const loop = new Group(); object.add(loop);
  const track = [[-1.02, 0.2], [0.35, 0.2]] as const, r = 0.17, straight = track[1][0] - track[0][0], round = 2 * straight + 2 * Math.PI * r, LUGS = 34;
  add(slab(Array.from({ length: 28 }, (_, i): [number, number] => { const a = (i / 28) * Math.PI * 2, right = Math.cos(a) >= 0; return [(right ? track[1][0] : track[0][0]) + Math.cos(a) * (r - 0.02), 0.2 + Math.sin(a) * (r - 0.02)]; }), 0.36, 0.01), rubber);
  const lugs = Array.from({ length: LUGS }, () => add(new BoxGeometry(0.37, 0.03, 0.035), rubber, loop));
  let rolled = 0;
  const roll = (metres: number) => {
    rolled = (((rolled + metres) % round) + round) % round;
    lugs.forEach((l, i) => {
      let d = (rolled + (i / LUGS) * round) % round;
      if (d < straight) { l.position.set(0, 0.2 - r, track[1][0] - d); l.rotation.x = 0; return; }
      d -= straight;
      if (d < Math.PI * r) { const a = d / r; l.position.set(0, 0.2 - Math.cos(a) * r, track[0][0] - Math.sin(a) * r); l.rotation.x = a; return; }
      d -= Math.PI * r;
      if (d < straight) { l.position.set(0, 0.2 + r, track[0][0] + d); l.rotation.x = 0; return; }
      const a = (d - straight) / r; l.position.set(0, 0.2 + Math.cos(a) * r, track[1][0] + Math.sin(a) * r); l.rotation.x = a;
    });
  };
  roll(0);
  for (const z of [-0.8, -0.35, 0.1]) for (const s of [-1, 1]) add(new CylinderGeometry(0.075, 0.075, 0.03, 14).rotateZ(Math.PI / 2), metal).position.set(s * 0.196, 0.13, z);

  // Skis on sprung legs. They turn with the bars.
  const skis = [-1, 1].map((s) => {
    const ski = new Group(); ski.position.set(s * 0.44, 0, 0.92); object.add(ski);
    add(slab([[-0.42, 0.012], [0.36, 0.012], [0.52, 0.06], [0.62, 0.17], [0.6, 0.18], [0.49, 0.085], [0.35, 0.038], [-0.42, 0.034]], 0.13, 0.006), trim, ski);
    bar([v(0, 0.04, -0.1), v(0, 0.17, 0.02), v(0, 0.04, 0.2)], 0.012, metal, ski);
    bar([v(0, 0.14, 0.45), v(0, 0.17, 0.52), v(0, 0.16, 0.6)], 0.01, metal, ski);
    bar([v(s * 0.44, 0.16, 0.94), v(s * 0.36, 0.34, 0.9), v(s * 0.22, 0.42, 0.86)], 0.02, metal);
    bar([v(s * 0.42, 0.2, 0.9), v(s * 0.2, 0.36, 0.66)], 0.014, metal);
    return ski;
  });

  // Bars on a raked column, with the lamp sunk in the cowl below the screen.
  const bars = new Group(); bars.position.set(0, 0.8, 0.44); bars.rotation.x = -0.45; object.add(bars);
  bar([v(0, -0.06, 0), v(0, 0.12, 0)], 0.018, metal, bars);
  bar([v(0.35, 0.225, -0.05), v(0.2, 0.2, 0), v(0.08, 0.13, 0.01), v(-0.08, 0.13, 0.01), v(-0.2, 0.2, 0), v(-0.35, 0.225, -0.05)], 0.0125, dark, bars);
  for (const s of [-1, 1]) add(new CylinderGeometry(0.019, 0.019, 0.12, 10).rotateZ(Math.PI / 2), rubber, bars).position.set(s * 0.33, 0.222, -0.045);
  const screen = add(slab([[0.56, 0.84], [0.76, 0.8], [0.6, 1.1], [0.54, 1.12]], 0.46, 0.01), glass);
  taper(screen.geometry as BufferGeometry, 0.5, 0.8, 0.9);
  add(new CylinderGeometry(0.1, 0.085, 0.07, 20).rotateX(Math.PI / 2), dark).position.set(0, 0.7, 1.1);
  add(new CylinderGeometry(0.088, 0.088, 0.012, 20).rotateX(Math.PI / 2), lens).position.set(0, 0.7, 1.142);
  const ring = add(new TorusGeometry(0.09, 0.009, 6, 24), metal); ring.position.set(0, 0.7, 1.146);
  bar([v(-0.3, 0.36, 0.7), v(-0.4, 0.31, 0.85), v(-0.4, 0.28, 1.02)], 0.024, metal);
  const cord = new Group(); cord.position.copy(RIDE.cord); object.add(cord);
  add(new CylinderGeometry(0.012, 0.012, 0.09, 8).rotateX(Math.PI / 2), rubber, cord).position.x = -0.1;

  // A winter's worth of snow, in soft heaps where it would lie.
  const snow = new Group(); object.add(snow);
  add(taper(slab([[0.4, 0.86], [0.72, 0.82], [1.12, 0.7], [1.3, 0.58], [1.22, 0.72], [0.86, 0.9], [0.5, 0.96]], 0.6, 0.07), 0.45, 1.38, 0.6), white, snow);
  add(slab([[-1.16, 0.7], [-0.6, 0.68], [0.02, 0.66], [0.14, 0.7], [0, 0.76], [-0.55, 0.77], [-1.04, 0.83]], 0.32, 0.06), white, snow);
  for (const s of [-1, 1]) add(slab([[-0.92, 0.28], [0.4, 0.29], [0.36, 0.34], [-0.8, 0.36]], 0.17, 0.02).translate(s * 0.35, 0, 0), white, snow);
  return {
    object, snow, cord, roll,
    steer: (turn) => { bars.rotation.y = turn; skis.forEach((s) => (s.rotation.y = turn * 0.8)); },
    lamp: (glow) => { lens.emissiveIntensity = glow * 6; tail.emissiveIntensity = glow * 2.2; },
  };
}
