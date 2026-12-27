import { Group, type Object3D, Vector3 } from 'three';
import { CONFIG } from '../config';
import { smoothstep } from '../core/math';
import { lookOf, nameOf, type FindId } from '../items/Pickups';
import type { GearId } from '../gear/types';
import type { FoleySound } from '../audio/Foley';

type Spin = [number, number, number];
interface Lot { key: string; what: FindId; count: number; /** Metres across and along the load bed, and its turn. */ at: Vector3; turn: Spin; model: Group; sound: FoleySound }
const HALF = Math.PI / 2;
/** Every weapon there is, so that a new one cannot be left without a name. */
const GUNS: Record<GearId, string> = { shotgun: 'shotgun', rifle: 'rifle', pistol: 'pistol', machinegun: 'machine gun', bow: 'bow', axe: 'axe' };

/** What there may be, in the order he takes it. The pack comes first, so there is always room for the rest. */
const PACKED: [key: string, what: FindId, count: (armed: boolean) => number, x: number, y: number, z: number, turn: Spin, sound: FoleySound][] = [
  ['pack', 'backpack', () => 1, -0.47, 0.02, -1.42, [-1.35, 0.25, 0], 'cloth'],
  ['kit', 'kit', () => 1, 0.52, 0, -1.36, [0, 0.2, 0], 'clunk'],
  ['bandage', 'bandage', () => 2, 0.52, 0, -1.6, [0, 0.9, 0], 'cloth'],
  ['shotgun', 'shotgun', () => 1, 0, 0.035, -2.06, [0, HALF, HALF], 'pump'],
  ['shells', 'shells', (a) => amount('shells', a), 0.5, 0, -1.86, [0, 0.3, 0], 'shell'],
  ['pistol', 'pistol', () => 1, 0.2, 0.024, -1.82, [0, 2.1, HALF], 'slide'],
  ['bullets', 'bullets', (a) => amount('bullets', a), 0.34, 0, -1.72, [0, -0.4, 0], 'magazineIn'],
  ['rifle', 'rifle', () => 1, 0.02, 0.036, -1.93, [0, HALF + 0.05, HALF], 'bolt'],
  ['cartridges', 'cartridges', (a) => amount('cartridges', a), 0.3, 0, -1.5, [0, 0.5, 0], 'shell'],
  ['machinegun', 'machinegun', () => 1, -0.02, 0.06, -1.24, [0, HALF - 0.04, HALF], 'bolt'],
  ['belt', 'belt', (a) => amount('belt', a), -0.52, 0, -1.8, [0, 0.15, 0], 'clunk'],
  ['bow', 'bow', () => 1, 0.0, 0.03, -2.18, [0, 0, HALF], 'clunk'],
  ['arrows', 'arrow', (a) => amount('arrow', a), -0.3, 0.05, -2.12, [0, HALF + 0.06, 0], 'cloth'],
  ['axe', 'axe', () => 1, -0.24, 0.03, -1.74, [HALF, 0, 0.35], 'clunk'],
  ['flares', 'flare', (a) => (a ? CONFIG.flare.atStart : CONFIG.car.packs.flares), -0.02, 0.01, -1.6, [0, 0.2, 0], 'cloth'],
  ['molotovs', 'molotov', (a) => (a ? CONFIG.molotov.whenArmed : CONFIG.molotov.atStart), 0.1, 0, -1.42, [0, 0, 0], 'clunk'],
  ['tins', 'tin', () => 2, -0.12, 0, -1.44, [0, 0, 0], 'clunk'],
];
const amount = (id: 'shells' | 'bullets' | 'cartridges' | 'belt' | 'arrow', armed: boolean): number => (armed ? CONFIG.startAmmo : CONFIG.car.packs)[id];

const FEW = ['kit', 'bandage', 'flares', 'tins'];

