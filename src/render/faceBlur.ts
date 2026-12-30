/**
 * A privacy blur over the face of everyone living, at almost no cost. Skin and scarf where a face would be are drawn with a mark in the
 * picture's alpha, which nothing else uses, saying how wide to smear there. The last pass reads that anyway, and only does more work
 * where it finds a mark. So it needs no list of faces, and whatever stands in front of one stays sharp.
 */

/** The widest smear a mark can ask for, as a share of the picture's height. */
const WIDEST = '0.12';

export const MARK_VERTEX = {
  declare: 'uniform float uFaceBlur, uHidden; varying float vSmear;',
  /** Metres, seen from here. */
  write: 'vSmear = uFaceBlur * uHidden * 0.055 * projectionMatrix[1][1] * 0.5 / max(gl_Position.w, 0.05);',
};

/** After the colour is written. `rest` is the place on the body at rest, facing +Z. */
export const markFace = (rest: string): string => /* glsl */ `
  if (vSmear > 0.0006) {
    float face = 1.0 - smoothstep(0.7, 1.3, length((${rest} - vec3(0.0, 1.655, 0.085)) / vec3(0.115, 0.118, 0.1)));
    if (face > 0.0) gl_FragColor.a = 1.0 - face * (0.5 + 0.5 * min(vSmear / ${WIDEST}, 1.0));
  }`;

/** `vec3 seen(vec2 uv)`: the picture at a point, smeared if it is somebody's face. Needs `tDiffuse` and `uAspect`, width over height. */
export const SEEN_GLSL = /* glsl */ `
  uniform float uAspect;
  vec3 seen(vec2 at) {
    vec4 here = texture2D(tDiffuse, at);
    float mark = 1.0 - here.a;
    if (mark < 0.02) return here.rgb;
    // Where the mark fades out, so does the smear.
    float reach = max(mark - 0.35, 0.05) * 1.6 * ${WIDEST};
    vec3 sum = here.rgb * 0.2; float all = 0.2;
    for (int i = 0; i < 20; i++) {
      // Evenly over a disc, by the golden angle.
      float k = float(i) + 0.5, a = k * 2.39996;
      vec4 s = texture2D(tDiffuse, at + vec2(cos(a) / uAspect, sin(a)) * reach * sqrt(k / 20.0));
      // Only from the face itself, and no glint may drown the rest.
      float w = smoothstep(0.02, 0.3, 1.0 - s.a) / (1.0 + dot(s.rgb, vec3(0.33)));
      sum += s.rgb * w; all += w;
    }
    return mix(here.rgb, sum / all, smoothstep(0.02, 0.45, mark));
  }`;
