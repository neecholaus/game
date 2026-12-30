import { Color, MeshStandardMaterial, Vector4 } from 'three';
import { CLOUD_LIGHT_GLSL, NOISE_GLSL } from '../render/glsl';
import { MARK_VERTEX, markFace } from '../render/faceBlur';
import { PAINT_FINISH, PAINT_GLSL } from '../render/paint';
import { shared } from '../render/uniforms';
import { WRAP } from './deadSkin';
import { skinMaps } from './skinMaps';

/** How many wounds show at once. */
export const GASHES = 5;
const BARE = { value: 0 }, SHOWN = { value: 1 }, PLAIN = { value: new Color(1, 1, 1) }, UNHURT = { value: Array.from({ length: GASHES }, () => new Vector4(0, 0, 0, 0)) };

/** Worn cloth, painted: strokes along each limb, folds where it bends, snow on the shoulders and a cool edge light. */
export function createClothMaterial(frost: { value: number } = BARE, gashes: { value: Vector4[] } = UNHURT, dusting = 1, char: { value: number } = BARE, dye: { value: Color } = PLAIN, hidden: { value: number } = SHOWN): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, skinMaps, { uHidden: hidden, uFrost: frost, uGash: gashes, uDusting: { value: dusting }, uChar: char, uDye: dye });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${MARK_VERTEX.declare}\nattribute vec3 grain; attribute vec2 finish; varying vec2 vFinish; varying vec3 vGrain; varying vec3 vRest; varying vec3 vWPos;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${MARK_VERTEX.write} vRest = position; vGrain = grain; vFinish = finish; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform mediump sampler2DArray uSkin, uSkinTilt; varying float vSmear; uniform float uTime, uFrost, uDusting, uChar; uniform vec3 uDye; uniform vec4 uGash[${GASHES}]; varying vec2 vFinish; varying vec3 vGrain; varying vec3 vRest; varying vec3 vWPos; ${NOISE_GLSL} ${PAINT_GLSL}
        // How steeply the cloth's wrinkles rise, and its weave where that can be made out.
        vec3 tCloth(vec3 p, float weave) {
          vec2 q = vec2(p.x + p.z * 0.8, p.y), w = q * 22.0;
          vec2 g = tFbmSlope(w) * 0.264;
          if (weave > 0.0) g += (tNoiseD(q * vec2(210.0, 60.0)).yz * vec2(210.0, 60.0) + tNoiseD(q * vec2(60.0, 210.0)).yz * vec2(60.0, 210.0)) * 0.0007 * weave;
          return vec3(g, g.x * 0.8);
        }
        // A seam between two points: x is the sunk line, y the thread stitched either side of it.
        vec2 tSeam(vec2 p, vec2 a, vec2 b) {
          vec2 d = b - a; float l = length(d), t = dot(p - a, d) / (l * l);
          if (t < -0.02 || t > 1.02) return vec2(0.0);
          float off = abs(dot(p - a, vec2(-d.y, d.x) / l));
          return vec2(1.0 - smoothstep(0.0012, 0.0045, off), (1.0 - smoothstep(0.0009, 0.0021, abs(off - 0.0062))) * step(0.34, fract(t * l / 0.0085)));
        }
        // Every seam of the canvas jacket, placed on the body at rest. y is the thread, z the buttons.
        vec3 tJacket(vec3 p, bool coat) {
          vec2 q = vec2(abs(p.x), p.y), s = vec2(0.0);
          float button = 0.0;
          if (q.x < 0.2 || q.y < 1.0) {
            if (p.z > 0.0) {
              s = max(s, tSeam(q, vec2(0.0, 1.392), vec2(0.17, 1.384)));                 // yoke
              s = max(s, tSeam(q, vec2(0.024, coat ? 0.835 : 0.985), vec2(0.024, 1.46)));              // button front
              s = max(s, tSeam(q, vec2(0.048, 1.334), vec2(0.092, 1.318))); s = max(s, tSeam(q, vec2(0.092, 1.318), vec2(0.136, 1.334))); // flap
              s = max(s, tSeam(q, vec2(0.048, 1.334), vec2(0.048, 1.372))); s = max(s, tSeam(q, vec2(0.136, 1.334), vec2(0.136, 1.372)));
              if (!coat) { s = max(s, tSeam(q, vec2(0.058, 1.322), vec2(0.046, 1.02))); s = max(s, tSeam(q, vec2(0.126, 1.322), vec2(0.098, 1.02))); }    // the two long darts
              float row = (q.y - 1.0) / 0.074, at = (row - floor(row + 0.5)) * 0.074;
              button = (1.0 - smoothstep(0.0068, 0.0086, length(vec2(q.x, at)))) * step(coat ? -1.3 : -0.3, row) * step(row, 5.6);
              button = max(button, 1.0 - smoothstep(0.0055, 0.0072, length(q - vec2(0.092, 1.332))));
            } else {
              s = max(s, tSeam(q, vec2(0.0, 1.372), vec2(0.17, 1.384)));
              s = max(s, tSeam(q, vec2(0.088, 1.376), vec2(0.05, 1.02)));
              if (coat) s = max(s, tSeam(q, vec2(0.0, 0.835), vec2(0.0, 0.98)));             // vent
            }
            if (coat && p.z > 0.0) {                                                       // low pockets
              s = max(s, tSeam(q, vec2(0.058, 0.985), vec2(0.158, 0.975))); s = max(s, tSeam(q, vec2(0.058, 0.985), vec2(0.062, 0.888)));
              s = max(s, tSeam(q, vec2(0.158, 0.975), vec2(0.166, 0.888))); s = max(s, tSeam(q, vec2(0.062, 0.888), vec2(0.166, 0.888)));
            }
            s = max(s, coat ? tSeam(vec2(q.x, q.y), vec2(0.0, 0.854), vec2(0.3, 0.854)) : tSeam(q, vec2(0.0, 1.026), vec2(0.2, 1.026)));                  // waistband
          } else {
            // Down the back of the sleeve, round the shoulder and round the cuff.
            float along = dot(q - vec2(0.19, 1.43), vec2(0.707, -0.707)), over = dot(q - vec2(0.19, 1.43), vec2(0.707, 0.707));
            if (p.z < 0.0) s = max(s, tSeam(vec2(along, over), vec2(0.02, 0.018), vec2(0.5, 0.012)));
            s = max(s, tSeam(vec2(along, over), vec2(0.437, -0.1), vec2(0.437, 0.1)));
            s = max(s, tSeam(vec2(along, over), vec2(0.03, -0.12), vec2(0.03, 0.12)));
          }
          return vec3(s, button);
        }
        // Creases gathered round a joint, lying across the limb.
        float tFolds(vec3 p, vec3 joint, vec3 along, float reach) {
          vec3 d = p - joint;
          float t = dot(d, along), wander = pNoise(d * 16.0 + joint * 9.0) * 5.0;
          return smoothstep(0.35, 0.95, sin(t * 105.0 + wander)) * exp(-dot(d, d) / (reach * reach));
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(1.0), uDye, clamp(-vFinish.x, 0.0, 1.0));
        float grime = tFbm(vec2(vRest.x + vRest.z, vRest.y) * 13.0);
        // The face of one of the dead is painted already. The rest is cloth.
        bool flesh = vFinish.y > 1.5;
        float wetness = 0.0; vec3 skinAt = vec3(0.0);
        if (flesh) {
          float round_ = atan(vRest.x, vRest.z - (${WRAP.z}));
          skinAt = vec3(0.5 + 0.5 * sin(round_ * 0.5), (vRest.y - ${WRAP.low}) / ${WRAP.high}, floor(vFinish.y - 1.5));
          vec4 painted = texture(uSkin, skinAt);
          diffuseColor.rgb *= painted.rgb; wetness = painted.a;
        } else {
          diffuseColor.rgb *= 0.82 + 0.34 * grime;
          vec3 half_ = vec3(abs(vRest.x), vRest.yz);
          // Creases are too small to see on anyone further off than this.
          float creased = 1.0 - smoothstep(6.0, 9.0, vViewPosition.z), folds = 0.0;
          if (creased > 0.0) folds = tFolds(half_, vec3(0.385, 1.235, 0.03), vec3(0.707, -0.707, 0.0), 0.085) + tFolds(half_, vec3(0.1, 0.5, 0.0), vec3(0.0, 1.0, 0.0), 0.1)
            + tFolds(half_, vec3(0.08, 1.08, 0.12), vec3(0.25, 0.97, 0.0), 0.1) + tFolds(half_, vec3(0.2, 1.36, 0.06), vec3(0.8, 0.6, 0.0), 0.08) + tFolds(half_, vec3(0.09, 1.09, -0.13), vec3(-0.2, 0.98, 0.0), 0.1);
          folds = clamp(folds, 0.0, 1.0) * creased;
          // Cloth darkens in a fold. Waxed canvas cracks pale along the top of it, and wears pale on its edges.
          float wax = smoothstep(0.4, 0.7, vFinish.x);
          diffuseColor.rgb *= 1.0 - mix(0.38, 0.3, wax) * folds;
          float rubbed = wax * (smoothstep(0.12, 0.3, folds) * (1.0 - smoothstep(0.35, 0.65, folds)) * 0.55 + smoothstep(0.56, 0.72, tFbm(vec2(vRest.x + vRest.z * 0.7, vRest.y) * 21.0 + 4.0)) * 0.2);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.55 + vec3(0.05, 0.042, 0.03), rubbed);
        }
        paintStrokes(vRest, vGrain, 0.03);
        if (!flesh) diffuseColor.rgb = paintColour(diffuseColor.rgb);
        vec3 jacket = vec3(0.0);
        if (vFinish.x > 0.5) {
          float sharp = 1.0 - smoothstep(0.0025, 0.007, length(fwidth(vRest)));
          jacket = tJacket(vRest, vFinish.x > 1.5) * vec3(mix(0.45, 1.0, sharp), sharp, sharp);
          diffuseColor.rgb *= 1.0 - 0.62 * jacket.x;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.36, 0.17), jacket.y * 0.75);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.3, 0.16), jacket.z);
        }
        // Ribs of knitting running up to the crown, close together, with the turned-up edge ribbed deeper.
        float rib = 0.0;
        if (vFinish.y > 0.5 && !flesh) {
          float round_ = atan(vRest.x, vRest.z + 0.012), cuff = 1.0 - smoothstep(1.739, 1.745, vRest.y);
          rib = (0.5 + 0.5 * cos(round_ * 44.0)) * (1.0 - smoothstep(0.003, 0.009, length(fwidth(vRest))));
          float stitch = 0.5 + 0.5 * sin(vRest.y * 900.0 + step(0.0, sin(round_ * 44.0)) * 3.14);
          diffuseColor.rgb *= mix(1.0, 0.56 + 0.58 * rib, rib > 0.0 ? 1.0 : 0.0) * (1.0 - 0.12 * stitch * step(0.01, rib));
          diffuseColor.rgb *= mix(0.94, 1.08, cuff) * (1.0 - 0.5 * smoothstep(0.006, 0.0, abs(vRest.y - 1.742)));
        }
        // Wounds: a torn slash, with blood soaked into the cloth round it and running down.
        float soaked = 0.0;
        for (int i = 0; i < ${GASHES}; i++) {
          vec4 w = uGash[i];
          if (w.w <= 0.0) continue;
          vec3 d = vRest - w.xyz;
          float torn = length(vec3(d.x * 0.75 + d.y * 0.35, d.y * 2.4 - d.x * 0.9, d.z * 0.8)) / w.w + (grime - 0.5) * 0.5;
          float run = length(vec3(d.x, d.y > 0.0 ? d.y : d.y * (0.42 + 0.3 * tNoise(vec2(d.x * 70.0, w.y * 9.0))), d.z)) / w.w + (grime - 0.5) * 0.9;
          float soak = 1.0 - smoothstep(0.55, 1.05, run), cut = 1.0 - smoothstep(0.16, 0.34, torn);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.3, 0.05, 0.04) + vec3(0.13, 0.006, 0.004), soak * 0.93);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.004, 0.003), cut);
          soaked = max(soaked, soak);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.5 + 0.22 * grime, smoothstep(0.4, 0.7, vFinish.x)); if (jacket.z > 0.5) roughnessFactor = 0.35; if (flesh) roughnessFactor = mix(0.72, 0.16, wetness); roughnessFactor = mix(roughnessFactor, 0.36, soaked * 0.8);')
      .replace('#include <normal_fragment_maps>', `
        {
          if (flesh) {
            // Pores, veins and torn edges, tilted by how the painting rises across the screen.
            vec2 t = (texture(uSkinTilt, skinAt).rg - 0.502) * 4.0;
            float round_ = asin(clamp(skinAt.x * 2.0 - 1.0, -1.0, 1.0)) * 2.0;
            vec3 rise = vec3(cos(round_) * t.x, t.y, -sin(round_) * t.x), px = dFdx(vViewPosition), py = dFdy(vViewPosition), a = cross(py, normal), b = cross(normal, px);
            float turn = dot(px, a);
            normal = normalize(abs(turn) * normal + sign(turn) * (dot(rise, dFdx(vRest)) * a + dot(rise, dFdy(vRest)) * b));
          } else {
            vec3 g = tCloth(vRest, (1.0 - 0.8 * uPaint) * (1.0 - smoothstep(4.0, 7.0, vViewPosition.z)));
            normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * 0.8);
          }
          float up = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          float dust = smoothstep(0.7, 0.98, up + (grime - 0.5) * 0.7) * smoothstep(0.9, 1.3, vRest.y) * 0.55 * uDusting * (flesh ? 0.35 * smoothstep(1.735, 1.765, vRest.y) : 1.0);
          // Scorched through, in patches first.
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.014, 0.012, 0.011), smoothstep(pBroad - 0.25, pBroad + 0.2, uChar * 1.5 - 0.3) * 0.94);
          float rime = uFrost * smoothstep(0.75 - 0.95 * uFrost, 1.15 - 0.8 * uFrost, up * 0.6 + pBroad * 0.75 + grime * 0.2);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.81, 0.9) * (0.86 + 0.2 * pFine), max(dust, rime * 0.92));
        }`)
      .replace('#include <lights_fragment_end>', `${CLOUD_LIGHT_GLSL}
        {
          // Light bounced from the snow, so the figure never sinks into a silhouette.
          float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
          reflectedLight.indirectDiffuse *= 1.35 + 1.6 * edge;
        }`)
      .replace('#include <opaque_fragment>', PAINT_FINISH + markFace('vRest'));
  };
  return mat;
}
