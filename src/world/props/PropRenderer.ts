import { topAt } from './shape';
import { DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, type BufferGeometry } from 'three';
import { CONFIG } from '../../config';
import { cellSeed, createRng } from '../../core/random';
import { CLOUD_LIGHT_GLSL, NOISE_GLSL } from '../../render/glsl';
import { PAINT_FINISH, PAINT_WORLD_GLSL } from '../../render/paint';
import { shared } from '../../render/uniforms';
import { matrixOf, type PropInstance } from '../scatter';
import { PROPS, type PropDef, type PropKind } from './catalog';

/** How much of a thing is drawn: all of it, a lighter copy with the same outline, or a cheap one that casts no shadow. */
type Tier = 'near' | 'mid' | 'far';
interface Batch { mesh: InstancedMesh | null; geometry: BufferGeometry; kind: PropKind; tier: Tier; material: MeshStandardMaterial; reach: Reach }
/** Metres at which it begins to show, is all there, begins to go, and is gone. What goes in one tier comes in the next, dot for dot. */
type Reach = [number, number, number, number];
/** He may go this far before the batches are filled again, so they hold a little more than is seen. */
export const STRAY = 3;
interface Source { props: PropInstance[]; cx: number; cz: number; version: number }
/** Everything of each model on one small square of ground. */
interface Block { x: number; z: number; lists: [Copies, Lot][] }
/** Where each one stands, and how free of snow it is. */
interface Lot { matrices: Float32Array; thaw: Float32Array }
/** The batches one model may be drawn in. */
type Copies = Batch[];
/** One free-moving model. Raise `wither` from 0 to 1 to make it break up and vanish. */
export interface Mover { mesh: InstancedMesh; wither: { value: number }; /** Raise from 0 to 1 to blacken it. */ char: { value: number }; /** 1 for one that stood on open grass, with no snow on it. */ thaw: { value: number } }

/** Detail is chosen for squares of ground this many metres across. */
const BLOCK = 16, CHUNK = CONFIG.world.chunkSize, ACROSS = CHUNK / BLOCK;

/** One instanced batch per model, refilled whenever the set of chunks in view changes. */
export class PropRenderer {
  readonly group = new Group();
  private batches = new Map<string, Batch>();
  /** Each chunk's instance matrices by model, so refilling a batch is only copying. */
  private packed = new WeakMap<Source, { version: number; blocks: Block[] }>();

  constructor(seed: number) {
    (Object.keys(PROPS) as PropKind[]).forEach((kind, k) => {
      const def = PROPS[kind];
      const looks = new Map<Tier, MeshStandardMaterial>();
      for (let v = 0; v < def.variants; v++) {
        for (const tier of ['near', 'mid', 'far'] as const) {
          if (tier === 'mid' && !def.lighter) continue;
          const rng = createRng(cellSeed(seed, k, v, 77)), geometry = tier === 'mid' ? def.lighter!(rng) : def.build(rng, tier === 'far');
          const reach = this.reach(kind, tier);
          let material = looks.get(tier);
          if (!material) looks.set(tier, (material = createPropMaterial(def, undefined, undefined, undefined, reach)));
          this.batches.set(`${kind}:${v}:${tier}`, { mesh: null, geometry, kind, tier, material, reach });
        }
      }
    });
  }

  /** From where to where a tier of this kind is seen. */
  private reach(kind: PropKind, tier: Tier): Reach {
    const def = PROPS[kind], c = CONFIG.detail, over = (d: number): [number, number] => [d * (1 - c.blends), d * (1 + c.blends)], always: [number, number] = [-2, -1], never: [number, number] = [1e6, 2e6];
    if (def.layer === 'cover') return tier === 'near' ? [...always, ...over(c.coverTo)] : [...over(c.coverTo), c.coverEnds * (1 - c.blends), c.coverEnds];
    const full = over(def.lighter ? def.fullTo ?? c.fullTo : c.lighterTo), last = over(c.lighterTo);
    return tier === 'near' ? [...always, ...full] : tier === 'mid' ? [...full, ...last] : [...last, ...never];
  }