/** A box or a car boot with things lying in it where they can be seen. */
export class Trunk {
  open = false;
  private lots: Lot[] = [];
  /** On its way from the back of the car to him. */
  private flying: { model: Object3D; from: Vector3; t: number; to: () => Vector3 }[] = [];
  private spot = new Vector3();
  private way = new Vector3();
  constructor(private bed: Group) {}

  get list(): readonly Lot[] { return this.lots; }
  /** `all` is every weapon there is and rounds for them; `few` only what anyone might have in the back of a car. */
  fill(armed: boolean, which: 'all' | 'few'): void {
    this.clear();
    for (const [key, what, count, x, y, z, turn, sound] of PACKED) {
      if (which === 'few' && !FEW.includes(key)) continue;
      const n = count(armed), model = new Group(), show = what === 'flare' ? Math.min(6, n) : what === 'molotov' || what === 'tin' || what === 'bandage' ? Math.min(3, n) : what === 'arrow' ? Math.min(7, n) : 1;
      if (n <= 0) continue;
      for (let i = 0; i < show; i++) { const one = lookOf(what); one.position.set(what === 'flare' ? (i % 3) * 0.034 : what === 'arrow' ? (i - 3) * 0.022 : i * 0.105, what === 'flare' ? Math.floor(i / 3) * 0.028 : 0, i && what !== 'flare' ? ((i * 3) % 4) * 0.02 : 0); model.add(one); }
      model.position.set(x, y, z);
      model.rotation.set(...turn, 'YXZ');
      this.bed.add(model);
      this.lots.push({ key, what, count: n, at: new Vector3(x, y, z), turn, model, sound });
    }
  }
  clear(): void { for (const l of this.lots) l.model.removeFromParent(); for (const f of this.flying) f.model.removeFromParent(); this.lots = []; this.flying = []; }

  /** Whatever his eye falls on: the one nearest the middle of the view. */
  facing(eye: Vector3, dir: Vector3): Lot | null {
    let best: Lot | null = null, most = 0.86;
    for (const l of this.lots) { const k = this.way.copy(l.model.getWorldPosition(this.spot)).sub(eye).normalize().dot(dir); if (k > most) { most = k; best = l; } }
    return best;
  }
  lift(lot: Lot | null): void { for (const l of this.lots) l.model.position.y += ((l === lot ? l.at.y + 0.035 : l.at.y) - l.model.position.y) * 0.25; }
  /** It is his. The model goes to him, whatever it was in the end. */
  take(lot: Lot, to: () => Vector3): void {
    this.lots = this.lots.filter((l) => l !== lot);
    this.flying.push({ model: lot.model, from: lot.model.position.clone(), t: 0, to });
  }
  update(dt: number): void {
    for (const f of this.flying) {
      f.t += dt / 0.32;
      const k = smoothstep(0, 1, Math.min(1, f.t)), to = this.bed.worldToLocal(this.spot.copy(f.to()));
      f.model.position.lerpVectors(f.from, to, k).y += Math.sin(Math.PI * k) * 0.12;
      f.model.scale.setScalar(1 - 0.55 * k);
      if (f.t >= 1) f.model.removeFromParent();
    }
    this.flying = this.flying.filter((f) => f.t < 1);
  }
  static nameOf(lot: Lot): string { return lot.what in GUNS ? GUNS[lot.what as GearId] : `${lot.count > 1 ? `${lot.count} ` : ''}${nameOf(lot.what, lot.count)}`; }

  save() { return { open: this.open, left: this.lots.map((l) => l.key), packed: PACKED.map(([key]) => key) }; }
  load(s: Omit<ReturnType<Trunk['save']>, 'packed'> & { packed?: string[] }): void {
    // Something added to the game since that save was made is still in there.
    const had = (key: string) => s.packed ? s.packed.includes(key) : key !== 'bow' && key !== 'arrows';
    for (const l of [...this.lots]) if (had(l.key) && !s.left.includes(l.key)) { l.model.removeFromParent(); this.lots = this.lots.filter((o) => o !== l); }
    this.open = s.open === true;
  }
}
