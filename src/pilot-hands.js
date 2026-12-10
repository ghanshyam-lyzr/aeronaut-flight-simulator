import * as THREE from 'three';

// The pilot's hands on the controls. Each hand is a low-poly glove or bare hand parented to the control it holds
// (a yoke horn, a stick grip, a throttle, a wheel rim), so it rides with the control as the inputs move it; its
// forearm is laid from a fixed elbow point just outside the view's lower edge and the near plane to wherever the
// hand is this frame, so the arm always reaches the hand. `extras.hands === false` hides them.

const up = new THREE.Vector3(0, 1, 0), handWorld = new THREE.Vector3(), elbowWorld = new THREE.Vector3(), delta = new THREE.Vector3();

/** Forearm reach from the hand back toward the pilot, metres, and the elbow's distance past the near plane. */
export const ARM = Object.freeze({ radius: 0.038, elbowBehind: -1.06 });

/** A hand: palm, four fingers curled around the grip, a thumb; gloved or bare. */
export function makeHand({ skin, sleeve, name = 'pilot hand', mirror = 1 } = {}) {
  const hand = new THREE.Group(); hand.name = name;
  const part = (geometry, material, x, y, z, rx = 0, rz = 0, label = 'hand part') => { const mesh = new THREE.Mesh(geometry, material); mesh.name = label; mesh.frustumCulled = false; mesh.position.set(x, y, z); mesh.rotation.set(rx, 0, rz); hand.add(mesh); return mesh; };
  part(new THREE.BoxGeometry(0.085, 0.028, 0.09), skin, 0, 0.03, 0, 0, 0, 'palm');
  for (let i = 0; i < 4; i++) { const x = -0.03 + i * 0.02; part(new THREE.BoxGeometry(0.016, 0.026, 0.045), skin, x, 0.012, 0.055, 0.9, 0, 'finger'); part(new THREE.BoxGeometry(0.015, 0.02, 0.03), skin, x, -0.012, 0.072, 1.9, 0, 'finger'); }
  part(new THREE.BoxGeometry(0.018, 0.045, 0.02), skin, mirror * -0.05, 0.02, 0.03, -0.6, mirror * 0.5, 'thumb');
  part(new THREE.CylinderGeometry(0.04, 0.044, 0.05, 10), sleeve, 0, 0.03, -0.055, Math.PI / 2, 0, 'cuff');
  return hand;
}

/**
 * Attaches hands to a deck. `grips` lists each hand: { parent, position, rotation, elbow, mirror }. The hand is
 * added to `parent` at `position`/`rotation` (its fingers curl toward +z); the forearm, a child of `root`, runs
 * from `elbow` (root-local) to the hand. Returns `{ hands, arms, update(extras) }`.
 */
export function addPilotHands(root, grips, { skin = '#d4a57c', sleeve = '#2f3e4a' } = {}) {
  const skinMaterial = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.85 }), sleeveMaterial = new THREE.MeshStandardMaterial({ color: sleeve, roughness: 0.9 });
  const hands = [], arms = [];
  for (const g of grips) {
    const hand = makeHand({ skin: skinMaterial, sleeve: sleeveMaterial, name: g.name ?? 'pilot hand', mirror: g.mirror ?? 1 });
    hand.position.fromArray(g.position ?? [0, 0, 0]); if (g.rotation) hand.rotation.set(...g.rotation); g.parent.add(hand); hands.push(hand);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(ARM.radius, ARM.radius * 1.15, 1, 10), sleeveMaterial); arm.name = 'pilot forearm'; arm.frustumCulled = false; root.add(arm);
    // Parked at the elbow until the first update lays it to the hand, so a sweep of the deck never finds it at the eye.
    arm.position.fromArray(g.elbow); arm.scale.set(1, 0.01, 1);
    arms.push({ mesh: arm, hand, elbow: new THREE.Vector3().fromArray(g.elbow) });
  }
  const pilot = {
    hands, arms, visible: true,
    update(extras) {
      const visible = extras?.hands !== false;
      if (visible !== pilot.visible) { pilot.visible = visible; for (const h of hands) h.visible = visible; for (const a of arms) a.mesh.visible = visible; }
      if (!visible) return;
      root.updateWorldMatrix(true, false);
      for (const a of arms) {
        a.hand.updateWorldMatrix(true, false); handWorld.setFromMatrixPosition(a.hand.matrixWorld); root.worldToLocal(handWorld);
        elbowWorld.copy(a.elbow); delta.copy(handWorld).sub(elbowWorld); const length = Math.max(0.05, delta.length());
        a.mesh.position.copy(elbowWorld).addScaledVector(delta, 0.5); a.mesh.scale.set(1, length, 1); a.mesh.quaternion.setFromUnitVectors(up, delta.normalize());
      }
    },
  };
  root.userData.pilot = pilot;
  return pilot;
}