  /** Refill every batch for someone at `x`, `z`. Everything counts as `closer` times nearer, for a narrower view: from the least to the most it will be before the next time. */
  rebuild(chunks: Source[], x: number, z: number, closer: [number, number] = [1, 1]): void {
    const parts = new Map<Batch, Lot[]>(), half = BLOCK * Math.SQRT1_2;
    for (const chunk of chunks) {
      for (const block of this.pack(chunk)) {
        const d = Math.hypot(block.x - x, block.z - z);
        for (const [copies, set] of block.lists) for (const batch of copies) {
          const from = batch.reach[0] * closer[0] - STRAY, to = batch.reach[3] * closer[1] + STRAY;
          if (d + half < from || d - half > to) continue;
          const lot = d - half >= from && d + half <= to ? set : within(set, x, z, from, to);
          if (!lot) continue;
          const list = parts.get(batch);
          if (list) list.push(lot); else parts.set(batch, [lot]);
        }
      }
    }
    for (const batch of this.batches.values()) this.fill(batch, parts.get(batch) ?? []);
  }

  /** Height of a standing prop's own surface at a place in the world, or -Infinity beside it. */
  topOf(p: PropInstance, x: number, z: number): number {
    const batch = this.batches.get(`${p.kind}:${p.variant}:near`);
    if (!batch) return -Infinity;
    const cos = Math.cos(p.rotation), sin = Math.sin(p.rotation), dx = x - p.x, dz = z - p.z, [sx, sy, sz] = p.stretch ?? [1, 1, 1];
    return p.y + topAt(batch.geometry, (dx * cos - dz * sin) / (p.scale * sx), (dx * sin + dz * cos) / (p.scale * sz)) * p.scale * sy;
  }

  mover(kind: PropKind, variant: number, cut: number): Mover {
    const wither = { value: 0 }, char = { value: 0 }, thaw = { value: 0 };
    let geometry = this.batches.get(`${kind}:${variant}:near`)!.geometry;
    if (cut > 0) {
      // Squash everything below the cut onto it, and make that the origin.
      geometry = geometry.clone();
      const p = geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setY(i, Math.max(0, p.getY(i) - cut));
    }
    const material = createPropMaterial(PROPS[kind], wither, char, thaw);
    const mesh = new InstancedMesh(geometry, material, 1);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.addEventListener('dispose', () => { material.dispose(); if (cut > 0) geometry.dispose(); });
    return { mesh, wither, char, thaw };
  }

  /** One of every kind, as it stands and as it comes loose, for the graphics card to get ready for. */
  samples(): InstancedMesh[] {
    return (Object.keys(PROPS) as PropKind[]).flatMap((kind) => [new InstancedMesh(this.batches.get(`${kind}:0:near`)!.geometry, this.batches.get(`${kind}:0:near`)!.material, 1), this.mover(kind, 0, 0).mesh]);
  }

  private pack(chunk: Source): Block[] {
    const known = this.packed.get(chunk);
    if (known?.version === chunk.version) return known.blocks;
    const x0 = chunk.cx * CHUNK, z0 = chunk.cz * CHUNK, squares = new Map<number, Map<string, PropInstance[]>>();
    for (const p of chunk.props) {
      const key = `${p.kind}:${p.variant}`, square = Math.floor((p.x - x0) / BLOCK) + ACROSS * Math.floor((p.z - z0) / BLOCK);
      let groups = squares.get(square);
      if (!groups) squares.set(square, (groups = new Map()));
      const list = groups.get(key);
      if (list) list.push(p); else groups.set(key, [p]);
    }
    const m = new Matrix4();
    const blocks: Block[] = [];
    for (const [square, groups] of squares) {
      const lists: [Copies, Lot][] = [], i0 = square % ACROSS;
      blocks.push({ x: x0 + (i0 + 0.5) * BLOCK, z: z0 + ((square - i0) / ACROSS + 0.5) * BLOCK, lists });
      for (const [key, group] of groups) {
      const out = new Float32Array(group.length * 16), thaw = new Float32Array(group.length);
      group.forEach((p, i) => {
        matrixOf(p, m).toArray(out, i * 16);
        thaw[i] = p.bare ?? 0;
      });
      lists.push([(['near', 'mid', 'far'] as const).flatMap((t) => this.batches.get(`${key}:${t}`) ?? []), { matrices: out, thaw }]);
      }
    }
    this.packed.set(chunk, { version: chunk.version, blocks });
    return blocks;
  }

