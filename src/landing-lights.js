import * as THREE from 'three';

/**
 * The aircraft's landing light at night: a real spotlight from the nose, angled a little below the flight path, that
 * throws a pool of white light on the runway ahead (and on the trees and the water on the way down), with a soft beam
 * through the night air and a glare at the lamp. It comes on with the gear (or on the ground, as a taxi light) while
 * the world is dark (lighting.js's LIT), and fades in and out rather than snapping. Performance quality has none, so
 * its materials never pay for the extra light.
 */

export const LANDING_LIGHT = Object.freeze({
  /** Candela-like intensity, reach (m) and how fast it falls off; the cone's half angle and the spread of its edge. */
  intensity: 60000, distance: 750, decay: 1.5, angle: THREE.MathUtils.degToRad(11), penumbra: .55,
  /** How far below the flight path it points (radians), and where the lamp sits ahead of the aircraft's centre (m). */
  tilt: THREE.MathUtils.degToRad(2), ahead: 3, below: .8,
  /** The visible beam: its length (m) and the share of LIT under which it stays off. */
  beam: 140, threshold: .15,
});

/** Whether the landing light is wanted: dark enough, and the gear down or on the ground. */
export function landingLightWanted(state, lit) {
  return lit > LANDING_LIGHT.threshold && Boolean(state.gearDown || state.grounded) && !state.crashed;
}

const beamVertex = /* glsl */`
  varying float vAlong, vFacing, vAxis;
  void main() {
    vAlong = position.y;                           // 0 at the lamp, 1 at the beam's end
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
    vec3 view = normalize(-mvPosition.xyz), n = normalize(normalMatrix * normal);
    vec3 axis = normalize((modelViewMatrix * vec4(0., 1., 0., 0.)).xyz);
    // A shell drawn for a volume: as thick as the beam where it faces the eye, nothing at its silhouette.
    vFacing = abs(dot(n, view));
    vAxis = abs(dot(axis, view));
    gl_Position = projectionMatrix * mvPosition;
  }
`;
const beamFragment = /* glsl */`
  uniform float strength;
  varying float vAlong, vFacing, vAxis;
  void main() {
    float fade = (1. - smoothstep(.05, 1., vAlong)) * smoothstep(0., .04, vAlong);
    // Looking straight down the beam it would read as a disc: let it go there.
    float side = 1. - smoothstep(.9, .995, vAxis);
    float a = vFacing * fade * side * strength * .7;
    if (a < .002) discard;
    gl_FragColor = vec4(vec3(1., .96, .88) * a, 1.);
  }
`;

export function createLandingLight(scene) {
  const spot = new THREE.SpotLight(0xfff3df, 0, LANDING_LIGHT.distance, LANDING_LIGHT.angle, LANDING_LIGHT.penumbra, LANDING_LIGHT.decay);
  spot.name = 'landing light'; spot.castShadow = false;
  scene.add(spot, spot.target);
  // The beam: an open cone from the lamp (apex at the origin, opening along +y), turned along the light each frame.
  const radius = Math.tan(LANDING_LIGHT.angle) * 1.1;
  const cone = new THREE.ConeGeometry(radius, 1, 24, 6, true).translate(0, -.5, 0).rotateX(Math.PI);
  const beam = new THREE.Mesh(cone, new THREE.ShaderMaterial({
    vertexShader: beamVertex, fragmentShader: beamFragment, uniforms: { strength: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  }));
  beam.name = 'landing light beam'; beam.frustumCulled = false; beam.renderOrder = 3; beam.visible = false;
  scene.add(beam);
  const forward = new THREE.Vector3(), down = new THREE.Vector3(), right = new THREE.Vector3(), aim = new THREE.Vector3(), tilt = new THREE.Quaternion();
  let level = 0, enabled = true;

  return {
    spot, beam,
    /** Balanced and High light the world with it; Performance takes the light out of the scene. */
    setEnabled(value) { enabled = value; spot.visible = value; if (!value) beam.visible = false; },
    /** Each frame: the aircraft's `state` (position, quaternion, gear), LIT 0–1 and the frame's seconds. */
    update(state, lit, dt = 1 / 60) {
      const want = enabled && landingLightWanted(state, lit) ? 1 : 0;
      level += Math.sign(want - level) * Math.min(Math.abs(want - level), dt * 2.5);
      if (!enabled) return;
      spot.intensity = LANDING_LIGHT.intensity * level * Math.min(1, lit * 1.4);
      beam.visible = level > .01;
      beam.material.uniforms.strength.value = level * Math.min(1, lit * 1.4);
      if (level <= 0) return;
      forward.set(0, 0, -1).applyQuaternion(state.quaternion);
      down.set(0, -1, 0).applyQuaternion(state.quaternion);
      right.set(1, 0, 0).applyQuaternion(state.quaternion);
      spot.position.copy(state.position).addScaledVector(forward, LANDING_LIGHT.ahead).addScaledVector(down, LANDING_LIGHT.below);
      tilt.setFromAxisAngle(right, -LANDING_LIGHT.tilt);
      aim.copy(forward).applyQuaternion(tilt).normalize();
      spot.target.position.copy(spot.position).addScaledVector(aim, 300);
      spot.target.updateMatrixWorld();
      beam.position.copy(spot.position);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim);
      beam.scale.setScalar(LANDING_LIGHT.beam);
    },
    get on() { return level > .5; },
  };
}
