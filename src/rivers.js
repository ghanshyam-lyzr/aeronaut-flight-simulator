// The Vérane's water: a ribbon laid along the channel that terrain.js cuts down
// Val Verdance, from its spring to Lac Vérane, where the world's water takes over.
// Its ripples run downstream, faster and whiter over the falls, and the water is
// clear and shallow at its edges over the bed, deeper and darker down the middle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RIVER, riverX, riverHalf, riverSurface, groundHeight } from './terrain.js';
import { WATER_LEVEL, WORLD } from './regions.js';

export const RIBBON = Object.freeze({
  step: 8,        // metres between the ribbon's cross-sections
  overlap: 1.6,   // metres the water runs under each bank, so no seam shows at its edge
  lift: .06,      // metres the water lies above the drawn ground
  across: 5,      // vertices across the ribbon, each on the drawn ground
});
// The drawn terrain's finest grid (world.js: WORLD.tileSize / SEGMENTS). Its vertices are
// further apart than the river is wide, so the drawn ground cannot show the channel the
// ground is cut with: the water is laid on the drawn ground, flush with it, like its banks.
export const DRAWN_SPACING = WORLD.tileSize / 104;

/** The drawn terrain's height at (x, z) on its finest grid, triangles split as world.js draws them. */
export function drawnHeight(x, z, cache = new Map()) {
  const gx = (x - WORLD.minX) / DRAWN_SPACING, gz = (z - WORLD.minZ) / DRAWN_SPACING, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
  const node = (a, b) => {
    const key = a * 100003 + b;
    let h = cache.get(key);
    if (h === undefined) { h = groundHeight(WORLD.minX + a * DRAWN_SPACING, WORLD.minZ + b * DRAWN_SPACING); cache.set(key, h); }
    return h;
  };
  const a = node(i, j), b = node(i + 1, j), c = node(i, j + 1), d = node(i + 1, j + 1);
  return fx + fz < 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}

/**
 * The river's cross-sections from its spring down to where it meets the lake's water:
 * [{ z, x, half, heights, surface, fall }] each: heights the water's at RIBBON.across points
 * from its left edge to its right, each just above the drawn ground there; fall the drop
 * of the (cut) surface per metre, for the white water.
 */
export function riverSections() {
  const sections = [], cache = new Map(), n = RIBBON.across - 1;
  for (let z = RIVER.from; z <= RIVER.to; z += RIBBON.step) {
    const x = riverX(z), half = riverHalf(z), w = half + RIBBON.overlap, surface = riverSurface(z);
    const heights = Array.from({ length: RIBBON.across }, (_, k) => drawnHeight(x + (k / n * 2 - 1) * w, z, cache) + RIBBON.lift);
    sections.push({ z, x, half, heights, surface, fall: Math.max(0, (riverSurface(z - 12) - riverSurface(z + 12)) / 24) });
    // Once the river is level with the lake and the lake's water covers the drawn ground, the lake carries on.
    if (surface <= RIVER.level + .01 && heights[n / 2] - RIBBON.lift < WATER_LEVEL - .3) break;
  }
  return sections;
}

