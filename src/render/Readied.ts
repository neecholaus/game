import type { Camera, InstancedMesh, Material, Mesh, Object3D, Scene, WebGLProgram, WebGLRenderer } from 'three';

type Drawn = Mesh;
interface Waiting { things: Drawn[]; programs: WebGLProgram[]; since: number }
const ready = (p: WebGLProgram): boolean => (p as unknown as { isReady(): boolean }).isReady();
const isDrawn = (o: Object3D): o is Drawn => { const m = o as Mesh & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean }; return !!(m.isMesh || m.isPoints || m.isLine || m.isSprite) && !!m.material; };
/** What a material is drawn on makes it a different program. */
const shape = (o: Drawn): string => { const i = o as unknown as InstancedMesh & { isSkinnedMesh?: boolean }; return `${i.isInstancedMesh ? (i.instanceColor ? 2 : 1) : 0}${i.isSkinnedMesh ? 1 : 0}${o.geometry?.attributes.color?.itemSize ?? 0}`; };

/** All that tells one program, and the way it is fed, from another. */
const way = (o: Drawn): string => (Array.isArray(o.material) ? o.material : [o.material]).map((m) => {
  const s = m as Material & { flatShading?: boolean; map?: unknown };
  return [m.type, m.customProgramCacheKey(), m.transparent, m.side, m.blending, m.vertexColors, m.depthWrite, m.colorWrite, s.flatShading, !!s.map, o.castShadow, shape(o), Object.keys(o.geometry?.attributes ?? {}).sort()].join('|');
}).join('#');

/**
 * Has the graphics card's programs made before they are needed. Some browsers, Safari above all, take a second or more over each
 * and stop the whole game for it. So a thing never drawn before stays out of the picture until its program has been made beside the game.
 */
export class Readied {
  /** Things that came up in play and had to wait: worth adding to what is made while the page loads. */
  readonly late: { what: string; ms: number }[] = [];
  private seen = new WeakMap<Object3D, Material | Material[]>();
  private known = new WeakMap<Material, Set<string>>();
  private waiting: Waiting[] = [];
  private kept = new WeakSet<WebGLProgram>();
  private unread: WebGLProgram[] = [];
  private count = 0;
  private frames = 0;
  private fresh: Drawn[] = [];

  constructor(private gl: WebGLRenderer) {}

  /** Nothing is being made. */
  get idle(): boolean { return !this.waiting.length && !this.unread.length && !this.trying.length && !this.onTrial; }

  /** Call before each drawing, with what it is drawn on already chosen. */
  check(scene: Scene, camera: Camera): void {
    this.release();
    this.rehearse(scene, camera);
    this.fresh.length = 0;
    // Hidden things are looked at now and then too, so that most are ready before they are ever shown.
    if (this.frames++ % 20 === 0) scene.traverse(this.look); else scene.traverseVisible(this.look);
    // The very first picture has nothing to hide behind.
    if (this.fresh.length) this.make(this.fresh.slice(), scene, camera, this.frames > 1);
    this.keep();
  }

  /** Make the programs for things that are not in the world yet, and never need be. */
  prepare(things: Object3D[], scene: Scene, camera: Camera): void {
    const list: Drawn[] = [];
    for (const t of things) t.traverse((o) => { if (isDrawn(o)) list.push(o); });
    this.make(list, scene, camera, true, false);
    // One of each way of being drawn is enough.
    const had = new Set<string>();
    for (const t of things) { let fresh = false; t.traverse((o) => { if (!isDrawn(o)) return; const k = way(o); if (!had.has(k)) { had.add(k); fresh = true; } }); if (fresh) this.trying.push(t); }
  }

  private trying: Object3D[] = [];
  private onTrial: Object3D | null = null;
  /** The very first drawing of a thing takes the card a moment too, so each is drawn once, too small to see, one a frame. */
  private rehearse(scene: Scene, camera: Camera): void {
    if (this.onTrial) { this.onTrial.removeFromParent(); this.onTrial = null; }
    if (!this.trying.length || this.waiting.length) return;
    const it = (this.onTrial = this.trying.pop()!);
    it.traverse((o) => { o.frustumCulled = false; o.visible = true; });
    camera.getWorldDirection(it.position).multiplyScalar(3).add(camera.position);
    it.scale.setScalar(1e-5);
    scene.add(it);
  }

  private look = (o: Object3D): void => {
    if (!isDrawn(o) || this.seen.get(o) === o.material) return;
    this.seen.set(o, o.material);
    const on = shape(o), all = Array.isArray(o.material) ? o.material : [o.material];
    if (all.every((m) => this.known.get(m)?.has(on))) return;
    this.fresh.push(o);
  };

  private make(things: Drawn[], scene: Scene, camera: Camera, hides: boolean, tells = true): void {
    const { programs } = this.gl.info, before = new Set(programs);
    for (const o of things) for (const m of Array.isArray(o.material) ? o.material : [o.material]) { const on = this.known.get(m); if (on) on.add(shape(o)); else this.known.set(m, new Set([shape(o)])); }
    // It only ever walks through what it is given.
    const some = { traverse: (f: (o: Object3D) => void) => things.forEach(f), traverseVisible: () => {} } as unknown as Object3D;
    this.gl.compile(some, camera, scene);
    const made = (programs ?? []).filter((p) => !before.has(p));
    // One already on its way for something else may be the very one these need.
    const needs = [...made, ...this.waiting.flatMap((w) => w.programs)].filter((p) => !ready(p));
    if (!hides || !needs.length) return;
    for (const o of things) o.layers.mask = 0;
    this.waiting.push({ things, programs: needs, since: performance.now() });
    if (tells && this.late.length < 200) this.late.push({ what: [...new Set(things.map((o) => { const p = []; for (let q: Object3D | null = o; q && p.length < 4; q = q.parent) p.push(q.name || q.type); return `${p.join(' < ')} ${(Array.isArray(o.material) ? o.material[0] : o.material).type} ${shape(o)}`; }))].join('; ').slice(0, 300), ms: Math.round(performance.now()) });
  }

  private release(): void {
    if (!this.waiting.length) return;
    this.waiting = this.waiting.filter((w) => {
      w.programs = w.programs.filter((p) => !ready(p));
      // Whatever goes wrong, nothing is missing for good.
      if (w.programs.length && performance.now() - w.since < 6000) return true;
      for (const o of w.things) o.layers.mask = 1;
      return false;
    });
  }

  /** A program is thrown away with the last thing to use it, and made again for the next. Hold on to every one: there are only a few dozen. */
  private keep(): void {
    // Looking a program over for the first time is slow as well: one a frame, as they come ready.
    const next = this.unread.findIndex(ready);
    if (next >= 0) this.unread.splice(next, 1)[0].getUniforms();
    const programs = this.gl.info.programs ?? [];
    if (programs.length === this.count) return;
    this.count = programs.length;
    for (const p of programs) if (!this.kept.has(p)) { this.kept.add(p); p.usedTimes++; this.unread.push(p); }
  }
}
