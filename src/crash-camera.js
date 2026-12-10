import * as THREE from 'three';

/**
 * After a crash the camera takes over: a hard jolt on impact, then it pulls out from wherever it was (chase, orbit or
 * the cockpit) to a wide shot that takes in the whole wreck field. With a wind it settles on the upwind side, so the
 * smoke blows away from the lens, and sweeps slowly to and fro there; in still air it circles. It keeps above the
 * ground and hands the view back when a new flight starts. Presentation only.
 */
export const CRASH_CAMERA = Object.freeze({
  pull: 2.6,          // seconds to pull out to the wide shot
  orbit: 0.11,        // rad/s round the wreck in still air
  sweep: 0.6,         // rad either side of upwind, with a wind
  distance: 1.55,     // × the wreck field's radius
  minDistance: 26,    // m, at camera scale 1
  height: 0.42,       // × distance, above the wreck
  shake: 0.7,         // seconds of impact shake
  jolt: 0.9,          // m of shake at camera scale 1
});

const smooth = t => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

export function createCrashCamera() {
  let active = false, time = 0, angle = 0, start = 0;
  const from = new THREE.Vector3(), fromQuat = new THREE.Quaternion(), wide = new THREE.Vector3(), look = new THREE.Matrix4();
  const aim = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), target = new THREE.Vector3(), jolt = new THREE.Vector3();
  let seed = 1;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;

  return {
    get active() { return active; },
    get time() { return time; },
    /**
     * Places `camera` while `crashed`; returns false (and does nothing) otherwise. `wreck` is { centre, radius } of the
     * wreck field, `scale` the aircraft's camera scale, `heightAt(x, z)` the ground, `wind` the surface wind (m/s) the smoke drifts with.
     */
    update(dt, camera, { crashed, wreck, scale = 1, heightAt = () => 0, wind = null }) {
      if (!crashed || !wreck?.centre) { active = false; time = 0; return false; }
      if (!active) {
        active = true; time = 0; seed = 7;
        from.copy(camera.position); fromQuat.copy(camera.quaternion);
        // Swing out from the side the camera already looks from, so the cut never jumps across the wreck.
        start = angle = Math.atan2(from.x - wreck.centre.x, from.z - wreck.centre.z);
      }
      time += dt;
      const windy = wind && Math.hypot(wind.x, wind.z) > 0.5;
      if (windy) {
        // Swing round the short way to upwind during the pull, then sweep slowly either side of it.
        const upwind = Math.atan2(-wind.x, -wind.z), turn = Math.atan2(Math.sin(upwind - start), Math.cos(upwind - start));
        angle = start + turn * smooth(time / CRASH_CAMERA.pull) + CRASH_CAMERA.sweep * Math.sin(Math.max(0, time - CRASH_CAMERA.pull) * CRASH_CAMERA.orbit);
      } else angle += CRASH_CAMERA.orbit * dt;
      const distance = Math.max(CRASH_CAMERA.minDistance * scale, wreck.radius * CRASH_CAMERA.distance);
      target.copy(wreck.centre); target.y += Math.min(3, wreck.radius * 0.08);
      wide.set(Math.sin(angle) * distance, distance * CRASH_CAMERA.height, Math.cos(angle) * distance).add(target);
      wide.y = Math.max(wide.y, (heightAt(wide.x, wide.z) ?? 0) + 3 * scale);
      const k = smooth(time / CRASH_CAMERA.pull);
      camera.position.lerpVectors(from, wide, k);
      camera.position.y = Math.max(camera.position.y, (heightAt(camera.position.x, camera.position.z) ?? 0) + 1.5);
      camera.up.copy(up);
      aim.setFromRotationMatrix(look.lookAt(camera.position, target, up));
      camera.quaternion.slerpQuaternions(fromQuat, aim, smooth(time / (CRASH_CAMERA.pull * 0.6)));
      // The impact: a hard, quickly dying shake.
      const shake = Math.max(0, 1 - time / CRASH_CAMERA.shake);
      if (shake > 0) camera.position.add(jolt.set(noise(), noise(), noise()).multiplyScalar(2 * CRASH_CAMERA.jolt * scale * shake * shake));
      return true;
    },
    reset() { active = false; time = 0; },
  };
}
