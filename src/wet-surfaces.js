/**
 * Wet pavement: under an overcast sky runways, aprons, their markings and the roads look rain-soaked. They darken
 * and take a sheen of the grey sky that grows towards grazing angles (a Fresnel term), so a runway far ahead on final
 * shines while the tarmac under the aircraft is just dark. Other weathers are dry. Performance quality skips it.
 */

/** How wet the pavement is in each weather (0 dry, 1 soaked). */
export const WETNESS = Object.freeze({ clear: 0, golden: 0, overcast: 1 });
/** At full wetness: how much darker the surface gets, and the strongest share of sky it reflects. */
export const WET = Object.freeze({ darken: 0.38, sheen: 0.65 });

/** The sky's share in a wet surface seen at `facing` = cos(angle between its normal and the view), 0–1. */
export function wetSheen(facing, wetness = 1) {
  const f = Math.min(1, Math.max(0, facing));
  return (0.04 + 0.96 * (1 - f) ** 5) * wetness * WET.sheen;
}

/**
 * Lets a standard material get wet: `uniforms` (shared) holds `wetness` (0–1) and `wetSky` (the colour it reflects).
 * Compiled in only while the material has the WET_SURFACE define.
 */
export function makeWettable(material, uniforms) {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = 'uniform float wetness;\nuniform vec3 wetSky;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
      #ifdef WET_SURFACE
        float wetFacing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.);
        float wetShine = (.04 + .96 * pow(1. - wetFacing, 5.)) * wetness * ${WET.sheen};
        outgoingLight = mix(outgoingLight * (1. - ${WET.darken} * wetness), wetSky, wetShine);
      #endif
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'wet-surface:' + (previous ? String(previous) : '');
  return material;
}

/** Turns the wet look on or off for `materials` (compiling it out when off). */
export function setWet(materials, on) {
  for (const material of materials) {
    if (Boolean(material.defines?.WET_SURFACE) === on) continue;
    material.defines ??= {};
    if (on) material.defines.WET_SURFACE = 1; else delete material.defines.WET_SURFACE;
    material.needsUpdate = true;
  }
}
