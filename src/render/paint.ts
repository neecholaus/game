/**
 * The painted look: brush strokes that follow the form, and light laid down in a few steps, cool in shadow and warm in
 * light. Strokes are placed by the model's rest pose, so they ride with it and never swim. `uPaint` is the strength.
 * Needs NOISE_GLSL first.
 */
export const PAINT_GLSL = /* glsl */ `
  uniform float uPaint;
  const vec3 PAINT_LUMA = vec3(0.2126, 0.7152, 0.0722);
  float pNoise(vec3 p) { float i = floor(p.z), f = p.z - i; f = f * f * (3.0 - 2.0 * f); return mix(tNoise(p.xy + i * 37.0), tNoise(p.xy + (i + 1.0) * 37.0), f); }
  // Long along the grain and \`width\` metres across it.
  float pStroke(vec3 p, vec3 grain, float width) {
    vec3 q = (p - grain * dot(p, grain) * 0.76) / width;
    return pNoise(q) * 0.66 + pNoise(q * 2.3 + 5.0) * 0.34;
  }
  float pBroad = 0.5, pFine = 0.5, pNear = 0.0, pClose = 0.0;
  /** Call once with the place on the resting model. \`size\` is about the width of a big stroke. */
  void paintStrokes(vec3 p, vec3 grain, float size) {
    grain = normalize(grain + vec3(0.0, 0.0001, 0.0));
    float pixel = length(fwidth(p));
    pNear = uPaint * (1.0 - smoothstep(size * 0.35, size * 1.1, pixel));
    pClose = uPaint * (1.0 - smoothstep(size * 0.09, size * 0.3, pixel));
    // Too far off to see a stroke, there is no need to work one out.
    if (pNear > 0.0) pBroad = pStroke(p, grain, size);
    if (pClose > 0.0) pFine = pStroke(p + 2.0, grain, size * 0.27);
  }
  vec3 paintColour(vec3 c) {
    float wet = smoothstep(0.32, 0.66, pBroad);
    c *= mix(1.0, 0.8 + 0.34 * wet, pNear);
    c *= mix(vec3(1.0), mix(vec3(0.94, 0.99, 1.05), vec3(1.05, 1.0, 0.94), wet), pNear);
    return c * mix(1.0, 0.86 + 0.28 * smoothstep(0.25, 0.75, pFine), pClose);
  }
  /** Flatten the light on a surface into steps whose edges are ragged with the brush. */
  vec3 paintLight(vec3 lit, vec3 albedo, vec3 direct) {
    float glow = dot(lit, PAINT_LUMA), ratio = glow / (dot(albedo, PAINT_LUMA) + 0.003);
    float s = log2(ratio + 0.0002) * 1.35 + (pBroad - 0.5) * 1.1 * pNear + (pFine - 0.5) * 0.4 * pClose, base = floor(s);
    float stepped = exp2((base + smoothstep(0.14, 0.86, s - base)) / 1.35);
    // Shade greys a colour rather than deepening it.
    lit = mix(lit, vec3(glow) * mix(vec3(1.0), vec3(0.95, 1.0, 1.06), 0.6), 0.22 * uPaint);
    lit *= mix(1.0, clamp(stepped / (ratio + 0.0002), 0.55, 1.7), uPaint * 0.85);
    float sun = smoothstep(0.12, 0.7, dot(direct, PAINT_LUMA) / (glow + 0.0001));
    return lit * mix(vec3(1.0), mix(vec3(0.97, 0.99, 1.03), vec3(1.05, 1.0, 0.93), sun), uPaint);
  }
`;
/** For trees, rocks and buildings, which have a strength of their own. */
export const PAINT_WORLD_GLSL = PAINT_GLSL.replaceAll('uPaint', 'uPaintWorld');
/** Replaces three's last lighting chunk. */
export const PAINT_FINISH = /* glsl */ `outgoingLight = paintLight(outgoingLight, diffuseColor.rgb, reflectedLight.directDiffuse);
  #include <opaque_fragment>`;