/** The ribbon: RIBBON.across vertices a section, uv (across 0 to 1, metres downstream), and each section's fall. */
export function riverGeometry(sections = riverSections()) {
  const positions = [], uvs = [], falls = [], index = [], m = RIBBON.across, n = m - 1;
  let along = 0;
  sections.forEach((s, i) => {
    if (i) along += Math.hypot(s.x - sections[i - 1].x, s.z - sections[i - 1].z);
    const w = s.half + RIBBON.overlap;
    for (let k = 0; k < m; k++) { positions.push(s.x + (k / n * 2 - 1) * w, s.heights[k], s.z); uvs.push(k / n, along); falls.push(s.fall); }
    if (i) for (let k = 0; k < n; k++) { const a = (i - 1) * m + k, b = i * m + k; index.push(a, b, a + 1, a + 1, b, b + 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('fall', new THREE.Float32BufferAttribute(falls, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** The river's material; buildRiver gives it the lake's sun, sky, water colour and clock. */
export function riverShaderMaterial() {
  return new THREE.ShaderMaterial({
    fog: true,
    // It lies flush on the drawn ground: pulled forward in depth, so the ground never shows through.
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: /* glsl */`
      attribute float fall;
      varying vec3 vRiverPosition;
      varying vec2 vRiverUv;
      varying float vFall;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vRiverPosition = (modelMatrix * vec4(position, 1.)).xyz;
        vRiverUv = uv; vFall = fall;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      uniform float time;
      uniform vec3 waterColor, skyColor, sunColor, sunDirection;
      uniform float waterLight;
      varying vec3 vRiverPosition;
      varying vec2 vRiverUv;
      varying float vFall;
      #include <common>
      #include <fog_pars_fragment>
      float riverHash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float riverNoise(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(riverHash(i), riverHash(i + vec2(1., 0.)), f.x), mix(riverHash(i + vec2(0., 1.)), riverHash(i + 1.), f.x), f.y); }
      float riverWave(float phase) { vec2 footprint = vec2(dFdx(phase), dFdy(phase)); return cos(phase) * exp(-.5 * dot(footprint, footprint)); }
      void main() {
        vec3 toEye = cameraPosition - vRiverPosition;
        float range = length(toEye);
        vec3 eye = toEye / range;
        float across = vRiverUv.x, along = vRiverUv.y;
        // The current: faster over the falls, slower at the edges. Its ripples cross the river unevenly
        // (the distance downstream is bent by the water's own position) and run downstream with it.
        vec2 p = vRiverPosition.xz;
        float edge = 1. - abs(across * 2. - 1.), rapid = smoothstep(.02, .06, vFall);
        float flow = time * (2.2 + rapid * 5.) * (.45 + .55 * edge);
        float a = along + sin(p.x * .11 + p.y * .07) * 1.6 + sin(p.y * .17 - p.x * .05) * .9;
        float c1 = riverWave(a * 1.9 - flow * 2.), c2 = riverWave(a * .9 + p.x * .6 - p.y * .4 - flow * 1.1), c3 = riverWave(a * .6 - p.x * .45 + p.y * .5 - flow * .8);
        vec2 slope = vec2(.01 * c2 - .008 * c3, .014 * c1 + .007 * c2 + .006 * c3) * (1. + rapid * .8) * (1. - smoothstep(150., 2500., range) * .7);
        vec3 n = normalize(vec3(slope.x, 1., slope.y));
        // Clear water over the stones at the edges, deeper and darker down the middle.
        // A valley river is greener and greyer than the glacial lake: its colour, muted with silt and the green of the meadows;
        // at its edges, shallow water over the same stones as the bank, so the water fades into the shingle.
        vec3 deep = mix(waterColor * vec3(.42, .58, .68), vec3(.07, .11, .09) * waterLight, .45), shallow = mix(waterColor * vec3(1.1, 1.2, 1.05), vec3(.33, .31, .26) * waterLight, .55);
        vec3 body = mix(shallow, deep, smoothstep(.0, .45, edge)) * (.82 + .18 * max(sunDirection.y, 0.));
        float clear = 1. - smoothstep(.0, .14, edge);
        vec3 reflected = reflect(-eye, n);
        vec3 sky = mix(skyColor * 1.02, skyColor * vec3(.74, .86, .99), clamp(reflected.y, 0., 1.));
        float fresnel = .02 + .98 * pow(1. - max(dot(eye, n), 0.), 5.);
        vec3 color = mix(body, sky, clamp(fresnel * .9 + .05, 0., 1.) * (1. - clear * .7));
        vec3 h = normalize(eye + sunDirection);
        color += sunColor * (pow(max(dot(n, h), 0.), 180.) * .7 + pow(max(dot(n, h), 0.), 28.) * .05);
        // White water: over the falls, and a thin line of it where the current breaks on the banks.
        // Broken water in patches over the falls, carried down with the current, and a thin lap along the banks.
        float churn = riverNoise(vec2(a * .22 - flow * .45, across * 5.)) * .65 + riverNoise(vec2(a * .8 - flow * 1.5, across * 13.)) * .35;
        float foam = rapid * smoothstep(.56, .82, churn) * .85 + (1. - smoothstep(.0, .06, edge)) * .2 * (1. - smoothstep(150., 700., range));
        color = mix(color, vec3(.9, .93, .92) * waterLight, clamp(foam, 0., .85) * (1. - smoothstep(1500., 5000., range)));
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

/**
 * The river's water, ready to add to the scene. It shares the lake's own uniform objects
 * (sun, sky, water colour, clock and fog), so weather and time of day change both alike.
 */
export function buildRiver(lakeUniforms) {
  const geometry = riverGeometry();
  const material = riverShaderMaterial();
  for (const key of ['time', 'waterColor', 'skyColor', 'sunColor', 'sunDirection', 'waterLight']) material.uniforms[key] = lakeUniforms[key] ?? { value: 1 };
  if (lakeUniforms.fogColor) for (const key of ['fogColor', 'fogNear', 'fogFar', 'fogDensity']) if (lakeUniforms[key]) material.uniforms[key] = lakeUniforms[key];
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Vérane';
  return mesh;
}

// Lac Vérane's jetties: timber landing stages out from its north-east and south-west
// shores, each on posts with a T at its head and a couple of rowing boats tied up.
export const JETTY = Object.freeze({ bearings: [300, 150], length: 48, inland: 6, width: 2.4, deck: .9, posts: 4 });

/** The jetties: { x, z, angle } each, x and z where the shore meets the water, angle towards the lake (radians from +x towards +z). */
export function lakeJetties() {
  const k = RIVER.lake, cache = new Map();
  return JETTY.bearings.map(b => {
    const a = b * Math.PI / 180;
    for (let s = .3; s < 1.6; s += .005) {
      const x = k.x + Math.cos(a) * k.rx * s, z = k.z + Math.sin(a) * k.rz * s;
      if (drawnHeight(x, z, cache) > WATER_LEVEL + .3) return { x, z, angle: Math.atan2(k.z - z, k.x - x) };
    }
    return null;
  }).filter(Boolean);
}

/** One merged mesh of the jetties' decks, posts and boats, coloured per vertex. */
export function jettyGeometry(jetties = lakeJetties()) {
  const parts = [], y = WATER_LEVEL + JETTY.deck;
  const box = (w, h, d, x, py, z, angle, hex) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.rotateY(-angle); g.translate(x, py, z);
    const c = new THREE.Color(hex), colors = [];
    for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r, c.g, c.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  for (const j of jetties) {
    const ux = Math.cos(j.angle), uz = Math.sin(j.angle), at = d => [j.x + ux * d, j.z + uz * d];
    // The deck, laid along the jetty (a box's length is along its local x, turned to the jetty's angle).
    const mid = at((JETTY.length - JETTY.inland) / 2);
    box(JETTY.length + JETTY.inland, .22, JETTY.width, mid[0], y, mid[1], j.angle, 0x8a6a48);
    const head = at(JETTY.length - 1.5);
    box(3, .22, 8, head[0], y, head[1], j.angle, 0x86664a);
    for (let d = 0; d <= JETTY.length; d += JETTY.posts) for (const side of [-1, 1]) {
      const [px, pz] = at(d), wx = -uz * side * (JETTY.width / 2 - .1), wz = ux * side * (JETTY.width / 2 - .1);
      box(.22, 3.4, .22, px + wx, y - 1.6, pz + wz, j.angle, 0x5e4a36);
    }
    // Two rowing boats tied alongside.
    for (const [d, side, hex] of [[22, 1, 0xe6e1d4], [34, -1, 0x3f6f8f]]) {
      const [px, pz] = at(d), off = JETTY.width / 2 + 1.1;
      box(4.2, .55, 1.5, px - uz * side * off, WATER_LEVEL + .2, pz + ux * side * off, j.angle, hex);
    }
  }
  return mergeGeometries(parts);
}

/** The jetties, ready to add to the scene. */
export function buildJetties() {
  const mesh = new THREE.Mesh(jettyGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }));
  mesh.name = 'Lac Vérane jetties';
  return mesh;
}