  private fill(batch: Batch, parts: Lot[]): void {
    const count = parts.reduce((n, p) => n + p.thaw.length, 0);
    if (count === 0) { if (batch.mesh) batch.mesh.visible = false; return; }
    if (!batch.mesh || batch.mesh.instanceMatrix.count < count) {
      if (batch.mesh) { this.group.remove(batch.mesh); batch.mesh.dispose(); }
      const mesh = new InstancedMesh(batch.geometry, batch.material, Math.ceil(count * 1.4) + 8);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      batch.geometry.setAttribute('thaw', new InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count), 1).setUsage(DynamicDrawUsage));
      mesh.frustumCulled = false;
      mesh.castShadow = PROPS[batch.kind].castShadow && batch.tier !== 'far';
      mesh.receiveShadow = true;
      // What is near goes first, so that nothing is spent on whatever stands behind it. The ground comes after them all, at 1.
      mesh.renderOrder = { near: 0.3, mid: 0.4, far: 0.5 }[batch.tier];
      this.group.add(mesh);
      batch.mesh = mesh;
    }
    const { instanceMatrix } = batch.mesh, thaw = batch.geometry.getAttribute('thaw') as InstancedBufferAttribute;
    let at = 0;
    for (const p of parts) { instanceMatrix.array.set(p.matrices, at * 16); thaw.array.set(p.thaw, at); at += p.thaw.length; }
    batch.mesh.count = count;
    batch.mesh.visible = true;
    instanceMatrix.clearUpdateRanges();
    instanceMatrix.addUpdateRange(0, at * 16);
    instanceMatrix.needsUpdate = true;
    thaw.clearUpdateRanges();
    thaw.addUpdateRange(0, at);
    thaw.needsUpdate = true;
  }

  dispose(): void {
    for (const b of this.batches.values()) { b.mesh?.dispose(); b.geometry.dispose(); b.material.dispose(); }
  }
}

/** Only those of them that stand between so near and so far. */
function within(lot: Lot, x: number, z: number, from: number, to: number): Lot | null {
  const { matrices: m, thaw } = lot, keep: number[] = [];
  for (let i = 0; i < thaw.length; i++) { const d = Math.hypot(m[i * 16 + 12] - x, m[i * 16 + 14] - z); if (d >= from && d <= to) keep.push(i); }
  if (keep.length === thaw.length) return lot;
  if (!keep.length) return null;
  const out = { matrices: new Float32Array(keep.length * 16), thaw: new Float32Array(keep.length) };
  keep.forEach((i, k) => { out.matrices.set(m.subarray(i * 16, i * 16 + 16), k * 16); out.thaw[k] = thaw[i]; });
  return out;
}

const SURFACE = { bark: 0, birch: 1, rock: 2, cut: 3, cloth: 4, metal: 5, leaf: 6 };

