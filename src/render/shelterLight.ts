import { Matrix4, MeshStandardMaterial, ShaderChunk, Vector4 } from 'three';

/** Most doors and windows one shelter can have. */
export const MOST_OPENINGS = 8;

/** The nearest shelter, as every lit surface needs to know it. Spread into `shared`. */
export const shelterUniforms = {
  /** From view space, and from the world, to the shelter's own space. */
  uShelterFromView: { value: new Matrix4() },
  uShelterFromWorld: { value: new Matrix4() },
  /** Half width, half depth, wall height, ridge above that. All zero when there is none nearby. */
  uShelterSize: { value: new Vector4() },
  /** Middle of each opening, and whether it is in a front or back wall (1) or a side one (0). */
  uOpenings: { value: Array.from({ length: MOST_OPENINGS }, () => new Vector4()) },
  /** Half width, half height, and how open it is. */
  uOpeningSizes: { value: Array.from({ length: MOST_OPENINGS }, () => new Vector4()) },
  /** Firelight bounced round the room by the stove. */
  uShelterGlow: { value: 0 },
  /** 1 while the camera is in the room, so nothing needs to open up to show the player. */
  uLensInside: { value: 0 },
};

export const IN_SHELTER_GLSL = /* glsl */ `
  uniform vec4 uShelterSize;
  bool inShelter(vec3 p) {
    return uShelterSize.x > 0.0 && abs(p.x) < uShelterSize.x && abs(p.z) < uShelterSize.y && p.y > -0.5
      && p.y < uShelterSize.z + 0.04 + uShelterSize.w * (1.0 - abs(p.z) / uShelterSize.y);
  }`;

// Walls stop lamplight and sky light, except through the doors and windows. Every standard material gets this;
// any that does not carry the shared uniforms sees a size of zero and is lit as before.
ShaderChunk.lights_pars_begin += /* glsl */ `
  uniform mat4 uShelterFromView;
  uniform float uShelterGlow;
  uniform vec4 uOpenings[${MOST_OPENINGS}];
  uniform vec4 uOpeningSizes[${MOST_OPENINGS}];
  ${IN_SHELTER_GLSL}
  // How much of a lamp at b reaches a, when one of them is indoors.
  float throughWalls(vec3 a, vec3 b) {
    bool inA = inShelter(a);
    if (inA == inShelter(b)) return 1.0;
    vec3 from = inA ? a : b, to = inA ? b : a, way = to - from;
    // Where the line leaves the room.
    float tx = abs(way.x) < 1e-4 ? 1e4 : (sign(way.x) * uShelterSize.x - from.x) / way.x;
    float tz = abs(way.z) < 1e-4 ? 1e4 : (sign(way.z) * uShelterSize.y - from.z) / way.z;
    float isZ = step(tz, tx);
    vec3 out_ = from + way * min(tx, tz);
    float light = 0.0;
    for (int i = 0; i < ${MOST_OPENINGS}; i++) {
      vec4 o = uOpenings[i], s = uOpeningSizes[i];
      if (s.z <= 0.0 || o.w != isZ) continue;
      vec3 d = abs(out_ - o.xyz);
      if (max(isZ > 0.5 ? d.z : d.x, 0.0) > 0.3) continue;
      vec2 off = vec2(isZ > 0.5 ? d.x : d.z, d.y) - s.xy;
      light = max(light, s.z * (1.0 - smoothstep(-0.10, 0.06, off.x)) * (1.0 - smoothstep(-0.10, 0.06, off.y)));
    }
    return light;
  }
  // Indoors, the sky only lights what is near a window.
  float skyIndoors(vec3 p) {
    if (!inShelter(p)) return 1.0;
    float light = 0.42;
    for (int i = 0; i < ${MOST_OPENINGS}; i++) {
      vec4 s = uOpeningSizes[i];
      vec3 d = p - uOpenings[i].xyz;
      light += s.z * s.x * s.y * 5.0 / (0.7 + dot(d, d));
    }
    return min(light, 1.3);
  }
`;
// Plain materials get the uniforms too, so an axe is as dim indoors as the hand that holds it.
MeshStandardMaterial.prototype.onBeforeCompile = (shader) => { Object.assign(shader.uniforms, shelterUniforms); };

const lamp = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
const spot = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
const sky = 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );';
if (!ShaderChunk.lights_fragment_begin.includes(lamp)) throw new Error('three.js changed its lamp shader; update shelterLight.ts');
ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin
  .replace('vec3 geometryPosition = - vViewPosition;', 'vec3 geometryPosition = - vViewPosition;\nvec3 shelterPosition = uShelterSize.x > 0.0 ? ( uShelterFromView * vec4( geometryPosition, 1.0 ) ).xyz : vec3( 0.0 );')
  .replace(lamp, `${lamp}\n\t\tif ( uShelterSize.x > 0.0 && directLight.visible && dot( directLight.color, vec3( 1.0 ) ) > 0.0005 ) directLight.color *= throughWalls( shelterPosition, ( uShelterFromView * vec4( pointLight.position, 1.0 ) ).xyz );`)
  .replace(spot, `${spot}\n\t\tif ( uShelterSize.x > 0.0 && directLight.visible ) directLight.color *= throughWalls( shelterPosition, ( uShelterFromView * vec4( spotLight.position, 1.0 ) ).xyz );`)
  .replace(sky, `${sky}\n`);
ShaderChunk.lights_fragment_end = `
#if defined( RE_IndirectDiffuse )
  if ( uShelterSize.x > 0.0 ) irradiance = irradiance * skyIndoors( shelterPosition ) + ( inShelter( shelterPosition ) ? vec3( 1.0, 0.5, 0.22 ) * uShelterGlow : vec3( 0.0 ) );
#endif
${ShaderChunk.lights_fragment_end}`;
