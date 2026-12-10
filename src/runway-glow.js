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
export const GLOW_COLORS = Object.freeze({ edge: 0xffe1a7, threshold: 0x7dff9a, end: 0xff4a3a, approach: 0x8f8676, flash: 0xffffff,
  // Off the runway: taxiway edges in blue, their centrelines in green, apron floodlights, the beacon's white and green, PAPIs (coloured by angle).
  taxi: 0x4c7dff, centre: 0x48ff8f, flood: 0xffcf8a, beacon: 0xffffff, beaconGreen: 0x52ff7a, papi: 0xffffff,
  // On the long runways: centreline (white, then red toward the end), touchdown zone, the approach's red side rows.
  centreline: 0xfff1dc, centreRed: 0xff3a2a, tdz: 0xfffaf0, sideRow: 0xff4030,
  // Aircraft: red left, green right, white tail, white strobes, the red anti-collision beacon.
  navRed: 0xff2a1a, navGreen: 0x3dff6a, navWhite: 0xffffff, strobe: 0xffffff, beaconRed: 0xff3020,
  // The lamp over a windsock.
  sock: 0xfff2d0 });
/**
 * The long runways' lighting (metres): centreline lights every `centreSpacing` from `centreFrom` long, white
 * until `alternate` from the end, then red and white in turn, red for the last `red`; touchdown-zone
 * barrettes for the first `tdz` from `tdzFrom` long; and on the long approach system the crossbar
 * `crossbar` out and red side-row barrettes over the inner `sideRows`.
 */
export const RUNWAY_LIGHTS = Object.freeze({ centreFrom: 1800, centreSpacing: 30, alternate: 900, red: 300, tdzFrom: 2400, tdz: 900, crossbar: 300, sideRows: 270 });
/** PAPI: four units left of each touchdown zone, each red below its angle and white above (degrees, the unit nearest the runway first). */
export const PAPI = Object.freeze({ angles: Object.freeze([3.5, 3.17, 2.83, 2.5]), out: 14, spacing: 8, aim: 300 });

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
      attribute float rate;
      attribute float papi;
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
        // Flashers fire in turn, \`rate\` sweeps a second (${APPROACH.flashRate} for the approach lights), each a short bright blink.
        if (flash >= 0.) { float since = fract(time * rate - flash); vFade *= 2.2 * pow(max(0., 1. - since * 8.), 2.); }
        if (vFade < .002) gl_PointSize = 0.;
        vColor = color;
        // A PAPI unit shows white from above its angle and red from below it.
        if (papi >= 0.) {
          vec3 toEye = cameraPosition - (modelMatrix * vec4(position, 1.)).xyz;
          vColor = atan(toEye.y, length(toEye.xz)) > papi ? vec3(1., .95, .86) : vec3(1., .16, .1);
        }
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
export function runwayLightLayout({ edges, half, width, length, papi = true }, groundY = () => .9) {
  const lights = [], add = (position, color, facing = [0, 0, 0], flash = -1, extra = {}) => lights.push({ position, color, facing, flash, ...extra });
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
      if (reach === APPROACH.long) {
        // The crossbar 300 m out, and red side rows either side of the centreline over the inner 270 m.
        if (k * APPROACH.spacing === RUNWAY_LIGHTS.crossbar) for (let x = -15; x <= 15; x += 1.5) if (Math.abs(x) > 7) add([x, groundY(x, bz) + 1.2, bz], 'approach', [0, 0, end]);
        if (k * APPROACH.spacing <= RUNWAY_LIGHTS.sideRows) for (const s of [-1, 1]) for (const x of [10.5, 12, 13.5]) add([s * x, groundY(s * x, bz) + 1, bz], 'sideRow', [0, 0, end]);
      }
    }
    // Touchdown zone: rows of three white lights either side of the centreline over the first 900 m.
    if (length >= RUNWAY_LIGHTS.tdzFrom) for (let d = 60; d <= RUNWAY_LIGHTS.tdz; d += 30) for (const s of [-1, 1]) for (const x of [-1.5, 0, 1.5]) {
      add([s * (width * .2) + x, .7, end * (half - d)], 'tdz', [0, 0, end]);
    }
    // PAPIs left of the touchdown zone (the approach's left is -x seen from +z), facing the approach.
    if (papi) {
      const zt = end * (half - Math.min(PAPI.aim, length * .2));
      PAPI.angles.forEach((angle, k) => {
        const x = -end * (width / 2 + PAPI.out + k * PAPI.spacing);
        add([x, groundY(x, zt) + 1.1, zt], 'papi', [0, 0, end], -1, { papi: angle * Math.PI / 180 });
      });
    }
  }
  // Centreline lights, two at each spot, one facing each approach in that approach's colour:
  // white until 900 m from the far end, then red and white in turn, red over the last 300 m.
  if (length >= RUNWAY_LIGHTS.centreFrom) for (let d = RUNWAY_LIGHTS.centreSpacing / 2; d < length; d += RUNWAY_LIGHTS.centreSpacing) {
    const zz = half - d;
    for (const end of [1, -1]) {
      const left = end > 0 ? length - d : d, i = Math.round(d / RUNWAY_LIGHTS.centreSpacing);
      const red = left < RUNWAY_LIGHTS.red || (left < RUNWAY_LIGHTS.alternate && i % 2 === 0);
      add([0, .6, zz], red ? 'centreRed' : 'centreline', [0, 0, end]);
    }
  }
  return lights;
}

/**
 * One field's light halos (see runwayLightLayout), and `extra` lights of its own in the same frame (taxiways,
 * floodlights, the beacon: { position, color, facing, flash, rate }).
 */
export function runwayGlow(layout, material, groundY, extra = []) {
  return glowPoints([...runwayLightLayout(layout, groundY), ...extra], material);
}

/** Halos for any `lights` (as runwayLightLayout gives them), one points draw. */
export function glowPoints(lights, material) {
  const positions = [], colors = [], facings = [], flashes = [], rates = [], papis = [], color = new THREE.Color();
  for (const light of lights) {
    positions.push(...light.position); facings.push(...(light.facing ?? [0, 0, 0])); flashes.push(light.flash ?? -1);
    rates.push(light.rate ?? APPROACH.flashRate); papis.push(light.papi ?? -1);
    color.set(GLOW_COLORS[light.color]); colors.push(color.r, color.g, color.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('facing', new THREE.Float32BufferAttribute(facings, 3));
  geometry.setAttribute('flash', new THREE.Float32BufferAttribute(flashes, 1));
  geometry.setAttribute('rate', new THREE.Float32BufferAttribute(rates, 1));
  geometry.setAttribute('papi', new THREE.Float32BufferAttribute(papis, 1));
  const points = new THREE.Points(geometry, material);
  points.renderOrder = 3;
  return points;
}
