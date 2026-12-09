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
export const GLOW_COLORS = Object.freeze({ edge: 0xffe1a7, threshold: 0x7dff9a, end: 0xff4a3a, approach: 0x8f8676, flash: 0xffffff });

/** Pixel diameter of a halo `distance` metres away, for a vertical field of view `fov` (radians) and a view `height` px tall. */
export function glowPixels(distance, fov, height) {
  const scale = height / 800, projected = GLOW.size * (height / 2) / Math.tan(fov / 2) / Math.max(distance, 1);
  return Math.min(GLOW.maxPixels * scale, Math.max(GLOW.minPixels * scale, projected));
}

export function createGlowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      intensity: { value: GLOW_INTENSITY.clear }, time: { value: 0 }, viewHeight: { value: 800 }, haze: { value: 4.3e-5 },
      size: { value: GLOW.size }, pixels: { value: new THREE.Vector2(GLOW.minPixels, GLOW.maxPixels) }, range: { value: GLOW.range },
    },
    vertexShader: /* glsl */`
      uniform float viewHeight, haze, size, range, time;
      uniform vec2 pixels;
      attribute vec3 color;
      attribute vec3 facing;
      attribute float flash;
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
        // Directional lights are seen only from in front of them: green from the approach, red from the runway.
        if (dot(facing, facing) > 0.) {
          vec3 toEye = normalize(cameraPosition - (modelMatrix * vec4(position, 1.)).xyz);
          vFade *= smoothstep(-.05, .2, dot(toEye, normalize(mat3(modelMatrix) * facing)));
        }
        // Flashers fire in turn, ${APPROACH.flashRate} sweeps a second, each a short bright blink.
        if (flash >= 0.) { float since = fract(time * ${APPROACH.flashRate}. - flash); vFade *= 2.2 * pow(max(0., 1. - since * 8.), 2.); }
        if (vFade < .002) gl_PointSize = 0.;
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

/** Approach lights: bars every `spacing` m out to `length` m before each threshold, `across` m wide, with a flash. */
export const APPROACH = Object.freeze({ spacing: 30, long: 420, short: 240, longFrom: 2000, across: [-6, -3, 0, 3, 6], flashRate: 2 });

/**
 * A lit runway's lights in its group's local frame, where the runway runs along z from +half (one threshold) to -half
 * (the other): the `edges` given ([x, y, z, ...]); at each end a row of green threshold lights facing the approach and,
 * on the same spots, red end lights facing back down the runway; and before each end an approach-light system of white
 * bars with a sequenced flasher (the "rabbit") on each bar, running towards the threshold. `groundY(x, z)` gives the
 * local height for a light off the runway. Each light: { position, color, facing ([0, 0, 0] = all round), flash
 * (-1 steady, else 0–1 its turn in the sequence) }.
 */
export function runwayLightLayout({ edges, half, width, length }, groundY = () => .9) {
  const lights = [], add = (position, color, facing = [0, 0, 0], flash = -1) => lights.push({ position, color, facing, flash });
  for (let i = 0; i < edges.length; i += 3) add([edges[i], edges[i + 1], edges[i + 2]], 'edge');
  const reach = length >= APPROACH.longFrom ? APPROACH.long : APPROACH.short, bars = Math.round(reach / APPROACH.spacing);
  const across = Math.max(4, Math.round(width / 6));
  for (const end of [1, -1]) {
    const z = end * (half + 3);
    for (let i = 0; i <= across; i++) {
      const x = -width / 2 + 2 + (width - 4) * i / across;
      add([x, .9, z], 'threshold', [0, 0, end]);
      add([x, .9, z], 'end', [0, 0, -end]);
    }
    for (let k = 1; k <= bars; k++) {
      const bz = z + end * k * APPROACH.spacing;
      for (const x of APPROACH.across) add([x, groundY(x, bz) + 1.2, bz], 'approach', [0, 0, end]);
      // Farthest bar first: the flash runs in towards the runway.
      add([0, groundY(0, bz) + 2, bz], 'flash', [0, 0, end], (bars - k) / bars);
    }
  }
  return lights;
}

/** One field's light halos (see runwayLightLayout). */
export function runwayGlow(layout, material, groundY) {
  const lights = runwayLightLayout(layout, groundY), positions = [], colors = [], facings = [], flashes = [], color = new THREE.Color();
  for (const light of lights) {
    positions.push(...light.position); facings.push(...light.facing); flashes.push(light.flash);
    color.set(GLOW_COLORS[light.color]); colors.push(color.r, color.g, color.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('facing', new THREE.Float32BufferAttribute(facings, 3));
  geometry.setAttribute('flash', new THREE.Float32BufferAttribute(flashes, 1));
  const points = new THREE.Points(geometry, material);
  points.renderOrder = 3;
  return points;
}