/** Matte surface that sways in the wind, collects snow, and fades where it hides the player. */
function createPropMaterial(def: PropDef, wither?: { value: number }, char = { value: 0 }, thaw = { value: 0 }, reach: Reach = [-2, -1, 1e6, 2e6]): MeshStandardMaterial {
  const surface = SURFACE[def.surface ?? 'bark'];
  const fades = def.layer === 'large' && !def.low; // ground cover is too small to hide anyone
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: DoubleSide });
  mat.customProgramCacheKey = () => `prop:${def.thin ?? false}:${surface}:${fades}:${!!wither}`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, { uSway: { value: def.sway }, uWither: wither ?? { value: 0 }, uChar: char, uThaw: thaw, uReach: { value: reach } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 frond; varying vec3 vFrond; varying vec3 vWPos; varying vec3 vLocal; varying float vUp;
        uniform float uTime, uWind, uSway; uniform vec4 uHit, uMark; uniform vec4 uReach; uniform vec3 uDetail; varying vec2 vTier; varying float vTint, vMark, vThaw; ${wither ? 'uniform float uThaw;' : 'attribute float thaw;'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFrond = frond; vLocal = position; vUp = normal.y; vThaw = ${wither ? 'uThaw' : 'thaw'};
        #ifdef USE_INSTANCING
          vec2 origin = instanceMatrix[3].xz;
          vTint = fract(sin(dot(origin, vec2(12.9898, 78.233))) * 43758.5453);
          float gust = sin(uTime * 0.9 + origin.x * 0.07 + origin.y * 0.05) * 0.6 + 0.7;
          float bend = uSway * uWind * position.y * 0.008 * gust;
          transformed.x += bend * (0.6 + sin(uTime * 2.1 + origin.x + position.y * 0.5));
          transformed.z += bend * sin(uTime * 1.7 + origin.y + position.y * 0.6);
          vMark = distance(origin, uMark.xy) < 0.02 ? uMark.z : 0.0;
          float since = uTime - uHit.z;
          if (since < 1.5 && distance(origin, uHit.xy) < 0.02) {
            transformed.xz += uHit.w * 0.014 * position.y * exp(-since * 4.5) * vec2(sin(since * 34.0), cos(since * 29.0));
          }
          vWPos = (instanceMatrix * vec4(transformed, 1.0)).xyz;
          ${wither ? 'vTier = vec2(1.0, 0.0);' : `float away = distance(origin, uDetail.xy) * uDetail.z;
          vTier = vec2(clamp((away - uReach.x) / (uReach.y - uReach.x), 0.0, 1.0), clamp((away - uReach.z) / (uReach.w - uReach.z), 0.0, 1.0));
          // Another copy of it is the one to be seen.
          if (vTier.x <= 0.0 || vTier.y >= 1.0) transformed = vec3(0.0);`}
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uPlayerView; uniform vec2 uWindow; uniform float uTime, uWither, uChar; varying vec2 vTier;
        varying float vTint, vMark, vThaw; varying vec3 vFrond; varying vec3 vWPos; varying vec3 vLocal; varying float vUp;
        ${NOISE_GLSL} ${PAINT_WORLD_GLSL}
        float gOutline, gNeedle, gLeaf; bool gFar = false;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        {
          float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (dither >= vTier.x || dither < vTier.y) discard;
          vec3 f = -vViewPosition;
          float ahead = f.z - uPlayerView.z;
          if (ahead > -0.2 && ${fades}) {
            // Taller than wide, to fit a standing figure.
            vec2 off = (f.xy / -f.z - uPlayerView.xy / -uPlayerView.z) * -uPlayerView.z;
            float d = length(off * vec2(1.0, 0.72));
            float hide = (1.0 - smoothstep(uWindow.x, uWindow.y, d)) * smoothstep(-0.2, 0.25, ahead);
            // Anything right in front of the lens goes too.
            hide = max(hide, 1.0 - smoothstep(0.48, 0.7, f.z / uPlayerView.z));
            if (hide > dither) discard;
          }
          ${wither ? 'if (tHash(floor(vLocal.xy * 60.0) + floor(vLocal.z * 60.0) * 7.0) < uWither) discard;' : ''}
          if (vFrond.y >= 0.0) {
            // Cut the blade into needle sprays that sweep towards the tip.
            float outline = vFrond.y < 0.62 ? vFrond.y / 0.62 : (1.0 - vFrond.y) / 0.38;
            gOutline = abs(vFrond.x) / max(outline, 0.001);
            // Twigs leave the stem on both sides, no two the same length, each furred with needles. Too far off to tell apart, they run together.
            float wide = abs(vFrond.x), rise = vFrond.y * 17.0 - wide * 6.5 + (vFrond.x > 0.0 ? 0.5 : 0.0), blur = fwidth(rise);
            if (gOutline > 1.1) discard;
            if (blur > 0.75) { gFar = true; gNeedle = 0.6; if (gOutline > 0.86) discard; }
            else {
              float fine = 1.0 - smoothstep(0.25, 0.75, blur), own = fract(sin(floor(rise) * 12.99 + (vFrond.x > 0.0 ? 4.1 : 0.0) + vFrond.z * 78.2) * 437.6);
              float part = fract(rise), hair = abs(fract(wide * 34.0 + part * 5.0) * 2.0 - 1.0);
              float needles = mix(0.5, hair, 1.0 - smoothstep(0.1, 0.28, blur)), body = mix(0.6, 1.0 - abs(part * 2.0 - 1.0), fine), ends = mix(0.88, 0.62 + 0.5 * own, fine);
              gNeedle = clamp(body * 0.8 + needles * 0.25, 0.0, 1.0);
              // Each thins to its own end, and there is daylight between them out there.
              if (body + 0.45 * (needles - 0.5) < 0.92 * smoothstep(0.4, 1.02, gOutline / ends)) discard;
            }
          }
          ${surface === 6 ? `if (vFrond.y < -1.5) {
            // A spray of leaves: one in each square of the card, turned and shifted by chance.
            // Larger cards, on lighter copies, are cut into more of them, so that a leaf stays about the size of a leaf.
            float cuts = 3.5 + 1.2 * floor(vFrond.z + 0.001);
            vec2 q = (vec2(vFrond.x, vFrond.y + 3.0) + 1.0) * cuts, id = floor(q);
            float h = tHash(id + floor(vFrond.z * 97.0)), a = h * 6.2832;
            vec2 e = fract(q) - 0.5 - 0.16 * vec2(cos(a * 3.0), sin(a * 5.0));
            e = mat2(cos(a), sin(a), -sin(a), cos(a)) * e;
            gLeaf = h;
            if (length(e * vec2(1.0, 1.75)) > 0.5 || length((id + 0.5) / cuts - 1.0) > 1.12) discard;
          }` : ''}
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        const vec3 SNOW = vec3(0.76, 0.82, 0.90);
        diffuseColor.rgb *= 0.86 + 0.28 * vTint;
        if (vFrond.y >= 0.0) {
          diffuseColor.rgb *= 0.55 + 0.68 * gNeedle;
          // The stem itself, bare and brown near the trunk.
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.038, 0.028), (1.0 - smoothstep(0.015, 0.05, abs(vFrond.x))) * (1.0 - smoothstep(0.35, 0.8, vFrond.y)) * 0.8);
          // Snow lies in pads along the middle of each bough and breaks up towards the needles.
          float lump = gFar ? fract(vFrond.z * 91.0 + vTint * 37.0) * 0.5 + 0.25 : tNoise(vec2(vFrond.x * 5.0, vFrond.y * 7.0) + vFrond.z * 91.0 + vTint * 37.0);
          float pad = vFrond.z * 0.95 - gOutline * 0.7 - lump * 0.75 + vFrond.y * 0.1 - vThaw * 0.9 - (1.0 - gNeedle) * 0.3;
          diffuseColor.rgb = mix(diffuseColor.rgb, SNOW * (0.86 + 0.16 * lump), smoothstep(-0.02, 0.2, pad) * (gl_FrontFacing ? 0.95 : 0.1));
        }
        ${SURFACE_GLSL[surface]}
        // Needles are their own brush strokes.
        if (vFrond.y < 0.0 && vFrond.y > -1.5) { paintStrokes(vLocal + vTint * 9.0, ${surface === 2 ? 'vec3(0.6, 0.25, 0.4)' : 'vec3(0.0, 1.0, 0.0)'}, ${surface === 2 ? '0.16' : '0.07'}); diffuseColor.rgb = paintColour(diffuseColor.rgb); }
        ${wither ? `{
          // Blackens in patches.
          float patch_ = tNoise(vLocal.xz * 3.0 + vLocal.y * 2.3);
          float burnt = smoothstep(patch_ - 0.12, patch_ + 0.12, uChar * 1.3 - 0.14);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.010, 0.009), burnt);
        }` : ''}
        if (vMark > 0.0) {
          // What the axe would hit: a soft lift along its edges, a trace over the rest.
          float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
          diffuseColor.rgb += (diffuseColor.rgb * 0.5 + vec3(0.30, 0.24, 0.16) * (0.35 + 0.9 * rim * rim)) * vMark;
        }`)
      .replace('#include <lights_fragment_end>', CLOUD_LIGHT_GLSL)
      .replace('#include <opaque_fragment>', PAINT_FINISH);
    if (def.thin) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal *= faceDirection;`);
  };
  return mat;
}

