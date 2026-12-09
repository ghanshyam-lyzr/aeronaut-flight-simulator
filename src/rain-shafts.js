import * as THREE from 'three';

/**
 * Rain shafts: grey curtains of rain hanging from the clouds to the ground. Under overcast skies the towering clouds
 * and some of the others rain; at golden hour a few towers trail virga, rain that evaporates before it reaches the
 * ground. Clear skies stay dry.
 *
 * Every shaft is one quad of a single instanced draw. The quads turn about the vertical only, so a curtain always hangs
 * straight; streaks run down them in the fragment shader and the haze thins distant ones like everything else.
 * Performance quality draws none.
 */

/** Which clouds rain in each weather: towering ones always when `towers` is set, others with probability `others`. */
export const RAIN = Object.freeze({
  clear: Object.freeze({ towers: false, others: 0, reach: 0 }),
  golden: Object.freeze({ towers: true, others: 0, reach: 0.45 }),
  overcast: Object.freeze({ towers: true, others: 0.35, reach: 1 }),
});
const MAX_SHAFTS = 110;

/**
 * Whether cloud `index` of kind `kind` rains in `weather`, and how far down: 1 reaches the ground, less is virga that
 * stops that share of the way. 0 means it stays dry. Deterministic.
 */
export function rainReach(index, kind, weather = 'clear') {
  const rule = RAIN[weather] ?? RAIN.clear, h = ((Math.imul(index + 7, 2246822519) >>> 0) % 9973) / 9973;
  if (kind === 'towering' && rule.towers) return rule.reach;
  return h < rule.others ? rule.reach : 0;
}

const vertexShader = /* glsl */`
  attribute vec4 shaft; // x, top y, z, width
  attribute vec2 drop;  // reach (0–1 of the way to the ground), seed
  uniform float ground;
  varying vec2 vUv;
  varying float vReach;
  varying float vSeed;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vec3 top = shaft.xyz;
    vec3 toEye = cameraPosition - top; toEye.y = 0.;
    vec3 across = normalize(cross(vec3(0., 1., 0.), length(toEye) > 1. ? normalize(toEye) : vec3(0., 0., 1.)));
    float height = max(top.y - ground, 1.);
    // The curtain leans a little, as rain does falling through moving air.
    vec3 world = top + across * (position.x + (1. - position.y) * (fract(drop.y * 3.7) - .5) * .5) * shaft.w - vec3(0., (1. - position.y) * height, 0.);
    vec4 mvPosition = viewMatrix * vec4(world, 1.);
    gl_Position = projectionMatrix * mvPosition;
    vUv = vec2(position.x + .5, position.y);
    vReach = drop.x; vSeed = drop.y;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */`
  uniform float time;
  uniform vec3 rainColor;
  uniform float opacity;
  varying vec2 vUv;
  varying float vReach;
  varying float vSeed;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    // Soft sides that wander down the curtain, thickest in the middle.
    float x = vUv.x + sin(vUv.y * 5. + vSeed * 20.) * .06;
    float body = smoothstep(0., .3, x) * smoothstep(1., .7, x);
    // Fades in under the cloud base and out where the rain stops (the ground, or higher for virga).
    float fromTop = 1. - vUv.y, stop = vReach;
    body *= smoothstep(0., .08, fromTop) * (stop > .99 ? 1. : 1. - smoothstep(stop * .6, stop, fromTop));
    // Soft streaks of different strength, gently sliding downwards: a smeared curtain, not a comb.
    float streak = .62 + .38 * (.5 + .5 * sin(x * 23. + vSeed * 7.)) * (.5 + .5 * sin(x * 9. - vSeed * 3.));
    streak *= .85 + .15 * sin((vUv.y + time * .05) * 18. + x * 6.);
    float alpha = body * streak * opacity;
    if (alpha < .004) discard;
    gl_FragColor = vec4(rainColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function createRainShafts(scene, clouds, ground = 0) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const shaft = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SHAFTS * 4), 4), drop = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SHAFTS * 2), 2);
  geometry.setAttribute('shaft', shaft); geometry.setAttribute('drop', drop);
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, ground: { value: ground }, rainColor: { value: new THREE.Color(0x6e787d) }, opacity: { value: .55 },
    }]),
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 1;
  scene.add(mesh);
  let weather = 'clear', enabled = true;

  /** Re-chooses the raining clouds: after a weather or quality change (which changes the clouds drawn). */
  function refresh() {
    let n = 0;
    if (enabled) for (const cloud of clouds) {
      if (!cloud.userData.enabled) continue;
      const reach = rainReach(cloud.userData.index, cloud.userData.kind ?? 'cumulus', weather);
      if (!reach) continue;
      // From just inside the cloud's lower puffs, about a third of its width across.
      shaft.setXYZW(n, cloud.userData.baseX, cloud.position.y - cloud.scale.y * .15, cloud.position.z, cloud.scale.x * .4);
      drop.setXY(n, reach, (cloud.userData.index * .618) % 1);
      n++;
    }
    geometry.instanceCount = n; shaft.needsUpdate = drop.needsUpdate = true;
    mesh.visible = n > 0;
  }
  return {
    mesh, refresh,
    setWeather(value) { weather = value; refresh(); },
    setEnabled(value) { enabled = value; refresh(); },
    update(time) { material.uniforms.time.value = time; },
    get count() { return geometry.instanceCount; },
  };
}
