import { Color, Vector3, type BufferGeometry } from 'three';
import type { Rng } from '../../core/random';
import { MeshBuilder } from './MeshBuilder';

const CUT = new Color(0xc79a62);
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** A flat disc closing the end of a tube, facing `out`. */
function cap(m: MeshBuilder, at: Vector3, out: Vector3, radius: number, sides: number): void {
  const middle = at.clone().addScaledVector(out, 0.001);
  const a = Math.abs(out.y) > 0.9 ? v(1, 0, 0) : v(0, 1, 0);
  a.cross(out).normalize();
  const b = new Vector3().crossVectors(out, a);
  const spot = (i: number, r: number) => {
    const t = (i / sides) * Math.PI * 2;
    return middle.clone().addScaledVector(a, Math.cos(t) * r).addScaledVector(b, Math.sin(t) * r);
  };
  // Growth rings: darker heartwood in the middle, then pale and dark by turns.
  let inner = 0;
  for (const [share, shade] of [[0.3, 0.72], [0.38, 0.95], [0.62, 0.84], [0.7, 1.02], [0.93, 0.92], [1, 0.62]]) {
    const c = CUT.clone().multiplyScalar(shade), r = radius * share;
    for (let i = 0; i < sides; i++) {
      m.tri([spot(i, inner), spot(i, r), spot(i + 1, r)], [c, c, c], [out, out, out]);
      if (inner > 0) m.tri([spot(i, inner), spot(i + 1, r), spot(i + 1, inner)], [c, c, c], [out, out, out]);
    }
    inner = r;
  }
}

/** A trimmed length of trunk along X, centred on its own axis. */
export function buildTimber(rng: Rng, half: number, radius: number, bark: number, stubs: number): BufferGeometry {
  const m = new MeshBuilder();
  const color = new Color(bark);
  const thin = radius * 0.86;
  m.tube(v(-half, 0, 0), v(half, 0, 0), radius, thin, 10, color);
  cap(m, v(-half, 0, 0), v(-1, 0, 0), radius * 0.97, 10);
  cap(m, v(half, 0, 0), v(1, 0, 0), thin * 0.97, 10);
  for (let i = 0; i < stubs; i++) {
    const x = half * (-0.7 + (1.5 * (i + rng() * 0.6)) / stubs), a = i * 2.4 + rng();
    const out = v(0.25, Math.cos(a), Math.sin(a));
    m.tube(v(x, 0, 0), v(x, 0, 0).addScaledVector(out, radius + 0.03 + rng() * 0.04), radius * 0.16, radius * 0.12, 5, color);
  }
  return m.build();
}

/** One round, standing on its cut face. */
export function buildRound(rng: Rng): BufferGeometry {
  const m = new MeshBuilder();
  const lean = (rng() - 0.5) * 0.02;
  m.tube(v(0, 0, 0), v(lean, 0.36, 0), 0.19, 0.182, 12, new Color(0x4a3b30));
  cap(m, v(lean, 0.36, 0), v(0, 1, 0), 0.182, 12);
  cap(m, v(0, 0, 0), v(0, -1, 0), 0.19, 12);
  return m.build();
}

/** What is left standing. One metre tall and 0.2 m thick, stretched to suit each tree. */
export function buildStump(rng: Rng, bark: number): BufferGeometry {
  const m = new MeshBuilder();
  const color = new Color(bark);
  m.tube(v(0, -0.6, 0), v(0, 0.93, 0), 0.215, 0.2, 9, color);
  // The cut is never level: a sloping face with a splintered hinge.
  m.tube(v(0, 0.93, 0), v(0.05, 1, 0.02), 0.2, 0.1, 9, CUT);
  m.tube(v(0.05, 1, 0.02), v(0.05, 1.004, 0.02), 0.1, 0, 9, CUT);
  for (let i = 0; i < 4; i++) m.tube(v(0.1, 0.95, -0.1 + i * 0.06), v(0.12, 1.04 + rng() * 0.09, -0.1 + i * 0.06), 0.018, 0, 3, CUT);
  return m.build();
}

/** A loose armful of split sticks. */
export function buildKindling(rng: Rng): BufferGeometry {
  const m = new MeshBuilder();
  for (let i = 0; i < 9; i++) {
    const layer = Math.floor(i / 4), z = ((i % 4) - 1.5) * 0.045 + layer * 0.02;
    const y = 0.02 + layer * 0.034, turn = (rng() - 0.5) * 0.5, l = 0.16 + rng() * 0.05;
    const color = CUT.clone().multiplyScalar(0.7 + rng() * 0.5).lerp(new Color(0x4a3b30), rng() < 0.3 ? 0.6 : 0);
    const end = v(Math.cos(turn) * l, 0, Math.sin(turn) * l);
    m.tube(v(0, y, z).sub(end), v(0, y + (rng() - 0.5) * 0.02, z).add(end), 0.017, 0.013, 4, color);
  }
  return m.build();
}

/** A dropped shotgun shell on its side. */
export function buildShells(): BufferGeometry {
  const m = new MeshBuilder(), y = 0.014;
  m.tube(v(-0.024, y, 0), v(0.032, y, 0), 0.0105, 0.0105, 8, new Color(0x9c2419));
  m.tube(v(-0.036, y, 0), v(-0.022, y, 0), 0.0118, 0.0118, 8, new Color(0xc09a4c));
  return m.build();
}

const CHAR = new Color(0x17130f), BARK = new Color(0x4d3a2b), SPLIT = new Color(0x9a7448);

/** How far gone a campfire is: the twigs it starts from, how many logs are on it, or what is left. */
export type FireWood = { twigs: number } | { logs: number; /** Logs side by side in each layer. */ across?: number } | 'low' | 'ashes';

