import * as THREE from 'three';

/**
 * World-space markers for a mission's objectives: a waypoint is a ring at its height with a beam of light down to
 * the ground; a gate is a frame of four bars (as the checkpoint course draws them); a hover or set-down spot is a
 * ring on the ground with a pole. The next objective is the signal colour, later ones a quiet ivory, done ones
 * hidden. One shared geometry per shape and three materials; update() only restyles on a change.
 */
export function createMissionMarkers(scene, heightAt, signal) {
  const group = new THREE.Group(); group.name = 'mission-markers'; group.visible = false; scene.add(group);
  const box = new THREE.BoxGeometry(1, 1, 1), ring = new THREE.TorusGeometry(1, 0.012, 8, 96), beam = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true);
  const materials = {
    next: new THREE.MeshBasicMaterial({ color: signal }),
    ahead: new THREE.MeshBasicMaterial({ color: 'hsl(60, 9%, 96%)', transparent: true, opacity: 0.5, depthWrite: false }),
    pole: new THREE.MeshBasicMaterial({ color: 'hsl(210, 8%, 20%)', transparent: true, opacity: 0.6, depthWrite: false }),
    beamNext: new THREE.MeshBasicMaterial({ color: signal, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    beamAhead: new THREE.MeshBasicMaterial({ color: 'hsl(60, 9%, 96%)', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
  };
  const bar = 3.5;
  let marks = [], shown = null, missionShown = null;

  function clear() { for (const m of marks) group.remove(m.node); marks = []; shown = null; missionShown = null; }

  function waypointMark(o) {
    const node = new THREE.Group(); node.position.set(o.x, o.y, o.z);
    const r = Math.min(o.radius, 220), halo = new THREE.Mesh(ring, materials.ahead); halo.rotation.x = Math.PI / 2; halo.scale.setScalar(r); node.add(halo);
    const floor = Math.max(10, heightAt(o.x, o.z)), height = Math.max(20, o.y - floor + 60);
    const light = new THREE.Mesh(beam, materials.beamAhead); light.scale.set(18, height, 18); light.position.y = -(o.y - floor) + height / 2; node.add(light);
    return { node, parts: [halo], beams: [light] };
  }
  function gateMark(g) {
    const node = new THREE.Group(); node.position.set(g.x, g.y, g.z); node.rotation.y = -g.heading;
    const w = g.width, h = g.height, parts = [[bar, h + bar, bar, -w / 2, 0], [bar, h + bar, bar, w / 2, 0], [w + bar, bar, bar, 0, h / 2], [w + bar, bar, bar, 0, -h / 2]]
      .map(([sx, sy, sz, x, y]) => { const m = new THREE.Mesh(box, materials.ahead); m.scale.set(sx, sy, sz); m.position.set(x, y, 0); node.add(m); return m; });
    for (const side of [-1, 1]) {
      const px = g.x + Math.cos(g.heading) * side * w / 2, pz = g.z + Math.sin(g.heading) * side * w / 2;
      const length = Math.max(0, g.y - h / 2 - Math.max(10, heightAt(px, pz)));
      if (length < 1) continue;
      const pole = new THREE.Mesh(box, materials.pole); pole.scale.set(1.2, length, 1.2); pole.position.set(side * w / 2, -h / 2 - length / 2, 0); node.add(pole);
    }
    return { node, parts, beams: [] };
  }
  function spotMark(o, tall) {
    const node = new THREE.Group(); const floor = Math.max(10, heightAt(o.x, o.z)); node.position.set(o.x, floor + 1.5, o.z);
    const halo = new THREE.Mesh(ring, materials.ahead); halo.rotation.x = Math.PI / 2; halo.scale.setScalar(o.radius); node.add(halo);
    const inner = new THREE.Mesh(ring, materials.ahead); inner.rotation.x = Math.PI / 2; inner.scale.setScalar(o.radius * 0.35); node.add(inner);
    const height = tall ? Math.max(30, o.maxAgl * 2) : 24;
    const light = new THREE.Mesh(beam, materials.beamAhead); light.scale.set(Math.max(6, o.radius * 0.3), height, Math.max(6, o.radius * 0.3)); light.position.y = height / 2; node.add(light);
    return { node, parts: [halo, inner], beams: [light] };
  }

  return { group,
    /** Build the markers for a mission (once per mission), then show them while it runs or shows its result. */
    show(mission) {
      if (missionShown === mission?.id) return;
      clear(); missionShown = mission?.id ?? null;
      if (!mission) return;
      for (const o of mission.objectives) {
        const m = o.kind === 'waypoint' || o.kind === 'airway' ? waypointMark(o) : o.kind === 'gate' ? gateMark(o) : o.kind === 'hover' ? spotMark(o, true) : o.kind === 'setdown' ? spotMark(o, false) : null;
        if (!m) continue;
        m.index = o.index; group.add(m.node); marks.push(m);
      }
    },
    update(visible, next) {
      group.visible = visible;
      if (!visible || shown === next) return;
      shown = next;
      for (const m of marks) {
        m.node.visible = m.index >= next;
        for (const part of m.parts) part.material = m.index === next ? materials.next : materials.ahead;
        for (const b of m.beams) b.material = m.index === next ? materials.beamNext : materials.beamAhead;
      }
    },
    dispose() { clear(); scene.remove(group); box.dispose(); ring.dispose(); beam.dispose(); Object.values(materials).forEach(m => m.dispose()); } };
}
