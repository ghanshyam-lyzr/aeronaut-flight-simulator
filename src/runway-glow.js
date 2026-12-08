import * as THREE from 'three';

/**
 * Runway light glow: each edge light of a lit field gets a soft halo, and each runway end a row of green threshold
 * lights, so a lit runway reads from kilometres out as two converging lines of lights, brightest in the low light of
 * golden hour and under overcast. One point draw per field; points keep a few pixels across at any distance, fade
 * with the haze and are drawn additively without writing depth, so they never hide anything.
 */

/** Halo strength by weather: faint in clear midday light, strong when the light is low or grey. */
export const GLOW_INTENSITY = Object.freeze({ clear: 0.35, golden: 0.8, overcast: 0.75 });
/** Halo diameter in metres, the smallest and largest it may draw in pixels (at 800 px of view height), and its reach. */
export const GLOW = Object.freeze({ size: 14, minPixels: 3, maxPixels: 40, range: 16000 });
export const GLOW_COLORS = Object.freeze({ edge: 0xffe1a7, threshold: 0x7dff9a });

/** Pixel diameter of a halo `distance` metres away, for a vertical field of view `fov` (radians) and a view `height` px tall. */
export function glowPixels(distance, fov, height) {
  const scale = height / 800, projected = GLOW.size * (height / 2) / Math.tan(fov / 2) / Math.max(distance, 1);
  return Math.min(GLOW.maxPixels * scale, Math.max(GLOW.minPixels * scale, projected));
}

export function createGlowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      intensity: { value: GLOW_INTENSITY.clear }, viewHeight: { value: 800 }, haze: { value: 4.3e-5 },
      size: { value: GLOW.size }, pixels: { value: new THREE.Vector2(GLOW.minPixels, GLOW.maxPixels) }, range: { value: GLOW.range },
    },
    vertexShader: /* glsl */`
      uniform float viewHeight, haze, size, range;
      uniform vec2 pixels;
      attribute vec3 color;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        float distance = max(-mvPosition.z, 1.), scale = viewHeight / 800.;
        // projectionMatrix[1][1] is 1 / tan(fov / 2): this is glowPixels() in src/runway-glow.js.
        gl_PointSize = clamp(size * projectionMatrix[1][1] * viewHeight * .5 / distance, pixels.x * scale, pixels.y * scale);
        // Thinned by the same exponential-squared haze as the fog, and gone before the range.
        vFade = exp(-haze * haze * distance * distance * .6) * (1. - smoothstep(range * .7, range, distance));
        vColor = color;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float intensity;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        if (r > 1.) discard;
        float glow = exp(-r * r * 6.) * .75 + (1. - smoothstep(.12, .3, r)) * .6;
        gl_FragColor = vec4(vColor * glow * intensity * vFade, 1.);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** One field's halos: `edges` and `thresholds` are flat [x, y, z, ...] arrays in its group's local coordinates. */
export function runwayGlow(edges, thresholds, material) {
  const positions = [...edges, ...thresholds], colors = [], edge = new THREE.Color(GLOW_COLORS.edge), green = new THREE.Color(GLOW_COLORS.threshold);
  for (let i = 0; i < edges.length; i += 3) colors.push(edge.r, edge.g, edge.b);
  for (let i = 0; i < thresholds.length; i += 3) colors.push(green.r, green.g, green.b);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const points = new THREE.Points(geometry, material);
  points.renderOrder = 3;
  return points;
}