const SURFACE_GLSL = [
  /* bark: long vertical furrows */ `
    else {
      float furrow = tNoise(vec2((vLocal.x + vLocal.z) * 26.0, vLocal.y * 2.6));
      diffuseColor.rgb *= 0.72 + 0.55 * furrow;
    }`,
  /* birch: dark dashes around a pale trunk */ `
    {
      float dash = tNoise(vec2(vLocal.x * 9.0 + vLocal.z * 7.0, vLocal.y * 17.0));
      float pale = smoothstep(0.3, 0.5, diffuseColor.r);
      diffuseColor.rgb *= mix(1.0, mix(0.22, 1.0, smoothstep(0.2, 0.34, dash)), pale);
      diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 1.1, vLocal.y));
    }`,
  /* rock: mottled stone, lichen, and a snow cap with a ragged edge */ `
    {
      vec2 q = vLocal.xz * 2.2 + vLocal.y * vec2(1.7, -1.3);
      float grain = tFbm(q * 2.4 + vTint * 20.0);
      diffuseColor.rgb *= 0.6 + 0.8 * grain;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.29, 0.17), smoothstep(0.6, 0.72, tFbm(q * 1.3 + 9.0)) * 0.4);
      float cap = smoothstep(0.5, 0.68, vUp + (grain - 0.5) * 0.55);
      diffuseColor.rgb = mix(diffuseColor.rgb, SNOW, cap * (1.0 - vThaw));
    }`,
  /* cut: rings on the sawn faces, bark round the side */ `
    if (abs(vUp) > 0.7) {
      float ring = length(vLocal.xz + (tNoise(vLocal.xz * 22.0) - 0.5) * 0.012);
      diffuseColor.rgb *= 0.86 + 0.2 * sin(ring * 330.0 + vTint * 9.0);
      diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.185, 0.165, ring)) * mix(0.8, 1.0, smoothstep(0.0, 0.03, ring));
    } else {
      diffuseColor.rgb *= 0.72 + 0.55 * tNoise(vec2(atan(vLocal.z, vLocal.x) * 9.0, vLocal.y * 5.0));
    }`,
  /* cloth: a faded weave with old snow lying on it and drifted against its foot */ `
    {
      float worn = tFbm(vLocal.xz * 2.3 + vLocal.y * 1.7 + vTint * 13.0);
      diffuseColor.rgb *= 0.7 + 0.5 * worn;
      float lies = smoothstep(0.28, 0.5, vUp * 0.62 + (worn - 0.5) * 1.1 - 0.12) * step(0.16, vLocal.y);
      float foot = 1.0 - smoothstep(0.03, 0.16 + worn * 0.12, vLocal.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, SNOW, max(lies * 0.92, foot * step(0.62, abs(vLocal.z)) * 0.95) * (gl_FrontFacing ? 1.0 : 0.0) * (1.0 - vThaw));
    }`,
  /* metal: dull paint, rust creeping up from below, and a winter's snow on everything flat */ `
    {
      float worn = tFbm(vec2(vLocal.x + vLocal.z * 0.7, vLocal.y * 1.4) * 3.1 + vTint * 17.0);
      diffuseColor.rgb *= 0.72 + 0.45 * worn;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.075, 0.035), smoothstep(0.56, 0.72, worn + 0.16 * (1.0 - smoothstep(0.2, 0.8, vLocal.y))) * 0.75);
      float lies = smoothstep(0.32, 0.5, vUp * (gl_FrontFacing ? 1.0 : -1.0) * 0.8 + (worn - 0.5) * 0.7 - 0.1);
      // Blown against the glass and the sides as well, thinly.
      float stuck = smoothstep(0.62, 0.78, tFbm(vec2(vLocal.x - vLocal.z, vLocal.y) * 2.2 + vTint * 5.0)) * 0.7;
      diffuseColor.rgb = mix(diffuseColor.rgb, SNOW, max(lies, stuck) * (1.0 - vThaw));
    }`,
  /* leaf: bark as above, and leaves no two of quite one colour, the light coming through them */ `
    else if (vFrond.y > -1.5) {
      float furrow = tNoise(vec2((vLocal.x + vLocal.z) * 26.0, vLocal.y * 2.6));
      diffuseColor.rgb *= 0.72 + 0.55 * furrow;
    } else {
      diffuseColor.rgb *= mix(vec3(0.78, 0.68, 0.7), vec3(1.2, 1.24, 1.05), gLeaf) * (0.9 + 0.2 * vTint);
      diffuseColor.rgb = mix(diffuseColor.rgb, SNOW, step(0.8, gLeaf) * 0.5 * (1.0 - vThaw));
    }`,
];
