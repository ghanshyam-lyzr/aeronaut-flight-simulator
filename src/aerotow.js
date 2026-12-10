import * as THREE from 'three';

/**
 * Aerotow for engineless sailplanes (types with `noEngine`). The glider flies the shared fixed-wing model; on tow its
 * throttle stands for the rope's pull, which this controller sets from the tug: full pull down the runway, then a
 * governed pull that holds the tow speed in the climb. Released (by the pilot or at the release height above the
 * field), the pull is gone for good and the pilot's throttle does nothing. The view draws the tug ahead on the rope
 * and, after the release, peels it away in a descending left turn with the rope trailing.
 */
export const TOW = Object.freeze({
  rope: 45,        // m from the tug's tail hook to the glider's nose hook
  speed: 33,       // m/s (~64 kt) the tug holds in the climb
  release: 400,    // m above the start the tug waves the glider off
  above: 2.5,      // m the glider rides above the tug's wake line ("high tow")
  peel: 40,        // s the tug stays in view after the release
});

export class Aerotow {
  constructor() { this.reset(); }

  reset() {
    this.phase = 'off';       // 'off' (powered types), 'towing' or 'released'
    this.reason = '';         // why the rope came off: 'pilot', 'height', 'crash'
    this.releaseHeight = 0;
    this.releaseTime = 0;
    this.events = [];
    this.lastStart = null;
    this.lastType = null;
  }

  /**
   * Called every frame with the flight controller: a fresh start (a new aircraft, or a reset of the controller) puts an
   * engineless type on tow when it starts on the ground, or released when it starts in the air.
   */
  sync(flight) {
    const s = flight.state, type = flight.type;
    if (type.id !== this.lastType || flight.starts !== this.lastStart) {
      this.reset();
      if (type.noEngine) {
        if (s.grounded) { this.phase = 'towing'; this.releaseHeight = s.position.y + TOW.release; }
        else { this.phase = 'released'; this.reason = 'start'; s.throttle = s.spool = 0; }
      }
    }
    this.lastType = type.id; this.lastStart = flight.starts;
    return this.phase;
  }

  /** Lets go of the rope; returns whether there was a rope to release. */
  release(state, reason = 'pilot') {
    if (this.phase !== 'towing') return false;
    this.phase = 'released'; this.reason = reason; this.releaseTime = state?.flightTime ?? 0;
    this.events.push({ kind: 'release', reason, altitude: state?.position?.y ?? 0 });
    return true;
  }

  /** Before each flight step: sets the tow pull as the throttle and strips the pilot's throttle from the inputs. */
  control(state, inputs = {}) {
    if (this.phase === 'off') return inputs;
    if (this.phase === 'towing') {
      if (state.crashed) this.release(state, 'crash');
      else if (!state.grounded && state.position.y >= this.releaseHeight) this.release(state, 'height');
    }
    state.throttle = this.phase === 'towing' ? (state.grounded ? 1 : THREE.MathUtils.clamp(0.55 + (TOW.speed - state.speed) * 0.18, 0, 1)) : 0;
    if (this.phase !== 'towing') state.spool = Math.min(state.spool, state.throttle + state.spool * 0.98);
    return { ...inputs, throttle: 0 };
  }

  /** Pending messages for the HUD (each read once). */
  drain() { return this.events.splice(0); }
}

const _forward = new THREE.Vector3(), _up = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();
const _turn = new THREE.Quaternion(), _bank = new THREE.Quaternion(), _pitch = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * The tug (a Brenta B6 from `createAircraft('bush')`) and the rope, added to `scene` only while a tow is in view.
 * `update` places the tug ahead of the glider along its flight path while on tow (on the runway with it during the
 * roll), and flies it away kinematically after the release.
 */