/** Just the wood, no hearth. Everything stands or leans about the middle. */
export function buildCampfire(rng: Rng, wood: FireWood): BufferGeometry {
  const m = new MeshBuilder();
  const stick = (from: Vector3, to: Vector3, thick: number, color: Color) => m.tube(from, to, thick, thick * 0.6, 5, color);
  // Burnt ends and flakes lying about.
  for (let i = 0; i < 9; i++) {
    const a = rng() * 6.28, r = 0.16 + rng() * 0.32, turn = rng() * 6.28, l = 0.03 + rng() * 0.06, s = 0.012 + rng() * 0.014;
    const at = v(Math.cos(a) * r, s + 0.012, Math.sin(a) * r), d = v(Math.cos(turn) * l, 0, Math.sin(turn) * l);
    stick(at.clone().sub(d), at.add(d), s, CHAR);
  }
  if (wood === 'ashes' || wood === 'low') {
    m.tube(v(0, 0, 0), v(0, 0.045, 0), 0.3, 0.06, 12, new Color(wood === 'low' ? 0x2a2624 : 0x4a4846));
    // The last sticks have fallen flat.
    for (let i = 0; i < (wood === 'low' ? 6 : 4); i++) {
      const a = i * 1.1 + rng() * 0.5, r = 0.15 + rng() * 0.1, lean = wood === 'low' ? 0.05 : 0;
      stick(v(-Math.cos(a) * r, 0.05, -Math.sin(a) * r), v(Math.cos(a) * r, 0.06 + lean * rng(), Math.sin(a) * r), 0.021, CHAR);
    }
    return m.build();
  }
  const twigs = 'twigs' in wood ? wood.twigs : 6;
  for (let i = 0; i < twigs; i++) {
    const a = (i / twigs) * Math.PI * 2 + rng() * 0.35, out = 0.2 + rng() * 0.09;
    const top = v(-Math.cos(a) * 0.05, 0.32 + rng() * 0.16, -Math.sin(a) * 0.05);
    stick(v(Math.cos(a) * out, 0, Math.sin(a) * out), top, 0.017 + rng() * 0.009, i % 3 === 0 ? SPLIT : i % 3 === 1 ? BARK : CHAR);
  }
  if ('logs' in wood) {
    // Two along, two across, and so on up. The lowest are black; the last one on is still fresh.
    const across = wood.across ?? 2, long = 0.33 + (across - 2) * 0.105;
    for (let i = 0; i < wood.logs; i++) {
      const layer = Math.floor(i / across), top = i === wood.logs - 1 && i % across === 0;
      const turn = 0.4 + layer * Math.PI / 2 + (rng() - 0.5) * 0.3, thick = 0.082 + rng() * 0.016, half = long - layer * 0.025 + rng() * 0.04;
      const aside = top ? 0 : ((i % across) / (across - 1) - 0.5) * (0.27 + (across - 2) * 0.2) * (1 - layer * 0.04);
      const d = v(Math.cos(turn), 0, Math.sin(turn)), at = v(-d.z * aside, 0.085 + layer * 0.155, d.x * aside);
      const from = at.clone().addScaledVector(d, -half), to = at.clone().addScaledVector(d, half);
      const fresh = i > 0 && i >= wood.logs - across;
      m.tube(from, to, thick, thick * 0.94, 9, fresh ? BARK : CHAR);
      for (const [end, way, r] of [[from, -1, thick], [to, 1, thick * 0.94]] as const) {
        if (fresh) cap(m, end, d.clone().multiplyScalar(way), r, 9);
        else m.tube(end, end.clone().addScaledVector(d, way * 0.015), r, 0, 9, CHAR);
      }
    }
  }
  return m.build();
}

/** What a burnt tree leaves standing: a black spike one metre tall at scale 1, stretched to fit. */
export function buildCharred(rng: Rng): BufferGeometry {
  const m = new MeshBuilder();
  const lean = v((rng() - 0.5) * 0.1, 1, (rng() - 0.5) * 0.1), mid = lean.clone().multiplyScalar(0.7);
  m.tube(v(0, -0.06, 0), mid, 0.15, 0.1, 8, CHAR);
  m.tube(mid, lean, 0.1, 0.012, 6, CHAR);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + rng(), from = lean.clone().multiplyScalar(0.3 + 0.09 * i), l = 0.16 + rng() * 0.3;
    m.tube(from, from.clone().add(v(Math.cos(a) * l, 0.03 + rng() * 0.05, Math.sin(a) * l)), 0.024, 0.006, 4, CHAR);
  }
  return m.build();
}

/** Black lumps and flakes lying in a patch of ash. */
export function buildCharcoal(rng: Rng): BufferGeometry {
  const m = new MeshBuilder(), ash = new Color(0x3a3836);
  m.tube(v(0, -0.02, 0), v(0, 0.02, 0), 0.3, 0.2, 11, ash);
  m.tube(v(0, 0.02, 0), v(0, 0.025, 0), 0.2, 0, 11, ash);
  for (let i = 0; i < 13; i++) {
    const a = rng() * 6.28, r = rng() * 0.36, turn = rng() * 6.28, l = 0.03 + rng() * 0.07, s = 0.018 + rng() * 0.026;
    const at = v(Math.cos(a) * r, s * 0.8 + 0.01, Math.sin(a) * r), d = v(Math.cos(turn) * l, (rng() - 0.5) * 0.03, Math.sin(turn) * l);
    const from = at.clone().sub(d), to = at.clone().add(d), out = d.clone().normalize();
    m.tube(from, to, s, s * 0.8, 5, CHAR);
    cap(m, from, out.clone().negate(), s, 5);
    cap(m, to, out, s * 0.8, 5);
  }
  return m.build();
}
