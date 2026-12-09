import * as THREE from 'three';

/**
 * The taxi route drawn on the ground for a clearance: a chartreuse dashed line of flat studs from the stand to the
 * holding point, a yellow hold-short bar across the taxi lane there, and an ivory stub onto the runway centreline.
 * One shared geometry per shape; show() rebuilds for a route, hide() removes it. Points are world [x, y, z].
 */
export function createTaxiGuide(scene, signal) {
  const group = new THREE.Group(); group.name = 'taxi-guide'; group.visible = false; scene.add(group);
  const stud = new THREE.BoxGeometry(1, 1, 1);
  const materials = {
    line: new THREE.MeshBasicMaterial({ color: signal, transparent: true, opacity: 0.85, depthWrite: false }),
    hold: new THREE.MeshBasicMaterial({ color: 'hsl(48 96% 60%)', transparent: true, opacity: 0.95, depthWrite: false }),
    stub: new THREE.MeshBasicMaterial({ color: 'hsl(60 9% 96%)', transparent: true, opacity: 0.5, depthWrite: false }),
  };
  let parts = [];
  const clear = () => { for (const m of parts) group.remove(m); parts = []; };
  const lay = (a, b, material, width = 1.8, gap = 4) => {
    const dx = b[0] - a[0], dz = b[2] - a[2], length = Math.hypot(dx, dz), n = Math.max(1, Math.round(length / gap)), yaw = Math.atan2(dx, dz);
    for (let i = 0; i <= n; i++) {
      const t = i / n, m = new THREE.Mesh(stud, material);
      m.position.set(a[0] + dx * t, a[1] + (b[1] - a[1]) * t + 1.1, a[2] + dz * t); m.rotation.y = yaw; m.scale.set(width, 0.35, Math.min(2.4, gap * 0.6));
      group.add(m); parts.push(m);
    }
  };
  return { group,
    /** `route` = { points: [[x,y,z]...] from the stand to the holding point, hold: [x,y,z], lineUp: [x,y,z], across: [dx, dz] unit across the taxi lane }. */
    show(route) {
      clear(); if (!route) { group.visible = false; return; }
      for (let i = 1; i < route.points.length; i++) lay(route.points[i - 1], route.points[i], materials.line);
      const [ax, az] = route.across, h = route.hold;
      for (const off of [-1.2, 1.2]) {
        const a = [h[0] - ax * 9 - (-az) * off * 0, h[1], h[2] - az * 9], b = [h[0] + ax * 9, h[1], h[2] + az * 9];
        const along = [-az * off, 0, ax * off];
        lay([a[0] + along[0], a[1], a[2] + along[2]], [b[0] + along[0], b[1], b[2] + along[2]], materials.hold, 0.6, 1.2);
      }
      lay(route.hold, route.lineUp, materials.stub, 0.6, 3);
      group.visible = true;
    },
    hide() { clear(); group.visible = false; },
    dispose() { clear(); scene.remove(group); stud.dispose(); Object.values(materials).forEach(m => m.dispose()); } };
}