export function createTowView(scene, createAircraft, groundClearance) {
  let tug = null, wasPhase = 'off', peelTime = 0;
  const tugState = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), heading: 0, pitch: 0, bank: 0, speed: TOW.speed };
  const points = new Float32Array(3 * 24), geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
  const rope = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 'hsl(48, 90%, 62%)' }));
  rope.name = 'tow rope'; rope.frustumCulled = false;
  const tugHook = new THREE.Vector3(0, 0.15, 4.6);

  function ensure() {
    if (tug) return;
    tug = createAircraft('bush'); tug.group.name = `Tow plane — ${tug.group.name}`;
    scene.add(tug.group, rope);
  }
  function remove() {
    if (!tug) return;
    scene.remove(tug.group, rope); tug.dispose(); tug = null;
  }
  // A sagging rope between two hooks: a catenary-like dip that grows as the tow slackens.
  function drawRope(from, to, sag) {
    for (let i = 0; i < 24; i++) {
      const t = i / 23; _a.lerpVectors(from, to, t); _a.y -= Math.sin(Math.PI * t) * sag;
      points.set([_a.x, _a.y, _a.z], i * 3);
    }
    geometry.attributes.position.needsUpdate = true; geometry.computeBoundingSphere();
  }

  return {
    get tug() { return tug; },
    rope,
    update(dt, tow, state, glider) {
      if (tow.phase === 'off' || (tow.phase === 'released' && (tow.reason === 'start' || peelTime > TOW.peel))) {
        remove(); wasPhase = tow.phase; return;
      }
      ensure();
      if (tow.phase === 'towing') {
        peelTime = 0;
        // Ahead along the glider's own flight path, a little below its line on tow; on the runway, level on the ground.
        _e.set(state.grounded ? 0 : state.pitch * 0.8, state.heading, state.grounded ? 0 : state.bank * 0.6);
        _q.setFromEuler(new THREE.Euler(_e.x, -_e.y, -_e.z, 'YXZ'));
        tugState.quaternion.slerp(_q, wasPhase === 'towing' ? 1 - Math.exp(-3 * dt) : 1);
        _forward.set(0, 0, -1).applyQuaternion(state.quaternion);
        tugState.position.copy(state.position).addScaledVector(_forward, TOW.rope + 5);
        tugState.position.y += state.grounded ? groundClearance('bush') - groundClearance('glider') : -TOW.above;
        tugState.speed = state.speed; tugState.grounded = state.grounded;
      } else {
        // Released: the tug turns away left and descends, banked, then flies off.
        peelTime += dt;
        if (wasPhase === 'towing') tugState.grounded = false;
        _turn.setFromAxisAngle(_up.set(0, 1, 0), 0.22 * dt * Math.min(1, peelTime / 2) * (peelTime < 9 ? 1 : 0));
        tugState.quaternion.premultiply(_turn);
        _e.setFromQuaternion(tugState.quaternion, 'YXZ');
        _e.x = THREE.MathUtils.lerp(_e.x, -0.12, 1 - Math.exp(-dt)); _e.z = THREE.MathUtils.lerp(_e.z, peelTime < 9 ? 0.5 : 0, 1 - Math.exp(-1.5 * dt));
        tugState.quaternion.setFromEuler(_e);
        _forward.set(0, 0, -1).applyQuaternion(tugState.quaternion);
        tugState.position.addScaledVector(_forward, 38 * dt);
      }
      wasPhase = tow.phase;
      tug.group.position.copy(tugState.position); tug.group.quaternion.copy(tugState.quaternion);
      tug.update(dt, 1, { grounded: !!tugState.grounded, spool: tow.phase === 'towing' ? 1 : 0.55, speed: tugState.speed, gearDown: true, flaps: 0,
        flightTime: state.flightTime, bank: 0, pitch: 0, heading: 0 });
      tug.group.updateMatrixWorld(true);
      _a.copy(tugHook).applyMatrix4(tug.group.matrixWorld);
      if (tow.phase === 'towing') {
        glider.group.updateMatrixWorld(true);
        _b.copy(glider.hook ?? _b.set(0, 0, -3)).applyMatrix4(glider.group.matrixWorld);
        drawRope(_a, _b, state.grounded ? 0.05 : 0.8);
      } else {
        // The rope trails from the tug's hook, streaming back and down.
        _forward.set(0, 0, 1).applyQuaternion(tugState.quaternion);
        _b.copy(_a).addScaledVector(_forward, TOW.rope * 0.9); _b.y -= 6;
        drawRope(_a, _b, 2);
      }
    },
    dispose() { remove(); geometry.dispose(); rope.material.dispose(); },
  };
}
